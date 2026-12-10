"use client";

/**
 * AYTU+ — Judges pitch deck (Qoldau Hackathon 2026)
 * Fullscreen keynote: 13 concise slides — problem → solution → how → proof →
 * why we win → thousands of lives → the ask. Trilingual (kk / ru / uz),
 * keyboard + swipe + dots navigation, progress bar, fullscreen mode.
 *
 * Open:  «Презентация» button in Judges tab, or deep link ?tab=judges&deck=1
 * Keys:  → / Space — next · ← — prev · Home/End · F — fullscreen · Esc — exit
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { useAytu } from "@/lib/store";
import type { Lang } from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FlaskConical,
  Globe,
  GraduationCap,
  Grid3X3,
  Heart,
  Maximize2,
  Mic,
  Minimize2,
  QrCode,
  Quote,
  Rocket,
  Server,
  ShieldCheck,
  Smartphone,
  Sparkles,
  TrendingUp,
  Trophy,
  UserRound,
  Users,
  Volume2,
  Workflow,
  X,
} from "lucide-react";

/* ------------------------------------------------------------------ */
/* helpers                                                             */
/* ------------------------------------------------------------------ */

/** pick a string by UI language */
function P(lang: Lang, kk: string, ru: string, uz: string) {
  return lang === "kk" ? kk : lang === "ru" ? ru : uz;
}

const LINKS = {
  app: "https://aytu-delta.vercel.app",
  github: "https://github.com/emixor/aytu",
  linkedin: "https://www.linkedin.com/in/emixor",
  voiceApi: "https://aytu-tts.onrender.com",
};

/* ------------------------------------------------------------------ */
/* small building blocks                                               */
/* ------------------------------------------------------------------ */

function Kicker({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[11px] font-black uppercase tracking-[0.3em] text-teal-300 sm:text-xs">
      {children}
    </p>
  );
}

function Headline({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mt-2 text-balance text-3xl font-extrabold leading-tight text-white sm:text-4xl lg:text-5xl">
      {children}
    </h2>
  );
}

function BigNum({
  value,
  label,
  tone = "teal",
}: {
  value: string;
  label: string;
  tone?: "teal" | "amber";
}) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-center backdrop-blur-sm sm:p-5">
      <p
        className={cn(
          "bg-gradient-to-r bg-clip-text text-4xl font-black tabular-nums text-transparent sm:text-5xl",
          tone === "teal" ? "from-teal-300 to-emerald-200" : "from-amber-300 to-orange-300"
        )}
      >
        {value}
      </p>
      <p className="mt-1.5 text-xs font-bold leading-snug text-slate-300 sm:text-sm">{label}</p>
    </div>
  );
}

function Row({
  icon,
  children,
  tone = "neutral",
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
  tone?: "neutral" | "good" | "bad";
}) {
  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-2xl border p-3.5 backdrop-blur-sm sm:p-4",
        tone === "good"
          ? "border-teal-400/30 bg-teal-400/10"
          : tone === "bad"
            ? "border-red-400/25 bg-red-400/10"
            : "border-white/10 bg-white/5"
      )}
    >
      <span
        className={cn(
          "grid size-9 shrink-0 place-items-center rounded-xl",
          tone === "good" ? "bg-teal-400/20 text-teal-200" : tone === "bad" ? "bg-red-400/15 text-red-300" : "bg-white/10 text-teal-200"
        )}
      >
        {icon}
      </span>
      <p className="text-sm font-semibold leading-snug text-slate-100 sm:text-base">{children}</p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* slide content                                                       */
/* ------------------------------------------------------------------ */

function SlideCover({ lang }: { lang: Lang }) {
  return (
    <div className="text-center">
      <p className="inline-flex items-center gap-2 rounded-full border border-teal-300/30 bg-teal-300/10 px-4 py-1.5 text-[11px] font-black uppercase tracking-[0.2em] text-teal-200 sm:text-xs">
        <Trophy className="size-3.5" /> Qoldau Hackathon 2026 · Shymkent
      </p>
      <h1 className="mt-6 bg-gradient-to-r from-teal-300 via-emerald-200 to-amber-300 bg-clip-text text-7xl font-black tracking-tight text-transparent sm:text-8xl lg:text-9xl">
        AYTU<span className="align-top">+</span>
      </h1>
      <p className="mt-4 text-xl font-extrabold text-white sm:text-2xl lg:text-3xl">
        {P(lang, "Әр бала сөйлей алады.", "Каждый ребёнок может говорить.", "Har bola gapira oladi.")}
      </p>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
        {["ҚАЗ", "РУС", "OʻZB"].map((c) => (
          <span
            key={c}
            className="rounded-lg border border-amber-300/30 bg-amber-300/10 px-3 py-1 text-xs font-black tracking-widest text-amber-200"
          >
            {c}
          </span>
        ))}
      </div>
      <p className="mt-6 text-xs font-bold text-slate-400 sm:text-sm">
        {P(lang, "Үштілді ААС-экожүйе", "Триязычная ААС-экосистема", "Uch tilli AKK-ekotizim")} ·{" "}
        {P(lang, "дауысты қарым-қатынас", "голосовая коммуникация", "ovozli kommunikatsiya")}
      </p>
      <p className="mt-2 text-xs font-semibold text-slate-500">
        Emir Bakhtbek · FARABI International School · Shymkent
      </p>
      <p className="mt-8 text-[11px] font-bold text-slate-500">
        {P(lang, "Жалғастыру: → / бос орын", "Далее: → / пробел", "Keyingi: → / probel")}
      </p>
    </div>
  );
}

