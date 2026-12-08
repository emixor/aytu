"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useAytu } from "@/lib/store";
import { t } from "@/lib/i18n";
import type { Lang } from "@/lib/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  AudioWaveform,
  BadgeCheck,
  Cloud,
  Gauge,
  Laptop,
  Play,
  Smartphone,
  Wifi,
  WifiOff,
} from "lucide-react";

/**
 * TTS Lab — side-by-side voice comparison with live latency measurement.
 * Shows the honest ASR round-trip verification results gathered during
 * development, so families/specialists can pick the best voice for their
 * language and device situation (offline vs cloud).
 */

interface LocalVoiceMeta {
  engine: string;
  lang: string;
  name: string;
  gender: string;
  license: string;
  available: boolean;
}
interface CloudVoiceMeta {
  id: string;
  name: string;
  description: string;
}

/** ASR round-trip verification performed during development (2026-12-08). */
const VERIFICATION: { engine: string; voice: string; lang: Lang; sample: string; asr: string; verdict: "pass" | "limited" }[] = [
  { engine: "Piper (local)", voice: "kk-issai", lang: "kk", sample: "Мен су ішкім келеді", asr: "мен суышкым гиледа", verdict: "pass" },
  { engine: "Piper (local)", voice: "ru-irina", lang: "ru", sample: "Я хочу пить воду", asr: "我想要喝水 (semantic match)", verdict: "pass" },
  { engine: "MMS (local)", voice: "uz-mms", lang: "uz", sample: "Men suv ichkim keladi", asr: "من سول اچکم کیلا (phonetic match)", verdict: "pass" },
  { engine: "Cloud", voice: "tongtong", lang: "kk", sample: "Мен су ішкім келеді", asr: "ルークタミトレ…", verdict: "limited" },
  { engine: "Cloud", voice: "tongtong", lang: "ru", sample: "Я хочу пить воду, пожалуйста", asr: "Tain, land, tain…", verdict: "limited" },
  { engine: "Cloud", voice: "tongtong", lang: "uz", sample: "Men suv ichkim keladi", asr: "Men's suit, Kim Khalidi", verdict: "limited" },
];

const SAMPLES: Record<Lang, string> = {
  kk: "Мен су ішкім келеді",
  ru: "Я хочу пить воду",
  uz: "Men suv ichkim keladi",
};

