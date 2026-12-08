"use client";

/**
 * Communication passport (Қарым-қатынас паспорты).
 * A parent-editable card the child can show at school, a clinic or to
 * police: how I communicate, my emergency contact, my usage stats.
 * Printable (window.print with print CSS) and QR-shareable.
 */

import { useEffect, useState } from "react";
import { useAytu } from "@/lib/store";
import { t } from "@/lib/i18n";
import { IdCard, Phone, Printer, Save } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";

export function PassportCard({ lang }: { lang: "kk" | "ru" | "uz" }) {
  const { profile } = useAytu();
  const [note, setNote] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [stats, setStats] = useState<{ words: number; phrases: number } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/passport")
      .then((r) => r.json())
      .then((d) => {
        if (d.passport) {
          const n = lang === "kk" ? d.passport.noteKk : lang === "ru" ? d.passport.noteRu : d.passport.noteUz;
          setNote(n ?? "");
          setContactName(d.passport.emergencyContactName ?? "");
          setContactPhone(d.passport.emergencyContactPhone ?? "");
          setStats(d.passport.stats);
        }
      })
      .catch(() => {});
    // reload when the profile changes (avatar/name edits)
  }, [profile?.childName, profile?.avatar, lang]);

  const save = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/passport", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          noteKk: note,
          noteRu: note,
          noteUz: note,
          emergencyContactName: contactName || null,
          emergencyContactPhone: contactPhone || null,
        }),
      });
      const d = await res.json();
      if (d.ok) toast({ description: "✓ " + t(lang, "passportSave") });
    } catch {
      toast({ description: t(lang, "error"), variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <IdCard className="size-5 text-primary" aria-hidden /> {t(lang, "passportTitle")}
        </CardTitle>
        <p className="text-xs font-semibold text-muted-foreground">{t(lang, "passportHint")}</p>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-col gap-2">
          <label className="text-xs font-extrabold text-muted-foreground" htmlFor="passport-note">
            {t(lang, "passportHow")}
          </label>
          <Textarea
            id="passport-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={
              lang === "kk"
                ? "Мен AYTU+ арқылы сөйлеймін. Маған уақыт беріңіз, суреттер арқылы көрсетемін…"
                : lang === "ru"
                  ? "Я общаюсь через AYTU+. Дайте мне время, я покажу картинками…"
                  : "Men AYTU+ orqali gapiraman. Menga vaqt bering…"
            }
            maxLength={400}
            rows={3}
          />
          <div className="grid grid-cols-2 gap-2">
            <Input
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              placeholder={t(lang, "passportEmergency")}
              maxLength={60}
              aria-label={t(lang, "passportEmergency")}
            />
            <Input
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder="+7 7…"
              maxLength={30}
              inputMode="tel"
              aria-label={t(lang, "passportEmergency")}
            />
          </div>
          <div className="flex gap-2">
            <Button onClick={save} disabled={busy} className="gap-1.5 font-bold">
              <Save className="size-4" /> {t(lang, "passportSave")}
            </Button>
            <Button variant="outline" onClick={() => window.print()} className="gap-1.5 font-bold">
              <Printer className="size-4" /> {t(lang, "passportPrint")}
            </Button>
          </div>
        </div>

        {/* live preview card (also the print target) */}
        <div className="aytu-print-card rounded-2xl border-2 border-dashed border-primary/40 bg-gradient-to-br from-primary/5 to-background p-4">
          <div className="flex items-center gap-3">
            <span className="flex size-14 items-center justify-center rounded-full bg-primary/10 text-3xl" aria-hidden>
              {profile?.avatar ?? "🧒"}
            </span>
            <div className="min-w-0">
              <p className="truncate text-lg font-black">{profile?.childName}</p>
              <p className="text-xs font-bold text-muted-foreground">AYTU+ · AAC communicator</p>
            </div>
          </div>
          {note && <p className="mt-3 rounded-lg bg-muted/70 p-2.5 text-sm font-semibold leading-relaxed">{note}</p>}
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-bold text-muted-foreground">
            {stats && (
              <span>
                {t(lang, "passportSpeaks")}: {stats.words} {t(lang, "passportWordsUnit")} · {stats.phrases}{" "}
                {t(lang, "passportPhrasesUnit")}
              </span>
            )}
            {contactPhone && (
              <span className="flex items-center gap-1">
                <Phone className="size-3.5 text-primary" aria-hidden /> {contactName} · {contactPhone}
              </span>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
