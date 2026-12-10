"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useAytu } from "@/lib/store";
import { t } from "@/lib/i18n";
import { CATEGORIES, CATEGORY_MAP, type CategoryKey } from "@/data/vocabulary";
import { labelOf } from "@/lib/types";
import type { SymbolDTO } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Activity,
  BarChart3,
  CalendarDays,
  Camera,
  Copy,
  Heart,
  HeartHandshake,
  Link2,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
  Trophy,
  UserRound,
} from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { FamilyVoice } from "./FamilyVoice";
import { MilestoneCard } from "./MilestoneCard";
import { PassportCard } from "./PassportCard";
import { A11ySettings } from "./A11ySettings";
import { EgovGuide } from "./EgovGuide";

/** Lightweight dependency-free bar chart (14-day activity). */
function ActivityChart({ data }: { data: { date: string; count: number }[] }) {
  const max = Math.max(1, ...data.map((d) => d.count));
  return (
    <div className="flex h-56 items-end gap-1 overflow-x-auto aytu-scroll" role="img" aria-label="activity chart">
      {data.map((d) => (
        <div key={d.date} className="group flex min-w-[18px] flex-1 flex-col items-center gap-1">
          <span className="text-[10px] font-black text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100">
            {d.count}
          </span>
          <div
            className="w-full rounded-t-md bg-primary/85 transition-all hover:bg-primary"
            style={{ height: `${Math.max(4, (d.count / max) * 170)}px` }}
            title={`${d.date}: ${d.count}`}
          />
          <span className="w-full truncate text-center text-[9px] font-bold text-muted-foreground">
            {new Date(d.date).getDate()}
          </span>
        </div>
      ))}
    </div>
  );
}

/**
 * Parent & Specialist Mode:
 *  - Progress dashboard (usage events, timeline, top words, chart)
 *  - Vocabulary editor (add custom photo symbols)
 *  - Child profile & voice settings + share code
 */

interface Stats {
  total: number;
  wordsTotal: number;
  totalWeek: number;
  totalToday: number;
  activeDays: number;
  firstEventAt: string | null;
  topWords: { symbolId: string | null; count: number; labelKk: string; labelRu: string; labelUz: string; image: string }[];
  series: { date: string; count: number }[];
  byType: { type: string; count: number }[];
}

