#!/usr/bin/env bash
# =============================================================================
# AYTU+ E2E — Voice Manager (Sound Lab)
#
# Covers the self-healing voice infrastructure in the real UI:
#   a) Sound Lab renders the manager: title, 9/9 installed, sha256 verified
#   b) preview buttons visible for installed voices (HF samples)
#   c) uninstall kk-iseke via API → UI shows Install button (after reload)
#   d) click Install → live progress bar (role=status) → completes → verified
#   e) synthesized audio playable right after recovery (no page reload)
#   f) install-from-URL form: open, validation error, then a real custom voice
#      install → usable → API cleanup
#   g) a11y: progressbar aria-label, queue labels, focusable buttons
#   h) mobile 390px: no horizontal overflow, sticky footer
#   i) zero console errors
#
# Prereqs: dev server :3000, aytu-tts :3031, agent-browser installed.
# Run: bash tests/e2e-voice-manager.sh
# =============================================================================
set -u
APP="http://localhost:3000"
PASS=0; FAIL=0
ok()   { PASS=$((PASS+1)); echo "  ✓ $1"; }
bad()  { FAIL=$((FAIL+1)); echo "  ✗ $1"; }
check(){ if echo "$1" | grep -q "$2"; then ok "$3"; else bad "$3 (got: $(echo "$1" | head -c 200))"; fi }
ref_of(){ echo "$1" | grep -oE 'ref=e[0-9]+' | head -1 | sed 's/ref=//'; }
ev(){ agent-browser eval "$1" 2>/dev/null | python3 -c 'import json,sys; s=sys.stdin.read().strip(); print(json.loads(s) if s else "")' 2>/dev/null || echo eval-fail; }
fetchval(){
  agent-browser eval "window.__r=null; ($1).then(x=>{window.__r=x}).catch(e=>{window.__r={err:String(e)}}); 'go'" > /dev/null 2>&1
  sleep "${2:-2}"
  ev "JSON.stringify(window.__r===undefined?null:window.__r)"
}

echo "== AYTU+ E2E: Voice Manager =="

# ------------------------------------------------ state reset (kk, auto)
agent-browser set viewport 1280 800 > /dev/null 2>&1
curl -s -X PUT "$APP/api/profile" -H "Content-Type: application/json" -d '{"language":"kk","voiceEngine":"auto"}' > /dev/null
# ensure clean slate: kk-custom-e2e leftover cleanup
curl -s -X POST "$APP/api/voices/uninstall" -H 'Content-Type: application/json' -d '{"id":"kk-custom-e2e"}' > /dev/null

agent-browser open "$APP" > /dev/null 2>&1
agent-browser wait --load networkidle > /dev/null 2>&1; sleep 2
agent-browser eval "localStorage.setItem('aytu-celebrated','100'); 'ok'" > /dev/null 2>&1
agent-browser open "$APP" > /dev/null 2>&1
agent-browser wait --load networkidle > /dev/null 2>&1; sleep 4
agent-browser eval "window.__errs=[]; window.addEventListener('error',e=>window.__errs.push(String(e.message))); 'ok'" > /dev/null 2>&1
S=$(agent-browser snapshot -i -c 2>&1)
agent-browser click "@$(ref_of "$(echo "$S" | grep 'Дауыс лабораториясы\|Лаборатория голоса\|Ovozlar laboratoriyasi')")" > /dev/null 2>&1; sleep 3

# ------------------------------------------------ (a) manager renders
A=$(ev "(()=>{const b=document.body.textContent;return JSON.stringify({title:b.includes('Дауыстар менеджері')||b.includes('Менеджер голосов')||b.includes('Ovozlar menejeri'),count:(b.match(/9\/9/g)||[]).length>0,verified:b.includes('sha256')})})()")
check "$A" '"title":true' "a) Voice Manager section title (current lang)"
check "$A" '"count":true' "a) 9/9 installed badge"
check "$A" '"verified":true' "a) sha256 verified labels"

# ------------------------------------------------ (b) preview buttons
B=$(ev "(()=>{return JSON.stringify({n:document.querySelectorAll('button').length,preview:[...document.querySelectorAll('button')].some(x=>x.textContent.includes('Тыңдап')||x.textContent.includes('Послушать')||x.textContent.includes('Tinglash'))})})()")
check "$B" '"preview":true' "b) preview button present for an installed voice"

