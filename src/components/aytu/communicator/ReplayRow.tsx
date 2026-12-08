"use client";

/**
 * Misunderstanding controls + listener replay (GPT Astra's recommendation).
 * Pinned next to the phrase bar:
 *  - ЖОҚ (No) / БАСҚА (Something else) / КҮТЕ ТҰР (Please wait) — the child
 *    can correct a misunderstanding without rebuilding the phrase.
 *  - Replay chips: repeat the last message in kk/ru/uz for a listener who
 *    speaks another language (child's board language stays unchanged).
 */

import { useAytu } from "@/lib/store";
import { t } from "@/lib/i18n";
import { LANGS } from "@/lib/i18n";
import { Ban, Repeat2 } from "lucide-react";
import { cn } from "@/lib/utils";

export function ReplayRow() {
  const { lang, lastSpoken, speakText, replayLastIn } = useAytu();

  if (!lastSpoken) return null;

  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="replay">
      {/* correction buttons */}
      <button
        onClick={() => speakText(t(lang, "ctrlNo"), "quick_phrase")}
        className="aytu-focus flex min-h-[40px] items-center gap-1 rounded-full border-2 border-red-400 bg-red-50 px-3 text-xs font-black text-red-700 transition active:scale-95 hover:bg-red-100"
      >
        <Ban className="size-3.5" aria-hidden /> {t(lang, "ctrlNo")}
      </button>
      <button
        onClick={() => speakText(t(lang, "ctrlOther"), "quick_phrase")}
        className="aytu-focus flex min-h-[40px] items-center rounded-full border-2 border-amber-400 bg-amber-50 px-3 text-xs font-black text-amber-700 transition active:scale-95 hover:bg-amber-100"
      >
        {t(lang, "ctrlOther")}
      </button>
      <button
        onClick={() => speakText(t(lang, "ctrlWait"), "quick_phrase")}
        className="aytu-focus flex min-h-[40px] items-center rounded-full border-2 border-sky-400 bg-sky-50 px-3 text-xs font-black text-sky-700 transition active:scale-95 hover:bg-sky-100"
      >
        {t(lang, "ctrlWait")}
      </button>

      {/* replay in other languages */}
      {LANGS.filter((l) => l.code !== lastSpoken.lang).map((l) => (
        <button
          key={l.code}
          onClick={() => replayLastIn(l.code)}
          className={cn(
            "aytu-focus flex min-h-[40px] items-center gap-1 rounded-full border bg-card px-3 text-xs font-black text-muted-foreground transition active:scale-95 hover:border-primary/40 hover:text-foreground"
          )}
          aria-label={`${t(lang, "replayIn")}: ${l.native}`}
          title={`${t(lang, "replayIn")}: ${l.native}`}
        >
          <Repeat2 className="size-3.5" aria-hidden /> {l.short}
        </button>
      ))}
    </div>
  );
}
