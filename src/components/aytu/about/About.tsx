"use client";

import { useAytu } from "@/lib/store";
import { t } from "@/lib/i18n";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  BookOpen,
  Github,
  Heart,
  Languages,
  Mic,
  QrCode,
  Scale,
  School,
  Smartphone,
  Users,
} from "lucide-react";

/**
 * About AYTU+ — mission, problem numbers (verified), technology,
 * attributions and pilot plan. Also serves as the "project card"
 * required by the Qoldau Hackathon submission rules.
 */
export function About() {
  const lang = useAytu((s) => s.lang);
  return (
    <div className="mx-auto w-full max-w-6xl flex-1 px-3 py-4 sm:px-4">
      <div className="mb-4">
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{t(lang, "aboutTitle")}</h1>
        <p className="mt-1 text-lg font-bold text-primary">
          {lang === "kk" ? "«Айту» — сөйлеу деген сөз. Әр бала сөйлей алады." : lang === "ru" ? "«Айту» — значит «говорить». Каждый ребёнок может говорить." : "«Aytu» — «gapirish» degani. Har bir bola gapira oladi."}
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* what */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <BookOpen className="size-4 text-primary" /> {t(lang, "aboutWhat")}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm font-semibold leading-relaxed text-muted-foreground">
            {lang === "kk"
              ? "AYTU+ — бірінші үштілді (қазақ/орыс/өзбек) ААС-коммуникатор: суреттерді түртіп, бала өз ойын дауыстап айтады. Пиктограммалар ARASAAC ашық кітапханасынан + қазақ мәдениетіне арналған арнайы суреттер (бауырсақ, бесбармақ, қымыз, мешіт)."
              : lang === "ru"
              ? "AYTU+ — первый триязычный (каз/рус/узб) ААС-коммуникатор: ребёнок нажимает пиктограммы, и фраза произносится вслух. Пиктограммы — открытая библиотека ARASAAC + авторские символы казахской культуры (баурсаки, бешбармак, кумыс, мечеть)."
              : "AYTU+ — birinchi uch tilli (qoz/rus/o'zb) AKK-kommunikator: bola piktolarni bosadi va gap ovoz bilan aytiladi. Piktogrammalar — ARASAAC ochiq kutubxonasi + qozoq madaniyati uchun maxsus belgilar."}
          </CardContent>
        </Card>

        {/* mission */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Heart className="size-4 text-primary" /> {t(lang, "aboutMission")}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm font-semibold leading-relaxed text-muted-foreground">
            {lang === "kk"
              ? "Шымкентте 8 992 мүгедектігі бар бала тұрады. Қазақстандағы АСА бала арасында 57,2% мүлдем сөйлемейді, ал нарықта бір де бір қазақ тіліндегі ААС-құрал жоқ (TD Snap, Cboard — тек орысшаға дейін). AYTU+ осы бос орынды толтырады."
              : lang === "ru"
              ? "В Шымкенте живут 8 992 ребёнка с инвалидностью. Среди казахстанских детей с РАС 57,2% не говорят вовсе, а на рынке нет ни одного ААС-инструмента на казахском языке (TD Snap, Cboard — максимум русский). AYTU+ закрывает эту пустоту."
              : "Shymkentda 8 992 nogironlikli bola yashaydi. Qozog'istondagi ASD bolalarning 57,2% umuman gapirmaydi, bozorda qozoq tilidagi bitta AKK vosita yo'q. AYTU+ shu bo'shliqni to'ldiradi."}
          </CardContent>
        </Card>

        {/* numbers */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Scale className="size-4 text-primary" /> {t(lang, "aboutNumbers")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="grid grid-cols-2 gap-3">
              <Num value="8 992" label={lang === "kk" ? "бала Шымкентте" : lang === "ru" ? "детей в Шымкенте" : "bola Shymkentda"} />
              <Num value="57,2%" label={lang === "kk" ? "АСА балалар сөйлемейді" : lang === "ru" ? "детей с РАС не говорят" : "ASD bolalar gapirmaydi"} />
              <Num value="≈3 000" label={lang === "kk" ? "логопед тапшылығы" : lang === "ru" ? "нехватка логопедов" : "logoped yetishmovchiligi"} />
              <Num value="0" label={lang === "kk" ? "қазақша ААС құралдары" : lang === "ru" ? "ААС-инструментов на казахском" : "qozoqcha AKK vositalar"} />
            </ul>
            <p className="mt-3 text-[11px] font-semibold text-muted-foreground">
              Дереккөздер / Источники: gov.kz (Қаз 2026), BMC Public Health 2025 (390 ата-ана), khabar.kz, TD Snap & Cboard нарық шолуы
            </p>
          </CardContent>
        </Card>

        {/* tech */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Mic className="size-4 text-primary" /> {t(lang, "aboutTech")}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2.5 text-sm font-semibold">
            <TechRow icon={<Languages className="size-4 text-primary" />} text="Piper TTS: kk_KZ-issai-high (ISSAI) + ru_RU irina/denis — офлайн, лицензия ISSAI/piper-voices" />
            <TechRow icon={<Languages className="size-4 text-primary" />} text="Meta MMS uzb (ONNX) — узбекский офлайн, CC-BY-NC-4.0; латиница → кириллица автоматически" />
            <TechRow icon={<Smartphone className="size-4 text-primary" />} text="Web Speech API — голоса устройства (Android: kk-KZ, ru-RU, uz-UZ)" />
            <TechRow icon={<QrCode className="size-4 text-primary" />} text="AR-карточки: печать A6 + QR, скан → озвучка; Next.js 16 PWA, Prisma SQLite, локальные данные ребёнка" />
          </CardContent>
        </Card>

        {/* pilot */}
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <School className="size-4 text-primary" /> Путь к пилоту
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm font-semibold sm:grid-cols-3">
            <div className="rounded-xl border p-3">
              <Badge className="mb-1.5">1</Badge>
              <p>
                Asyl Miras Шымкент + Альянс родителей детей с аутизмом: 10 семей, 4 недели,
                пополнение словаря по реальным запросам
              </p>
            </div>
            <div className="rounded-xl border p-3">
              <Badge className="mb-1.5">2</Badge>
              <p>Astana Hub / Shymkent Hub Smart City Accelerator + Startup Orda: узбекский голос, 220+ коррекционных кабинетов</p>
            </div>
            <div className="rounded-xl border p-3">
              <Badge className="mb-1.5">3</Badge>
              <p>B2B: лицензии специальным школам и центрам; благотворительные AR-паки (Kaspi ESG); Турция — тюркоязычный стандарт</p>
            </div>
          </CardContent>
        </Card>

        {/* open source + attribution */}
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Github className="size-4 text-primary" /> {t(lang, "aboutOpenSource")}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 text-sm font-semibold text-muted-foreground">
            <p className="flex items-center gap-2">
              <Users className="size-4 text-primary" />
              Код открыт (MIT): communicator, TTS-сервис, скрипты загрузки голосов и пиктограмм.
              Семьям — бесплатно, навсегда.
            </p>
            <p>
              Пиктограммы: <a className="underline underline-offset-2 hover:text-foreground" href="https://arasaac.org" target="_blank" rel="noreferrer">ARASAAC</a> (CC BY-NC-ND) ·
              Казахские голоса: ISSAI / rhasspy piper-voices · Узбекский голос: Meta MMS (CC-BY-NC-4.0) ·
              Авторские культурные символы: AYTU+ (CC BY)
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Num({ value, label }: { value: string; label: string }) {
  return (
    <li className="rounded-xl bg-muted/50 p-3">
      <p className="text-2xl font-black text-primary">{value}</p>
      <p className="text-xs font-bold text-muted-foreground">{label}</p>
    </li>
  );
}

function TechRow({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <p className="flex items-start gap-2 leading-snug">
      <span className="mt-0.5 shrink-0">{icon}</span>
      <span className="text-muted-foreground">{text}</span>
    </p>
  );
}