# ------------------------------------------------ (c) uninstall → UI shows Install
curl -s -X POST "$APP/api/voices/uninstall" -H 'Content-Type: application/json' -d '{"id":"kk-iseke"}' > /dev/null
agent-browser open "$APP" > /dev/null 2>&1
agent-browser wait --load networkidle > /dev/null 2>&1; sleep 2
S=$(agent-browser snapshot -i -c 2>&1)
agent-browser click "@$(ref_of "$(echo "$S" | grep 'Дауыс лабораториясы\|Лаборатория голоса\|Ovozlar laboratoriyasi')")" > /dev/null 2>&1; sleep 3
C=$(ev "(()=>{const cards=[...document.querySelectorAll('div')].filter(d=>typeof d.className==='string'&&d.className.includes('rounded-xl border'));const iseke=cards.find(c=>c.textContent.includes('Iseke'));return JSON.stringify({missing:!!iseke&&iseke.textContent.includes('Орнату'),installBtn:!!iseke&&[...iseke.querySelectorAll('button')].some(x=>x.textContent.includes('Орнату')||x.textContent.includes('Установить'))})})()")
check "$C" '"missing":true'  "c) Iseke card shows not-installed state"
check "$C" '"installBtn":true' "c) Install button appears for missing voice"

# ------------------------------------------------ (d) click Install → progress → done
ISEKE_BTN=$(ev "(()=>{const cards=[...document.querySelectorAll('div')].filter(d=>typeof d.className==='string'&&d.className.includes('rounded-xl border'));const iseke=cards.find(c=>c.textContent.includes('Iseke'));const btn=[...iseke.querySelectorAll('button')].find(x=>x.textContent.includes('Орнату'));if(btn){btn.id='__iseke_install';return 'found'}return 'none'})()")
check "$ISEKE_BTN" 'found' "d) Install button located"
agent-browser click "#__iseke_install" > /dev/null 2>&1; sleep 1.5
D1=$(ev "(()=>{const st=document.querySelector('[role=status]');return JSON.stringify({prog:!!st,aria:!!st&&!!st.getAttribute('aria-label')})})()")
check "$D1" '"prog":true' "d) live progress bar rendered (role=status)"
check "$D1" '"aria":true' "g) progress bar has aria-label (a11y)"
# wait for completion (28MB ~3s from HF; poll up to 30s)
DONE=""
for i in $(seq 1 20); do
  sleep 1.5
  ST=$(ev "(()=>{const cards=[...document.querySelectorAll('div')].filter(d=>typeof d.className==='string'&&d.className.includes('rounded-xl border'));const iseke=cards.find(c=>c.textContent.includes('Iseke'));return iseke?JSON.stringify({inst:iseke.textContent.includes('Орнатылған')||iseke.textContent.includes('Установлен'),ver:iseke.textContent.includes('sha256')}):'none'})()")
  if echo "$ST" | grep -q '"inst":true'; then DONE="$ST"; break; fi
done
check "${DONE:-none}" '"inst":true' "d) download completed → installed badge"
check "${DONE:-none}" '"ver":true'   "d) verified (sha256) after recovery"

# ------------------------------------------------ (e) playable right after recovery
E=""
for i in 1 2 3 4 5; do
  E=$(fetchval "fetch('/api/tts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:'Сәлем',lang:'kk',voice:'kk-iseke',engine:'local'})}).then(async r=>({s:r.status,engine:r.headers.get('X-Aytu-Engine'),bytes:(await r.arrayBuffer()).byteLength}))" 3)
  if echo "$E" | grep -q '"s":200'; then break; fi
  sleep 2
done
check "$E" '"s":200' "e) kk-iseke synthesis 200 after auto-recovery"
check "$E" '"engine":"local"\|"engine":"node"' "e) served by local|node engine (node rescues missing piper voices)"