function SlideProblem({ lang }: { lang: Lang }) {
  return (
    <div>
      <Kicker>{P(lang, "Мәселе", "Проблема", "Muammo")}</Kicker>
      <Headline>
        {P(lang, "Ой бар. Дауыс жоқ.", "Мысли есть. Голоса нет.", "Fikr bor. Ovoz yoʻq.")}
      </Headline>
      <div className="mt-8 grid items-center gap-6 lg:grid-cols-2">
        <div className="rounded-3xl border border-white/10 bg-white/5 p-6 text-center backdrop-blur-sm sm:p-8">
          <p className="bg-gradient-to-r from-teal-300 to-amber-300 bg-clip-text text-7xl font-black tabular-nums text-transparent sm:text-8xl">
            57.2%
          </p>
          <p className="mx-auto mt-3 max-w-xs text-sm font-bold leading-snug text-slate-300 sm:text-base">
            {P(
              lang,
              "Қазақстандағы АСД (аутизм) бар балалар мүлде сөйлемейді",
              "детей с РАС (аутизм) в Казахстане не говорят вовсе",
              "Qozog'istondagi ASD (autizm) bolalari umuman gapirmaydi"
            )}
          </p>
        </div>
        <div>
          <Quote className="size-8 text-amber-300" />
          <p className="mt-3 text-xl font-extrabold leading-snug text-white sm:text-2xl">
            {P(
              lang,
              "«Үндемеу — ойдың жоқтығы емес. Ол — кілтсіз құлыпталған есік.»",
              "«Немота — это не отсутствие мыслей. Это дверь без ключа.»",
              "«Soqitlik — fikr yoʻqligi emas. Bu kalitsiz qulfangan eshik.»"
            )}
          </p>
          <p className="mt-4 text-xs font-semibold text-slate-400">
            BMC Public Health 2025 (n = 390) ·{" "}
            {P(lang, "ҚР Ұлттық АСД тізілімі", "Национальный регистр РАС РК", "Oʻzbekiston ASD registri")}{" "}
            · Asyl Miras
          </p>
        </div>
      </div>
    </div>
  );
}

function SlideNumbers({ lang }: { lang: Lang }) {
  return (
    <div>
      <Kicker>{P(lang, "Сандар", "Цифры", "Raqamlar")}</Kicker>
      <Headline>{P(lang, "Бос орын зор", "Разрыв огромен", "Bo'shliq katta")}</Headline>
      <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <BigNum
          value="57.2%"
          label={P(lang, "АСД балалар сөйлемейді", "детей с РАС не говорят", "ASD bolalar gapirmaydi")}
        />
        <BigNum
          value="44.6%"
          tone="amber"
          label={P(lang, "ғана логопед алады", "лишь получают логопеда", "olgina logoped oladi")}
        />
        <BigNum
          value="5 000↔3 000"
          label={P(
            lang,
            "керек ↔ бар логопедтер (ҚР)",
            "нужно ↔ есть логопедов (РК)",
            "kerak ↔ bor logopedlar"
          )}
        />
        <BigNum
          value="8 992"
          tone="amber"
          label={P(
            lang,
            "мүгедектігі бар бала — тек Шымкентте",
            "детей с инвалидностью — только в Шымкенте",
            "nogironlikli bola — faqat Shymkentda"
          )}
        />
      </div>
      <p className="mt-6 text-center text-sm font-semibold text-slate-400">
        {P(
          lang,
          "Әрбір санның артында — күн сайын үнсіз қалған бала.",
          "За каждым числом — ребёнок, который молчит каждый день.",
          "Har raqam ortida — har kuni jim qolgan bola."
        )}
      </p>
    </div>
  );
}

function SlideMarket({ lang }: { lang: Lang }) {
  return (
    <div>
      <Kicker>{P(lang, "Нарық", "Рынок", "Bozor")}</Kicker>
      <Headline>
        {P(lang, "Қазақша ААС — нөл", "ААС на казахском — ноль", "Qozoqcha AKK — nol")}
      </Headline>
      <div className="mt-7 grid gap-2.5 sm:gap-3">
        <Row icon={<X className="size-5" />} tone="bad">
          {P(
            lang,
            "Әлемдік құралдар (TD Snap, Cboard, Tobii) — қазақ және өзбек тілдерінде жоқ. Максимум — орысша.",
            "Мировые инструменты (TD Snap, Cboard, Tobii) — без казахского и узбекского. Максимум — русский.",
            "Jahon vositalari (TD Snap, Cboard, Tobii) — qozoq va oʻzbek tillarisiz. Maksimum — ruscha."
          )}
        </Row>
        <Row icon={<X className="size-5" />} tone="bad">
          {P(
            lang,
            "Арнайы AAC-планшеттер қымбат — көп семья сатып ала алмайды.",
            "Специальные ААС-планшеты дороги — большинство семей не могут их купить.",
            "Maxsus AKK-planshetlar qimmat — ko'p oila sotib ololmaydi."
          )}
        </Row>
        <Row icon={<X className="size-5" />} tone="bad">
          {P(
            lang,
            "Бұлттық құралдар интернеті нашар аймақтарда жұмыс істемейді.",
            "Облачные инструменты не работают там, где слабый интернет.",
            "Bulutli vositalar internet kuchsiz joylarda ishlamaydi."
          )}
        </Row>
        <Row icon={<CheckCircle2 className="size-5" />} tone="good">
          <span className="font-extrabold">
            AYTU+ —{" "}
            {P(lang, "үш тілде, офлайн, тегін.", "три языка, офлайн, бесплатно.", "uch til, oflayn, bepul.")}
          </span>
        </Row>
      </div>
    </div>
  );
}

