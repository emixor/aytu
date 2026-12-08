"use client";

/**
 * Кесте — Now/Next visual schedule strip.
 * Shows the current and next routine steps with big done checkmarks;
 * the child marks steps independently. Parents add steps in the strip
 * (quick presets: morning / school / sleep) or from any symbol via long
 * "add to schedule" in parent mode.
 */

import { useMemo, useState } from "react";
import { useAytu, type ScheduleStepDTO } from "@/lib/store";
import { t } from "@/lib/i18n";
import { CATEGORY_MAP, type CategoryKey } from "@/data/vocabulary";
import { CalendarCheck, Check, Plus, RotateCcw, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function ScheduleStrip() {
  const { lang, schedule, addScheduleStep, toggleScheduleStep, resetScheduleDone, clearSchedule, speakText, symbols } = useAytu();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");

  const nowStep = useMemo(() => schedule.find((s) => !s.done) ?? null, [schedule]);
  const nextStep = useMemo(
    () => schedule.filter((s) => !s.done && s.id !== nowStep?.id)[0] ?? null,
    [schedule, nowStep]
  );
  const allDone = schedule.length > 0 && schedule.every((s) => s.done);
  const byId = useMemo(() => new Map(symbols.map((s) => [s.id, s])), [symbols]);

  const imgOf = (step: ScheduleStepDTO) => {
    if (step.symbolId && byId.has(step.symbolId)) return byId.get(step.symbolId)!.image;
    return step.image ?? null;
  };
  const titleOf = (step: ScheduleStepDTO) =>
    lang === "kk" ? step.titleKk : lang === "ru" ? step.titleRu : step.titleUz;

  const quickAdd = async (kk: string, ru: string, uz: string) => {
    await addScheduleStep({ titleKk: kk, titleRu: ru, titleUz: uz });
    setOpen(false); // presets close the dialog — the child sees the new step immediately
  };

  return (
    <section aria-label={t(lang, "scheduleTitle")} className="rounded-2xl border bg-card p-2.5 shadow-sm sm:p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-xs font-extrabold text-muted-foreground">
          <CalendarCheck className="size-4 text-primary" aria-hidden /> {t(lang, "scheduleTitle")}
        </h3>
        <div className="flex gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="size-7 rounded-lg"
            onClick={resetScheduleDone}
            disabled={!schedule.length}
            aria-label={t(lang, "scheduleReset")}
          >
            <RotateCcw className="size-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-7 rounded-lg text-muted-foreground hover:text-destructive"
            onClick={clearSchedule}
            disabled={!schedule.length}
            aria-label={t(lang, "scheduleClear")}
          >
            <Trash2 className="size-3.5" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-7 gap-1 rounded-lg px-2 text-xs font-bold"
            onClick={() => setOpen(true)}
            aria-label={t(lang, "scheduleAdd")}
          >
            <Plus className="size-3.5" /> {t(lang, "scheduleAdd")}
          </Button>
        </div>
      </div>

      {schedule.length === 0 ? (
        <p className="py-2 text-center text-xs font-semibold text-muted-foreground">{t(lang, "scheduleEmpty")}</p>
      ) : allDone ? (
        <p className="py-3 text-center text-sm font-black text-primary">{t(lang, "scheduleAllDone")}</p>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {/* NOW */}
          {nowStep && (
            <ScheduleCard label={t(lang, "scheduleNow")} step={nowStep} accent="bg-primary text-primary-foreground" onToggle={toggleScheduleStep} onSay={speakText} img={imgOf(nowStep)} title={titleOf(nowStep)} />
          )}
          {/* NEXT */}
          {nextStep && (
            <ScheduleCard label={t(lang, "scheduleNext")} step={nextStep} accent="bg-muted text-foreground" onToggle={toggleScheduleStep} onSay={speakText} img={imgOf(nextStep)} title={titleOf(nextStep)} />
          )}
          {/* progress dots */}
          <div className="col-span-2 flex flex-wrap items-center gap-1.5">
            {schedule.map((s) => (
              <button
                key={s.id}
                onClick={() => toggleScheduleStep(s.id)}
                className={cn(
                  "aytu-focus flex items-center gap-1 rounded-full border px-2 py-1 text-[10px] font-bold transition",
                  s.done ? "border-primary/40 bg-primary/10 text-primary line-through" : "border-muted text-muted-foreground hover:border-primary/40"
                )}
                aria-label={`${titleOf(s)} ${s.done ? "✓" : ""}`}
              >
                {s.done && <Check className="size-3" aria-hidden />}
                {titleOf(s)}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* add-step dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t(lang, "scheduleAdd")}</DialogTitle>
          </DialogHeader>
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={lang === "kk" ? "Қадам атауы…" : lang === "ru" ? "Название шага…" : "Qadam nomi…"}
            maxLength={50}
            onKeyDown={async (e) => {
              if (e.key === "Enter" && title.trim()) {
                await addScheduleStep({ titleKk: title.trim(), titleRu: title.trim(), titleUz: title.trim() });
                setTitle("");
                setOpen(false);
              }
            }}
          />
          <div className="flex flex-wrap gap-1.5">
            {[
              { kk: "Оянy", ru: "Проснуться", uz: "Uygonish", e: "☀️" },
              { kk: "Жуыну", ru: "Умыться", uz: "Yuvinish", e: "🧼" },
              { kk: "Таңертеңгі ас", ru: "Завтрак", uz: "Nonushta", e: "🥣" },
              { kk: "Мектеп", ru: "Школа", uz: "Maktab", e: "🎒" },
              { kk: "Түскі ас", ru: "Обед", uz: "Tushlik", e: "🍽️" },
              { kk: "Ойнау", ru: "Играть", uz: "O'ynash", e: "⚽" },
              { kk: "Дәрі ішу", ru: "Лекарство", uz: "Dori", e: "💊" },
              { kk: "Ұйқы", ru: "Сон", uz: "Uyqu", e: "🛏️" },
            ].map((p) => (
              <button
                key={p.kk}
                onClick={() => quickAdd(`${p.e} ${p.kk}`, `${p.e} ${p.ru}`, `${p.e} ${p.uz}`)}
                className="aytu-focus rounded-full border bg-muted/60 px-2.5 py-1 text-xs font-bold hover:bg-muted"
              >
                {p.kk}
              </button>
            ))}
          </div>
          <Button
            onClick={async () => {
              if (!title.trim()) return;
              await addScheduleStep({ titleKk: title.trim(), titleRu: title.trim(), titleUz: title.trim() });
              setTitle("");
              setOpen(false);
            }}
            disabled={!title.trim()}
            className="font-bold"
          >
            {t(lang, "create")}
          </Button>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function ScheduleCard({
  label,
  step,
  accent,
  onToggle,
  onSay,
  img,
  title,
}: {
  label: string;
  step: ScheduleStepDTO;
  accent: string;
  onToggle: (id: string) => Promise<void>;
  onSay: (text: string, type?: "sos") => Promise<void>;
  img: string | null;
  title: string;
}) {
  return (
    <div className={cn("rounded-xl p-2", accent)}>
      <p className="mb-1 text-[10px] font-black tracking-widest opacity-80">{label}</p>
      <div className="flex items-center gap-2">
        {img ? (
          <img src={img} alt="" aria-hidden className="size-10 rounded-lg bg-white/90 object-contain p-0.5" />
        ) : (
          <span className="text-2xl" aria-hidden>📋</span>
        )}
        <button
          onClick={() => onSay(title)}
          className="aytu-focus flex-1 truncate text-left text-sm font-black hover:underline"
        >
          {title}
        </button>
        <button
          onClick={() => onToggle(step.id)}
          className="aytu-focus flex size-10 shrink-0 items-center justify-center rounded-lg border-2 border-current/30 bg-white/20 transition active:scale-90"
          aria-label={`${t("kk", "scheduleDone")}: ${title}`}
        >
          <Check className="size-5" aria-hidden />
        </button>
      </div>
    </div>
  );
}
