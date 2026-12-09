#!/usr/bin/env bash
# =============================================================================
# AYTU+ E2E — Judges presentation tab + API docs (session 6)
#
# Covers:
#   1) tab bar shows 6 tabs incl. Жюри (kk) / Жюри (ru) / Hakamlar (uz)
#   2) judges tab renders: hero badges, stats strip, project card, demo steps,
#      what's built, differentiation, rubric table, pilot, links
#   3) demo-step navigation buttons actually switch tabs
#   4) API Docs link opens /api/docs (new tab target) — page loads with
#      swagger container in this browser via direct navigation
#   5) language switch: heading text changes kk -> ru -> uz
#   6) known-models dropdown in Voice Manager: opens, lists 9 entries,
#      selecting one auto-fills URL + name; custom typing still possible
#   7) mobile 390px: no horizontal overflow on judges tab
#   8) zero console/page errors
#
# Prereqs: dev server :3000, aytu-tts :3031, agent-browser installed.
# Run: bash tests/e2e-judges.sh
# =============================================================================
set -u
APP="http://localhost:3000"
PASS=0; FAIL=0
ok()   { PASS=$((PASS+1)); echo "  ✓ $1"; }
bad()  { FAIL=$((FAIL+1)); echo "  ✗ $1"; }
check(){ if echo "$1" | grep -q "$2"; then ok "$3"; else bad "$3 (got: $(echo "$1" | head -c 200))"; fi }
ref_of(){ echo "$1" | grep -oE 'ref=e[0-9]+' | head -1 | sed 's/ref=//'; }
ev(){ agent-browser eval "$1" 2>/dev/null | python3 -c 'import json,sys; s=sys.stdin.read().strip(); print(json.loads(s) if s else "")' 2>/dev/null || echo eval-fail; }

echo "== AYTU+ E2E: Judges tab + API docs =="

agent-browser close > /dev/null 2>&1
agent-browser set viewport 1280 800 > /dev/null 2>&1
curl -s -X PUT "$APP/api/profile" -H "Content-Type: application/json" -d '{"language":"kk","voiceEngine":"auto"}' > /dev/null

agent-browser open "$APP" > /dev/null 2>&1
agent-browser wait --load networkidle > /dev/null 2>&1; sleep 2
agent-browser eval "localStorage.setItem('aytu-celebrated','100'); 'ok'" > /dev/null 2>&1
agent-browser open "$APP" > /dev/null 2>&1
agent-browser wait --load networkidle > /dev/null 2>&1; sleep 3

# [1] six tabs in the bar
S=$(agent-browser snapshot -i -c 2>&1)
check "$S" "Жюри" "tab bar contains Жюри (kk)"
NB=$(ev "document.querySelectorAll('nav[aria-label] > div > button').length")
check "$NB" "^6$" "six tabs rendered (got $NB)"

# [2] open judges tab
JREF=$(ref_of "$(echo "$S" | grep 'Жюри')")
agent-browser click "@$JREF" > /dev/null 2>&1; sleep 2.5
B=$(agent-browser snapshot -c 2>&1)
check "$B" "Qoldau Hackathon 2026" "hero badge: hackathon name"
check "$B" "MVP" "hero badge: MVP"
check "$B" "57.2%" "stats strip: 57.2%"
check "$B" "44.6%" "stats strip: 44.6%"
check "$B" "190+" "stats strip: 190+ tests"
check "$B" "Жобалық карточка" "project card section"
check "$B" "BMC Public Health 2025" "evidence source cited"
check "$B" "Тірек демонстрация" "demo steps section"
check "$B" "Не жасалды" "what's built section"
check "$B" "Uʻnim" "differentiation mentions Uʻnim honestly"
check "$B" "Инновация" "rubric table present"
check "$B" "Asyl Miras" "pilot path: Asyl Miras"
check "$B" "aytu-delta.vercel.app" "links: main deploy"
check "$B" "aytu-tts.onrender.com" "links: voice API"

# [3] demo-step button navigates to communicator
NAV=$(ev "(() => { const btns=[...document.querySelectorAll('button')]; const b=btns.find(x=>x.textContent.includes('Ашу')); if(!b) return 'nobtn'; b.click(); return 'clicked'; })()")
sleep 1.5
TAB=$(ev "JSON.stringify({c: !!document.querySelector('[class*=grid] button, main button')})")
S2=$(agent-browser snapshot -i -c 2>&1)
check "$S2" "АЙТУ" "demo-step Ашу navigated to communicator (АЙТУ visible)"

# back to judges
S2b=$(agent-browser snapshot -i -c 2>&1)
J2=$(ref_of "$(echo "$S2b" | grep 'Жюри')")
agent-browser click "@$J2" > /dev/null 2>&1; sleep 2

