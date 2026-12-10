"use client";

/**
 * Communication passport & portfolio (Қарым-қатынас паспорты / Портфолио).
 * Parent-editable, all fields OPTIONAL — the portfolio prints fine even
 * when fields are missing (sections simply collapse away).
 *
 * Two print features:
 *  1. Full A4 portfolio for school / clinic / police:
 *     identity, "how I communicate", stats, medical & family info, QR.
 *  2. Emergency QR card sheet: wallet cards (85×54mm) + iron-on badges
 *     (60×60mm) the child wears on clothing — anyone can scan the QR and
 *     instantly see how to help (opens the public emergency view).
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAytu } from "@/lib/store";
import { t } from "@/lib/i18n";
import QRCode from "qrcode";
import { IdCard, Phone, Printer, Save, QrCode, ChevronDown } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { printPage } from "@/lib/print";

/** "12.04.2018" | "2018-04-12" → age in whole years (null when unparsable) */
function ageFromBirth(birth: string | null | undefined): number | null {
  if (!birth) return null;
  const m = birth.match(/(\d{1,4})[.\-/](\d{1,2})[.\-/](\d{1,4})/);
  if (!m) return null;
  let y: number, mo: number, d: number;
  if (m[1].length === 4) {
    y = +m[1];
    mo = +m[2];
    d = +m[3];
  } else {
    d = +m[1];
    mo = +m[2];
    y = +m[3];
  }
  if (!y || !mo || !d || y < 1900) return null;
  const now = new Date();
  const b = new Date(y, mo - 1, d);
  if (isNaN(b.getTime())) return null;
  let age = now.getFullYear() - b.getFullYear();
  const beforeBirthday =
    now.getMonth() < b.getMonth() || (now.getMonth() === b.getMonth() && now.getDate() < b.getDate());
  if (beforeBirthday) age--;
  return age >= 0 && age < 130 ? age : null;
}

type Lang = "kk" | "ru" | "uz";

interface PassportData {
  childName: string;
  avatar: string;
  language: string;
  noteKk: string | null;
  noteRu: string | null;
  noteUz: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  birthDate: string | null;
  bloodType: string | null;
  allergies: string | null;
  medications: string | null;
  medicalNotes: string | null;
  doctorName: string | null;
  doctorPhone: string | null;
  homeAddress: string | null;
  schoolName: string | null;
  parentName: string | null;
  parentPhone: string | null;
  insuranceNumber: string | null;
  stats: { words: number; phrases: number; total: number };
  shareCode: string;
  topWords: { label: string; image: string; count: number }[];
}

const MEDICAL_FIELDS: { key: keyof PassportData; labelKey: string; ph?: string; type?: string }[] = [
  { key: "birthDate", labelKey: "birthDate", ph: "12.04.2018" },
  { key: "bloodType", labelKey: "bloodType", ph: "II Rh+" },
  { key: "allergies", labelKey: "allergies", ph: "—" },
  { key: "medications", labelKey: "medications", ph: "—" },
  { key: "medicalNotes", labelKey: "medicalNotes" },
  { key: "doctorName", labelKey: "doctorName" },
  { key: "doctorPhone", labelKey: "doctorPhone", ph: "+7 7…" },
  { key: "insuranceNumber", labelKey: "insuranceNumber" },
];

const FAMILY_FIELDS: { key: keyof PassportData; labelKey: string; ph?: string }[] = [
  { key: "parentName", labelKey: "parentName" },
  { key: "parentPhone", labelKey: "parentPhone", ph: "+7 7…" },
  { key: "homeAddress", labelKey: "homeAddress" },
  { key: "schoolName", labelKey: "schoolName" },
];

function Section({ title, children, defaultOpen = false }: { title: string; children: React.ReactNode; defaultOpen?: boolean }) {
  return (
    <details open={defaultOpen} className="group rounded-xl border bg-card">
      <summary className="aytu-focus flex min-h-[48px] cursor-pointer select-none list-none items-center gap-2 px-3 py-2.5 text-sm font-black">
        <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
        {title}
      </summary>
      <div className="flex flex-col gap-2 border-t px-3 py-3">{children}</div>
    </details>
  );
}

