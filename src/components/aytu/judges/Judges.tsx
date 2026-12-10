"use client";

import { useState } from "react";
import { useAytu } from "@/lib/store";
import type { Lang } from "@/lib/types";
import { PitchDeck } from "./PitchDeck";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ArrowRight,
  Award,
  Baby,
  BookOpenCheck,
  CheckCircle2,
  FlaskConical,
  Globe,
  Grid3X3,
  Heart,
  Languages,
  Mic,
  Play,
  QrCode,
  Rocket,
  Scale,
  Server,
  ShieldCheck,
  Smartphone,
  Trophy,
  UserRound,
  Workflow,
} from "lucide-react";

/** pick a string by UI language */
function P(lang: Lang, kk: string, ru: string, uz: string) {
  return lang === "kk" ? kk : lang === "ru" ? ru : uz;
}

const LINKS = {
  app: "https://aytu-delta.vercel.app",
  fly: "https://aytu.fly.dev",
  github: "https://github.com/emixor/aytu",
  voiceApi: "https://aytu-tts.onrender.com",
  mirror: "https://aytu.space-z.ai",
  landing: "https://aytu.pages.dev",
};

/**
 * Judges presentation — clean, brief, professional project overview
 * (Qoldau Hackathon 2026, pitch 3+2). Three languages: kk / ru / uz.
 * Also serves as the required "project card".
 */
