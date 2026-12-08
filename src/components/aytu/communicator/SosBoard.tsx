"use client";

/**
 * SOS / Emergency board (ЖЕДЕЛ КӨМЕК).
 * Always reachable in two taps: SOS button in the communicator toolbar →
 * full-screen board with:
 *  - big emergency phrases (help / hurts / toilet / medicine / lost / scared)
 *  - body map (SVG, 8 tappable regions) + 5-point pain scale
 *  - "I can't speak" explanation for strangers (112 note)
 *
 * Every action speaks immediately — a non-speaking child must be able to
 * say "it hurts" in a polyclinic queue with zero navigation.
 */

import { useState } from "react";
import { useAytu } from "@/lib/store";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { X, Siren, Phone, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";

const SOS_PHRASES = [
  { key: "sosHelp", emoji: "🙋", color: "#DC2626" },
  { key: "sosHurts", emoji: "🤕", color: "#EA580C" },
  { key: "sosToilet", emoji: "🚻", color: "#0891B2" },
  { key: "sosMedicine", emoji: "💊", color: "#7C3AED" },
  { key: "sosLost", emoji: "🧭", color: "#D97706" },
  { key: "sosCallParent", emoji: "📞", color: "#16A34A" },
  { key: "sosDontUnderstand", emoji: "❓", color: "#DB2777" },
  { key: "sosScared", emoji: "😨", color: "#4F46E5" },
] as const;

const BODY_PARTS = [
  { key: "sosBodyHead", emoji: "🧠", x: 50, y: 8 },
  { key: "sosBodyEar", emoji: "👂", x: 34, y: 16 },
  { key: "sosBodyTooth", emoji: "🦷", x: 66, y: 16 },
  { key: "sosBodyThroat", emoji: "🗣️", x: 50, y: 26 },
  { key: "sosBodyArm", emoji: "💪", x: 22, y: 42 },
  { key: "sosBodyTummy", emoji: "🫃", x: 50, y: 45 },
  { key: "sosBodyBack", emoji: "🧍", x: 78, y: 45 },
  { key: "sosBodyLeg", emoji: "🦵", x: 50, y: 74 },
] as const;

const PAIN_FACES = ["🙂", "🙁", "☹️", "😖", "😭"];

export function SosBoard() {
  const { sosOpen, closeSos, speakText, lang } = useAytu();
  const [bodyPart, setBodyPart] = useState<string | null>(null);
  const [painLevel, setPainLevel] = useState<number | null>(null);

  if (!sosOpen) return null;

  const say = (text: string) => speakText(text, "sos");

  const sayBodyPart = (label: string) => {
    setBodyPart(label);
    setPainLevel(null);
    say(`${t(lang, "sosHurts")} — ${label.toLowerCase()}`);
  };

  const sayPain = (level: number) => {
    setPainLevel(level);
    const part = bodyPart ? ` (${bodyPart.toLowerCase()})` : "";
    say(`${t(lang, "sosHurts")}${part} — ${PAIN_LABELS(lang, level)}`);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t(lang, "sosTitle")}
      className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-white aytu-scroll"
    >
      {/* header */}
      <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b-4 border-red-600 bg-red-600 px-3 py-2.5 text-white shadow-md">
        <div className="flex items-center gap-2">
          <Siren className="size-6 animate-pulse" aria-hidden />
          <h2 className="text-lg font-black tracking-wide sm:text-xl">{t(lang, "sosTitle")}</h2>
        </div>
        <Button
          variant="secondary"
          size="icon"
          className="size-10 rounded-xl bg-white/15 text-white hover:bg-white/25"
          onClick={closeSos}
          aria-label={t(lang, "close")}
        >
          <X className="size-5" />
        </Button>
      </div>

      <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-3 py-4 pb-10">
        {/* explanation card for strangers */}
        <div className="rounded-xl border-2 border-red-300 bg-red-50 p-3 text-center">
          <p className="text-sm font-bold text-red-900 sm:text-base">
            {t(lang, "sosCantSpeak")} · AYTU+ AAC
          </p>
          <p className="mt-0.5 flex items-center justify-center gap-1 text-xs font-semibold text-red-700">
            <Phone className="size-3.5" aria-hidden /> 112 · {t(lang, "sosCallParent")}
          </p>
        </div>

        {/* big phrases */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {SOS_PHRASES.map((p) => (
            <button
              key={p.key}
              onClick={() => say(t(lang, p.key))}
              className="aytu-focus flex min-h-[92px] flex-col items-center justify-center gap-1.5 rounded-2xl border-2 bg-white p-2 text-white shadow-md transition active:scale-95"
              style={{ backgroundColor: p.color, borderColor: p.color }}
              aria-label={t(lang, p.key)}
            >
              <span className="text-3xl" aria-hidden>{p.emoji}</span>
              <span className="px-1 text-center text-[11px] font-black leading-tight sm:text-xs">
                {t(lang, p.key)}
              </span>
            </button>
          ))}
        </div>

        {/* body map */}
        <section aria-label={t(lang, "sosBodyWhere")} className="rounded-2xl border bg-card p-3">
          <h3 className="mb-2 flex items-center gap-1.5 text-sm font-extrabold">
            <MapPin className="size-4 text-red-600" aria-hidden /> {t(lang, "sosBodyWhere")}
          </h3>
          <div className="relative mx-auto aspect-[4/5] w-full max-w-[300px]">
            {/* simple body silhouette */}
            <svg viewBox="0 0 100 100" className="absolute inset-0 size-full" aria-hidden>
              <ellipse cx="50" cy="10" rx="9" ry="10" fill="#FEE2E2" stroke="#DC2626" strokeWidth="1.2" />
              <rect x="42" y="20" width="16" height="12" rx="5" fill="#FEE2E2" stroke="#DC2626" strokeWidth="1.2" />
              <rect x="24" y="32" width="52" height="34" rx="12" fill="#FEE2E2" stroke="#DC2626" strokeWidth="1.2" />
              <rect x="8" y="34" width="14" height="30" rx="7" fill="#FEE2E2" stroke="#DC2626" strokeWidth="1.2" />
              <rect x="78" y="34" width="14" height="30" rx="7" fill="#FEE2E2" stroke="#DC2626" strokeWidth="1.2" />
              <rect x="34" y="64" width="14" height="32" rx="7" fill="#FEE2E2" stroke="#DC2626" strokeWidth="1.2" />
              <rect x="52" y="64" width="14" height="32" rx="7" fill="#FEE2E2" stroke="#DC2626" strokeWidth="1.2" />
            </svg>
            {BODY_PARTS.map((bp) => (
              <button
                key={bp.key}
                onClick={() => sayBodyPart(t(lang, bp.key))}
                className={cn(
                  "aytu-focus absolute flex size-11 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border-2 bg-white text-lg shadow transition active:scale-90 sm:size-12",
                  bodyPart === t(lang, bp.key) ? "border-red-600 ring-4 ring-red-200" : "border-red-200 hover:border-red-400"
                )}
                style={{ left: `${bp.x}%`, top: `${bp.y}%` }}
                aria-label={t(lang, bp.key)}
              >
                <span aria-hidden>{bp.emoji}</span>
              </button>
            ))}
          </div>
          {bodyPart && (
            <p className="mt-1 text-center text-sm font-bold text-red-700">
              {t(lang, "sosSays")}: {bodyPart}
            </p>
          )}
        </section>

        {/* pain scale */}
        <section aria-label={t(lang, "sosPainLevel")} className="rounded-2xl border bg-card p-3">
          <h3 className="mb-2 text-sm font-extrabold">{t(lang, "sosPainLevel")}</h3>
          <div className="flex items-end justify-between gap-1.5">
            {PAIN_FACES.map((face, i) => {
              const level = i + 1;
              return (
                <button
                  key={i}
                  onClick={() => sayPain(level)}
                  className={cn(
                    "aytu-focus flex flex-1 flex-col items-center gap-0.5 rounded-xl border-2 bg-white py-2 transition active:scale-95",
                    painLevel === level ? "border-red-600 ring-4 ring-red-200" : "border-muted hover:border-red-300"
                  )}
                  aria-label={`${t(lang, "sosPainLevel")} ${level}/5`}
                >
                  <span className="text-2xl sm:text-3xl" aria-hidden>{face}</span>
                  <span className="text-[10px] font-bold text-muted-foreground">
                    {level === 1 ? t(lang, "sosPain1") : level === 5 ? t(lang, "sosPain5") : level}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}

function PAIN_LABELS(lang: "kk" | "ru" | "uz", level: number): string {
  if (level <= 1) return t(lang, "intensity1");
  if (level <= 3) return t(lang, "intensity3");
  return t(lang, "intensity5");
}
