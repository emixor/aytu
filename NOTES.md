# AYTU+ — Development Notes (live)

> Working notes: codebase map, how everything works, implementation log, API keys.
> Last updated: 2026-12-08 (session: feature expansion + heavy TTS testing)

## 1. Codebase map (as found at session start)

```
/home/z/my-project
├── src/app/page.tsx                 # SINGLE ROUTE app. Tab-based: communicator|parent|arcards|ttslab|about
│                                    # Deep links: ?card=..&say=..&lang=.. (QR), ?share=CODE (specialist)
├── src/app/api/
│   ├── route.ts                     # GET /api — info
│   ├── health/route.ts              # GET — {ok, db, ttsService, symbolCount}
│   ├── symbols/route.ts             # GET (list, ?category=), POST (custom photo symbol)
│   ├── symbols/[id]/route.ts        # PATCH, DELETE
│   ├── phrases/route.ts             # GET, POST (save phrase)
│   ├── phrases/[id]/route.ts        # PATCH (usage++), DELETE
│   ├── favorites/route.ts           # GET, PUT (replace set)
│   ├── profile/route.ts             # GET, PUT (voice, speed, lang, shareCode)
│   ├── usage/route.ts               # POST track event {type,symbolId,text,lang}
│   ├── usage/stats/route.ts         # GET stats (today/week/first/top/chart14d)
│   ├── voices/route.ts              # GET local service voices + cloud list
│   └── tts/route.ts                 # POST {text,lang,voice,speed,engine} → audio/wav (ETag cache)
├── src/lib/
│   ├── types.ts                     # SymbolDTO, PhraseDTO, ProfileDTO, FavoriteDTO, Lang, labelOf/speakOf
│   ├── store.ts                     # zustand store: load(), speak actions, favorites, cardPlayer
│   ├── speech.ts                    # client speak(): local→browser→cloud chain, blob cache, preload
│   ├── tts-server.ts                # server: synthesize() → mini-service :3031, cloud via z-ai-web-dev-sdk
│   ├── i18n.ts                      # t(lang,key) — kk/ru/uz UI strings
│   └── preload.ts                   # throttled audio preload queue
├── src/data/vocabulary.ts           # 104 seed symbols (ARASAAC + Kazakh-culture originals)
├── src/components/aytu/
│   ├── Header.tsx, Chrome.tsx       # header, tabs (bottom mobile/top desktop), footer w/ ARASAAC credit
│   ├── CardPlayer.tsx               # QR deep-link full-screen word player
│   ├── communicator/Communicator.tsx # 520 lines: category grid, phrase strip, SPEAK, keyboard, quick phrases
│   ├── parent/ParentMode.tsx        # 638 lines: stats, symbol editor w/ photo, voice settings, share code
│   ├── arcards/ArCards.tsx          # printable A6 QR cards
│   ├── ttslab/TtsLab.tsx            # side-by-side engine comparison + latency
│   └── about/About.tsx              # problem, licenses
├── prisma/schema.prisma             # Symbol, Phrase, UsageEvent, Favorite, Profile, AudioCache (SQLite)
├── db/custom.db                     # SQLite file
├── scripts/seed.ts, download-symbols.ts
├── mini-services/aytu-tts/          # Bun :3031 + Python worker.py (piper kk/ru + MMS uz), LRU 2, wav disk cache
│   └── voices/{kk,ru,uz}/           # model files (downloaded from HuggingFace this session)
├── tests/api.test.ts                # bun test vs live server (all endpoints)
└── tests/e2e-personas.sh            # agent-browser personas: child kk, child ru, uz family, parent,
                                     # therapist, grandma QR, a11y checks
```

## 2. How TTS works (chain)

1. Client `speak()` (src/lib/speech.ts) → engine per profile setting (`auto|local|browser|cloud`)
2. `local`: POST /api/tts {engine:local} → src/lib/tts-server.ts → http://localhost:3031/api/synthesize
   → Bun service → stdin JSON → Python worker (piper_tts / onnxruntime MMS) → WAV on disk (sha256 cache)
   → back through /api/tts with ETag. Client also caches object URLs; preload queue warms favorites.
3. `cloud`: POST /api/tts {engine:cloud} → z-ai-web-dev-sdk `zai.audio.tts.create` (server-only!)
   voices: tongtong|chuichui|xiaochen|kazi|douji|luodo. NOTE: kk/ru/uz quality poor — honest in TTS Lab.
4. `browser`: Web Speech API (device voices; good on Android w/ Google TTS).
5. Speed: 0.5–1.5 (length_scale = 1/speed in worker.py).

## 3. Status log

### Session start state
- App + DB healthy (104 symbols). aytu-tts service runs but ALL voices unavailable=false:
  piper_tts & onnxruntime NOT installed; voices/ dir EMPTY. Cloud TTS 401 (missing X-Token — env issue).
- Tests existed: api.test.ts (passing?) + e2e-personas.sh.

