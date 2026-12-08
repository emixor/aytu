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

export type TabId = "communicator" | "parent" | "arcards" | "ttslab" | "about";

export interface PhraseItem {
  symbol: SymbolDTO;
}

interface AytuState {
  // data
  symbols: SymbolDTO[];
  phrases: PhraseDTO[];
  favorites: FavoriteDTO[];
  profile: ProfileDTO | null;
  voicesInfo: { localServiceUp: boolean } | null;

  // ui
  tab: TabId;
  lang: Lang;
  speaking: boolean;
  loading: boolean;
  loadedAt: number | null;

  // phrase bar
  selected: SymbolDTO[];
  activeCategory: string;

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
  speakText: (text: string, type?: "keyboard" | "quick_phrase") => Promise<void>;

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

  tab: "communicator",
  lang: "kk",
  speaking: false,
  loading: false,
  loadedAt: null,

  selected: [],
  activeCategory: "core",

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
      const sym = await symRes.json();
      const phr = await phrRes.json();
      const fav = await favRes.json();
      const prof = await profRes.json();
      const voi = await voicesRes.json();

      const symbols: SymbolDTO[] = sym.symbols ?? [];
      const profile: ProfileDTO | null = prof.profile ?? null;

      set({
        symbols,
        phrases: phr.phrases ?? [],
        favorites: fav.favorites ?? [],
        profile,
        voicesInfo: { localServiceUp: voi.localServiceUp ?? false },
        lang: (profile?.language as Lang) || "kk",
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
    const { selected } = get();
    if (selected.length >= 9) return; // phrase strip capacity
    set({ selected: [...selected, s] });
  },

  undoPhrase: () => {
    const { selected } = get();
    set({ selected: selected.slice(0, -1) });
  },

  clearPhrase: () => set({ selected: [] }),

  speakPhrase: async () => {
    const { selected, lang, profile } = get();
    if (!selected.length) return;
    const text = selected.map((s) => speakOf(s, lang)).join(" ");
    const textCapitalized = text.charAt(0).toUpperCase() + text.slice(1);
    trackEvent("phrase", { text: textCapitalized, symbolId: selected[selected.length - 1]?.id }, lang);
    await speak(textCapitalized, {
      lang,
      engine: engineOf(profile),
      speed: speedOf(profile),
      voiceId: voiceOf(profile),
    });
  },

  speakWord: async (s) => {
    const { lang, profile } = get();
    const text = speakOf(s, lang);
    trackEvent("word", { symbolId: s.id, text }, lang);
    await speak(text, {
      lang,
      engine: engineOf(profile),
      speed: speedOf(profile),
      voiceId: voiceOf(profile),
    });
  },

  speakText: async (text, type = "keyboard") => {
    const { lang, profile } = get();
    trackEvent(type, { text }, lang);
    await speak(text, {
      lang,
      engine: engineOf(profile),
      speed: speedOf(profile),
      voiceId: voiceOf(profile),
    });
  },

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

// wire speaking state
if (typeof window !== "undefined") {
  setSpeakingListener((speaking) => useAytu.setState({ speaking }));
}
