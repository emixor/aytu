"use client";

/**
 * AYTU+ client store (zustand)
 * Holds the child profile, vocabulary, favorites, phrases, phrase selection
 * and app settings; syncs with the API routes.
 */

import { create } from "zustand";
import type { SymbolDTO, PhraseDTO, ProfileDTO, FavoriteDTO, Lang } from "./types";
import { labelOf, speakOf } from "./types";
import { speak, type EngineId, setSpeakingListener } from "./speech";
import { queuePreload, clearPreloadQueue } from "./preload";

export type TabId = "communicator" | "parent" | "arcards" | "ttslab" | "judges" | "about";

export interface PhraseItem {
  symbol: SymbolDTO;
}

export interface RecordingDTO {
  id: string;
  symbolId: string | null;
  label: string;
  text: string;
  lang: string;
  recordedBy: string;
  durationMs: number;
  createdAt: string;
}

export interface ScheduleStepDTO {
  id: string;
  titleKk: string;
  titleRu: string;
  titleUz: string;
  symbolId: string | null;
  image: string | null;
  done: boolean;
  sortOrder: number;
}

export interface A11yPrefs {
  highContrast: boolean;
  reducedMotion: boolean;
  gridDensity: string; // auto | 3 | 4 | 5 | 6 | 8
  // very simplified child UI (big tiles, fewer controls)
  simpleMode: boolean;
  // extra spoken/verbose announcements for screen-reader users
  screenReader: boolean;
  // descriptive alt text on pictograms
  altText: boolean;
  // text size multiplier 0.85 – 1.5
  textScale: number;
  // whole-UI zoom 0.9 – 1.25
  uiZoom: number;
  // colorblind filter: none | protanopia | deuteranopia | tritanopia
  colorBlind: "none" | "protanopia" | "deuteranopia" | "tritanopia";
}

interface AytuState {
  // data
  symbols: SymbolDTO[];
  phrases: PhraseDTO[];
  favorites: FavoriteDTO[];
  profile: ProfileDTO | null;
  voicesInfo: { localServiceUp: boolean } | null;
  recordings: RecordingDTO[];
  schedule: ScheduleStepDTO[];

  // ui
  tab: TabId;
  lang: Lang;
  speaking: boolean;
  loading: boolean;
  loadedAt: number | null;

  // phrase bar
  selected: SymbolDTO[];
  activeCategory: string;

  // mixed-language mode (Аралас): per-index language chips aligned with selected
  mixedMode: boolean;
  selectedLangs: Lang[];

  // suffix preview (Жалғау): inflected form of the last selected word
  suffixPreview: { base: string; inflected: string; suffixId: string } | null;

  // SOS overlay + last spoken (for listener replay)
  sosOpen: boolean;
  lastSpoken: { text: string; lang: Lang; symbolIds: string[] } | null;

  // milestone celebration
  celebration: string | null;

  // a11y preferences (mirrored to profile)
  a11y: A11yPrefs;

  // card player (QR scan)
  cardPlayer: { open: boolean; symbolId?: string; say?: string; lang: Lang } | null;

  // actions
  load: () => Promise<void>;
  setTab: (t: TabId) => void;
  setLang: (l: Lang) => void;
  setActiveCategory: (c: string) => void;

  addSymbolToPhrase: (s: SymbolDTO) => void;
  undoPhrase: () => void;
  clearPhrase: () => void;
  speakPhrase: () => Promise<void>;
  speakWord: (s: SymbolDTO) => Promise<void>;
  speakText: (text: string, type?: "keyboard" | "quick_phrase" | "ar_card" | "replay" | "sos") => Promise<void>;

  // mixed language
  setMixedMode: (on: boolean) => void;
  setItemLang: (index: number, lang: Lang) => void;

  // suffix
  applySuffixToLast: (suffixId: string, inflected: string, base: string) => void;

  // listener replay + misunderstanding controls
  replayLastIn: (lang: Lang) => Promise<void>;

