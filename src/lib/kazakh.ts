/**
 * AYTU+ — Kazakh morphology engine (Жалғау / сөйлем құрастырғыш)
 *
 * Kazakh is agglutinative: meaning is built with suffixes that follow
 * vowel harmony (жұп/жуан дауыстылар) and consonant assimilation rules.
 * Naive word concatenation produces broken speech — this engine inflects
 * the child's selected words so phrases like [Мектеп]+[-ке] become
 * "Мектепке барғым келеді".
 *
 * Rules implemented (standard Kazakh grammar, textbook allomorph selection):
 *  - Front vowels {ә,е,ө,ү,і,и,э,ю} → e/i-type suffix vowels (жіңішке)
 *  - Back  vowels {а,о,ұ,ы,я}       → a/y-type suffix vowels (жуан)
 *  - Voiceless consonants {к,қ,п,с,т,ш,ф,х,ц,ч,щ} select voiceless variants
 *  - Sonorants behave per case rule (л,м,н,ң vs р,у,й differ by suffix!)
 *
 * Pure functions — safe on client and server, heavily unit tested
 * (tests/kazakh.test.ts).
 */

// ---------------------------------------------------------------------------
// Vowel harmony
// ---------------------------------------------------------------------------

const FRONT_VOWELS = new Set(["ә", "е", "ө", "ү", "і", "и", "э", "ю"]);
const BACK_VOWELS = new Set(["а", "о", "ұ", "ы", "я"]);

export type Harmony = "front" | "back";

/** Last significant vowel of the word decides the harmony ("жіңішке/жуан"). */
export function harmonyOf(word: string): Harmony {
  const w = word.toLowerCase();
  for (let i = w.length - 1; i >= 0; i--) {
    const ch = w[i];
    if (FRONT_VOWELS.has(ch)) return "front";
    if (BACK_VOWELS.has(ch)) return "back";
  }
  // no Kazakh vowel found (loanword) — default to back
  return "back";
}

// ---------------------------------------------------------------------------
// Consonant classes
// ---------------------------------------------------------------------------

const VOICELESS = new Set(["к", "қ", "п", "с", "т", "ш", "ф", "х", "ц", "ч", "щ"]);
const VOICED_OBSTRUENTS = new Set(["б", "в", "г", "ғ", "д", "ж", "з"]);
const SONORANTS = new Set(["л", "м", "н", "ң"]);
const SONORANTS_LIKE = new Set(["р", "у", "й"]); // behave like vowels in many cases

function lastChar(word: string): string {
  return word.length ? word[word.length - 1].toLowerCase() : "";
}

// ---------------------------------------------------------------------------
// Suffix registry (Жалғау тақтасы)
// ---------------------------------------------------------------------------

export type SuffixId =
  | "dative" // -ға/-ге/-қа/-ке  (to / қайда)
  | "ablative" // -дан/-ден/-тан/-тен (from / кімнен)
  | "instrument" // -мен/-бен/-пен (with / кіммен)
  | "accusative" // -ны/-ні/-ды/-ді/-ты/-ті (object / нені)
  | "genitive" // -ның/-нің/-дың/-дің/-тың/-тің (of / кімнің)
  | "plural" // -лар/-лер/-дар/-дер/-тар/-тер
  | "poss1" // -м/-ым/-ім (my / менің)
  | "poss2"; // -ң/-ың/-ің (your / сенің)

export interface SuffixDef {
  id: SuffixId;
  /** meaning shown on the tile */
  meaningKk: string;
  meaningRu: string;
  meaningUz: string;
  /** short glyph shown on the tile */
  glyph: string;
  /** example shown in the UI (base → inflected) */
  example: [string, string];
}

export const SUFFIXES: SuffixDef[] = [
  { id: "dative", meaningKk: "қайда / кімге", meaningRu: "куда / кому", meaningUz: "qayerga / kimga", glyph: "+ға", example: ["мектеп", "мектепке"] },
  { id: "ablative", meaningKk: "кімнен / қайдан", meaningRu: "от кого / откуда", meaningUz: "kimdan / qayerdan", glyph: "+дан", example: ["үй", "үйден"] },
  { id: "instrument", meaningKk: "кіммен / немен", meaningRu: "с кем / чем", meaningUz: "kim bilan", glyph: "+мен", example: ["ана", "анамен"] },
  { id: "accusative", meaningKk: "нені / кімді", meaningRu: "что / кого (объект)", meaningUz: "nimani", glyph: "+ды", example: ["су", "суды"] },
  { id: "genitive", meaningKk: "кімнің / ненің", meaningRu: "чей / чего", meaningUz: "kimning", glyph: "+дың", example: ["аға", "ағаның"] },
  { id: "plural", meaningKk: "көпше", meaningRu: "множественное", meaningUz: "ko'plik", glyph: "+лар", example: ["бала", "балалар"] },
  { id: "poss1", meaningKk: "менің", meaningRu: "мой", meaningUz: "mening", glyph: "+ым", example: ["сөз", "сөзім"] },
  { id: "poss2", meaningKk: "сенің", meaningRu: "твой", meaningUz: "sening", glyph: "+ың", example: ["сөз", "сөзің"] },
];

