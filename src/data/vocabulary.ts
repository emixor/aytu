/**
 * AYTU+ core vocabulary — trilingual (Kazakh / Russian / Uzbek)
 *
 * Design principles:
 *  - Category color coding follows the Fitzgerald key (AAC standard):
 *    core=yellow, actions=orange, food=green, emotions=pink, family=purple,
 *    places=slate, questions=white, body=red, time=zinc, social=teal, things=cyan
 *  - `speak*` fields hold natural spoken forms (1st person for verbs) so that
 *    symbol sequences compose into grammatical SOV phrases:
 *    [Мен][су][ішемін] -> "Мен су ішемін" (kk), [Я][воду][пью] -> "Я воду пью" (ru),
 *    [Men][suv][ichaman] -> "Men suv ichaman" (uz)
 *  - Cultural symbols (baursak, beshbarmak, kumys, mosque...) are AYTU-original
 *    generated artwork; the rest are ARASAAC pictograms (CC BY-NC-ND).
 */

export interface VocabEntry {
  key: string;
  category: CategoryKey;
  labelKk: string;
  labelRu: string;
  labelUz: string;
  speakKk: string;
  speakRu: string;
  speakUz: string;
  /** ARASAAC search term (en) — downloads pictogram */
  arasaacSearch?: string;
  /** preferred ARASAAC pictogram id (optional, overrides search) */
  arasaacId?: number;
  /** generate AYTU-original artwork with this prompt */
  generate?: string;
  isQuick?: boolean;
  sortOrder?: number;
}

export type CategoryKey =
  | "core"
  | "actions"
  | "food"
  | "emotions"
  | "family"
  | "places"
  | "questions"
  | "body"
  | "time"
  | "social"
  | "things";

export interface CategoryDef {
  key: CategoryKey;
  labelKk: string;
  labelRu: string;
  labelUz: string;
  labelEn: string;
  /** tailwind-ish hex used by the UI for tiles/borders */
  color: string;
  softColor: string;
  icon: string;
}

export const CATEGORIES: CategoryDef[] = [
  { key: "core", labelKk: "Негізгі", labelRu: "Главное", labelUz: "Asosiy", labelEn: "Core", color: "#EAB308", softColor: "#FEF9C3", icon: "star" },
  { key: "food", labelKk: "Тамақ", labelRu: "Еда", labelUz: "Ovqat", labelEn: "Food", color: "#22C55E", softColor: "#DCFCE7", icon: "apple" },
  { key: "actions", labelKk: "Іс-әрекет", labelRu: "Действия", labelUz: "Harakat", labelEn: "Actions", color: "#F97316", softColor: "#FFEDD5", icon: "zap" },
  { key: "emotions", labelKk: "Көңіл-күй", labelRu: "Эмоции", labelUz: "His-tuyg'ular", labelEn: "Emotions", color: "#EC4899", softColor: "#FCE7F3", icon: "heart" },
  { key: "family", labelKk: "Отбасы", labelRu: "Семья", labelUz: "Oila", labelEn: "Family", color: "#A855F7", softColor: "#F3E8FF", icon: "users" },
  { key: "places", labelKk: "Жерлер", labelRu: "Места", labelUz: "Joylar", labelEn: "Places", color: "#64748B", softColor: "#E2E8F0", icon: "map-pin" },
  { key: "questions", labelKk: "Сұрақтар", labelRu: "Вопросы", labelUz: "Savollar", labelEn: "Questions", color: "#71717A", softColor: "#F4F4F5", icon: "help-circle" },
  { key: "body", labelKk: "Дене", labelRu: "Тело", labelUz: "Tana", labelEn: "Body", color: "#EF4444", softColor: "#FEE2E2", icon: "activity" },
  { key: "time", labelKk: "Уақыт", labelRu: "Время", labelUz: "Vaqt", labelEn: "Time", color: "#52525B", softColor: "#E4E4E7", icon: "clock" },
  { key: "social", labelKk: "Қарым-қатынас", labelRu: "Общение", labelUz: "Muloqot", labelEn: "Social", color: "#14B8A6", softColor: "#CCFBF1", icon: "message-circle" },
  { key: "things", labelKk: "Заттар", labelRu: "Вещи", labelUz: "Narsalar", labelEn: "Things", color: "#06B6D4", softColor: "#CFFAFE", icon: "package" },
];

