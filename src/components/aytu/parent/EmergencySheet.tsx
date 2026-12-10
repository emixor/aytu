"use client";

/**
 * Emergency sheet (Жедел көмек) — PUBLIC view opened by scanning the QR code
 * on the child's clothing/wallet card (?emergency=SHARECODE).
 * Shows exactly what a helper needs to help ASAP: who the child is, how they
 * communicate, medical alerts and who to call. Big call buttons, high
 * contrast, works on any mirror deployment. Only parent-filled (opt-in)
 * fields are shown — missing fields never break the view.
 */

import { useEffect, useState } from "react";
import { useAytu } from "@/lib/store";
import { t } from "@/lib/i18n";
import type { Lang } from "@/lib/types";
import { AlertTriangle, Phone, Pill, Home, Stethoscope, X, MapPin, HeartPulse } from "lucide-react";
import { Button } from "@/components/ui/button";

interface EmergencyData {
  childName: string;
  avatar: string;
  note: string;
  birthDate: string | null;
  bloodType: string | null;
  allergies: string | null;
  medications: string | null;
  medicalNotes: string | null;
  doctorName: string | null;
  doctorPhone: string | null;
  homeAddress: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  parentName: string | null;
  parentPhone: string | null;
  insuranceNumber: string | null;
}

function CallRow({ name, phone, accent }: { name: string; phone: string; accent?: boolean }) {
  return (
    <a
      href={`tel:${phone.replace(/[^\d+]/g, "")}`}
      className={`aytu-focus flex min-h-[64px] items-center gap-3 rounded-2xl border-2 px-4 py-3 font-black shadow-sm transition active:scale-[0.98] ${
        accent
          ? "border-red-600 bg-red-600 text-white hover:bg-red-700"
          : "border-primary/40 bg-card text-foreground hover:bg-primary/5"
      }`}
    >
      <span
        className={`flex size-11 items-center justify-center rounded-full ${
          accent ? "bg-white/20" : "bg-primary/10"
        }`}
        aria-hidden
      >
        <Phone className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-base">{name}</span>
        <span className={`block text-sm font-bold ${accent ? "text-white/85" : "text-muted-foreground"}`}>
          {phone}
        </span>
      </span>
      <span className="ml-auto shrink-0 rounded-lg bg-white px-2 py-1 text-[11px] font-black uppercase tracking-wide text-red-700">
        {t("kk", "emergencyCall")}
      </span>
    </a>
  );
}

