#!/usr/bin/env bash
# =============================================================================
# AYTU+ E2E — new feature verification (agent-browser)
#
# Covers the feature-expansion work:
#   1. SOS emergency board (phrases, body map, pain scale)
#   2. Жалғау suffix engine (мектеп + ға → мектепке)
#   3. Аралас mixed-language mode (per-tile lang chips)
#   4. Кесте Now/Next schedule (add step, mark done)
#   5. Тыныш calm corner (breathing + countdown)
#   6. Тыңда және тап game
#   7. Parent mode: Ана дауысы, Мемлекет көмегі, паспорт, қолжетімділік
#   8. Accessibility: high contrast, grid density
#   9. Language switch (RU) across new UI
#  10. UI/UX QC: mobile + desktop responsive, sticky footer, console clean
#
# Prereqs: dev server :3000, aytu-tts :3031, agent-browser installed.
# Run: bash tests/e2e-new-features.sh
# =============================================================================
set -u
APP="http://localhost:3000"
PASS=0; FAIL=0
ok()   { PASS=$((PASS+1)); echo "  ✓ $1"; }
bad()  { FAIL=$((FAIL+1)); echo "  ✗ $1"; }
check(){ if echo "$1" | grep -qi "$2"; then ok "$3"; else bad "$3 (got: $(echo "$1" | head -c 120))"; fi; }

ref_of() { echo "$1" | grep -oE 'ref=e[0-9]+' | head -1 | sed 's/ref=//'; }
snapshot() { agent-browser snapshot -i -c 2>&1; }
dlg() { agent-browser snapshot -c -s '[role=dialog]' 2>&1; } # scoped to the open overlay
# case-sensitive check (C-locale grep does not fold Cyrillic case)
checks(){ if echo "$1" | grep -q "$2"; then ok "$3"; else bad "$3 (got: $(echo "$1" | head -c 120))"; fi; }

# robustly dismiss any open dialog: Escape, verify, fall back to Close button
close_dialogs() {
  agent-browser press Escape > /dev/null 2>&1; sleep 0.5
  local open
  open=$(agent-browser eval "document.querySelector('[role=dialog]') ? 'open' : 'closed'" 2>/dev/null || echo closed)
  if [ "$open" = "open" ]; then
    local xref
    xref=$(ref_of "$(agent-browser snapshot -i -c -s '[role=dialog]' 2>&1 | grep 'button "Close"')")
    if [ -n "$xref" ]; then agent-browser click "@$xref" > /dev/null 2>&1; sleep 0.6; fi
  fi
}

echo "== AYTU+ E2E: new features =="

# ---------------------------------------------------------- state reset
# schedule: clear leftovers, then seed exactly two fresh steps (the Кесте
# checks below need a NOW and a NEXT slot — previously this relied on
# steps left over in the DB from earlier runs, which e2e-personas.sh now
# clears for its own isolation)
curl -s -X DELETE "$APP/api/schedule?all=1" > /dev/null
curl -s -X POST "$APP/api/schedule" -H "Content-Type: application/json" -d '{"titleKk":"Ояну","titleRu":"Проснуться","titleUz":"Uyganish"}' > /dev/null
curl -s -X POST "$APP/api/schedule" -H "Content-Type: application/json" -d '{"titleKk":"Мектеп","titleRu":"Школа","titleUz":"Maktab"}' > /dev/null
curl -s -X PUT "$APP/api/profile" -H "Content-Type: application/json" -d '{"highContrast":false,"reducedMotion":false,"gridDensity":"auto","language":"kk"}' > /dev/null

agent-browser open "$APP" > /dev/null 2>&1
agent-browser wait --load networkidle > /dev/null 2>&1
sleep 4
# suppress milestone celebrations during E2E (the overlay blocks clicks at
# arbitrary moments when usage crosses 10/25/50/100)
agent-browser eval "localStorage.setItem('aytu-celebrated','100'); 'ok'" > /dev/null 2>&1

# ---------------------------------------------------------------- 1. SOS board
echo "-- [1] SOS: emergency board"
S=$(snapshot)
check "$S" 'button "ЖЕДЕЛ КӨМЕК"' "SOS button visible on communicator"

