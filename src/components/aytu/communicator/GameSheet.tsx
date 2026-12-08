"use client";

/**
 * Тыңда және тап — "Listen & find" receptive vocabulary game.
 * The app speaks a word; the child taps the matching pictogram.
 * 6 rounds from the current category, score + gentle feedback.
 * Doubles as a receptive-vocabulary check specialists can score.
 */

import { useEffect, useMemo, useState } from "react";
import { useAytu } from "@/lib/store";
import { t } from "@/lib/i18n";
import { CATEGORY_MAP, type CategoryKey } from "@/data/vocabulary";
import { labelOf, speakOf } from "@/lib/types";
import type { SymbolDTO } from "@/lib/types";
import { Gamepad2, Play, X } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

const ROUNDS = 6;
const CHOICES = 6;

export function GameSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { lang, symbols, speakText, activeCategory } = useAytu();
  const [round, setRound] = useState(0);
  const [score, setScore] = useState(0);
  const [target, setTarget] = useState<SymbolDTO | null>(null);
  const [choices, setChoices] = useState<SymbolDTO[]>([]);
  const [feedback, setFeedback] = useState<"idle" | "correct" | "wrong">("idle");
  const [finished, setFinished] = useState(false);

  const pool = useMemo(
    () => symbols.filter((s) => s.category === activeCategory),
    [symbols, activeCategory]
  );

  // reset when the dialog opens (adjust-state-during-render, no effect)
  const [prevOpen, setPrevOpen] = useState(false);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setRound(0);
      setScore(0);
      setFinished(false);
      setTarget(null);
      setChoices([]);
      setFeedback("idle");
    }
  }

  const nextRound = () => {
    if (round >= ROUNDS) {
      setFinished(true);
      return;
    }
    const shuffled = [...pool].sort(() => Math.random() - 0.5);
    const picked = shuffled.slice(0, CHOICES);
    const tgt = picked[Math.floor(Math.random() * Math.min(picked.length, CHOICES))];
    setChoices(picked);
    setTarget(tgt);
    setFeedback("idle");
    if (tgt) {
      setTimeout(() => speakText(speakOf(tgt, lang)), 350);
    }
  };

  // start a round whenever open with no active target (async via timeout —
  // avoids synchronous setState inside the effect body)
  useEffect(() => {
    if (open && !target && !finished && pool.length >= 3 && round < ROUNDS) {
      const timer = setTimeout(nextRound, 60);
      return () => clearTimeout(timer);
    }
  }, [open, target, finished, round, pool.length]);

  const answer = (s: SymbolDTO) => {
    if (!target || feedback !== "idle") return;
    if (s.id === target.id) {
      setFeedback("correct");
      setScore((v) => v + 1);
      speakText(t(lang, "gameCorrect"), "quick_phrase");
    } else {
      setFeedback("wrong");
    }
    setTimeout(() => {
      setTarget(null);
      setRound((r) => {
        const nr = r + 1;
        if (nr >= ROUNDS) setFinished(true);
        return nr;
      });
    }, 900);
  };

  const cat = CATEGORY_MAP[activeCategory as CategoryKey];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto aytu-scroll sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Gamepad2 className="size-5 text-primary" aria-hidden /> {t(lang, "gameTitle")}
          </DialogTitle>
        </DialogHeader>

        {finished ? (
          <div className="flex flex-col items-center gap-3 py-6">
            <p className="text-4xl" aria-hidden>{score === ROUNDS ? "🏆" : score >= ROUNDS / 2 ? "🎉" : "💪"}</p>
            <p className="text-lg font-black">{t(lang, "gameFinish")}</p>
            <p className="text-3xl font-black text-primary">
              {score} / {ROUNDS}
            </p>
            <button
              onClick={() => {
                setRound(0);
                setScore(0);
                setFinished(false);
                setTarget(null);
                setFeedback("idle");
              }}
              className="aytu-focus rounded-xl bg-primary px-4 py-2.5 text-sm font-black text-primary-foreground"
            >
              {t(lang, "gameStart")}
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between text-xs font-bold text-muted-foreground">
              <span>
                {t(lang, "gameScore")}: {score} · {round + 1}/{ROUNDS}
              </span>
              <span>{t(lang, "gameHint")}</span>
            </div>

            {feedback !== "idle" && (
              <p
                className={cn(
                  "rounded-lg px-3 py-2 text-center text-sm font-black",
                  feedback === "correct" ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-800"
                )}
                role="status"
              >
                {feedback === "correct" ? t(lang, "gameCorrect") : t(lang, "gameWrong")}
              </p>
            )}

            {target && (
              <button
                onClick={() => speakText(speakOf(target, lang))}
                className="aytu-focus mx-auto flex items-center gap-2 rounded-full bg-[var(--speak)] px-5 py-2.5 font-black text-[var(--speak-foreground)]"
                aria-label={t(lang, "ttsPlay")}
              >
                <Play className="size-4 fill-current" aria-hidden /> {speakOf(target, lang)}
              </button>
            )}

            <div className="grid grid-cols-3 gap-2">
              {choices.map((s) => {
                const c = CATEGORY_MAP[s.category as CategoryKey];
                const isTarget = target?.id === s.id;
                return (
                  <button
                    key={s.id}
                    onClick={() => answer(s)}
                    className={cn(
                      "aytu-focus flex min-h-[88px] flex-col items-center justify-center gap-1 rounded-xl border-2 bg-card p-1.5 transition active:scale-95",
                      feedback === "correct" && isTarget
                        ? "border-green-500 ring-4 ring-green-200"
                        : feedback === "wrong" && !isTarget
                          ? "opacity-60"
                          : "border-muted hover:border-primary/50"
                    )}
                    style={{ borderColor: feedback === "idle" ? c?.color : undefined }}
                    aria-label={labelOf(s, lang)}
                  >
                    <img src={s.image} alt="" aria-hidden className="size-11 object-contain" />
                    <span className="w-full truncate text-center text-[10px] font-extrabold">
                      {labelOf(s, lang)}
                    </span>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