export function EmergencySheet() {
  const loadedAt = useAytu((s) => s.loadedAt);
  const [code, setCode] = useState<string | null>(null);
  const [data, setData] = useState<EmergencyData | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "notfound">("loading");
  const [lang, setLang] = useState<Lang>("kk");

  // deep link ?emergency=CODE — works on any mirror, no login.
  // all setState calls live inside promise callbacks (async → lint-safe).
  useEffect(() => {
    if (!loadedAt) return;
    const params = new URLSearchParams(window.location.search);
    const emergency = params.get("emergency");
    if (!emergency) return;
    const codeValue = emergency.trim().toUpperCase();
    const langParam = params.get("lang");
    const langValue = (langParam && ["kk", "ru", "uz"].includes(langParam) ? langParam : "kk") as Lang;
    fetch(`/api/passport?code=${encodeURIComponent(emergency.trim())}&lang=${langValue}`)
      .then(async (r) => {
        if (!r.ok) throw new Error("not found");
        const d = await r.json();
        if (!d.ok || !d.emergency) throw new Error("not found");
        setCode(codeValue);
        setLang(langValue);
        setData(d.emergency);
        setState("ok");
      })
      .catch(() => {
        setCode(codeValue);
        setLang(langValue);
        setState("notfound");
      });
  }, [loadedAt]);

  if (!code) return null;

  const close = () => {
    setCode(null);
    const url = new URL(window.location.href);
    url.searchParams.delete("emergency");
    window.history.replaceState({}, "", url);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t(lang, "emergencyTitle")}
      className="fixed inset-0 z-[70] overflow-y-auto bg-white"
    >
      {/* header */}
      <div className="sticky top-0 z-10 flex items-center gap-3 border-b-4 border-red-600 bg-red-600 px-4 py-3 text-white shadow-lg">
        <AlertTriangle className="size-7 shrink-0" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-lg font-black leading-tight">{t(lang, "emergencyTitle")}</p>
          <p className="text-xs font-bold text-white/85">AYTU+ · {t(lang, "emergencyScanHelp")}</p>
        </div>
        <div className="flex items-center gap-1.5" role="group" aria-label="language">
          {(["kk", "ru", "uz"] as const).map((l) => (
            <button
              key={l}
              onClick={() => setLang(l)}
              className={`aytu-focus rounded-lg px-2.5 py-1.5 text-xs font-black ${
                lang === l ? "bg-white text-red-600" : "bg-white/15 text-white hover:bg-white/25"
              }`}
              aria-pressed={lang === l}
            >
              {l.toUpperCase()}
            </button>
          ))}
          <button
            onClick={close}
            className="aytu-focus rounded-lg bg-white/15 p-1.5 hover:bg-white/25"
            aria-label={t(lang, "close")}
          >
            <X className="size-4" />
          </button>
        </div>
      </div>

      <div className="mx-auto w-full max-w-xl px-4 py-5">
        {state === "loading" && (
          <div className="flex flex-col items-center gap-3 py-16" role="status">
            <div className="size-10 animate-spin rounded-full border-4 border-red-200 border-t-red-600" aria-hidden />
            <p className="font-bold text-muted-foreground">…</p>
          </div>
        )}

        {state === "notfound" && (
          <div className="flex flex-col items-center gap-3 py-16 text-center">
            <AlertTriangle className="size-12 text-red-600" aria-hidden />
            <p className="text-lg font-black">{t(lang, "emergencyNotFound")}</p>
          </div>
        )}

        {state === "ok" && data && (
          <div className="flex flex-col gap-5">
            {/* child identity */}
            <section className="portfolio-section flex items-center gap-4 rounded-2xl border-2 border-neutral-200 bg-neutral-50 p-4">
              <span className="flex size-20 shrink-0 items-center justify-center rounded-2xl bg-white text-5xl shadow-sm" aria-hidden>
                {data.avatar || "🧒"}
              </span>
              <div className="min-w-0">
                <h1 className="text-2xl font-black leading-tight">{data.childName}</h1>
                <p className="text-sm font-bold text-muted-foreground">AYTU+ · AAC</p>
                {data.birthDate && (
                  <p className="mt-1 text-sm font-bold text-muted-foreground">
                    {t(lang, "birthDate")}: {data.birthDate}
                  </p>
                )}
              </div>
            </section>

            {/* how to communicate */}
            {data.note && (
              <section className="portfolio-section rounded-2xl border-2 border-primary/40 bg-primary/5 p-4">
                <h2 className="mb-1.5 flex items-center gap-2 text-base font-black text-primary">
                  <HeartPulse className="size-5" aria-hidden /> {t(lang, "emergencyHowCommunicate")}
                </h2>
                <p className="text-base font-semibold leading-relaxed">{data.note}</p>
              </section>
            )}

            {/* medical alerts */}
            {(data.allergies || data.medications || data.bloodType || data.medicalNotes || data.insuranceNumber) && (
              <section className="portfolio-section rounded-2xl border-2 border-amber-400 bg-amber-50 p-4">
                <h2 className="mb-2 flex items-center gap-2 text-base font-black text-amber-700">
                  <Pill className="size-5" aria-hidden /> {t(lang, "emergencyMedicalAlerts")}
                </h2>
                <ul className="flex flex-col gap-1.5 text-base font-semibold">
                  {data.allergies && (
                    <li>
                      <span className="font-black text-amber-800">{t(lang, "allergies")}:</span> {data.allergies}
                    </li>
                  )}
                  {data.medications && (
                    <li>
                      <span className="font-black text-amber-800">{t(lang, "medications")}:</span> {data.medications}
                    </li>
                  )}
                  {data.bloodType && (
                    <li>
                      <span className="font-black text-amber-800">{t(lang, "bloodType")}:</span> {data.bloodType}
                    </li>
                  )}
                  {data.medicalNotes && (
                    <li>
                      <span className="font-black text-amber-800">{t(lang, "medicalNotes")}:</span> {data.medicalNotes}
                    </li>
                  )}
                  {data.insuranceNumber && (
                    <li>
                      <span className="font-black text-amber-800">{t(lang, "insuranceNumber")}:</span>{" "}
                      {data.insuranceNumber}
                    </li>
                  )}
                </ul>
              </section>
            )}

            {/* contacts */}
            <section className="portfolio-section flex flex-col gap-2.5">
              <h2 className="flex items-center gap-2 text-base font-black">
                <Phone className="size-5 text-red-600" aria-hidden /> {t(lang, "emergencyContacts")}
              </h2>
              {data.emergencyContactPhone && (
                <CallRow
                  name={data.emergencyContactName || t(lang, "passportEmergency")}
                  phone={data.emergencyContactPhone}
                  accent
                />
              )}
              {data.parentPhone && (
                <CallRow name={data.parentName || t(lang, "parentName")} phone={data.parentPhone} />
              )}
              {data.doctorPhone && (
                <a
                  href={`tel:${data.doctorPhone.replace(/[^\d+]/g, "")}`}
                  className="aytu-focus flex min-h-[56px] items-center gap-3 rounded-2xl border-2 border-muted bg-card px-4 py-2.5 font-bold transition hover:bg-muted/50"
                >
                  <Stethoscope className="size-5 text-primary" aria-hidden />
                  <span className="min-w-0 flex-1 truncate">
                    {data.doctorName || t(lang, "doctorName")} · {data.doctorPhone}
                  </span>
                </a>
              )}
            </section>

            {/* address */}
            {data.homeAddress && (
              <section className="portfolio-section flex items-center gap-3 rounded-2xl border-2 border-muted bg-neutral-50 px-4 py-3">
                <MapPin className="size-5 shrink-0 text-primary" aria-hidden />
                <p className="text-base font-bold">
                  <span className="text-muted-foreground">{t(lang, "homeAddress")}: </span>
                  {data.homeAddress}
                </p>
              </section>
            )}

            {/* nothing filled */}
            {!data.note &&
              !data.allergies &&
              !data.medications &&
              !data.emergencyContactPhone &&
              !data.parentPhone && (
                <p className="rounded-2xl bg-muted/60 p-4 text-center font-bold text-muted-foreground">
                  {t(lang, "portfolioOptional")}
                </p>
              )}

            <Button
              variant="outline"
              onClick={close}
              className="mx-auto min-h-[48px] w-48 font-black"
            >
              <Home className="size-4" aria-hidden /> AYTU+
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
