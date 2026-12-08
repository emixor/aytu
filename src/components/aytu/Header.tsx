"use client";

import { useAytu } from "@/lib/store";
import { LANGS } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Volume2, Moon, Sun, Waves } from "lucide-react";
import { useTheme } from "next-themes";

/**
 * AYTU+ header: logo, language switcher, engine status, theme toggle.
 */
export function Header() {
  const { lang, setLang, voicesInfo, setTab } = useAytu();
  const { setTheme, resolvedTheme } = useTheme();

  const localUp = voicesInfo?.localServiceUp;

  return (
    <header className="sticky top-0 z-40 border-b bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-3 sm:gap-3 sm:px-4">
        {/* logo */}
        <button
          onClick={() => setTab("communicator")}
          className="flex items-center gap-2 rounded-xl px-1 py-1 aytu-focus"
          aria-label="AYTU+ — main page"
        >
          <span className="grid size-9 place-items-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <Volume2 className="size-5" aria-hidden />
          </span>
          <span className="text-left leading-none">
            <span className="block text-lg font-extrabold tracking-tight">
              AYTU<span className="text-primary">+</span>
            </span>
            <span className="hidden text-[11px] font-semibold text-muted-foreground sm:block">
              айту · говорить · aytish
            </span>
          </span>
        </button>

        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          {/* TTS engine status */}
          <div
            className="hidden items-center gap-1.5 rounded-full border bg-card px-3 py-1.5 text-xs font-bold md:flex"
            title={
              localUp
                ? "Локальный TTS работает (Piper + MMS, офлайн)"
                : "Локальный TTS недоступен — голос браузера"
            }
          >
            <Waves className={`size-3.5 ${localUp ? "text-primary" : "text-muted-foreground"}`} aria-hidden />
            {localUp ? "TTS: local" : "TTS: browser"}
          </div>

          {/* language switcher */}
          <div
            className="flex items-center rounded-full border bg-card p-0.5"
            role="group"
            aria-label="Тіл / Язык / Til"
          >
            {LANGS.map((l) => (
              <button
                key={l.code}
                onClick={() => setLang(l.code)}
                aria-pressed={lang === l.code}
                className={`aytu-focus rounded-full px-2.5 py-1 text-xs font-extrabold uppercase transition-colors sm:px-3 ${
                  lang === l.code ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {l.short}
              </button>
            ))}
          </div>

          {/* theme toggle (CSS-driven, hydration-safe) */}
          <Button
            variant="outline"
            size="icon"
            className="size-9 rounded-full aytu-focus"
            onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
            aria-label="Toggle theme"
          >
            <Sun className="hidden size-4 dark:block" />
            <Moon className="size-4 dark:hidden" />
          </Button>
        </div>
      </div>
    </header>
  );
}
