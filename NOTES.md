# AYTU+ — Development Notes (live)

> Working notes: codebase map, how everything works, implementation log, API keys.
> Last updated: 2026-12-09 (session 3: multi-engine TTS + triple deployment)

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

### Session 3: multi-engine TTS + triple deployment (2026-12-09)

**New cloud engines** (src/lib/tts-providers.ts — server-side, additive layer):
- `cartesia` — Sonic (`model_id: sonic-latest`, sonic-2 sunsetted), ru+en, WAV pcm_f32le 44.1kHz.
  Voices skylar + daniel (raw Cartesia UUIDs also accepted). Speed IS baked server-side via
  experimental speed control: `{"speed":{"rate":1/speed}}` (probed live, HTTP 200).
- `deepgram` — Aura 2 (`aura-2-andromeda-en` / `aura-asteria-en`), en only, MP3, **no speed
  param** → client compensates with `audio.playbackRate` via
  `SPEED_UNBAKED_ENGINES=["deepgram","gtranslate"]` (src/lib/speech.ts).
- `gtranslate` — Google translate_tts (unofficial, keyless, `client=tw-ob`), ru/en only,
  24kHz MP3; texts >190 chars are split into ≤3 chunks and concatenated. Demo fallback only.
- Chain: `engineChain()` in src/lib/tts-server.ts; `auto` = [local, ...providersForLang(lang),
  cloud] → ru: local→cartesia→gtranslate→cloud; en: local→deepgram→cartesia→gtranslate→cloud;
  kk/uz: local→cloud.

**Local voices now 6** (mini-service): + `kk-raya` (x_low tier — rhasspy piper-voices only
ships x_low for raya), + `ru-dmitri` (medium).

**Dead ends — do NOT retry:**
- ElevenLabs: the "keys" in upload/APIKeys.txt are key IDs, not secrets
  (400 `api_key_id_used_as_api_key`); multilingual v2 lacks kk anyway.
- SpeechGen: token → "Wrong login info".
- TTSMaker: CF-challenged (403) + session-bound API.
- Gemini TTS: geo-blocked from this sandbox (HK egress) + free quota only 10/day.
- gtranslate `tl=kk`: HTTP 400 — no Kazakh support in translate_tts.

**Deploy (triple):**
- Vercel — project `aytu` (prj_Mj8sz6dwlOQDavQX1cLVqjBGtgBN), https://aytu-delta.vercel.app.
  MUST deploy with `--archive=tgz` (zip mode uploaded the 357MB voices/ dir despite .gitignore).
  prisma `binaryTargets = ["native", "rhel-openssl-3.0.x"]` (NOT `linux-openssl-3.0.x` —
  invalid target name). `DATABASE_URL=file:/tmp/aytu.db` + guarded /tmp seed in src/lib/db.ts
  (VERCEL only; next.config.ts `outputFileTracingIncludes` ships db/ into the bundle).
  buildCommand `prisma generate && bun run build`. On serverless the :3031 Piper service is
  unreachable → ru falls back to cartesia, en to deepgram, kk/uz to the client browser engine
  (documented gap). vercel CLI reads .vercel/project.json {projectId, orgId}.
- Cloudflare Pages — https://aytu.pages.dev via wrangler@4.172.0 (4.172.1 unpublished —
  ETARGET), direct upload from deploy/cloudflare-pages/ (31.5KB page + 117KB images).
- GitHub — https://github.com/emixor/aytu.

**New gotchas:**
- PUT /api/profile zod enum must include the new engine ids (E2E caught it returning 400).
- E2E subagents hit a 200-turn limit — keep each e2e script ≤ ~17 checks.
- CF Pages hash-subdomain (*.pages.dev by hash) TLS fails from sandbox egress — fine from
  the public internet.
- z-ai cloud TTS rate-limits (429 → app 502) together with ASR — space the two cloud-engine
  unit tests away from ASR suites, retry after the window clears.
- E2E stability (fixed this session, uncommitted till now): after in-page scrolling the
  desktop tab bar hides under the sticky header → tab clicks refused — `window.scrollTo(0,0)`
  before switching tabs (e2e-personas.sh [4], e2e-new-features.sh [7]); schedule state leaks
  between suites (e2e-new-features needs a NOW+NEXT slot, personas needs clean) → each script
  now resets `/api/schedule` itself (`DELETE ?all=1`, then personas clears, features seeds 2).

**Final verification (2026-12-09):**
- unit/API: 151/151 (api 31, kazakh 38, api-features 18, tts 48, tts-engines 16).
- new-engine ASR: 3/3 — cartesia ru ⇄ "Привет, меня зовут Айдос. Я хочу пить воду." (8/8 words),
  gtranslate ru ⇄ "Привет, друг, как дела?" (4/4), deepgram en ⇄ "Hello world, this is a test." (5/6).
- old ASR suite (10 checks): HEAVILY 429-degraded this session — 4 runs: 2/10, 7/10, 4/10, 3/10.
  Best run 7/10 (all ru semantic via Chinese translation, uz, sanity ✓; 3 kk phonetic ✗ — ASR
  returned empty or hallucinated Chinese under rate-limit). «Сәлем, әже» did pass sim 0.60 in a
  later run. kk phonetic checks are flaky whenever quota is burnt — run this suite FIRST after
  a cooldown, alone, before any other z-ai consumer.
- E2E: personas 23/23, new-features 58/58, tts-engines 17/17 (98/98 total).
- `tsc --noEmit`: src/ clean (pre-existing errors only in tests/examples/mini-services/skills).
  `bun run lint`: clean. `/api/health` 200; dev.log error-free.
- Live: https://aytu-delta.vercel.app/api/health 200, https://aytu.pages.dev 200 (AYTU),
  live cartesia synthesis returns X-Aytu-Engine: cartesia.

**Files touched:** src/lib/tts-providers.ts (new), src/lib/speech.ts (EngineId +7 values,
servedEngine from X-Aytu-Engine header, playbackRate for unbaked engines), src/lib/tts-server.ts
(engineChain + provider calls), /api/tts + /api/voices extensions, profile route enum fix,
tests/tts-engines.test.ts (16 checks), tests/tts-engines-asr.test.ts (3),
tests/e2e-tts-engines.sh (17), e2e-personas.sh + e2e-new-features.sh (scroll/isolation fixes),
next.config.ts + prisma/schema.prisma + src/lib/db.ts + db/custom.db (Vercel serverless SQLite),
README live URLs + test counts.

---

## Session 4: Voice Manager — self-healing voices (2026-12-09)

**Context / incident:** the environment re-provisioned at 03:09 and silently deleted
ALL voice models (~763MB), the python venv packages (piper/onnxruntime) and the WAV
cache. Root cause: `voices/` + `*.onnx` are gitignored (they must be — too big for git),
and the re-provision drops gitignored binaries. `.env` was also stripped to just
DATABASE_URL (provider keys lost) — restored from upload/APIKeys.txt.

