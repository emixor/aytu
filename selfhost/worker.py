#!/usr/bin/env python3
"""
AYTU+ TTS Worker
Persistent worker process: reads JSON requests from stdin (one per line),
synthesizes speech, writes WAV files, answers with one JSON line per request.

Engines:
  - piper  : Kazakh (kk_KZ-issai-high) and Russian (ru_RU-irina, ru_RU-denis)
  - mms    : Uzbek Cyrillic (facebook/mms-tts uzb) via onnxruntime,
             with Latin->Cyrillic transliteration

Voices are loaded lazily and kept in an LRU cache (max 3 models in memory).
Request:  {"id": "...", "action": "synthesize", "text": "...", "voice": "kk-issai", "speed": 1.0, "out": "/path/out.wav"}
Response: {"id": "...", "ok": true, "path": "...", "duration": 1.52, "sampleRate": 22050}
"""

import json
import os
import re
import sys
import wave
import hashlib
import threading

VOICES_DIR = os.environ.get("AYTU_VOICES", os.path.join(os.path.dirname(__file__), "voices"))
CACHE_DIR = os.environ.get("AYTU_TTS_CACHE", os.path.join(os.path.dirname(__file__), "cache"))
os.makedirs(CACHE_DIR, exist_ok=True)

# ----------------------------------------------------------------------------
# Voice registry
# ----------------------------------------------------------------------------

PIPER_VOICES = {
    "kk-issai": {
        "engine": "piper",
        "lang": "kk",
        "path": os.path.join(VOICES_DIR, "kk", "kk_KZ-issai-high.onnx"),
        "name": "Issai (Kazakh, high quality)",
        "gender": "female",
        "license": "ISSAI Kazakh TTS dataset",
    },
    "ru-irina": {
        "engine": "piper",
        "lang": "ru",
        "path": os.path.join(VOICES_DIR, "ru", "ru_RU-irina-medium.onnx"),
        "name": "Irina (Russian)",
        "gender": "female",
        "license": "ru_RU irina (piper-voices)",
    },
    "ru-denis": {
        "engine": "piper",
        "lang": "ru",
        "path": os.path.join(VOICES_DIR, "ru", "ru_RU-denis-medium.onnx"),
        "name": "Denis (Russian)",
        "gender": "male",
        "license": "ru_RU denis (piper-voices)",
    },
    "kk-raya": {
        "engine": "piper",
        "lang": "kk",
        "path": os.path.join(VOICES_DIR, "kk", "kk_KZ-raya-x_low.onnx"),
        "name": "Raya (Kazakh, x_low)",
        "gender": "female",
        "license": "rhasspy/piper-voices kk_KZ raya (x_low)",
    },
    "ru-dmitri": {
        "engine": "piper",
        "lang": "ru",
        "path": os.path.join(VOICES_DIR, "ru", "ru_RU-dmitri-medium.onnx"),
        "name": "Dmitri (Russian)",
        "gender": "male",
        "license": "rhasspy/piper-voices ru_RU dmitri",
    },
    "kk-iseke": {
        "engine": "piper",
        "lang": "kk",
        "path": os.path.join(VOICES_DIR, "kk", "kk_KZ-iseke-x_low.onnx"),
        "name": "Iseke (Kazakh, x_low)",
        "gender": "female",
        "license": "rhasspy/piper-voices kk_KZ iseke (x_low)",
    },
    "ru-ruslan": {
        "engine": "piper",
        "lang": "ru",
        "path": os.path.join(VOICES_DIR, "ru", "ru_RU-ruslan-medium.onnx"),
        "name": "Ruslan (Russian)",
        "gender": "male",
        "license": "rhasspy/piper-voices ru_RU ruslan",
    },
}

MMS_VOICES = {
    "uz-mms": {
        "engine": "mms",
        "lang": "uz",
        "path": os.path.join(VOICES_DIR, "uz", "mms-uzb-cyrillic.onnx"),
        "tokens": os.path.join(VOICES_DIR, "uz", "mms-uzb-tokens.txt"),
        "translit": "uz-latin-cyrillic",
        "name": "MMS (Uzbek)",
        "gender": "female",
        "license": "CC-BY-NC-4.0 (Meta MMS)",
    },
    "kk-mms": {
        "engine": "mms",
        "lang": "kk",
        "path": os.path.join(VOICES_DIR, "kk", "mms-kaz.onnx"),
        "tokens": os.path.join(VOICES_DIR, "kk", "mms-kaz-tokens.txt"),
        "name": "MMS (Kazakh)",
        "gender": "female",
        "license": "CC-BY-NC-4.0 (Meta MMS), ONNX davron112",
    },
}

ALL_VOICES = {**PIPER_VOICES, **MMS_VOICES}

# ----------------------------------------------------------------------------
# Uzbek Latin -> Cyrillic transliteration (MMS uzb model is Cyrillic-only)
# ----------------------------------------------------------------------------