  // SOS
  openSos: () => void;
  closeSos: () => void;

  // recordings (Ана дауысы)
  loadRecordings: () => Promise<void>;
  addRecording: (payload: { label: string; text: string; lang: Lang; recordedBy: string; symbolId?: string; durationMs: number; audio: string }) => Promise<boolean>;
  deleteRecording: (id: string) => Promise<void>;

  // schedule (Кесте)
  loadSchedule: () => Promise<void>;
  addScheduleStep: (payload: { titleKk: string; titleRu: string; titleUz: string; symbolId?: string; image?: string }) => Promise<boolean>;
  toggleScheduleStep: (id: string) => Promise<void>;
  deleteScheduleStep: (id: string) => Promise<void>;
  resetScheduleDone: () => Promise<void>;
  clearSchedule: () => Promise<void>;

  // a11y
  setA11y: (patch: Partial<A11yPrefs>) => Promise<void>;

  // milestones
  checkMilestone: () => Promise<void>;
  dismissCelebration: () => void;

  isFavorite: (symbolId: string) => boolean;
  toggleFavorite: (s: SymbolDTO) => Promise<void>;

  saveCurrentPhrase: (name: string) => Promise<boolean>;
  updateProfile: (patch: Partial<ProfileDTO> & { regenerateShareCode?: boolean }) => Promise<void>;

  openCardPlayer: (payload: { symbolId?: string; say?: string; lang: Lang }) => void;
  closeCardPlayer: () => void;
}

const engineOf = (p: ProfileDTO | null): EngineId =>
  (p?.voiceEngine as EngineId) || "auto";
const speedOf = (p: ProfileDTO | null): number => p?.speed ?? 1;
const voiceOf = (p: ProfileDTO | null): string | undefined => p?.voiceId || undefined;
const customUrlOf = (p: ProfileDTO | null): string | undefined => p?.customTtsUrl || undefined;

// profile rows carry extra a11y columns beyond the typed ProfileDTO subset
function pFields(p: ProfileDTO | null): Record<string, unknown> | null {
  return p as unknown as Record<string, unknown> | null;
}
const COLOR_BLIND_MODES = ["none", "protanopia", "deuteranopia", "tritanopia"];
function clampScale(v: unknown, fallback: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(1.5, Math.max(0.85, n));
}

function trackEvent(type: string, payload: { symbolId?: string; text?: string }, lang: Lang) {
  fetch("/api/usage", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type, lang, ...payload }),
    keepalive: true,
  }).catch(() => {});
}

