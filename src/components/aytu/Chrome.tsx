"use client";

import { useAytu } from "@/lib/store";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/**
 * Sticky footer with ARASAAC attribution (required by pictogram license).
 */
export function Footer() {
  const lang = useAytu((s) => s.lang);
  return (
    <footer className="mt-auto border-t bg-muted/40">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-1.5 px-4 py-3 text-center text-xs text-muted-foreground sm:flex-row sm:text-left">
        <p>
          <span className="font-bold text-foreground">AYTU+</span> · Qoldau Hackathon 2026 ·{" "}
          {t(lang, "appTagline")}
        </p>
        <p>
          Пиктограммы:{" "}
          <a
            href="https://arasaac.org"
            target="_blank"
            rel="noreferrer"
            className="font-semibold underline underline-offset-2 hover:text-foreground"
          >
            ARASAAC
          </a>{" "}
          (CC BY-NC-ND) · Kazakh TTS: ISSAI / Piper · Uzbek TTS: Meta MMS
        </p>
      </div>
    </footer>
  );
}

/**
 * Main tab navigation (bottom on mobile, top on desktop).
 */
const TABS = [
  { id: "communicator", icon: "grid", labelKey: "tabCommunicator" },
  { id: "parent", icon: "user", labelKey: "tabParent" },
  { id: "arcards", icon: "qr", labelKey: "tabAr" },
  { id: "ttslab", icon: "wave", labelKey: "tabTts" },
  { id: "judges", icon: "trophy", labelKey: "tabJudges" },
  { id: "about", icon: "info", labelKey: "tabAbout" },
] as const;

import { LayoutGrid, UserRound, QrCode, AudioWaveform, Trophy, Info } from "lucide-react";

const ICONS = {
  grid: LayoutGrid,
  user: UserRound,
  qr: QrCode,
  wave: AudioWaveform,
  trophy: Trophy,
  info: Info,
};

export function TabNav() {
  const { tab, setTab, lang } = useAytu();
  return (
    <nav
      aria-label="Бөлімдер / Разделы"
      className="sticky bottom-0 z-40 border-t bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/90 lg:hidden"
    >
      <div className="mx-auto grid max-w-6xl grid-cols-6">
        {TABS.map((tb) => {
          const Icon = ICONS[tb.icon];
          const active = tab === tb.id;
          return (
            <button
              key={tb.id}
              onClick={() => setTab(tb.id)}
              aria-current={active ? "page" : undefined}
              className={cn(
                "aytu-focus flex min-h-[56px] flex-col items-center justify-center gap-0.5 px-1 py-2 text-[10px] font-bold transition-colors sm:text-xs",
                active ? "text-primary" : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Icon className="size-5" aria-hidden />
              <span className="max-w-full truncate px-0.5">{t(lang, tb.labelKey)}</span>
              <span
                className={cn(
                  "h-1 w-6 rounded-full transition-all",
                  active ? "bg-primary" : "bg-transparent"
                )}
              />
            </button>
          );
        })}
      </div>
    </nav>
  );
}

/**
 * Desktop tab bar (rendered under the header on lg+).
 */
export function DesktopTabs() {
  const { tab, setTab, lang } = useAytu();
  return (
    <div className="hidden border-b bg-muted/30 lg:block">
      <div className="mx-auto flex max-w-6xl gap-1 px-4">
        {TABS.map((tb) => {
          const Icon = ICONS[tb.icon];
          const active = tab === tb.id;
          return (
            <button
              key={tb.id}
              onClick={() => setTab(tb.id)}
              aria-current={active ? "page" : undefined}
              className={cn(
                "aytu-focus -mb-px flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-bold transition-colors",
                active
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              <Icon className="size-4" aria-hidden />
              {t(lang, tb.labelKey)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
