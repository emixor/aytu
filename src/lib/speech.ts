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
 *   Named cloud engines (additive):
 *     cartesia  — Cartesia Sonic (ru/en, WAV, speed baked server-side).
 *     deepgram  — DeepGram Aura 2 (en, MP3, speed NOT baked -> client
 *                 playbackRate compensates, see SPEED_UNBAKED_ENGINES).
 *     gtranslate— keyless Google TTS (ru/en, MP3, speed NOT baked).
 */

import type { Lang } from "./types";
import { SPEED_UNBAKED_ENGINES } from "./tts-providers";

export type EngineId = "auto" | "local" | "node" | "remote" | "browser" | "cloud" | "cartesia" | "deepgram" | "gtranslate";

/** Engine ids accepted by /api/tts (UI validation / passthrough). */
export const SERVER_ENGINE_IDS = ["auto", "local", "node", "remote", "cloud", "cartesia", "deepgram", "gtranslate"] as const;
export type ServerEngineId = (typeof SERVER_ENGINE_IDS)[number];

/** Named cloud provider engines handled client-side via the server proxy. */
const NAMED_ENGINES = ["cartesia", "deepgram", "gtranslate"] as const;
type NamedEngine = (typeof NAMED_ENGINES)[number];

const isNamedEngine = (e: string | undefined): e is NamedEngine =>
  !!e && (NAMED_ENGINES as readonly string[]).includes(e);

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

/** Result of a server synthesis call (url + which engine actually served). */
export interface ServerAudio {
  url: string;
  /** Engine that actually served the audio (X-Aytu-Engine), defaults to the requested one. */
  servedEngine: string;
  /** "client" — the engine could not bake speed server-side; caller should apply playbackRate. */
  speedMode?: "server" | "client";
}

const audioCache = new Map<string, string>(); // key -> objectURL
const inflight = new Map<string, Promise<ServerAudio>>();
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

function speakBlobUrl(url: string, rate?: number): Promise<void> {
  return new Promise((resolve) => {
    stopCurrent();
    const audio = new Audio(url);
    if (rate !== undefined && rate !== 1) audio.playbackRate = rate;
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

export async function fetchServerAudio(text: string, opts: FetchAudioOpts): Promise<ServerAudio> {
  const key = audioKey(text, opts.lang, opts);
  const cached = audioCache.get(key);
  if (cached) return Promise.resolve({ url: cached, servedEngine: serverEngineOf(opts.engine) });
  const existing = inflight.get(key);
  if (existing) return existing;

  const p = (async () => {
    // engine mapping preserved: cloud -> cloud, named engines pass through
    // verbatim, everything else (auto/local/node/remote/browser/undefined) -> local
    const engine = serverEngineOf(opts.engine);
    // GET (not POST): responses are immutable + ETag'd → the browser HTTP
    // cache and the service worker reuse them offline without a server.
    const qs = new URLSearchParams({
      text,
      lang: opts.lang,
      speed: String(opts.speed ?? 1),
      engine,
    });
    if (opts.voice) qs.set("voice", opts.voice);
    const res = await fetch(`/api/tts?${qs.toString()}`, { method: "GET" });
    if (!res.ok) {
      throw new Error(`tts failed: ${res.status}`);
    }
    const servedEngine = res.headers.get("X-Aytu-Engine") || engine;
    const speedMode: "server" | "client" = res.headers.get("X-Aytu-Speed-Mode") === "client" ? "client" : "server";
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    audioCache.set(key, url);
    return { url, servedEngine, speedMode };
  })();

  inflight.set(key, p);
  try {
    return await p;
  } finally {
    inflight.delete(key);
  }
}

// ---------------------------------------------------------------------------
// Custom / self-hosted aytu-tts API (direct browser fetch — works with
// localhost / LAN endpoints the server cannot reach; CORS is open on the
// selfhost server). Protocol: POST {base}/api/synthesize -> audio/wav.
// ---------------------------------------------------------------------------

export async function fetchCustomAudio(base: string, text: string, opts: FetchAudioOpts): Promise<ServerAudio> {
  const engine: ServerEngineId = "remote";
  const key = `custom|${base}|${audioKey(text, opts.lang, opts)}`;
  const cached = audioCache.get(key);
  if (cached) return Promise.resolve({ url: cached, servedEngine: "remote" });
  const existing = inflight.get(key);
  if (existing) return existing;

  const p = (async () => {
    const res = await fetch(`${base.replace(/\/+$/, "")}/api/synthesize`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text,
        voice: opts.voice || undefined,
        speed: opts.speed ?? 1,
      }),
    });
    if (!res.ok) throw new Error(`custom tts failed: ${res.status}`);
    const speedMode: "server" | "client" = res.headers.get("X-Aytu-Speed-Mode") === "client" ? "client" : "server";
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    audioCache.set(key, url);
    return { url, servedEngine: "remote", speedMode };
  })();

  inflight.set(key, p);
  try {
    return await p;
  } finally {
    inflight.delete(key);
  }
}

