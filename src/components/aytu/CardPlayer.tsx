"use client";

import { useEffect, useRef } from "react";
import { useAytu } from "@/lib/store";
import { t } from "@/lib/i18n";
import { labelOf } from "@/lib/types";
import { CATEGORY_MAP, type CategoryKey } from "@/data/vocabulary";
import { Button } from "@/components/ui/button";
import { Play, X } from "lucide-react";

/**
 * CardPlayer — full-screen overlay shown when an AR card QR is scanned
 * (/?card=...&say=...&lang=...). Auto-speaks the word once data is ready;
 * also offers a big replay button (autoplay policies vary).
 * Animations are pure CSS (fade/scale) to keep the bundle lean.
 */
export function CardPlayer() {
  const { cardPlayer, closeCardPlayer, symbols, lang, speakText } = useAytu();
  const spokeRef = useRef(false);

  const symbol = cardPlayer?.symbolId ? symbols.find((s) => s.id === cardPlayer.symbolId) : undefined;
  const sayText = cardPlayer?.say || "";
  const cardLang = cardPlayer?.lang ?? lang;

  useEffect(() => {
    if (cardPlayer?.open && !spokeRef.current && sayText) {
      const timer = setTimeout(() => {
        spokeRef.current = true;
        useAytu.setState({ lang: cardLang });
        speakText(sayText, "ar_card");
      }, 350);
      return () => clearTimeout(timer);
    }
    if (!cardPlayer?.open) spokeRef.current = false;
  }, [cardPlayer?.open, sayText, cardLang, speakText]);

  // Escape closes; opening cleans the deep-link params from the URL
  useEffect(() => {
    if (!cardPlayer?.open) return;
    window.history.replaceState({}, "", "/");
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") useAytu.getState().closeCardPlayer();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cardPlayer?.open]);

  if (!cardPlayer?.open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex animate-in fade-in duration-200 flex-col items-center justify-center gap-6 bg-white p-6 text-center dark:bg-zinc-950"
      role="dialog"
      aria-label={t(lang, "arScanTitle")}
    >
      <button
        onClick={closeCardPlayer}
        className="absolute right-4 top-4 rounded-full border bg-white/80 p-2 text-foreground dark:bg-zinc-900/80 aytu-focus"
        aria-label={t(lang, "close")}
      >
        <X className="size-5" />
      </button>

      <p className="text-sm font-black uppercase tracking-widest text-primary">
        AYTU+ · {t(lang, "arScanTitle")}
      </p>

      {symbol ? (
        <div className="flex animate-in zoom-in-95 duration-300 flex-col items-center gap-4">
          <div
            className="flex size-56 items-center justify-center rounded-3xl border-4 bg-white p-4 shadow-xl sm:size-72"
            style={{ borderColor: CATEGORY_MAP[symbol.category as CategoryKey]?.color }}
          >
            { }
            <img src={symbol.image} alt={labelOf(symbol, cardLang)} className="size-full object-contain" />
          </div>
          <p className="max-w-md break-words text-4xl font-black sm:text-6xl">
            {labelOf(symbol, cardLang)}
          </p>
        </div>
      ) : (
        <p className="max-w-lg break-words text-4xl font-black sm:text-6xl">{sayText}</p>
      )}

      <Button
        size="lg"
        onClick={() => speakText(sayText, "ar_card")}
        className="h-16 gap-3 rounded-2xl bg-[var(--speak)] px-8 text-xl font-black uppercase text-[var(--speak-foreground)] shadow-lg active:scale-95"
      >
        <Play className="size-7 fill-current" />
        {t(cardLang, "speak")}
      </Button>
    </div>
  );
}