_LATIN_TO_CYRILLIC = [
    ("yo", "ё"), ("yu", "ю"), ("ya", "я"), ("ts", "ц"), ("ch", "ч"), ("sh", "ш"),
    ("g`", "ғ"), ("o`", "ў"), ("a", "а"), ("b", "б"), ("d", "д"), ("e", "е"),
    ("f", "ф"), ("g", "г"), ("h", "ҳ"), ("i", "и"), ("j", "ж"), ("k", "к"),
    ("l", "л"), ("m", "м"), ("n", "н"), ("o", "о"), ("p", "п"), ("q", "қ"),
    ("r", "р"), ("s", "с"), ("t", "т"), ("u", "у"), ("v", "в"), ("x", "х"),
    ("y", "й"), ("z", "з"), ("'", "ъ"), ("’", "ъ"),
]


def uz_latin_to_cyrillic(text: str) -> str:
    text = text.lower()
    for lat, cyr in _LATIN_TO_CYRILLIC:
        text = text.replace(lat, cyr)
    return text


# ----------------------------------------------------------------------------
# Engine loaders (LRU)
# ----------------------------------------------------------------------------

class LRU:
    def __init__(self, maxsize=3):
        self.maxsize = maxsize
        self.items = {}
        self.lock = threading.Lock()

    def get(self, key):
        with self.lock:
            if key in self.items:
                self.items[key] = self.items.pop(key)  # refresh
                return self.items[key]
            return None

    def put(self, key, value):
        with self.lock:
            if key in self.items:
                self.items.pop(key)
            self.items[key] = value
            while len(self.items) > self.maxsize:
                oldest = next(iter(self.items))
                self.items.pop(oldest)


_lru = LRU(maxsize=int(os.environ.get("AYTU_LRU", "2")))

# Piper
try:
    from piper import PiperVoice, SynthesisConfig
    _HAVE_PIPER = True
except Exception:
    _HAVE_PIPER = False

# onnxruntime (MMS)
try:
    import numpy as np
    import onnxruntime as ort
    _HAVE_ORT = True
except Exception:
    _HAVE_ORT = False


def load_piper(voice_key):
    cfg = PIPER_VOICES[voice_key]
    v = PiperVoice.load(cfg["path"])
    return {"voice": v, "sampleRate": v.config.sample_rate}


def load_mms(voice_key):
    cfg = MMS_VOICES[voice_key]
    tokens = {}
    with open(cfg["tokens"], encoding="utf-8") as f:
        for line in f:
            parts = line.rstrip("\n").split(" ")
            if len(parts) == 2:
                tokens[parts[0]] = int(parts[1])
    sess = ort.InferenceSession(cfg["path"], providers=["CPUExecutionProvider"])
    return {"session": sess, "tokens": tokens, "sampleRate": 16000}


def get_engine(voice_key):
    eng = _lru.get(voice_key)
    if eng is not None:
        return eng
    if voice_key in PIPER_VOICES:
        if not _HAVE_PIPER:
            raise RuntimeError("piper-tts is not installed")
        eng = load_piper(voice_key)
    elif voice_key in MMS_VOICES:
        if not _HAVE_ORT:
            raise RuntimeError("onnxruntime is not installed")
        eng = load_mms(voice_key)
    else:
        raise RuntimeError(f"unknown voice: {voice_key}")
    _lru.put(voice_key, eng)
    return eng


# ----------------------------------------------------------------------------
# Synthesis
# ----------------------------------------------------------------------------

def clamp_speed(speed):
    try:
        speed = float(speed)
    except (TypeError, ValueError):
        speed = 1.0
    return max(0.5, min(1.5, speed))


def synth_piper(voice_key, text, speed, out_path):
    eng = get_engine(voice_key)
    # length_scale: bigger = slower. speed 1.0 -> 1.0; speed 0.8 -> 1.25
    length_scale = 1.0 / clamp_speed(speed)
    cfg = SynthesisConfig(length_scale=length_scale, sentence_silence=0.25)
    with wave.open(out_path, "wb") as w:
        eng["voice"].synthesize_wav(text, w, syn_config=cfg)
    with wave.open(out_path, "rb") as w:
        rate = w.getframerate()
        frames = w.getnframes()
    return {"sampleRate": rate, "duration": frames / rate}