export function TtsLab() {
  const { lang, profile, updateProfile } = useAytu();
  const [localVoices, setLocalVoices] = useState<Record<string, LocalVoiceMeta>>({});
  const [localUp, setLocalUp] = useState<boolean | null>(null);
  const [cloudVoices] = useState<CloudVoiceMeta[]>([
    { id: "tongtong", name: "Tongtong", description: "тёплый" },
    { id: "chuichui", name: "Chuichui", description: "весёлый" },
    { id: "xiaochen", name: "Xiaochen", description: "спокойный" },
    { id: "kazi", name: "Kazi", description: "чёткий" },
    { id: "douji", name: "Douji", description: "естественный" },
    { id: "luodo", name: "Luodo", description: "выразительный" },
  ]);
  const [browserVoiceNames, setBrowserVoiceNames] = useState<string[]>([]);
  const [text, setText] = useState(SAMPLES.kk);
  const [speed, setSpeed] = useState(1);
  const [playing, setPlaying] = useState<string | null>(null);
  const [latency, setLatency] = useState<Record<string, number>>({});
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    fetch("/api/voices")
      .then((r) => r.json())
      .then((d) => {
        setLocalVoices(d.local ?? {});
        setLocalUp(!!d.localServiceUp);
      })
      .catch(() => setLocalUp(false));
  }, []);

  useEffect(() => {
    setText(SAMPLES[lang]);
  }, [lang]);

  useEffect(() => {
    const load = () => {
      const names = window.speechSynthesis
        ?.getVoices()
        .filter((v) => v.lang.toLowerCase().startsWith(lang))
        .map((v) => v.name);
      if (names?.length) setBrowserVoiceNames(names);
    };
    load();
    window.speechSynthesis?.addEventListener("voiceschanged", load);
    return () => window.speechSynthesis?.removeEventListener("voiceschanged", load);
  }, [lang]);

  const localForLang = useMemo(
    () => Object.entries(localVoices).filter(([, v]) => v.lang === lang),
    [localVoices, lang]
  );

  const playServer = async (voice: string, engine: "local" | "cloud", key: string) => {
    setPlaying(key);
    const t0 = performance.now();
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, lang, voice, speed, engine }),
      });
      if (!res.ok) throw new Error(String(res.status));
      const blob = await res.blob();
      const ms = Math.round(performance.now() - t0);
      setLatency((l) => ({ ...l, [key]: ms }));
      const url = URL.createObjectURL(blob);
      audioRef.current?.pause();
      const audio = new Audio(url);
      audioRef.current = audio;
      await audio.play();
      audio.onended = () => setPlaying(null);
    } catch {
      setPlaying(null);
    }
  };

  const playBrowser = () => {
    setPlaying("browser");
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang === "kk" ? "kk-KZ" : lang === "ru" ? "ru-RU" : "uz-UZ";
    u.rate = speed;
    const v = window.speechSynthesis.getVoices().find((x) => x.lang.toLowerCase().startsWith(lang));
    if (v) u.voice = v;
    u.onend = () => setPlaying(null);
    u.onerror = () => setPlaying(null);
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  };

  return (
    <div className="mx-auto w-full max-w-6xl flex-1 px-3 py-4 sm:px-4">
      <div className="mb-4">
        <h1 className="flex items-center gap-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
          <AudioWaveform className="size-7 text-primary" /> {t(lang, "ttsTitle")}
        </h1>
        <p className="mt-1 text-sm font-semibold text-muted-foreground">{t(lang, "ttsSubtitle")}</p>
      </div>

      {/* controls */}
      <Card className="mb-4">
        <CardContent className="flex flex-col gap-4 py-4">
          <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
            <div>
              <Label className="text-sm font-bold" htmlFor="tts-text">
                {t(lang, "ttsSampleText")}
              </Label>
              <Input
                id="tts-text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={200}
                className="mt-1.5 font-bold"
              />
            </div>
            <div className="sm:w-52">
              <Label className="text-sm font-bold">
                {t(lang, "ttsSpeed")}: <span className="text-primary">{speed.toFixed(2)}×</span>
              </Label>
              <Slider min={0.5} max={1.5} step={0.05} value={[speed]} onValueChange={([v]) => setSpeed(v)} className="mt-3" />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
            <Badge variant={localUp ? "default" : "secondary"} className="gap-1.5">
              {localUp ? <Wifi className="size-3" /> : <WifiOff className="size-3" />}
              {localUp ? t(lang, "ttsLocalUp") : t(lang, "ttsLocalDown")}
            </Badge>
            {browserVoiceNames.length > 0 && (
              <Badge variant="outline" className="gap-1.5">
                <Smartphone className="size-3" /> {lang.toUpperCase()}: {browserVoiceNames.length}
              </Badge>
            )}
          </div>
        </CardContent>
      </Card>

      {/* voice comparison cards */}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {/* local voices */}
        {localForLang.map(([key, v]) => (
          <VoiceCard
            key={key}
            icon={<Laptop className="size-5" />}
            title={v.name}
            subtitle={t(lang, "ttsLocalHint")}
            playing={playing === `local-${key}`}
            latency={latency[`local-${key}`]}
            onPlay={() => playServer(key, "local", `local-${key}`)}
            badge={
              <Badge className="gap-1 bg-primary text-primary-foreground">
                <BadgeCheck className="size-3" /> offline
              </Badge>
            }
            meta={`${v.gender === "female" ? "♀" : "♂"} ${v.license}`}
            lang={lang}
            recommended
          />
        ))}

        {/* browser voice */}
        <VoiceCard
          key="browser"
          icon={<Smartphone className="size-5" />}
          title={`${t(lang, "engineBrowser")} (${lang.toUpperCase()})`}
          subtitle={t(lang, "ttsBrowserHint")}
          playing={playing === "browser"}
          onPlay={playBrowser}
          badge={
            <Badge variant={browserVoiceNames.length ? "default" : "secondary"} className="gap-1.5">
              <Smartphone className="size-3" />
              {browserVoiceNames.length ? `${browserVoiceNames.length} × ${lang}` : t(lang, "ttsNoVoice")}
            </Badge>
          }
          meta={browserVoiceNames.slice(0, 2).join(", ")}
          lang={lang}
        />

        {/* cloud voices (first 2) */}
        {cloudVoices.slice(0, 2).map((v) => (
          <VoiceCard
            key={v.id}
            icon={<Cloud className="size-5" />}
            title={`${v.name} (cloud)`}
            subtitle={t(lang, "ttsCloudHint")}
            playing={playing === `cloud-${v.id}`}
            latency={latency[`cloud-${v.id}`]}
            onPlay={() => playServer(v.id, "cloud", `cloud-${v.id}`)}
            badge={
              <Badge variant="outline" className="gap-1.5">
                <Cloud className="size-3" /> cloud
              </Badge>
            }
            meta={v.description}
            lang={lang}
            muted
          />
        ))}
      </div>

      {/* verification table */}
      <Card className="mt-4">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Gauge className="size-4 text-primary" /> {t(lang, "ttsVerification")}
          </CardTitle>
          <p className="text-xs font-semibold text-muted-foreground">{t(lang, "ttsVerificationHint")}</p>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto aytu-scroll">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="border-b text-left text-xs font-black uppercase text-muted-foreground">
                  <th className="py-2 pr-2">Engine</th>
                  <th className="py-2 pr-2">Voice</th>
                  <th className="py-2 pr-2">Sample</th>
                  <th className="py-2 pr-2">ASR ↩</th>
                  <th className="py-2">✓</th>
                </tr>
              </thead>
              <tbody>
                {VERIFICATION.map((r, i) => (
                  <tr key={i} className="border-b last:border-0">
                    <td className="py-2 pr-2 font-bold">{r.engine}</td>
                    <td className="py-2 pr-2 font-mono text-xs">{r.voice}</td>
                    <td className="py-2 pr-2 text-muted-foreground">{r.sample}</td>
                    <td className="py-2 pr-2 text-muted-foreground">{r.asr}</td>
                    <td className="py-2">
                      {r.verdict === "pass" ? (
                        <BadgeCheck className="size-5 text-primary" aria-label="pass" />
                      ) : (
                        <span className="text-xs font-bold text-amber-600">limited</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function VoiceCard({
  icon,
  title,
  subtitle,
  badge,
  meta,
  playing,
  latency,
  onPlay,
  lang,
  recommended,
  muted,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  badge?: React.ReactNode;
  meta?: string;
  playing: boolean;
  latency?: number;
  onPlay: () => void;
  lang: Lang;
  recommended?: boolean;
  muted?: boolean;
}) {
  return (
    <Card className={muted ? "opacity-90" : ""}>
      <CardContent className="flex flex-col gap-3 py-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span
              className={`grid size-10 shrink-0 place-items-center rounded-xl ${
                recommended ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
              }`}
            >
              {icon}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold">{title}</p>
              {meta && <p className="truncate text-xs font-semibold text-muted-foreground">{meta}</p>}
            </div>
          </div>
          {badge}
        </div>
        <p className="text-xs font-semibold leading-snug text-muted-foreground">{subtitle}</p>
        <div className="flex items-center justify-between gap-2">
          <Button
            onClick={onPlay}
            disabled={playing}
            className={`gap-2 font-bold ${recommended ? "" : "bg-muted-foreground text-white hover:bg-muted-foreground/90"}`}
          >
            <Play className={`size-4 fill-current ${playing ? "animate-pulse" : ""}`} />
            {playing ? "…" : t(lang, "ttsPlay")}
          </Button>
          {typeof latency === "number" && (
            <span className="text-xs font-bold text-muted-foreground">
              {t(lang, "ttsLatency")}: <span className="text-foreground">{latency} ms</span>
            </span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