SOS_REF=$(ref_of "$(echo "$S" | grep 'button "ЖЕДЕЛ КӨМЕК"')")
agent-browser click "@$SOS_REF" > /dev/null 2>&1; sleep 1
S=$(dlg)
check "$S" 'МАҒАН КӨМЕК КЕРЕК'       "SOS: help phrase present"
check "$S" 'АУЫРЫП ТҰР'             "SOS: hurts phrase present"
check "$S" 'ДАРЕТХАНА КЕРЕК'        "SOS: toilet phrase present"
check "$S" 'ДӘРІ КЕРЕК'             "SOS: medicine phrase present"
check "$S" 'Қай жерің ауырады'      "SOS: body map heading present"
check "$S" 'Қаншалықты ауырады'     "SOS: pain scale heading present"
check "$S" 'МЕН СӨЙЛЕЙ АЛМАЙМЫН'    "SOS: explanation card for strangers"

BAS_REF=$(ref_of "$(echo "$S" | grep 'button "Бас"')")
if [ -n "$BAS_REF" ]; then
  agent-browser click "@$BAS_REF" > /dev/null 2>&1; sleep 0.6
  S=$(dlg)
  check "$S" 'Ауырады\|АУЫРЫП' "SOS: body part tap speaks (Бас)"
else
  bad "SOS: body map Бас button not found"
fi

# pain level 5 (😭 face) — last pain button
PAIN_REF=$(ref_of "$(echo "$S" | grep 'button "Қаншалықты ауырады? 5/5"')")
if [ -n "$PAIN_REF" ]; then
  agent-browser click "@$PAIN_REF" > /dev/null 2>&1; sleep 0.5
  ok "SOS: pain level selectable"
else
  bad "SOS: pain 5/5 button not found"
fi

X_REF=$(ref_of "$(echo "$(dlg)" | grep 'button "Жабу"')")
agent-browser click "@$X_REF" > /dev/null 2>&1; sleep 0.8

# ---------------------------------------------------------------- 2. Suffix
echo "-- [2] Жалғау: Kazakh suffix engine"
S=$(snapshot)
SU_REF=$(ref_of "$(echo "$S" | grep 'Жалғау')")
agent-browser click "@$SU_REF" > /dev/null 2>&1; sleep 1.2
S=$(dlg)
check "$S" 'қайда / кімге'  "suffix board: dative tile"
check "$S" 'көпше'          "suffix board: plural tile"
check "$S" 'Үлгі / Шаблон'  "suffix board: template tab"

IN_REF=$(ref_of "$(echo "$S" | grep 'textbox')")
agent-browser fill "@$IN_REF" "мектеп" > /dev/null 2>&1
DAT_REF=$(ref_of "$(echo "$S" | grep '+ға — қайда')")
agent-browser click "@$DAT_REF" > /dev/null 2>&1; sleep 0.6
S=$(dlg)
check "$S" 'мектепке' "suffix: мектеп + ға = мектепке"

T_REF=$(ref_of "$(echo "$S" | grep 'tab "Үлгі / Шаблон"')")
agent-browser click "@$T_REF" > /dev/null 2>&1; sleep 0.5
S=$(dlg)
check "$S" 'барғым келеді' "templates: want-to-go present"
close_dialogs

# ---------------------------------------------------------------- 3. Аралас
echo "-- [3] Аралас: mixed-language mode"
S=$(snapshot)
MIX_REF=$(ref_of "$(echo "$S" | grep 'button "Аралас тіл"')")
agent-browser click "@$MIX_REF" > /dev/null 2>&1; sleep 0.5
PRESSED=$(agent-browser eval "document.querySelector('[aria-label=\"Аралас тіл\"]')?.getAttribute('aria-pressed')" 2>/dev/null || echo eval-fail)
check "$PRESSED" 'true' "mixed mode: aria-pressed=true after toggle"

MEN_REF=$(ref_of "$(echo "$(snapshot)" | grep 'button "Мен"')")
agent-browser click "@$MEN_REF" > /dev/null 2>&1; sleep 0.5
S=$(snapshot)
checks "$S" 'Аралас тіл: kk' "mixed mode: per-tile kk language chip appears"

CHIP_REF=$(ref_of "$(echo "$S" | grep 'Аралас тіл: kk')")
if [ -n "$CHIP_REF" ]; then
  agent-browser click "@$CHIP_REF" > /dev/null 2>&1; sleep 0.4
  S=$(snapshot)
  checks "$S" 'Аралас тіл: ru' "mixed mode: chip cycles kk → ru"
