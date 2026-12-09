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
