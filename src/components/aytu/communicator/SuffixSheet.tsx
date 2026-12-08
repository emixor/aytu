"use client";

/**
 * Жалғау suffix board — the Kazakh agglutination demo.
 * Pick a word (uses the last selected tile or a text field), tap a suffix
 * tile, and the engine applies vowel harmony + consonant assimilation:
 * су + -ға → «суға», мектеп + -ке → «мектепке».
 * The inflected word can be spoken and added as the phrase tail.
 */

import { useState } from "react";
import { useAytu } from "@/lib/store";
import { t } from "@/lib/i18n";
import { SUFFIXES, TEMPLATES, applySuffix, buildSentence, capitalizeKk } from "@/lib/kazakh";
import type { SuffixId, TemplateId } from "@/lib/kazakh";
import { speakOf } from "@/lib/types";
import { Play, Sparkles } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

export function SuffixSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { lang, selected, speakText } = useAytu();
  const [base, setBase] = useState("");
  const [inflected, setInflected] = useState<string | null>(null);
  const [suffixId, setSuffixId] = useState<SuffixId | null>(null);
  const [templateSentence, setTemplateSentence] = useState<string | null>(null);

  // reset when the sheet opens (adjust-state-during-render pattern, no effect)
  const [prevOpen, setPrevOpen] = useState(false);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      const last = selected[selected.length - 1];
      setBase(last ? speakOf(last, lang) : "");
      setInflected(null);
      setSuffixId(null);
      setTemplateSentence(null);
    }
  }

  const apply = (id: SuffixId) => {
    if (!base.trim()) return;
    setSuffixId(id);
    setInflected(applySuffix(base.trim(), id));
  };

  const build = (id: TemplateId) => {
    setTemplateSentence(capitalizeKk(buildSentence(id, base.trim() || undefined)));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto aytu-scroll sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="size-5 text-primary" aria-hidden /> {t(lang, "suffixTitle")}
          </DialogTitle>
        </DialogHeader>

        <div className="flex items-center gap-2">
          <Input
            value={base}
            onChange={(e) => {
              setBase(e.target.value);
              setInflected(null);
              setSuffixId(null);
            }}
            placeholder="су, мектеп, үй…"
            maxLength={40}
            aria-label={t(lang, "typeHere")}
            className="text-lg font-bold"
          />
          {inflected && (
            <button
              onClick={() => speakText(inflected)}
              className="aytu-focus flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-[var(--speak)] px-4 font-black text-[var(--speak-foreground)]"
              aria-label={t(lang, "speak")}
            >
              <Play className="size-4 fill-current" aria-hidden /> {inflected}
            </button>
          )}
        </div>

        {inflected && (
          <p className="rounded-lg bg-muted px-3 py-2 text-sm font-bold">
            {base} + {SUFFIXES.find((s) => s.id === suffixId)?.glyph} ={" "}
            <span className="text-primary">{inflected}</span>{" "}
            <span className="font-semibold text-muted-foreground">
              ({t(lang, "suffixApplied")})
            </span>
          </p>
        )}

        <Tabs defaultValue="suffix">
          <TabsList className="w-full">
            <TabsTrigger value="suffix" className="flex-1 text-xs font-bold sm:text-sm">
              {t(lang, "suffixTitle")}
            </TabsTrigger>
            <TabsTrigger value="template" className="flex-1 text-xs font-bold sm:text-sm">
              Үлгі / Шаблон
            </TabsTrigger>
          </TabsList>

          <TabsContent value="suffix" className="mt-3">
            <p className="mb-2 text-xs font-semibold text-muted-foreground">{t(lang, "suffixHint")}</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {SUFFIXES.map((s) => (
                <button
                  key={s.id}
                  onClick={() => apply(s.id)}
                  className={cn(
                    "aytu-focus flex min-h-[76px] flex-col items-center justify-center gap-0.5 rounded-xl border-2 bg-card p-1.5 text-center transition active:scale-95",
                    suffixId === s.id ? "border-primary ring-2 ring-primary/30" : "border-muted hover:border-primary/50"
                  )}
                  aria-label={`${s.glyph} — ${s.meaningKk}`}
                >
                  <span className="text-base font-black text-primary">{s.glyph}</span>
                  <span className="text-[10px] font-bold leading-tight text-muted-foreground">
                    {lang === "kk" ? s.meaningKk : lang === "ru" ? s.meaningRu : s.meaningUz}
                  </span>
                  <span className="text-[9px] text-muted-foreground/70">
                    {s.example[0]} → {s.example[1]}
                  </span>
                </button>
              ))}
            </div>
          </TabsContent>

          <TabsContent value="template" className="mt-3">
            <p className="mb-2 text-xs font-semibold text-muted-foreground">
              {base ? `«${base}»` : "—"} · SOV үлгілері
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  onClick={() => build(tpl.id)}
                  className={cn(
                    "aytu-focus min-h-[56px] rounded-xl border-2 bg-card p-2 text-center text-xs font-bold transition active:scale-95",
                    templateSentence?.includes("") ? "" : "",
                    "border-muted hover:border-primary/50"
                  )}
                  aria-label={lang === "kk" ? tpl.labelKk : lang === "ru" ? tpl.labelRu : tpl.labelUz}
                >
                  {lang === "kk" ? tpl.labelKk : lang === "ru" ? tpl.labelRu : tpl.labelUz}
                </button>
              ))}
            </div>
            {templateSentence && (
              <div className="mt-3 flex items-center gap-2 rounded-lg bg-muted px-3 py-2">
                <p className="flex-1 text-sm font-extrabold text-primary">{templateSentence}</p>
                <button
                  onClick={() => speakText(templateSentence)}
                  className="aytu-focus flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[var(--speak)] px-3 text-sm font-black text-[var(--speak-foreground)]"
                  aria-label={t(lang, "speak")}
                >
                  <Play className="size-4 fill-current" aria-hidden /> {t(lang, "speak")}
                </button>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
