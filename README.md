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

## Голоса / Voices (верифицировано ASR round-trip)

| Движок | Голос | Язык | Качество | Офлайн |
|---|---|---|---|---|
| **Piper** | kk_KZ-issai-high (ISSAI) | қазақша | ✓ фонетически точный | ✓ |
| **Piper** | ru_RU-irina / ru_RU-denis | по-русски | ✓ (женский/мужской) | ✓ |
| **Meta MMS** (ONNX) | uzb-cyrillic | oʻzbekcha | ✓ + автоперевод латиницы | ✓ |
| Web Speech API | голоса устройства | kk/ru/uz | зависит от устройства | ✓ (Android Google TTS) |
| Облако (z-ai) | tongtong и др. | — | ✗ для kk/ru/uz — оставлен для сравнения | — |

Скорость речи 0.5×–1.5× (для AAC часто нужна замедленная). Кэш: серверный (повтор — ~1.4 мс) + клиентский (мгновенно после первого воспроизведения).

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
bun test tests/api.test.ts      # 31 API-тест, 86 утверждений — все зелёные
bash tests/e2e-personas.sh      # 23 E2E-проверки, 7 персон аудитории
```

E2E-персоны: неговорящий ребёнок (kk), русскоязычный ребёнок, узбекскоязычная семья, мама (дашборд + фото-символ + шаринг), логопед (переход по коду), бабушка (скан AR-карточки), доступность (тёмная тема, мобильный вид, закреплённый футер).

Подробности — в [download/qc/QC-REPORT.md](download/qc/QC-REPORT.md).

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