def synth_mms(voice_key, text, speed, out_path):
    eng = get_engine(voice_key)
    cfg = MMS_VOICES[voice_key]
    # Uzbek model is Cyrillic-only: apply Latin->Cyrillic translit when configured
    # (Kazakh input is already Cyrillic — no translit for kk-mms).
    if cfg.get("translit") == "uz-latin-cyrillic":
        text = uz_latin_to_cyrillic(text)
    cyr = re.sub(r"\s+", " ", text.strip())
    session = eng["session"]
    input_names = {i.name for i in session.get_inputs()}
    speed_mode = "server"
    if "x" in input_names:
        # ---- raw MMS graph (x/x_length/noise/length inputs) — server-side speed
        ids = []
        for i, c in enumerate(cyr):
            if c == " ":
                ids.append(eng["tokens"].get(" ", 44))
            elif c in eng["tokens"]:
                ids.append(eng["tokens"][c])
            else:
                continue
            if i < len(cyr) - 1:
                ids.append(0)  # blank interleave (fairseq VITS convention)
        if not ids:
            raise RuntimeError("empty token sequence")
        x = np.array([ids], dtype=np.int64)
        audio, _ = session.run(None, {
            "x": x,
            "x_length": np.array([len(ids)], dtype=np.int64),
            "noise_scale": np.array([0.667], dtype=np.float32),
            "length_scale": np.array([1.0 / clamp_speed(speed)], dtype=np.float32),
            "noise_scale_w": np.array([0.8], dtype=np.float32),
        })
        data = (np.clip(audio[0][0], -1.0, 1.0) * 32767).astype(np.int16)
    else:
        # ---- HF transformers export (input_ids + attention_mask).
        # The graph applies blank interleaving internally; noise/length scales
        # are baked in, so speed must be compensated client-side (playbackRate).
        ids = [eng["tokens"][c] for c in cyr if c in eng["tokens"]]
        if not ids:
            raise RuntimeError("empty token sequence")
        input_ids = np.array([ids], dtype=np.int64)
        attention = np.ones_like(input_ids)
        out = session.run(None, {"input_ids": input_ids, "attention_mask": attention})
        wave_out = out[0]  # 'waveform' [N, n_samples]
        data = (np.clip(wave_out[0], -1.0, 1.0) * 32767).astype(np.int16)
        speed_mode = "client"
    # add 150ms trailing silence for natural pacing
    data = np.concatenate([data, np.zeros(int(0.15 * 16000), dtype=np.int16)])
    with wave.open(out_path, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(16000)
        w.writeframes(data.tobytes())
    return {"sampleRate": 16000, "duration": len(data) / 16000, "speedMode": speed_mode}


def cache_key(text, voice, speed):
    raw = f"{text}|{voice}|{round(clamp_speed(speed), 2)}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


# ----------------------------------------------------------------------------
# Main loop
# ----------------------------------------------------------------------------

def handle(req):
    action = req.get("action")

    # dynamic registration of custom voices (installed from user URLs at runtime)
    voice = req.get("voice")
    if voice and voice not in ALL_VOICES and req.get("path") and req.get("engine"):
        engine = req["engine"]
        cfg = {
            "engine": engine,
            "lang": req.get("lang", "kk"),
            "path": req["path"],
            "name": req.get("name", voice),
            "gender": req.get("gender", "female"),
            "license": req.get("license", "custom (user-provided)"),
        }
        if req.get("tokens"):
            cfg["tokens"] = req["tokens"]
        if engine == "piper":
            PIPER_VOICES[voice] = cfg
        elif engine == "mms":
            MMS_VOICES[voice] = cfg
        ALL_VOICES[voice] = cfg

    if action == "ping":
        return {"ok": True, "piper": _HAVE_PIPER, "onnxruntime": _HAVE_ORT}
    if action == "voices":
        out = {}
        for key, cfg in ALL_VOICES.items():
            avail = os.path.exists(cfg["path"])
            if "tokens" in cfg and not os.path.exists(cfg["tokens"]):
                avail = False
            out[key] = {
                "engine": cfg["engine"],
                "lang": cfg["lang"],
                "name": cfg["name"],
                "gender": cfg["gender"],
                "license": cfg["license"],
                "available": avail,
            }
        return {"ok": True, "voices": out}
    if action == "synthesize":
        text = (req.get("text") or "").strip()
        voice = req.get("voice") or "kk-issai"
        speed = clamp_speed(req.get("speed", 1.0))
        if not text:
            return {"ok": False, "error": "text is required"}
        if voice not in ALL_VOICES:
            return {"ok": False, "error": f"unknown voice {voice}"}
        key = cache_key(text, voice, speed)
        out_path = req.get("out") or os.path.join(CACHE_DIR, f"{key}.wav")
        meta_path = out_path + ".json"
        if os.path.exists(out_path) and os.path.exists(meta_path):
            # cache hit — speedMode/sampleRate/duration come from the sidecar
            try:
                with open(meta_path, encoding="utf-8") as mf:
                    info = json.load(mf)
            except Exception:
                info = {}
        else:
            if voice in PIPER_VOICES:
                info = synth_piper(voice, text, speed, out_path)
            else:
                info = synth_mms(voice, text, speed, out_path)
            info.setdefault("speedMode", "server")
            try:
                with open(meta_path, "w", encoding="utf-8") as mf:
                    json.dump({"speedMode": info.get("speedMode", "server"),
                               "sampleRate": info.get("sampleRate"),
                               "duration": info.get("duration")}, mf)
            except Exception:
                pass
        return {"ok": True, "path": out_path, "key": key, **info}
    return {"ok": False, "error": f"unknown action {action}"}


def main():
    sys.stdout.reconfigure(line_buffering=True)
    print(json.dumps({"ok": True, "worker": "ready"}), flush=True)
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
            resp = handle(req)
        except Exception as e:
            resp = {"ok": False, "error": str(e)}
        if "id" in req:
            resp["id"] = req["id"]
        print(json.dumps(resp), flush=True)


if __name__ == "__main__":
    main()