### Fixes / additions this session
- [x] HuggingFace reachable directly (no Tailscale needed). Downloads started for 4 voices:
  kk_KZ-issai-high, ru_RU-irina-medium, ru_RU-denis-medium, MMS uzb-cyrillic (+tokens).
- [x] pip install piper-tts onnxruntime into /home/z/.venv (background).
- [ ] Cloud 401 diagnosis — test `z-ai tts` CLI.
- [ ] New features (see §5).
- [ ] Test suites (see §6).

## 4. API keys (from upload/APIKeys.txt — saved for this project's needs)

Relevant / possibly used:
- z-ai SDK: uses sandbox auth automatically (no key needed normally) — the 401 is being investigated.
- Data.eGov.KZ open data: `2a3ad1dbefa24af4b8a94a26b488fc79` (eGov navigator — informational deep links only)
- 2GIS: keys 1e625f81-d2ac-4a25-802c-68be89e05250 etc. (NOT used in MVP — future accessibility map)
- TTS-related cloud keys available if needed: Cartesia `sk_car_...`, DeepGram, ElevenLabs x2, SpeechGen
  `0bd181d8-...`, Voice.ai. NOT used: local Piper/MMS is the primary (offline, free, KK-native).
- Tailscale (proxy fallback): auth key `tskey-auth-koJwXUuJc621CNTRL-rfDJ...` — NOT needed so far (HF reachable).
- NOTE: Full key list stays in upload/APIKeys.txt; do not commit keys to git.

## 5. New features added this session (consensus of 9 AI suggestion docs)

| # | Feature | Where |
|---|---------|-------|
| 1 | SOS board: Көмек/Ауырады/Туалет/Дәрі + body map + 5-point pain scale | communicator overlay |
| 2 | Жалғау suffix strip (Kazakh vowel-harmony engine, agglutinative endings) | communicator + lib/kazakh.ts |
| 3 | Аралас mixed-language phrase (per-tile lang chip, word spoken in its own voice) | communicator |
| 4 | Ана дауысы family voice recording per symbol (MediaRecorder → DB) | parent mode + player |
| 5 | Кесте Now/Next visual schedule (steps w/ symbols, done checkmarks) | communicator tab |
| 6 | Тыныш calm corner (breathing animation, low-stim) | communicator |
| 7 | Сезім intensity scale (emotion + 1–5 level) | communicator |
| 8 | Тыңдаушы replay last phrase in another lang + Жоқ/Басқа/Күте тұр controls | communicator |
| 9 | Алғашқы 100 сөз milestones (10/25/50/100 celebration) | parent stats |
| 10 | Accessibility: high contrast, reduced motion, grid density, sound-off flash mode | settings |
| 11 | Мемлекет көмегі eGov navigator (ПМПК, ИПАР, allowances; info only) | parent mode section |
| 12 | Тыңда және тап listen-and-find receptive vocabulary game | communicator |
| 13 | Communication passport (printable/QR card: how I communicate, contacts) | parent mode |

## 6. Test plan (HEAVY)

Unit/API (bun test):
- lib/kazakh.ts vowel harmony + suffix + templates (dozens of cases)
- vocabulary integrity (3 langs, non-empty, unique)
- every API endpoint incl. new ones (recordings, schedule, passport, eguide)
- TTS direct :3031 — health, voices, synthesize per voice × {0.5,0.75,1.0,1.25,1.5}, WAV header check,
  duration>0, duration scales ∝ 1/speed, cache key stable, X-Aytu-Key header, cache hit latency < miss
- /api/tts proxy ETag 304 on repeat
- TTS audio integrity: PCM non-silence (RMS energy), sample rate 22050(piper)/16000(mms)
- ASR round-trip (z-ai): transcribe synthesized Russian → fuzzy compare (kk ASR unavailable — documented)

E2E (agent-browser):
- existing 7 personas re-run
- new flows: SOS, suffix, Аралас, schedule, calm, milestones, a11y toggles, egov, game, passport
- UI/UX QC: mobile 390px + desktop 1280px, sticky footer, tabbar 5 tabs, no overflow, contrast

---

## 7. Session log (2026-12-08, feature expansion + heavy TTS testing)

### Completed
1. **TTS FIXED & VERIFIED** (was broken: no python deps, no voice models)
   - pip install piper-tts 1.9.0 + onnxruntime 1.32.0 into /home/z/.venv
   - Downloaded 4 voices from HuggingFace (~350MB total): kk_KZ-issai-high,
     ru_RU-irina-medium, ru_RU-denis-medium, MMS uzb-cyrillic
   - Restart of both :3031 service AND its python worker required (env inherits PATH)
   - Cloud 401 resolved itself (stale token in /etc/.z-ai-config)
   - tests/tts.test.ts: 48/48 — matrix 4 voices × 5 speeds, WAV integrity (RIFF,
     sample rate 22050/16000, mono, 16-bit), RMS energy >250 (real speech),
     duration scaling d(0.5×)>d(1×)>d(1.5×), disk cache (same key, faster 2nd call),
     ETag 304 on /api/tts, error cases, uz Latin→Cyrillic translit
   - tests/tts-asr-roundtrip.test.ts: 10/10 — kk phonetic sim 0.33–0.82
     (ASR returns Latin phonetics OR verbatim Cyrillic OR even Persian script —
     nondeterministic multilingual), ru → Chinese semantic translation
     («Я хочу пить воду»→«我想要喝水»), uz intelligible (no uz locale — documented)