export const CATEGORY_MAP: Record<CategoryKey, CategoryDef> = Object.fromEntries(
  CATEGORIES.map((c) => [c.key, c])
) as Record<CategoryKey, CategoryDef>;

// ---------------------------------------------------------------------------
// Symbols
// ---------------------------------------------------------------------------

export const VOCABULARY: VocabEntry[] = [
  // ----- core -----
  { key: "i", category: "core", labelKk: "Мен", labelRu: "Я", labelUz: "Men", speakKk: "мен", speakRu: "я", speakUz: "men", arasaacSearch: "I", sortOrder: 1 },
  { key: "you", category: "core", labelKk: "Сен", labelRu: "Ты", labelUz: "Sen", speakKk: "сен", speakRu: "ты", speakUz: "sen", arasaacSearch: "you", sortOrder: 2 },
  { key: "we", category: "core", labelKk: "Біз", labelRu: "Мы", labelUz: "Biz", speakKk: "біз", speakRu: "мы", speakUz: "biz", arasaacSearch: "we", sortOrder: 3 },
  { key: "want", category: "core", labelKk: "Қалаймын", labelRu: "Хочу", labelUz: "Xohlayman", speakKk: "қалаймын", speakRu: "хочу", speakUz: "xohlayman", arasaacSearch: "want", sortOrder: 4 },
  { key: "need", category: "core", labelKk: "Керек", labelRu: "Нужно", labelUz: "Kerak", speakKk: "керек", speakRu: "нужно", speakUz: "kerak", arasaacSearch: "need", sortOrder: 5 },
  { key: "not-want", category: "core", labelKk: "Қаламаймын", labelRu: "Не хочу", labelUz: "Xohlamayman", speakKk: "қаламаймын", speakRu: "не хочу", speakUz: "xohlamayman", arasaacSearch: "do not want", sortOrder: 6 },
  { key: "more", category: "core", labelKk: "Тағы", labelRu: "Ещё", labelUz: "Yana", speakKk: "тағы", speakRu: "ещё", speakUz: "yana", arasaacSearch: "more", sortOrder: 7 },
  { key: "finished", category: "core", labelKk: "Бітті", labelRu: "Всё", labelUz: "Bo'ldi", speakKk: "бітті", speakRu: "всё", speakUz: "bo'ldi", arasaacSearch: "finished", sortOrder: 8 },
  { key: "help", category: "core", labelKk: "Көмек", labelRu: "Помоги", labelUz: "Yordam", speakKk: "көмек", speakRu: "помоги", speakUz: "yordam", arasaacSearch: "help", isQuick: true, sortOrder: 9 },
  { key: "yes", category: "core", labelKk: "Иә", labelRu: "Да", labelUz: "Ha", speakKk: "иә", speakRu: "да", speakUz: "ha", arasaacSearch: "yes", isQuick: true, sortOrder: 10 },
  { key: "no", category: "core", labelKk: "Жоқ", labelRu: "Нет", labelUz: "Yo'q", speakKk: "жоқ", speakRu: "нет", speakUz: "yo'q", arasaacSearch: "no", isQuick: true, sortOrder: 11 },
  { key: "please", category: "core", labelKk: "Өтінемін", labelRu: "Пожалуйста", labelUz: "Iltimos", speakKk: "өтінемін", speakRu: "пожалуйста", speakUz: "iltimos", arasaacSearch: "please", sortOrder: 12 },
  { key: "thank-you", category: "core", labelKk: "Рахмет", labelRu: "Спасибо", labelUz: "Rahmat", speakKk: "рахмет", speakRu: "спасибо", speakUz: "rahmat", arasaacSearch: "thank you", isQuick: true, sortOrder: 13 },
  { key: "wait", category: "core", labelKk: "Күте тұр", labelRu: "Подожди", labelUz: "Kut", speakKk: "күте тұр", speakRu: "подожди", speakUz: "kut", arasaacSearch: "wait", sortOrder: 14 },
  { key: "give", category: "core", labelKk: "Бер", labelRu: "Дай", labelUz: "Ber", speakKk: "бер", speakRu: "дай", speakUz: "ber", arasaacSearch: "give", sortOrder: 15 },
  { key: "look", category: "core", labelKk: "Қара", labelRu: "Смотри", labelUz: "Qara", speakKk: "қара", speakRu: "смотри", speakUz: "qara", arasaacSearch: "look", sortOrder: 16 },

  // ----- food -----
  { key: "water", category: "food", labelKk: "Су", labelRu: "Вода", labelUz: "Suv", speakKk: "су", speakRu: "воду", speakUz: "suv", arasaacSearch: "water", isQuick: true, sortOrder: 1 },
  { key: "bread", category: "food", labelKk: "Нан", labelRu: "Хлеб", labelUz: "Non", speakKk: "нан", speakRu: "хлеб", speakUz: "non", arasaacSearch: "bread", sortOrder: 2 },
  { key: "baursak", category: "food", labelKk: "Бауырсақ", labelRu: "Баурсак", labelUz: "Baursak", speakKk: "бауырсақ", speakRu: "баурсак", speakUz: "baursak", generate: "pile of golden fried Kazakh baursak dough puffs on a small plate", sortOrder: 3 },
  { key: "tandoor-naan", category: "food", labelKk: "Тандыр нан", labelRu: "Тандыр-нан", labelUz: "Tandir non", speakKk: "тандыр нан", speakRu: "тандыр нан", speakUz: "tandir non", generate: "round Uzbek tandoor bread naan with stamped pattern, golden crust", sortOrder: 4 },
  { key: "tea", category: "food", labelKk: "Шай", labelRu: "Чай", labelUz: "Choy", speakKk: "шай", speakRu: "чай", speakUz: "choy", arasaacSearch: "tea cup", sortOrder: 5 },
  { key: "milk", category: "food", labelKk: "Сүт", labelRu: "Молоко", labelUz: "Sut", speakKk: "сүт", speakRu: "молоко", speakUz: "sut", arasaacSearch: "milk", sortOrder: 6 },
  { key: "juice", category: "food", labelKk: "Шырын", labelRu: "Сок", labelUz: "Sharbat", speakKk: "шырын", speakRu: "сок", speakUz: "sharbat", arasaacSearch: "juice", sortOrder: 7 },
  { key: "kumys", category: "food", labelKk: "Қымыз", labelRu: "Кумыс", labelUz: "Qimiz", speakKk: "қымыз", speakRu: "кумыс", speakUz: "qimiz", generate: "traditional Kazakh bowl of kumys fermented mare milk, wooden cup", sortOrder: 8 },
  { key: "meat", category: "food", labelKk: "Ет", labelRu: "Мясо", labelUz: "Go'sht", speakKk: "ет", speakRu: "мясо", speakUz: "go'sht", arasaacSearch: "meat", sortOrder: 9 },
  { key: "beshbarmak", category: "food", labelKk: "Бесбармақ", labelRu: "Бешбармак", labelUz: "Beshbarmak", speakKk: "бесбармақ", speakRu: "бешбармак", speakUz: "beshbarmak", generate: "Kazakh beshbarmak dish with boiled noodles, meat and onion on a large plate", sortOrder: 10 },
  { key: "apple", category: "food", labelKk: "Алма", labelRu: "Яблоко", labelUz: "Olma", speakKk: "алма", speakRu: "яблоко", speakUz: "olma", arasaacSearch: "apple", sortOrder: 11 },
  { key: "candy", category: "food", labelKk: "Кәмпіт", labelRu: "Конфета", labelUz: "Konfet", speakKk: "кәмпіт", speakRu: "конфета", speakUz: "konfet", arasaacSearch: "candy", sortOrder: 12 },
  { key: "soup", category: "food", labelKk: "Сорпа", labelRu: "Суп", labelUz: "Sho'rva", speakKk: "сорпа", speakRu: "суп", speakUz: "sho'rva", arasaacSearch: "soup", sortOrder: 13 },
  { key: "rice", category: "food", labelKk: "Күріш", labelRu: "Рис", labelUz: "Guruch", speakKk: "күріш", speakRu: "рис", speakUz: "guruch", arasaacSearch: "rice", sortOrder: 14 },
  { key: "ice-cream", category: "food", labelKk: "Балмұздақ", labelRu: "Мороженое", labelUz: "Muzqaymoq", speakKk: "балмұздақ", speakRu: "мороженое", speakUz: "muzqaymoq", arasaacSearch: "ice cream", sortOrder: 15 },
  { key: "banana", category: "food", labelKk: "Банан", labelRu: "Банан", labelUz: "Banan", speakKk: "банан", speakRu: "банан", speakUz: "banan", arasaacSearch: "banana", sortOrder: 16 },
  { key: "egg", category: "food", labelKk: "Жұмыртқа", labelRu: "Яйцо", labelUz: "Tuxum", speakKk: "жұмыртқа", speakRu: "яйцо", speakUz: "tuxum", arasaacSearch: "egg", sortOrder: 17 },
  { key: "cheese", category: "food", labelKk: "Ірімшік", labelRu: "Сыр", labelUz: "Pishloq", speakKk: "ірімшік", speakRu: "сыр", speakUz: "pishloq", arasaacSearch: "cheese", sortOrder: 18 },

  // ----- actions -----
  { key: "eat", category: "actions", labelKk: "Жеймін", labelRu: "Ем", labelUz: "Yeyman", speakKk: "жеймін", speakRu: "ем", speakUz: "yeyman", arasaacSearch: "eat", sortOrder: 1 },
  { key: "drink", category: "actions", labelKk: "Ішемін", labelRu: "Пью", labelUz: "Ichaman", speakKk: "ішемін", speakRu: "пью", speakUz: "ichaman", arasaacSearch: "drink", sortOrder: 2 },
  { key: "play", category: "actions", labelKk: "Ойнаймын", labelRu: "Играю", labelUz: "O'ynayman", speakKk: "ойнаймын", speakRu: "играю", speakUz: "o'ynayman", arasaacSearch: "play", sortOrder: 3 },
  { key: "sleep", category: "actions", labelKk: "Ұйықтаймын", labelRu: "Сплю", labelUz: "Uxlayman", speakKk: "ұйықтаймын", speakRu: "сплю", speakUz: "uxlayman", arasaacSearch: "sleep", sortOrder: 4 },
  { key: "go", category: "actions", labelKk: "Барамын", labelRu: "Иду", labelUz: "Boraman", speakKk: "барамын", speakRu: "иду", speakUz: "boraman", arasaacSearch: "go walk", sortOrder: 5 },
  { key: "sit", category: "actions", labelKk: "Отырамын", labelRu: "Сижу", labelUz: "O'tiraman", speakKk: "отырамын", speakRu: "сижу", speakUz: "o'tiraman", arasaacSearch: "sit down", sortOrder: 6 },
  { key: "stand", category: "actions", labelKk: "Тұрамын", labelRu: "Встаю", labelUz: "Turaman", speakKk: "тұрамын", speakRu: "встаю", speakUz: "turaman", arasaacSearch: "stand up", sortOrder: 7 },
  { key: "wash-hands", category: "actions", labelKk: "Қол жуамын", labelRu: "Мою руки", labelUz: "Qo'l yuvaman", speakKk: "қол жуамын", speakRu: "мою руки", speakUz: "qo'l yuvaman", arasaacSearch: "wash hands", sortOrder: 8 },
  { key: "dress", category: "actions", labelKk: "Киінемін", labelRu: "Одеваюсь", labelUz: "Kiyinaman", speakKk: "киінемін", speakRu: "одеваюсь", speakUz: "kiyinaman", arasaacSearch: "get dressed", sortOrder: 9 },
  { key: "watch", category: "actions", labelKk: "Қараймын", labelRu: "Смотрю", labelUz: "Ko'raman", speakKk: "қараймын", speakRu: "смотрю", speakUz: "ko'raman", arasaacSearch: "watch tv", sortOrder: 10 },
  { key: "listen", category: "actions", labelKk: "Тыңдаймын", labelRu: "Слушаю", labelUz: "Tinglayman", speakKk: "тыңдаймын", speakRu: "слушаю", speakUz: "tinglayman", arasaacSearch: "listen", sortOrder: 11 },
  { key: "read", category: "actions", labelKk: "Оқимын", labelRu: "Читаю", labelUz: "O'qiyman", speakKk: "оқимын", speakRu: "читаю", speakUz: "o'qiyman", arasaacSearch: "read book", sortOrder: 12 },
  { key: "write", category: "actions", labelKk: "Жазамын", labelRu: "Пишу", labelUz: "Yozaman", speakKk: "жазамын", speakRu: "пишу", speakUz: "yozaman", arasaacSearch: "write", sortOrder: 13 },
  { key: "draw", category: "actions", labelKk: "Сурет саламын", labelRu: "Рисую", labelUz: "Rasm chizaman", speakKk: "сурет саламын", speakRu: "рисую", speakUz: "rasm chizaman", arasaacSearch: "draw paint", sortOrder: 14 },

  // ----- emotions -----
  { key: "happy", category: "emotions", labelKk: "Қуанышты", labelRu: "Радостный", labelUz: "Xursand", speakKk: "мен қуаныштымын", speakRu: "я рад", speakUz: "men xursandman", arasaacSearch: "happy", sortOrder: 1 },
  { key: "sad", category: "emotions", labelKk: "Мұңлы", labelRu: "Грустный", labelUz: "G'amgin", speakKk: "мен мұңлымын", speakRu: "мне грустно", speakUz: "men g'amginman", arasaacSearch: "sad", sortOrder: 2 },
  { key: "angry", category: "emotions", labelKk: "Ашулы", labelRu: "Злой", labelUz: "G'azablangan", speakKk: "мен ашулымын", speakRu: "я злой", speakUz: "men g'azablanganman", arasaacSearch: "angry", sortOrder: 3 },
  { key: "scared", category: "emotions", labelKk: "Қорқамын", labelRu: "Страшно", labelUz: "Qo'rqaman", speakKk: "мен қорқамын", speakRu: "мне страшно", speakUz: "men qo'rqaman", arasaacSearch: "scared", sortOrder: 4 },
  { key: "tired", category: "emotions", labelKk: "Шаршадым", labelRu: "Устал", labelUz: "Charchadim", speakKk: "шаршадым", speakRu: "я устал", speakUz: "charchadim", arasaacSearch: "tired", sortOrder: 5 },
  { key: "love", category: "emotions", labelKk: "Жақсы көремін", labelRu: "Люблю", labelUz: "Sevaman", speakKk: "жақсы көремін", speakRu: "люблю", speakUz: "sevaman", arasaacSearch: "love", sortOrder: 6 },
  { key: "surprised", category: "emotions", labelKk: "Таң қалдым", labelRu: "Удивлён", labelUz: "Hayronman", speakKk: "таң қалдым", speakRu: "я удивлён", speakUz: "hayronman", arasaacSearch: "surprised", sortOrder: 7 },
  { key: "feel-bad", category: "emotions", labelKk: "Нашар", labelRu: "Плохо", labelUz: "Yomon", speakKk: "мен нашар тұрмын", speakRu: "мне плохо", speakUz: "o'zimni yomon his qilaman", arasaacSearch: "feel sick", sortOrder: 8 },

  // ----- family -----
  { key: "mother", category: "family", labelKk: "Ана", labelRu: "Мама", labelUz: "Ona", speakKk: "ана", speakRu: "мама", speakUz: "ona", arasaacSearch: "mother", sortOrder: 1 },
  { key: "father", category: "family", labelKk: "Әке", labelRu: "Папа", labelUz: "Dada", speakKk: "әке", speakRu: "папа", speakUz: "dada", arasaacSearch: "father", sortOrder: 2 },
  { key: "grandmother", category: "family", labelKk: "Әже", labelRu: "Бабушка", labelUz: "Buvi", speakKk: "әже", speakRu: "бабушка", speakUz: "buvi", arasaacSearch: "grandmother", sortOrder: 3 },
  { key: "grandfather", category: "family", labelKk: "Ата", labelRu: "Дедушка", labelUz: "Bobo", speakKk: "ата", speakRu: "дедушка", speakUz: "bobo", arasaacSearch: "grandfather", sortOrder: 4 },
  { key: "sister", category: "family", labelKk: "Әпке", labelRu: "Сестра", labelUz: "Opa", speakKk: "әпке", speakRu: "сестра", speakUz: "opa", arasaacSearch: "sister", sortOrder: 5 },
  { key: "brother", category: "family", labelKk: "Аға", labelRu: "Брат", labelUz: "Aka", speakKk: "аға", speakRu: "брат", speakUz: "aka", arasaacSearch: "brother", sortOrder: 6 },
  { key: "friend", category: "family", labelKk: "Дос", labelRu: "Друг", labelUz: "Do'st", speakKk: "дос", speakRu: "друг", speakUz: "do'st", arasaacSearch: "friend", sortOrder: 7 },

  // ----- places -----
  { key: "home", category: "places", labelKk: "Үй", labelRu: "Дом", labelUz: "Uy", speakKk: "үйге", speakRu: "домой", speakUz: "uyga", arasaacSearch: "home house", sortOrder: 1 },
  { key: "school", category: "places", labelKk: "Мектеп", labelRu: "Школа", labelUz: "Maktab", speakKk: "мектепке", speakRu: "в школу", speakUz: "maktabga", arasaacSearch: "school", sortOrder: 2 },
  { key: "outside", category: "places", labelKk: "Сыртқа", labelRu: "На улицу", labelUz: "Tashqariga", speakKk: "сыртқа", speakRu: "на улицу", speakUz: "tashqariga", arasaacSearch: "outside", sortOrder: 3 },
  { key: "doctor", category: "places", labelKk: "Дәрігер", labelRu: "Врач", labelUz: "Shifokor", speakKk: "дәрігерге", speakRu: "к врачу", speakUz: "shifokorga", arasaacSearch: "doctor", sortOrder: 4 },
  { key: "shop", category: "places", labelKk: "Дүкен", labelRu: "Магазин", labelUz: "Do'kon", speakKk: "дүкенге", speakRu: "в магазин", speakUz: "do'konga", arasaacSearch: "shop", sortOrder: 5 },
  { key: "mosque", category: "places", labelKk: "Мешіт", labelRu: "Мечеть", labelUz: "Masjid", speakKk: "мешітке", speakRu: "в мечеть", speakUz: "masjidga", generate: "beautiful mosque with dome and minarets, friendly cartoon style", sortOrder: 6 },
  { key: "grandma-house", category: "places", labelKk: "Әже үйі", labelRu: "К бабушке", labelUz: "Buviga", speakKk: "әже үйіне", speakRu: "к бабушке", speakUz: "buvining uyiga", arasaacSearch: "grandma house", sortOrder: 7 },
  { key: "playground", category: "places", labelKk: "Алаң", labelRu: "Площадка", labelUz: "Maydoncha", speakKk: "алаңға", speakRu: "на площадку", speakUz: "maydonchaga", arasaacSearch: "playground", sortOrder: 8 },
  { key: "toilet", category: "places", labelKk: "Дәретхана", labelRu: "Туалет", labelUz: "Hojatxona", speakKk: "дәретханаға", speakRu: "в туалет", speakUz: "hojatxonaga", arasaacSearch: "toilet bathroom", isQuick: true, sortOrder: 9 },
  { key: "car", category: "places", labelKk: "Машина", labelRu: "Машина", labelUz: "Mashina", speakKk: "машинамен", speakRu: "на машине", speakUz: "mashinada", arasaacSearch: "car", sortOrder: 10 },

  // ----- questions -----
  { key: "what", category: "questions", labelKk: "Не?", labelRu: "Что?", labelUz: "Nima?", speakKk: "не", speakRu: "что", speakUz: "nima", arasaacSearch: "what question", sortOrder: 1 },
  { key: "where", category: "questions", labelKk: "Қайда?", labelRu: "Где?", labelUz: "Qayerda?", speakKk: "қайда", speakRu: "где", speakUz: "qayerda", arasaacSearch: "where", sortOrder: 2 },
  { key: "who", category: "questions", labelKk: "Кім?", labelRu: "Кто?", labelUz: "Kim?", speakKk: "кім", speakRu: "кто", speakUz: "kim", arasaacSearch: "who", sortOrder: 3 },
  { key: "when", category: "questions", labelKk: "Қашан?", labelRu: "Когда?", labelUz: "Qachon?", speakKk: "қашан", speakRu: "когда", speakUz: "qachon", arasaacSearch: "when clock question", sortOrder: 4 },
  { key: "why", category: "questions", labelKk: "Неге?", labelRu: "Почему?", labelUz: "Nega?", speakKk: "неге", speakRu: "почему", speakUz: "nega", arasaacSearch: "why question", sortOrder: 5 },
  { key: "how", category: "questions", labelKk: "Қалай?", labelRu: "Как?", labelUz: "Qanday?", speakKk: "қалай", speakRu: "как", speakUz: "qanday", arasaacSearch: "how question", sortOrder: 6 },

  // ----- body -----
  { key: "head", category: "body", labelKk: "Бас", labelRu: "Голова", labelUz: "Bosh", speakKk: "басым", speakRu: "голова", speakUz: "boshim", arasaacSearch: "head", sortOrder: 1 },
  { key: "tummy", category: "body", labelKk: "Іш", labelRu: "Живот", labelUz: "Qorin", speakKk: "ішім", speakRu: "живот", speakUz: "qorinim", arasaacSearch: "stomach", sortOrder: 2 },
  { key: "throat", category: "body", labelKk: "Тамақ", labelRu: "Горло", labelUz: "Tomoq", speakKk: "тамағым", speakRu: "горло", speakUz: "tomoqim", arasaacSearch: "throat", sortOrder: 3 },
  { key: "hand", category: "body", labelKk: "Қол", labelRu: "Рука", labelUz: "Qo'l", speakKk: "қолым", speakRu: "рука", speakUz: "qo'lim", arasaacSearch: "hand", sortOrder: 4 },
  { key: "foot", category: "body", labelKk: "Аяқ", labelRu: "Нога", labelUz: "Oyoq", speakKk: "ағым", speakRu: "нога", speakUz: "oyog'im", arasaacSearch: "foot", sortOrder: 5 },
  { key: "hurt", category: "body", labelKk: "Ауырады", labelRu: "Болит", labelUz: "Og'riyapti", speakKk: "ауырады", speakRu: "болит", speakUz: "og'riyapti", arasaacSearch: "pain hurt", isQuick: true, sortOrder: 6 },

  // ----- time -----
  { key: "now", category: "time", labelKk: "Қазір", labelRu: "Сейчас", labelUz: "Hozir", speakKk: "қазір", speakRu: "сейчас", speakUz: "hozir", arasaacSearch: "now", sortOrder: 1 },
  { key: "today", category: "time", labelKk: "Бүгін", labelRu: "Сегодня", labelUz: "Bugun", speakKk: "бүгін", speakRu: "сегодня", speakUz: "bugun", arasaacSearch: "today calendar", sortOrder: 2 },
  { key: "tomorrow", category: "time", labelKk: "Ертең", labelRu: "Завтра", labelUz: "Ertaga", speakKk: "ертең", speakRu: "завтра", speakUz: "ertaga", arasaacSearch: "tomorrow", sortOrder: 3 },
  { key: "morning", category: "time", labelKk: "Таңертең", labelRu: "Утро", labelUz: "Ertalab", speakKk: "таңертең", speakRu: "утром", speakUz: "ertalab", arasaacSearch: "morning", sortOrder: 4 },
  { key: "evening", category: "time", labelKk: "Кешке", labelRu: "Вечер", labelUz: "Kechqurun", speakKk: "кешке", speakRu: "вечером", speakUz: "kechqurun", arasaacSearch: "evening night", sortOrder: 5 },
  { key: "later", category: "time", labelKk: "Кейін", labelRu: "Потом", labelUz: "Keyin", speakKk: "кейін", speakRu: "потом", speakUz: "keyin", arasaacSearch: "later", sortOrder: 6 },

  // ----- social -----
  { key: "hello", category: "social", labelKk: "Сәлем", labelRu: "Привет", labelUz: "Salom", speakKk: "сәлем", speakRu: "привет", speakUz: "salom", arasaacSearch: "hello", isQuick: true, sortOrder: 1 },
  { key: "goodbye", category: "social", labelKk: "Сау бол", labelRu: "До свидания", labelUz: "Xayr", speakKk: "сау бол", speakRu: "до свидания", speakUz: "xayr", arasaacSearch: "goodbye", sortOrder: 2 },
  { key: "sorry", category: "social", labelKk: "Кешір", labelRu: "Извини", labelUz: "Kechir", speakKk: "кешір", speakRu: "извини", speakUz: "kechir", arasaacSearch: "sorry", sortOrder: 3 },
  { key: "good", category: "social", labelKk: "Жақсы", labelRu: "Хорошо", labelUz: "Yaxshi", speakKk: "жақсы", speakRu: "хорошо", speakUz: "yaxshi", arasaacSearch: "good", sortOrder: 4 },
  { key: "love-you", category: "social", labelKk: "Сені сүйемін", labelRu: "Люблю тебя", labelUz: "Seni sevaman", speakKk: "мен сені сүйемін", speakRu: "я тебя люблю", speakUz: "men seni sevaman", arasaacSearch: "i love you", isQuick: true, sortOrder: 5 },

  // ----- things -----
  { key: "toy", category: "things", labelKk: "Ойыншық", labelRu: "Игрушка", labelUz: "O'yinchoq", speakKk: "ойыншық", speakRu: "игрушка", speakUz: "o'yinchoq", arasaacSearch: "toy", sortOrder: 1 },
  { key: "ball", category: "things", labelKk: "Доп", labelRu: "Мяч", labelUz: "To'p", speakKk: "доп", speakRu: "мяч", speakUz: "to'p", arasaacSearch: "ball", sortOrder: 2 },
  { key: "phone", category: "things", labelKk: "Телефон", labelRu: "Телефон", labelUz: "Telefon", speakKk: "телефон", speakRu: "телефон", speakUz: "telefon", arasaacSearch: "phone", sortOrder: 3 },
  { key: "tv", category: "things", labelKk: "Телевизор", labelRu: "Телевизор", labelUz: "Televizor", speakKk: "телевизор", speakRu: "телевизор", speakUz: "televizor", arasaacSearch: "television", sortOrder: 4 },
  { key: "book", category: "things", labelKk: "Кітап", labelRu: "Книга", labelUz: "Kitob", speakKk: "кітап", speakRu: "книга", speakUz: "kitob", arasaacSearch: "book", sortOrder: 5 },
  { key: "music", category: "things", labelKk: "Ән", labelRu: "Музыка", labelUz: "Musiqa", speakKk: "ән", speakRu: "музыка", speakUz: "musiqa", arasaacSearch: "music", sortOrder: 6 },
  { key: "blanket", category: "things", labelKk: "Көрпе", labelRu: "Одеяло", labelUz: "Ko'rpa", speakKk: "көрпе", speakRu: "одеяло", speakUz: "ko'rpa", arasaacSearch: "blanket", sortOrder: 7 },
  { key: "shoes", category: "things", labelKk: "Аяқ киім", labelRu: "Обувь", labelUz: "Oyoq kiyim", speakKk: "аяқ киім", speakRu: "обувь", speakUz: "oyoq kiyim", arasaacSearch: "shoes", sortOrder: 8 },
];

