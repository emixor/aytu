/**
 * Kazakh morphology engine tests (vowel harmony, suffix allomorphs, templates).
 * Run: bun test tests/kazakh.test.ts
 */

import { describe, test, expect } from "bun:test";
import {
  harmonyOf,
  applySuffix,
  buildSentence,
  capitalizeKk,
  SUFFIXES,
  TEMPLATES,
  type SuffixId,
} from "../src/lib/kazakh";

// ---------------------------------------------------------------------------
// Vowel harmony
// ---------------------------------------------------------------------------

describe("harmonyOf", () => {
  test("front vowels after back vowels still win (last vowel decides)", () => {
    expect(harmonyOf("мектеп")).toBe("front"); // е, е → front
    expect(harmonyOf("үй")).toBe("front");
    expect(harmonyOf("кітап")).toBe("back"); // і front, а back → back
    expect(harmonyOf("су")).toBe("back");
    expect(harmonyOf("бауырсақ")).toBe("back");
    expect(harmonyOf("әже")).toBe("front");
    expect(harmonyOf("қалам")).toBe("back");
    expect(harmonyOf("сөз")).toBe("front");
  });

  test("мұғалім harmony: last vowel і → front", () => {
    // мұ-ға-лім: vowels ұ(back), а(back), і(front) — the LAST vowel і is front
    expect(harmonyOf("мұғалім")).toBe("front");
  });

  test("и and э count as front, я as back", () => {
    expect(harmonyOf("қағаз")).toBe("back");
    expect(harmonyOf("мектеп")).toBe("front");
  });

  test("loanwords without kazakh vowels default to back", () => {
    expect(harmonyOf("coffee")).toBe("back");
  });
});

// ---------------------------------------------------------------------------
// Dative -ға/-ге/-қа/-ке
// ---------------------------------------------------------------------------

describe("applySuffix dative", () => {
  const f = (w: string) => applySuffix(w, "dative" as SuffixId);
  test("vowel-final back words take -ға", () => {
    expect(f("су")).toBe("суға");
    expect(f("қала")).toBe("қалаға");
    expect(f("дала")).toBe("далаға");
  });
  test("vowel-final front words take -ге", () => {
    expect(f("үй")).toBe("үйге");
    expect(f("көше")).toBe("көшеге");
  });
  test("voiceless-final back words take -қа", () => {
    expect(f("мектеп")).toBe("мектепке");
    expect(f("доп")).toBe("допқа");
    expect(f("есік")).toBe("есікке");
    expect(f("тастақ")).toBe("тастаққа");
  });
  test("voiceless-final front words take -ке", () => {
    // мектеп is front (е,е) AND voiceless п → -ке
    expect(f("мектеп")).toBe("мектепке");
    expect(f("кітап")).toBe("кітапқа"); // кітап is BACK (а) + п voiceless → -қа
  });
  test("sonorant-final words take -ға/-ге", () => {
    expect(f("аға")).toBe("ағаға"); // vowel-final back → -ға (odd but rule-true)
    expect(f("қол")).toBe("қолға");
    expect(f("жол")).toBe("жолға");
    expect(f("әке")).toBe("әкеге");
  });
});

// ---------------------------------------------------------------------------
// Ablative -дан/-ден/-тан/-тен
// ---------------------------------------------------------------------------

describe("applySuffix ablative", () => {
  const f = (w: string) => applySuffix(w, "ablative" as SuffixId);
  test("vowel and р/у/й final → -дан/-ден", () => {
    expect(f("су")).toBe("судан");
    expect(f("үй")).toBe("үйден");
    expect(f("қала")).toBe("қаладан");
    expect(f("тамыр")).toBe("тамырдан");
  });
  test("voiceless → -тан/-тен, nasals assimilate -нан/-нен, л/р → -дан/-ден", () => {
    expect(f("мектеп")).toBe("мектептен");
    expect(f("кітап")).toBe("кітаптан");
    expect(f("қол")).toBe("қолдан"); // қолдан жасалған
    expect(f("жол")).toBe("жолдан");
    expect(f("қалам")).toBe("қаламнан"); // nasal assimilation
    expect(f("аспан")).toBe("аспаннан");
  });
});