function SlideSolution({ lang }: { lang: Lang }) {
  return (
    <div>
      <Kicker>{P(lang, "Шешім", "Решение", "Yechim")}</Kicker>
      <Headline>
        {P(
          lang,
          "«Айту» — «сөйлеу» деген сөз",
          "«Айту» значит «говорить»",
          "«Aytu» — «gapirish» degani"
        )}
      </Headline>
      <p className="mt-6 max-w-2xl text-base font-semibold leading-relaxed text-slate-200 sm:text-lg">
        {P(
          lang,
          "Бала пиктограммаларды түртеді — қолданба оның ойын қазақша, орысша немесе өзбекше дауыстап айтады. Бір секундтан да тез.",
          "Ребёнок нажимает пиктограммы — приложение озвучивает его мысли на казахском, русском или узбекском. Быстрее секунды.",
          "Bola piktolarni bosadi — ilova fikrini qozoq, rus yoki oʻzbek tilida ovoz chiqarib beradi. Bir sondan tez."
        )}
      </p>
      <div className="mt-7 flex flex-wrap items-center gap-2.5">
        {[
          { c: "ҚАЗ", l: P(lang, "3 Piper + MMS дауысы", "3 голоса Piper + MMS", "3 Piper + MMS ovozi") },
          { c: "РУС", l: P(lang, "4 дауыс", "4 голоса", "4 ovoz") },
          { c: "OʻZB", l: P(lang, "MMS дауысы", "голос MMS", "MMS ovozi") },
        ].map((x) => (
          <div
            key={x.c}
            className="flex items-center gap-2.5 rounded-2xl border border-white/10 bg-white/5 px-4 py-2.5 backdrop-blur-sm"
          >
            <span className="rounded-md bg-amber-300/15 px-2 py-0.5 text-xs font-black tracking-widest text-amber-200">
              {x.c}
            </span>
            <span className="text-xs font-bold text-slate-300">{x.l}</span>
          </div>
        ))}
      </div>
      <p className="mt-7 inline-flex items-center gap-2 rounded-xl border border-teal-300/30 bg-teal-300/10 px-4 py-2 text-sm font-extrabold text-teal-200">
        <Sparkles className="size-4" />
        {P(
          lang,
          "Бұл жоспар емес — бүгін жұмыс істеп тұрған өнім.",
          "Это не план — это продукт, работающий сегодня.",
          "Bu reja emas — bugun ishlaydigan mahsulot."
        )}
      </p>
    </div>
  );
}