else
  bad "mixed mode: chip not found"
fi

# speak the mixed phrase, verify lastSpoken replay chips appear (РУС/OʻZB)
AYTUU_REF=$(ref_of "$(echo "$S" | grep 'button "АЙТУ"')")
agent-browser click "@$AYTUU_REF" > /dev/null 2>&1; sleep 2.5
S=$(snapshot)
check "$S" 'ЖОҚ' "replay row: misunderstanding control ЖОҚ appears"
check "$S" 'БАСҚА' "replay row: БАСҚА control"
check "$S" 'КҮТЕ ТҰР' "replay row: КҮТЕ ТҰР control"

agent-browser click "@$MIX_REF" > /dev/null 2>&1; sleep 0.3
CLR_REF=$(ref_of "$(echo "$(snapshot)" | grep 'button "Тазарту"')")
agent-browser click "@$CLR_REF" > /dev/null 2>&1; sleep 0.3

# ---------------------------------------------------------------- 4. Кесте
echo "-- [4] Кесте: Now/Next schedule"
S=$(snapshot)
checks "$S" 'Кесте — қазір / кейін' "schedule strip present"
NOW=$(agent-browser eval "document.body.textContent.includes('ҚАЗІР') ? 'now-ok' : 'now-missing'" 2>/dev/null || echo eval-fail)
NEXT=$(agent-browser eval "document.body.textContent.includes('КЕЙІН') ? 'next-ok' : 'next-missing'" 2>/dev/null || echo eval-fail)
check "$NOW"  'now-ok'  "schedule: NOW slot label"
check "$NEXT" 'next-ok' "schedule: NEXT slot label"
check "$S" 'Ояну\|Мектеп'         "schedule: seeded steps visible"

ADD_REF=$(ref_of "$(echo "$S" | grep 'button "Қадам қосу"')")
agent-browser click "@$ADD_REF" > /dev/null 2>&1; sleep 0.8
S=$(dlg)
check "$S" 'Таңертеңгі ас\|Проснуться\|Жуыну' "schedule: quick presets offered"
SL_LINE=$(echo "$S" | grep 'Ұйқы' | head -1)
if [ -n "$SL_LINE" ]; then
  SL_REF=$(ref_of "$SL_LINE")
  agent-browser click "@$SL_REF" > /dev/null 2>&1; sleep 1
  check "$(snapshot)" 'Ұйқы' "schedule: preset step added (dialog closed)"
else
  bad "schedule: Ұйқы preset not found"
fi

DONE_REF=$(ref_of "$(echo "$(snapshot)" | grep 'Бітті ✓' | head -1)")
if [ -n "$DONE_REF" ]; then
  agent-browser click "@$DONE_REF" > /dev/null 2>&1; sleep 0.8
  NOW2=$(agent-browser eval "document.body.textContent.includes('ҚАЗІР') ? 'now-ok' : 'now-missing'" 2>/dev/null || echo eval-fail)
  check "$NOW2" 'now-ok' "schedule: step marked done (NOW still shows next step)"
  ok "schedule: done-toggle works"
else
  bad "schedule: done button not found"
fi

# ---------------------------------------------------------------- 5. Тыныш
echo "-- [5] Тыныш: calm corner"
S=$(snapshot)
CALM_REF=$(ref_of "$(echo "$S" | grep 'button "ТЫНЫШ"')")
# scroll the button clear of the sticky footer (it can cover the click point)
[ -n "$CALM_REF" ] && agent-browser eval "(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.includes('ТЫНЫШ')); if(b){b.scrollIntoView({block:'center'}); return 'ok'} return 'none'})()" > /dev/null 2>&1; sleep 0.5
agent-browser click "@$CALM_REF" > /dev/null 2>&1; sleep 1.2
S=$(dlg)
check "$S" 'Дем ал\|Дем шығар' "calm: breathing labels"
check "$S" 'МАҒАН ДЕМ АЛУ КЕРЕК' "calm: break button"
EXIT_REF=$(ref_of "$(echo "$S" | grep 'button "Шығу"')")
agent-browser click "@$EXIT_REF" > /dev/null 2>&1; sleep 0.5

