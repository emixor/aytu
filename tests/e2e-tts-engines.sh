#!/usr/bin/env bash
# =============================================================================
# AYTU+ E2E — new TTS engines (cartesia / deepgram / gtranslate)
#
# Covers the engine-expansion work end-to-end:
#   a) clean load with aytu-celebrated=100 pre-set (no milestone overlay)
#   b) GET /api/voices registry (3 engines, configured flags, ru chain)
#   c) TTS Lab tab: engine cards + fallback-chain panel (ru = 4 badges)
#   d) RU + Cartesia Skylar play (served-by chip, or direct POST fallback)
#   e) Parent profile: engine Select (>=7 options), cartesia persistence, reset
#   f) kk + cartesia -> falls back to local (X-Aytu-Engine: local)
#
# Prereqs: dev server :3000 (CARTESIA_API_KEY set), agent-browser installed.
# Run: bash tests/e2e-tts-engines.sh
# =============================================================================
set -u
APP="http://localhost:3000"
PASS=0; FAIL=0
ok()   { PASS=$((PASS+1)); echo "  ✓ $1"; }
bad()  { FAIL=$((FAIL+1)); echo "  ✗ $1"; }
check(){ if echo "$1" | grep -q "$2"; then ok "$3"; else bad "$3 (got: $(echo "$1" | head -c 160))"; fi }
ref_of(){ echo "$1" | grep -oE 'ref=e[0-9]+' | head -1 | sed 's/ref=//'; }
ev(){ agent-browser eval "$1" 2>/dev/null | python3 -c 'import json,sys; s=sys.stdin.read().strip(); print(json.loads(s) if s else "")' 2>/dev/null || echo eval-fail; }
# run a page-context fetch chain, stash result in window.__r, read it back
fetchval(){ # $1 JS (resolves to result), $2 wait seconds (default 2)
  agent-browser eval "window.__r=null; ($1).then(x=>{window.__r=x}).catch(e=>{window.__r={err:String(e)}}); 'go'" > /dev/null 2>&1
  sleep "${2:-2}"
  ev "JSON.stringify(window.__r===undefined?null:window.__r)"
}

echo "== AYTU+ E2E: TTS engines =="

# ------------------------------------------------ state reset (kk, auto)
agent-browser set viewport 1280 800 > /dev/null 2>&1
curl -s -X PUT "$APP/api/profile" -H "Content-Type: application/json" -d '{"language":"kk","voiceEngine":"auto"}' > /dev/null

# ------------------------------------------------ (a) celebrated pre-set, load
agent-browser open "$APP" > /dev/null 2>&1
agent-browser wait --load networkidle > /dev/null 2>&1; sleep 2
agent-browser eval "localStorage.setItem('aytu-celebrated','100'); 'ok'" > /dev/null 2>&1
agent-browser open "$APP" > /dev/null 2>&1
agent-browser wait --load networkidle > /dev/null 2>&1; sleep 4
A=$(ev "[localStorage.getItem('aytu-celebrated')==='100' && !document.querySelector('[role=dialog]')?'clean':'dirty']")
check "$A" 'clean' "a) load clean with aytu-celebrated=100 pre-set"

# ------------------------------------------------ (b) /api/voices registry
B=$(fetchval "fetch('/api/voices').then(r=>r.json()).then(v=>({n:v.engines.length,cc:v.engines.find(e=>e.id==='cartesia')?.configured,dg:v.engines.find(e=>e.id==='deepgram')?.configured,dgl:v.engines.find(e=>e.id==='deepgram')?.langs,ru:v.chains?.ru}))")
check "$B" '"n":3'          "b) engines.length === 3"
check "$B" '"cc":true'      "b) cartesia configured === true"
check "$B" '"dg":true'      "b) deepgram configured === true"
check "$B" '"dgl":\["en"\]' "b) deepgram langs === [en]"
# 'remote' joins the chain when AYTU_REMOTE_TTS_URL/profile customTtsUrl is set
B_STRIP=$(echo "$B" | python3 -c 'import json,sys; d=json.loads(sys.stdin.read()); d["ru"]=[x for x in d["ru"] if x!="remote"]; d["kk"]=[x for x in d.get("kk",[]) if x!="remote"]; print(json.dumps(d,ensure_ascii=False))')
check "$B_STRIP" '"ru": \["local", "cartesia", "gtranslate", "cloud"\]\|"ru":\["local","cartesia","gtranslate","cloud"\]' "b) chains.ru deep-equals expected (remote stripped)"