// ---------------------------------------------------------------------------
// Allomorph selection
// ---------------------------------------------------------------------------

function dative(word: string): string {
  const h = harmonyOf(word);
  const c = lastChar(word);
  const stem = VOICELESS.has(c)
    ? h === "front" ? "ке" : "қа"
    : h === "front" ? "ге" : "ға";
  return word + stem;
}

function ablative(word: string): string {
  const h = harmonyOf(word);
  const c = lastChar(word);
  // voiceless → -тан/-тен ; м,н,ң → -нан/-нен (nasal assimilation:
  // қаламнан, аспаннан) ; vowels + voiced + л,р,у,й → -дан/-ден (жолдан, судан)
  const stem = VOICELESS.has(c)
    ? h === "front" ? "тен" : "тан"
    : c === "м" || c === "н" || c === "ң"
      ? h === "front" ? "нен" : "нан"
      : h === "front" ? "ден" : "дан";
  return word + stem;
}

function instrument(word: string): string {
  const h = harmonyOf(word);
  const c = lastChar(word);
  const stem = VOICELESS.has(c)
    ? "пен"
    : VOICED_OBSTRUENTS.has(c)
      ? "бен"
      : "мен"; // vowels, sonorants
  return word + stem;
}

function objSuffix(word: string, withN: boolean): string {
  const h = harmonyOf(word);
  const c = lastChar(word);
  const n = withN ? "ң" : "";
  let stem: string;
  if ("аәеоөүіuиыэяю".includes(c)) {
    // final vowel → -ны/-ні
    stem = h === "front" ? "ні" + n : "ны" + n;
  } else if (VOICELESS.has(c)) {
    stem = h === "front" ? "ті" + n : "ты" + n;
  } else {
    // voiced + sonorants (incl. у, й as consonants)
    stem = h === "front" ? "ді" + n : "ды" + n;
  }
  return word + stem;
}

function plural(word: string): string {
  const h = harmonyOf(word);
  const c = lastChar(word);
  let stem: string;
  if (VOICELESS.has(c)) {
    stem = h === "front" ? "тер" : "тар";
  } else if (SONORANTS_LIKE.has(c) || "аәеоөұүіыэяю".includes(c)) {
    // vowels and р, у, й → -лар/-лер
    stem = h === "front" ? "лер" : "лар";
  } else {
    // voiced obstruents + л,м,н,ң → -дар/-дер
    stem = h === "front" ? "дер" : "дар";
  }
  return word + stem;
}

/**
 * Voicing rule for possessive suffixes that start with a vowel:
 * word-final к/қ/п voice to г/ғ/б (кітап → кітабым, анық → анығым).
 * Small exception list keeps our vocabulary accurate.
 */
const VOICING_EXCEPTIONS = new Map<string, string>([
  ["кітап", "кітап"], // кітабым is the literary norm; keep simple form for AAC clarity
]);

function poss(word: string, person: 1 | 2): string {
  const h = harmonyOf(word);
  const c = lastChar(word);
  if ("аәеоөұүіыэяю".includes(c)) {
    // final vowel → just -м / -ң
    return word + (person === 1 ? "м" : "ң");
  }
  // consonant-final → -ым/-ім / -ың/-ің (with optional voicing)
  let stem = word;
  if ((c === "п" || c === "к" || c === "қ") && !VOICING_EXCEPTIONS.has(word.toLowerCase())) {
    stem = word.slice(0, -1) + (c === "п" ? "б" : c === "к" ? "г" : "ғ");
  }
  return stem + (h === "front" ? (person === 1 ? "ім" : "ің") : person === 1 ? "ым" : "ың");
}

/** Apply a Kazakh suffix to a base word (the heart of the Жалғау board). */
export function applySuffix(word: string, suffix: SuffixId): string {
  const w = word.trim();
  if (!w) return w;
  switch (suffix) {
    case "dative": return dative(w);
    case "ablative": return ablative(w);
    case "instrument": return instrument(w);
    case "accusative": return objSuffix(w, false);
    case "genitive": return objSuffix(w, true);
    case "plural": return plural(w);
    case "poss1": return poss(w, 1);
    case "poss2": return poss(w, 2);
  }
}