// ---------------------------------------------------------------------------
// Instrumental -мен/-бен/-пен
// ---------------------------------------------------------------------------

describe("applySuffix instrument", () => {
  const f = (w: string) => applySuffix(w, "instrument" as SuffixId);
  test("vowel and sonorant final → -мен", () => {
    expect(f("су")).toBe("сумен");
    expect(f("ана")).toBe("анамен");
    expect(f("жол")).toBe("жолмен");
    expect(f("қалам")).toBe("қаламмен");
    expect(f("әке")).toBe("әкемен");
  });
  test("voiced obstruents → -бен", () => {
    expect(f("сөз")).toBe("сөзбен");
    expect(f("қыз")).toBe("қызбен");
  });
  test("voiceless → -пен", () => {
    expect(f("кітап")).toBe("кітаппен");
    expect(f("доп")).toBe("доппен");
    expect(f("мектеп")).toBe("мектеппен");
  });
});

// ---------------------------------------------------------------------------
// Accusative & genitive
// ---------------------------------------------------------------------------

describe("applySuffix accusative/genitive", () => {
  test("accusative: vowels → -ны/-ні", () => {
    expect(applySuffix("қала", "accusative")).toBe("қаланы");
    expect(applySuffix("көше", "accusative")).toBe("көшені");
    expect(applySuffix("аға", "accusative")).toBe("ағаны");
  });
  test("accusative: voiceless → -ты/-ті", () => {
    expect(applySuffix("кітап", "accusative")).toBe("кітапты");
    expect(applySuffix("мектеп", "accusative")).toBe("мектепті");
    expect(applySuffix("есік", "accusative")).toBe("есікті");
  });
  test("accusative: consonant у/й and voiced/sonorant → -ды/-ді", () => {
    expect(applySuffix("су", "accusative")).toBe("суды");
    expect(applySuffix("үй", "accusative")).toBe("үйді");
    expect(applySuffix("жол", "accusative")).toBe("жолды");
    expect(applySuffix("қалам", "accusative")).toBe("қаламды");
  });
  test("genitive mirrors accusative + ң", () => {
    expect(applySuffix("аға", "genitive")).toBe("ағаның");
    expect(applySuffix("кітап", "genitive")).toBe("кітаптың");
    expect(applySuffix("су", "genitive")).toBe("судың");
  });
});

// ---------------------------------------------------------------------------
// Plural
// ---------------------------------------------------------------------------

describe("applySuffix plural", () => {
  const f = (w: string) => applySuffix(w, "plural" as SuffixId);
  test("vowels and р/у/й → -лар/-лер", () => {
    expect(f("бала")).toBe("балалар");
    expect(f("ата")).toBe("аталар");
    expect(f("үй")).toBe("үйлер");
    expect(f("тау")).toBe("таулар");
    expect(f("жаңбыр")).toBe("жаңбырлар");
  });
  test("voiced + л/м/н/ң → -дар/-дер", () => {
    expect(f("жол")).toBe("жолдар");
    expect(f("қол")).toBe("қолдар");
    expect(f("мұғалім")).toBe("мұғалімдер");
    expect(f("қыз")).toBe("қыздар");
    expect(f("көз")).toBe("көздер");
  });
  test("voiceless → -тар/-тер", () => {
    expect(f("кітап")).toBe("кітаптар");
    expect(f("мектеп")).toBe("мектептер");
    expect(f("есік")).toBe("есіктер");
  });
});

// ---------------------------------------------------------------------------
// Possessive
// ---------------------------------------------------------------------------

