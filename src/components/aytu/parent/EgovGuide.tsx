"use client";

/**
 * Мемлекет көмегі — government assistance navigator (informational only).
 * Services (ПМПК, ИПРА, allowances, assistant, correction cabinets) with
 * document checklists and official links. Content from /api/eguide.
 */

import { useEffect, useState } from "react";
import { useAytu } from "@/lib/store";
import { t } from "@/lib/i18n";
import { FileText, ExternalLink, Landmark } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";

interface EService {
  id: string;
  titleKk: string;
  titleRu: string;
  titleUz: string;
  descKk: string;
  descRu: string;
  descUz: string;
  documents: { kk: string; ru: string }[];
  links: { label: string; url: string }[];
  category: string;
}

export function EgovGuide({ lang }: { lang: "kk" | "ru" | "uz" }) {
  const [services, setServices] = useState<EService[] | null>(null);
  const [disclaimer, setDisclaimer] = useState("");

  useEffect(() => {
    fetch("/api/eguide")
      .then((r) => r.json())
      .then((d) => {
        if (d.services) setServices(d.services);
        if (d.disclaimer) setDisclaimer(d.disclaimer[lang] ?? "");
      })
      .catch(() => setServices([]));
  }, []);

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Landmark className="size-5 text-primary" aria-hidden /> {t(lang, "egovTitle")}
        </CardTitle>
        <p className="text-xs font-semibold text-muted-foreground">{t(lang, "egovSubtitle")}</p>
      </CardHeader>
      <CardContent>
        {!services ? (
          <div className="flex flex-col gap-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-20 rounded-xl" />
            ))}
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-3">
              {services.map((s) => {
                const title = lang === "kk" ? s.titleKk : lang === "ru" ? s.titleRu : s.titleUz;
                const desc = lang === "kk" ? s.descKk : lang === "ru" ? s.descRu : s.descUz;
                return (
                  <details key={s.id} className="group rounded-xl border bg-card">
                    <summary className="aytu-focus flex min-h-[52px] cursor-pointer list-none items-center gap-2 p-3 text-sm font-extrabold [&::-webkit-details-marker]:hidden">
                      <Badge variant="secondary" className="shrink-0 text-[10px] uppercase">
                        {s.category}
                      </Badge>
                      <span className="min-w-0 flex-1">{title}</span>
                      <span className="text-muted-foreground transition group-open:rotate-90" aria-hidden>
                        ›
                      </span>
                    </summary>
                    <div className="border-t px-3 pb-3 pt-2">
                      <p className="text-xs font-semibold leading-relaxed text-muted-foreground">{desc}</p>
                      <div className="mt-2">
                        <p className="mb-1 flex items-center gap-1 text-[11px] font-black uppercase text-muted-foreground">
                          <FileText className="size-3.5" aria-hidden /> {t(lang, "egovDocs")}
                        </p>
                        <ul className="list-inside list-disc text-xs font-semibold">
                          {s.documents.map((d, i) => (
                            <li key={i}>{lang === "kk" ? d.kk : d.ru}</li>
                          ))}
                        </ul>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {s.links.map((l) => (
                          <a
                            key={l.url}
                            href={l.url}
                            target="_blank"
                            rel="noreferrer"
                            className="aytu-focus flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 text-[11px] font-bold text-primary hover:bg-primary/20"
                          >
                            <ExternalLink className="size-3" aria-hidden /> {l.label}
                          </a>
                        ))}
                      </div>
                    </div>
                  </details>
                );
              })}
            </div>
            {disclaimer && (
              <p className="mt-3 rounded-lg bg-muted/60 px-3 py-2 text-[11px] font-semibold text-muted-foreground">
                ⓘ {disclaimer}
              </p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
