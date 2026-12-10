"use client";

/**
 * Accessibility suite (Қолжетімділік).
 * Reduced motion, high contrast, simplified UI, screen-reader support,
 * image alt text, text size, UI zoom, colorblind modes, grid density —
 * all persisted to the profile so they follow the child between devices.
 */

import { useAytu } from "@/lib/store";
import { t } from "@/lib/i18n";
import { Accessibility } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

const TEXT_SCALES = [0.85, 1, 1.15, 1.3, 1.5];
const ZOOM_STEPS = [0.9, 1, 1.1, 1.25];
const CB_MODES = [
  { key: "none", labelKey: "cbNone" },
  { key: "protanopia", labelKey: "cbProtanopia" },
  { key: "deuteranopia", labelKey: "cbDeuteranopia" },
  { key: "tritanopia", labelKey: "cbTritanopia" },
] as const;

function ToggleRow({
  id,
  label,
  hint,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <Label htmlFor={id} className="text-sm font-bold">
          {label}
        </Label>
        {hint && <p className="text-xs font-semibold text-muted-foreground">{hint}</p>}
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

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
        <ToggleRow
          id="rm"
          label={t(lang, "reducedMotion")}
          checked={a11y.reducedMotion}
          onChange={(v) => setA11y({ reducedMotion: v })}
        />
        <ToggleRow
          id="hc"
          label={t(lang, "highContrast")}
          checked={a11y.highContrast}
          onChange={(v) => setA11y({ highContrast: v })}
        />
        <ToggleRow
          id="sm"
          label={t(lang, "a11ySimpleMode")}
          hint={t(lang, "a11ySimpleModeHint")}
          checked={a11y.simpleMode}
          onChange={(v) => setA11y({ simpleMode: v })}
        />
        <ToggleRow
          id="sr"
          label={t(lang, "a11yScreenReader")}
          hint={t(lang, "a11yScreenReaderHint")}
          checked={a11y.screenReader}
          onChange={(v) => setA11y({ screenReader: v })}
        />
        <ToggleRow
          id="at"
          label={t(lang, "a11yAltText")}
          hint={t(lang, "a11yAltTextHint")}
          checked={a11y.altText}
          onChange={(v) => setA11y({ altText: v })}
        />

        {/* text size */}
        <div>
          <p className="mb-1.5 text-sm font-bold">{t(lang, "a11yTextSize")}</p>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={t(lang, "a11yTextSize")}>
            {TEXT_SCALES.map((s) => (
              <button
                key={s}
                onClick={() => setA11y({ textScale: s })}
                className={cn(
                  "aytu-focus min-h-[40px] min-w-[52px] rounded-xl border-2 px-3 text-sm font-black transition",
                  a11y.textScale === s
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-muted text-muted-foreground hover:border-primary/40"
                )}
                aria-pressed={a11y.textScale === s}
                style={{ fontSize: `${0.7 * s}rem` }}
              >
                {Math.round(s * 100)}%
              </button>
            ))}
          </div>
        </div>

        {/* UI zoom */}
        <div>
          <p className="mb-1.5 text-sm font-bold">{t(lang, "a11yZoom")}</p>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={t(lang, "a11yZoom")}>
            {ZOOM_STEPS.map((s) => (
              <button
                key={s}
                onClick={() => setA11y({ uiZoom: s })}
                className={cn(
                  "aytu-focus min-h-[40px] min-w-[52px] rounded-xl border-2 px-3 text-sm font-black transition",
                  a11y.uiZoom === s
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-muted text-muted-foreground hover:border-primary/40"
                )}
                aria-pressed={a11y.uiZoom === s}
              >
                {Math.round(s * 100)}%
              </button>
            ))}
          </div>
        </div>

        {/* colorblind modes */}
        <div>
          <p className="mb-1.5 text-sm font-bold">{t(lang, "a11yColorBlind")}</p>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={t(lang, "a11yColorBlind")}>
            {CB_MODES.map((m) => (
              <button
                key={m.key}
                onClick={() => setA11y({ colorBlind: m.key })}
                className={cn(
                  "aytu-focus flex min-h-[40px] items-center gap-1.5 rounded-xl border-2 px-3 text-xs font-black transition sm:text-sm",
                  a11y.colorBlind === m.key
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-muted text-muted-foreground hover:border-primary/40"
                )}
                aria-pressed={a11y.colorBlind === m.key}
              >
                {m.key !== "none" && (
                  <span
                    className="size-3.5 rounded-full border"
                    style={{
                      background:
                        m.key === "protanopia"
                          ? "linear-gradient(90deg,#c8643c,#6a8eae)"
                          : m.key === "deuteranopia"
                            ? "linear-gradient(90deg,#b9776a,#7d9ab0)"
                            : "linear-gradient(90deg,#9fb8c8,#d9c99a)",
                    }}
                    aria-hidden
                  />
                )}
                {t(lang, m.labelKey)}
              </button>
            ))}
          </div>
        </div>

        {/* grid density */}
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