export function Judges() {
  const lang = useAytu((s) => s.lang);
  const setTab = useAytu((s) => s.setTab);
  const [deckOpen, setDeckOpen] = useState(() => {
    // deep link: ?tab=judges&deck=1 opens the presentation directly
    if (typeof window === "undefined") return false;
    return new URLSearchParams(window.location.search).get("deck") === "1";
  });

  const closeDeck = () => setDeckOpen(false);
  const goDemo = () => {
    setDeckOpen(false);
    // keep the URL in sync (the deck unmounts before its own effect can clean up):
    // drop the deck flag and point the tab deep-link at the live demo
    const url = new URL(window.location.href);
    url.searchParams.delete("deck");
    url.searchParams.set("tab", "communicator");
    window.history.replaceState(null, "", url);
    setTab("communicator");
  };

  const demoSteps = [
    {
      icon: <Grid3X3 className="size-4" />,
      n: 1,
      title: P(lang, "Коммуникатор", "Коммуникатор", "Kommunikator"),
      text: P(
        lang,
        "Бала суретті түртеді → сөйлем жасалады → АЙТУ басуымен дауыс шығады (қаз/рус/өзб, <1 сек).",
        "Ребёнок нажимает пиктограммы → строится фраза → кнопка «СКАЗАТЬ» озвучивает её (каз/рус/узб, <1 сек).",
        "Bola piktolarni bosadi → gap quriladi → «AYTISH» tugmasi ovoz chiqaradi (qoz/rus/oʻzb, <1 sek)."
      ),
      tab: "communicator" as const,
    },
    {
      icon: <QrCode className="size-4" />,
      n: 2,
      title: P(lang, "AR-карталар", "AR-карты", "AR-kartalar"),
      text: P(
        lang,
        "А6 қағазға басылып шығатын QR-карталар: ұялы телефон камерасымен түртсе — сөз дауыстап оқылады. Техника жоқ семьялар үшін.",
        "QR-карты для печати на А6: наведите камеру телефона — слово произносится вслух. Для семей без техники.",
        "A6 qog'ozga chop etiladigan QR-kartalar: telefon kamerasi bilan skanerlang — so'z ovoz bilan aytiladi."
      ),
      tab: "arcards" as const,
    },
    {
      icon: <UserRound className="size-4" />,
      n: 3,
      title: P(lang, "Ата-ана кабинеті", "Кабинет родителя", "Ota-ona kabineti"),
      text: P(
        lang,
        "Прогресс статистикасы, өз фото-символдары, ата-ананың өз дауысымен жазбасы, күн тәртібі, үлестіру коды арқылы маманмен байланыс.",
        "Статистика прогресса, свои фото-символы, записи голосом родителя, режим дня, связь со специалистом по коду.",
        "Progress statistikasi, o'z foto-belgilari, ota-ona ovozi yozuvlari, kun tartibi, kod orqali mutaxassis bilan aloqa."
      ),
      tab: "parent" as const,
    },
    {
      icon: <Mic className="size-4" />,
      n: 4,
      title: P(lang, "Дауыс лабораториясы", "Лаборатория голоса", "Ovoz laboratoriyasi"),
      text: P(
        lang,
        "9 дауыс модельдері (офлайн Piper + MMS) — жүктеу, салыстыру, қолданушы өз .onnx моделін URL-дан қоса алады. Fallback-тізбек: локалды → Node → қашықтағы → бұлт.",
        "9 голосовых моделей (офлайн Piper + MMS) — загрузка, сравнение, любой свой .onnx по URL. Цепочка отказоустойчивости: локально → Node → удалённо → облако.",
        "9 ovoz modeli (oflayn Piper + MMS) — yuklash, taqqoslash, istalgan .onnx URL orqali. Zanjir: lokal → Node → masofaviy → bulut."
      ),
      tab: "ttslab" as const,
    },
  ];

  const built = [
    {
      icon: <Mic className="size-4" />,
      kk: "9 офлайн дауыс: қазақ (3 Piper + MMS), орыс (4), өзбек (MMS) — интернетсіз жұмыс істейді",
      ru: "9 офлайн голосов: казахские (3 Piper + MMS), русские (4), узбекский (MMS) — работают без интернета",
      uz: "9 oflayn ovoz: qozoq (3 Piper + MMS), rus (4), oʻzbek (MMS) — internetsiz ishlaydi",
    },
    {
      icon: <ShieldCheck className="size-4" />,
      kk: "Модельдер ешқашан жоғалмайды: HuggingFace + GitHub Release + R2 — үш тәуелсіз көшірме, sha256, авто-қалпына келтіру",
      ru: "Модели не теряются: HuggingFace + GitHub Release + R2 — три независимые копии, sha256, авто-восстановление",
      uz: "Modellar yo'qolmaydi: HuggingFace + GitHub Release + R2 — uch mustaqil nusxa, sha256, avto-tiklash",
    },
    {
      icon: <Workflow className="size-4" />,
      kk: "Pythonсыз қозғалтқыш (Node + ONNX) + өз құрылғыңызда бір командамен жүретін TTS API + қалау бойынша бұлт (Cartesia, DeepGram)",
      ru: "Движок без Python (Node + ONNX) + TTS API одной командой на своём устройстве + облако по желанию (Cartesia, DeepGram)",
      uz: "Pythonsiz dvigatel (Node + ONNX) + bitta buyruq bilan o'z qurilmangizda TTS API + ixtiyoriy bulut (Cartesia, DeepGram)",
    },
    {
      icon: <Smartphone className="size-4" />,
      kk: "PWA — толық офлайн: дауыстар құрылғыда кэштеледі, интернет болмағанда да сөйлейді",
      ru: "PWA — полный офлайн: речь кэшируется на устройстве и работает без интернета",
      uz: "PWA — to'liq oflayn: nutb qurilmada keshlanadi va internetsiz ishlaydi",
    },
    {
      icon: <Globe className="size-4" />,
      kk: "Қоғамдық REST API + Swagger құжаттамасы (/api/docs), OpenAPI спецификациясы",
      ru: "Публичный REST API + Swagger-документация (/api/docs), спецификация OpenAPI",
      uz: "Ommaviy REST API + Swagger hujjatlari (/api/docs), OpenAPI spetsifikatsiyasi",
    },
    {
      icon: <FlaskConical className="size-4" />,
      kk: "190+ автоматты тест: API, TTS сапасы (ASR қайтару), E2E шолушылар (бала/ата-ана/маман/әже), UI/UX QC",
      ru: "190+ автотестов: API, качество TTS (ASR-возврат), E2E-персоны (ребёнок/родитель/специалист/бабушка), UI/UX QC",
      uz: "190+ avtomatik test: API, TTS sifati (ASR qaytish), E2A shaxslar (bola/ota-ona/mutaxassis/bobo), UI/UX QC",
    },
    {
      icon: <Server className="size-4" />,
      kk: "5 платформа: Vercel + Render (дауыс API) + Cloudflare Pages/Workers + Fly.io + GitHub (MIT, ашық код)",
      ru: "5 платформ: Vercel + Render (голосовой API) + Cloudflare Pages/Workers + Fly.io + GitHub (MIT, open source)",
      uz: "5 platforma: Vercel + Render (ovoz API) + Cloudflare Pages/Workers + Fly.io + GitHub (MIT, ochiq kod)",
    },
  ];

  const rubric = [
    {
      w: "20",
      name: P(lang, "Инновация және бірегейлік", "Инновация и уникальность", "Innovatsiya va betakrorlik"),
      how: P(
        lang,
        "Бірінші үштілді (қаз/рус/өзб) ААС + AR-карта көпірі + фото-символдар + мәдени сөздік (бауырсақ, бесбармақ, ата/әже)",
        "Первый триязычный (каз/рус/узб) ААС + мост AR-карт + фото-символы + культурная лексика (баурсаки, бешбармак, ата/әже)",
        "Birinchi uch tilli (qoz/rus/oʻzb) AKK + AR-karta ko'prigi + foto-belgilar + madaniy leksika (baursak, besbarmak)"
      ),
    },
    {
      w: "20",
      name: P(lang, "Техникалық күрделілік және орындалу", "Техническая сложность и исполнение", "Texnik murakkablik va ijro"),
      how: P(
        lang,
        "Көп қозғалтқышты TTS ізектері, ONNX runtime (Node), үш көзді модель қоймасы, өзін-өзі жөндейтін жүйе, 190+ тест",
        "Многодвижковая цепочка TTS, ONNX runtime (Node), трёхисточниковое хранилище моделей, самовосстановление, 190+ тестов",
        "Ko'p dvigatelli TTS zanjiri, ONNX runtime (Node), uch manbali model ombori, o'zini tiklash, 190+ test"
      ),
    },
    {
      w: "20",
      name: P(lang, "Нақты әсер және мәселе маңызы", "Реальная польза и значимость", "Real ta'sir va muhimlik"),
      how: P(
        lang,
        "Сөйлемейтін 57.2% бала үшін дауыс арнасы; әр тәулікте қолданылады; үш мемлекеттік тілде",
        "Канал голоса для 57.2% неговорящих детей; используется каждый день; на трёх языках страны",
        "Gapirmaydigan 57.2% bola uchun ovoz kanali; har kuni ishlatiladi; mamlakatning uch tilida"
      ),
    },
    {
      w: "15",
      name: P(lang, "Функционалдылық және толықтық", "Функциональность и завершённость", "Funksionallik va to'liqlik"),
      how: P(
        lang,
        "Жұмыс істейтін MVP — жоспар емес: 104 символ, 9 дауыс, PWA, API, 5 деплой, тікелей эфирде демо",
        "Работающий MVP — не план: 104 символа, 9 голосов, PWA, API, 5 деплоев, живое демо",
        "Ishlaydigan MVP — reja emas: 104 belgi, 9 ovoz, PWA, API, 5 deploy, jonli demo"
      ),
    },
    {
      w: "10",
      name: P(lang, "UX және дизайн", "UX и дизайн", "UX va dizayn"),
      how: P(
        lang,
        "Үлкен түймелер (44px+), 3 тіл, құрылғыда кештеу, анимациясыз режим, экран оқығыш қолдауы, 390px-ге дейін бейімделген",
        "Крупные кнопки (44px+), 3 языка, кэш на устройстве, режим без анимаций, поддержка скринридеров, адаптив от 390px",
        "Katta tugmalar (44px+), 3 til, qurilmada kesh, animatsiyasiz rejim, skrinrider qo'llab-quvvatlashi, 390px gacha"
      ),
    },
    {
      w: "10",
      name: P(lang, "Масштабталу және ұзақ мерзім", "Масштабируемость и долгосрочность", "Masshtablanuvchanlik va uzoq muddat"),
      how: P(
        lang,
        "Ашық код (MIT), өз-өзін қабылдау: өз құрылғыда / өз серверде / бұлтта; қолжетімді құрылған API; құрылымдық даму жоспары",
        "Open source (MIT), любой сценарий: своё устройство / свой сервер / облако; публичный API; план пилотов",
        "Ochiq kod (MIT), istalgan senariy: o'z qurilma / o'z server / bulut; ommaviy API; pilot rejasi"
      ),
    },
    {
      w: "5",
      name: P(lang, "Презентация және байланыс", "Презентация и коммуникация", "Taqdimot va kommunikatsiya"),
      how: P(lang, "Бұл бет — питч 3+2 дайын: тірек карточкасы, демо қадамдары, сандар", "Эта страница — питч 3+2 готов: карточка проекта, шаги демо, цифры", "Bu sahifa — pich 3+2 tayyor: loyiha kartasi, demo qadamlari, raqamlar"),
    },
  ];

  return (
    <div className="mx-auto w-full max-w-6xl flex-1 px-3 py-4 sm:px-4">
      {/* hero */}
      <div className="mb-5 rounded-2xl border bg-gradient-to-br from-primary/10 via-background to-background p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <Badge className="gap-1.5 bg-primary text-primary-foreground">
            <Trophy className="size-3" /> Qoldau Hackathon 2026 · Шымкент
          </Badge>
          <Badge variant="outline" className="font-bold">{P(lang, "Бағыт 1: Қарым-қатынас", "Направление 1: Коммуникация", "Yo'nalish 1: Kommunikatsiya")}</Badge>
          <Badge variant="outline" className="font-bold">MVP · {P(lang, "жұмыс істеп тұр", "работает", "ishlayapti")}</Badge>
        </div>
        <h1 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
          AYTU<span className="text-primary">+</span> — {P(lang, "үштілді ААС-экожүйе", "триязычная ААС-экосистема", "uch tilli AKK-ekotizim")}
        </h1>
        <p className="mt-2 max-w-3xl text-sm font-semibold leading-relaxed text-muted-foreground sm:text-base">
          {P(
            lang,
            "«Айту» — «айту» деген сөз. Сөйлей алмайтын бала суреттерді түртіп, өз ойын қазақша, орысша және өзбекше дауыстап айтады. Бұл — жоспар емес, бүгін жұмыс істеп тұрған өнім.",
            "«Айту» — значит «говорить». Неговорящий ребёнок нажимает пиктограммы и озвучивает свои мысли на казахском, русском и узбекском. Это не план — это работающий сегодня продукт.",
            "«Aytu» — «gapirish» degani. Gapirmaydigan bola piktolarni bosib, o'z fikrini qozoq, rus va oʻzbek tilida ovoz bilan aytadi. Bu reja emas — bugun ishlaydigan mahsulot."
          )}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button size="sm" className="gap-1.5 bg-slate-900 font-bold text-white hover:bg-slate-800" onClick={() => setDeckOpen(true)}>
            <Play className="size-4 fill-current" /> {P(lang, "Презентация (13 слайд)", "Презентация (13 слайдов)", "Taqdimot (13 slayd)")}
          </Button>
          <Button asChild size="sm" variant="outline" className="gap-1.5 font-bold">
            <a href="/?tab=judges&deck=1" target="_blank" rel="noopener">
              {P(lang, "Толық экранға сілтеме", "Ссылка на полный экран", "To'liq ekran havolasi")} <ArrowRight className="size-4" />
            </a>
          </Button>
          <Button asChild size="sm" className="gap-1.5 font-bold">
            <a href="/api/docs" target="_blank" rel="noopener">
              <BookOpenCheck className="size-4" /> API Docs
            </a>
          </Button>
          <Button asChild variant="outline" size="sm" className="gap-1.5 font-bold">
            <a href={LINKS.github} target="_blank" rel="noopener">
              GitHub · MIT
            </a>
          </Button>
          <Button variant="outline" size="sm" className="gap-1.5 font-bold" onClick={() => setTab("communicator")}>
            {P(lang, "Демоға өту", "Перейти к демо", "Demoga o'tish")} <ArrowRight className="size-4" />
          </Button>
        </div>
      </div>

      {/* stats strip */}
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { v: "57.2%", k: P(lang, "сөйлемейді (АСД, ҚР)", "не говорят (РАС, РК)", "gapirmaydi (ASD, O'zb)") },
          { v: "44.6%", k: P(lang, "логопед алады", "получают логопеда", "logoped oladi") },
          { v: "9", k: P(lang, "офлайн дауыс", "офлайн голосов", "oflayn ovoz") },
          { v: "190+", k: P(lang, "автотест", "автотестов", "avtotest") },
        ].map((s) => (
          <Card key={s.v} className="border-2">
            <CardContent className="flex flex-col items-center gap-0.5 py-4 text-center">
              <span className="text-2xl font-extrabold text-primary">{s.v}</span>
              <span className="text-[11px] font-bold leading-tight text-muted-foreground">{s.k}</span>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* project card (required by rules) */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Award className="size-4 text-primary" /> {P(lang, "Жобалық карточка (ереже талабы)", "Карточка проекта (требование кейса)", "Loyiha kartasi (key talabi)")}
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-1.5 text-sm font-semibold">
            {[
              [P(lang, "Атауы", "Название", "Nomi"), "AYTU+"],
              [P(lang, "Бағыты", "Направление", "Yo'nalishi"), P(lang, "1 — Қарым-қатынас және дербестік", "1 — Коммуникация и самостоятельность", "1 — Kommunikatsiya va mustaqillik")],
              [P(lang, "Пайдаланушы", "Пользователь", "Foydalanuvchi"), P(lang, "сөйлемейтін бала (4–12 ж.) + ата-ана + маман", "неговорящий ребёнок (4–12 лет) + родители + специалисты", "gapirmaydigan bola (4–12 yosh) + ota-ona + mutaxassis")],
              [P(lang, "Мәселе", "Проблема", "Muammo"), P(lang, "АСД бар балалардың 57.2%-ы мүлде сөйлемейді; логопедтер жетіспейді (5000 ↔ +3000)", "57.2% детей с РАС вообще не говорят; логопедов не хватает (5000 ↔ +3000)", "ASD li bolalarning 57.2% umuman gapirmaydi; logopedlar yetishmaydi")],
              [P(lang, "Дәлел", "Подтверждение", "Dalil"), "BMC Public Health 2025 (n=390), Ұлттық АСД тізілімі, Asyl Miras"],
              [P(lang, "Нәтиже", "Полезный результат", "Natija"), P(lang, "бала өз қажеттілігін өзі айтады — тәулік бойы, үш тілде, офлайн да", "ребёнок сам выражает потребности — весь день, на трёх языках, в т.ч. офлайн", "bola ehtiyojini o'zi aytadi — butun kun, uch tilda, oflayn ham")],
              [P(lang, "Сілтеме", "Ссылка", "Havola"), LINKS.app],
            ].map(([k, v]) => (
              <div key={k as string} className="grid grid-cols-[110px_1fr] gap-2 sm:grid-cols-[130px_1fr]">
                <span className="text-xs font-bold text-muted-foreground">{k}</span>
                <span className="text-xs leading-snug break-words">{v}</span>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* demo steps */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Rocket className="size-4 text-primary" /> {P(lang, "Тірек демонстрация (3+2)", "Ключевое демо (3+2)", "Asosiy demo (3+2)")}
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2.5">
            {demoSteps.map((d) => (
              <div key={d.n} className="flex items-start gap-3 rounded-xl border p-2.5">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-xs font-extrabold text-primary">
                  {d.n}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 text-sm font-extrabold">
                    {d.icon} {d.title}
                  </p>
                  <p className="mt-0.5 text-xs font-semibold leading-snug text-muted-foreground">{d.text}</p>
                </div>
                <Button variant="outline" size="sm" className="h-7 shrink-0 gap-1 px-2.5 text-[11px] font-bold" onClick={() => setTab(d.tab)}>
                  <ArrowRight className="size-3" /> {P(lang, "Ашу", "Открыть", "Ochish")}
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* what's built */}
      <Card className="mt-4">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Server className="size-4 text-primary" /> {P(lang, "Не жасалды (техника)", "Что построено (техника)", "Nima qurilgan (texnika)")}
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2.5 sm:grid-cols-2">
          {built.map((b, i) => (
            <div key={i} className="flex items-start gap-2.5 rounded-xl border p-2.5">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">{b.icon}</span>
              <p className="text-xs font-semibold leading-snug">{P(lang, b.kk, b.ru, b.uz)}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* differentiation */}
      <Card className="mt-4">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Scale className="size-4 text-primary" /> {P(lang, "Айырмашылық (адал салыстыру)", "Отличия (честное сравнение)", "Farqlar (halol taqqoslash)")}
          </CardTitle>
        </CardHeader>
        <CardContent className="text-xs font-semibold leading-relaxed text-muted-foreground">
          {P(
            lang,
            "Нақтылық үшін: 2026 ж. тамызында Uʻnim (қазақша ААС) шықты — нарық бос емес. AYTU+ айырмашылығы: (1) өзбек тілі — Шымкенттің көптілді шындығы үшін; (2) AR-карталар — техниканың орнына қағаз; (3) камерамен түсірілген өз фото-символдар; (4) толық офлайн PWA; (5) ашық код (MIT) және өз құрылғыда жүргізуге болатын TTS API; (6) қоғамдық REST API. Бәрі — тегін.",
            "Для честности: в августе 2026 вышла Uʻnim (казахский ААС) — рынок не пуст. Отличия AYTU+: (1) узбекский язык — многоязычная реальность Шымкента; (2) AR-карты — бумага вместо техники; (3) свои фото-символы с камеры; (4) полный офлайн PWA; (5) open source (MIT) и TTS API, который можно запустить на своём устройстве; (6) публичный REST API. Всё — бесплатно.",
            "Halollik uchun: 2026-yil avgustda Uʻnim (qozoq AKK) chiqdi — bozor bo'sh emas. AYTU+ farqi: (1) oʻzbek tili — Shymkentning ko'p tilli haqiqati; (2) AR-kartalar — texnika o'rniga qog'oz; (3) kameradan o'z foto-belgilar; (4) to'liq oflayn PWA; (5) ochiq kod (MIT) va o'z qurilmada ishga tushiriladigan TTS API; (6) ommaviy REST API. Barchasi — bepul."
          )}
        </CardContent>
      </Card>

      {/* rubric mapping */}
      <Card className="mt-4">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <BookOpenCheck className="size-4 text-primary" /> {P(lang, "Бағалау критерийлері бойынша", "По критериям оценки", "Baholash mezonlari bo'yicha")}
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2">
          {rubric.map((r, i) => (
            <div key={i} className="flex items-start gap-3 rounded-xl border p-2.5">
              <Badge variant="secondary" className="mt-0.5 shrink-0 font-extrabold">{r.w}</Badge>
              <div className="min-w-0">
                <p className="text-xs font-extrabold">{r.name}</p>
                <p className="mt-0.5 text-[11px] font-semibold leading-snug text-muted-foreground">{r.how}</p>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* pilot + safety */}
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Heart className="size-4 text-primary" /> {P(lang, "Пилот жолы", "Путь к пилоту", "Pilot yo'li")}
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2 text-xs font-semibold leading-snug">
            {[
              P(lang, "1. Asyl Miras (Шымкент) — 10 семьямен 4 апталық пилот: аптасына кесте + «алғашқы тәуелсіз сұрау» өлшемі", "1. Asyl Miras (Шымкент) — 4-недельный пилот с 10 семьями: еженедельный график + метрика «первый самостоятельный запрос»", "1. Asyl Miras (Shimkent) — 10 oila bilan 4 haftalik pilot: haftalik jadval + «birinchi mustaqil so'rov» o'lchovi"),
              P(lang, "2. Қалалық білім беру мекемелері — коррекциялық сабақ бөлмелері (AR-карта жиынтығы дайын)", "2. Городские школы — коррекционные кабинеты (набор AR-карт готов к печати)", "2. Shahar maktablari — tuzatish xonalari (AR-karta to'plami chop etishga tayyor)"),
              P(lang, "3. Smart City Accelerator — құрылымдық әрі қарай: Türkі өңірлеріне кеңейту", "3. Smart City Accelerator — дальнейшее масштабирование: тюркоязычные регионы", "3. Smart City Accelerator — keyingi kengayish: turkiy tilli hududlar"),
            ].map((p, i) => (
              <p key={i} className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-primary" /> {p}
              </p>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Baby className="size-4 text-primary" /> {P(lang, "Қауіпсіздік және этика", "Безопасность и этика", "Xavfsizlik va etika")}
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2 text-xs font-semibold leading-snug text-muted-foreground">
            {[
              P(lang, "Диагноз қоймайды, медициналық кеңес бермейді — тек қарым-қатынас арнасы", "Не ставит диагнозов и не даёт медицинских рекомендаций — только канал общения", "Tashxis qo'ymaydi va tibbiy tavsiya bermaydi — faqat kommunikatsiya kanali"),
              P(lang, "Деректер құрылғыда қалады (SQLite); демода — тек тесттік деректер", "Данные остаются на устройстве (SQLite); в демо — только тестовые данные", "Ma'lumotlar qurilmada qoladi (SQLite); demoda — faqat test ma'lumotlari"),
              P(lang, "Ашық лицензиялар: ARASAAC (CC BY-NC-ND), Piper (MIT), MMS (Meta, ашық)", "Открытые лицензии: ARASAAC (CC BY-NC-ND), Piper (MIT), MMS (Meta, открытая)", "Ochiq litsenziyalar: ARASAAC (CC BY-NC-ND), Piper (MIT), MMS (Meta, ochiq)"),
            ].map((p, i) => (
              <p key={i} className="flex items-start gap-2">
                <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-primary" /> {p}
              </p>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* links */}
      <Card className="mt-4">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Languages className="size-4 text-primary" /> {P(lang, "Сілтемелер (барлығы тірі)", "Ссылки (все живые)", "Havolalar (barchasi jonli)")}
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2 text-xs font-semibold sm:grid-cols-2">
          {[
            [P(lang, "Қолданба (негізгі деплой)", "Приложение (основной деплой)", "Ilova (asosiy deploy)"), LINKS.app],
            [P(lang, "Қосымша деплой (Fly.io)", "Резервный деплой (Fly.io)", "Zaxira deploy (Fly.io)"), LINKS.fly],
            [P(lang, "Дауыс API (Render)", "Голосовой API (Render)", "Ovoz API (Render)"), LINKS.voiceApi],
            ["API Docs (Swagger)", "/api/docs"],
            [P(lang, "GitHub (MIT, ашық код)", "GitHub (MIT, open source)", "GitHub (MIT, ochiq kod)"), LINKS.github],
          ].map(([k, v]) => (
            <a
              key={v as string}
              href={v as string}
              target={String(v).startsWith("/") ? undefined : "_blank"}
              rel="noreferrer"
              className="flex items-center justify-between gap-2 rounded-xl border p-2.5 transition-colors hover:border-primary/40 hover:bg-primary/5"
            >
              <span>{k}</span>
              <span dir="ltr" className="truncate font-mono text-[10px] text-primary">{String(v).replace(/^https?:\/\//, "")}</span>
            </a>
          ))}
        </CardContent>
      </Card>

      {/* pitch deck overlay (13 slides, ?tab=judges&deck=1); key resets to slide 1 on each open */}
      <PitchDeck key={deckOpen ? "deck-open" : "deck-closed"} open={deckOpen} onClose={closeDeck} onDemo={goDemo} />
    </div>
  );
}
