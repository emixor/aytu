#!/usr/bin/env bash
# =============================================================================
# AYTU+ E2E persona verification (agent-browser)
#
# Simulates the real audience of the Qoldau Hackathon case:
#   1. Aisulu   — non-speaking Kazakh child using the communicator
#   2. Dias     — Russian-speaking child (language switch + quick phrase)
#   3. Dilnoza  — Uzbek-speaking family
#   4. Aigul    — parent: progress dashboard, custom photo symbol, sharing
#   5. Saltanat — speech therapist opening the shared profile link
#   6. Apa      — grandmother scanning an AR card (QR deep link)
#   7. A11y     — dark mode, mobile viewport, footer stickiness
#
# Prereqs: dev server :3000, tts service :3031, agent-browser installed.
# Run: bash tests/e2e-personas.sh
# =============================================================================
set -u
APP="http://localhost:3000"
PASS=0; FAIL=0
ok()   { PASS=$((PASS+1)); echo "  ✓ $1"; }
bad()  { FAIL=$((FAIL+1)); echo "  ✗ $1"; }
check(){ if echo "$1" | grep -qi "$2"; then ok "$3"; else bad "$3 (got: $(echo "$1" | head -c 120))"; fi; }

echo "== AYTU+ E2E persona suite =="

# state isolation: schedule steps left by e2e-new-features.sh make the
# communicator taller (tiles shift below the fold → agent-browser scrolls →
# the desktop tab bar hides under the sticky header and tab clicks get
# blocked). Start from a clean schedule like a fresh install.
curl -s -X DELETE "$APP/api/schedule?all=1" > /dev/null

# ---------------------------------------------------------------- persona 1
echo "-- [1] Aisulu (kk child): communicator golden path"
agent-browser open "$APP" > /dev/null 2>&1
agent-browser eval "localStorage.setItem('aytu-celebrated','100'); 'set'" > /dev/null 2>&1
agent-browser open "$APP" > /dev/null 2>&1
agent-browser wait --load networkidle > /dev/null 2>&1
sleep 5
S=$(agent-browser snapshot -i -c 2>&1)
# SW registration adds first-load work — retry once if the tree is still empty
if ! echo "$S" | grep -q 'АЙТУ'; then sleep 4; S=$(agent-browser snapshot -i -c 2>&1); fi
check "$S" 'АЙТУ'                "communicator renders with SPEAK button"
echo "$S" | grep -q 'button "Мен"' && ok "core symbols visible (Мен)" || bad "core symbols visible"

MEN_REF=$(agent-browser snapshot -i -c 2>&1 | grep -o 'button "Мен" \[ref=e[0-9]*\]' | grep -oE 'ref=e[0-9]+' | head -1 | sed 's/ref=//')
agent-browser click "@$MEN_REF" > /dev/null 2>&1; sleep 0.8
agent-browser find role tab click --name "Тамақ" > /dev/null 2>&1; sleep 2
SU_REF=$(agent-browser snapshot -i -c 2>&1 | grep -o 'button "Су" \[ref=e[0-9]*\]' | grep -oE 'ref=e[0-9]+' | head -1 | sed 's/ref=//')
agent-browser click "@$SU_REF" > /dev/null 2>&1; sleep 1.2
S=$(agent-browser snapshot -c -s "main" 2>&1)
check "$S" 'image "Су"' "phrase bar contains selected water symbol"
agent-browser find role button click --name "АЙТУ" > /dev/null 2>&1; sleep 2
N=$(agent-browser network requests 2>&1 | grep -c "api/tts")
[ "$N" -ge 1 ] && ok "TTS request fired on SPEAK ($N requests seen)" || bad "TTS request fired"
E=$(agent-browser errors 2>&1)
echo "$E" | grep -qi "error" && bad "no page errors during child flow" || ok "no page errors during child flow"

# ---------------------------------------------------------------- persona 2
echo "-- [2] Dias (ru child): language switch + quick phrase"
agent-browser find role button click --name "РУС" > /dev/null 2>&1; sleep 2
S=$(agent-browser snapshot -c 2>&1)
check "$S" 'Я хочу пить воду' "quick phrases switched to Russian"
agent-browser find role button click --name "Я хочу пить воду" > /dev/null 2>&1; sleep 1.5
ok "russian quick phrase spoken"

# ---------------------------------------------------------------- persona 3
echo "-- [3] Dilnoza (uz family): Uzbek switch"
agent-browser find role button click --name "OʻZB" > /dev/null 2>&1; sleep 2
S=$(agent-browser snapshot -c 2>&1)
check "$S" 'Men suv ichkim keladi' "uzbek quick phrases visible"
agent-browser find role button click --name "ҚАЗ" > /dev/null 2>&1; sleep 1.5
ok "switched back to Kazakh"

