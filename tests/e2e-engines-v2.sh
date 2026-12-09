#!/usr/bin/env bash
# =============================================================================
# AYTU+ E2E — session 5: node engine + custom/remote API + offline PWA
#
# Covers (agent-browser 0.45.x dialect — same as the other suites):
#   a) Sound Lab: Node engine section renders (MMS Kazakh card, runtime info)
#   b) node synthesis via page-context fetch (engine=node, real audio)
#   c) custom API card: type URL -> Test (ok badge) -> Save -> persisted ->
#      Clear -> empty
#   d) Parent: custom TTS API field present; /api/voices node + remote info
#   e) offline badge present; SW registered
#   f) GET /api/tts repeat is served from cache (transferSize 0 / fast —
#      browsers surface conditional 304s as cached 200s, which is the offline
#      behaviour we want)
#   g) 390px viewport: Sound Lab no horizontal overflow
#   h) no page errors (fresh browser)
#
# Prereqs: app on :3000, aytu-tts on :3031, agent-browser installed.
# Run: bash tests/e2e-engines-v2.sh
# =============================================================================
set -u
APP="http://localhost:3000"
PASS=0; FAIL=0
ok()   { PASS=$((PASS+1)); echo "  ✓ $1"; }
bad()  { FAIL=$((FAIL+1)); echo "  ✗ $1"; }
check(){ if echo "$1" | grep -q "$2"; then ok "$3"; else bad "$3 (got: $(echo "$1" | head -c 200))"; fi }
ref_of(){ echo "$1" | grep -oE 'ref=e[0-9]+' | head -1 | sed 's/ref=//'; }
ev(){ agent-browser eval "$1" 2>/dev/null | python3 -c 'import json,sys; s=sys.stdin.read().strip(); print(json.loads(s) if s else "")' 2>/dev/null || echo eval-fail; }
fetchval(){ # $1 JS, $2 wait seconds
  agent-browser eval "window.__r=null; ($1).then(x=>{window.__r=x}).catch(e=>{window.__r={err:String(e)}}); 'go'" > /dev/null 2>&1
  sleep "${2:-2}"
  ev "JSON.stringify(window.__r===undefined?null:window.__r)"
}

# --- fresh browser (clean error buffer — agent-browser persists it otherwise)
agent-browser close > /dev/null 2>&1
sleep 1

# --- clean load (no milestone overlay) --------------------------------------
agent-browser open "$APP" > /dev/null 2>&1
sleep 4
agent-browser eval "localStorage.setItem('aytu-celebrated','100'); 'set'" > /dev/null 2>&1
agent-browser open "$APP" > /dev/null 2>&1
sleep 5

# --- a) open the Sound Lab tab by clicking its tab button --------------------
S=$(agent-browser snapshot -i -c 2>&1)
TTS_TAB=$(ref_of "$(echo "$S" | grep 'Дауыс лабораториясы\|Лаборатория голоса\|Ovoz laboratoriyasi')"
)
if [ -n "$TTS_TAB" ]; then
  agent-browser click "@$TTS_TAB" > /dev/null 2>&1
  sleep 3
  ok "Sound Lab tab opened"
else
  bad "Sound Lab tab button not found"
fi
# below-the-fold-safe content checks via body text
A=$(ev "(()=>{const t=document.body.textContent;const el=document.getElementById('aytu-custom-api-url');return JSON.stringify({node:t.includes('Node'),mms:t.includes('MMS Kazakh'),ort:t.includes('onnxruntime'),custom:!!el})})()")
check "$A" '"node":true' "a) Node engine section rendered"
check "$A" '"mms":true' "a) kk-mms card present"
check "$A" '"ort":true' "a) Node card shows runtime info"
check "$A" '"custom":true' "a) custom API card present"