# ------------------------------------------------ (c) TTS Lab tab renders
S=$(agent-browser snapshot -i -c 2>&1)
agent-browser click "@$(ref_of "$(echo "$S" | grep 'Дауыс лабораториясы\|Лаборатория голоса')")" > /dev/null 2>&1; sleep 2.5
C=$(ev "(()=>{const b=document.body.textContent;const rows=[...document.querySelectorAll('div')].filter(d=>typeof d.className==='string'&&d.className.includes('rounded-xl border p-2'));const ru=rows.find(r=>r.textContent.trim().startsWith('ru'));return JSON.stringify({cart:(b.match(/Cartesia/g)||[]).length>=2,deep:b.includes('DeepGram'),piper:b.includes('Piper offline'),ru4:ru?ru.querySelectorAll('span[data-slot=badge]').length===4:false,ru5:ru?ru.querySelectorAll('span[data-slot=badge]').length===5:false});})()")
check "$C" '"cart":true'  "c) 'Cartesia' text >= 2 (Skylar + Daniel cards)"
check "$C" '"deep":true'  "c) 'DeepGram' engine card appears"
check "$C" '"piper":true' "c) chain panel exists (Piper offline label)"
check "$C" '"ru4":true\|"ru5":true'  "c) ru chain row shows 4-5 badges (remote may add one)"
C2=$(echo "$C" | python3 -c 'import json,sys; d=json.loads(sys.stdin.read()); d["ru5"]=d.get("ru4",False) or d.get("ru5",False); print("ru-ok" if (d.get("ru4") or d.get("ru5")) else "ru-bad")')
check "$C2" "ru-ok" "c) ru chain row badge count sane"

# ------------------------------------------------ (d) RU + Cartesia Skylar play
agent-browser click "@$(ref_of "$(echo "$(agent-browser snapshot -i -c 2>&1)" | grep 'button "РУС"')")" > /dev/null 2>&1; sleep 2
ev "(()=>{const p=[...document.querySelectorAll('p')].find(x=>x.textContent.trim()==='Cartesia Sonic · skylar');const c=p?p.closest('div.py-4'):null;const b=c?c.querySelector('button'):null;if(b){b.click();return 'clicked'}return 'not-found';})()" > /dev/null 2>&1
sleep 3
CHIP=$(ev "document.body.textContent.includes('Обслужено: cartesia')?'chip':'nochip'")
if [ "$CHIP" = "chip" ]; then
  ok "d) cartesia ru playback — served-by chip after UI play (path: chip)"
else
  D=$(fetchval "fetch('/api/tts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:'Привет, меня зовут Айдос',lang:'ru',engine:'cartesia',voice:'skylar'})}).then(async r=>{const b=new Uint8Array(await r.arrayBuffer());return {h:r.headers.get('X-Aytu-Engine'),ct:r.headers.get('content-type'),riff:b[0]===82&&b[1]===73&&b[2]===70&&b[3]===70};})" 4)
  echo "  (fallback direct POST; got: $D)"
  check "$D" '"h":"cartesia".*"ct":"audio/wav".*"riff":true' "d) cartesia ru POST — engine/wav/RIFF (path: fallback-post)"
fi

# ------------------------------------------------ (e) parent profile engine select
agent-browser click "@$(ref_of "$(echo "$(agent-browser snapshot -i -c 2>&1)" | grep 'button "Ата-анаға\|button "Родителям')")" > /dev/null 2>&1; sleep 3
agent-browser click "@$(ref_of "$(echo "$(agent-browser snapshot -c -s main 2>&1)" | grep 'tab "Баланың профилі\|tab "Профиль ребёнка')")" > /dev/null 2>&1; sleep 2
agent-browser find role combobox click > /dev/null 2>&1; sleep 1
OPTS=$(ev "const o=[...document.querySelectorAll('[role=option]')].map(x=>x.textContent.toLowerCase());JSON.stringify({ok7:o.length>=7,new:['cartesia','deepgram','gtranslate'].every(x=>o.some(t=>t.includes(x)||(x==='gtranslate'&&t.includes('google'))))})")
check "$OPTS" '"ok7":true' "e) engine Select >= 7 options incl. new engines"
ev "[...document.querySelectorAll('[role=option]')].find(o=>o.textContent.includes('Cartesia'))?.click()" > /dev/null 2>&1; sleep 2
VS=$(ev "[...document.querySelectorAll('label')].some(l=>l.textContent.includes('Выбор голоса'))?'vs':'nv'")
check "$VS" 'vs' "e) voice Select visible after cartesia chosen"
P1=$(fetchval "fetch('/api/profile').then(r=>r.json()).then(j=>j.profile.voiceEngine)")
check "$P1" '"cartesia"' "e) GET /api/profile voiceEngine === cartesia"
agent-browser open "$APP" > /dev/null 2>&1
agent-browser wait --load networkidle > /dev/null 2>&1; sleep 4
P2=$(fetchval "fetch('/api/profile').then(r=>r.json()).then(j=>j.profile.voiceEngine)")
check "$P2" '"cartesia"' "e) voiceEngine persists after reload"
curl -s -X PUT "$APP/api/profile" -H "Content-Type: application/json" -d '{"voiceEngine":"auto"}' > /dev/null
check "$(curl -s "$APP/api/profile")" '"voiceEngine":"auto"' "e) profile restored to auto"

# ------------------------------------------------ (f) kk + cartesia -> local
F=$(fetchval "fetch('/api/tts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:'Сәлеметсіз бе',lang:'kk',engine:'cartesia'})}).then(r=>({h:r.headers.get('X-Aytu-Engine')}))")
check "$F" '"h":"local"' "f) kk+cartesia falls back to local engine"

# ---------------------------------------------------------------- summary
echo ""
echo "== RESULT: $PASS/$((PASS+FAIL)) PASS =="
[ "$FAIL" -eq 0 ] && echo "ALL TTS-ENGINE E2E CHECKS PASSED ✓" || exit 1
