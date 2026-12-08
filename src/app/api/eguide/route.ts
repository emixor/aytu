import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * GET /api/eguide — "Мемлекет көмегі" government assistance navigator.
 *
 * Informational content only (per hackathon rules: no advice, no claims):
 * explains services, lists documents, links to official eGov/Aleumet pages.
 * Content reviewed against public gov.kz / eGov descriptions of ПМПК, ИПРА
 * (individual rehabilitation plan), allowances and assistive devices.
 */

export interface EGuideService {
  id: string;
  titleKk: string;
  titleRu: string;
  titleUz: string;
  descKk: string;
  descRu: string;
  descUz: string;
  documents: { kk: string; ru: string }[];
  links: { label: string; url: string }[];
  category: "assessment" | "benefits" | "devices" | "education" | "support";
}

const SERVICES: EGuideService[] = [
  {
    id: "pmpk",
    category: "assessment",
    titleKk: "ПМПК (психологиялық-медициналық-педагогикалық комиссия)",
    titleRu: "ПМПК (психолого-медико-педагогическая комиссия)",
    titleUz: "PMPC komissiyasi",
    descKk:
      "Баланың білім беру қажеттіліктерін анықтайтын мемлекеттік комиссия. Қорытындысы арнайы білім беру бағдарламасы мен қолдау шараларын негіздейді.",
    descRu:
      "Государственная комиссия, определяющая особые образовательные потребности ребёнка. Заключение — основание для специальной образовательной программы и коррекционной поддержки.",
    descUz:
      "Bolanning maxsus ta'lim ehtiyojlarini aniqlaydigan davlat komissiyasi. Xulosa maxsus ta'lim dasturi va tuzatish yordamini asoslaydi.",
    documents: [
      { kk: "Ата-ананың құжаты (жеке куәлік)", ru: "Удостоверение личности родителя" },
      { kk: "Баланың туу туралы куәлігі", ru: "Свидетельство о рождении ребёнка" },
      { kk: "Дәрігердің бағыты немесе карточкасы", ru: "Направление или карта врача" },
      { kk: "Мектептен/балабақшадан сипаттама", ru: "Характеристика из школы/сада" },
    ],
    links: [
      { label: "egov.kz — ПМПК қызметі", url: "https://www.egov.kz" },
      { label: "Шымкент қаласы ПМПК", url: "https://shymkent.gov.kz" },
    ],
  },
  {
    id: "ipra",
    category: "devices",
    titleKk: "ИПРА — жеке оңалту жоспары",
    titleRu: "ИПРА — индивидуальная программа реабилитации",
    titleUz: "IPRA — individual reabilitatsiya dasturi",
    descKk:
      "Мүгедектікті анықтағаннан кейін жасалатын жеке жоспар: техникалық көмек құралдары (дәрігерлік, тіршілік құралдары), оңалту курстары, әлеуметтік қызметтер.",
    descRu:
      "Индивидуальный план после установления инвалидности: технические средства реабилитации, курсы реабилитации, социальные услуги.",
    descUz:
      "Nogironlik aniqlangandan keyin tuziladigan individual reja: reabilitatsiya vositalari, kurslar, ijtimoiy xizmatlar.",
    documents: [
      { kk: "Мүгедектік туралы анықтама", ru: "Справка об инвалидности" },
      { kk: "ИПРА құжаты (бөлімдері толтырылған)", ru: "Бланк ИПРА" },
      { kk: "ЖСН (ЖСҚ)", ru: "ИИН" },
    ],
    links: [{ label: "egov.kz — МСЭ/ИПРА", url: "https://www.egov.kz" }],
  },
  {
    id: "allowance",
    category: "benefits",
    titleKk: "Жәрдем ақы мен әлеуметтік жәрдем",
    titleRu: "Пособия и социальная помощь",
    titleUz: "Nafaqalar va ijtimoiy yordam",
    descKk:
      "Мүгедек баланы тәрбиелеуші отбасына: айлық жәрдем ақы, ТӘКӨТ (тәрбиелеуге және күтуге уақытша бейімделген компенсация), бірыңғай жәрдем.",
    descRu:
      "Семьям, воспитывающим ребёнка с инвалидностью: ежемесячное пособие, компенсация ухаживающему, единое пособие.",
    descUz:
      "Nogironlikka ega bolani tarbiyalovchi oilalarga: oylik nafaqa, parvarishlovchiga kompensatsiya.",
    documents: [
      { kk: "Баланың мүгедектігі туралы анықтама", ru: "Справка об инвалидности ребёнка" },
      { kk: "ЕКБУ (банк шоты)", ru: "ИБАН (счёт)" },
      { kk: "Ата-ана құжаттары", ru: "Документы родителей" },
    ],
    links: [{ label: "egov.kz — Әлеуметтік төлемдер", url: "https://www.egov.kz" }],
  },
  {
    id: "assistant",
    category: "education",
    titleKk: "Жеке көмекші (педагогикалық қолдау)",
    titleRu: "Индивидуальный помощник (педагогическая поддержка)",
    titleUz: "Individual yordamchi",
    descKk:
      "Арнайы білім қажеттіліктері бар балаға сабақта көмектесетін педагогикалық қызметкер. ПМПК қорытындысы бойынша бекітіледі.",
    descRu:
      "Педагогический работник, помогающий ребёнку с особыми образовательными потребностями на уроках. Назначается по заключению ПМПК.",
    descUz:
      "Maxsus ta'lim ehtiyoji bor bolaga darslarda yordam beradigan pedagog xodim.",
    documents: [
      { kk: "ПМПК қорытындысы", ru: "Заключение ПМПК" },
      { kk: "Мектептің өтініші", ru: "Заявление школы" },
    ],
    links: [{ label: "www.gov.kz — Білім беру", url: "https://www.gov.kz" }],
  },
  {
    id: "correction",
    category: "support",
    titleKk: "Логопедиялық кабинет / абилитация орталығы",
    titleRu: "Логопедический кабинет / центр абилитации",
    titleUz: "Logoped kabineti /abilitatsiya markazi",
    descKk:
      "Тегін мемлекеттік қызметтер: логопед, дефектолог, психолог. Шымкентте «Асыл Мирас» орталықтары және поликлиникалар жанындағы кабинеттер жұмыс істейді.",
    descRu:
      "Бесплатные государственные услуги: логопед, дефектолог, психолог. В Шымкенте — центры «Асыл Мирас» и кабинеты при поликлиниках.",
    descUz:
      "Bepul davlat xizmatlari: logoped, defektolog, psixolog. Shymkentda «Asyl Miras» markazlari.",
    documents: [
      { kk: "Баланың медициналық карточкасы", ru: "Медицинская карта ребёнка" },
      { kk: "Направление дәрігерден", ru: "Направление врача" },
    ],
    links: [{ label: "Shymkent — әлеуметтік қызметтер", url: "https://shymkent.gov.kz" }],
  },
];

export async function GET() {
  return NextResponse.json({
    ok: true,
    disclaimer: {
      kk: "Ақпараттық материал: ресми құқықтар мен талаптар gov.kz порталында тексеріліңіз",
      ru: "Информационный материал: официальные требования уточняйте на gov.kz",
      uz: "Ma'lumot uchun: rasmiy talablarni gov.kz da tekshiring",
    },
    services: SERVICES,
    total: SERVICES.length,
  });
}