export const useAytu = create<AytuState>((set, get) => ({
  symbols: [],
  phrases: [],
  favorites: [],
  profile: null,
  voicesInfo: null,
  recordings: [],
  schedule: [],

  tab: "communicator",
  lang: "kk",
  speaking: false,
  loading: false,
  loadedAt: null,

  selected: [],
  activeCategory: "core",

  mixedMode: false,
  selectedLangs: [],
  suffixPreview: null,
  sosOpen: false,
  lastSpoken: null,
  celebration: null,
  a11y: {
    highContrast: false,
    reducedMotion: false,
    gridDensity: "auto",
    simpleMode: false,
    screenReader: false,
    altText: true,
    textScale: 1,
    uiZoom: 1,
    colorBlind: "none",
  },

  cardPlayer: null,

  load: async () => {
    if (get().loading) return;
    set({ loading: true });
    try {
      const [symRes, phrRes, favRes, profRes, voicesRes] = await Promise.all([
        fetch("/api/symbols"),
        fetch("/api/phrases"),
        fetch("/api/favorites"),
        fetch("/api/profile"),
        fetch("/api/voices"),
      ]);
      // Defensive JSON: one broken endpoint (404 HTML, gateway page, empty
      // body) must never take down the whole bootstrap — each response
      // degrades to {} on its own (see the aytu-delta "no cards" incident:
      // /api/voices 404'd and symbols/phrases/profile never loaded).
      const sym = await symRes.json().catch(() => ({}));
      const phr = await phrRes.json().catch(() => ({}));
      const fav = await favRes.json().catch(() => ({}));
      const prof = await profRes.json().catch(() => ({}));
      const voi = await voicesRes.json().catch(() => ({}));

      const symbols: SymbolDTO[] = sym.symbols ?? [];
      const profile: ProfileDTO | null = prof.profile ?? null;

      set({
        symbols,
        phrases: phr.phrases ?? [],
        favorites: fav.favorites ?? [],
        profile,
        voicesInfo: { localServiceUp: voi.localServiceUp ?? false },
        lang: (profile?.language as Lang) || "kk",
        a11y: {
          highContrast: (pFields(profile)?.highContrast as boolean) ?? false,
          reducedMotion: (pFields(profile)?.reducedMotion as boolean) ?? false,
          gridDensity: (pFields(profile)?.gridDensity as string) ?? "auto",
          simpleMode: (pFields(profile)?.simpleMode as boolean) ?? false,
          screenReader: (pFields(profile)?.screenReader as boolean) ?? false,
          altText: (pFields(profile)?.altText as boolean) ?? true,
          textScale: clampScale(pFields(profile)?.textScale, 1),
          uiZoom: clampScale(pFields(profile)?.uiZoom, 1),
          colorBlind: (COLOR_BLIND_MODES.includes(String(pFields(profile)?.colorBlind))
            ? pFields(profile)?.colorBlind
            : "none") as A11yPrefs["colorBlind"],
        },
        loadedAt: Date.now(),
      });

      // preload favorites + quick symbols audio for instant playback (throttled)
      const lang = (profile?.language as Lang) || "kk";
      const favIds = new Set((fav.favorites ?? []).map((f: FavoriteDTO) => f.symbolId));
      const toPreload = symbols
        .filter((s) => favIds.has(s.id) || s.isQuick)
        .slice(0, 12);
      queuePreload(
        toPreload.map((s) => ({ text: speakOf(s, lang), lang, speed: speedOf(profile) }))
      );

      // family recordings + visual schedule (Ана дауысы, Кесте)
      get().loadRecordings();
      get().loadSchedule();
    } catch (e) {
      console.error("load failed", e);
    } finally {
      set({ loading: false });
    }
  },

  setTab: (t) => set({ tab: t }),
  setLang: (l) => {
    set({ lang: l });
    const profile = get().profile;
    if (profile) {
      get().updateProfile({ language: l });
    }
    // preload quick symbols in the new language (throttled)
    clearPreloadQueue();
    const { symbols, favorites } = get();
    const favIds = new Set(favorites.map((f) => f.symbolId));
    const toPreload = symbols.filter((s) => favIds.has(s.id) || s.isQuick).slice(0, 12);
    queuePreload(toPreload.map((s) => ({ text: speakOf(s, l), lang: l, speed: speedOf(profile) })));
  },
  setActiveCategory: (c) => set({ activeCategory: c }),

  addSymbolToPhrase: (s) => {
    const { selected, mixedMode, lang } = get();
    if (selected.length >= 9) return; // phrase strip capacity
    set({
      selected: [...selected, s],
      selectedLangs: [...get().selectedLangs, mixedMode ? lang : lang],
      suffixPreview: null,
    });
  },

  undoPhrase: () => {
    const { selected, selectedLangs } = get();
    set({ selected: selected.slice(0, -1), selectedLangs: selectedLangs.slice(0, -1), suffixPreview: null });
  },

  clearPhrase: () => set({ selected: [], selectedLangs: [], suffixPreview: null }),

  speakPhrase: async () => {
    const { selected, selectedLangs, lang, profile, mixedMode } = get();
    if (!selected.length) return;

    if (mixedMode) {
      // Аралас: each word spoken in its own language, sequentially
      for (let i = 0; i < selected.length; i++) {
        const wordLang = selectedLangs[i] ?? lang;
        const text = speakOf(selected[i], wordLang);
        await speak(text, {
          lang: wordLang,
          engine: engineOf(profile),
          speed: speedOf(profile),
          voiceId: voiceOf(profile),
          customUrl: customUrlOf(profile),
        });
      }
      const flat = selected.map((s, i) => speakOf(s, selectedLangs[i] ?? lang)).join(" ");
      trackEvent("phrase", { text: flat, symbolId: selected[selected.length - 1]?.id }, lang);
      set({ lastSpoken: { text: flat, lang, symbolIds: selected.map((s) => s.id) } });
    } else {
      const text = selected.map((s) => speakOf(s, lang)).join(" ");
      const textCapitalized = text.charAt(0).toUpperCase() + text.slice(1);
      trackEvent("phrase", { text: textCapitalized, symbolId: selected[selected.length - 1]?.id }, lang);
      set({ lastSpoken: { text: textCapitalized, lang, symbolIds: selected.map((s) => s.id) } });
      await speak(textCapitalized, {
        lang,
        engine: engineOf(profile),
        speed: speedOf(profile),
        voiceId: voiceOf(profile),
        customUrl: customUrlOf(profile),
      });
    }
    get().checkMilestone();
  },

  speakWord: async (s) => {
    const { lang, profile, recordings } = get();
    const text = speakOf(s, lang);

    // Ана дауысы: prefer a family recording attached to this symbol
    const rec = recordings.find((r) => r.symbolId === s.id);
    if (rec) {
      trackEvent("word", { symbolId: s.id, text }, lang);
      set({ lastSpoken: { text, lang, symbolIds: [s.id] } });
      try {
        const url = await fetchRecordingAudio(rec.id);
        await playRecordingUrl(url);
        get().checkMilestone();
        return;
      } catch {
        // fall through to TTS if the recording fails to load
      }
    }

    trackEvent("word", { symbolId: s.id, text }, lang);
    set({ lastSpoken: { text, lang, symbolIds: [s.id] } });
    await speak(text, {
      lang,
      engine: engineOf(profile),
      speed: speedOf(profile),
      voiceId: voiceOf(profile),
      customUrl: customUrlOf(profile),
    });
    get().checkMilestone();
  },

  speakText: async (text, type = "keyboard") => {
    const { lang, profile } = get();
    trackEvent(type, { text }, lang);
    set({ lastSpoken: { text, lang, symbolIds: [] } });
    await speak(text, {
      lang,
      engine: engineOf(profile),
      speed: speedOf(profile),
      voiceId: voiceOf(profile),
      customUrl: customUrlOf(profile),
    });
    get().checkMilestone();
  },

  // ---------------- mixed language (Аралас) ----------------

  setMixedMode: (on) => {
    set({ mixedMode: on });
    if (!on) {
      // reset chips to the active language
      const lang = get().lang;
      set({ selectedLangs: get().selected.map(() => lang) });
    }
  },

  setItemLang: (index, lang) => {
    const langs = [...get().selectedLangs];
    if (index >= 0 && index < langs.length) {
      langs[index] = lang;
      set({ selectedLangs: langs });
    }
  },

  // ---------------- suffix (Жалғау) ----------------

  applySuffixToLast: (suffixId, inflected, base) => {
    set({ suffixPreview: { base, inflected, suffixId } });
  },

  // ---------------- listener replay ----------------

  replayLastIn: async (targetLang) => {
    const { lastSpoken, symbols, profile } = get();
    if (!lastSpoken) return;
    const byId = new Map(symbols.map((s) => [s.id, s]));
    let text = lastSpoken.text;
    if (lastSpoken.symbolIds.length) {
      const words = lastSpoken.symbolIds.map((id) => {
        const s = byId.get(id);
        return s ? speakOf(s, targetLang) : "";
      });
      text = words.filter(Boolean).join(" ") || text;
    }
    if (text) {
      const cap = text.charAt(0).toUpperCase() + text.slice(1);
      trackEvent("replay", { text: cap }, targetLang);
      await speak(cap, {
        lang: targetLang,
        engine: engineOf(profile),
        speed: speedOf(profile),
        voiceId: voiceOf(profile),
        customUrl: customUrlOf(profile),
      });
    }
  },

  // ---------------- SOS ----------------

  openSos: () => set({ sosOpen: true }),
  closeSos: () => set({ sosOpen: false }),

  // ---------------- recordings (Ана дауысы) ----------------

  loadRecordings: async () => {
    try {
      const res = await fetch("/api/recordings");
      const data = await res.json();
      if (data.recordings) set({ recordings: data.recordings });
    } catch {
      // offline-friendly: keep previous list
    }
  },

  addRecording: async (payload) => {
    try {
      const res = await fetch("/api/recordings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.ok) {
        // refresh list (the new one replaces the old per symbol+person)
        await get().loadRecordings();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  },

  deleteRecording: async (id) => {
    set({ recordings: get().recordings.filter((r) => r.id !== id) });
    try {
      await fetch(`/api/recordings?id=${id}`, { method: "DELETE" });
    } catch {
      // keep optimistic
    }
  },

  // ---------------- schedule (Кесте) ----------------

  loadSchedule: async () => {
    try {
      const res = await fetch("/api/schedule");
      const data = await res.json();
      if (data.steps) set({ schedule: data.steps });
    } catch {
      // keep previous
    }
  },

  addScheduleStep: async (payload) => {
    try {
      const res = await fetch("/api/schedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.ok) {
        set({ schedule: [...get().schedule, data.step] });
        return true;
      }
      return false;
    } catch {
      return false;
    }
  },

  toggleScheduleStep: async (id) => {
    const step = get().schedule.find((s) => s.id === id);
    if (!step) return;
    const done = !step.done;
    set({ schedule: get().schedule.map((s) => (s.id === id ? { ...s, done } : s)) });
    try {
      await fetch(`/api/schedule/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ done }),
      });
    } catch {
      // keep optimistic
    }
  },

  deleteScheduleStep: async (id) => {
    set({ schedule: get().schedule.filter((s) => s.id !== id) });
    try {
      await fetch(`/api/schedule/${id}`, { method: "DELETE" });
    } catch {
      // keep optimistic
    }
  },

  resetScheduleDone: async () => {
    set({ schedule: get().schedule.map((s) => ({ ...s, done: false })) });
    try {
      await fetch("/api/schedule", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resetDone: true }),
      });
    } catch {
      // keep optimistic
    }
  },

  clearSchedule: async () => {
    set({ schedule: [] });
    try {
      await fetch("/api/schedule?all=1", { method: "DELETE" });
    } catch {
      // keep optimistic
    }
  },

  // ---------------- a11y ----------------

  setA11y: async (patch) => {
    const a11y = { ...get().a11y, ...patch };
    set({ a11y });
    try {
      await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          highContrast: a11y.highContrast,
          reducedMotion: a11y.reducedMotion,
          gridDensity: a11y.gridDensity,
          simpleMode: a11y.simpleMode,
          screenReader: a11y.screenReader,
          altText: a11y.altText,
          textScale: a11y.textScale,
          uiZoom: a11y.uiZoom,
          colorBlind: a11y.colorBlind,
        }),
      });
    } catch {
      // keep optimistic
    }
  },

  // ---------------- milestones (Алғашқы 100 сөз) ----------------

  checkMilestone: async () => {
    // debounce: only check every 15s per session burst
    const now = Date.now();
    if (checkMilestoneAt && now - checkMilestoneAt < 15_000) return;
    checkMilestoneAt = now;
    try {
      const res = await fetch("/api/usage/stats");
      const data = await res.json();
      // wordsTotal counts WORD TAPS ONLY (type === "word") so phrases,
      // keyboard input and old test events can never inflate the counter.
      const total: number = data.stats?.wordsTotal ?? 0;
      const key = "aytu-celebrated";
      const raw = typeof window !== "undefined" ? window.localStorage.getItem(key) : null;
      const celebrated = Number(raw) || 0;
      if (raw === null) {
        // First ever check on this device: historical words (from earlier
        // sessions / QA runs) must NOT trigger a retroactive celebration.
        // Silently mark every already-reached milestone as celebrated.
        const passed = [10, 25, 50, 100].filter((m) => total >= m).pop() ?? 0;
        if (typeof window !== "undefined") window.localStorage.setItem(key, String(passed));
        return;
      }
      for (const m of [10, 25, 50, 100]) {
        if (total >= m && celebrated < m) {
          if (typeof window !== "undefined") window.localStorage.setItem(key, String(m));
          set({ celebration: `${m}` });
          return;
        }
      }
    } catch {
      // stats unavailable — no celebration
    }
  },

  dismissCelebration: () => set({ celebration: null }),

  isFavorite: (symbolId) => get().favorites.some((f) => f.symbolId === symbolId),

  toggleFavorite: async (s) => {
    const { favorites } = get();
    const has = favorites.some((f) => f.symbolId === s.id);
    const next = has ? favorites.filter((f) => f.symbolId !== s.id) : [...favorites, { id: `t${Date.now()}`, symbolId: s.id, sortOrder: favorites.length }];
    set({ favorites: next });
    try {
      const res = await fetch("/api/favorites", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symbolIds: next.map((f) => f.symbolId) }),
      });
      const data = await res.json();
      if (data.favorites) set({ favorites: data.favorites });
    } catch {
      // optimistic state stays
    }
  },

  saveCurrentPhrase: async (name) => {
    const { selected, lang } = get();
    if (!selected.length) return false;
    const symbolIds = JSON.stringify(selected.map((s) => s.id));
    const text = selected.map((s) => speakOf(s, lang)).join(" ");
    try {
      const res = await fetch("/api/phrases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          symbolIds,
          textKk: selected.map((s) => s.speakKk).join(" "),
          textRu: selected.map((s) => s.speakRu).join(" "),
          textUz: selected.map((s) => s.speakUz).join(" "),
        }),
      });
      const data = await res.json();
      if (data.ok) {
        set({ phrases: [data.phrase, ...get().phrases] });
        return true;
      }
      return false;
    } catch {
      return false;
    }
  },

  updateProfile: async (patch) => {
    const profile = get().profile;
    if (!profile) return;
    const { regenerateShareCode, ...rest } = patch;
    set({ profile: { ...profile, ...rest } as ProfileDTO });
    try {
      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (data.profile) set({ profile: data.profile });
    } catch {
      // keep optimistic
    }
  },

  openCardPlayer: (payload) => set({ cardPlayer: { open: true, ...payload }, tab: "communicator" }),
  closeCardPlayer: () => set({ cardPlayer: null }),
}));

// recording audio cache (id -> objectURL)
const recAudioCache = new Map<string, string>();

async function fetchRecordingAudio(id: string): Promise<string> {
  const cached = recAudioCache.get(id);
  if (cached) return cached;
  const res = await fetch(`/api/recordings/audio?id=${id}`);
  if (!res.ok) throw new Error(`recording fetch failed: ${res.status}`);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  recAudioCache.set(id, url);
  return url;
}

async function playRecordingUrl(url: string): Promise<void> {
  return new Promise((resolve) => {
    const audio = new Audio(url);
    useAytu.setState({ speaking: true });
    audio.onended = () => {
      useAytu.setState({ speaking: false });
      resolve();
    };
    audio.onerror = () => {
      useAytu.setState({ speaking: false });
      resolve();
    };
    audio.play().catch(() => {
      useAytu.setState({ speaking: false });
      resolve();
    });
  });
}

let checkMilestoneAt = 0;

// wire speaking state
if (typeof window !== "undefined") {
  setSpeakingListener((speaking) => useAytu.setState({ speaking }));
}
