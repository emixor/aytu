"use client";

/**
 * Ана дауысы (family voice) — recording studio.
 * MediaRecorder captures a family member saying a word/phrase; the clip is
 * stored locally (SQLite) and the symbol tile plays it instead of TTS.
 * The most emotional feature for the demo — a child speaking in
 * grandmother's voice.
 */

import { useEffect, useRef, useState } from "react";
import { useAytu } from "@/lib/store";
import { t } from "@/lib/i18n";
import { labelOf } from "@/lib/types";
import { Mic, Square, Play, Trash2, Heart } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const PEOPLE = ["Ана", "Әке", "Әже", "Ата", "Аға", "Әпке"];

export function FamilyVoice({ lang }: { lang: "kk" | "ru" | "uz" }) {
  const { symbols, recordings, addRecording, deleteRecording, loadRecordings, activeCategory } = useAytu();
  const [recording, setRecording] = useState(false);
  const [clip, setClip] = useState<{ blob: Blob; url: string; ms: number } | null>(null);
  const [label, setLabel] = useState("");
  const [recordedBy, setRecordedBy] = useState("Ана");
  const [symbolId, setSymbolId] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const mediaRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const startRef = useRef(0);

  useEffect(() => {
    loadRecordings();
  }, [loadRecordings]);

  const start = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      chunksRef.current = [];
      mr.ondataavailable = (e) => e.data.size && chunksRef.current.push(e.data);
      mr.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mr.mimeType || "audio/webm" });
        setClip({ blob, url: URL.createObjectURL(blob), ms: Date.now() - startRef.current });
        stream.getTracks().forEach((tr) => tr.stop());
      };
      mediaRef.current = mr;
      startRef.current = Date.now();
      mr.start();
      setRecording(true);
    } catch {
      toast({ description: "🎤 " + t(lang, "error"), variant: "destructive" });
    }
  };

  const stop = () => {
    mediaRef.current?.stop();
    setRecording(false);
  };

  const save = async () => {
    if (!clip || !label.trim()) return;
    setBusy(true);
    try {
      const b64 = await blobToDataUrl(clip.blob);
      const sym = symbols.find((s) => s.id === symbolId);
      const ok = await addRecording({
        label: label.trim(),
        text: label.trim(),
        lang,
        recordedBy,
        symbolId: symbolId || undefined,
        durationMs: Math.round(clip.ms),
        audio: b64,
      });
      if (ok) {
        toast({ description: `❤️ ${recordedBy}: ${label.trim()}` });
        setClip(null);
        setLabel("");
        if (sym) toast({ description: `${labelOf(sym, lang)} → ${recordedBy}` });
      } else {
        toast({ description: t(lang, "error"), variant: "destructive" });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Heart className="size-5 fill-rose-500 text-rose-500" aria-hidden /> {t(lang, "familyVoice")}
        </CardTitle>
        <p className="text-xs font-semibold text-muted-foreground">{t(lang, "familyVoiceHint")}</p>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {/* recorder */}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={recording ? "destructive" : "default"}
            onClick={recording ? stop : start}
            className={cn("min-w-[150px] gap-2 font-bold", !recording && "bg-[var(--speak)] text-[var(--speak-foreground)] hover:bg-[var(--speak)]/90")}
            aria-label={recording ? t(lang, "recordStop") : t(lang, "recordStart")}
          >
            {recording ? <Square className="size-4 fill-current" /> : <Mic className="size-4" />}
            {recording ? t(lang, "recordStop") : t(lang, "recordStart")}
          </Button>

          {clip && (
            <Button variant="outline" onClick={() => new Audio(clip.url).play()} className="gap-2 font-bold" aria-label={t(lang, "recordPlay")}>
              <Play className="size-4" /> {t(lang, "recordPlay")} ({(clip.ms / 1000).toFixed(1)}s)
            </Button>
          )}
        </div>

        {recording && (
          <div className="flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm font-bold text-red-700">
            <span className="inline-block size-3 animate-pulse rounded-full bg-red-500" aria-hidden /> ● REC
          </div>
        )}

        {clip && (
          <div className="flex flex-col gap-2 rounded-xl border p-3">
            <Input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder={lang === "kk" ? "Айтылған сөз…" : lang === "ru" ? "Сказанное слово…" : "Aytilgan so'z…"}
              maxLength={80}
            />
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap gap-1">
                {PEOPLE.map((p) => (
                  <button
                    key={p}
                    onClick={() => setRecordedBy(p)}
                    className={cn(
                      "aytu-focus rounded-full border px-2.5 py-1 text-xs font-bold",
                      recordedBy === p ? "border-primary bg-primary/10 text-primary" : "border-muted text-muted-foreground"
                    )}
                  >
                    {p}
                  </button>
                ))}
              </div>
              <select
                value={symbolId}
                onChange={(e) => setSymbolId(e.target.value)}
                className="h-9 max-w-[220px] flex-1 rounded-lg border bg-background px-2 text-xs font-bold"
                aria-label="symbol"
              >
                <option value="">— пиктограммаға байланыспау —</option>
                {symbols.slice(0, 60).map((s) => (
                  <option key={s.id} value={s.id}>
                    {labelOf(s, lang)}
                  </option>
                ))}
              </select>
              <Button onClick={save} disabled={!label.trim() || busy} className="font-bold">
                {t(lang, "save")}
              </Button>
            </div>
          </div>
        )}

        {/* list */}
        <div>
          <p className="mb-1.5 text-xs font-extrabold text-muted-foreground">
            {t(lang, "recordings")} ({recordings.length})
          </p>
          {recordings.length === 0 ? (
            <p className="rounded-lg bg-muted/50 px-3 py-2 text-center text-xs font-semibold text-muted-foreground">
              {t(lang, "noRecordings")}
            </p>
          ) : (
            <ul className="flex max-h-64 flex-col gap-1.5 overflow-y-auto aytu-scroll">
              {recordings.map((r) => (
                <li key={r.id} className="flex items-center gap-2 rounded-lg border p-2">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-rose-100 text-xs font-black text-rose-700">
                    {r.recordedBy.slice(0, 2)}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-bold">{r.label}</span>
                  <button
                    onClick={() => new Audio(`/api/recordings/audio?id=${r.id}`).play()}
                    className="aytu-focus rounded-md p-1.5 text-muted-foreground hover:text-primary"
                    aria-label={t(lang, "recordPlay")}
                  >
                    <Play className="size-4" />
                  </button>
                  <button
                    onClick={() => deleteRecording(r.id)}
                    className="aytu-focus rounded-md p-1.5 text-muted-foreground hover:text-destructive"
                    aria-label={t(lang, "delete")}
                  >
                    <Trash2 className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result));
    fr.onerror = reject;
    fr.readAsDataURL(blob);
  });
}