// ---------------------------------------------------------------------------
// Quick phrases (seeded, one-tap full sentences)
// ---------------------------------------------------------------------------

export interface QuickPhrase {
  key: string;
  name: string;
  kk: string;
  ru: string;
  uz: string;
  sortOrder: number;
}

export const QUICK_PHRASES: QuickPhrase[] = [
  { key: "want-water", name: "Су ішкім келеді", kk: "Мен су ішкім келеді", ru: "Я хочу пить воду", uz: "Men suv ichkim keladi", sortOrder: 1 },
  { key: "want-toilet", name: "Дәретхана", kk: "Дәретханаға барғым келеді", ru: "Мне нужно в туалет", uz: "Hojatxonaga borishim kerak", sortOrder: 2 },
  { key: "need-help", name: "Көмек керек", kk: "Маған көмек керек", ru: "Мне нужна помощь", uz: "Menga yordam kerak", sortOrder: 3 },
  { key: "hungry", name: "Аш адамын", kk: "Аш адамын", ru: "Я голоден", uz: "Men och qoldim", sortOrder: 4 },
  { key: "tired", name: "Шаршадым", kk: "Шаршадым", ru: "Я устал", uz: "Men charchadim", sortOrder: 5 },
  { key: "want-play", name: "Ойнағым келеді", kk: "Ойнағым келеді", ru: "Я хочу играть", uz: "O'ynagim keladi", sortOrder: 6 },
  { key: "thank-you", name: "Рахмет", kk: "Үлкен рахмет", ru: "Большое спасибо", uz: "Katta rahmat", sortOrder: 7 },
  { key: "love-you", name: "Сүйемін", kk: "Мен сені сүйемін", ru: "Я тебя люблю", uz: "Men seni sevaman", sortOrder: 8 },
];