export function ParentMode() {
  const { lang } = useAytu();
  const profileReady = useAytu((s) => !!s.profile);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch("/api/usage/stats?days=14");
        const data = await res.json();
        if (alive && data.ok) setStats(data.stats);
      } catch {
        // transient — keep last known stats
      } finally {
        if (alive) setLoading(false);
      }
    };
    load();
    const iv = setInterval(load, 30_000);
    return () => {
      alive = false;
      clearInterval(iv);
    };
  }, []);

  return (
    <div className="mx-auto w-full max-w-6xl flex-1 px-3 py-4 sm:px-4">
      <div className="mb-4">
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{t(lang, "parentTitle")}</h1>
        <p className="text-sm font-semibold text-muted-foreground">{t(lang, "parentSubtitle")}</p>
      </div>

      <Tabs defaultValue="progress">
        <TabsList className="mb-4 flex h-auto w-full flex-wrap gap-1 bg-muted/60 p-1">
          <TabsTrigger value="progress" className="gap-1.5 rounded-lg px-3 py-2 text-xs font-bold sm:text-sm">
            <Activity className="size-4" /> {t(lang, "activityChart")}
          </TabsTrigger>
          <TabsTrigger value="vocab" className="gap-1.5 rounded-lg px-3 py-2 text-xs font-bold sm:text-sm">
            <Pencil className="size-4" /> {t(lang, "vocabularyEditor")}
          </TabsTrigger>
          <TabsTrigger value="family" className="gap-1.5 rounded-lg px-3 py-2 text-xs font-bold sm:text-sm">
            <HeartHandshake className="size-4" /> {t(lang, "familyVoice")}
          </TabsTrigger>
          <TabsTrigger value="profile" className="gap-1.5 rounded-lg px-3 py-2 text-xs font-bold sm:text-sm">
            <UserRound className="size-4" /> {t(lang, "profileSettings")}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="progress">
          <ProgressPanel stats={stats} loading={loading} lang={lang} />
        </TabsContent>
        <TabsContent value="vocab">
          <VocabEditor lang={lang} />
        </TabsContent>
        <TabsContent value="family">
          <div className="flex flex-col gap-4">
            <FamilyVoice lang={lang} />
            <MilestoneCard total={stats?.wordsTotal ?? 0} />
            <PassportCard lang={lang} />
            <A11ySettings lang={lang} />
            <EgovGuide lang={lang} />
          </div>
        </TabsContent>
        <TabsContent value="profile">
          {profileReady ? <ProfilePanel lang={lang} /> : (
            <p className="py-10 text-center text-sm font-semibold text-muted-foreground">{t(lang, "loading")}</p>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Progress panel
// ---------------------------------------------------------------------------

function ProgressPanel({ stats, loading, lang }: { stats: Stats | null; loading: boolean; lang: "kk" | "ru" | "uz" }) {
  if (loading && !stats) {
    return <p className="py-10 text-center text-sm font-semibold text-muted-foreground">{t(lang, "loading")}</p>;
  }
  if (!stats || stats.total === 0) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <Sparkles className="mx-auto mb-3 size-10 text-primary" />
          <p className="font-bold">{t(lang, "noDataYet")}</p>
        </CardContent>
      </Card>
    );
  }

  const firstDate = stats.firstEventAt
    ? new Date(stats.firstEventAt).toLocaleDateString(
        lang === "kk" ? "kk-KZ" : lang === "ru" ? "ru-RU" : "uz-UZ",
        { day: "numeric", month: "long", year: "numeric" }
      )
    : null;

  return (
    <div className="flex flex-col gap-4">
      {/* stat cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon={<Activity className="size-5" />} label={t(lang, "statToday")} value={stats.totalToday} />
        <StatCard icon={<CalendarDays className="size-5" />} label={t(lang, "statWeek")} value={stats.totalWeek} />
        <StatCard icon={<BarChart3 className="size-5" />} label={t(lang, "statTotal")} value={stats.total} />
        <StatCard icon={<Trophy className="size-5" />} label={t(lang, "statActiveDays")} value={stats.activeDays} />
      </div>

      {/* first communication milestone */}
      {firstDate && (
        <Card className="border-primary/40 bg-primary/5">
          <CardContent className="flex items-center gap-3 py-4">
            <Heart className="size-8 shrink-0 fill-primary text-primary" />
            <div>
              <p className="text-sm font-bold text-muted-foreground">{t(lang, "firstCommunication")}</p>
              <p className="text-lg font-extrabold text-primary">{firstDate}</p>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-5">
        {/* chart */}
        <Card className="lg:col-span-3">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <BarChart3 className="size-4 text-primary" /> {t(lang, "activityChart")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ActivityChart data={stats.series} />
          </CardContent>
        </Card>

        {/* top words */}
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Sparkles className="size-4 text-primary" /> {t(lang, "topWords")}
            </CardTitle>
          </CardHeader>
          <CardContent className="max-h-72 overflow-y-auto aytu-scroll">
            <ul className="flex flex-col gap-1.5">
              {stats.topWords.map((w, i) => (
                <li key={w.symbolId ?? i} className="flex items-center gap-2.5 rounded-xl border bg-card p-2">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-black text-primary">
                    {i + 1}
                  </span>
                  {w.image ? (
                     
                    <img src={w.image} alt="" className="size-9 rounded-lg object-contain" />
                  ) : (
                    <span className="size-9 rounded-lg bg-muted" />
                  )}
                  <span className="min-w-0 flex-1 truncate text-sm font-bold">
                    {lang === "kk" ? w.labelKk : lang === "ru" ? w.labelRu : w.labelUz}
                  </span>
                  <Badge variant="secondary" className="font-black">
                    {w.count}
                  </Badge>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function StatCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 py-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
          {icon}
        </span>
        <div className="min-w-0">
          <p className="truncate text-xs font-bold text-muted-foreground">{label}</p>
          <p className="text-2xl font-black leading-tight">{value}</p>
        </div>
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Vocabulary editor
// ---------------------------------------------------------------------------

function VocabEditor({ lang }: { lang: "kk" | "ru" | "uz" }) {
  const { symbols, load, toggleFavorite } = useAytu();
  const [open, setOpen] = useState(false);

  const custom = useMemo(() => symbols.filter((s) => s.isCustom), [symbols]);

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardContent className="flex flex-col items-start gap-3 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="flex items-center gap-2 text-base font-extrabold">
              <Camera className="size-5 text-primary" /> {t(lang, "addSymbol")}
            </h3>
            <p className="mt-1 text-sm font-semibold text-muted-foreground">{t(lang, "vocabularyEditorHint")}</p>
          </div>
          <Button onClick={() => setOpen(true)} className="gap-2 font-bold">
            <Plus className="size-4" /> {t(lang, "addSymbol")}
          </Button>
        </CardContent>
      </Card>

      {custom.length > 0 && (
        <div>
          <h4 className="mb-2 text-sm font-extrabold text-muted-foreground">
            {t(lang, "vocabularyEditor")} · {custom.length}
          </h4>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
            {custom.map((s) => (
              <div
                key={s.id}
                className="flex min-h-[104px] flex-col items-center justify-center gap-1 rounded-2xl border-2 bg-card p-2"
                style={{ borderColor: CATEGORY_MAP[s.category as CategoryKey]?.color }}
              >
                { }
                <img src={s.image} alt="" className="size-12 rounded-lg object-cover" />
                <span className="w-full truncate text-center text-xs font-extrabold">{labelOf(s, lang)}</span>
                <button
                  onClick={async () => {
                    await fetch(`/api/symbols/${s.id}`, { method: "DELETE" });
                    await load();
                  }}
                  className="text-[11px] font-bold text-destructive hover:underline"
                >
                  {t(lang, "delete")}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <AddSymbolDialog open={open} onOpenChange={setOpen} lang={lang} onCreated={load} />
    </div>
  );
}

function AddSymbolDialog({
  open,
  onOpenChange,
  lang,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  lang: "kk" | "ru" | "uz";
  onCreated: () => Promise<void>;
}) {
  const [image, setImage] = useState<string>("");
  const [labels, setLabels] = useState({ kk: "", ru: "", uz: "" });
  const [category, setCategory] = useState<string>("family");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const pick = async (file: File) => {
    // resize to 512px jpeg for compact local storage
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 512 / Math.max(bitmap.width, bitmap.height));
    const w = Math.round(bitmap.width * scale);
    const h = Math.round(bitmap.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, w, h);
    setImage(canvas.toDataURL("image/jpeg", 0.82));
  };

  const submit = async () => {
    if (!image || !labels.kk.trim() || !labels.ru.trim() || !labels.uz.trim()) return;
    setBusy(true);
    try {
      const res = await fetch("/api/symbols", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          labelKk: labels.kk.trim(),
          labelRu: labels.ru.trim(),
          labelUz: labels.uz.trim(),
          image,
        }),
      });
      if (res.ok) {
        await onCreated();
        onOpenChange(false);
        setImage("");
        setLabels({ kk: "", ru: "", uz: "" });
        toast({ description: "✓ " + t(lang, "addSymbol") });
      } else {
        const err = await res.json().catch(() => ({}));
        toast({ description: err.error || t(lang, "error"), variant: "destructive" });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto aytu-scroll sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Camera className="size-5 text-primary" /> {t(lang, "addSymbol")}
          </DialogTitle>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          {/* photo */}
          <div className="flex items-center gap-4">
            <button
              onClick={() => fileRef.current?.click()}
              className="grid size-24 shrink-0 place-items-center overflow-hidden rounded-2xl border-2 border-dashed hover:border-primary"
              aria-label={t(lang, "addSymbolPhoto")}
            >
              {image ? (
                 
                <img src={image} alt="" className="size-full object-cover" />
              ) : (
                <Camera className="size-8 text-muted-foreground" />
              )}
            </button>
            <div className="text-sm font-semibold text-muted-foreground">
              {t(lang, "addSymbolPhoto")} — JPG/PNG
              <br />(≤ 512px, ~50 KB)
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && pick(e.target.files[0])}
            />
          </div>

          {/* labels */}
          <div>
            <Label className="text-sm font-bold">{t(lang, "addSymbolLabels")}</Label>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {(["kk", "ru", "uz"] as const).map((l) => (
                <div key={l}>
                  <span className="mb-1 block text-xs font-black uppercase text-muted-foreground">{l}</span>
                  <Input
                    value={labels[l]}
                    onChange={(e) => setLabels((s) => ({ ...s, [l]: e.target.value }))}
                    placeholder={l === "kk" ? "Апай" : l === "ru" ? "Учитель" : "O'qituvchi"}
                    maxLength={40}
                  />
                </div>
              ))}
            </div>
          </div>

          {/* category */}
          <div>
            <Label className="text-sm font-bold">{t(lang, "category")}</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger className="mt-1.5">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CATEGORIES.map((c) => (
                  <SelectItem key={c.key} value={c.key}>
                    <span className="flex items-center gap-2">
                      <span className="size-2.5 rounded-full" style={{ background: c.color }} />
                      {c[`label${lang === "kk" ? "Kk" : lang === "ru" ? "Ru" : "Uz"}` as const]}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t(lang, "cancel")}
          </Button>
          <Button onClick={submit} disabled={busy || !image || !labels.kk || !labels.ru || !labels.uz} className="font-bold">
            {t(lang, "create")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Profile panel
// ---------------------------------------------------------------------------

function ProfilePanel({ lang }: { lang: "kk" | "ru" | "uz" }) {
  const { profile, updateProfile, symbols } = useAytu();
  const [name, setName] = useState(profile?.childName ?? "");
  const { toast } = useToast();
  // custom / self-hosted aytu-tts API (profile.customTtsUrl)
  const [customUrlInput, setCustomUrlInput] = useState(profile?.customTtsUrl ?? "");
  const [customTest, setCustomTest] = useState<{ state: "idle" | "testing" | "ok" | "fail"; msg?: string }>({ state: "idle" });

  // voice registry for the per-engine voice <Select> (local / cloud / named providers)
  const [voiceRegistry, setVoiceRegistry] = useState<{
    local: Record<string, { lang: string; name: string; gender: string }>;
    cloud: { id: string; name: string; description: string }[];
    engines: { id: string; label: string; langs: string[]; voices: { id: string; label: string; gender: string }[] }[];
  } | null>(null);

  useEffect(() => {
    fetch("/api/voices")
      .then((r) => r.json())
      .then((d) =>
        setVoiceRegistry({
          local: d.local ?? {},
          cloud: d.cloud ?? [],
          engines: d.engines ?? [],
        })
      )
      .catch(() => {});
  }, []);

  const engine = profile?.voiceEngine || "auto";
  const profileLang = profile?.language || "kk";

  /** Voice options for the current engine + profile language. */
  const voiceOptions = useMemo(() => {
    if (!voiceRegistry) return [] as { id: string; label: string }[];
    if (engine === "local") {
      return Object.entries(voiceRegistry.local)
        .filter(([, v]) => v.lang === profileLang)
        .map(([id, v]) => ({ id, label: `${v.name} · ${v.gender === "female" ? "♀" : "♂"}` }));
    }
    if (engine === "cloud") {
      return voiceRegistry.cloud.map((v) => ({ id: v.id, label: `${v.name} · ${v.description}` }));
    }
    const prov = voiceRegistry.engines.find((e) => e.id === engine);
    if (prov) {
      // provider voices "for the language": gtranslate ru/en ids match lang codes,
      // other providers expose all their voices (langs are engine-level)
      const forLang = prov.voices.filter((v) => v.id === profileLang);
      const list = forLang.length ? forLang : prov.voices;
      return list.map((v) => ({ id: v.id, label: v.label }));
    }
    return [] as { id: string; label: string }[];
  }, [engine, profileLang, voiceRegistry]);

  const shareLink =
    profile && typeof window !== "undefined"
      ? `${window.location.origin}/?share=${profile.shareCode}`
      : "";

  if (!profile) return null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareLink);
      toast({ description: t(lang, "copied") });
    } catch {
      toast({ description: shareLink });
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {/* child identity */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <UserRound className="size-4 text-primary" /> {t(lang, "childName")}
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <span className="grid size-14 place-items-center rounded-2xl bg-primary/10 text-3xl">
              {profile.avatar}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {["🧒", "👧", "👦", "🧑‍🎓", "🐧", "🌻", "🐱", "🚂"].map((a) => (
                <button
                  key={a}
                  onClick={() => updateProfile({ avatar: a })}
                  className={cn(
                    "aytu-focus grid size-9 place-items-center rounded-xl border text-lg transition hover:bg-muted",
                    profile.avatar === a && "border-primary bg-primary/10"
                  )}
                  aria-label={a}
                >
                  {a}
                </button>
              ))}
            </div>
          </div>
          <div className="flex gap-2">
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
            <Button
              onClick={() => updateProfile({ childName: name.trim() || profile.childName })}
              className="shrink-0 font-bold"
            >
              {t(lang, "save")}
            </Button>
          </div>

          <div className="rounded-xl bg-muted/50 p-3 text-sm font-semibold text-muted-foreground">
            {symbols.length} {t(lang, "ttsWordsCount")} · {lang.toUpperCase()}
          </div>
        </CardContent>
      </Card>

      {/* voice */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Sparkles className="size-4 text-primary" /> {t(lang, "voiceEngine")}
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Select
            value={profile.voiceEngine}
            onValueChange={(v) => updateProfile({ voiceEngine: v })}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="auto">{t(lang, "engineAuto")}</SelectItem>
              <SelectItem value="local">{t(lang, "engineLocal")}</SelectItem>
              <SelectItem value="node">{t(lang, "engineNode")}</SelectItem>
              <SelectItem value="remote">{t(lang, "engineRemote")}</SelectItem>
              <SelectItem value="browser">{t(lang, "engineBrowser")}</SelectItem>
              <SelectItem value="cloud">{t(lang, "engineCloud")}</SelectItem>
              <SelectItem value="cartesia">{t(lang, "engineCartesia")}</SelectItem>
              <SelectItem value="deepgram">{t(lang, "engineDeepgram")}</SelectItem>
              <SelectItem value="gtranslate">{t(lang, "engineGtranslate")}</SelectItem>
            </SelectContent>
          </Select>

          {/* custom / self-hosted aytu-tts-compatible API */}
          <div className="rounded-xl border p-3">
            <Label className="text-sm font-bold">{t(lang, "customApiTitle")}</Label>
            <p className="mb-2 mt-0.5 text-xs text-muted-foreground">{t(lang, "customApiDesc")}</p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                id="aytu-parent-custom-api"
                value={customUrlInput}
                onChange={(e) => setCustomUrlInput(e.target.value)}
                placeholder={t(lang, "customApiPlaceholder")}
                inputMode="url"
                autoComplete="off"
                className="flex-1"
              />
              <Button
                id="aytu-parent-custom-test"
                variant="outline"
                size="sm"
                className="shrink-0"
                onClick={async () => {
                  const url = customUrlInput.trim();
                  if (!/^https?:\/\/.+/i.test(url)) {
                    setCustomTest({ state: "fail", msg: "http(s)://" });
                    return;
                  }
                  setCustomTest({ state: "testing" });
                  try {
                    const res = await fetch("/api/voices/remote-check", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ url }),
                    });
                    const d = await res.json();
                    setCustomTest(d.ok ? { state: "ok", msg: d.voiceCount !== undefined ? `${d.voiceCount} ✓` : "✓" } : { state: "fail", msg: d.error || "—" });
                  } catch {
                    setCustomTest({ state: "fail", msg: "—" });
                  }
                }}
                disabled={customTest.state === "testing" || !customUrlInput.trim()}
              >
                {customTest.state === "testing" ? t(lang, "customApiTesting") : t(lang, "customApiTest")}
              </Button>
              <Button
                id="aytu-parent-custom-save"
                size="sm"
                className="shrink-0"
                onClick={async () => {
                  const value = customUrlInput.trim();
                  if (value && !/^https?:\/\/.+/i.test(value)) {
                    setCustomTest({ state: "fail", msg: "http(s)://" });
                    return;
                  }
                  await updateProfile({ customTtsUrl: value });
                  setCustomTest({ state: "idle" });
                  toast({ title: t(lang, "customApiSaved") });
                }}
                disabled={!customUrlInput.trim() && !profile.customTtsUrl}
              >
                {t(lang, "save")}
              </Button>
            </div>
            {customTest.state !== "idle" && (
              <p className={`mt-2 text-xs font-bold ${customTest.state === "ok" ? "text-primary" : "text-destructive"}`}>
                {customTest.state === "ok" ? `✓ ${t(lang, "customApiOk")}` : `✗ ${t(lang, "customApiFail")}`} {customTest.msg ?? ""}
              </p>
            )}
            {profile.customTtsUrl ? (
              <div className="mt-2 flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-muted-foreground">✓ {profile.customTtsUrl}</p>
                <Button
                  id="aytu-parent-custom-clear"
                  variant="ghost"
                  size="sm"
                  onClick={async () => {
                    await updateProfile({ customTtsUrl: "" });
                    setCustomUrlInput("");
                    setCustomTest({ state: "idle" });
                  }}
                >
                  {t(lang, "customApiClear")}
                </Button>
              </div>
            ) : null}
            <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
              {t(lang, "customApiDirectNote")} · {t(lang, "customApiSetupHint")}
            </p>
          </div>

          {/* voice picker: hidden for auto/browser (picked automatically),
              options depend on engine + profile language */}
          {engine === "auto" || engine === "browser" ? (
            <p className="rounded-xl bg-muted/50 p-2.5 text-xs font-semibold text-muted-foreground">
              {t(lang, "voiceAutoHint")}
            </p>
          ) : voiceOptions.length > 0 ? (
            <div>
              <Label className="text-sm font-bold">{t(lang, "voiceSelect")}</Label>
              <Select
                value={profile.voiceId || undefined}
                onValueChange={(v) => updateProfile({ voiceId: v })}
              >
                <SelectTrigger className="mt-1.5">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {voiceOptions.map((v) => (
                    <SelectItem key={v.id} value={v.id}>
                      {v.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}

          <div>
            <div className="mb-2 flex items-center justify-between">
              <Label className="text-sm font-bold">{t(lang, "speechSpeed")}</Label>
              <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-sm font-black text-primary">
                {profile.speed.toFixed(2)}×
              </span>
            </div>
            <Slider
              min={0.5}
              max={1.5}
              step={0.05}
              value={[profile.speed]}
              onValueChange={([v]) => updateProfile({ speed: v })}
            />
            <div className="mt-1 flex justify-between text-xs font-bold text-muted-foreground">
              <span>0.5× 🐢</span>
              <span>1.0×</span>
              <span>1.5× 🐇</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* sharing */}
      <Card className="lg:col-span-2">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Link2 className="size-4 text-primary" /> {t(lang, "sharing")}
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <p className="text-sm font-semibold text-muted-foreground">{t(lang, "sharingHint")}</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="flex flex-1 items-center gap-2 rounded-xl border bg-muted/40 px-3 py-2.5">
              <Badge variant="outline" className="font-black tracking-widest">
                {profile.shareCode}
              </Badge>
              <span className="min-w-0 flex-1 truncate text-sm font-semibold text-muted-foreground">
                {shareLink}
              </span>
            </div>
            <div className="flex gap-2">
              <Button onClick={copy} className="gap-2 font-bold">
                <Copy className="size-4" /> {t(lang, "copyLink")}
              </Button>
              <Button
                variant="outline"
                onClick={() => updateProfile({ regenerateShareCode: true })}
                className="gap-2 font-bold"
                aria-label={t(lang, "regenerate")}
              >
                <RefreshCw className="size-4" />
              </Button>
            </div>
          </div>
          <div className="flex items-center justify-between rounded-xl border p-3">
            <div>
              <p className="text-sm font-extrabold">{t(lang, "sharing")}</p>
              <p className="text-xs font-semibold text-muted-foreground">
                {profile.isShared ? "ON" : "OFF"}
              </p>
            </div>
            <Switch
              checked={profile.isShared}
              onCheckedChange={(v) => updateProfile({ isShared: v })}
              aria-label={t(lang, "sharing")}
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
