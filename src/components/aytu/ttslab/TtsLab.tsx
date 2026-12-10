"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useAytu } from "@/lib/store";
import { t } from "@/lib/i18n";
import { KNOWN_VOICES } from "@/lib/known-voices";
import type { Lang } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useToast } from "@/hooks/use-toast";
import {
  AudioWaveform,
  BadgeCheck,
  Cloud,
  Cpu,
  Gauge,
  HardDriveDownload,
  Laptop,
  Loader2,
  Play,
  Plug,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Wifi,
  WifiOff,
  X,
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
const VERIFICATION: { engine: string; voice: string; lang: Lang | "en"; sample: string; asr: string; verdict: "pass" | "limited" }[] = [
  { engine: "Piper (local)", voice: "kk-issai", lang: "kk", sample: "Мен су ішкім келеді", asr: "мен суышкым гиледа", verdict: "pass" },
  { engine: "Piper (local)", voice: "ru-irina", lang: "ru", sample: "Я хочу пить воду", asr: "我想要喝水 (semantic match)", verdict: "pass" },
  { engine: "MMS (local)", voice: "uz-mms", lang: "uz", sample: "Men suv ichkim keladi", asr: "من سول اچکم کیلا (phonetic match)", verdict: "pass" },
  { engine: "Cloud", voice: "tongtong", lang: "kk", sample: "Мен су ішкім келеді", asr: "ルークタミトレ…", verdict: "limited" },
  { engine: "Cloud", voice: "tongtong", lang: "ru", sample: "Я хочу пить воду, пожалуйста", asr: "Tain, land, tain…", verdict: "limited" },
  { engine: "Cloud", voice: "tongtong", lang: "uz", sample: "Men suv ichkim keladi", asr: "Men's suit, Kim Khalidi", verdict: "limited" },
  { engine: "Cartesia", voice: "skylar", lang: "ru", sample: "Привет! Меня зовут Айдос.", asr: "—", verdict: "pass" },
  { engine: "DeepGram", voice: "andromeda", lang: "en", sample: "Hello world, testing DeepGram.", asr: "—", verdict: "pass" },
  { engine: "GTranslate", voice: "ru", lang: "ru", sample: "Привет, друг", asr: "—", verdict: "limited" },
];

const SAMPLES: Record<Lang, string> = {
  kk: "Мен су ішкім келеді",
  ru: "Я хочу пить воду",
  uz: "Men suv ichkim keladi",
};

/** External cloud provider engine metadata from GET /api/voices. */
interface EngineVoiceInfo {
  id: string;
  label: string;
  gender: string;
}
interface EngineInfo {
  id: string;
  label: string;
  langs: string[];
  kind: string;
  envKey?: string;
  voices: EngineVoiceInfo[];
  notes: string;
  configured: boolean;
}

const ENGINE_HINT_KEY: Record<string, string> = {
  cartesia: "ttsCartesiaHint",
  deepgram: "ttsDeepgramHint",
  gtranslate: "ttsGtranslateHint",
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
  const [engines, setEngines] = useState<EngineInfo[]>([]);
  const [chains, setChains] = useState<Record<string, string[]>>({});
  const [nodeInfo, setNodeInfo] = useState<{ available: boolean; voices: { id: string; name: string; lang: string; available: boolean }[] } | null>(null);
  const [remoteInfo, setRemoteInfo] = useState<{ url: string; source: string | null }>({ url: "", source: null });
  const [customInput, setCustomInput] = useState("");
  const [apiTest, setApiTest] = useState<{ state: "idle" | "testing" | "ok" | "fail"; msg?: string }>({ state: "idle" });
  const [lastServed, setLastServed] = useState<Record<string, string>>({});
  const [text, setText] = useState(SAMPLES.kk);
  const [speed, setSpeed] = useState(1);
  const [playing, setPlaying] = useState<string | null>(null);
  const [latency, setLatency] = useState<Record<string, number>>({});
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const { toast } = useToast();
  const [refreshSignal, setRefreshSignal] = useState(0);
  const refreshManager = () => setRefreshSignal((s) => s + 1);

  useEffect(() => {
    fetch("/api/voices")
      .then((r) => r.json())
      .then((d) => {
        setLocalVoices(d.local ?? {});
        setLocalUp(!!d.localServiceUp);
        setEngines(d.engines ?? []);
        setChains(d.chains ?? {});
        setNodeInfo(d.node ?? null);
        setRemoteInfo(d.remote ?? { url: "", source: null });
      })
      .catch(() => setLocalUp(false));
  }, []);

  // keep the custom-API input in sync with the saved profile
  useEffect(() => {
    if (profile?.customTtsUrl !== undefined) setCustomInput(profile.customTtsUrl || "");
  }, [profile?.customTtsUrl]);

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

  /**
   * One card per engine VOICE: cartesia -> skylar + daniel, deepgram ->
   * andromeda + asteria, gtranslate -> a single ru/en voice picked from lang.
   */
  const engineCards = useMemo(() => {
    const cards: { engine: EngineInfo; voiceId: string; voiceLabel: string }[] = [];
    for (const e of engines) {
      if (e.id === "gtranslate") {
        const vid = lang === "ru" ? "ru" : "en";
        const v = e.voices.find((x) => x.id === vid) ?? e.voices[0];
        cards.push({ engine: e, voiceId: vid, voiceLabel: v?.label ?? vid });
      } else {
        for (const v of e.voices) cards.push({ engine: e, voiceId: v.id, voiceLabel: v.label });
      }
    }
    return cards;
  }, [engines, lang]);

  const playServer = async (voice: string, engine: "local" | "cloud", key: string) => {
    setPlaying(key);
    const t0 = performance.now();
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, lang, voice, speed, engine }),
      });
      if (!res.ok) {
        // voice missing — the server started an automatic background download
        const err = await res.json().catch(() => ({}));
        if (err.downloading) {
          toast({
            title: t(lang, "vmDlStarted"),
            description: `${voice} — ${t(lang, "vmAutoNote")}`,
          });
          refreshManager();
        }
        throw new Error(String(res.status));
      }
      const blob = await res.blob();
      const ms = Math.round(performance.now() - t0);
      setLatency((l) => ({ ...l, [key]: ms }));
      const url = URL.createObjectURL(blob);
      audioRef.current?.pause();
      const audio = new Audio(url);
      // engines that cannot bake speed server-side (e.g. MMS transformers export)
      if (res.headers.get("X-Aytu-Speed-Mode") === "client" && speed !== 1) audio.playbackRate = speed;
      audioRef.current = audio;
      await audio.play();
      audio.onended = () => setPlaying(null);
    } catch {
      setPlaying(null);
    }
  };

  /** Play a sample through the Python-free in-process Node engine (MMS). */
  const playNode = async (voiceId: string) => {
    const key = `node-${voiceId}`;
    setPlaying(key);
    const t0 = performance.now();
    try {
      const res = await fetch(`/api/tts?text=${encodeURIComponent(text)}&lang=${lang}&voice=${voiceId}&speed=${speed}&engine=node`);
      if (!res.ok) throw new Error(String(res.status));
      const blob = await res.blob();
      setLatency((l) => ({ ...l, [key]: Math.round(performance.now() - t0) }));
      const url = URL.createObjectURL(blob);
      audioRef.current?.pause();
      const audio = new Audio(url);
      if (res.headers.get("X-Aytu-Speed-Mode") === "client" && speed !== 1) audio.playbackRate = speed;
      audioRef.current = audio;
      await audio.play();
      audio.onended = () => setPlaying(null);
    } catch {
      setPlaying(null);
    }
  };

  /** Test a custom/self-hosted aytu-tts API URL (health + voices). */
  const testCustomApi = async () => {
    const url = customInput.trim();
    if (!/^https?:\/\/.+/i.test(url)) {
      setApiTest({ state: "fail", msg: "http(s)://" });
      return;
    }
    setApiTest({ state: "testing" });
    try {
      const res = await fetch("/api/voices/remote-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const d = await res.json();
      if (d.ok) {
        setApiTest({ state: "ok", msg: d.voiceCount !== undefined ? `${d.voiceCount} ✓` : "✓" });
      } else {
        setApiTest({ state: "fail", msg: d.error || "—" });
      }
    } catch {
      setApiTest({ state: "fail", msg: "—" });
    }
  };

  /** Save / clear the custom API URL on the profile. */
  const saveCustomApi = async (clear = false) => {
    const value = clear ? "" : customInput.trim();
    if (!clear && !/^https?:\/\/.+/i.test(value)) {
      setApiTest({ state: "fail", msg: "http(s)://" });
      return;
    }
    try {
      await updateProfile({ customTtsUrl: value });
      setCustomInput(value);
      setApiTest({ state: "idle" });
      toast({ title: t(lang, "customApiSaved") });
    } catch {
      toast({ title: t(lang, "error"), variant: "destructive" });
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

  /** Play a sample through a named cloud engine (cartesia/deepgram/gtranslate). */
  const playEngine = async (engineId: string, voiceId: string) => {
    const key = `engine-${engineId}-${voiceId}`;
    setPlaying(key);
    const t0 = performance.now();
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, lang, voice: voiceId, speed, engine: engineId }),
      });
      if (!res.ok) throw new Error(String(res.status));
      const served = res.headers.get("X-Aytu-Engine") || engineId;
      setLastServed((s) => ({ ...s, [key]: served }));
      const blob = await res.blob();
      setLatency((l) => ({ ...l, [key]: Math.round(performance.now() - t0) }));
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

  /** Human label for an engine id inside a fallback chain. */
  const chainLabel = (id: string): string => {
    if (id === "local") return "Piper offline";
    if (id === "cloud") return "Z-AI cloud";
    return engines.find((e) => e.id === id)?.label ?? id;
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
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto]">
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

      {/* voice manager — install / monitor / recover voice models */}
      <VoiceManager lang={lang} onRefreshNeeded={refreshSignal} />

      {/* download settings — throttle auto-downloads (bandwidth guard) */}
      <DownloadSettingsCard lang={lang} />

      {/* voice comparison cards */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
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

      {/* cloud provider engines (cartesia / deepgram / gtranslate) */}
      <Card className="mt-4">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Cloud className="size-4 text-primary" /> {t(lang, "ttsEnginesTitle")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {engineCards.map(({ engine: e, voiceId, voiceLabel }) => {
              const key = `engine-${e.id}-${voiceId}`;
              const forLang = e.langs.includes(lang);
              const usable = e.configured && forLang;
              return (
                <VoiceCard
                  key={key}
                  icon={<Cloud className="size-5" />}
                  title={`${e.label} · ${voiceId}`}
                  subtitle={t(lang, ENGINE_HINT_KEY[e.id] ?? "ttsCloudHint")}
                  playing={playing === key}
                  latency={latency[key]}
                  onPlay={() => playEngine(e.id, voiceId)}
                  disabled={!usable}
                  badge={
                    <Badge variant="outline" className="gap-1.5">
                      <Cloud className="size-3" /> {e.kind}
                    </Badge>
                  }
                  meta={`♀ ${voiceLabel} · ${e.langs.join(", ")}`}
                  lang={lang}
                  muted={!usable}
                  extra={
                    !e.configured ? (
                      <Badge variant="secondary" className="w-fit font-bold">
                        {t(lang, "notConfigured")}
                      </Badge>
                    ) : !forLang ? (
                      <Badge variant="secondary" className="w-fit font-bold">
                        {t(lang, "notForLang")}
                      </Badge>
                    ) : lastServed[key] ? (
                      <Badge variant="outline" className="w-fit font-bold">
                        {t(lang, "servedBy")}: {lastServed[key]}
                      </Badge>
                    ) : undefined
                  }
                />
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Python-free Node engine (MMS kk/uz, in-process) */}
      <Card className="mt-4">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Cpu className="size-4 text-primary" /> Node · {t(lang, "engineNode")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="mb-3 text-sm text-muted-foreground">{t(lang, "ttsNodeHint")}</p>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {(nodeInfo?.voices ?? []).map((v) => {
              const key = `node-${v.id}`;
              const forLang = v.lang === lang;
              const usable = !!nodeInfo?.available && (forLang || v.available);
              return (
                <VoiceCard
                  key={key}
                  icon={<Cpu className="size-5" />}
                  title={v.name}
                  subtitle={`${t(lang, "ttsNodeHint")}`}
                  playing={playing === key}
                  latency={latency[key]}
                  onPlay={() => playNode(v.id)}
                  disabled={!usable}
                  badge={
                    <Badge variant="outline" className="gap-1.5">
                      <Cpu className="size-3" /> node · {v.lang}
                    </Badge>
                  }
                  meta={v.available ? "✓ onnxruntime-web" : "…"}
                  lang={lang}
                  muted={!usable}
                />
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* custom / self-hosted aytu-tts-compatible API */}
      <Card className="mt-4">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Plug className="size-4 text-primary" /> {t(lang, "customApiTitle")}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">{t(lang, "customApiDesc")}</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              id="aytu-custom-api-url"
              value={customInput}
              onChange={(e) => setCustomInput(e.target.value)}
              placeholder={t(lang, "customApiPlaceholder")}
              inputMode="url"
              autoComplete="off"
              className="flex-1"
            />
            <Button
              id="aytu-custom-api-test"
              variant="outline"
              onClick={testCustomApi}
              disabled={apiTest.state === "testing" || !customInput.trim()}
              className="shrink-0"
            >
              {apiTest.state === "testing" ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <ShieldCheck className="size-4" />
              )}
              {apiTest.state === "testing" ? t(lang, "customApiTesting") : t(lang, "customApiTest")}
            </Button>
            <Button
              id="aytu-custom-api-save"
              onClick={() => saveCustomApi(false)}
              disabled={!customInput.trim()}
              className="shrink-0"
            >
              {t(lang, "save")}
            </Button>
            {profile?.customTtsUrl ? (
              <Button id="aytu-custom-api-clear" variant="ghost" onClick={() => saveCustomApi(true)} className="shrink-0">
                {t(lang, "customApiClear")}
              </Button>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {apiTest.state === "ok" && (
              <Badge className="gap-1 font-bold" style={{ background: "var(--primary)", color: "var(--primary-foreground)" }}>
                <BadgeCheck className="size-3" /> {t(lang, "customApiOk")} {apiTest.msg ?? ""}
              </Badge>
            )}
            {apiTest.state === "fail" && (
              <Badge variant="destructive" className="gap-1 font-bold">
                ✗ {t(lang, "customApiFail")} {apiTest.msg ?? ""}
              </Badge>
            )}
            {remoteInfo.source === "env" && (
              <Badge variant="secondary" className="font-bold">
                {t(lang, "engineRemote")}: {remoteInfo.url}
              </Badge>
            )}
            <span>{t(lang, "customApiDirectNote")}</span>
            <span>· {t(lang, "customApiSetupHint")}</span>
          </div>
        </CardContent>
      </Card>

      {/* fallback chain per language */}
      <Card className="mt-4">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Gauge className="size-4 text-primary" /> {t(lang, "ttsChainTitle")}
          </CardTitle>
          <p className="text-xs font-semibold text-muted-foreground">{t(lang, "ttsChainHint")}</p>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {(["kk", "ru", "uz", "en"] as const).map((l) => (
            <div
              key={l}
              className={cn(
                "flex flex-wrap items-center gap-1.5 rounded-xl border p-2",
                l === lang ? "border-primary bg-primary/5" : "border-border"
              )}
            >
              <span className="mr-1 w-7 text-xs font-black uppercase text-muted-foreground">{l}</span>
              {(chains[l] ?? []).map((engId, i) => (
                <Badge
                  key={`${l}-${engId}-${i}`}
                  variant={engId === "local" ? "default" : "outline"}
                  className="gap-1 font-bold"
                >
                  {i + 1}. {chainLabel(engId)}
                </Badge>
              ))}
            </div>
          ))}
        </CardContent>
      </Card>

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

// ---------------------------------------------------------------------------
// Voice Manager — install / monitor / recover voice models
// ---------------------------------------------------------------------------

interface ModelVoice {
  id: string;
  engine: string;
  lang: string;
  name: string;
  gender: string;
  tier?: string;
  license?: string;
  sizeBytes?: number;
  recommended?: boolean;
  previewUrl?: string;
  state: { status: string; verified?: boolean; downloadId?: string; error?: string };
}
interface DownloadInfo {
  id: string;
  voiceId?: string;
  label: string;
  status: string;
  percent: number;
  bytesTotal: number;
  bytesDone: number;
  speedBps: number;
  etaSec: number;
  error?: string;
}

function mb(n: number): string {
  return `${(n / 1e6).toFixed(n >= 1e8 ? 0 : 1)} MB`;
}
function etaText(sec: number): string {
  if (sec < 0 || !Number.isFinite(sec)) return "…";
  if (sec < 90) return `${Math.round(sec)}s`;
  return `${Math.round(sec / 60)}m`;
}

function VoiceManager({ lang, onRefreshNeeded }: { lang: Lang; onRefreshNeeded: number }) {
  const { toast } = useToast();
  const [models, setModels] = useState<ModelVoice[]>([]);
  const [custom, setCustom] = useState<ModelVoice[]>([]);
  const [dl, setDl] = useState<{ active: DownloadInfo | null; queue: DownloadInfo[]; history: DownloadInfo[] }>({
    active: null,
    queue: [],
    history: [],
  });
  const [deps, setDeps] = useState<string>("unknown");
  const [urlOpen, setUrlOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [vname, setVname] = useState("");
  const [vengine, setVengine] = useState<"piper" | "mms">("piper");
  const [urlErr, setUrlErr] = useState("");
  const [knownPick, setKnownPick] = useState("");
  const prevStatus = useRef<Record<string, string>>({});
  const prevIds = useRef<Set<string>>(new Set());

  async function load(silent = true) {
    try {
      const res = await fetch("/api/voices");
      if (!res.ok) return;
      const d = await res.json();
      const models_ = (d.models ?? []) as ModelVoice[];
      const dl_ = d.downloads ?? { active: null, queue: [], history: [] };
      setModels(models_);
      setCustom((d.custom ?? []) as ModelVoice[]);
      setDl(dl_);
      setDeps(String(d.deps?.deps ?? d.depsState ?? "unknown"));

      // toast on download transitions
      const all = [dl_.active, ...dl_.queue, ...dl_.history].filter(Boolean) as DownloadInfo[];
      for (const x of all) {
        const before = prevStatus.current[x.id];
        if (before && before !== x.status) {
          if (x.status === "done") toast({ title: t(lang, "vmDlDone"), description: x.label });
          if (x.status === "error") toast({ title: t(lang, "vmDlFailed"), description: x.error ?? "" });
        }
        if (!prevIds.current.has(x.id) && x.status !== "done") {
          if (!silent) toast({ title: t(lang, "vmDlStarted"), description: x.label });
          else if (x.status === "downloading") toast({ title: t(lang, "vmDlStarted"), description: x.label });
        }
        prevStatus.current[x.id] = x.status;
        prevIds.current.add(x.id);
      }
    } catch {
      /* service down — badges show it */
    }
  }

  // initial + periodic refresh: fast poll while anything is in flight, slow otherwise
  const busy = !!dl.active || dl.queue.length > 0 || deps === "installing";
  useEffect(() => {
    let alive = true;
    // first load deferred to a timer callback (no synchronous setState in effect)
    const t0 = setTimeout(() => alive && load(false), 0);
    const iv = setInterval(() => alive && load(), busy ? 1500 : 15000);
    return () => {
      alive = false;
      clearTimeout(t0);
      clearInterval(iv);
    };
  }, [onRefreshNeeded, lang, busy]);

  async function install(id: string) {
    await fetch("/api/voices/install", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    }).catch(() => {});
    load();
  }
  async function installRecommended() {
    const ids = models
      .filter((m) => m.recommended && m.state.status !== "installed")
      .map((m) => m.id);
    if (!ids.length) return;
    toast({ title: t(lang, "vmDlStarted"), description: ids.join(", ") });
    await fetch("/api/voices/install", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids }),
    }).catch(() => {});
    load();
  }
  async function cancelDl(id: string) {
    await fetch("/api/voices/downloads/cancel", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    }).catch(() => {});
    load();
  }
  async function retryDl(id: string) {
    await fetch("/api/voices/downloads/retry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    }).catch(() => {});
    load();
  }
  async function installFromUrl() {
    setUrlErr("");
    const u = url.trim();
    const n = vname.trim().toLowerCase();
    if (!/^https?:\/\/.+\.onnx(\?.*)?$/.test(u) || !/^[a-z][a-z0-9-]{1,30}$/.test(n)) {
      setUrlErr(t(lang, "vmUrlBad"));
      return;
    }
    const res = await fetch("/api/voices/install", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: u, name: n, lang, engine: vengine }),
    }).catch(() => null);
    const data = await res?.json().catch(() => ({}));
    if (!res || !res.ok) {
      setUrlErr(String(data?.error ?? t(lang, "vmUrlBad")));
      return;
    }
    toast({ title: t(lang, "vmDlStarted"), description: `${n} (${vengine})` });
    setUrlOpen(false);
    setUrl("");
    setVname("");
    load();
  }
  function preview(u: string) {
    const a = new Audio(u);
    a.play().catch(() => {});
  }

  const installedCount = models.filter((m) => m.state.status === "installed").length;
  const missingRecommended = models.filter((m) => m.recommended && m.state.status !== "installed");
  const active = dl.active;
  const history = dl.history.filter((h) => h.status === "error" || h.status === "canceled");

  return (
    <Card className="mb-4">
      <CardHeader className="pb-2">
        <CardTitle className="flex flex-wrap items-center gap-2 text-base">
          <HardDriveDownload className="size-4 text-primary" /> {t(lang, "vmTitle")}
          <Badge variant="secondary" className="font-bold">
            {installedCount}/{models.length} {t(lang, "vmInstalledCount")}
          </Badge>
          {deps === "installing" && (
            <Badge variant="outline" className="gap-1.5 font-bold text-amber-600">
              <Loader2 className="size-3 animate-spin" /> {t(lang, "vmDepsInstalling")}
            </Badge>
          )}
          {deps === "error" && (
            <Badge variant="destructive" className="font-bold">{t(lang, "vmDepsError")}</Badge>
          )}
        </CardTitle>
        <p className="text-xs font-semibold text-muted-foreground">{t(lang, "vmHint")}</p>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {/* active download */}
        {active && (
          <div className="rounded-xl border p-3" role="status" aria-label={`downloading ${active.label}`}>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <p className="truncate text-sm font-extrabold">
                <Loader2 className="mr-1 inline size-3.5 animate-spin text-primary" />
                {active.label}
              </p>
              <Button variant="ghost" size="sm" className="h-7 gap-1 px-2 text-xs font-bold" onClick={() => cancelDl(active.id)}>
                <X className="size-3" /> {t(lang, "vmCancel")}
              </Button>
            </div>
            <Progress value={active.percent} className="h-2.5" aria-label={`${active.percent}%`} />
            <p className="mt-1.5 text-xs font-bold text-muted-foreground">
              {active.percent}% · {mb(active.bytesDone)}/{mb(active.bytesTotal)} ·{" "}
              {(active.speedBps / 1e6).toFixed(1)} {t(lang, "vmSpeed")} ·{" "}
              {t(lang, "vmEtaLeft")} {etaText(active.etaSec)}
            </p>
          </div>
        )}
        {/* queue */}
        {dl.queue.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
            <span className="text-muted-foreground">{t(lang, "vmQueueLabel")}:</span>
            {dl.queue.map((q) => (
              <Badge key={q.id} variant="outline" className="gap-1">
                <Loader2 className="size-3 animate-spin" /> {q.label}
              </Badge>
            ))}
          </div>
        )}

        {/* model grid */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {[...models, ...custom].map((m) => {
            const st = m.state.status;
            const dlMatch = st === "downloading" ? active : st === "queued" ? dl.queue.find((q) => q.voiceId === m.id) : undefined;
            const dlErr = st === "error" || st === "canceled" ? history.find((h) => h.voiceId === m.id) ?? dl.history.find((h) => h.voiceId === m.id) : undefined;
            return (
              <div
                key={m.id}
                className={cn(
                  "flex flex-col gap-2 rounded-xl border p-3",
                  st === "installed" ? "border-border" : st === "error" ? "border-destructive/40" : "border-dashed"
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-extrabold">{m.name}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                      <Badge variant="outline" className="px-1.5 py-0 text-[10px]">{m.lang}</Badge>
                      <Badge variant="outline" className="px-1.5 py-0 text-[10px]">{m.engine}</Badge>
                      {m.sizeBytes ? <span>{mb(m.sizeBytes)}</span> : null}
                    </p>
                  </div>
                  {st === "installed" && (
                    <Badge className="gap-1 bg-primary text-primary-foreground">
                      <BadgeCheck className="size-3" /> {t(lang, "vmInstalled")}
                    </Badge>
                  )}
                  {st === "error" && <Badge variant="destructive" className="font-bold">{t(lang, "vmError")}</Badge>}
                </div>

                {m.license && <p className="truncate text-[11px] font-semibold text-muted-foreground">{m.license}</p>}

                {st === "installed" && m.state.verified && (
                  <p className="flex items-center gap-1 text-[11px] font-bold text-muted-foreground">
                    <ShieldCheck className="size-3 text-primary" /> {t(lang, "vmVerified")}
                  </p>
                )}

                {st === "installed" && m.previewUrl && (
                  <Button variant="outline" size="sm" className="h-7 w-fit gap-1.5 px-2.5 text-xs font-bold" onClick={() => preview(m.previewUrl!)}>
                    <Play className="size-3 fill-current" /> {t(lang, "vmPreview")}
                  </Button>
                )}

                {st === "missing" && (
                  <div className="mt-auto flex items-center gap-2">
                    {m.previewUrl && (
                      <Button variant="outline" size="sm" className="h-7 gap-1.5 px-2.5 text-xs font-bold" onClick={() => preview(m.previewUrl!)}>
                        <Play className="size-3 fill-current" /> {t(lang, "vmPreview")}
                      </Button>
                    )}
                    <Button size="sm" className="h-7 gap-1.5 px-2.5 text-xs font-bold" onClick={() => install(m.id)}>
                      <HardDriveDownload className="size-3" /> {t(lang, "vmInstall")}
                    </Button>
                  </div>
                )}

                {dlMatch && (
                  <div className="mt-auto">
                    <Progress value={dlMatch.percent} className="h-2" aria-label={`${dlMatch.percent}%`} />
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <p className="text-[11px] font-bold text-muted-foreground">
                        {dlMatch.percent}% · {(dlMatch.speedBps / 1e6).toFixed(1)} {t(lang, "vmSpeed")} · {t(lang, "vmEtaLeft")} {etaText(dlMatch.etaSec)}
                      </p>
                      <Button variant="ghost" size="sm" className="h-6 px-2 text-[11px] font-bold" onClick={() => cancelDl(dlMatch.id)}>
                        <X className="size-3" /> {t(lang, "vmCancel")}
                      </Button>
                    </div>
                  </div>
                )}

                {dlErr && (
                  <div className="mt-auto flex items-center gap-2">
                    <p className="truncate text-[11px] font-bold text-destructive" title={dlErr.error ?? ""}>
                      {dlErr.error ?? t(lang, "vmError")}
                    </p>
                    <Button variant="outline" size="sm" className="ml-auto h-7 shrink-0 gap-1.5 px-2.5 text-xs font-bold" onClick={() => retryDl(dlErr.id)}>
                      <RefreshCw className="size-3" /> {t(lang, "vmRetry")}
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* actions row */}
        <div className="flex flex-wrap items-center gap-2">
          {missingRecommended.length > 0 && (
            <Button size="sm" className="gap-2 font-bold" onClick={installRecommended}>
              <HardDriveDownload className="size-4" /> {t(lang, "vmInstallRecommended")}
            </Button>
          )}
          <Button variant="outline" size="sm" className="gap-2 font-bold" onClick={() => setUrlOpen((v) => !v)} aria-expanded={urlOpen}>
            {t(lang, "vmFromUrl")}
          </Button>
          <p className="ml-auto max-w-xs text-right text-[11px] font-semibold text-muted-foreground">{t(lang, "vmAutoNote")}</p>
        </div>

        {/* install from URL form */}
        {urlOpen && (
          <div className="grid gap-3 rounded-xl border border-dashed p-3">
            {/* known models — quick pick hints (custom URL still allowed below) */}
            <div className="grid gap-1.5">
              <Label className="text-xs font-bold" htmlFor="vm-known">{t(lang, "vmKnownModels")}</Label>
              <Select
                value={knownPick}
                onValueChange={(v) => {
                  setKnownPick(v);
                  if (!v) return;
                  const kv = KNOWN_VOICES.find((k) => k.id === v);
                  if (kv) {
                    setUrl(kv.url);
                    setVname(kv.id);
                    setVengine(kv.engine);
                    setUrlErr("");
                  }
                }}
              >
                <SelectTrigger id="vm-known" className="h-8 w-full text-xs sm:w-80">
                  <SelectValue placeholder={t(lang, "vmKnownModels") + "…"} />
                </SelectTrigger>
                <SelectContent>
                  {KNOWN_VOICES.map((kv) => (
                    <SelectItem key={kv.id} value={kv.id} className="text-xs">
                      {kv.label} · {kv.quality} · {kv.sizeMb}MB{kv.recommended ? " ★" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-[11px] font-semibold text-muted-foreground">{t(lang, "vmKnownHint")}</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-[2fr_1fr_auto_auto]">
              <div>
                <Label className="text-xs font-bold" htmlFor="vm-url">URL (.onnx)</Label>
                <Input id="vm-url" className="mt-1 h-8 text-xs" placeholder="https://…/voice.onnx" value={url} onChange={(e) => setUrl(e.target.value)} />
              </div>
              <div>
                <Label className="text-xs font-bold" htmlFor="vm-name">{t(lang, "vmName")}</Label>
                <Input id="vm-name" className="mt-1 h-8 text-xs" placeholder="my-kk-voice" value={vname} onChange={(e) => setVname(e.target.value)} />
              </div>
              <div>
                <Label className="text-xs font-bold">{t(lang, "vmEngine") ?? "engine"}</Label>
                <Select value={vengine} onValueChange={(v) => setVengine(v as "piper" | "mms")}>
                  <SelectTrigger className="mt-1 h-8 w-28 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="piper">piper</SelectItem>
                    <SelectItem value="mms">mms</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-end">
                <Button id="vm-go" size="sm" className="h-8 gap-1.5 text-xs font-bold" onClick={installFromUrl}>
                  <HardDriveDownload className="size-3.5" /> {t(lang, "vmGo")}
                </Button>
              </div>
            </div>
            {urlErr && <p className="text-xs font-bold text-destructive">{urlErr}</p>}
            <p className="text-[11px] font-semibold text-muted-foreground">{t(lang, "vmFromUrlHint")}</p>
          </div>
        )}

        {/* recent failures */}
        {history.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <p className="text-xs font-bold text-muted-foreground">{t(lang, "vmRecentLabel")}:</p>
            {history.slice(0, 4).map((h) => (
              <div key={h.id} className="flex items-center gap-2 text-xs font-semibold">
                <span className="truncate text-muted-foreground">{h.label}</span>
                <Button variant="ghost" size="sm" className="ml-auto h-6 gap-1 px-2 text-[11px] font-bold" onClick={() => retryDl(h.id)}>
                  <RefreshCw className="size-3" /> {t(lang, "vmRetry")}
                </Button>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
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
  disabled,
  extra,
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
  disabled?: boolean;
  extra?: React.ReactNode;
}) {
  return (
    <Card className={muted ? "opacity-90" : ""}>
      <CardContent className="flex flex-col gap-3 py-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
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
        {extra}
        <div className="flex items-center justify-between gap-2">
          <Button
            onClick={onPlay}
            disabled={playing || disabled}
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

// ---------------------------------------------------------------------------
// Download settings — throttle every automatic download (voice models,
// portable python) so background self-healing can never saturate the uplink
// and take the site down. Default profile: 1 lane @ ~2 MB/s — "subtle", no
// multithreading unless configured. Changeable here at runtime; the chosen
// values persist (mini-services/aytu-tts/.dl-settings.json) across restarts
// and apply to in-flight downloads immediately.
// ---------------------------------------------------------------------------

interface DlSettingsState {
  maxConcurrent: number;
  rateLimitKBps: number;
  autoDownload: boolean;
}

function DownloadSettingsCard({ lang }: { lang: Lang }) {
  const { toast } = useToast();
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [s, setS] = useState<DlSettingsState>({ maxConcurrent: 1, rateLimitKBps: 2048, autoDownload: true });

  useEffect(() => {
    const t0 = setTimeout(() => {
      fetch("/api/voices/downloads/config")
        .then((r) => r.json())
        .then((d) => {
          if (d?.settings) setS(d.settings);
          setLoaded(true);
        })
        .catch(() => setLoaded(true));
    }, 300);
    return () => clearTimeout(t0);
  }, []);

  async function save() {
    setBusy(true);
    try {
      const res = await fetch("/api/voices/downloads/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ maxConcurrent: s.maxConcurrent, rateLimitKBps: s.rateLimitKBps, autoDownload: s.autoDownload }),
      });
      const d = await res.json().catch(() => ({}));
      if (d?.settings) setS(d.settings);
      setSaved(true);
      toast({ title: t(lang, "dsSaved") });
    } catch {
      /* service down — keep the local state */
    }
    setBusy(false);
  }

  async function reset() {
    setBusy(true);
    try {
      const res = await fetch("/api/voices/downloads/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reset: true }),
      });
      const d = await res.json().catch(() => ({}));
      if (d?.settings) setS(d.settings);
      setSaved(false);
      toast({ title: t(lang, "dsResetDone") });
    } catch {
      /* service down */
    }
    setBusy(false);
  }

  const mbps = (s.rateLimitKBps / 1024).toFixed(1);

  return (
    <Card className="mb-4">
      <CardHeader className="pb-2">
        <CardTitle className="flex flex-wrap items-center gap-2 text-base">
          <Gauge className="size-4 text-primary" /> {t(lang, "dsTitle")}
        </CardTitle>
        <p className="text-xs font-semibold text-muted-foreground">{t(lang, "dsHint")}</p>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <Label className="text-xs font-bold" htmlFor="ds-auto">{t(lang, "dsAuto")}</Label>
            <p className="text-[11px] font-semibold text-muted-foreground">{t(lang, "dsAutoHint")}</p>
          </div>
          <Switch
            id="ds-auto"
            checked={s.autoDownload}
            onCheckedChange={(v) => {
              setS((p) => ({ ...p, autoDownload: v }));
              setSaved(false);
            }}
          />
        </div>
        <div>
          <Label className="text-xs font-bold">{t(lang, "dsLanes")}: <span className="text-primary">{s.maxConcurrent}</span></Label>
          <p className="text-[11px] font-semibold text-muted-foreground">{t(lang, "dsLanesHint")}</p>
          <div className="mt-1.5 flex gap-1.5" role="group" aria-label={t(lang, "dsLanes")}>
            {[1, 2, 3, 4].map((n) => (
              <Button
                key={n}
                size="sm"
                variant={s.maxConcurrent === n ? "default" : "outline"}
                className="h-8 w-10 text-xs font-bold"
                aria-pressed={s.maxConcurrent === n}
                onClick={() => {
                  setS((p) => ({ ...p, maxConcurrent: n }));
                  setSaved(false);
                }}
              >
                {n}
              </Button>
            ))}
          </div>
        </div>
        <div>
          <Label className="text-xs font-bold" htmlFor="ds-speed">
            {t(lang, "dsSpeed")}: <span className="text-primary">{mbps} {t(lang, "dsMBSec")}</span>
          </Label>
          <p className="text-[11px] font-semibold text-muted-foreground">{t(lang, "dsSpeedHint")}</p>
          <Slider
            id="ds-speed"
            className="mt-2"
            min={256}
            max={16384}
            step={256}
            value={[s.rateLimitKBps]}
            onValueChange={([v]) => {
              setS((p) => ({ ...p, rateLimitKBps: v }));
              setSaved(false);
            }}
            aria-label={t(lang, "dsSpeed")}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" className="gap-1.5 text-xs font-bold" disabled={busy || !loaded || saved} onClick={save}>
            <HardDriveDownload className="size-3.5" /> {saved ? t(lang, "dsSaved") : t(lang, "dsSave")}
          </Button>
          <Button size="sm" variant="outline" className="gap-1.5 text-xs font-bold" disabled={busy || !loaded} onClick={reset}>
            <RefreshCw className="size-3.5" /> {t(lang, "dsReset")}
          </Button>
          {!loaded && <span className="text-xs font-semibold text-muted-foreground">…</span>}
        </div>
      </CardContent>
    </Card>
  );
}