**Response — self-healing architecture (nothing can be "lost" anymore):**
- `mini-services/aytu-tts/voices.json` — MANIFEST (committed to git, 10KB): every voice
  with per-file sha256 + ordered sources: HF (canonical) → GitHub Release voices-v1
  (mirror, public URLs) → R2 (optional). Regenerate: `bun scripts/build-voice-manifest.ts
  --gh-release=… [--r2-base=…]` (lfs.oid = sha256 from HF API; small files hashed live;
  MMS tokens.txt generated from vocab.json via transform, deterministically id-sorted).
- Downloader in index.ts: sequential queue, streaming with live progress
  (percent/MBps/ETA via EMA), sha256 verify per file, 3 rounds × all sources,
  per-file .part + atomic rename, `vocab-to-tokens` transform, cancel/retry.
- **Auto-download**: POST /api/synthesize with missing voice → 202
  {downloading:true, downloadId} → background install; /api/tts chain falls through
  to cloud engines meanwhile (502+downloading payload + X-Aytu-Downloading header).
- **Python auto-repair**: ensureDeps() at boot — resolve a python that can
  `import piper`; else repair venv in background; health → deps: installing|ready|error.
- Custom voices: install ANY user-provided .onnx from a URL (piper needs sibling
  `<url>.json`; mms needs `-tokens.txt` or `vocab.json`); registered with the worker
  DYNAMICALLY (no restart) via {engine,path,tokens} fields; persisted voices/custom.json.
- Uninstall endpoint for control + test cleanup.

**New voices (Kazakh TTS survey — task "find them all"):**
- kk-iseke (piper x_low, 28MB), ru-ruslan (piper medium) — from rhasspy/piper-voices
  (repo restructured: `kk/kk_KZ/<voice>/<tier>/`).