2. **Kazakh morphology engine** (src/lib/kazakh.ts) — 38 unit tests
   - harmonyOf (last-vowel front/back), 8 suffixes with correct allomorphs:
     dative -ға/-ге/-қа/-ке, ablative -дан/-ден/-тан/-тен/-нан/-нен (nasal
     assimilation: қаламнан!), instrumental -мен/-бен/-пен, acc/gen, plural,
     poss1/poss2 with п/к/қ voicing (анық→анығым)
   - 14 SOV sentence templates (want_go inflects the place!)
   - FIXES during testing: ablative л→-дан (жолдан), м/н/ң→-нан; мұғалім harmony

3. **New features (all integrated, E2E-verified)**
   - SOS board: 8 emergency phrases + SVG body map (8 tappable zones) +
     5-point pain scale + "I can't speak" card (SosBoard.tsx)
   - Жалғау suffix sheet + template tab (SuffixSheet.tsx)
   - Аралас mixed-language mode: per-tile lang chips cycling kk→ru→uz,
     sequential per-word TTS (Communicator.tsx + store)
   - Кесте Now/Next schedule (ScheduleStrip.tsx + /api/schedule + ScheduleStep model)
     — E2E caught real bug: presets didn't close the dialog → fixed
   - Тыныш calm corner: breathing circle 4s, 60s countdown (CalmCorner.tsx)
   - Тыңда және тап game (GameSheet.tsx)
   - Ана дауысы recorder (FamilyVoice.tsx + /api/recordings + Recording model,
     audio served via /api/recordings/audio, speakWord prefers family recording)
   - Алғашқы 100 сөз milestones (Celebration.tsx + MilestoneCard.tsx,
     localStorage guard, store checkMilestone debounced 15s)
   - Passport (PassportCard.tsx + /api/passport) — printable, no diagnosis field
   - eGov navigator (EgovGuide.tsx + /api/eguide) — ПМПК/ИПРА/пособия/помощник/
     кабинеты, docs checklists, eGov links, disclaimer
   - A11y (A11ySettings.tsx + profile fields): high contrast (.aytu-hc),
     reduced motion (.aytu-rm), grid density 3–8 (persisted)
   - Misunderstanding controls + listener replay (ReplayRow.tsx): ЖОҚ/БАСҚА/
     КҮТЕ ТҰР + replay last phrase in kk/ru/uz
   - i18n: +85 keys × 3 languages (191 keys per dict, parity verified)

4. **New API endpoints** (all tested in api-features.test.ts, 18/18):
   - GET/POST/DELETE /api/recordings (+GET /api/recordings/audio?id=)
   - GET/POST/PATCH/DELETE /api/schedule (+ /api/schedule/[id])
   - GET/PUT /api/passport
   - GET /api/eguide
   - /api/profile extended (passport + a11y fields, zod-validated)

5. **Testing totals**: 226 checks green
   - api 31 + kazakh 38 + api-features 18 + tts 48 + asr-roundtrip 10
   - e2e-personas 23 + e2e-new-features 58
   - lint clean, tsc (src/) clean, console clean

### Gotchas learned (for future sessions)
- agent-browser `-i` snapshot hides static text (labels in <p>) — use `-s` scoped
  non-interactive snapshot or eval textContent for those
- C-locale grep does NOT case-fold Cyrillic (ҚАЗИР ≠ қазір with -i)
- Radix <Label htmlFor> does not activate <Switch role=button> — click the switch
- The z-ai ASR rate-limits aggressively (429) — retry with 12–36s backoff
- The z-ai ASR is nondeterministic multilingual (kk→Latin/Cyrillic/Persian/Chinese)
- a11y snapshot accessible name = aria-label if present (SOS btn = «ЖЕДЕЛ КӨМЕК»)
- Milestone Celebration overlay (z-60) can block E2E clicks — set
  localStorage 'aytu-celebrated'='100' before automated runs
- Next dev caches the Prisma client: after schema changes, fully kill the dev
  server (next-server holds the old client) then restart

### Remaining / future ideas (not built, per scope discipline)
- Switch scanning (motor impairment), eye-gaze
- KSL sign-video library (е-Ымдау)
- 2GIS accessibility map (keys saved in §4)
- Teacher multi-profile classroom mode
- Telegram bot distribution channel
