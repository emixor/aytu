"use client";

/**
 * Алғашқы 100 сөз — milestone tracker card for the parent dashboard.
 * Shows progress toward 10/25/50/100 communicated events with the next
 * milestone highlighted (visible progress parents never get otherwise).
 */

import { useEffect, useState } from "react";
import { useAytu } from "@/lib/store";
import { t } from "@/lib/i18n";
import { Trophy } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

const MILESTONES = [10, 25, 50, 100];

export function MilestoneCard({ total }: { total: number }) {
  const { lang } = useAytu();
  const next = MILESTONES.find((m) => total < m) ?? null;
  const prev = [...MILESTONES].reverse().find((m) => total >= m) ?? 0;
  const pct = next ? Math.min(100, Math.round((total / next) * 100)) : 100;

  return (
    <Card className="border-amber-300/60 bg-amber-50/40">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Trophy className="size-5 text-amber-500" aria-hidden /> {t(lang, "milestones")}
        </CardTitle>
        <p className="text-xs font-semibold text-muted-foreground">{t(lang, "milestonesHint")}</p>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="flex items-baseline gap-2">
          <span className="text-3xl font-black text-amber-600">{total}</span>
          <span className="text-sm font-bold text-muted-foreground">{t(lang, "wordsSaid")}</span>
          {next && (
            <span className="ml-auto text-xs font-extrabold text-amber-700">
              {t(lang, "milestoneNext")}: {next}
            </span>
          )}
        </div>
        <Progress value={pct} className="h-3 bg-amber-100" aria-label={`${pct}%`} />
        <div className="flex items-center justify-between">
          {MILESTONES.map((m) => {
            const reached = total >= m;
            return (
              <div key={m} className="flex flex-col items-center gap-1">
                <span
                  className={cn(
                    "flex size-10 items-center justify-center rounded-full border-2 text-xs font-black",
                    reached
                      ? "border-amber-500 bg-amber-500 text-white"
                      : "border-muted bg-card text-muted-foreground"
                  )}
                  aria-label={`${m} ${reached ? "✓" : ""}`}
                >
                  {reached ? "✓" : m}
                </span>
                <span className="text-[9px] font-bold text-muted-foreground">{m}</span>
              </div>
            );
          })}
        </div>
        {/* keep prev referenced for future confetti replay */}
        <span className="sr-only">previous milestone: {prev}</span>
      </CardContent>
    </Card>
  );
}
