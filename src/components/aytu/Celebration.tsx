"use client";

/**
 * Алғашқы 100 сөз — milestone celebration overlay.
 * Triggered by the store when total usage crosses 10/25/50/100.
 * Simple confetti + the milestone number; auto-dismisses after 4s.
 */

import { useEffect, useState } from "react";
import { useAytu } from "@/lib/store";
import { t } from "@/lib/i18n";

export function Celebration() {
  const { celebration, dismissCelebration, lang } = useAytu();
  const [pieces, setPieces] = useState<{ left: number; delay: number; color: string; emoji: string }[]>([]);

  useEffect(() => {
    if (celebration) {
      const colors = ["#EAB308", "#22C55E", "#EC4899", "#3B82F6", "#F97316"];
      const emojis = ["🎉", "⭐", "🎊", "💛", "🎈"];
      setPieces(
        Array.from({ length: 36 }, (_, i) => ({
          left: Math.random() * 100,
          delay: Math.random() * 0.8,
          color: colors[i % colors.length],
          emoji: Math.random() > 0.5 ? emojis[i % emojis.length] : "",
        }))
      );
      const timer = setTimeout(dismissCelebration, 4000);
      return () => clearTimeout(timer);
    }
  }, [celebration, dismissCelebration]);

  if (!celebration) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/30 backdrop-blur-sm"
      onClick={dismissCelebration}
    >
      {/* confetti */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
        {pieces.map((p, i) => (
          <span
            key={i}
            className="absolute -top-6 text-lg"
            style={{
              left: `${p.left}%`,
              animation: `confetti-fall ${1.8 + Math.random()}s linear ${p.delay}s forwards`,
              color: p.color,
            }}
          >
            {p.emoji || "▮"}
          </span>
        ))}
      </div>

      <div className="mx-4 rounded-3xl border-4 border-amber-400 bg-white p-8 text-center shadow-2xl">
        <p className="text-6xl font-black text-primary">{celebration}</p>
        <p className="mt-2 text-lg font-extrabold">{t(lang, "wordsSaid")} 🎉</p>
        <p className="mt-1 text-sm font-bold text-muted-foreground">{t(lang, "milestonesHint")}</p>
      </div>

      <style>{`
        @keyframes confetti-fall {
          0% { transform: translateY(-20px) rotate(0deg); opacity: 1; }
          100% { transform: translateY(110vh) rotate(540deg); opacity: 0.7; }
        }
      `}</style>
    </div>
  );
}