/** Map a client EngineId to the engine value sent to /api/tts. */
function serverEngineOf(engine: EngineId | undefined): ServerEngineId {
  if (engine === "cloud") return "cloud";
  if (engine === "remote") return "remote";
  if (engine === "node") return "node";
  if (isNamedEngine(engine)) return engine;
  return "local"; // auto | local | browser | undefined (browser stays mapped to local on the server call — preserved)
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
  /** custom / self-hosted aytu-tts API base URL (profile.customTtsUrl) —
   *  when set it is tried FIRST (browser-direct, supports localhost/LAN) */
  customUrl?: string;
  /** track usage event (optional, done by caller) */
}

export async function speak(text: string, opts: SpeakOpts): Promise<void> {
  const text_ = text.trim();
  if (!text_) return;
  const speed = opts.speed ?? 1;

  const playServer = async (engine?: EngineId) => {
    const { url, speedMode } = await fetchServerAudio(text_, {
      lang: opts.lang,
      speed,
      voice: opts.voiceId,
      engine,
    });
    await speakBlobUrl(url, speedMode === "client" ? speed : 1);
  };
  const tryCustom = async () => {
    if (!opts.customUrl) throw new Error("no custom url");
    const { url, speedMode } = await fetchCustomAudio(opts.customUrl, text_, {
      lang: opts.lang,
      speed,
      voice: opts.voiceId,
    });
    await speakBlobUrl(url, speedMode === "client" ? speed : 1);
  };
  const tryLocal = async () => {
    if (opts.customUrl) {
      try {
        await tryCustom();
        return;
      } catch {
        /* fall through to the server chain */
      }
    }
    await playServer("local");
  };
  const tryCloud = async () => {
    const { url, speedMode } = await fetchServerAudio(text_, { lang: opts.lang, speed, engine: "cloud", voice: opts.voiceId });
    await speakBlobUrl(url, speedMode === "client" ? speed : 1);
  };
  // Named cloud engines: if the server fell back to a speed-unbaked engine
  // (deepgram/gtranslate) or a client-mode local voice, compensate with
  // client-side playbackRate.
  const tryNamed = async (engine: NamedEngine) => {
    const { url, servedEngine, speedMode } = await fetchServerAudio(text_, {
      lang: opts.lang,
      speed,
      engine,
      voice: opts.voiceId,
    });
    const rate = speedMode === "client" || SPEED_UNBAKED_ENGINES.includes(servedEngine) ? speed : 1;
    await speakBlobUrl(url, rate);
  };
  const tryBrowser = () => speakWithBrowser(text_, opts.lang, speed, opts.voiceId);

  switch (opts.engine) {
    case "local":
    case "node":
      try {
        await tryLocal();
      } catch {
        await tryBrowser();
      }
      return;
    case "remote":
      // explicit remote engine: custom URL direct first, then server proxy
      try {
        await tryCustom();
      } catch {
        try {
          await playServer("remote");
        } catch {
          try {
            await tryLocal();
          } catch {
            await tryBrowser();
          }
        }
      }
      return;
    case "cloud":
      try {
        await tryCloud();
      } catch {
        await tryBrowser();
      }
      return;
    case "cartesia":
    case "deepgram":
    case "gtranslate":
      try {
        await tryNamed(opts.engine);
      } catch {
        try {
          await tryLocal();
        } catch {
          await tryBrowser();
        }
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
