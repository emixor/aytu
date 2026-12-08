"use client";

/**
 * Accessibility settings (Қолжетімділік).
 * High contrast, reduced motion, grid density — persisted to the profile
 * so they follow the child's shared profile between devices.
 */

import { useAytu } from "@/lib/store";
import { t } from "@/lib/i18n";
import { Accessibility } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export function A11ySettings({ lang }: { lang: "kk" | "ru" | "uz" }) {
  const { a11y, setA11y } = useAytu();

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Accessibility className="size-5 text-primary" aria-hidden /> {t(lang, "accessibility")}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <Label htmlFor="hc" className="text-sm font-bold">
            {t(lang, "highContrast")}
          </Label>
          <Switch id="hc" checked={a11y.highContrast} onCheckedChange={(v) => setA11y({ highContrast: v })} />
        </div>
        <div className="flex items-center justify-between gap-3">
          <Label htmlFor="rm" className="text-sm font-bold">
            {t(lang, "reducedMotion")}
          </Label>
          <Switch id="rm" checked={a11y.reducedMotion} onCheckedChange={(v) => setA11y({ reducedMotion: v })} />
        </div>
        <div>
          <p className="mb-1.5 text-sm font-bold">{t(lang, "gridDensity")}</p>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={t(lang, "gridDensity")}>
            {(["auto", "3", "4", "5", "6", "8"] as const).map((g) => (
              <button
                key={g}
                onClick={() => setA11y({ gridDensity: g })}
                className={cn(
                  "aytu-focus min-h-[40px] min-w-[52px] rounded-xl border-2 px-3 text-sm font-black transition",
                  a11y.gridDensity === g
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-muted text-muted-foreground hover:border-primary/40"
                )}
                aria-pressed={a11y.gridDensity === g}
              >
                {g === "auto" ? t(lang, "gridAuto") : `${g}×${g}`}
              </button>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
