"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useAytu } from "@/lib/store";
import { t } from "@/lib/i18n";
import { CATEGORIES, CATEGORY_MAP, type CategoryKey } from "@/data/vocabulary";
import { labelOf, speakOf, phraseTextOf } from "@/lib/types";
import type { SymbolDTO } from "@/lib/types";
import { cn } from "@/lib/utils";
import { queuePreload, clearPreloadQueue } from "@/lib/preload";
import { Button } from "@/components/ui/button";
import {
  Play,
  Undo2,
  Trash2,
  Heart,
  Keyboard,
  Save,
  Star,
  X,
  Siren,
  Languages,
  Sparkles,
  Wind,
  Gamepad2,
  CalendarCheck,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { SuffixSheet } from "./SuffixSheet";
import { GameSheet } from "./GameSheet";
import { ScheduleStrip } from "./ScheduleStrip";
import { ReplayRow } from "./ReplayRow";
import { History } from "lucide-react";

/** recently-used symbol ids (localStorage, most-recent first, max 12) */
const RECENTS_KEY = "aytu-recents";
function readRecents(): string[] {
  try {
    const raw = JSON.parse(window.localStorage.getItem(RECENTS_KEY) || "[]");
    return Array.isArray(raw) ? raw.filter((x) => typeof x === "string").slice(0, 12) : [];
  } catch {
    return [];
  }
}
function pushRecent(id: string): string[] {
  const next = [id, ...readRecents().filter((x) => x !== id)].slice(0, 12);
  try {
    window.localStorage.setItem(RECENTS_KEY, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
  return next;
}

/**
 * Child Mode — the AAC communicator.
 * - phrase strip + SPEAK
 * - favorites row
 * - quick phrases
 * - category tabs + symbol grid (Fitzgerald color coding)
 * - keyboard fallback
 */

export function Communicator() {
  const {
    lang,
    symbols,
    favorites,
    phrases,
    selected,
    selectedLangs,
    mixedMode,
    activeCategory,
    speaking,
    a11y,
    setActiveCategory,
    addSymbolToPhrase,
    undoPhrase,
    clearPhrase,
    speakPhrase,
    speakWord,
    speakText,
    toggleFavorite,
    saveCurrentPhrase,
    setMixedMode,
    setItemLang,
    openSos,
  } = useAytu();

  const gridRef = useRef<HTMLDivElement>(null);
  const [suffixOpen, setSuffixOpen] = useState(false);
  const [gameOpen, setGameOpen] = useState(false);
  const [recents, setRecents] = useState<string[]>([]);

  // hydrate recently-used list on mount (microtask: keeps lint/hydration happy)
  useEffect(() => {
    queueMicrotask(() => setRecents(readRecents()));
  }, []);

  // symbols of active category
  const categorySymbols = useMemo(
    () => symbols.filter((s) => s.category === activeCategory),
    [symbols, activeCategory]
  );

  // favorites symbols
  const favSymbols = useMemo(() => {
    const byId = new Map(symbols.map((s) => [s.id, s]));
    return favorites.map((f) => byId.get(f.symbolId)).filter(Boolean) as SymbolDTO[];
  }, [favorites, symbols]);

  const quickPhrases = useMemo(() => phrases.filter((p) => p.isQuick), [phrases]);
  const customPhrases = useMemo(() => phrases.filter((p) => !p.isQuick), [phrases]);

  // preload audio for the visible category (throttled, first 8 tiles only)
  useEffect(() => {
    const { profile } = useAytu.getState();
    clearPreloadQueue();
    queuePreload(
      categorySymbols.slice(0, 8).map((s) => ({
        text: speakOf(s, lang),
        lang,
        speed: profile?.speed ?? 1,
      })),
      8
    );
  }, [categorySymbols, lang]);

  // recently-used symbols (killer row: one-tap access to the child's
  // most frequent words without hunting through categories)
  const recentSymbols = useMemo(() => {
    const byId = new Map(symbols.map((s) => [s.id, s]));
    return recents.map((id) => byId.get(id)).filter(Boolean) as SymbolDTO[];
  }, [recents, symbols]);

  const usedCategories = useMemo(() => {
    const present = new Set(symbols.map((s) => s.category));
    return CATEGORIES.filter((c) => present.has(c.key));
  }, [symbols]);

  const onTileTap = (s: SymbolDTO) => {
    speakWord(s);
    addSymbolToPhrase(s);
    setRecents(pushRecent(s.id));
  };

  const onTileLongPress = (s: SymbolDTO) => {
    toggleFavorite(s);
    const fav = useAytu.getState().isFavorite(s.id);
    toast({
      description: `${labelOf(s, lang)} — ${t(lang, fav ? "favoriteAdded" : "favoriteRemoved")}`,
      duration: 1500,
    });
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-3 px-3 py-3 sm:gap-4 sm:px-4 sm:py-4">
      {/* ---------------- tool row: SOS + Жалғау + Аралас + Тыныш + Ойын ----------------
          (hidden in simplified mode — only SOS stays) ---------------- */}
      <div className="flex flex-wrap items-center gap-1.5" role="toolbar" aria-label="tools">
        <button
          onClick={openSos}
          className="aytu-focus flex min-h-[44px] items-center gap-1.5 rounded-xl bg-red-600 px-3 text-xs font-black text-white shadow-md transition active:scale-95 hover:bg-red-700 sm:text-sm"
          aria-label={t(lang, "sosTitle")}
        >
          <Siren className="size-4" aria-hidden /> SOS
        </button>
        {!a11y.simpleMode && (
          <>
            <button
              onClick={() => setSuffixOpen(true)}
              className="aytu-focus flex min-h-[44px] items-center gap-1.5 rounded-xl border-2 border-primary/40 bg-card px-3 text-xs font-black text-primary transition active:scale-95 hover:bg-primary/10 sm:text-sm"
              aria-label={t(lang, "suffixTitle")}
            >
              <Sparkles className="size-4" aria-hidden /> {t(lang, "suffixTitle")}
            </button>
            <button
              onClick={() => setMixedMode(!mixedMode)}
              aria-pressed={mixedMode}
              className={cn(
                "aytu-focus flex min-h-[44px] items-center gap-1.5 rounded-xl border-2 px-3 text-xs font-black transition active:scale-95 sm:text-sm",
                mixedMode
                  ? "border-violet-500 bg-violet-500 text-white shadow-md"
                  : "border-violet-400/60 bg-card text-violet-600 hover:bg-violet-50"
              )}
              aria-label={t(lang, "mixedTitle")}
            >
              <Languages className="size-4" aria-hidden /> {t(lang, "mixedTitle")}
            </button>
            <button
              onClick={() => window.dispatchEvent(new Event("aytu:open-calm"))}
              className="aytu-focus flex min-h-[44px] items-center gap-1.5 rounded-xl border-2 border-sky-400/60 bg-card px-3 text-xs font-black text-sky-600 transition active:scale-95 hover:bg-sky-50 sm:text-sm"
              aria-label={t(lang, "calmTitle")}
            >
              <Wind className="size-4" aria-hidden /> {t(lang, "calmTitle")}
            </button>
            <button
              onClick={() => setGameOpen(true)}
              className="aytu-focus flex min-h-[44px] items-center gap-1.5 rounded-xl border-2 border-emerald-400/60 bg-card px-3 text-xs font-black text-emerald-600 transition active:scale-95 hover:bg-emerald-50 sm:text-sm"
              aria-label={t(lang, "gameTitle")}
            >
              <Gamepad2 className="size-4" aria-hidden /> {t(lang, "gameTitle")}
            </button>
          </>
        )}
      </div>

      {/* ---------------- schedule strip (Кесте) — hidden in simple mode ---------------- */}
      {!a11y.simpleMode && <ScheduleStrip />}

      {/* ---------------- phrase bar ---------------- */}
      <section
        aria-label="Фраза / Phrase"
        className="rounded-2xl border bg-card p-2.5 shadow-sm sm:p-3"
      >
        <div className="flex items-stretch gap-2 sm:gap-3">
          {/* selected symbols strip */}
          <div
            className="aytu-scroll flex min-h-[64px] flex-1 items-center gap-1.5 overflow-x-auto rounded-xl bg-muted/50 p-2 sm:min-h-[72px]"
            role="list"
            aria-label={t(lang, "phraseEmpty")}
          >
            {selected.length === 0 ? (
              <span className="px-2 text-sm font-semibold text-muted-foreground">
                {t(lang, "phraseEmpty")}
              </span>
            ) : (
              selected.map((s, i) => {
                const cat = CATEGORY_MAP[s.category as CategoryKey];
                const itemLang = selectedLangs[i] ?? lang;
                return (
                  <div
                    key={`${s.id}-${i}`}
                    role="listitem"
                    className="relative flex size-14 shrink-0 flex-col items-center justify-center overflow-hidden rounded-lg border-2 bg-white shadow-sm sm:size-16"
                    style={{ borderColor: cat?.color ?? "#ccc" }}
                  >
                    {mixedMode && (
                      <button
                        onClick={() => setItemLang(i, itemLang === "kk" ? "ru" : itemLang === "ru" ? "uz" : "kk")}
                        className="absolute left-0.5 top-0.5 z-10 rounded bg-violet-600 px-1 text-[8px] font-black text-white"
                        aria-label={`${t(lang, "mixedTitle")}: ${itemLang}`}
                        title={`${t(lang, "mixedTitle")} → ${itemLang}`}
                      >
                        {itemLang.toUpperCase()}
                      </button>
                    )}
                    <img src={s.image} alt={labelOf(s, lang)} className="size-9 object-contain sm:size-10" />
                    <span className="w-full truncate bg-white/90 px-0.5 text-center text-[9px] font-bold leading-tight">
                      {labelOf(s, itemLang)}
                    </span>
                  </div>
                );
              })
            )}
          </div>

          {/* controls */}
          <div className="flex flex-col justify-between gap-1.5">
            <div className="flex gap-1.5">
              <Button
                variant="outline"
                size="icon"
                className="size-9 rounded-xl aytu-focus"
                onClick={undoPhrase}
                disabled={!selected.length}
                aria-label={t(lang, "undo")}
              >
                <Undo2 className="size-4" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="size-9 rounded-xl aytu-focus"
                onClick={clearPhrase}
                disabled={!selected.length}
                aria-label={t(lang, "clear")}
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
            {/* SPEAK */}
            <button
              onClick={speakPhrase}
              disabled={!selected.length}
              className={cn(
                "aytu-focus flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--speak)] px-4 text-base font-black uppercase tracking-wide text-[var(--speak-foreground)] shadow-md transition active:scale-95 disabled:opacity-40 sm:min-w-[140px] sm:text-lg",
                speaking && "speaking-halo"
              )}
              aria-label={t(lang, "speak")}
            >
              <Play className="size-5 fill-current" aria-hidden />
              {t(lang, "speak")}
            </button>
          </div>
        </div>

        {/* save phrase */}
        {selected.length >= 2 && <SavePhraseButton lang={lang} onSave={saveCurrentPhrase} />}
      </section>

      {/* ---------------- misunderstanding controls + listener replay
          (hidden in simple mode) ---------------- */}
      {!a11y.simpleMode && <ReplayRow />}

      {/* ---------------- recently used (killer row) ---------------- */}
      {recentSymbols.length > 0 && (
        <section aria-label={t(lang, "recentlyUsed")} className="flex items-center gap-2">
          <span className="flex items-center gap-1 text-xs font-extrabold text-muted-foreground">
            <History className="size-3.5" aria-hidden />
            {t(lang, "recentlyUsed")}
          </span>
          <div className="aytu-scroll scroll-x-hint flex flex-1 gap-1.5 overflow-x-auto pb-1">
            {recentSymbols.map((s) => (
              <SymbolTile key={s.id} symbol={s} lang={lang} onTap={onTileTap} onLongPress={onTileLongPress} compact />
            ))}
          </div>
        </section>
      )}

      {/* ---------------- favorites row ---------------- */}
      {favSymbols.length > 0 && (
        <section aria-label={t(lang, "favorites")} className="flex items-center gap-2">
          <span className="flex items-center gap-1 text-xs font-extrabold text-muted-foreground">
            <Heart className="size-3.5 fill-current text-rose-500" aria-hidden />
            {t(lang, "favorites")}
          </span>
          <div className="aytu-scroll scroll-x-hint flex flex-1 gap-1.5 overflow-x-auto pb-1">
            {favSymbols.map((s) => (
              <SymbolTile key={s.id} symbol={s} lang={lang} onTap={onTileTap} onLongPress={onTileLongPress} compact />
            ))}
          </div>
        </section>
      )}

      {/* ---------------- quick phrases ---------------- */}
      {quickPhrases.length > 0 && (
        <section aria-label={t(lang, "quickPhrases")} className="flex items-center gap-2">
          <span className="flex items-center gap-1 text-xs font-extrabold text-muted-foreground">
            <Star className="size-3.5 fill-amber-400 text-amber-400" aria-hidden />
            {t(lang, "quickPhrases")}
          </span>
          <div className="aytu-scroll scroll-x-hint flex flex-1 gap-1.5 overflow-x-auto pb-1">
            {quickPhrases.map((p) => (
              <button
                key={p.id}
                onClick={() => speakText(phraseTextOf(p, lang), "quick_phrase")}
                className="aytu-focus shrink-0 rounded-full border border-primary/30 bg-primary/10 px-3 py-1.5 text-sm font-bold text-primary transition active:scale-95 hover:bg-primary/20"
              >
                {phraseTextOf(p, lang)}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* ---------------- category tabs ---------------- */}
      <div
        role="tablist"
        aria-label="Санаттар / Категории"
        className="aytu-scroll scroll-x-hint -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1"
      >
        {usedCategories.map((c) => {
          const active = activeCategory === c.key;
          return (
            <button
              key={c.key}
              role="tab"
              aria-selected={active}
              onClick={() => setActiveCategory(c.key)}
              className={cn(
                "aytu-focus flex shrink-0 items-center gap-1.5 rounded-full border-2 px-3 py-1.5 text-sm font-extrabold transition",
                active ? "text-white shadow-md" : "bg-card text-foreground hover:bg-muted"
              )}
              style={active ? { backgroundColor: c.color, borderColor: c.color } : { borderColor: c.color }}
            >
              <span className="size-2.5 rounded-full" style={{ backgroundColor: active ? "#fff" : c.color }} aria-hidden />
              {c[`label${lang === "kk" ? "Kk" : lang === "ru" ? "Ru" : "Uz"}` as const]}
            </button>
          );
        })}
      </div>

      {/* ---------------- symbol grid ---------------- */}
      <section
        ref={gridRef}
        aria-label={CATEGORY_MAP[activeCategory as CategoryKey]?.labelRu ?? "symbols"}
        className="aytu-scroll min-h-0 flex-1 overflow-y-auto rounded-2xl"
      >
        <div
          className={cn(
            "grid gap-2 pb-2",
            a11y.simpleMode
              ? "grid-cols-3"
              : cn(
                  a11y.gridDensity === "3" && "grid-cols-3",
                  a11y.gridDensity === "4" && "grid-cols-4",
                  a11y.gridDensity === "5" && "grid-cols-5",
                  a11y.gridDensity === "6" && "grid-cols-4 sm:grid-cols-6",
                  a11y.gridDensity === "8" && "grid-cols-6 sm:grid-cols-8",
                  a11y.gridDensity === "auto" && "grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7"
                )
          )}
        >
          {categorySymbols.map((s) => (
            <SymbolTile key={s.id} symbol={s} lang={lang} onTap={onTileTap} onLongPress={onTileLongPress} />
          ))}
        </div>
        {categorySymbols.length === 0 && (
          <p className="py-10 text-center text-sm font-semibold text-muted-foreground">
            {t(lang, "noDataYet")}
          </p>
        )}
      </section>

      {/* ---------------- bottom row: keyboard + my phrases ---------------- */}
      <div className="flex flex-wrap items-center gap-2">
        <KeyboardSheet lang={lang} onSpeak={speakText} />
        {customPhrases.length > 0 && <MyPhrasesSheet lang={lang} phrases={customPhrases} onSpeak={speakText} />}
      </div>

      {/* sheets */}
      <SuffixSheet open={suffixOpen} onOpenChange={setSuffixOpen} />
      <GameSheet open={gameOpen} onOpenChange={setGameOpen} />
    </div>
  );
}

// ---------------------------------------------------------------------------

function SymbolTile({
  symbol,
  lang,
  onTap,
  onLongPress,
  compact = false,
}: {
  symbol: SymbolDTO;
  lang: "kk" | "ru" | "uz";
  onTap: (s: SymbolDTO) => void;
  onLongPress: (s: SymbolDTO) => void;
  compact?: boolean;
}) {
  const cat = CATEGORY_MAP[symbol.category as CategoryKey];
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longFired = useRef(false);

  const start = () => {
    longFired.current = false;
    timer.current = setTimeout(() => {
      longFired.current = true;
      onLongPress(symbol);
    }, 700);
  };
  const end = () => {
    if (timer.current) clearTimeout(timer.current);
  };
  const click = () => {
    if (!longFired.current) onTap(symbol);
  };

  const isFav = useAytu((s) => s.favorites.some((f) => f.symbolId === symbol.id));
  const altTextOn = useAytu((s) => s.a11y.altText);
  const label = labelOf(symbol, lang);
  const catLabel = cat ? ` (${cat.labelRu})` : "";

  return (
    <button
      onClick={click}
      onPointerDown={start}
      onPointerUp={end}
      onPointerLeave={end}
      onContextMenu={(e) => e.preventDefault()}
      className={cn(
        "symbol-tile aytu-focus group relative flex touch-manipulation select-none flex-col items-center justify-center gap-1 rounded-2xl border-2 bg-card p-1.5 shadow-sm hover:shadow-md",
        compact ? "size-16 shrink-0" : "min-h-[104px] sm:min-h-[120px]"
      )}
      style={{ borderColor: cat?.color ?? "#ccc" }}
      aria-label={altTextOn ? `${label}${catLabel}` : label}
    >
      {isFav && (
        <Heart className="absolute right-1 top-1 size-3.5 fill-rose-500 text-rose-500" aria-hidden />
      )}
      { }
      <img
        src={symbol.image}
        alt={altTextOn ? `${label}${catLabel}` : ""}
        aria-hidden={altTextOn ? undefined : true}
        className={cn("pointer-events-none object-contain", compact ? "size-9" : "size-12 sm:size-14")}
        loading="lazy"
      />
      <span
        className={cn(
          "pointer-events-none w-full truncate px-0.5 text-center font-extrabold leading-tight",
          compact ? "text-[9px]" : "text-xs sm:text-sm"
        )}
      >
        {label}
      </span>
    </button>
  );
}

function SavePhraseButton({
  lang,
  onSave,
}: {
  lang: "kk" | "ru" | "uz";
  onSave: (name: string) => Promise<boolean>;
}) {
  const [open, setOpen] = useStateSafe(false);
  const [name, setName] = useStateSafe("");

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="aytu-focus mt-2 flex items-center gap-1.5 rounded-lg border border-dashed px-2.5 py-1 text-xs font-bold text-muted-foreground hover:text-foreground"
      >
        <Save className="size-3.5" aria-hidden /> {t(lang, "savePhrase")}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t(lang, "phraseName")}</DialogTitle>
          </DialogHeader>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t(lang, "phraseName")}
            maxLength={60}
            autoFocus
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              {t(lang, "cancel")}
            </Button>
            <Button
              onClick={async () => {
                if (!name.trim()) return;
                const ok = await onSave(name.trim());
                if (ok) {
                  setOpen(false);
                  setName("");
                  toast({ description: "✓ " + t(lang, "savePhrase") });
                }
              }}
            >
              {t(lang, "save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function KeyboardSheet({
  lang,
  onSpeak,
}: {
  lang: "kk" | "ru" | "uz";
  onSpeak: (text: string) => Promise<void>;
}) {
  const [open, setOpen] = useStateSafe(false);
  const [text, setText] = useStateSafe("");
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="aytu-focus flex items-center gap-1.5 rounded-full border bg-card px-3 py-1.5 text-sm font-bold hover:bg-muted"
      >
        <Keyboard className="size-4" aria-hidden /> {t(lang, "keyboard")}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t(lang, "typeToSpeak")}</DialogTitle>
          </DialogHeader>
          <Input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t(lang, "typeHere")}
            maxLength={300}
            autoFocus
            onKeyDown={async (e) => {
              if (e.key === "Enter" && text.trim()) {
                await onSpeak(text.trim());
              }
            }}
          />
          <DialogFooter>
            <Button
              onClick={() => text.trim() && onSpeak(text.trim())}
              disabled={!text.trim()}
              className="bg-[var(--speak)] text-[var(--speak-foreground)] font-black hover:bg-[var(--speak)]/90"
            >
              <Play className="size-4 fill-current" aria-hidden /> {t(lang, "speak")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function MyPhrasesSheet({
  lang,
  phrases,
  onSpeak,
}: {
  lang: "kk" | "ru" | "uz";
  phrases: import("@/lib/types").PhraseDTO[];
  onSpeak: (text: string) => Promise<void>;
}) {
  const [open, setOpen] = useStateSafe(false);
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="aytu-focus flex items-center gap-1.5 rounded-full border bg-card px-3 py-1.5 text-sm font-bold hover:bg-muted"
      >
        {t(lang, "myPhrases")} ({phrases.length})
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t(lang, "myPhrases")}</DialogTitle>
          </DialogHeader>
          <div className="max-h-80 overflow-y-auto aytu-scroll">
            {phrases.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">{t(lang, "noPhrasesYet")}</p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {phrases.map((p) => (
                  <li key={p.id} className="flex items-center gap-2 rounded-lg border p-2">
                    <button
                      onClick={() => onSpeak(phraseTextOf(p, lang))}
                      className="aytu-focus flex-1 truncate text-left text-sm font-bold hover:text-primary"
                    >
                      {phraseTextOf(p, lang)}
                    </button>
                    <button
                      onClick={async () => {
                        await fetch(`/api/phrases/${p.id}`, { method: "DELETE" });
                        useAytu.setState({ phrases: useAytu.getState().phrases.filter((x) => x.id !== p.id) });
                      }}
                      className="aytu-focus rounded-md p-1.5 text-muted-foreground hover:text-destructive"
                      aria-label={t(lang, "delete")}
                    >
                      <X className="size-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** tiny local state helper to keep dialogs readable */
function useStateSafe<T>(initial: T): [T, (v: T) => void] {
  const [v, setV] = useState(initial);
  return [v, setV];
}
