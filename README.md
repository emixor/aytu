<div align="center">

# AYTU+ · Айту

### Первый триязычный ААС-коммуникатор для неговорящих детей
#### The first trilingual AAC communicator for non-speaking children

**қазақша · по-русски · oʻzbekcha** — локальные нейро-голоса работают офлайн

*«Айту» — значит «говорить». Каждый ребёнок может говорить.*

[Qoldau Hackathon 2026](https://shymkenthub.kz) · Shymkent Hub × digital.shymkent · Track 1: Коммуникация и самостоятельность

</div>

---

## Проблема / The problem

| Факт | Источник |
|---|---|
| **8 992** ребёнка с инвалидностью живут в Шымкенте | gov.kz, медико-социальная экспертиза, окт. 2026 |
| **57,2 %** детей с РАС в Казахстане не говорят вовсе | BMC Public Health 2025, опрос 390 родителей |
| Дефицит **~3 000** логопедов и дефектологов по стране | khabar.kz, 24.kz |
| **0** ААС-инструментов на казахском языке на рынке | проверено по спискам языков TD Snap и Cboard |

Существующие коммуникаторы (TD Snap, Cboard, Seso…) заканчиваются на русском. Для казахскоязычных и узбекскоязычных семей — пустота. **AYTU+ закрывает её.**

## Что это / What it does

**Режим ребёнка (коммуникатор)** — сетка пиктограмм по 11 категориям (нужды, еда, действия, эмоции, семья, места, вопросы, тело, время, общение, вещи). Тап по карточке — слово произносится вслух и добавляется в строку фразы. Большая кнопка **«АЙТУ»** произносит всю фразу естественным казахским голосом. Цветовое кодирование по ключу Фицджеральда — та же методика, что используют логопеды. Быстрые фразы, избранное (долгое нажатие), клавиатура для печатающих пользователей.

**Кабинет родителя и специалиста** — статистика коммуникации («сегодня», «за неделю», «первая самостоятельная коммуникация», топ-слов, график за 14 дней), редактор словаря с **фото-пиктограммами** (сфотографируйте бабушку, свою чашку, свой класс), настройки голоса и скорости, **код доступа** для передачи профиля логопеду по ссылке.

**AR-карточки (мост к низкой технологии)** — распечатываемые карточки A6 с пиктограммой и QR-кодом. Бабушка в ауле сканирует карточку телефоном — слово произносится вслух. Работает без установки приложения. Судьи могут отсканировать карточку со сцены — самый запоминающийся момент демо.

**Лаборатория голоса** — сравнение движков озвучки side-by-side: локальные нейро-голоса (Piper + MMS, офлайн), голоса устройства (Web Speech API) и облачный TTS — с честными результатами верификации произношения и замерами задержки.

### Новые функции (feature expansion)

**SOS-панель «ЖЕДЕЛ КӨМЕК»** — всегда в два тапа: «Маған көмек керек», «Ауырып тұр», «Дәретхана керек», «Дәрі керек», «Адап қалдым». Карта тела: ребёнок показывает, **что** болит (8 зон), и **насколько** (5-балльная шкала боли с лицами) — главная боль семей неговорящих детей в очереди поликлиники. Карточка «Мен сөйлей алмаймын» для окружающих.

**Жалғау — казахская морфология** — движок агглютинации с правилами сингармонизма и ассимиляции: су + -ға → «суға», мектеп + -ке → «мектепке», қалам + -нан → «қаламнан». 8 падежно- possessивных суффиксов + 14 фразовых шаблонов SOV («…барғым келеді», «Маған … керек»). Ни один западный AAC-движок не умеет этого для казахского.

**Аралас — смешанный язык** — реальность шымкентских семей: каждое слово фразы озвучивается на своём языке (казахский дома, русский в школе, узбекский бабушке). Переключение языка каждого слова одним тапом по чипу.

**Контроль недопонимания** — закреплённые кнопки «ЖОҚ», «БАСҚА», «КҮТЕ ТҰР» + повтор последней фразы на другом языке для слушателя (доска ребёнка остаётся на его языке).

**Кесте — визуальное расписание «Сейчас / Потом»** — утренний режим, шаблоны (проснуться, завтрак, школа, сон), ребёнок сам отмечает шаги выполненными.

**Тыныш — сенсорный уголок** — затемнённый экран, дыхательный круг 4с/4с, таймер 60 секунд, большая кнопка «Маған дем алу керек».

**Ана дауысы — голос мамы** — родитель записывает своё произношение слова (MediaRecorder), плитка говорит голосом близкого человека вместо синтетики. Хранится локально.

**Алғашқы 100 сөз — майлстоуны** — конфетти на 10/25/50/100 словах (считаются только нажатия слов; история/QA-события не завышают счётчик); карточка прогресса для родителей.

**Қарым-қатынас паспорты** — печатная карточка «как со мной общаться» для школы/поликлиники/полиции: заметка родителя, экстренный контакт, статистика.

**Мемлекет көмегі — навигатор госуслуг** — ПМПК, ИПРА, пособия, индивидуальный помощник, логопедические кабинеты: документы-чеклисты и официальные ссылки eGov (информационно, без советов).

**Қолжетімділік — доступность (полный набор)** — высокий контраст, уменьшение анимаций, Ықшам режим (упрощённый UI: только крупные плитки + SOS), режим скринридера (aria-live объявления + skip-link), alt-тексты пиктограмм, размер текста (85–150%), масштаб интерфейса (90–125%), фильтры для дальтоников (протанопия/дейтеранопия/тританопия), плотность сетки (3×3…8×8) — всё сохраняется в профиле ребёнка и следует за ним между устройствами.

**Портфолио + Жедел көмек картасы — портфолио и экстренная QR-карта** — печатное A4-портфолио (личность, «как со мной общаться», статистика, частые слова, медицинская и семейная информация — все поля необязательны, печать работает даже с пустыми) + лист экстренных QR-карт: 4 кошелька (85×54 мм) и 2 нашивки для одежды (60×60 мм). Любой прохожий сканирует QR — открывается экстренный вид (/?emergency=КОД): имя, как общаться, аллергии, группа крови, кнопки звонка родителям. Данные — только те, что родитель заполнил сам.

**Тыңда және тап — игра «слушай и найди»** — проверка рецептивного словаря: приложение произносит слово, ребёнок находит пиктограмму. 6 раундов, счёт.

## Голоса / Voices (верифицировано ASR round-trip)

| Движок | Голос | Язык | Качество | Офлайн |
|---|---|---|---|---|
| **Piper** | kk_KZ-issai-high (ISSAI) | қазақша | ✓ фонетически точный | ✓ |
| **Piper** | kk_KZ-raya / kk_KZ-iseke (x_low) | қазақша | ✓ (лёгкие, 28 МБ) | ✓ |
| **Piper** | ru_RU-irina / ru_RU-denis / ru_RU-ruslan | по-русски | ✓ (женский/мужские) | ✓ |
| **Meta MMS** (ONNX) | kaz (facebook) | қазақша | ✓ второй казахский нейро-голос | ✓ |
| **Meta MMS** (ONNX) | uzb-cyrillic | oʻzbekcha | ✓ + автоперевод латиницы | ✓ |
| Web Speech API | голоса устройства | kk/ru/uz | зависит от устройства | ✓ (Android Google TTS) |
| Облако (z-ai) | tongtong и др. | — | ✗ для kk/ru/uz — оставлен для сравнения | — |

Скорость речи 0.5×–1.5× (для AAC часто нужна замедленная). Движки, не умеющие печать скорость на сервере
(MMS-экспорт transformers), компенсируются на клиенте через `playbackRate` (заголовок `X-Aytu-Speed-Mode`).
Кэш: серверный (повтор — ~1.4 мс) + клиентский (мгновенно после первого воспроизведения).

### Менеджер голосов (самовосстановление)

Голосовые модели — это gitignored бинарники, которые окружение может стереть в любой момент.
AYTU+ полностью самовосстанавливается:

- **Манифест** `mini-services/aytu-tts/voices.json` (в git) описывает каждый голос: файлы,
  sha256 и упорядоченные источники — HuggingFace (каноничный) → GitHub Release
  `voices-v1` (зеркало) → Cloudflare R2 (опционально, `scripts/r2-upload-voices.py`).
- **Авто-докачка**: если голоса нет в момент использования — фоновая загрузка стартует
  автоматически, `POST /api/tts` отвечает 502+`downloading`, цепочка фолбэков озвучивает
  фразу облачным движком, пока модель качается.
- **Менеджер в «Лаборатории голоса»»: карточки всех голосов, живые прогресс-бары
  (% / МБ/с / ETA), отмена и повтор, кнопка «Послушать» (сэмплы с HuggingFace),
  установка по URL любого стороннего .onnx-голоса (piper/mms) — и он сразу работает.
- **Восстановление python-окружения**: если `piper`/`onnxruntime` стёрты — сервис
  сам чинит venv в фоне (`/api/health` → `deps: installing`).
- Регенерация манифеста: `bun scripts/build-voice-manifest.ts --gh-release=… --r2-base=…`;
  бэкап: `bash scripts/backup-voices-github.sh`.

## Архитектура

```
┌──────────────────────────────────────────────────────┐
│  AYTU+ · Next.js 16 (App Router, PWA) — порт 3000    │
│  Коммуникатор · Кабинет · AR-карты · TTS-лаборатория │
│  Zustand store · локальные данные ребёнка (SQLite)   │
└───────────────┬──────────────────────────────────────┘
                │ /api/tts (прокси, ETag-кэш)
┌───────────────▼──────────────────────────────────────┐
│  aytu-tts · Bun HTTP :3031 + Python worker           │
│  Piper: kk-issai, ru-irina, ru-denis                 │
│  MMS ONNX: uz (+ латиница→кириллица)                 │
│  LRU моделей (≤2 в памяти) · WAV-кэш на диске        │
└──────────────────────────────────────────────────────┘
```

- **104 пиктограммы**: ARASAAC (CC BY-NC-ND, с атрибуцией) + авторские символы казахской культуры: бауырсақ, тандыр-нан, қымыз, бесбармақ, мешіт
- **Словарь с грамматикой**: каждое слово имеет форму для отображения и отдельную «говоримую» форму — последовательность [Мен][су][ішемін] складывается в правильное казахское предложение
- **Prisma + SQLite** — данные ребёнка остаются на устройстве семьи

## Быстрый старт

```bash
# 0. Требования: bun, python3 + piper-tts + onnxruntime + espeak-ng, sqlite

# 1. Голоса (первый запуск — скачать модели, ~300 МБ)
mkdir -p mini-services/aytu-tts/voices/{kk,ru,uz}
curl -L https://huggingface.co/rhasspy/piper-voices/resolve/main/kk/kk_KZ/issai/high/kk_KZ-issai-high.onnx -o mini-services/aytu-tts/voices/kk/kk_KZ-issai-high.onnx
curl -L https://huggingface.co/rhasspy/piper-voices/resolve/main/kk/kk_KZ/issai/high/kk_KZ-issai-high.onnx.json -o mini-services/aytu-tts/voices/kk/kk_KZ-issai-high.onnx.json
curl -L https://huggingface.co/rhasspy/piper-voices/resolve/main/ru/ru_RU/irina/medium/ru_RU-irina-medium.onnx -o mini-services/aytu-tts/voices/ru/ru_RU-irina-medium.onnx
curl -L https://huggingface.co/rhasspy/piper-voices/resolve/main/ru/ru_RU/irina/medium/ru_RU-irina-medium.onnx.json -o mini-services/aytu-tts/voices/ru/ru_RU-irina-medium.onnx.json
curl -L https://huggingface.co/rhasspy/piper-voices/resolve/main/ru/ru_RU/denis/medium/ru_RU-denis-medium.onnx -o mini-services/aytu-tts/voices/ru/ru_RU-denis-medium.onnx
curl -L https://huggingface.co/rhasspy/piper-voices/resolve/main/ru/ru_RU/denis/medium/ru_RU-denis-medium.onnx.json -o mini-services/aytu-tts/voices/ru/ru_RU-denis-medium.onnx.json
curl -L https://huggingface.co/willwade/mms-tts-multilingual-models-onnx/resolve/main/uzb-script_cyrillic/model.onnx -o mini-services/aytu-tts/voices/uz/mms-uzb-cyrillic.onnx
curl -L https://huggingface.co/willwade/mms-tts-multilingual-models-onnx/resolve/main/uzb-script_cyrillic/tokens.txt -o mini-services/aytu-tts/voices/uz/mms-uzb-tokens.txt

# 2. TTS-сервис
cd mini-services/aytu-tts && bun install && bun run dev &

# 3. Приложение
bun install
bun run db:push
bun scripts/download-symbols.ts   # 99 пиктограмм ARASAAC
bun scripts/seed.ts               # 104 символа + 8 быстрых фраз
bun run dev                       # http://localhost:3000
```

## Тесты

```bash
bun test tests/api.test.ts              # 31 — все эндпоинты базового API
bun test tests/kazakh.test.ts           # 38 — морфология (жалғау, гармония, шаблоны)
bun test tests/api-features.test.ts     # 18 — recordings, schedule, passport, eguide, a11y
bun test tests/tts.test.ts              # 48 — TTS: 4 голоса × 5 скоростей, WAV-целостность,
                                        #      RMS-энергия, кэш, ETag, фонемы әғқңөұүһі
bun test tests/voice-manager.test.ts    # 21 — менеджер голосов: манифест sha256, зеркало GH,
                                        #      авто-докачка 202, отмена/повтор, кастом по URL,
                                        #      новые голоса (iseke/ruslan/kk-mms), speed-mode
bun test tests/tts-asr-roundtrip.test.ts # 10 — ASR round-trip: kk фонетика (sim 0.33–0.82),
                                        #      ru семантика (кит. перевод), uz разборчивость
bun test tests/tts-engines.test.ts      # 16 — cartesia/deepgram/gtranslate: форматы WAV/MP3,
                                        #      маршрутизация голосов, фолбэки, ETag, цепочки
bun test tests/tts-engines-asr.test.ts  # 3 — ASR round-trip новых движков: cartesia ru,
                                        #      gtranslate ru (кириллица/фуззи ≥3 слов), deepgram en
bash tests/e2e-personas.sh              # 23 — 7 персон аудитории
bash tests/e2e-new-features.sh          # 58 — SOS, Жалғау, Аралас, Кесте, Тыныш, игра,
                                        #      кабинет, eGov, a11y, RU-локаль, QC 390/1440px
bash tests/e2e-tts-engines.sh           # 17 — движки в TTS Lab, чип served-by, селектор
                                        #      движка в профиле, kk-фолбэк на локальный
bun test tests/api-docs.test.ts        # 11 — публичный API: OpenAPI spec (24 пути),
                                       #   Swagger UI, selfhost docs, список известных моделей
bash tests/e2e-judges.sh               # 32 — вкладка Жюри: карточка проекта, демо-шаги,
                                       #   3 языка, dropdown известных моделей, 390px
bash tests/e2e-voice-manager.sh         # 22 — менеджер голосов в UI: прогресс-бары, отмена,
                                        #      установка по URL, восстановление, a11y, 390px
```

**Итого 380 проверок** (203 юнит/API + 13 ASR round-trip + 175 E2E: 23+58+22+18+22+32). TTS-подход: синтез → проверка заголовка WAV/частоты/длительности → RMS-энергия (не тишина!) → длительность растёт при замедлении → обратное распознавание ASR с нечётким сравнением. ASR честно документирует ограничения: казахский возвращается латинской фонетикой или кириллицей, русский — переводом на китайский, узбекского языка в ASR нет (проверяется разборчивость).

E2E-персоны: неговорящий ребёнок (kk), русскоязычный ребёнок, узбекскоязычная семья, мама (дашборд + фото-символ + шаринг), логопед (переход по коду), бабушка (скан AR-карточки), доступность (тёмная тема, мобильный вид, закреплённый футер) + новые потоки: SOS-скорая помощь, морфология, смешанный язык, расписание, сенсорный уголок, игра, навигатор госуслуг, переключение контраста.

Подробности — в [download/qc/QC-REPORT.md](download/qc/QC-REPORT.md).

## Деплой / Deployment

### Ссылки / Live

- **Production (Vercel):** https://aytu-delta.vercel.app — local voice models via the hosted voice API (kk-issai-high incl.)
- **Mirror (Fly.io):** https://aytu.fly.dev
- **Mirror (Z.ai):** https://aytu.space-z.ai
- **Live Beta Mirror (Z.ai):** https://preview-chat-cf1d39df-7e8a-463c-ba09-74728ed170c7.space-z.ai/
- **Voice API (Render):** https://aytu-tts.onrender.com — all 9 local voice models, python piper + node MMS (free tier, sleeps after 15 min idle; first request wakes it)
- **Landing (Cloudflare Pages):** https://aytu.pages.dev
- **Public API docs (Swagger):** https://aytu-delta.vercel.app/api/docs — OpenAPI 3.0, 24 endpoints (+ the same docs on the Voice API: https://aytu-tts.onrender.com/api/docs)
- **Judges presentation (kk/ru/uz):** https://aytu-delta.vercel.app/?tab=judges — project card, demo walkthrough, rubric mapping, pilot path
- **Voice-model mirror (R2 + Worker):** https://aytu-voices.b-emir-zh.workers.dev (bucket "aytu", 635 MB, $0 — 6% of the free tier)
- **Source:** https://github.com/emixor/aytu — one-click ready: models auto-download from GitHub Release / R2 / HuggingFace
- **Self-hosted TTS API (any device, 1 command):** see below

### Self-hosted TTS API (optional, one command)

Run the same voice API on your own device (works without Python; piper voices
unlock with `--with-python`), then point the app at it:
**Parent → Voice → Custom TTS API → `http://localhost:3031` → Test → Save.**

```bash
# macOS / Linux / WSL (node >= 18 or bun):
curl -fsSL https://raw.githubusercontent.com/emixor/aytu/main/selfhost/install.sh | bash

# with the high-quality piper voices (optional):
curl -fsSL https://raw.githubusercontent.com/emixor/aytu/main/selfhost/install.sh | bash -s -- --with-python

# Docker (any host):
docker build -t aytu-tts https://github.com/emixor/aytu.git#main
docker run -p 3031:3031 aytu-tts
```

Custom voices from any URL (HuggingFace, GitHub, your own server): the
selfhost API + the in-app Voice Manager both install user-provided
`.onnx` voices (MMS char-token or piper) and use them immediately.

### Локальная разработка

**Требования:** Bun 1.2+, Python 3.12 (venv + `pip install piper-tts onnxruntime`).

```bash
bun install
cp .env.example .env        # вписать ключи (CARTESIA_API_KEY, DEEPGRAM_API_KEY)
bunx prisma db push
bun run dev                 # Next.js — http://localhost:3000

cd mini-services/aytu-tts && bun run dev   # TTS mini-сервис — http://localhost:3031

bun scripts/seed.ts         # сид символов и быстрых фраз
```

Голоса догружаются автоматически: модели с HuggingFace перечислены в путях
`mini-services/aytu-tts/worker.py` — `kk_KZ-issai-high`, `kk_KZ-raya-x_low` → `voices/kk/`,
`ru_RU-irina` / `ru_RU-dmitri` / `ru_RU-denis` → `voices/ru/`, MMS `uzb` (кириллица) → `voices/uz/`,
плюс конфиги `*.onnx.json` (для MMS — `tokens.txt`).

### Деплой на Vercel

```bash
vercel --prod
```

Env-переменные: `DATABASE_URL=file:/tmp/aytu.db` (рантайм копирует бандл БД из репозитория),
`CARTESIA_API_KEY`, `DEEPGRAM_API_KEY`. Команда сборки: `prisma generate && bun run build`.

В serverless локальный Piper-движок (:3031) недоступен — для ru/en работает цепочка фолбэков
**local → cartesia → gtranslate → cloud**, а kk/uz уходят на встроенный браузерный движок
(Web Speech API) прямо в приложении.

### Тесты

```bash
bun test tests/api.test.ts               # 31 — эндпоинты базового API
bun test tests/kazakh.test.ts            # 38 — морфология казахского
bun test tests/api-features.test.ts      # 18 — recordings, schedule, passport, eguide, a11y
bun test tests/tts.test.ts               # 48 — локальные голоса: WAV, RMS, кэш, ETag
bun test tests/tts-engines.test.ts       # 16 — облачные движки + фолбэки
# 5 файлов — 151 проверка

bun test tests/tts-asr-roundtrip.test.ts # 10 — ASR round-trip локальных голосов
                                         #      (kk фонетика, ru семантика, uz разборчивость)
bun test tests/tts-engines-asr.test.ts   # 3 — ASR round-trip облачных движков
                                         #      (cartesia ru, gtranslate ru, deepgram en)
# 13 ASR-проверок (z-ai ASR лимитирует 429 — при деградации kk-фонетика
# ретраится с бэкоффом 12–36 с; итог по лучшему полному прогону)

bash tests/e2e-personas.sh               # 23
bash tests/e2e-new-features.sh           # 58
bash tests/e2e-tts-engines.sh            # 17
# 3 E2E-скрипта — 98 проверок; всего — 262

bunx tsc --noEmit                        # проверка типов
```

## Путь к пилоту / Roadmap

1. **Хакатон → 1 месяц:** пилот с Asyl Miras Шымкент и Альянсом родителей детей с аутизмом — 10 семей, пополнение словаря по реальным запросам
2. **1–3 месяца:** Astana Hub / Shymkent Hub Smart City Accelerator, Startup Orda
3. **3–6 месяцев:** B2B-лицензии специальным школам и 220+ коррекционным кабинетам; печатные AR-паки через благотворительность (Kaspi ESG)
4. **12–24 месяца:** копирование в Кыргызстан, Узбекистан, Азербайджан, Турцию — тюркоязычный стандарт AAC (пример NaTech, Тунис)

**Модель дохода:** семьи не платят никогда; платят центры, школы и государственные программы.

## Лицензии и атрибуция

- Код AYTU+ — **MIT** (см. [LICENSE](LICENSE))
- Пиктограммы — [ARASAAC](https://arasaac.org) (CC BY-NC-ND) + AYTU-original культурные символы (CC BY)
- Голос kk_KZ-issai — ISSAI / rhasspy piper-voices; ru_RU irina, denis — piper-voices
- Узбекский голос — Meta MMS (CC-BY-NC-4.0) — для коммерческого использования нужен альтернативный голос
- AYTU+ — вспомогательное средство коммуникации, **не** медицинский прибор: не ставит диагнозов и не заменяет специалистов

## Команда

AYTU+ Team — Qoldau Hackathon 2026, Шымкент.

---

<div align="center">

**Айту — говорить. Каждый ребёнок может говорить.**

</div>
