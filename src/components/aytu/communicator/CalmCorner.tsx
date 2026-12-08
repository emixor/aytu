"use client";

/**
 * Тыныш (calm corner) — sensory-overload support screen.
 * Dimmed, low-stimulation: one giant "I need a break" button and a slow
 * breathing circle (4s in / 4s out) with a 60-second countdown.
 * Respects reduced-motion (no pulse animation when enabled).
 */

import { useEffect, useState } from "react";
import { useAytu } from "@/lib/store";
import { t } from "@/lib/i18n";
import { X, Wind } from "lucide-react";
import { Button } from "@/components/ui/button";

export function CalmCorner() {
  const { a11y, lang, speakText, sosOpen } = useAytu();
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<"in" | "out">("in");
  const [secondsLeft, setSecondsLeft] = useState(60);

  useEffect(() => {
    if (!open) return;
    const breathe = setInterval(() => setPhase((p) => (p === "in" ? "out" : "in")), 4000);
    const tick = setInterval(() => setSecondsLeft((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => {
      clearInterval(breathe);
      clearInterval(tick);
    };
  }, [open]);

  // expose open/close through the store toolbar
  useEffect(() => {
    const handler = () => setOpen(true);
    window.addEventListener("aytu:open-calm", handler);
    return () => window.removeEventListener("aytu:open-calm", handler);
  }, []);

  if (!open || sosOpen) return null;

  const reduced = a11y.reducedMotion;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t(lang, "calmTitle")}
      className="fixed inset-0 z-50 flex flex-col bg-[#0f172a]/95 text-slate-100"
    >
      <div className="flex items-center justify-between px-3 py-2.5">
        <div className="flex items-center gap-2">
          <Wind className="size-5 text-sky-300" aria-hidden />
          <h2 className="text-lg font-black tracking-wide">{t(lang, "calmTitle")}</h2>
        </div>
        <Button
          variant="secondary"
          size="icon"
          className="size-10 rounded-xl bg-white/10 text-slate-100 hover:bg-white/20"
          onClick={() => setOpen(false)}
          aria-label={t(lang, "calmExit")}
        >
          <X className="size-5" />
        </Button>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center gap-8 px-4 pb-10">
        {/* breathing circle */}
        <div className="relative flex size-56 items-center justify-center sm:size-72" aria-hidden>
          <div
            className={cnCircle(reduced)}
            style={{
              animation: reduced ? undefined : `breathe ${phase === "in" ? "4s" : "4s"} ease-in-out`,
              transform: reduced ? undefined : `scale(${phase === "in" ? 1 : 0.65})`,
              transition: "transform 4s ease-in-out",
            }}
          />
          <span className="absolute text-base font-bold text-sky-200">
            {phase === "in" ? t(lang, "calmBreatheIn") : t(lang, "calmBreatheOut")}
          </span>
        </div>

        <p className="text-5xl font-black tabular-nums text-slate-300" aria-label={`${secondsLeft}s`}>
          {secondsLeft}
        </p>

        <button
          onClick={() => speakText(t(lang, "calmBreak"), "sos")}
          className="aytu-focus min-h-[72px] w-full max-w-md rounded-3xl border-2 border-sky-400/60 bg-sky-500/20 px-6 text-xl font-black tracking-wide text-sky-100 transition active:scale-95"
        >
          {t(lang, "calmBreak")}
        </button>
      </div>
    </div>
  );
}

function cnCircle(reduced: boolean): string {
  return `absolute inset-0 rounded-full border-4 border-sky-400/50 bg-sky-500/10 ${reduced ? "" : ""}`;
}