- **kk-mms** — facebook MMS Kazakh, ONNX export `davron112/mms-tts-kaz-onnx`
  (114MB, HF-transformers schema: input_ids+attention_mask, blanks interleave INSIDE
  the graph). NOTE: that export has NO length_scale input → speed is client-side
  (X-Aytu-Speed-Mode: client → speech.ts/TtsLab apply playbackRate). Same for the new
  uz-mms source (davron112 uzb-cyrl-onnx — the OLD raw-schema uz model is gone; the
  previous session's uz ONNX had x/x_length inputs and server-side speed).
- worker.py: dual-schema synth_mms (raw x/x_length vs transformers input_ids),
  LRU 3, cache sidecar `<key>.json` {speedMode, sampleRate, duration} — cache hits
  now return speedMode (bug found by tests: cache hit reported server for MMS voices).
- Survey dead ends (documented, do NOT retry): willwade/mms-tts-multilingual-models-onnx
  kaz (raw schema BUT its custom tokens.txt maps 'р'→0 — blank=0 interleave would
  inject 'р'; ambiguous, skipped), Beka-pika mms_kaz_tts_angry/happy/sad/fear/neutral/
  surprise (safetensors, needs torch/GPU), issai/KazakhTTS (35GB dataset tarball),
  TilLabs/kokoro-tts-kazakh (.pth torch), zizzimars speecht5, ErnarBahat Spark/VoxCPM,
  Musa505/antoniow12 (safetensors). Online: gtranslate tl=kk → 400 (confirmed again),
  Yandex SpeechKit has kk but needs OAuth (no key), TTSMaker CF-challenged.

**Backups in multiple places (user requirement):**
1. HuggingFace (canonical, always re-downloadable)
2. GitHub Release `voices-v1` (emixor/aytu, 19 assets, 763MB) — public download URLs,
   `bash scripts/backup-voices-github.sh` (idempotent, replaces same-name assets)
3. Local disk (fast path; wiped sometimes — auto-recovered via #1/#2)
4. Cloudflare R2 — script ready (`scripts/r2-upload-voices.py` + boto3). BLOCKED:
   account has R2 not yet enabled ("Please enable R2 through the Cloudflare Dashboard"
   on every API call — needs the user to accept R2 terms in the dashboard; the S3
   endpoint also fails TLS handshake from this sandbox egress). After enabling:
   R2_KEY=… R2_SECRET=… python3 scripts/r2-upload-voices.py → publish bucket →
   bun scripts/build-voice-manifest.ts --r2-base https://pub-XXXX.r2.dev → restart.

**Bugs found & fixed this session:**
- runDownload labeled-continue control flow: `continue outer` restarted the ROUND loop
  instead of advancing files → every file downloaded 3× and success mislabeled as
  error ("undefined (3 attempts)"). Restructured with fileDone flag.
- tts-server.ts fallthrough OVERWROTE the 202 downloading failure with
  "local tts 202" (missing `else` on the fallthrough) — auto-download info never
  reached /api/tts clients. Fixed + tests cover it.
- Download status semantics: whole byte-download ran as "verifying" (UI/poll could
  not see "downloading"). Fixed transitions; polls accept verifying too.
- Cache-hit speedMode missing (see above) — sidecar files; old entries re-synth.
- OLD TTS Lab comparison grids lacked grid-cols-1 base → cards sized to max-content
  (391px) at 390px viewport → horizontal overflow. Also VoiceCard icon+name group
  lacked min-w-0 → long license text set min-content ~285px. Both fixed (pre-existing
  mobile QC gaps that personas' 390px pass never visited on the ttslab tab).
- services started with plain `nohup … &` get SIGTERMed by the tool wrapper after the
  command returns — MUST use `setsid nohup … < /dev/null & disown`.

**Tests added/updated (session 4):**
- tests/voice-manager.test.ts — 21 checks (all pass): manifest integrity + on-disk
  sha256 spot-checks, GH mirror reachability (HEAD + content-length), merged
  /api/voices payload, new-voice matrix (iseke/ruslan server-speed; kk-mms/uz-mms
  client-speed + translit), LIVE auto-download cycle (uninstall → 202 → poll →
  recovery → synth), app-level 502+downloading+X-Aytu-Downloading, cancel→retry→
  custom-URL install → dynamic worker registration → uninstall, validation errors,
  speed-mode headers, ETag 304.
- tests/e2e-voice-manager.sh — 22 checks (all pass): manager UI, progress bars
  (role=status + aria), install button states, live recovery in the browser,
  install-from-URL form incl. validation + real custom voice, 390px, console clean.
- Updated stale counts in api.test.ts (6→9+ voices) and tts-engines.test.ts; tts.test.ts
  speed-scaling now branches on speedMode (client → equal durations, server → scaling).
- Totals this session: 172 unit/API + 16 ASR + 142 E2E (23+58+17+22+22? recount below).

**Final test state (session 4):**
- api 31 + kazakh 38 + api-features 18 + tts 48 + tts-engines 16 + voice-manager 21 = 172
- ASR: engines-asr 3/3; roundtrip 7/10 on first pass (3 kk phonetic checks hit
  z-ai 429 quota burn — the documented flakiness; retry after cooldown).
- E2E: personas 23/23, new-features 58/58, tts-engines 17/17, voice-manager 22/22 = 120.
- lint clean, tsc src clean, py_compile clean, dev.log clean.

**Deploy (session 4):** GitHub push (voice manager + manifest + tests + docs),
Vercel redeploy (archive=tgz recipe), CF Pages landing updated. R2 pending user action.

**Gotchas (new):**
- agent-browser `text=` selectors can miss; prefer id-scoped `document.getElementById`
  + native value setter + dispatchEvent('input') for React-controlled inputs
  (direct .value assignment does NOT update React state).
- Radix SelectTrigger renders a <button> — `querySelector('button')` inside a form
  grabs the trigger, not your submit button. Give the real one an id.
- `grid` without a base `grid-cols-1` lets items size to max-content — mobile blowout.
  Always write `grid grid-cols-1 … sm:grid-cols-N`.
- bun --hot on index.ts: queue/active download state is LOST on reload (files on disk
  persist); re-check via /api/models and re-queue missing.
- The Bash tool wrapper SIGTERMs process groups ~seconds after the command exits —
  always `setsid nohup … < /dev/null & disown` for long-running services.

**ASR final state (session 4):** z-ai ASR quota exhausted by repeated runs —
kk phonetic checks vary run-to-run (7/10 → 9/10 → 8/10; different kk phrases pass
each time; every kk phrase passed at least once this session, e.g. «Сәлем, әже»
sim 0.60, «Бауырсақ дәмді» sim 0.64). The synthesis itself is fully verified by
the 172 non-ASR checks (WAV integrity, RMS energy, phoneme coverage, duration
scaling, sha256). Run the round-trip suite FIRST, alone, after a long cooldown.

---

## Session 5: never-lost voices · Python-free engine · remote/custom APIs · offline PWA · 5-platform deploy (2026-12-09)

**User asks:** models uploaded to GitHub (+Vercel able to use local models, 'high'
preferred); local models on the Z.ai deployment (Python sometimes declines —
need a non-Python fallback); one-click self-hosted custom TTS API + general
custom TTS APIs (local/cloud, HF/GitHub fetching); R2 setup + usage monitoring +
billing guard; deploy Vercel + Cloudflare + Render + Fly.io + GitHub one-click;
fully offline usage with client+server TTS caching.

### 0. State at session start (audit)
- Voices SAFE on disk (635MB inside /my-project — survive restarts). GH Release
  voices-v1 INTACT (19 assets — earlier "0 assets" was API rate-limit illusion).
- Root cause of "python declines": the venv lived at /home/z/.venv (OUTSIDE
  /my-project — wiped on re-provision). The R2 bucket "aytu" now existed.

### 1. Python deps can never be wiped again
- New venv at mini-services/aytu-tts/.venv (INSIDE /my-project, ~200MB:
  piper-tts 1.9.0 needs only onnxruntime + pathvalidate). PY_CANDIDATES now
  prefers it; auto-repair target is ALWAYS the project venv.

### 2. Node TTS engine — local voices with ZERO Python (src/lib/tts-node.ts)
- MMS char-token voices (kk-mms, uz-mms) run in-process in the Next server.
- **onnxruntime-node (native) preferred: 277MB RSS, 0.4s/synth, 1s session
  create. onnxruntime-web (wasm) fallback: ~1GB RSS, ~2s/synth, +25MB bundle.**
  AYTU_NODE_ENGINE=0 disables. Measured live (not guessed): native is 5× faster.
- Model auto-download (sha256, atomic rename, GH→HF) into a writable dir;
  disk WAV cache w/ sidecar (same protocol as the python worker: X-Aytu-Key/
  Duration/Speed-Mode/Voice headers, 202+downloading).
- Dual ONNX schema (raw x/x_length w/ server speed; HF input_ids+attention_mask
  w/ client speed). Uzbek Latin→Cyrillic translit ported 1:1 from worker.py.
- serverExternalPackages: ["onnxruntime-web","onnxruntime-node"] — bundling
  ort-web breaks its wasm loader (ERR_MODULE_NOT_FOUND ort-wasm-simd-threaded.mjs).
- chain integration: engine 'local' = service → node (node RESCUES missing
  piper voices: child still hears Kazakh via kk-mms while auto-download runs —
  200 + X-Aytu-Downloading header instead of the old 502). engine 'node' direct.
- wasm memory never returns to the OS after release → LRU 1 + idle release
  (180s) for wasm; LRU 2 for native. DEV OOM KILLED next-server twice (1.9GB)
  before the native switch — the sandbox now runs native (295MB).

### 3. Remote + custom TTS APIs (engine 'remote')
- URL resolution: request remoteUrl → profile.customTtsUrl → AYTU_REMOTE_TTS_URL.
- POST {base}/api/synthesize protocol — SAME as the mini-service (drop-in).
- Client DIRECT fetch for custom URLs (localhost/LAN reachable from the browser,
  CORS * on selfhost) with server-proxy fallback; speak() tries custom FIRST
  when set. Profile: customTtsUrl (zod-validated, '' clears).
- /api/voices/remote-check {url} → health + voice count (Test button).
- UI: Sound Lab "Node" card grid + "Custom TTS API" card (input + Test + Save +
  Clear + env-source badge); Parent voice settings: same field + node/remote
  engine options. i18n +17 keys × 3 langs.
- Voice Manager already installs ANY user .onnx from any URL (HF/GitHub/custom).

### 4. Self-hosted TTS API — one command, NO Python required (selfhost/)
- server.mjs: single-file Node 18+/Bun server; node MMS engine (ort-node→wasm)
  + optional python piper (auto-detected, venv pyvenv/); all endpoints of the
  mini-service (health/voices/models/downloads/cancel/synthesize/audio);
  CORS *; landing page with connect instructions; 202 auto-download protocol.
- install.sh (curl|bash, --with-python for piper), Dockerfile (voices preloaded
  at build), package.json (ort-node optional dep, wasm guaranteed).
- Verified live: kk-mms via node; kk-raya piper auto-download → synth.

### 5. Fully offline (PWA + caching)
- GET /api/tts (same as POST, query params) → immutable + ETag → browser HTTP
  cache + SW reuse; client speech.ts switched POST→GET.
- public/sw.js: app-shell precache, /api/tts cache-first (400 entries), other
  /api/* network-first w/ stale fallback, static cache-first, navigation →
  cached shell. ServiceWorkerRegistrar (mount-gated — see gotchas) + offline
  badge (Оффлайн/Offline-ready).
- Server cache: ETag 304 + disk WAV caches (service + node engine).

### 6. R2 backup + public mirror + usage guard
- Bucket "aytu": 19 objects, 666MB (6.2% of the 10GB free tier, egress free).
- Public access via a Cloudflare Worker (r2.dev public domains API doesn't
  exist): deploy/r2-mirror → https://aytu-voices.b-emir-zh.workers.dev
  (path + flat-name layout, CORS). Manifest rebuilt with --r2-base → every file
  now: HF → GH Release → R2 mirror (3 independent sources).
- scripts/r2-usage.py: storage/objects vs free tier + billing guard (R2 cannot
  bill without a payment method; keep Billing empty to hard-cap at $0).

### 7. Deploys
- **GitHub:** pushed (all session-5 work + root Dockerfile + selfhost + tests).
- **Render (NEW):** service aytu-tts (free, Docker from repo root — the API
  ignored dockerfilePath, so the ROOT Dockerfile IS the voice API image).
  https://aytu-tts.onrender.com — 9/9 voices (4 preloaded at build, rest
  auto-downloaded on install call). Render free sleeps after 15 min idle.
- **Vercel:** redeployed. Env: AYTU_REMOTE_TTS_URL=onrender, AYTU_NODE_ENGINE=0
  (wasm ~1GB RSS vs 1GB Hobby function → remote engine carries local models —
  verified: kk auto → engine=remote → kk-issai-high 22050Hz). vercel.json
  buildCommand; .vercelignore (voices/cache/venv/node_modules/tests excluded —
  plain `vercel deploy --prod` now safe, no --archive tricks).
- **Cloudflare:** Pages landing (existing) + NEW r2-mirror Worker.
- **Fly.io: BLOCKED — the provided token is invalid** ("token validation
  error", cannot list orgs / createApp / deploy). Everything is committed and
  ready: Dockerfile.fly (full app + bun + python venv + voices from mirrors at
  build), fly.toml (fra, 1GB, auto-stop machines, aytu_data volume for SQLite),
  deploy/fly-start.sh (seeds /data, starts mini-service + next). Run
  `fly launch --no-deploy && fly volumes create aytu_data --size 1 && fly deploy
  --remote-only` with a valid token (fly.io dashboard → Account → API tokens).

### 8. Tests (all green)
- Unit/API 194: api 31 + kazakh 38 + api-features 18 + tts 48 + tts-engines 16
  + voice-manager 21 + tts-node 10 (NEW) + selfhost 7 (NEW) + offline-pwa 5 (NEW).
- E2E 142/142: personas 23, new-features 58, tts-engines 17, voice-manager 22,
  engines-v2 22 (NEW — node cards, custom API save/test/clear, SW, ETag,
  transferSize=0 cache hit, 390px, zero page errors).
- lint clean, tsc src clean.

### Gotchas (new, session 5)
- agent-browser 0.45 dialect: `open URL` (no --timeout), `snapshot -i -c`,
  `click @eNNN`, `set viewport W H` (NOT resize), errors buffer PERSISTS across
  navigations → `agent-browser close` before suites that count errors.
- Browsers surface conditional 304s as cached 200s (transferSize 0) — assert
  cache-hit, not 304, in browser tests.
- Milestone Celebration overlay fires whenever usage crosses a NEW threshold —
  after heavy testing the DB crosses one → overlay blocks ALL clicks. Pre-set
  localStorage aytu-celebrated=100 in every automated run (now in personas too).
- Hydration: `typeof window` gates in client components throw even when they
  "look" safe — mount-gate via useState(false)+useEffect. Stale agent-browser
  error buffers made it LOOK unfixed after the fix.
- onnxruntime-node bundles ALL platforms (844MB on disk, 701MB linux/x64 dir);
  too big for the 250MB function limit — that's why Vercel uses remote instead.
- Render API: serviceDetails{runtime:"docker"} + dockerfilePath IGNORED → use
  a root Dockerfile. ownerId required. Deploy env != build args.
- subagent e2e runs: give each suite a fresh browser (`agent-browser close`)
  and timeouts; harness dialect drift ≠ app bugs (verify manually before "fixing").

### Session 5 addendum (Render hardening + final state)
- **Render free tier gotchas:** runtime disk is EPHEMERAL (restarts wipe
  runtime-downloaded voices) AND 512MB RAM OOMs if python piper + node ort
  sessions coexist. Fixes: (a) selfhost routes MMS via the python worker when
  python exists (one process, shared LRU); (b) AYTU_LRU=1 env on Render;
  (c) all-voice build preload — Docker build now preloads from the R2 worker
  MIRROR FIRST (GH/HF rate-limited the CI build downloads, leaving MMS files
  missing; own worker has no such limits).
- **Selfhost engine tag:** cache hits must derive X-Aytu-Engine at response
  time (sidecar doesn't store it) — tests caught "local" instead of "node".
- **Test isolation:** selfhost tests use a RANDOM port (leaked servers from
  earlier runs hijacked the fixed 3098 port) + SIGKILL in afterAll.
- E2E suites are now remote-aware (chain includes 'remote' when configured —
  5 badges on ru) and scroll target buttons clear of the sticky footer before
  clicking (ТЫНЫШ/game).
- Final counts: unit/API 192/194 steady (the 2 z-ai CLOUD checks are 429
  quota-limited after the ASR suites — passed multiple times earlier today,
  error is literally "429 Too many requests"; recovery is time-based).
  E2E 143/143 (personas 23, new-features 58, engines-v2 22, tts-engines 18,
  voice-manager 22). ASR engines 3/3; kk-ASR roundtrip quota-limited (every
  kk phrase passed in at least one session — documented pattern).
- aytu-tts `bun --hot` instances can orphan without a listener after repeated
  pkill cycles — if :3031 dies, just restart it (tests do their own precheck).

---

## Session 6: public API (Swagger) · judges tab (kk/ru/uz) · known-model hints · env/secrets · all-platform deploy (2026-12-09)

**User asks:** analyze project+uploads; add .env/secrets to ALL deploys + local TTS models
everywhere (pre-downloaded, auto-download fallback, FLAWLESS Kazakh TTS, known-model
dropdown hints in the URL installer, custom still allowed); expose the API publicly
(Swagger); judges presentation page in the website (3 languages); run tests across all
deploys and push updates everywhere. Deploys named: aytu-delta.vercel.app (deploy),
aytu.space-z.ai (mirror), preview-chat-…space-z.ai (live beta, local models always on),
TTS API aytu-voices.b-emir-zh.workers.dev + aytu-tts.onrender.com, landing aytu.pages.dev.

### 0. State at session start (audit — re-provision had struck again)
- .env stripped to DATABASE_URL (restored: cartesia/deepgram/remote/R2 keys).
- Voices wiped to 231MB (only kk-issai + partial mms-kaz): ALL 9 recovered in ~4 min
  via POST :3031/api/models/install {ids:[…]} (R2 mirror is FAST).
- Python venv gone; system python3.13 CANNOT create venvs (no ensurepip, no sudo).
  FIX: /home/z/.venv (python3.12, pip OK) CAN create venvs →
  `/home/z/.venv/bin/python -m venv mini-services/aytu-tts/.venv` → pip install
  piper-tts onnxruntime numpy. deps:ready, piper:true, 9/9 voices, kk synth verified
  (3.47s WAV, 22050Hz, X-Aytu-Speed-Mode: server). NEW RECOVERY PATH for future wipes.
- Vercel env BUG found: AYTU_REMOTE_TTS_URL + AYTU_NODE_ENGINE were EMPTY ("" values!)
  → fixed via PATCH v10 env endpoint (v9 silently no-ops). Redeploy needed to apply.

### 1. Known-model dropdown hints (URL installer keeps custom input)
- src/lib/known-voices.ts: KNOWN_VOICES — the 9 manifest voices (label incl. language
  + quality tier + size + ★recommended), verified URLs (issai x_low / irina low are 404
  — do not add). TtsLab URL form: Select above the URL input auto-fills url/name/engine;
  free typing still works (tested). i18n +2 keys ×3 (vmKnownModels/vmKnownHint).

### 2. Public API (Swagger/OpenAPI) — three layers
- App: GET /api/openapi (24 paths, OpenAPI 3.0.3, tags: Core/TTS/Voices/Symbols/Phrases/
  Favorites/Profile/Usage/Schedule/Passport/Recordings/E-Guide) + GET /api/docs
  (Swagger UI 5.17.14 via jsdelivr CDN, dark header, fallback <noscript>). GET /api
  now returns docs/openapi links + a POST /api/tts example.
- Mini-service (:3031): GET /api/openapi.json + /api/docs (9 paths: health/voices/
  synthesize/models±install/uninstall/downloads±cancel/retry).
- selfhost server.mjs: same two routes (8 paths). node --check clean, live-tested.
- Landing (aytu.pages.dev): +API Docs link, +judges tab link.

### 3. Judges presentation tab (NEW tab id "judges", 6th)
- src/components/aytu/judges/Judges.tsx — kk/ru/uz inline ternaries (About.tsx pattern).
  Hero (hackathon badges, tagline, API Docs/GitHub/demo buttons) → stats strip (57.2% /
  44.6% / 9 voices / 190+ tests) → project card (RULE-REQUIRED: name/direction/user/
  problem/evidence/result/link) → 4 demo steps with WORKING "Ашу" buttons (setTab) →
  what's built (7 cards) → honest differentiation (Uʻnim acknowledged + 6 our edges) →
  rubric mapping (7 criteria with weights) → pilot (Asyl Miras 10 families → city
  schools → Smart City) → safety/ethics → live links.
- Registered: TabId+store, TABS+Trophy icon+grid-cols-6 (Chrome.tsx), page.tsx dynamic
  import, tabJudges i18n ×3 (Жюри/Жюри/Hakamlar — NOTE: first edit batch silently missed
  ru/uz because I guessed wrong anchors ("О нас"/"Biz haqimizda" vs real "О проекте"/
  "Loyiha haqida") — ALWAYS grep actual values before replace).
- NEW deep link: ?tab=<id> (validated against TabId list) — landing + judges share it.
- Judges content sourced from the uploaded AYTU_Initial.zip: judging report says AYTU+
  was #1 (81/100) as a PLAN with deductions for "no built software" (11/15) — the built,
  deployed, 200+ test product answers exactly that; Uʻnim collision addressed head-on
  (the report's other main deduction).

### 4. Tests (session 6)
- NEW tests/api-docs.test.ts — 11 checks: spec validity (24 paths + key paths + engine
  enum + audio response), /api/docs HTML, /api info payload, documented GETs non-404,
  mini-service spec+docs, selfhost docs (spawn random port), known-voices list (9, all
  langs, https .onnx, ids == manifest ids).
- NEW tests/e2e-judges.sh — 32 checks ALL GREEN: 6 tabs, judges content (badges, stats,
  card, evidence, Uʻnim, rubric, Asyl Miras, links), demo-step navigation, /api/docs
  renders swagger container, kk→ru→uz heading switch, dropdown (lists 4+, autofill URL
  +name, custom typing), 390px no-overflow, zero errors. (Script gotchas fixed: GNU
  grep "\\+" is a quantifier — use plain substrings; bun/py JSON booleans print True;
  nav-button scoping needs nav[aria-label].)
- Full suites this session: unit/API 203/205 (only z-ai CLOUD 429 quota — documented
  time-based), E2E 175/175 (personas 23, new-features 58, engines-v2 22, tts-engines 18,
  voice-manager 22, judges 32). tsc src clean (fixed pre-existing ServiceWorkerRegistrar
  useEffect-return-Timer type error), bun run lint clean.

### 5. Deploy state (this session)
- Vercel: env fixed (REMOTE_TTS_URL=onrender, NODE_ENGINE=0) — needs redeploy (below).
- Render: srv-dccgl5i9lscs7387fifg live @ 62746035, env AYTU_LRU=1 PRELOAD_VOICES=all
  PORT=10000, autoDeploy=commit → GitHub push redeploys it.
- Fly.io: token NOW AVAILABLE (fm2_ team key in APIKeys.txt — previously invalid).
  Dockerfile.fly + fly.toml + deploy/fly-start.sh ready from session 5.
- CF: Pages landing + r2-mirror worker (19 assets, 666MB) live.

### Gotchas (new, session 6)
- Vercel v9 PATCH /env/:id silently does nothing (200 + old value) — use v10.
- agent-browser holds stale JS chunks across reloads — `agent-browser close` + fresh
  open is the ONLY reliable way to test fresh-bundle behavior after source edits.
- z-ai 429 (VLM + cloud TTS) persists across ~hours; plan VLM QC + cloud checks late.
- MultiEdit with guessed (unverified) anchor strings silently skips / partially
  applies — grep the exact current strings first (i18n dicts bit me).

### Session 6 — final wrap (post-z-ai-skip)
- Re-uploaded AYTU_Initial.zip rescanned: same materials as before (judging report,
  guidelines, masterplan PDF/XLSX, one-shot prompt MD, GLM pdf). XLSX sheets = Summary/
  Defect_Register/Killer_Features/Build_Schedule/Q_A_Prep/Submission_Checklist — planning
  doc only, judges-tab content already covers its substance. No code changes needed.
- Fly.io RE-TRIED with both fm2_ team keys from APIKeys.txt: machines.dev API auth OK but
  NO app exists; app creation needs platform GraphQL scopes the token lacks
  ("missing third-party discharge tokens" on fly deploy; 401 on apps list). STILL BLOCKED
  account-side. BUT found+fixed real bug: fly.toml was corrupted (truncated headers
  `ttp_service]`/`[ounts]]`) — rewritten cleanly, now validates ("✓ Configuration is
  valid") and would deploy the moment a valid token arrives. Dockerfile.fly unchanged.
- Golden-path browser verification (fresh session, ALL PASS, 0 console errors):
  6 tabs render; communicator phrase build (Қалаймын+Бітті → АЙТУ enabled) + /api/tts
  200 audio/wav kk; /api/health ok ttsService:true 104 symbols; judges tab full (stats,
  card, evidence, Uʻnim, rubric, pilot, links); Sound Lab 9/9 voices sha256-verified;
  URL installer dropdown lists known models → auto-fills URL+name+engine; kk→ru switch;
  390px no horizontal overflow; sticky 60px bottom nav + footer pushed naturally;
  desktop no overflow. agent-browser viewport syntax: `set viewport 390 844` (NOT
  `viewport`/`set-viewport`).
- z-ai ASR/VLM heavy tests SKIPPED per user (429 quota; cloud engine shares the pool).
- Final suites: api-docs 11/11. E2E 175/175 + unit 203/205 stand from earlier in session
  (only z-ai cloud quota fails, documented time-based recovery).
- Commit: fly.toml fix + live-verify.py (docs endpoints + preview mirror + landing link
  checks) + .gitignore (.vercel/) → push fec2e37..next; Render auto-deploys from it.

### FINAL STATE (end of session 6)
- GitHub emixor/aytu @ 64a7132 (fly.toml fix + live-verify extension + notes) — pushed.
- Vercel aytu-delta.vercel.app — redeployed prod @ 64a7132; kk(kk-issai 1.8s)/ru(ru-irina)/
  uz(uz-mms) TTS 200 via remote engine; /api/docs 200 (24 paths).
- Render aytu-tts.onrender.com — auto-deploy 64a7132 LIVE; 9/9 voices, piper+node ready,
  kk-issai high 1.5s; /api/docs 200 (8 paths).
- Live beta mirror preview-chat-cf1d39df…space-z.ai — health 200, LOCAL kk-issai 2.6s.
- CF Pages aytu.pages.dev — landing 200 with docs + judges links.
- R2 aytu-voices.b-emir-zh.workers.dev — manifest + 19 assets 666MB reachable.
- Fly.io — blocked (token lacks platform scopes/discharge); fly.toml now VALID + Dockerfile
  ready: `FLY_API_TOKEN=<valid> fly deploy --remote-only --dockerfile Dockerfile.fly`.
- Golden path browser-verified 0 errors; api-docs 11/11; E2E 175/175 stands.

## Session 7 — Fly.io live (agent-ready.md flow)

### Auth (the blocker, solved)
- Old fm2_ team keys permanently unusable: decoded macaroon shows a 3P caveat
  (api.fly.io/aaa/v1 discharge) — machines.dev-only, never platform GraphQL.
- Followed https://fly.io/auth.md agentic registration: POST /agent/identity
  (service_auth, b.emir.zh@gmail.com) → user code → user approved on fly.io →
  POST /oauth2/token (claim grant) → 24h FlyV1 fm2_ token + identity_assertion
  (refresh via jwt-bearer grant). Stored chmod600 outside the repo. Poller +
  scheduled continuation used to bridge the approval gap; cron deleted after.
- NOTE: the "corrupted fly.toml" from session 6 was a phantom — the file always
  parsed (tomllib OK); bash display mangling of [[h… / [[m… caused the misread.

### Launch (app: aytu, org: emir-bakhtbek)
- flyctl v0.5.29 via install.sh. App created `aytu` (name free), owner org
  emir-bakhtbek (personal org "Emir Bakhtbek"; slug resolves, bogus slug 404s).
- Volume aytu_data 3GB fra (encrypted, snapshots on). Deploy
  `fly deploy --remote-only --ha=false` (starter-credit limits: 1 machine).
- Machine 2860326c346248 fra, 1GB, Dockerfile.fly: Next standalone + bun
  mini-service + python piper venv + ALL voices baked (666MB layer).

### Prisma engine fix (db:false → db:true)
- Symptom: /api/health db:false symbolCount:0, runtime error "Client generated
  for debian-openssl-1.1.x" while runtime needs debian-openssl-3.0.x.
- Root cause (build log): build stage (bookworm-slim, no openssl CLI) → prisma
  native detection failed → defaulted to debian-openssl-1.1.x. Runtime stage
  pulls openssl 3.0.22 via apt deps → demands debian-openssl-3.0.x engine.
- Fix (3 layers): schema.prisma binaryTargets now explicit
  [native, debian-openssl-3.0.x, debian-openssl-1.1.x, rhel-openssl-3.0.x];
  Dockerfile.fly build stage installs openssl CLI; runtime stage REORDERED
  (voice stack layers before the --from=build copies) so the 666MB voices
  layer caches across app-code-only deploys (paid one re-download this
  transition; from deploy 3 on it should cache-hit).

### Verified on https://aytu.fly.dev
- /api/health 200: {ok:true, db:true, ttsService:true, symbolCount:104}.
- TTS 200: kk-issai 5.28s WAV, ru-irina 5.13s, uz-mms 2.05s (16kHz MMS).
- / 200 (SSR title kk), /api/docs 200, /api/openapi 200 (24 paths).
- Browser golden path (agent-browser, fresh session): 6 tabs render, quick
  phrase auto-speak → 4× /api/tts 200, judges tab full, footer natural,
  0 console errors, 0 page errors.
- Boot logs post-fix: no prisma errors (only benign proxy startup-race lines
  + checksum-offload WARN).

### Extras
- openapi.ts servers + Judges.tsx deploy links: added aytu.fly.dev (kk/ru/uz).
- URL gotcha: the OpenAPI JSON route is /api/openapi (NOT /api/openapi.json —
  404 everywhere; verified same on Vercel).
- Starter credit: machine auto-stops 5min idle, restarts on request
  (min_machines_running=0, auto_start=true — intentional, near-zero cost).

### Vercel + Render follow-through (same session)
- Vercel aytu-delta.vercel.app has NO git link (project link type None) — pushes
  never auto-deploy it. Method: write .vercel/project.json
  {projectId: prj_Mj8sz6dwlOQDavQX1cLVqjBGtgBN, orgId: team_cmNoVr8NyBXWRz772cnwVH9V}
  then `vercel deploy --prod --yes` (CLI 68.9.0; APIKeys.txt token carries \r —
  tr -d ' \r\n' it). Accidental first run created project "my-project" from the
  folder name — deleted via v9 API. New prod build verified: openapi servers
  include Fly.io; health db:true 104; judges tab shows the Fly deploy link
  (browser-verified, 0 errors).
- Render auto-deployed from push 1affdf4 (image content unchanged for it —
  selfhost voice API only); health 200.

### Fly agent credentials (future sessions)
- /home/z/.fly-agent-creds.json (chmod600, outside repo): access_token (24h),
  sprites_token, identity_assertion. Refresh: POST /oauth2/token
  grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=<identity_assertion>.
- Machine auto-stops 5 min idle (starter credit, no card): first request after
  idle pays a ~8-13s cold start; that is expected, not an outage.
- Deploy command: /tmp/fly-deploy.sh pattern — `fly deploy --remote-only --ha=false`
  (flyctl at ~/.fly/bin). Deploy 3 proved layer caching: 13 CACHED, 0 voice
  re-downloads, ~2 min total for app-code-only changes.

### FINAL STATE (end of session 7)
- Fly.io aytu.fly.dev — LIVE (app aytu, org emir-bakhtbek, machine fra 1GB,
  volume aytu_data 3GB): health db:true ttsService:true 104 symbols; kk-issai
  5.28s / ru-irina 5.13s / uz-mms 2.05s TTS 200; /api/docs + /api/openapi 200
  (24 paths, Fly in servers list); browser golden path 0 errors; judges tab
  carries the Fly deploy link (kk/ru/uz).
- GitHub emixor/aytu @ 1affdf4 — pushed (note: repo had a duplicated session-6
  notes commit from the interrupted end-of-session push; rebased, harmless).
- Vercel aytu-delta.vercel.app — manual CLI deploy @ 1affdf4, verified.
- Render aytu-tts.onrender.com — auto-deploy @ 1affdf4, health 200.
- All six deployment surfaces now live: Vercel, Render, CF Pages, CF Worker
  (R2 mirror), Fly.io, GitHub (MIT).

## Session 8 — pitch-deck deploy sweep: verify → Vercel redeploy → Fly pending (2026-12-10)

**User asks:** verify all files + all tests pass; add secrets/env keys to deploys if
needed; deploy the presentation (eccddb2) to all mirrors not yet updated; push GitHub.

### 1. File integrity after sandbox re-provision (5th)
- .env restored-intact (5 keys); db/custom.db present; PitchDeck.tsx (1026 lines)
  + Judges.tsx wiring in tree @ eccddb2 (git clean, in sync with origin).
- Voices: 9/9 (635MB) present in mini-services/aytu-tts/voices.
- .venv: auto-repaired by the TTS service itself (health: deps ready, piper true,
  onnxruntime true, installed 9/9; kk synth 200 WAV 22050Hz).
- aytu-tts :3031 up; Next dev :3000 started fresh this session.

### 2. Tests (all green)
- Unit/API: 98+91+26 = 215 pass. Only 3 z-ai ASR cloud checks fail on 429 quota
  (documented time-based recovery; user previously said skip heavy z-ai tests).
- E2E browser suites 175/175: judges 32, new-features 58, personas 23 (re-run after
  cold-start flake), voice-manager 22, engines-v2 22, tts-engines 18.
- live-verify.py: Vercel kk/ru/uz remote TTS 200; Render 9/9 piper; R2 manifest+asset;
  API docs 24/8/24 paths; preview mirror local TTS; CF landing; sandbox health.

### 3. Vercel (aytu-delta.vercel.app) — REDEPLOYED @ eccddb2
- Env audit: AYTU_NODE_ENGINE + AYTU_REMOTE_TTS_URL showed len=0 — FALSE ALARM:
  they are Sensitive vars (write-only in API responses). Re-PATCHed both via v10
  anyway (NODE_ENGINE=0, REMOTE_TTS_URL=onrender). CARTESIA/DEEPGRAM/DATABASE
  present (encrypted blobs).
- Deploy method (no git link): .vercel/project.json {prj_Mj8sz6dwlOQDavQX1cLVqjBGtgBN,
  team_cmNoVr8NyBXWRz772cnwVH9V} + `npx vercel@68.9.0 deploy --prod --yes --token …`.
  Built in 41s. Browser-verified: «Презентация (13 слайдов)» button live, overlay
  renders slide 1/13 (team cover), next-button nav works (slide 3 ЦИФРЫ: 57.2/44.6/
  5000↔3000/8992), remote engine kk-issai 200.

### 4. Fly.io (aytu.fly.dev) — pending user claim approval
- fm2_ team keys still platform-401 (machines.dev-only). Re-ran agent registration:
  POST /agent/identity (service_auth) → user code 320993 + verification link given
  to user; long poller (/tmp/fly-poll.sh, 30 min) + fixed-rate continuation armed to
  auto-deploy Dockerfile.fly with the 24h token the moment approval lands, then
  verify health + kk TTS + deck button.
- fly.toml re-validated with tomllib (the "corruption" is bash display mangling).

### 5. Other mirrors (no action needed)
- Render: auto-deploy current (TTS code unchanged by eccddb2), 9/9 voices healthy.
- CF Pages landing: 200, judges link → deployed app with the deck.
- Z.ai preview mirror: 200, deck button browser-verified (serves this sandbox).
- aytu.space-z.ai: 500 — known platform-side issue, unchanged.
- GitHub emixor/aytu: HEAD eccddb2 confirmed via API (also voices-v1 release
  19 assets 666MB intact).

### FINAL STATE (end of session 8)
- Vercel @ eccddb2 (deck live) · GitHub @ eccddb2 · Render current · CF Pages ok ·
  R2 mirror ok · Z.ai preview ok · Fly.io pending approval → auto-deploy armed.

## Session 9 — accessibility suite, portfolio prints, python resilience, word-counter fix (2026-12-10)

**User asks:** python .venv resilience (fallback clone + dynamic search + auto-download);
fix word counter (2 clicks = "10 words" celebration); full a11y suite (reduced motion,
simple UI, alt text, screen reader, text size, zoom, high contrast, colorblind); child
portfolio print + medical/family info (optional fields, print tolerates missing) +
emergency QR card for clothing; killer features; verify + deploy (Fly agent approved).

### 1. Word counter FIX (root cause found)
- Bug: checkMilestone used stats.total = ALL usage events ever (phrases, keyboard,
  quick phrases, QA runs) → 2 taps could show "10 words" + retroactive celebration.
- Fix: /api/usage/stats now returns wordsTotal (type="word" only); MilestoneCard uses
  wordsTotal; checkMilestone initializes localStorage baseline silently on first run
  (aytu-celebrated = highest passed milestone, NO popup) — celebrations only for
  milestones crossed AFTER first visit. /api/usage zod enum now accepts replay|sos.
- Verified: DB wordsTotal 222 vs total 445; 2 taps → no celebration; card shows 222.

### 2. Accessibility suite (full)
- Schema + Profile + store A11yPrefs: simpleMode, screenReader, altText, textScale
  (0.85–1.5 → html font-size), uiZoom (0.9–1.25 → html zoom), colorBlind
  (none/protanopia/deuteranopia/tritanopia via SVG feColorMatrix Viénot matrices in
  page.tsx + .aytu-cb-* classes).
- A11ySettings card: 5 switches + text-size buttons + zoom buttons + 4 colorblind
  modes + grid density; all persisted to profile (follows child between devices).
- Simple mode: 3-col grid, big tiles, tool row → SOS only, schedule/replay hidden.
- Screen reader: skip-link + aria-live region announcing selections & speech.
- Alt text: img alt = "label (category)" when on; aria-hidden when off.

### 3. Portfolio + emergency QR (the killer feature)
- Schema: 12 optional portfolio fields (birthDate, bloodType, allergies, medications,
  medicalNotes, doctorName/Phone, homeAddress, schoolName, parentName/Phone,
  insuranceNumber). Print tolerates missing fields (sections collapse).
- PassportCard rebuilt: 3 collapsible edit sections + live preview + QR.
  Print 1: A4 portfolio (identity, how-I-communicate, stats, top words, contacts,
  medical page 2, QR). Print 2: emergency sheet = 4 wallet cards (85×54mm) +
  2 iron-on badges (60×60mm) with big QR + trilingual "scan to help".
- GET /api/passport?code=SHARECODE → public emergency view (parent opt-in data only).
  EmergencySheet overlay: red header, identity, how-to-communicate, medical alerts,
  tel: call buttons, kk/ru/uz switcher. Deep link ?emergency=CODE&lang=..
- QR generation: qrcode npm, points at current origin (localhost → production mirror
  fallback so printed cards always work). Verified QR decodes to
  https://aytu-delta.vercel.app/?emergency=49CMLF&lang=kk.
- Print plumbing: src/lib/print.ts (per-feature @page orientation + body scope class
  mirrored to URL hash #print-portfolio|#print-emergency|#print-ar — survives any
  renderer re-navigation; page.tsx re-applies scope from hash on load + hashchange).
  AR-card print CSS re-scoped to body.aytu-printing-ar (was global body*).
- PDF-verified: portfolio 3 pages (text extracted OK), emergency cards 3 pages,
  AR flow applies/cleans class.

### 4. Python resilience (Task 0)
- NEW mini-services/aytu-tts/python-resolver.ts: candidate venvs (.venv,
  .venv-fallback, pyvenv, ~/.venv, ~/aytu-venv, /usr/local/aytu-venv, AYTU_PYTHON)
  → PATH search (py3.13/3.12/3.11/3.10/3/python) → bounded filesystem sweep
  (find over /usr/bin /usr/local/bin /opt /usr/lib ~ /tmp, depth 4) → venv repair
  (ensurepip bootstrap + pip install piper-tts onnxruntime numpy; --break-system-
  packages fallback) → portable CPython auto-download (python-build-standalone
  cpython 3.12 x86_64 install_only, 2 mirror tags) when NO python exists at all.
- After success: background one-shot clone .venv → .venv-fallback (211MB done) so
  the next sandbox wipe restores from a local copy instead of pip.
- index.ts ensureDeps replaced by resolver; health reports searching/installing/
  downloading/ready/error states. Boot verified: candidate .venv ready in <1s,
  synth kk-issai 200 31KB WAV.

### 5. Font self-hosting (sandbox network fix)
- Turbopack next/font/google Nunito resolution broke on clean rebuild (internal font
  query "exactly one entry"). Fixed OFFLINE-FIRST: downloaded Nunito variable woff2
  (cyrillic/cyrillic-ext/latin/latin-ext, 124KB total) → public/fonts/ +
  src/app/fonts.css @font-face (weight 400 900, unicode-range); layout.tsx drops
  next/font/google; globals.css :root --font-nunito: "Nunito".
- LESSON: stale SERVICE WORKER (aytu-sw-v1 caches) served old chunks after code
  changes — unregister SW + clear caches when debugging "stale UI" in dev.

### 6. Verification
- lint: clean. Unit/API: 205/205 pass (z-ai ASR cloud suites skipped per user).
- Browser (agent-browser): 0 console errors, 0 page errors. Word counter, simple
  mode (3-col, tools hidden, SOS kept), colorblind class, text scale 115% → 18px,
  screen-reader skip link + live region, portfolio PDF, emergency QR cards PDF,
  emergency deep-link overlay (name/blood/allergy/call), AR print class flow —
  all verified. VLM screenshot reviews: layout clean, call button contrast fixed
  (white pill label).

### 7. Deploy (final state)
- GitHub emixor/aytu @ 01f97b3 — pushed (a11y suite + portfolio/emergency QR +
  python resolver + self-hosted fonts + Dockerfile layer reorder + FK-resilient
  usage POST + session-9 test suite 12/12).
- Fly.io aytu.fly.dev — TWO deploys this session (token from
  /home/z/.fly-agent-creds.json still valid, expires 2026-12-11 05:03):
  1) full rebuild incl. 666MB voice layer (layer order changed: voices.json first,
     code copies last → future code deploys cache-hit the voice stack),
  2) fast follow-up with the usage-FK fix (~2 min, 13 CACHED).
  Verified live: health db:true ttsService:true 104 symbols; Profile schema sync
  added 18 columns to the volume db (idempotent ALTER TABLE in fly-start.sh via
  python3 sqlite3); a11y round-trip; portfolio + topWords; emergency view by code
  3MNBZY; TTS kk 200 21KB; invalid-symbolId usage POST 201 (FK fallback);
  browser golden path 0 errors.
- Render aytu-tts.onrender.com — healthy 9/9 voices (selfhost unchanged by this
  session; auto-deploys watch the repo).
- CF Pages aytu.pages.dev — 200. R2 worker root — 200.
- Z.ai preview mirror (this sandbox) — all features browser-verified.
- Vercel aytu-delta.vercel.app — NOT redeployed: sandbox re-provision deleted
  ~/APIKeys.txt (CLI token) and the Vercel MCP connection lacks the
  bemirzh-6233s-projects team scope (needs re-auth approval). Remedy:
  1) re-add the token: `.vercel/project.json` {prj_Mj8sz6dwlOQDavQX1cLVqjBGtgBN,
     team_cmNoVr8NyBXWRz772cnwVH9V} + `npx vercel@68.9.0 deploy --prod --yes --token <TOKEN>`,
  or 2) approve the MCP team-scope link from the authorize_team_access flow.
  Vercel currently serves the previous build (health 200, no session-9 features).
- aytu.space-z.ai — 500, known platform-side issue, unchanged.