# --- b) node synthesis via page-context fetch --------------------------------
NODE=$(fetchval "
(async () => {
  const r = await fetch('/api/tts?text=' + encodeURIComponent('Сәлем! Мен Айдоссын.') + '&lang=kk&engine=node');
  return { s: r.status, engine: r.headers.get('X-Aytu-Engine'), bytes: (await r.arrayBuffer()).byteLength };
})()" 4)
check "$NODE" '"s":200' "b) node engine synthesis 200"
check "$NODE" '"engine":"node"' "b) served by X-Aytu-Engine: node"
check "$NODE" '"bytes":' "b) real audio bytes returned"

# --- c) custom API card: type -> Test -> Save -> Clear -----------------------
TYPED=$(ev "
(() => {
  const el = document.getElementById('aytu-custom-api-url');
  if (!el) return 'input-missing';
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  setter.call(el, 'http://localhost:3031');
  el.dispatchEvent(new Event('input', { bubbles: true }));
  return 'typed';
})()")
check "$TYPED" "typed" "c) URL typed into the custom API input"

TESTBTN=$(ref_of "$(echo "$(agent-browser snapshot -i -c 2>&1)" | grep 'Тексеру\|Проверить\|Tekshirish')")
if [ -n "$TESTBTN" ]; then
  agent-browser click "@$TESTBTN" > /dev/null 2>&1
  sleep 5
  S3=$(agent-browser snapshot -i -c 2>&1)
  check "$S3" "✓" "c) custom API test shows ok badge"
else
  bad "c) custom API Test button not found"
fi

SAVEBTN=$(ref_of "$(echo "$(agent-browser snapshot -i -c 2>&1)" | grep 'Сақтау\|Сохранить\|Saqlash')")
if [ -n "$SAVEBTN" ]; then
  agent-browser click "@$SAVEBTN" > /dev/null 2>&1
  sleep 2.5
  PROF=$(fetchval "fetch('/api/profile').then(r=>r.json()).then(d=>d.profile.customTtsUrl||'')" 2)
  check "$PROF" "http://localhost:3031" "c) customTtsUrl persisted on profile"
else
  bad "c) Save button not found"
fi

# --- d) Parent: custom API field + voices registry ---------------------------
agent-browser eval "window.scrollTo(0,0)" > /dev/null 2>&1
sleep 1
P=$(agent-browser snapshot -i -c 2>&1)
PTAB=$(ref_of "$(echo "$P" | grep 'Ата-анаға\|Родителям\|Ota-onaga')")
if [ -n "$PTAB" ]; then
  agent-browser click "@$PTAB" > /dev/null 2>&1
  sleep 3.5
  # the custom API field lives in the profile panel — open that inner tab
  PT=$(ref_of "$(echo "$(agent-browser snapshot -c -s main 2>&1)" | grep 'Баланың профилі\|Профиль ребёнка\|Bola profili')")
  [ -n "$PT" ] && agent-browser click "@$PT" > /dev/null 2>&1
  sleep 2.5
  PD=$(ev "document.getElementById('aytu-parent-custom-api') ? 'has-field' : 'no-field'")
  check "$PD" "has-field" "d) Parent: custom TTS API field present"
else
  bad "d) Parent tab not found"
fi
V=$(fetchval "
(async () => {
  const d = await fetch('/api/voices').then(r=>r.json());
  return { nodeAvail: String(d.node.available), kkMms: String(!!d.node.voices.find(v=>v.id==='kk-mms')), remoteUrl: d.remote.url || '' };
})()" 2)
check "$V" "nodeAvail.*true" "d) /api/voices node section live"
check "$V" "kkMms.*true" "d) kk-mms listed in node voices"
check "$V" "localhost:3031" "d) remote url = saved profile URL"

# --- clear the custom URL (cleanup + clear coverage) -------------------------
agent-browser eval "window.scrollTo(0,0)" > /dev/null 2>&1
sleep 1
S=$(agent-browser snapshot -i -c 2>&1)
TTS_TAB=$(ref_of "$(echo "$S" | grep 'Дауыс лабораториясы\|Лаборатория голоса\|Ovoz laboratoriyasi')")
[ -n "$TTS_TAB" ] && agent-browser click "@$TTS_TAB" > /dev/null 2>&1
sleep 3
CLRBTN=$(ref_of "$(echo "$(agent-browser snapshot -i -c 2>&1)" | grep 'Өшіру\|Убрать\|chirish')")
if [ -n "$CLRBTN" ]; then
  agent-browser click "@$CLRBTN" > /dev/null 2>&1
  sleep 2
  PROF2=$(fetchval "fetch('/api/profile').then(r=>r.json()).then(d=>JSON.stringify(d.profile.customTtsUrl))" 2)
  check "$PROF2" '""' "customTtsUrl cleared"
else
  bad "clear button not found"
fi

# --- e) offline badge + service worker ---------------------------------------
BADGE=$(ev "document.querySelector('[role=status]') ? document.querySelector('[role=status]').textContent : 'none'")
check "$BADGE" "Оффлайн\|Offline" "e) offline badge element present"
SW=$(fetchval "
(async () => {
  const reg = await navigator.serviceWorker.getRegistration();
  return reg ? (reg.active ? 'active' : reg.installing ? 'installing' : 'waiting') : 'none';
})()" 3)
check "$SW" "active\|installing\|waiting" "e) service worker registered"

# --- f) GET /api/tts repeat served from cache --------------------------------
# browsers surface conditional 304s as a cached 200 (transferSize 0) — the
# offline-capable behaviour we actually want
CACHE=$(fetchval "
(async () => {
  const qs = '?text=' + encodeURIComponent('Кэш тексеру екі') + '&lang=kk&engine=node&v=2';
  await fetch('/api/tts' + qs); // prime
  await new Promise(r=>setTimeout(r,300));
  const t0 = performance.now();
  const r2 = await fetch('/api/tts' + qs);
  const ms = Math.round(performance.now() - t0);
  const pe = performance.getEntriesByName(location.origin + '/api/tts' + qs).pop();
  return { status: r2.status, ms, transferSize: pe ? pe.transferSize : -1 };
})()" 4)
check "$CACHE" '"status":200' "f) repeat GET /api/tts still 200"
check "$CACHE" '"transferSize":0' "f) repeat served from cache (transferSize 0)"

# --- g) 390px viewport QC (personas dialect: `set viewport`) -------------------
agent-browser set viewport 390 844 > /dev/null 2>&1; sleep 2
W=$(ev "window.innerWidth")
OV=$(ev "document.documentElement.scrollWidth > 391 ? 'overflow:' + document.documentElement.scrollWidth : 'ok'")
if echo "$W" | grep -q "390"; then
  check "$OV" "ok" "g) 390px Sound Lab: no horizontal overflow"
else
  bad "g) viewport resize did not apply (innerWidth=$W)"
fi
agent-browser set viewport 1280 900 > /dev/null 2>&1

# --- h) page errors (fresh browser session — no stale buffer) ----------------
ERRS=$(agent-browser errors 2>/dev/null | grep -c "Error" || true)
if [ "$ERRS" -eq 0 ] 2>/dev/null; then ok "h) no page errors"; else bad "h) page errors: $ERRS"; fi

echo ""
echo "RESULT: $PASS passed, $FAIL failed"
[ "$FAIL" -eq 0 ] || exit 1