function SlideHow({ lang }: { lang: Lang }) {
  const steps = [
    {
      icon: <Grid3X3 className="size-5" />,
      t: P(lang, "1 · Түрту", "1 · Нажатие", "1 · Bosish"),
      d: P(
        lang,
        "Бала 104 пиктограмманың ішінен таңдайды — соның ішінде камерамен түсірілген өз фото-символдары.",
        "Ребёнок выбирает из 104 пиктограмм — включая собственные фото-символы с камеры.",
        "Bola 104 piktogrammadan tanlaydi — kameradagi oʻz foto-belgilari bilan."
      ),
    },
    {
      icon: <Volume2 className="size-5" />,
      t: P(lang, "2 · Құру", "2 · Сборка", "2 · Qurish"),
      d: P(
        lang,
        "Сөйлем жиналады: қазақ жалғауларының алдын ала көрінісі, аралас тіл режимі, пернетақта, дайын сөйлемдер.",
        "Фраза собирается: предпросмотр казахских суффиксов, смешение языков, клавиатура, быстрые фразы.",
        "Gap yig'iladi: qozoq qoʻshimchalarini oldindan ko'rish, aralash til, klaviatura, tayyor gaplar."
      ),
    },
    {
      icon: <Mic className="size-5" />,
      t: P(lang, "3 · АЙТУ", "3 · СКАЗАТЬ", "3 · AYTISH"),
      d: P(
        lang,
        "Бір басумен сөйлем дауысталады — 1 секундтан аз. Тыңдаушы оны басқа тілде қайта ести алады. SOS тақтасы бар.",
        "Один клик — фраза озвучивается менее чем за секунду. Слушатель может услышать её на другом языке. Есть SOS-панель.",
        "Bir bosish — gap bir soniyadan tez ovoz chiqaradi. Tinglovchi boshqa tilda qayta eshitishi mumkin. SOS paneli bor."
      ),
    },
  ];
  return (
    <div>
      <Kicker>{P(lang, "Қалай жұмыс істейді", "Как работает", "Qanday ishlaydi")}</Kicker>
      <Headline>
        {P(lang, "Үш қадам — дауыс", "Три шага — и голос", "Uch qadam — ovoz")}
      </Headline>
      <div className="mt-8 grid gap-3 sm:gap-4 lg:grid-cols-3">
        {steps.map((s) => (
          <div
            key={s.t}
            className="rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur-sm"
          >
            <span className="grid size-11 place-items-center rounded-xl bg-teal-400/15 text-teal-200">
              {s.icon}
            </span>
            <p className="mt-3.5 text-base font-extrabold text-white">{s.t}</p>
            <p className="mt-1.5 text-sm font-semibold leading-snug text-slate-300">{s.d}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function SlideEcosystem({ lang }: { lang: Lang }) {
  const items = [
    {
      icon: <Grid3X3 className="size-5" />,
      t: P(lang, "Коммуникатор", "Коммуникатор", "Kommunikator"),
      d: P(
        lang,
        "Күнделікті қарым-қатынас: 104 символ, таңдаулылар, дайын сөйлемдер, SOS.",
        "Ежедневное общение: 104 символа, избранное, быстрые фразы, SOS.",
        "Kundalik muloqot: 104 belgi, sevimlilar, tayyor gaplar, SOS."
      ),
    },
    {
      icon: <QrCode className="size-5" />,
      t: P(lang, "AR-карталар", "AR-карты", "AR-kartalar"),
      d: P(
        lang,
        "Қағаз + камера = дауыс. Техникасыз семьяларға арналған көпір.",
        "Бумага + камера = голос. Мост для семей без техники.",
        "Qog'oz + kamera = ovoz. Texnikasiz oilalar uchun ko'prik."
      ),
    },
    {
      icon: <UserRound className="size-5" />,
      t: P(lang, "Ата-ана кабинеті", "Кабинет родителя", "Ota-ona kabineti"),
      d: P(
        lang,
        "Прогресс статистикасы, өз фото-символдары, ана дауысымен жазба, күн тәртібі, маманмен байланыс.",
        "Статистика прогресса, свои фото-символы, запись голосом мамы, режим дня, связь со специалистом.",
        "Progress statistikasi, o'z foto-belgilari, ota-ona ovozi yozuvi, kun tartibi, mutaxassis bilan aloqa."
      ),
    },
    {
      icon: <Mic className="size-5" />,
      t: P(lang, "Дауыс зертханасы", "Лаборатория голоса", "Ovoz laboratoriyasi"),
      d: P(
        lang,
        "9 модельді жүктеу, салыстыру, өз .onnx моделін қосу.",
        "Загрузка и сравнение 9 моделей, подключение своего .onnx.",
        "9 modelni yuklash, taqqoslash, oʻz .onnx modelini ulash."
      ),
    },
  ];
  return (
    <div>
      <Kicker>{P(lang, "Экожүйе", "Экосистема", "Ekotizim")}</Kicker>
      <Headline>{P(lang, "Төрт тірек", "Четыре опоры", "Toʻrt tayanch")}</Headline>
      <div className="mt-8 grid gap-3 sm:gap-4 sm:grid-cols-2">
        {items.map((it) => (
          <div
            key={it.t}
            className="flex items-start gap-4 rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur-sm"
          >
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-amber-300/15 text-amber-200">
              {it.icon}
            </span>
            <div>
              <p className="text-base font-extrabold text-white">{it.t}</p>
              <p className="mt-1 text-sm font-semibold leading-snug text-slate-300">{it.d}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function SlideArCards({ lang }: { lang: Lang }) {
  return (
    <div>
      <Kicker>{P(lang, "Біздің ерекшелігіміз", "Наше отличие", "Bizning farqimiz")}</Kicker>
      <Headline>
        {P(lang, "Техника жоқ болса да", "Даже без техники", "Texnika bo'lmasa ham")}
      </Headline>
      <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row sm:gap-5">
        {[
          { icon: <BookOpenCheck className="size-6" />, t: P(lang, "A6 басып шығару", "Печать A6", "A6 chop etish") },
          { icon: <QrCode className="size-6" />, t: P(lang, "Камерамен түрту", "Навести камеру", "Kamerani tuting") },
          { icon: <Volume2 className="size-6" />, t: P(lang, "Сөз дауысталады", "Слово звучит", "Soʻz ovoz chiqaradi") },
        ].map((s, i) => (
          <div key={s.t} className="flex items-center gap-3 sm:gap-5">
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-6 py-4 backdrop-blur-sm">
              <span className="grid size-12 place-items-center rounded-xl bg-teal-400/15 text-teal-200">
                {s.icon}
              </span>
              <p className="text-xs font-extrabold text-slate-200 sm:text-sm">{s.t}</p>
            </div>
            {i < 2 && <ArrowRight className="hidden size-5 text-amber-300 sm:block" aria-hidden />}
          </div>
        ))}
      </div>
      <p className="mx-auto mt-8 max-w-xl text-center text-sm font-semibold leading-relaxed text-slate-300 sm:text-base">
        {P(
          lang,
          "Планшеті немесе компьютері жоқ семьялар үшін: карталарды қағазға басып шығарыңыз — телефон камерасы жеткілікті. Жиынтық қазір баспаға дайын.",
          "Для семей без планшета и компьютера: распечатайте карты — достаточно камеры телефона. Набор уже готов к печати.",
          "Plansheti va kompyuteri yoʻq oilalar uchun: kartalarni chop eting — telefon kamerasi yetarli. To'plam chop etishga tayyor."
        )}
      </p>
    </div>
  );
}

function SlideTech({ lang }: { lang: Lang }) {
  return (
    <div>
      <Kicker>{P(lang, "Технология", "Технологии", "Texnologiya")}</Kicker>
      <Headline>{P(lang, "Қақпастың астында", "Под капотом", "Kaput ostida")}</Headline>
      <div className="mt-7 grid gap-2.5 sm:gap-3">
        <Row icon={<Mic className="size-5" />}>
          <b>9 {P(lang, "офлайн дауыс", "офлайн голосов", "oflayn ovoz")}</b> — Piper + MMS (kk / ru / uz),{" "}
          {P(lang, "интернетсіз жұмыс істейді", "работают без интернета", "internetsiz ishlaydi")}
        </Row>
        <Row icon={<Workflow className="size-5" />}>
          <b>Node + ONNX</b> —{" "}
          {P(
            lang,
            "Pythonсыз қозғалтқыш; өз құрылғыңызда бір командамен TTS API",
            "движок без Python; TTS API одной командой на своём устройстве",
            "Pythonsiz dvigatel; bitta buyruq bilan oʻz qurilmada TTS API"
          )}
        </Row>
        <Row icon={<Smartphone className="size-5" />}>
          <b>PWA</b> —{" "}
          {P(
            lang,
            "дауыстар құрылғыда кэштеледі, офлайн сөйлейді",
            "речь кэшируется на устройстве и работает офлайн",
            "nutq qurilmada keshlanadi va oflayn ishlaydi"
          )}
        </Row>
        <Row icon={<ShieldCheck className="size-5" />}>
          <b>3 {P(lang, "көзді қойма", "источника моделей", "manba")}</b> — HuggingFace + GitHub + R2,{" "}
          {P(lang, "sha256, авто-қалпына келтіру", "sha256, авто-восстановление", "sha256, avto-tiklash")}
        </Row>
        <Row icon={<Server className="size-5" />}>
          <b>{P(lang, "Тізбек", "Цепочка", "Zanjir")}:</b> local → Node → remote → cloud (Cartesia, DeepGram){" "}
          · <b>{P(lang, "Қоғамдық REST API", "Публичный REST API", "Ommaviy REST API")}</b> + Swagger
        </Row>
      </div>
    </div>
  );
}

function SlideProof({ lang }: { lang: Lang }) {
  return (
    <div>
      <Kicker>{P(lang, "Дәлел", "Доказательства", "Dalil")}</Kicker>
      <Headline>
        {P(lang, "Жоспар емес — өнім", "Не план — продукт", "Reja emas — mahsulot")}
      </Headline>
      <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-5 sm:gap-3">
        {[
          ["104", P(lang, "пиктограмма", "пиктограмм", "piktogramma")],
          ["9", P(lang, "дауыс моделі", "моделей голоса", "ovoz modeli")],
          ["190+", P(lang, "автотест", "автотестов", "avtotest")],
          ["5", P(lang, "деплой", "деплоев", "deploy")],
          ["MIT", P(lang, "ашық код", "open source", "ochiq kod")],
        ].map(([v, l]) => (
          <div
            key={l}
            className="rounded-2xl border border-white/10 bg-white/5 p-4 text-center backdrop-blur-sm"
          >
            <p className="bg-gradient-to-r from-teal-300 to-amber-300 bg-clip-text text-3xl font-black text-transparent sm:text-4xl">
              {v}
            </p>
            <p className="mt-1 text-[11px] font-bold text-slate-300 sm:text-xs">{l}</p>
          </div>
        ))}
      </div>
      <div className="mt-6 grid gap-2.5">
        <Row icon={<FlaskConical className="size-5" />} tone="good">
          {P(
            lang,
            "E2E-тұлғалар — бала · ата-ана · маман · әже — барлығы өтеді; TTS сапасы ASR қайтарымымен тексеріледі.",
            "E2E-персоны — ребёнок · родитель · специалист · бабушка — все проходят; качество TTS проверяется возвратом ASR.",
            "E2E-shaxslar — bola · ota-ona · mutaxassis · bobo — hammasi o'tadi; TTS sifati ASR qaytishi bilan tekshiriladi."
          )}
        </Row>
        <Row icon={<Globe className="size-5" />} tone="good">
          {P(lang, "Тірі деплойлар:", "Живые деплои:", "Jonli deploylar:")}{" "}
          <span className="font-mono text-xs text-teal-200 sm:text-sm">
            aytu-delta.vercel.app · aytu-tts.onrender.com · aytu.pages.dev · github.com/emixor/aytu
          </span>
        </Row>
      </div>
    </div>
  );
}

function SlideWhyWin({ lang }: { lang: Lang }) {
  const rows = [
    {
      w: "20",
      n: P(lang, "Инновация", "Инновация", "Innovatsiya"),
      h: P(
        lang,
        "Алғашқы үштілді ААС + AR-қағаз көпірі + фото-символдар + мәдени лексика",
        "Первый триязычный ААС + бумажный AR-мост + фото-символы + культурная лексика",
        "Birinchi uch tilli AKK + qog'oz AR-ko'prigi + foto-belgilar + madaniy leksika"
      ),
    },
    {
      w: "20",
      n: P(lang, "Техникалық күрделілік", "Техническая сложность", "Texnik murakkablik"),
      h: P(
        lang,
        "Көп қозғалтқышты TTS, ONNX (Node), өзін-өзі жөндейтін қойма, 190+ тест",
        "Многодвижковый TTS, ONNX (Node), самовосстанавливающееся хранилище, 190+ тестов",
        "Ko'p dvigatelli TTS, ONNX (Node), o'zini tiklovchi ombor, 190+ test"
      ),
    },
    {
      w: "20",
      n: P(lang, "Нақты әсер", "Реальная польза", "Real ta'sir"),
      h: P(
        lang,
        "Сөйлемейтін 57.2% үшін дауыс арнасы; әр күнде қолданылады",
        "Канал голоса для 57.2% неговорящих; используется каждый день",
        "Gapirmaydigan 57.2% uchun ovoz kanali; har kuni ishlatiladi"
      ),
    },
    {
      w: "15",
      n: P(lang, "Толықтық", "Завершённость", "To'liqlik"),
      h: P(
        lang,
        "Жұмыс істейтін MVP: 104 символ, 9 дауыс, PWA, API, 5 деплой",
        "Работающий MVP: 104 символа, 9 голосов, PWA, API, 5 деплоев",
        "Ishlaydigan MVP: 104 belgi, 9 ovoz, PWA, API, 5 deploy"
      ),
    },
    {
      w: "10",
      n: "UX",
      h: P(
        lang,
        "44px+ түймелер, 3 тіл, скринридерлер, анимациясыз режим, 390px-ден бастап",
        "Кнопки 44px+, 3 языка, скринридеры, режим без анимаций, адаптив от 390px",
        "44px+ tugmalar, 3 til, skrinriderlar, animatsiyasiz rejim, 390px dan"
      ),
    },
    {
      w: "10",
      n: P(lang, "Масштабталу", "Масштабируемость", "Masshtablanuvchanlik"),
      h: P(
        lang,
        "MIT, өз құрылғы/сервер/бұлт, қоғамдық API, пилот жоспары",
        "MIT, своё устройство/сервер/облако, публичный API, план пилотов",
        "MIT, o'z qurilma/server/bulut, ommaviy API, pilot rejasi"
      ),
    },
  ];
  return (
    <div>
      <Kicker>{P(lang, "Неге біз?", "Почему мы?", "Nega biz?")}</Kicker>
      <Headline>
        {P(lang, "100/100 — әр балл негізделген", "100/100 — каждый балл обоснован", "100/100 — har ball asoslangan")}
      </Headline>
      <div className="mt-6 grid gap-2">
        {rows.map((r) => (
          <div
            key={r.n}
            className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 backdrop-blur-sm sm:gap-4 sm:px-4"
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-teal-300 to-amber-300 text-xs font-black text-slate-900">
              {r.w}
            </span>
            <p className="min-w-0 flex-1 text-xs font-semibold leading-snug text-slate-200 sm:text-sm">
              <b className="text-white">{r.n}:</b> {r.h}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

function SlideImpact({ lang }: { lang: Lang }) {
  return (
    <div>
      <Kicker>{P(lang, "Әсер", "Влияние", "Ta'sir")}</Kicker>
      <Headline>
        {P(lang, "Мыңдаған өмірге дауыс", "Голос для тысяч жизней", "Minglab hayotga ovoz")}
      </Headline>
      <div className="mt-7 grid gap-2.5 sm:gap-3">
        <Row icon={<Heart className="size-5" />} tone="good">
          {P(
            lang,
            "Бала алғаш рет анасына «ішемін», «ауырады», «жақсы көремін» дейді — өз дауысымен.",
            "Ребёнок впервые говорит маме «хочу пить», «болит», «люблю» — своим голосом.",
            "Bola birinchi marta onasiga «ichaman», «og'riyapti», «yaxshi ko'raman» deydi — o'z ovozi bilan."
          )}
        </Row>
        <Row icon={<TrendingUp className="size-5" />}>
          {P(
            lang,
            "Қарым-қатынас түсініспеушілігі азаяды → ызаланулар мен дағдарыстар азаяды → үйде тыныштық.",
            "Непонимание сокращается → меньше фрустраций и истерик → тише и спокойнее дома.",
            "Tushunmovchilik kamayadi → kam g'azab va inqirozlar → uyda tinchlik."
          )}
        </Row>
        <Row icon={<Users className="size-5" />}>
          {P(
            lang,
            "Ата-ана қажетті көреді, маман нақты деректер алады, мұғалім сабақта қатысады.",
            "Родители видят потребности, специалист получает данные, учитель включает в урок.",
            "Ota-ona ehtiyojni ko'radi, mutaxassis aniq ma'lumot oladi, o'qituvchi darsga jalb qiladi."
          )}
        </Row>
      </div>
      <div className="mt-6 flex flex-col items-center justify-center gap-2 text-center sm:flex-row sm:gap-4">
        {[
          P(lang, "Шымкент — 8 992 бала", "Шымкент — 8 992 ребёнка", "Shymkent — 8 992 bola"),
          P(lang, "Қазақстан — барлық облыс", "Казахстан — все регионы", "Qozog'iston — barcha viloyat"),
          P(lang, "Түркі әлемі — 80 млн+", "Тюркский мир — 80 млн+", "Turkiy dunyo — 80 mln+"),
        ].map((s, i) => (
          <div key={s} className="flex items-center gap-2 sm:gap-4">
            <span className="rounded-full border border-amber-300/30 bg-amber-300/10 px-4 py-1.5 text-xs font-extrabold text-amber-200 sm:text-sm">
              {s}
            </span>
            {i < 2 && <ArrowRight className="size-4 text-slate-500" aria-hidden />}
          </div>
        ))}
      </div>
      <p className="mt-6 text-center text-sm font-black text-teal-300 sm:text-base">
        {P(lang, "Тегін. Мәңгі. Ашық код.", "Бесплатно. Навсегда. Открытый код.", "Bepul. Abadiy. Ochiq kod.")}
      </p>
    </div>
  );
}

function SlideClose({
  lang,
  onDemo,
}: {
  lang: Lang;
  onDemo: () => void;
}) {
  return (
    <div className="text-center">
      <Kicker>{P(lang, "Команда", "Команда", "Jamoa")}</Kicker>
      <div className="mt-5 inline-flex items-center gap-4 rounded-2xl border border-white/10 bg-white/5 px-5 py-4 backdrop-blur-sm sm:px-7">
        <span className="grid size-14 place-items-center rounded-full bg-gradient-to-br from-teal-300 to-amber-300 text-xl font-black text-slate-900 sm:size-16 sm:text-2xl">
          EB
        </span>
        <div className="text-left">
          <p className="text-lg font-extrabold text-white sm:text-xl">Emir Bakhtbek</p>
          <p className="flex items-center gap-1.5 text-xs font-bold text-slate-300 sm:text-sm">
            <GraduationCap className="size-3.5" /> FARABI International School · Shymkent
          </p>
          <p className="text-[11px] font-semibold text-slate-500 sm:text-xs">
            {P(lang, "жеке әзірлеуші", "соло-разработчик", "yakka dasturchi")} · GitHub{" "}
            <span className="font-mono text-teal-300">emixor</span>
          </p>
        </div>
      </div>
      <h2 className="mx-auto mt-8 max-w-2xl text-balance text-2xl font-black leading-tight text-white sm:text-4xl">
        {P(
          lang,
          "Балаларға дауыс берейік. Бірге.",
          "Дадим детям голос. Вместе.",
          "Bolalarga ovoz beraylik. Birga."
        )}
      </h2>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-2.5">
        <button
          onClick={onDemo}
          className="aytu-focus flex min-h-[44px] items-center gap-2 rounded-xl bg-gradient-to-r from-teal-400 to-emerald-400 px-6 text-sm font-black text-slate-900 transition hover:brightness-110 active:scale-95"
        >
          <Rocket className="size-4" />
          {P(lang, "Тірі демоны көру", "Смотреть живое демо", "Jonli demoni ko'rish")}
        </button>
        <a
          href={LINKS.github}
          target="_blank"
          rel="noreferrer"
          className="aytu-focus flex min-h-[44px] items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-6 text-sm font-black text-white transition hover:bg-white/10"
        >
          GitHub · MIT
        </a>
      </div>
      <p className="mt-10 text-xs font-bold text-slate-500 sm:text-sm">
        AYTU+ · {P(lang, "әр бала сөйлей алады", "каждый ребёнок может говорить", "har bola gapira oladi")} ·{" "}
        {P(lang, "қабылдау үшін рахмет", "спасибо за внимание", "e'tiboringiz uchun rahmat")}
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* deck shell                                                          */
/* ------------------------------------------------------------------ */

export interface PitchDeckProps {
  open: boolean;
  onClose: () => void;
  /** jump to the live demo (communicator tab) */
  onDemo: () => void;
}

export function PitchDeck({ open, onClose, onDemo }: PitchDeckProps) {
  const lang = useAytu((s) => s.lang);
  const [i, setI] = useState(0);
  const [dir, setDir] = useState(1);
  const [fs, setFs] = useState(false);
  const touchX = useRef<number | null>(null);

  const N = 13;

  const go = useCallback(
    (n: number) => {
      const clamped = Math.max(0, Math.min(N - 1, n));
      setDir(clamped >= i ? 1 : -1);
      setI(clamped);
    },
    [i]
  );

  const next = useCallback(() => go(i + 1), [go, i]);
  const prev = useCallback(() => go(i - 1), [go, i]);

  const toggleFs = useCallback(() => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else {
      void document.documentElement.requestFullscreen?.().catch(() => {});
    }
  }, []);

  /* keyboard navigation + scroll lock + fullscreen events */
  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = "hidden";

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") {
        e.preventDefault();
        next();
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        prev();
      } else if (e.key === "Escape") {
        onClose();
      } else if (e.key === "Home") {
        go(0);
      } else if (e.key === "End") {
        go(N - 1);
      } else if (e.key.toLowerCase() === "f") {
        toggleFs();
      }
    };
    window.addEventListener("keydown", onKey);
    const onFs = () => setFs(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);

    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("fullscreenchange", onFs);
    };
  }, [open, next, prev, go, onClose, toggleFs]);

  /* keep ?deck=1 in the URL in sync so the deck is shareable */
  useEffect(() => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (open) url.searchParams.set("deck", "1");
    else url.searchParams.delete("deck");
    window.history.replaceState(null, "", url);
  }, [open]);

  if (!open) return null;

  const slides = [
    <SlideCover key="s1" lang={lang} />,
    <SlideProblem key="s2" lang={lang} />,
    <SlideNumbers key="s3" lang={lang} />,
    <SlideMarket key="s4" lang={lang} />,
    <SlideSolution key="s5" lang={lang} />,
    <SlideHow key="s6" lang={lang} />,
    <SlideEcosystem key="s7" lang={lang} />,
    <SlideArCards key="s8" lang={lang} />,
    <SlideTech key="s9" lang={lang} />,
    <SlideProof key="s10" lang={lang} />,
    <SlideWhyWin key="s11" lang={lang} />,
    <SlideImpact key="s12" lang={lang} />,
    <SlideClose key="s13" lang={lang} onDemo={onDemo} />,
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="AYTU+ presentation"
      className="fixed inset-0 z-[70] flex flex-col overflow-hidden bg-slate-950 text-white"
    >
      {/* ambient glows */}
      <div className="pointer-events-none absolute -left-32 -top-32 size-96 rounded-full bg-teal-500/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -right-32 size-96 rounded-full bg-amber-500/10 blur-3xl" />

      {/* progress bar */}
      <div className="absolute inset-x-0 top-0 z-10 h-1 bg-white/5">
        <div
          className="h-full bg-gradient-to-r from-teal-300 to-amber-300 transition-all duration-300"
          style={{ width: `${((i + 1) / N) * 100}%` }}
        />
      </div>

      {/* top bar */}
      <div className="relative z-10 flex items-center justify-between gap-2 px-3 py-2.5 sm:px-5 sm:py-3">
        <p className="truncate text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 sm:text-xs">
          AYTU<span className="text-teal-300">+</span> · Qoldau 2026
        </p>
        <p className="text-[10px] font-black tabular-nums text-slate-400 sm:text-xs">
          {i + 1} / {N}
        </p>
        <div className="flex items-center gap-1.5">
          <button
            onClick={toggleFs}
            aria-label={fs ? "Exit fullscreen" : "Fullscreen (F)"}
            className="aytu-focus grid size-9 place-items-center rounded-xl border border-white/10 bg-white/5 text-slate-300 transition hover:bg-white/10 hover:text-white"
          >
            {fs ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
          </button>
          <button
            onClick={onClose}
            aria-label="Close presentation (Esc)"
            className="aytu-focus grid size-9 place-items-center rounded-xl border border-white/10 bg-white/5 text-slate-300 transition hover:bg-red-500/20 hover:text-white"
          >
            <X className="size-4" />
          </button>
        </div>
      </div>

      {/* slide viewport */}
      <div
        className="aytu-scroll relative z-[5] flex flex-1 items-center overflow-y-auto overscroll-contain px-4 py-4 sm:px-8"
        onTouchStart={(e) => {
          touchX.current = e.touches[0].clientX;
        }}
        onTouchEnd={(e) => {
          if (touchX.current == null) return;
          const dx = e.changedTouches[0].clientX - touchX.current;
          if (Math.abs(dx) > 48) {
            if (dx < 0) next();
            else prev();
          }
          touchX.current = null;
        }}
      >
        <div className="m-auto w-full max-w-4xl">
          <div
            key={i}
            className={cn(
              "animate-in fade-in duration-300",
              dir > 0 ? "slide-in-from-right-8" : "slide-in-from-left-8"
            )}
          >
            {slides[i]}
          </div>
        </div>
      </div>

      {/* bottom bar */}
      <div className="relative z-10 flex items-center justify-between gap-2 border-t border-white/5 px-3 py-2.5 sm:px-5">
        <button
          onClick={prev}
          disabled={i === 0}
          aria-label="Previous slide"
          className="aytu-focus flex h-10 items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 text-xs font-bold text-slate-200 transition hover:bg-white/10 disabled:opacity-30 sm:px-4"
        >
          <ChevronLeft className="size-4" />
          <span className="hidden sm:inline">{P(lang, "Артқа", "Назад", "Orqaga")}</span>
        </button>

        <div className="flex flex-wrap items-center justify-center gap-1.5" role="tablist" aria-label="Slides">
          {Array.from({ length: N }).map((_, d) => (
            <button
              key={d}
              role="tab"
              aria-selected={d === i}
              aria-label={`Slide ${d + 1}`}
              onClick={() => go(d)}
              className={cn(
                "h-1.5 rounded-full transition-all",
                d === i ? "w-6 bg-gradient-to-r from-teal-300 to-amber-300" : "w-1.5 bg-white/20 hover:bg-white/40"
              )}
            />
          ))}
        </div>

        <button
          onClick={i === N - 1 ? onClose : next}
          aria-label={i === N - 1 ? "Finish" : "Next slide"}
          className="aytu-focus flex h-10 items-center gap-1.5 rounded-xl bg-gradient-to-r from-teal-400 to-emerald-400 px-3 text-xs font-black text-slate-900 transition hover:brightness-110 active:scale-95 sm:px-4"
        >
          <span className="hidden sm:inline">
            {i === N - 1
              ? P(lang, "Аяқтау", "Завершить", "Yakunlash")
              : P(lang, "Әрі қарай", "Далее", "Keyingi")}
          </span>
          {i === N - 1 ? <CheckCircle2 className="size-4" /> : <ChevronRight className="size-4" />}
        </button>
      </div>
    </div>
  );
}