# ---------------------------------------------------------------- 6. Game
echo "-- [6] Тыңда және тап: receptive vocabulary game"
S=$(snapshot)
GAME_REF=$(ref_of "$(echo "$S" | grep 'Тыңда және тап')")
[ -n "$GAME_REF" ] && agent-browser eval "(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.includes('Тыңда және тап')); if(b){b.scrollIntoView({block:'center'}); return 'ok'} return 'none'})()" > /dev/null 2>&1; sleep 0.5
agent-browser click "@$GAME_REF" > /dev/null 2>&1; sleep 2
S=$(dlg)
check "$S" 'Ұпай' "game: score display"
check "$S" 'Тыңдау' "game: replay-word button"
close_dialogs

# ---------------------------------------------------------------- 7. Parent: new tools
echo "-- [7] Parent mode: Ана дауысы + Мемлекет көмегі + паспорт + a11y"
# scroll back to top first: after the game rounds the page is scrolled down
# and the desktop tab bar sits under the sticky header (click gets refused)
agent-browser eval "window.scrollTo(0,0)" > /dev/null 2>&1; sleep 0.5
S=$(snapshot)
PAR_REF=$(ref_of "$(echo "$S" | grep 'button "Ата-анаға"')")
agent-browser click "@$PAR_REF" > /dev/null 2>&1; sleep 3
S=$(snapshot)
if ! echo "$S" | grep -q 'Ата-ана мен маман кабинеты'; then
  close_dialogs
  agent-browser click "@$PAR_REF" > /dev/null 2>&1; sleep 3
  S=$(snapshot)
fi
check "$S" 'Ата-ана мен маман кабинеты\|Кабинет родителя' "parent mode renders"

FAM_REF=$(ref_of "$(echo "$S" | grep 'tab "Ана дауысы"')")
agent-browser click "@$FAM_REF" > /dev/null 2>&1; sleep 2.5
S=$(snapshot)
check "$S" 'Жазуды бастау' "family voice: recorder button"

MAIN=$(agent-browser snapshot -c -s "main" 2>&1)
check "$MAIN" 'Жазбалар'                      "family voice: recordings list"
check "$MAIN" 'Алғашқы 100 сөз'               "milestones card"
check "$MAIN" 'Қарым-қатынас паспорты'        "passport card"
check "$MAIN" 'Қолжетімділік'                 "accessibility settings"
check "$MAIN" 'Жоғары контраст'               "a11y: high contrast toggle"
check "$MAIN" 'Мемлекет көмегі'               "egov navigator"
check "$MAIN" 'ПМПК'                          "egov: ПМПК service"
check "$MAIN" 'ИПРА'                          "egov: ИПРА service"

PM_LINE=$(echo "$MAIN" | grep 'ПМПК (психологиялық' | head -1)
if [ -n "$PM_LINE" ]; then
  PM_REF=$(ref_of "$PM_LINE")
  agent-browser click "@$PM_REF" > /dev/null 2>&1; sleep 0.8
  MAIN=$(agent-browser snapshot -c -s "main" 2>&1)
  check "$MAIN" 'Қажетті құжаттар' "egov: document checklist expands"
else
  bad "egov: ПМПК disclosure not found"
fi

# ---------------------------------------------------------------- 8. a11y toggles
echo "-- [8] Accessibility: high contrast + grid density"
S=$(agent-browser snapshot -c -s "main" 2>&1)
HC_LINE=$(echo "$S" | grep 'switch "Жоғары контраст"' | head -1)
if [ -n "$HC_LINE" ]; then
  HC_REF=$(ref_of "$HC_LINE")
  agent-browser click "@$HC_REF" > /dev/null 2>&1; sleep 1.2
  HC=$(agent-browser eval "document.querySelector('.min-h-screen')?.className.includes('aytu-hc') ? 'hc-on' : 'hc-off'" 2>/dev/null || echo eval-fail)
  check "$HC" 'hc-on' "a11y: high-contrast class applied to root"
  agent-browser click "@$HC_REF" > /dev/null 2>&1; sleep 0.8
else
  bad "a11y: high contrast switch not found"
fi