export function PassportCard({ lang }: { lang: Lang }) {
  const { profile } = useAytu();
  const [data, setData] = useState<PassportData | null>(null);
  const [busy, setBusy] = useState(false);
  const [qrUrl, setQrUrl] = useState("");

  const [form, setForm] = useState<Record<string, string>>({});

  const reload = useCallback(async () => {
    try {
      const r = await fetch("/api/passport");
      const d = await r.json();
      if (d.passport) {
        setData(d.passport);
        const f: Record<string, string> = {};
        for (const k of [
          "emergencyContactName",
          "emergencyContactPhone",
          ...MEDICAL_FIELDS.map((x) => x.key),
          ...FAMILY_FIELDS.map((x) => x.key),
        ]) {
          f[k] = ((d.passport as Record<string, unknown>)[k] as string) ?? "";
        }
        f.note =
          ((lang === "kk" ? d.passport.noteKk : lang === "ru" ? d.passport.noteRu : d.passport.noteUz) as string) ?? "";
        setForm(f);
      }
    } catch {
      // keep previous
    }
  }, [lang]);

  useEffect(() => {
    reload();
  }, [reload, profile?.childName, profile?.avatar]);

  // emergency QR — points at the CURRENT deployment so the printed card
  // opens this same mirror. On localhost dev, fall back to the production
  // mirror so printed cards always work.
  const qrBase = useMemo(() => {
    if (typeof window === "undefined") return "";
    const o = window.location.origin;
    if (o.includes("localhost") || o.includes("127.0.0.1")) return "https://aytu-delta.vercel.app";
    return o;
  }, []);
  const emergencyUrl = useMemo(
    () => (qrBase && data?.shareCode ? `${qrBase}/?emergency=${data.shareCode}&lang=${lang}` : ""),
    [qrBase, data?.shareCode, lang]
  );

  useEffect(() => {
    if (!emergencyUrl) return;
    QRCode.toDataURL(emergencyUrl, {
      width: 320,
      margin: 1,
      errorCorrectionLevel: "M",
      color: { dark: "#111111", light: "#ffffff" },
    })
      .then(setQrUrl)
      .catch(() => setQrUrl(""));
  }, [emergencyUrl]);

  const save = async () => {
    if (!data) return;
    setBusy(true);
    try {
      const res = await fetch("/api/passport", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          noteKk: form.note || null,
          noteRu: form.note || null,
          noteUz: form.note || null,
          emergencyContactName: form.emergencyContactName || null,
          emergencyContactPhone: form.emergencyContactPhone || null,
          ...Object.fromEntries(
            [...MEDICAL_FIELDS, ...FAMILY_FIELDS].map((f) => [f.key, form[f.key] || null])
          ),
        }),
      });
      const d = await res.json();
      if (d.ok) {
        toast({ description: "✓ " + t(lang, "passportSave") });
        await reload();
      }
    } catch {
      toast({ description: t(lang, "error"), variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  if (!data) {
    return (
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <IdCard className="size-5 text-primary" aria-hidden /> {t(lang, "passportTitle")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-24 animate-pulse rounded-xl bg-muted" />
        </CardContent>
      </Card>
    );
  }

  const note = form.note ?? "";
  const age = ageFromBirth(form.birthDate);
  const hasMedical = MEDICAL_FIELDS.some((f) => form[f.key]);
  const hasFamily = FAMILY_FIELDS.some((f) => form[f.key]) || form.emergencyContactName || form.emergencyContactPhone;
  const contactPhone = form.emergencyContactPhone || form.parentPhone;
  const contactName = form.emergencyContactName || form.parentName;
  const med = (k: string) => form[k] || "";

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <IdCard className="size-5 text-primary" aria-hidden /> {t(lang, "passportTitle")}
        </CardTitle>
        <p className="text-xs font-semibold text-muted-foreground">{t(lang, "passportHint")}</p>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {/* -------- editable sections -------- */}
        <Section title={t(lang, "passportHow")} defaultOpen>
          <Textarea
            value={note}
            onChange={(e) => setForm({ ...form, note: e.target.value })}
            placeholder={
              lang === "kk"
                ? "Мен AYTU+ арқылы сөйлеймін. Маған уақыт беріңіз, суреттер арқылы көрсетемін…"
                : lang === "ru"
                  ? "Я общаюсь через AYTU+. Дайте мне время, я покажу картинками…"
                  : "Men AYTU+ orqali gapiraman. Menga vaqt bering…"
            }
            maxLength={400}
            rows={3}
            aria-label={t(lang, "passportHow")}
          />
          <div className="grid grid-cols-2 gap-2">
            <Input
              value={form.emergencyContactName ?? ""}
              onChange={(e) => setForm({ ...form, emergencyContactName: e.target.value })}
              placeholder={t(lang, "passportEmergency")}
              maxLength={60}
              aria-label={t(lang, "passportEmergency")}
            />
            <Input
              value={form.emergencyContactPhone ?? ""}
              onChange={(e) => setForm({ ...form, emergencyContactPhone: e.target.value })}
              placeholder="+7 7…"
              maxLength={30}
              inputMode="tel"
              aria-label={t(lang, "passportEmergency")}
            />
          </div>
        </Section>

        <Section title={`⚕️ ${t(lang, "portfolioMedical")}`}>
          <p className="text-xs font-semibold text-muted-foreground">{t(lang, "portfolioOptional")}</p>
          <div className="grid grid-cols-2 gap-2">
            {MEDICAL_FIELDS.map((f) => (
              <Input
                key={f.key}
                value={form[f.key] ?? ""}
                onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                placeholder={t(lang, f.labelKey)}
                aria-label={t(lang, f.labelKey)}
                className={f.key === "medicalNotes" || f.key === "allergies" || f.key === "medications" ? "col-span-2" : ""}
              />
            ))}
          </div>
        </Section>

        <Section title={`👨‍👩‍👧 ${t(lang, "portfolioFamily")}`}>
          <p className="text-xs font-semibold text-muted-foreground">{t(lang, "portfolioOptional")}</p>
          <div className="grid grid-cols-2 gap-2">
            {FAMILY_FIELDS.map((f) => (
              <Input
                key={f.key}
                value={form[f.key] ?? ""}
                onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                placeholder={t(lang, f.labelKey)}
                aria-label={t(lang, f.labelKey)}
                className={f.key === "homeAddress" || f.key === "schoolName" ? "col-span-2" : ""}
              />
            ))}
          </div>
        </Section>

        {/* -------- actions -------- */}
        <div className="flex flex-wrap gap-2">
          <Button onClick={save} disabled={busy} className="gap-1.5 font-bold">
            <Save className="size-4" /> {t(lang, "passportSave")}
          </Button>
          <Button
            variant="outline"
            onClick={() => printPage("portrait", "aytu-printing-portfolio", "12mm")}
            className="gap-1.5 font-bold"
          >
            <Printer className="size-4" /> {t(lang, "portfolioPrintFull")}
          </Button>
          <Button
            variant="outline"
            onClick={() => printPage("portrait", "aytu-printing-emergency", "8mm")}
            className="gap-1.5 border-red-300 font-bold text-red-700 hover:bg-red-50 hover:text-red-800"
          >
            <QrCode className="size-4" /> {t(lang, "emergencyCardPrint")}
          </Button>
        </div>

        {/* -------- live preview + QR -------- */}
        <div className="aytu-print-card rounded-2xl border-2 border-dashed border-primary/40 bg-gradient-to-br from-primary/5 to-background p-4">
          <div className="flex items-center gap-3">
            <span className="flex size-14 items-center justify-center rounded-full bg-primary/10 text-3xl" aria-hidden>
              {data.avatar || "🧒"}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-lg font-black">{data.childName}</p>
              <p className="text-xs font-bold text-muted-foreground">AYTU+ · AAC communicator</p>
            </div>
            {qrUrl && (
              <img
                src={qrUrl}
                alt={t(lang, "emergencyCardTitle")}
                className="size-20 rounded-lg border bg-white p-1"
                width={80}
                height={80}
              />
            )}
          </div>
          {note && <p className="mt-3 rounded-lg bg-muted/70 p-2.5 text-sm font-semibold leading-relaxed">{note}</p>}
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-bold text-muted-foreground">
            <span>
              {t(lang, "passportSpeaks")}: {data.stats.words} {t(lang, "passportWordsUnit")} · {data.stats.phrases}{" "}
              {t(lang, "passportPhrasesUnit")}
            </span>
            {contactPhone && (
              <span className="flex items-center gap-1">
                <Phone className="size-3.5 text-primary" aria-hidden /> {contactName} · {contactPhone}
              </span>
            )}
            {data.topWords.length > 0 && (
              <span className="flex flex-wrap items-center gap-1">
                {t(lang, "favoriteWordsLabel")}:
                {data.topWords.slice(0, 5).map((w, i) => (
                  <span key={i} className="rounded-full bg-primary/10 px-2 py-0.5 text-primary">
                    {w.label}
                  </span>
                ))}
              </span>
            )}
          </div>
        </div>

        <p className="text-xs font-semibold text-muted-foreground">{t(lang, "emergencyCardHint")}</p>
      </CardContent>

      {/* ================= PRINT: full A4 portfolio ================= */}
      <div className="aytu-portfolio-print hidden" aria-hidden>
        <div className="bg-white p-8 text-black">
          {/* header */}
          <div className="portfolio-section flex items-center gap-5 border-b-4 border-black pb-4">
            <span className="flex size-24 items-center justify-center rounded-2xl border-2 border-black text-6xl">
              {data.avatar || "🧒"}
            </span>
            <div className="flex-1">
              <h1 className="text-4xl font-black leading-tight">{data.childName}</h1>
              <p className="mt-1 text-lg font-bold">
                {t(lang, "passportTitle")} · AYTU+ AAC
              </p>
              {(med("birthDate") || age !== null) && (
                <p className="text-sm font-bold">
                  {med("birthDate") && (
                    <>
                      {t(lang, "birthDate")}: {med("birthDate")}
                    </>
                  )}
                  {age !== null && (
                    <>
                      {med("birthDate") && " · "}
                      {age} {lang === "kk" ? "жас" : lang === "ru" ? "лет" : "yosh"}
                    </>
                  )}
                </p>
              )}
            </div>
            {qrUrl && <img src={qrUrl} alt="" className="size-28 border-2 border-black" width={112} height={112} />}
          </div>

          {/* how I communicate */}
          {note && (
            <div className="portfolio-section mt-4">
              <h2 className="mb-1 text-lg font-black uppercase">{t(lang, "passportHow")}</h2>
              <p className="text-base font-semibold leading-relaxed">{note}</p>
            </div>
          )}

          {/* stats + favorite words */}
          <div className="portfolio-section mt-4">
            <h2 className="mb-1 text-lg font-black uppercase">{t(lang, "passportSpeaks")}</h2>
            <p className="text-base font-semibold">
              {data.stats.words} {t(lang, "passportWordsUnit")} · {data.stats.phrases}{" "}
              {t(lang, "passportPhrasesUnit")}
              {data.topWords.length > 0 && (
                <>
                  {" — "}
                  {t(lang, "favoriteWordsLabel")}: {data.topWords.map((w) => w.label).join(", ")}
                </>
              )}
            </p>
          </div>

          {/* emergency contacts */}
          {(contactPhone || med("parentPhone")) && (
            <div className="portfolio-section mt-4">
              <h2 className="mb-1 text-lg font-black uppercase">{t(lang, "emergencyContacts")}</h2>
              <ul className="text-base font-semibold">
                {form.emergencyContactPhone && (
                  <li>
                    ⚠ {form.emergencyContactName || t(lang, "passportEmergency")}: {form.emergencyContactPhone}
                  </li>
                )}
                {med("parentPhone") && (
                  <li>
                    ☎ {med("parentName") || t(lang, "parentName")}: {med("parentPhone")}
                  </li>
                )}
                {med("doctorPhone") && (
                  <li>
                    ⚕ {med("doctorName") || t(lang, "doctorName")}: {med("doctorPhone")}
                  </li>
                )}
              </ul>
            </div>
          )}

          {/* page 2: medical + family (only when filled) */}
          {(hasMedical || hasFamily) && (
            <div className="portfolio-page-break mt-6">
              {hasMedical && (
                <div className="portfolio-section">
                  <h2 className="mb-2 border-b-2 border-black pb-1 text-xl font-black uppercase">
                    ⚕ {t(lang, "portfolioMedical")}
                  </h2>
                  <table className="w-full text-base">
                    <tbody>
                      {MEDICAL_FIELDS.filter((f) => form[f.key]).map((f) => (
                        <tr key={f.key} className="border-b border-gray-300">
                          <td className="w-2/5 py-1.5 pr-3 align-top font-black">{t(lang, f.labelKey)}</td>
                          <td className="py-1.5 font-semibold">{form[f.key]}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {hasFamily && (
                <div className="portfolio-section mt-6">
                  <h2 className="mb-2 border-b-2 border-black pb-1 text-xl font-black uppercase">
                    👨‍👩‍👧 {t(lang, "portfolioFamily")}
                  </h2>
                  <table className="w-full text-base">
                    <tbody>
                      {FAMILY_FIELDS.filter((f) => form[f.key]).map((f) => (
                        <tr key={f.key} className="border-b border-gray-300">
                          <td className="w-2/5 py-1.5 pr-3 align-top font-black">{t(lang, f.labelKey)}</td>
                          <td className="py-1.5 font-semibold">{form[f.key]}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* footer */}
          <p className="mt-8 border-t border-gray-400 pt-2 text-xs font-semibold text-gray-600">
            AYTU+ · {new Date().toLocaleDateString(lang === "kk" ? "kk-KZ" : lang === "ru" ? "ru-RU" : "uz-UZ")} ·{" "}
            {t(lang, "emergencyCardTitle")}: {emergencyUrl}
          </p>
        </div>
      </div>

      {/* ================= PRINT: emergency QR card sheet ================= */}
      <div className="aytu-emergency-print hidden" aria-hidden>
        {qrUrl &&
          Array.from({ length: 4 }).map((_, i) => (
            <div
              key={`w${i}`}
              className="emergency-wallet-card relative flex items-center gap-2 border-2 border-black bg-white p-2 text-black"
            >
              <div className="flex min-w-0 flex-1 flex-col">
                <p className="truncate text-[11px] font-black uppercase leading-tight text-red-700">
                  ⚠ {t(lang, "emergencyTitle")}
                </p>
                <p className="truncate text-base font-black leading-tight">{data.childName}</p>
                <p className="text-[8px] font-bold leading-tight">
                  KK: QR сканерлеңіз · RU: Отсканируйте QR · EN: Scan QR to help
                </p>
                {contactPhone && (
                  <p className="mt-1 truncate text-[11px] font-black">
                    ☎ {contactName} {contactPhone}
                  </p>
                )}
                {med("allergies") && (
                  <p className="truncate text-[9px] font-black">
                    ⚕ {t(lang, "allergies")}: {med("allergies")}
                  </p>
                )}
                {med("bloodType") && (
                  <p className="truncate text-[9px] font-bold">
                    🩸 {t(lang, "bloodType")}: {med("bloodType")}
                  </p>
                )}
              </div>
              <img src={qrUrl} alt="" className="size-[34mm] shrink-0" />
            </div>
          ))}
        {qrUrl &&
          Array.from({ length: 2 }).map((_, i) => (
            <div
              key={`b${i}`}
              className="emergency-badge flex flex-col items-center justify-center gap-1 border-2 border-black bg-white p-2 text-black"
            >
              <p className="text-[10px] font-black uppercase leading-none text-red-700">
                ⚠ {t(lang, "emergencyTitle")}
              </p>
              <img src={qrUrl} alt="" className="size-[38mm]" />
              <p className="max-w-full truncate text-sm font-black leading-tight">{data.childName}</p>
              {contactPhone && <p className="truncate text-[10px] font-black">☎ {contactPhone}</p>}
            </div>
          ))}
      </div>
    </Card>
  );
}