# [4] API docs page loads with swagger container
agent-browser open "$APP/api/docs" > /dev/null 2>&1
agent-browser wait --load networkidle > /dev/null 2>&1; sleep 3
D=$(ev "JSON.stringify({t: document.title, s: !!document.getElementById('swagger'), h: !!document.getElementById('aytu-header')})")
check "$D" "API — Docs" "docs page title"
check "$D" '"s":true' "docs page has swagger container"
agent-browser open "$APP" > /dev/null 2>&1
agent-browser wait --load networkidle > /dev/null 2>&1; sleep 2

# [5] language switch changes the judges heading
S3=$(agent-browser snapshot -i -c 2>&1)
J3=$(ref_of "$(echo "$S3" | grep 'Жюри')")
agent-browser click "@$J3" > /dev/null 2>&1; sleep 1.5
H_KK=$(ev "document.querySelector('h1')?.textContent || ''")
check "$H_KK" "үштілді" "kk heading"
agent-browser find text "РУС" click > /dev/null 2>&1; sleep 1.2
H_RU=$(ev "document.querySelector('h1')?.textContent || ''")
check "$H_RU" "триязычная" "ru heading"
agent-browser find text "OʻZB" click > /dev/null 2>&1; sleep 1.2
H_UZ=$(ev "document.querySelector('h1')?.textContent || ''")
check "$H_UZ" "uch tilli" "uz heading"

# [6] known-models dropdown in Sound Lab (uz UI: Ovoz laboratoriyasi)
S4=$(agent-browser snapshot -i -c 2>&1)
L4=$(ref_of "$(echo "$S4" | grep 'Ovoz laboratoriyasi\|Лаборатория голоса\|Дауыс лабораториясы')")
agent-browser click "@$L4" > /dev/null 2>&1; sleep 3
S5=$(agent-browser snapshot -i -c 2>&1)
UBTN=$(ref_of "$(echo "$S5" | grep -E 'URL dan oʻrnatish|Установить по URL|URL-дан орнату')")
agent-browser click "@$UBTN" > /dev/null 2>&1; sleep 1.5
S6=$(agent-browser snapshot -i -c 2>&1)
check "$S6" "Maʼlum modellar\|Известные модели\|Дайын модельдер" "known-models select rendered"
KREF=$(ref_of "$(echo "$S6" | grep -E 'Maʼlum modellar|Известные модели|Дайын модельдер')")
agent-browser click "@$KREF" > /dev/null 2>&1; sleep 1.2
OPTS=$(agent-browser snapshot -i -c 2>&1)
check "$OPTS" "Issai" "dropdown lists Issai"
check "$OPTS" "Raya" "dropdown lists Raya"
check "$OPTS" "Irina" "dropdown lists Irina"
check "$OPTS" "Facebook MMS" "dropdown lists MMS"
# pick Issai (first option) and verify autofill
agent-browser find text "Issai — Қазақша / Kazakh" click > /dev/null 2>&1; sleep 1
AF=$(ev "JSON.stringify({u: (document.getElementById('vm-url')||{}).value||'', n: (document.getElementById('vm-name')||{}).value||''})")
check "$AF" "kk_KZ-issai-high.onnx" "autofill: URL set"
check "$AF" '"n":"kk-issai"' "autofill: name set"
# custom typing still possible (input is editable)
agent-browser eval "const i=document.getElementById('vm-url'); const s=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; s.call(i,'https://example.com/custom.onnx'); i.dispatchEvent(new Event('input',{bubbles:true})); 'ok'" > /dev/null 2>&1
CU=$(ev "(document.getElementById('vm-url')||{}).value||''")
check "$CU" "custom.onnx" "custom URL typing still works"

# [7] mobile 390px judges tab — no overflow
agent-browser set viewport 390 780 > /dev/null 2>&1
agent-browser open "$APP" > /dev/null 2>&1
agent-browser wait --load networkidle > /dev/null 2>&1; sleep 2
SM=$(agent-browser snapshot -i -c 2>&1)
JM=$(ref_of "$(echo "$SM" | grep 'Жюри\|Hakamlar')")
agent-browser click "@$JM" > /dev/null 2>&1; sleep 2
OV=$(ev "String(document.documentElement.scrollWidth <= 392)")
check "$OV" "true" "390px: no horizontal overflow on judges tab"

# [8] zero page errors (fresh buffer via reload on judges)
agent-browser errors --clear > /dev/null 2>&1
agent-browser reload > /dev/null 2>&1
agent-browser wait --load networkidle > /dev/null 2>&1; sleep 2.5
ERRS=$(agent-browser errors 2>&1)
check "$ERRS" "^$" "zero page errors"

echo
echo "RESULT: $PASS pass, $FAIL fail"
[ "$FAIL" -eq 0 ] && echo "ALL GREEN" || exit 1