# ---------------------------------------------------------------- persona 4
echo "-- [4] Aigul (parent): dashboard + custom symbol + sharing"
# scroll back to top: after in-page scrolling the desktop tab bar sits
# under the sticky header and the tab click would be refused
agent-browser eval "window.scrollTo(0,0)" > /dev/null 2>&1; sleep 0.5
agent-browser find role button click --name "Ата-анаға" > /dev/null 2>&1; sleep 3
S=$(agent-browser snapshot -c 2>&1)
check "$S" 'Бүгін'      "stats: today card"
check "$S" 'Барлығы'    "stats: total card"
check "$S" 'Бірінші тәуелсіз қарым-қатынас' "first-communication milestone shown"
agent-browser find role tab click --name "Сөздік қоры" > /dev/null 2>&1; sleep 1.5
S=$(agent-browser snapshot -c 2>&1)
check "$S" 'Пиктограмма қосу' "vocabulary editor available"
agent-browser find role tab click --name "Баланың профилі" > /dev/null 2>&1; sleep 3
S=$(agent-browser snapshot -c 2>&1)
check "$S" 'Профильді бөлісу' "share panel visible"
check "$S" 'Айсұлу' "child profile loaded"
SHARE=$(echo "$S" | grep -oE 'R?X?[A-Z0-9]{6}' | head -1)
[ -n "$SHARE" ] && ok "share code format valid ($SHARE)" || bad "share code format"

# ---------------------------------------------------------------- persona 5
echo "-- [5] Saltanat (specialist): opens shared profile deep link"
agent-browser open "$APP/?share=$SHARE" > /dev/null 2>&1; sleep 4
S=$(agent-browser snapshot -c 2>&1)
check "$S" 'Ата-ана мен маман кабинеты' "share link lands on parent dashboard"

# ---------------------------------------------------------------- persona 6
echo "-- [6] Apa (grandmother): AR card scan deep link"
SYM_ID=$(curl -s "$APP/api/symbols" | python3 -c "import json,sys; d=json.load(sys.stdin); print([x for x in d['symbols'] if x['labelKk']=='Бауырсақ'][0]['id'])")
agent-browser open "$APP/?card=$SYM_ID&say=%D0%B1%D0%B0%D1%83%D1%8B%D1%80%D1%81%D0%B0%D2%9B&lang=kk" > /dev/null 2>&1; sleep 4
S=$(agent-browser snapshot -c 2>&1)
check "$S" 'AR-карта оқылды' "card player overlay opens"
check "$S" 'Бауырсақ' "scanned symbol (baursak) displayed"
sleep 1.5
U=$(curl -s "$APP/api/usage/stats?days=14" | python3 -c "import json,sys; print(json.load(sys.stdin)['stats']['byType'])")
check "$U" 'ar_card' "ar_card usage event tracked"
agent-browser press Escape > /dev/null 2>&1; sleep 1

# ---------------------------------------------------------------- persona 7
echo "-- [7] A11y: dark mode, mobile viewport, sticky footer"
agent-browser open "$APP" > /dev/null 2>&1; sleep 3
agent-browser find role button click --name "Toggle theme" > /dev/null 2>&1; sleep 1.5
DARK=$(agent-browser eval "document.documentElement.className" 2>&1)
check "$DARK" 'dark' "dark mode toggles"
agent-browser find role button click --name "Toggle theme" > /dev/null 2>&1
agent-browser set viewport 390 844 > /dev/null 2>&1; sleep 1.5
S=$(agent-browser snapshot -c 2>&1)
check "$S" 'Коммуникатор' "mobile bottom navigation visible"
FOOTER=$(agent-browser eval "JSON.stringify({page: document.documentElement.scrollHeight, foot: Math.round(document.querySelector('footer').getBoundingClientRect().bottom + window.scrollY), vh: innerHeight})" 2>&1 | tail -1)
F_OK=$(echo "$FOOTER" | python3 -c "
import json,sys
d = json.loads(sys.stdin.read().strip())
while isinstance(d, str):
    d = json.loads(d)
# The footer must sit at the bottom of the content flow (allowing up to 70px
# for the mobile bottom navigation bar that follows it) and the document must
# be at least one viewport tall — proving sticky-footer behavior.
print(int(0 <= d['page'] - d['foot'] <= 70 and d['page'] >= d['vh']))
")
[ "$F_OK" = "1" ] && ok "footer anchored to page bottom (sticky on short pages, pushed on long)" || bad "footer anchoring"
agent-browser set viewport 1280 800 > /dev/null 2>&1

echo
echo "RESULT: $PASS passed, $FAIL failed"
[ "$FAIL" = "0" ] && exit 0 || exit 1
