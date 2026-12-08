"use client";

/**
 * AYTU+ speech engine (client side)
 *
 * Engine chain per settings:
 *   local   — POST /api/tts -> aytu-tts mini-service (Piper kk/ru + MMS uz).
 *             Server caches audio; we additionally cache blobs in memory and
 *             preload visible symbols for instant (<50ms) repeat playback.
 *   browser — Web Speech API (device voices; quality/availability varies,
 *             works fully offline on Android with Google TTS installed).
 *   cloud   — POST /api/tts {engine:"cloud"} -> z-ai TTS (multilingual).
 *   auto    — local first, browser fallback if the service is unreachable,
 *             cloud as last resort.
 */

import type { Lang } from "./types";

export type EngineId = "auto" | "local" | "browser" | "cloud";

export interface BrowserVoiceInfo {
  voiceURI: string;
  name: string;
  lang: string;
}

// ---------------------------------------------------------------------------
// Browser voice detection
// ---------------------------------------------------------------------------

let cachedVoices: SpeechSynthesisVoice[] = [];

export function getBrowserVoices(): SpeechSynthesisVoice[] {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return [];
  const v = window.speechSynthesis.getVoices();
  if (v.length) cachedVoices = v;
  return cachedVoices;
}

export function browserVoicesFor(lang: Lang): BrowserVoiceInfo[] {
  const prefix = lang === "kk" ? "kk" : lang === "ru" ? "ru" : "uz";
  return getBrowserVoices()
    .filter((v) => v.lang.toLowerCase().startsWith(prefix))
    .map((v) => ({ voiceURI: v.voiceURI, name: v.name, lang: v.lang }));
}

export function hasBrowserVoice(lang: Lang): boolean {
  return browserVoicesFor(lang).length > 0;
}

// voices load async in Chrome
export function onVoicesReady(cb: () => void): () => void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return () => {};
  const handler = () => cb();
  window.speechSynthesis.addEventListener("voiceschanged", handler);
  getBrowserVoices();
  return () => window.speechSynthesis.removeEventListener("voiceschanged", handler);
}

// ---------------------------------------------------------------------------
// Server audio (local + cloud engines) with in-memory blob cache
// ---------------------------------------------------------------------------

const audioCache = new Map<string, string>(); // key -> objectURL
const inflight = new Map<string, Promise<string>>();
let currentAudio: HTMLAudioElement | null = null;
let onStateChange: ((speaking: boolean) => void) | null = null;

export function setSpeakingListener(cb: (speaking: boolean) => void) {
  onStateChange = cb;
}

function stopCurrent() {
  if (currentAudio) {
    currentAudio.pause();
    currentAudio.src = "";
    currentAudio = null;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

function speakBlobUrl(url: string): Promise<void> {
  return new Promise((resolve) => {
    stopCurrent();
    const audio = new Audio(url);
    currentAudio = audio;
    onStateChange?.(true);
    audio.onended = () => {
      if (currentAudio === audio) {
        currentAudio = null;
        onStateChange?.(false);
      }
      resolve();
    };
    audio.onerror = () => {
      if (currentAudio === audio) {
        currentAudio = null;
        onStateChange?.(false);
      }
      resolve();
    };
    audio.play().catch(() => {
      if (currentAudio === audio) {
        currentAudio = null;
        onStateChange?.(false);
      }
      resolve();
    });
  });
}

export interface FetchAudioOpts {
  lang: Lang;
  voice?: string;
  speed?: number;
  engine?: EngineId;
}

export function audioKey(text: string, lang: Lang, opts?: FetchAudioOpts): string {
  return `${text}|${lang}|${opts?.voice ?? ""}|${opts?.speed ?? 1}|${opts?.engine ?? "local"}`;
}

export async function fetchServerAudio(text: string, opts: FetchAudioOpts): Promise<string> {
  const key = audioKey(text, opts.lang, opts);
  const cached = audioCache.get(key);
  if (cached) return cached;
  const existing = inflight.get(key);
  if (existing) return existing;

  const p = (async () => {
    const res = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text,
        lang: opts.lang,
        voice: opts.voice || undefined,
        speed: opts.speed ?? 1,
        engine: opts.engine === "cloud" ? "cloud" : "local",
      }),
    });
    if (!res.ok) {
      throw new Error(`tts failed: ${res.status}`);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    audioCache.set(key, url);
    return url;
  })();

  inflight.set(key, p);
  try {
    return await p;
  } finally {
    inflight.delete(key);
  }
}

/** Warm the cache for a word (fire and forget). */
export function preloadWord(text: string, lang: Lang, opts?: FetchAudioOpts) {
  const key = audioKey(text, lang, opts);
  if (audioCache.has(key)) return;
  fetchServerAudio(text, { lang, ...opts }).catch(() => {});
}

// ---------------------------------------------------------------------------
// Browser speech
// ---------------------------------------------------------------------------

export function speakWithBrowser(text: string, lang: Lang, speed = 1, voiceURI?: string): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      resolve();
      return;
    }
    stopCurrent();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang === "kk" ? "kk-KZ" : lang === "ru" ? "ru-RU" : "uz-UZ";
    u.rate = Math.min(2, Math.max(0.5, speed));
    const voices = getBrowserVoices();
    const chosen =
      voices.find((v) => v.voiceURI === voiceURI) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(lang)) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(lang === "kk" ? "ru" : "kk"));
    if (chosen) u.voice = chosen;
    onStateChange?.(true);
    u.onend = () => {
      onStateChange?.(false);
      resolve();
    };
    u.onerror = () => {
      onStateChange?.(false);
      resolve();
    };
    window.speechSynthesis.speak(u);
  });
}

// ---------------------------------------------------------------------------
// Unified speak()
// ---------------------------------------------------------------------------

export interface SpeakOpts {
  lang: Lang;
  engine: EngineId;
  speed?: number;
  voiceId?: string;
  /** track usage event (optional, done by caller) */
}

export async function speak(text: string, opts: SpeakOpts): Promise<void> {
  const text_ = text.trim();
  if (!text_) return;
  const speed = opts.speed ?? 1;

  const tryLocal = async () => {
    const url = await fetchServerAudio(text_, { lang: opts.lang, speed, voice: opts.voiceId });
    await speakBlobUrl(url);
  };
  const tryCloud = async () => {
    const url = await fetchServerAudio(text_, { lang: opts.lang, speed, engine: "cloud", voice: opts.voiceId });
    await speakBlobUrl(url);
  };
  const tryBrowser = () => speakWithBrowser(text_, opts.lang, speed, opts.voiceId);

  switch (opts.engine) {
    case "local":
      try {
        await tryLocal();
      } catch {
        await tryBrowser();
      }
      return;
    case "cloud":
      try {
        await tryCloud();
      } catch {
        await tryBrowser();
      }
      return;
    case "browser":
      if (hasBrowserVoice(opts.lang)) {
        await tryBrowser();
      } else {
        try {
          await tryLocal();
        } catch {
          await tryBrowser();
        }
      }
      return;
    case "auto":
    default:
      try {
        await tryLocal();
      } catch {
        if (hasBrowserVoice(opts.lang)) {
          await tryBrowser();
        } else {
          try {
            await tryCloud();
          } catch {
            await tryBrowser();
          }
        }
      }
      return;
  }
}

export function stopSpeech() {
  stopCurrent();
  onStateChange?.(false);
}

export function isSpeaking(): boolean {
  return currentAudio !== null;
}