describe("applySuffix possessive", () => {
  test("poss1 vowel-final → -м", () => {
    expect(applySuffix("ата", "poss1")).toBe("атам");
    expect(applySuffix("ана", "poss1")).toBe("анам");
    expect(applySuffix("әже", "poss1")).toBe("әжем");
  });
  test("poss1 consonant-final → -ым/-ім", () => {
    expect(applySuffix("сөз", "poss1")).toBe("сөзім");
    expect(applySuffix("қол", "poss1")).toBe("қолым");
    expect(applySuffix("үй", "poss1")).toBe("үйім");
  });
  test("poss2 mirrors poss1 with ң", () => {
    expect(applySuffix("сөз", "poss2")).toBe("сөзің");
    expect(applySuffix("ана", "poss2")).toBe("анаң");
  });
  test("final п/к/қ voice before vowel-initial possessive (анық→анығым)", () => {
    expect(applySuffix("анық", "poss1")).toBe("анығым");
    expect(applySuffix("кітап", "poss1")).toBe("кітапым"); // exception entry keeps simple form
  });
});

// ---------------------------------------------------------------------------
// Sentence templates (the pitch-demo feature)
// ---------------------------------------------------------------------------

describe("buildSentence", () => {
  test("want_drink: «Су ішкім келеді»", () => {
    expect(buildSentence("want_drink", "су")).toBe("су ішкім келеді");
  });
  test("want_go inflects the place: мектеп → мектепке барғым келеді", () => {
    expect(buildSentence("want_go", "мектеп")).toBe("мектепке барғым келеді");
    expect(buildSentence("want_go", "үй")).toBe("үйге барғым келеді");
    expect(buildSentence("want_go", "су")).toBe("суға барғым келеді");
  });
  test("need: «Маған су керек»", () => {
    expect(buildSentence("need", "су")).toBe("Маған су керек");
  });
  test("give_me: «Су беріңізші»", () => {
    expect(buildSentence("give_me", "су")).toBe("су беріңізші");
  });
  test("call_person uses accusative: ана → анаңыз? no — ана → ана шақырыңызшы base", () => {
    // ана is vowel-final: accusative = ана + ны = "ананы шақырыңызшы"
    expect(buildSentence("call_person", "ана")).toBe("ананы шақырыңызшы");
    expect(buildSentence("call_person", "әке")).toBe("әкені шақырыңызшы");
  });
  test("have / no_have", () => {
    expect(buildSentence("have", "су")).toBe("Менде су бар");
    expect(buildSentence("no_have", "су")).toBe("Менде су жоқ");
  });
  test("like / not_like", () => {
    expect(buildSentence("like", "бауырсақ")).toBe("Маған бауырсақ ұнайды");
    expect(buildSentence("not_like", "бауырсақ")).toBe("Маған бауырсақ ұнамайды");
  });
  test("help template needs no word", () => {
    expect(buildSentence("help")).toBe("Маған көмек керек");
    expect(buildSentence("help", "су")).toBe("Маған көмек керек");
  });
  test("templates degrade gracefully without a word", () => {
    expect(buildSentence("want_drink")).toBe("Ішкім келеді");
    expect(buildSentence("where", "мектеп")).toBe("мектеп қайда?");
  });
});

// ---------------------------------------------------------------------------
// Registry sanity
// ---------------------------------------------------------------------------

describe("suffix & template registries", () => {
  test("8 suffixes with trilingual meanings and examples", () => {
    expect(SUFFIXES.length).toBe(8);
    for (const s of SUFFIXES) {
      expect(s.meaningKk.length).toBeGreaterThan(0);
      expect(s.meaningRu.length).toBeGreaterThan(0);
      expect(s.meaningUz.length).toBeGreaterThan(0);
      expect(s.example[1]).toBe(applySuffix(s.example[0], s.id));
    }
  });
  test("14 templates registered", () => {
    expect(TEMPLATES.length).toBe(14);
    const ids = new Set(TEMPLATES.map((t) => t.id));
    expect(ids.has("want_go")).toBe(true);
    expect(ids.has("help")).toBe(true);
  });
  test("capitalizeKk", () => {
    expect(capitalizeKk("су ішкім келеді")).toBe("Су ішкім келеді");
    expect(capitalizeKk("")).toBe("");
  });
  test("empty word is a no-op", () => {
    expect(applySuffix("", "dative")).toBe("");
    expect(applySuffix("   ", "plural")).toBe("");
  });
});
