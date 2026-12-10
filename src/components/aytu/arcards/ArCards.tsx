"use client";

import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { useAytu } from "@/lib/store";
import { t } from "@/lib/i18n";
import { CATEGORIES, CATEGORY_MAP, type CategoryKey } from "@/data/vocabulary";
import { labelOf, speakOf } from "@/lib/types";
import type { SymbolDTO } from "@/lib/types";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Printer, QrCode, ScanLine, CheckSquare, Square } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { printPage } from "@/lib/print";

/**
 * AR Cards — the low-tech bridge:
 *  - select symbols -> printable A6 card sheet (browser print -> PDF)
 *  - each card carries a QR code; scanning opens the app and speaks the word
 */

export function ArCards() {
  const { lang, symbols } = useAytu();
  const [selectedIds, setSelectedIds] = useState<Set<string> | null>(null);
  const [qrUrls, setQrUrls] = useState<Record<string, string>>({});

  const origin = typeof window !== "undefined" ? window.location.origin : "";

  // null = untouched -> derive default selection (first 12 quick symbols)
  const defaultIds = useMemo(
    () => new Set(symbols.filter((s) => s.isQuick).slice(0, 12).map((s) => s.id)),
    [symbols]
  );
  const effectiveIds = selectedIds ?? defaultIds;

  const selected = useMemo(
    () => symbols.filter((s) => effectiveIds.has(s.id)),
    [symbols, effectiveIds]
  );

  // generate QR data URLs for selected symbols
  useEffect(() => {
    let alive = true;
    (async () => {
      const next: Record<string, string> = {};
      for (const s of selected) {
        if (qrUrls[s.id]) {
          next[s.id] = qrUrls[s.id];
          continue;
        }
        const url = `${origin}/?card=${s.id}&say=${encodeURIComponent(speakOf(s, lang))}&lang=${lang}`;
        try {
          next[s.id] = await QRCode.toDataURL(url, {
            margin: 1,
            width: 240,
            color: { dark: "#1a1a1a", light: "#ffffff" },
          });
        } catch {
          next[s.id] = "";
        }
      }
      if (alive) setQrUrls(next);
    })();
    return () => {
      alive = false;
    };
     
  }, [selected.map((s) => s.id).join(","), lang]);

  const toggle = (id: string) => {
    setSelectedIds((prev) => {
      const base = prev ?? defaultIds;
      const next = new Set(base);
      if (next.has(id)) next.delete(id);
      else if (next.size < 24) next.add(id);
      return next;
    });
  };

  const selectCategory = (cat: string) => {
    const ids = symbols.filter((s) => s.category === cat).slice(0, 24).map((s) => s.id);
    setSelectedIds(new Set(ids));
  };

  const print = () => {
    if (!selected.length) {
      toast({ description: t(lang, "arSelect"), variant: "destructive" });
      return;
    }
    printPage("landscape", "aytu-printing-ar");
  };

  const byCategory = useMemo(() => {
    const groups = new Map<string, SymbolDTO[]>();
    for (const s of symbols) {
      if (!groups.has(s.category)) groups.set(s.category, []);
      groups.get(s.category)!.push(s);
    }
    return groups;
  }, [symbols]);

  return (
    <div className="mx-auto w-full max-w-6xl flex-1 px-3 py-4 sm:px-4">
      {/* header */}
      <div className="no-print mb-4">
        <h1 className="flex items-center gap-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
          <QrCode className="size-7 text-primary" /> {t(lang, "tabAr")}
        </h1>
        <p className="mt-1 text-sm font-semibold text-muted-foreground">{t(lang, "arSubtitle")}</p>
      </div>

      {/* how to */}
      <div className="no-print mb-4 grid gap-2 sm:grid-cols-3">
        {[t(lang, "arHow1"), t(lang, "arHow2"), t(lang, "arHow3")].map((step, i) => (
          <Card key={i}>
            <CardContent className="flex items-center gap-3 py-3">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/10 text-sm font-black text-primary">
                {i + 1}
              </span>
              <p className="text-sm font-bold leading-snug">{step}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* selector */}
      <div className="no-print mb-4 rounded-2xl border bg-card p-3 sm:p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-base font-extrabold">
            <ScanLine className="size-5 text-primary" /> {t(lang, "arSelect")}
          </h3>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-primary/10 px-3 py-1 text-sm font-black text-primary">
              {t(lang, "arSelected")}: {effectiveIds.size}
            </span>
            <Button onClick={print} className="gap-2 font-bold" disabled={!selected.length}>
              <Printer className="size-4" /> {t(lang, "arPrint")}
            </Button>
          </div>
        </div>

        {/* categories quick select */}
        <div className="mb-3 flex flex-wrap gap-1.5">
          {CATEGORIES.map((c) => (
            <button
              key={c.key}
              onClick={() => selectCategory(c.key)}
              className="aytu-focus rounded-full border-2 px-2.5 py-1 text-xs font-extrabold hover:bg-muted"
              style={{ borderColor: c.color }}
            >
              {t(lang, "arSelectCategory")}: {c[`label${lang === "kk" ? "Kk" : lang === "ru" ? "Ru" : "Uz"}` as const]}
            </button>
          ))}
        </div>

        {/* symbol checkboxes */}
        <div className="aytu-scroll max-h-64 overflow-y-auto rounded-xl border p-2">
          {CATEGORIES.filter((c) => byCategory.has(c.key)).map((c) => (
            <div key={c.key} className="mb-3">
              <p className="mb-1.5 text-xs font-black uppercase tracking-wide text-muted-foreground">
                {c[`label${lang === "kk" ? "Kk" : lang === "ru" ? "Ru" : "Uz"}` as const]}
              </p>
              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5 md:grid-cols-8">
                {byCategory.get(c.key)!.map((s) => (
                  <label
                    key={s.id}
                    className="flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 p-1.5 transition hover:bg-muted"
                    style={{ borderColor: effectiveIds.has(s.id) ? c.color : "transparent" }}
                  >
                    <Checkbox
                      checked={effectiveIds.has(s.id)}
                      onCheckedChange={() => toggle(s.id)}
                      className="sr-only"
                      aria-label={labelOf(s, lang)}
                    />
                    { }
                    <img src={s.image} alt="" className="size-10 object-contain" loading="lazy" />
                    <span className="w-full truncate text-center text-[10px] font-bold">{labelOf(s, lang)}</span>
                    {effectiveIds.has(s.id) ? (
                      <CheckSquare className="size-3.5 text-primary" />
                    ) : (
                      <Square className="size-3.5 text-muted-foreground/40" />
                    )}
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* print preview */}
      <div className="no-print mb-2 flex items-center justify-between">
        <h3 className="text-base font-extrabold">{t(lang, "arPreview")}</h3>
        <p className="text-xs font-bold text-muted-foreground">{t(lang, "arCardHint")}</p>
      </div>

      <div className="print-area grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {selected.map((s) => {
          const cat = CATEGORY_MAP[s.category as CategoryKey];
          return (
            <div
              key={s.id}
              className="ar-card relative flex flex-col items-center justify-between overflow-hidden rounded-2xl border-2 bg-white p-3 text-black shadow-sm"
              style={{ borderColor: cat?.color }}
            >
              <span className="absolute left-2 top-2 rounded-md px-1.5 py-0.5 text-[10px] font-black text-white" style={{ backgroundColor: cat?.color }}>
                AYTU+
              </span>
              { }
              <img src={s.image} alt={labelOf(s, lang)} className="mt-3 max-h-[90px] w-auto object-contain sm:max-h-[130px]" />
              <div className="w-full text-center">
                <p className="text-lg font-black leading-tight sm:text-2xl">{labelOf(s, lang)}</p>
                <p className="text-[10px] font-bold text-gray-500 sm:text-xs">
                  {s.labelKk} · {s.labelRu} · {s.labelUz}
                </p>
              </div>
              {qrUrls[s.id] ? (
                 
                <img src={qrUrls[s.id]} alt="QR" className="size-16 sm:size-24" />
              ) : (
                <span className="grid size-16 place-items-center text-xs text-gray-400 sm:size-24">QR…</span>
              )}
              <p className="text-[9px] font-bold text-gray-400">scan → {t(lang, "speak").toLowerCase()}</p>
            </div>
          );
        })}
      </div>

      {selected.length === 0 && (
        <p className="no-print py-10 text-center text-sm font-semibold text-muted-foreground">
          {t(lang, "arSelect")}
        </p>
      )}
    </div>
  );
}
