/**
 * Curated list of known, verified TTS voice models (Kazakh / Russian / Uzbek)
 * offered as dropdown hints in the Voice Manager "install from URL" form.
 * Every URL was verified reachable and synthesizes correctly through the
 * piper / MMS engines. Users may always paste ANY custom .onnx URL instead.
 *
 * Sources: HuggingFace (canonical). The same files are mirrored on the
 * GitHub Release `voices-v1` and the R2 worker mirror (see
 * mini-services/aytu-tts/voices.json for the full 3-source fallback list).
 */

export type KnownVoice = {
  /** manifest voice id (also the suggested install name) */
  id: string;
  /** UI label, already localized-neutral (name + language + quality tier) */
  label: string;
  lang: "kk" | "ru" | "uz";
  engine: "piper" | "mms";
  /** direct .onnx download URL */
  url: string;
  /** approximate download size */
  sizeMb: number;
  /** shown as a small hint chip */
  quality: "high" | "medium" | "x_low" | "facebook-mms";
  recommended: boolean;
};

export const KNOWN_VOICES: KnownVoice[] = [
  {
    id: "kk-issai",
    label: "Issai — Қазақша / Kazakh",
    lang: "kk",
    engine: "piper",
    url: "https://huggingface.co/rhasspy/piper-voices/resolve/main/kk/kk_KZ/issai/high/kk_KZ-issai-high.onnx",
    sizeMb: 121,
    quality: "high",
    recommended: true,
  },
  {
    id: "kk-raya",
    label: "Raya — Қазақша / Kazakh",
    lang: "kk",
    engine: "piper",
    url: "https://huggingface.co/rhasspy/piper-voices/resolve/main/kk/kk_KZ/raya/x_low/kk_KZ-raya-x_low.onnx",
    sizeMb: 26,
    quality: "x_low",
    recommended: true,
  },
  {
    id: "kk-iseke",
    label: "Iseke — Қазақша / Kazakh",
    lang: "kk",
    engine: "piper",
    url: "https://huggingface.co/rhasspy/piper-voices/resolve/main/kk/kk_KZ/iseke/x_low/kk_KZ-iseke-x_low.onnx",
    sizeMb: 26,
    quality: "x_low",
    recommended: true,
  },
  {
    id: "kk-mms",
    label: "Facebook MMS — Қазақша / Kazakh",
    lang: "kk",
    engine: "mms",
    url: "https://huggingface.co/davron112/mms-tts-kaz-onnx/resolve/main/onnx/model.onnx",
    sizeMb: 108,
    quality: "facebook-mms",
    recommended: true,
  },
  {
    id: "ru-irina",
    label: "Irina — По-русски / Russian",
    lang: "ru",
    engine: "piper",
    url: "https://huggingface.co/rhasspy/piper-voices/resolve/main/ru/ru_RU/irina/medium/ru_RU-irina-medium.onnx",
    sizeMb: 60,
    quality: "medium",
    recommended: true,
  },
  {
    id: "ru-denis",
    label: "Denis — По-русски / Russian",
    lang: "ru",
    engine: "piper",
    url: "https://huggingface.co/rhasspy/piper-voices/resolve/main/ru/ru_RU/denis/medium/ru_RU-denis-medium.onnx",
    sizeMb: 60,
    quality: "medium",
    recommended: false,
  },
  {
    id: "ru-dmitri",
    label: "Dmitri — По-русски / Russian",
    lang: "ru",
    engine: "piper",
    url: "https://huggingface.co/rhasspy/piper-voices/resolve/main/ru/ru_RU/dmitri/medium/ru_RU-dmitri-medium.onnx",
    sizeMb: 60,
    quality: "medium",
    recommended: false,
  },
  {
    id: "ru-ruslan",
    label: "Ruslan — По-русски / Russian",
    lang: "ru",
    engine: "piper",
    url: "https://huggingface.co/rhasspy/piper-voices/resolve/main/ru/ru_RU/ruslan/medium/ru_RU-ruslan-medium.onnx",
    sizeMb: 60,
    quality: "medium",
    recommended: false,
  },
  {
    id: "uz-mms",
    label: "Facebook MMS — Oʻzbekcha / Uzbek",
    lang: "uz",
    engine: "mms",
    url: "https://huggingface.co/davron112/mms-tts-uzb-cyrl-onnx/resolve/main/onnx/model.onnx",
    sizeMb: 108,
    quality: "facebook-mms",
    recommended: true,
  },
];