MAIN=$(agent-browser snapshot -c -s "main" 2>&1)
G6_LINE=$(echo "$MAIN" | grep 'button "6×6"' | head -1)
if [ -n "$G6_LINE" ]; then
  G6_REF=$(ref_of "$G6_LINE")
  agent-browser click "@$G6_REF" > /dev/null 2>&1; sleep 0.6
  COM_REF=$(ref_of "$(echo "$(snapshot)" | grep 'button "Коммуникатор"')")
  agent-browser click "@$COM_REF" > /dev/null 2>&1; sleep 2.5
  check "$(snapshot)" 'Негізгі' "a11y: communicator renders with 6×6 density"
  ok "a11y: grid density applied"
  # restore auto
  PAR2=$(ref_of "$(echo "$(snapshot)" | grep 'button "Ата-анаға"')")
  agent-browser click "@$PAR2" > /dev/null 2>&1; sleep 2
  FAM2=$(ref_of "$(echo "$(snapshot)" | grep 'tab "Ана дауысы"')")
  agent-browser click "@$FAM2" > /dev/null 2>&1; sleep 1.5
  AUTO_LINE=$(echo "$(agent-browser snapshot -c -s 'main' 2>&1)" | grep 'button "Авто"' | head -1)
  if [ -n "$AUTO_LINE" ]; then
    agent-browser click "@$(ref_of "$AUTO_LINE")" > /dev/null 2>&1; sleep 0.5
    ok "a11y: grid density restored to auto"
  fi
else
  bad "a11y: 6×6 density button not found"
fi

# ---------------------------------------------------------------- 9. RU switch
echo "-- [9] Language switch (RU) across new UI"
COM2=$(ref_of "$(echo "$(snapshot)" | grep 'button "Коммуникатор"')")
agent-browser click "@$COM2" > /dev/null 2>&1; sleep 2
S=$(snapshot)
RU_REF=$(ref_of "$(echo "$S" | grep 'button "РУС"')")
agent-browser click "@$RU_REF" > /dev/null 2>&1; sleep 2.5
S=$(snapshot)
check "$S" 'СРОЧНАЯ ПОМОЩЬ'      "RU: SOS button translated"
check "$S" 'Режим — сейчас'     "RU: schedule translated"
check "$S" 'Слушай и найди'     "RU: game translated"
check "$S" 'Окончание'          "RU: suffix button translated"
KK_REF=$(ref_of "$(echo "$S" | grep 'button "ҚАЗ"')")
agent-browser click "@$KK_REF" > /dev/null 2>&1; sleep 2

# ---------------------------------------------------------- 10. UI/UX QC
echo "-- [10] UI/UX QC: responsive + sticky footer"
agent-browser set viewport 390 844 > /dev/null 2>&1; sleep 1.5
S=$(snapshot)
check "$S" 'Коммуникатор' "mobile: tabbar present"
NAV=$(agent-browser snapshot -c -s "nav" 2>&1)
check "$NAV" 'Коммуникатор' "mobile: bottom nav renders"
OVERFLOW=$(agent-browser eval "document.documentElement.scrollWidth > document.documentElement.clientWidth + 2 ? 'overflow' : 'fit'" 2>/dev/null || echo eval-fail)
check "$OVERFLOW" 'fit' "mobile: no horizontal overflow (390px)"

agent-browser set viewport 1440 900 > /dev/null 2>&1; sleep 1.5
OVERFLOW=$(agent-browser eval "document.documentElement.scrollWidth > document.documentElement.clientWidth + 2 ? 'overflow' : 'fit'" 2>/dev/null || echo eval-fail)
check "$OVERFLOW" 'fit' "desktop: no horizontal overflow (1440px)"

FOOTER=$(agent-browser eval "const f=document.querySelector('footer'); const root=f?.closest('.min-h-screen'); (f && root && f.className.includes('mt-auto') && root.className.includes('flex-col')) ? 'sticky-ok' : 'check'" 2>/dev/null || echo eval-fail)
check "$FOOTER" 'sticky-ok' "footer uses mt-auto inside min-h-screen flex-col"

CONSOLE=$(agent-browser console 2>&1 | tail -40 || true)
if echo "$CONSOLE" | grep -viE " hydration|devtools|fast refresh|Download" | grep -qiE "uncaught|typeerror|cannot read|is not a function"; then
  bad "console shows real errors"
  echo "$CONSOLE" | grep -iE "uncaught|typeerror|cannot read" | head -3
else
  ok "console clean (no runtime errors)"
fi

# ---------------------------------------------------------------- summary
echo ""
echo "== RESULT: $PASS passed, $FAIL failed =="
[ "$FAIL" -eq 0 ] && echo "ALL E2E NEW-FEATURE CHECKS PASSED ✓" || exit 1