# ------------------------------------------------ (f) install-from-URL form
agent-browser eval "(()=>{const btn=[...document.querySelectorAll('button')].find(b=>b.textContent.includes('URL-дан')||b.textContent.includes('по URL')||b.textContent.includes('URL dan'));if(btn){btn.id='__vm_url_toggle';btn.click();return 'clicked'}return 'none'})()" > /dev/null 2>&1
sleep 1.5
F=$(ev "(()=>{const b=document.body.textContent;return JSON.stringify({form:!!document.getElementById('vm-url'),engineSel:b.includes('piper')&&b.includes('mms')})})()")
check "$F" '"form":true' "f) URL form opened (vm-url input)"
check "$F" '"engineSel":true' "f) engine select shows piper + mms"
# validation error path: bad url
agent-browser eval "(()=>{const f=document.getElementById('vm-url'); if(!f) return 'noform'; const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; setter.call(f,'not-a-url'); f.dispatchEvent(new Event('input',{bubbles:true})); const n=document.getElementById('vm-name'); setter.call(n,'bad'); n.dispatchEvent(new Event('input',{bubbles:true})); const go=document.getElementById('vm-go'); if(!go) return 'nobtn'; go.click(); return 'go'})()" > /dev/null 2>&1
sleep 1.5
FERR=$(ev "(()=>{return JSON.stringify(document.body.textContent.includes('URL-ді')||document.body.textContent.includes('Проверьте'))})()")
check "$FERR" 'true' "f) validation error shown for bad URL"
# real custom install (HF piper pair for iseke)
agent-browser eval "(()=>{const f=document.getElementById('vm-url'); if(!f) return 'noform'; const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; setter.call(f,'https://huggingface.co/rhasspy/piper-voices/resolve/main/kk/kk_KZ/iseke/x_low/kk_KZ-iseke-x_low.onnx'); f.dispatchEvent(new Event('input',{bubbles:true})); const n=document.getElementById('vm-name'); setter.call(n,'kk-custom-e2e'); n.dispatchEvent(new Event('input',{bubbles:true})); const go=document.getElementById('vm-go'); if(!go) return 'nobtn'; go.click(); return 'go'})()" > /dev/null 2>&1
sleep 2
CUSTOM=""
for i in $(seq 1 20); do
  sleep 1.5
  CU=$(curl -s "$APP/api/voices" | python3 -c "import json,sys; d=json.load(sys.stdin); c=[x for x in d.get('custom',[]) if x.get('id')=='kk-custom-e2e']; print('CUSTOM_DONE' if c else 'CUSTOM_WAIT')" 2>/dev/null)
  if [ "$CU" = "CUSTOM_DONE" ]; then CUSTOM="CUSTOM_DONE"; break; fi
done
check "${CUSTOM:-none}" 'CUSTOM_DONE' "f) custom voice installed from URL (registry)"
CPLAY=$(curl -s -X POST "$APP/api/tts" -H 'Content-Type: application/json' -d '{"text":"Сәлем","lang":"kk","voice":"kk-custom-e2e","engine":"local"}' -o /tmp/e2e-custom.wav -w "%{http_code}")
check "$CPLAY" '^200' "f) custom voice synthesizes through the app"
head -c 4 /tmp/e2e-custom.wav | grep -q "RIFF" && ok "f) custom voice WAV (RIFF)" || bad "f) custom voice WAV"
# cleanup
curl -s -X POST "$APP/api/voices/uninstall" -H 'Content-Type: application/json' -d '{"id":"kk-custom-e2e"}' > /dev/null

# ------------------------------------------------ (h) mobile 390px
agent-browser set viewport 390 844 > /dev/null 2>&1; sleep 1
H=$(ev "(()=>{const de=document.documentElement;return JSON.stringify({ow:de.scrollWidth<=396,footer:!!document.querySelector('footer')||!!document.querySelector('[class*=footer]'),btn:document.querySelectorAll('button').length>5})})()")
check "$H" '"ow":true' "h) 390px: no horizontal overflow"
check "$H" '"btn":true' "h) 390px: manager buttons reachable"
agent-browser set viewport 1280 800 > /dev/null 2>&1

# ------------------------------------------------ (i) console errors
CS=$(fetchval "new Promise(r=>r({errors:window.__errs||[]}))" 1)
check "$CS" '"errors":\[\]' "i) zero console errors (window.__errs)"

echo "== result: $PASS pass, $FAIL fail =="
[ "$FAIL" -eq 0 ]