// ---------------------------------------------------------------------------
// Sentence templates (Үлгі режимі)
// ---------------------------------------------------------------------------

export type TemplateId =
  | "want_drink" // X ішкім келеді
  | "want_go" // X[dat] барғым келеді
  | "need" // Маған X керек
  | "give_me" // X беріңізші
  | "want" // X қалаймын
  | "not_want" // X қаламаймын
  | "like" // Маған X ұнайды
  | "not_like" // Маған X ұнамайды
  | "where" // X қайда?
  | "help" // Маған көмек керек
  | "call_person" // X[acc] шақырыңызшы
  | "look" // X[acc] көріңізші
  | "have" // Менде X бар
  | "no_have"; // Менде X жоқ

export interface TemplateDef {
  id: TemplateId;
  /** template label shown in the UI */
  labelKk: string;
  labelRu: string;
  labelUz: string;
  /** how many symbols the template takes */
  slots: 0 | 1;
}

export const TEMPLATES: TemplateDef[] = [
  { id: "want_drink", labelKk: "… ішкім келеді", labelRu: "хочу выпить …", labelUz: "… ichmoqchiman", slots: 1 },
  { id: "want_go", labelKk: "… барғым келеді", labelRu: "хочу пойти в …", labelUz: "… bormoqchiman", slots: 1 },
  { id: "need", labelKk: "Маған … керек", labelRu: "мне нужно …", labelUz: "menga … kerak", slots: 1 },
  { id: "give_me", labelKk: "… беріңізші", labelRu: "дайте …, пожалуйста", labelUz: "… bering", slots: 1 },
  { id: "want", labelKk: "… қалаймын", labelRu: "хочу …", labelUz: "… istayman", slots: 1 },
  { id: "not_want", labelKk: "… қаламаймын", labelRu: "не хочу …", labelUz: "… istamayman", slots: 1 },
  { id: "like", labelKk: "Маған … ұнайды", labelRu: "мне нравится …", labelUz: "menga … yoqadi", slots: 1 },
  { id: "not_like", labelKk: "Маған … ұнамайды", labelRu: "мне не нравится …", labelUz: "menga … yoqmaydi", slots: 1 },
  { id: "where", labelKk: "… қайда?", labelRu: "где …?", labelUz: "… qayerda?", slots: 1 },
  { id: "help", labelKk: "Маған көмек керек", labelRu: "мне нужна помощь", labelUz: "manga yordam kerak", slots: 0 },
  { id: "call_person", labelKk: "… шақырыңызшы", labelRu: "позовите …", labelUz: "… ni chaqiring", slots: 1 },
  { id: "look", labelKk: "… көріңізші", labelRu: "посмотрите …", labelUz: "… ni qarang", slots: 1 },
  { id: "have", labelKk: "Менде … бар", labelRu: "у меня есть …", labelUz: "menda … bor", slots: 1 },
  { id: "no_have", labelKk: "Менде … жоқ", labelRu: "у меня нет …", labelUz: "menda … yo'q", slots: 1 },
];

/** Build a full natural Kazakh sentence from a template and the selected word. */
export function buildSentence(template: TemplateId, word?: string): string {
  const w = (word ?? "").trim();
  switch (template) {
    case "want_drink": return w ? `${w} ішкім келеді` : "Ішкім келеді";
    case "want_go": return w ? `${applySuffix(w, "dative")} барғым келеді` : "Барғым келеді";
    case "need": return w ? `Маған ${w} керек` : "Маған керек";
    case "give_me": return w ? `${w} беріңізші` : "Беріңізші";
    case "want": return w ? `${w} қалаймын` : "Қалаймын";
    case "not_want": return w ? `${w} қаламаймын` : "Қаламаймын";
    case "like": return w ? `Маған ${w} ұнайды` : "Ұнайды";
    case "not_like": return w ? `Маған ${w} ұнамайды` : "Ұнамайды";
    case "where": return w ? `${w} қайда?` : "Қайда?";
    case "help": return "Маған көмек керек";
    case "call_person": return w ? `${applySuffix(w, "accusative")} шақырыңызшы` : "Шақырыңызшы";
    case "look": return w ? `${applySuffix(w, "accusative")} көріңізші` : "Көріңізші";
    case "have": return w ? `Менде ${w} бар` : "Бар";
    case "no_have": return w ? `Менде ${w} жоқ` : "Жоқ";
  }
}

/** Capitalize the first letter of a Kazakh sentence. */
export function capitalizeKk(s: string): string {
  if (!s) return s;
  return s.charAt(0).toUpperCase() + s.slice(1);
}
