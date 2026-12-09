(function(){
'use strict';

var I18N = {
  kk: {
    'meta.title':'AYTU+ — офлайн ААС-коммуникатор',
    'nav.cta':'Қосу',
    'hero.h':'Әр балаң дауысын естілсін',
    'hero.sub':'Офлайн жұмыс істейтін ААС-коммуникатор (AAC) — сөйлеу мүмкіндігі шектеулі балалар үшін. Қазақша · орысша · өзбекше. SOS-тақта, көрнекі кесте, отбасы дауысы, QR-карточкалар.',
    'hero.app':'Приложениені ашу',
    'shots.title':'Экрандар',
    'shots.cap1':'Коммуникатор · 104 таңба',
    'shots.cap2':'Ата-ана панелі',
    'shots.cap3':'AR-карточкалар',
    'shots.cap4':'Карточка ойнатқыш · ана дауысы',
    'shots.alt1':'Коммуникатор экраны — карточкалардан сөйлем құру',
    'shots.alt2':'Ата-ана панелінің экраны',
    'shots.alt3':'AR-карточка — камера арқылы 3D нысан',
    'shots.alt4':'Карточка ойнатқышы — отбасы дауысымен',
    'feat.title':'Мүмкіндіктер',
    'feat1t':'Коммуникатор','feat1d':'104 ARASAAC таңбасы — карточкалардан сөйлем құру.',
    'feat2t':'Жалғау — морфология','feat2d':'Қазақ жалғауларын автоматты қосатын қозғалтқыш.',
    'feat3t':'Ана дауысы','feat3d':'Отбасы мүшесінің дауысын жазып, карточкаларды сонымен ойнату.',
    'feat4t':'Кесте','feat4d':'Көрнекі күн тәртібі — әрекеттерді ретімен көрсету.',
    'feat5t':'SOS + ауырсыну шкаласы','feat5d':'Жедел көмек тақтасы және ауырсынуды көрсететін визуалды шкала.',
    'feat6t':'Паспорт & eGov','feat6d':'Баланың төлқұжат деректері және egov.kz қызметтеріне навигатор.',
    'tts.title':'Дауыс синтезі (TTS)',
    'tts.sub':'Дауыс әрқашан қолжетімді: офлайн Piper/MMS нейрондық дауыстары, интернет болғанда cloud резервтері, соңында құрылғы дауыстары.',
    'tts.th1':'Тіл','tts.th2':'Дауыстар','tts.th3':'Қозғалтқыш','tts.th4':'Түрі',
    'tts.g1':'Local · offline — интернетсіз',
    'tts.vm':'Дауыстар менеджері: авто-жүктеу + бақылау (sha256)',
    'tts.vm2':'9 дауыс · өзін-өзі қалпына келтіру: модель жойылса — HuggingFace / GitHub айнасынан фондық жүктеу, прогресс-барлар және URL-дан орнату — «Дауыс лабораториясында».',
    'tts.g2':'Cloud · fallback — интернет арқылы',
    'tts.g3':'Browser — Web Speech',
    'tts.browser':'Құрылғы дауыстары',
    'tts.chainh':'Фолбэк тізбегі',
    'demo.title':'Көрсетілім: құрылғы дауыстары (Web Speech)',
    'demo.note':'Бұл — құрылғының дауыстары (Web Speech). Android-те Google TTS-пен қазақша ең дұрыс естіледі; толық қосымшада нейрондық офлайн дауыстар (Piper, MMS) қосылады.',
    'demo.sample':'Мен су ішкім келеді. Рахмет!',
    'demo.speak':'Айту',
    'demo.langLabel':'Тілді таңдау',
    'demo.nosynth':'Бұл браузерде speechSynthesis (Web Speech) қолдауы жоқ.',
    'demo.novoice':'%s үшін құрылғы дауысы табылмады — браузер әдепкі дауысты қолданады.',
    'demo.empty':'Алдымен мәтін жазыңыз.',
    'demo.speaking':'Айтылуда…',
    'demo.done':'Дайын.',
    'demo.error':'Дауысты ойнату сәтсіз аяқталды.',
    'links.title':'Сілтемелер',
    'links.app':'Приложение · aytu-delta.vercel.app',
    'foot.tag':'Дауысты есту — әр баланың құқығы.'
  },
  ru: {
    'meta.title':'AYTU+ — офлайн AAC-коммуникатор',
    'nav.cta':'Открыть',
    'hero.h':'Пусть голос каждого ребёнка будет услышан',
    'hero.sub':'Offline-first ААС-коммуникатор (AAC) для невербальных детей — казахский, русский, узбекский. SOS-панель, визуальное расписание, голос семьи, QR-карточки.',
    'hero.app':'Открыть приложение',
    'shots.title':'Экраны',
    'shots.cap1':'Коммуникатор · 104 символа',
    'shots.cap2':'Панель родителя',
    'shots.cap3':'AR-карточки',
    'shots.cap4':'Плеер карточек · голос мамы',
    'shots.alt1':'Экран коммуникатора — фраза из карточек',
    'shots.alt2':'Экран панели родителя',
    'shots.alt3':'AR-карточка — 3D-объект через камеру',
    'shots.alt4':'Плеер карточек — голосом семьи',
    'feat.title':'Возможности',
    'feat1t':'Коммуникатор','feat1d':'104 символа ARASAAC — составление фраз из карточек.',
    'feat2t':'Жалғау — морфология','feat2d':'Движок, автоматически добавляющий казахские аффиксы.',
    'feat3t':'Голос мамы','feat3d':'Запись голоса члена семьи — карточки озвучиваются им.',
    'feat4t':'Расписание','feat4d':'Визуальное расписание дня — действия по порядку.',
    'feat5t':'SOS + шкала боли','feat5d':'Панель экстренной помощи и визуальная шкала боли.',
    'feat6t':'Паспорт & eGov','feat6d':'Данные ребёнка и навигатор по услугам egov.kz.',
    'tts.title':'Синтез речи (TTS)',
    'tts.sub':'Голос доступен всегда: офлайн нейронные Piper/MMS, облачный резерв при интернете и голоса устройства.',
    'tts.th1':'Язык','tts.th2':'Голоса','tts.th3':'Движок','tts.th4':'Тип',
    'tts.g1':'Local · offline — без интернета',
    'tts.vm':'Менеджер голосов: автозагрузка + контроль (sha256)',
    'tts.vm2':'9 голосов · самовосстановление: модель стёрлась → фоновая докачка с HuggingFace / GitHub-зеркала, прогресс-бары и установка по URL — прямо в «Лаборатории голоса».',
    'tts.g2':'Cloud · fallback — через интернет',
    'tts.g3':'Browser — Web Speech',
    'tts.browser':'Голоса устройства',
    'tts.chainh':'Цепочка фолбэка',
    'demo.title':'Демо: голоса устройства (Web Speech)',
    'demo.note':'Это голоса устройства (Web Speech). На Android с Google TTS казахский звучит лучше всего; в полном приложении добавлены нейронные офлайн-голоса (Piper, MMS).',
    'demo.sample':'Я хочу пить. Спасибо!',
    'demo.speak':'Сказать',
    'demo.langLabel':'Выбор языка',
    'demo.nosynth':'В этом браузере нет поддержки speechSynthesis (Web Speech).',
    'demo.novoice':'Голос для %s на устройстве не найден — браузер использует голос по умолчанию.',
    'demo.empty':'Сначала введите текст.',
    'demo.speaking':'Произносится…',
    'demo.done':'Готово.',
    'demo.error':'Не удалось воспроизвести.',
    'links.title':'Ссылки',
    'links.app':'Приложение · aytu-delta.vercel.app',
    'foot.tag':'Быть услышанным — право каждого ребёнка.'
  },
  uz: {
    'meta.title':'AYTU+ — offline AAC-kommunikator',
    'nav.cta':'Ochish',
    'hero.h':'Har bir bolaning ovozi eshitilsin',
    'hero.sub':'Offline-first AAC-kommunikator nutqi cheklangan bolalar uchun — qozoq, rus, oʻzbek tillarida. SOS taxtasi, vizual jadval, oila ovozi, QR-kartalar.',
    'hero.app':'Ilovani ochish',
    'shots.title':'Ekranlar',
    'shots.cap1':'Kommunikator · 104 belgi',
    'shots.cap2':'Ota-ona paneli',
    'shots.cap3':'AR-kartalar',
    'shots.cap4':'Karta pleyer · ona ovozi',
    'shots.alt1':'Kommunikator ekrani — kartalardan gap qurish',
    'shots.alt2':'Ota-ona paneli ekrani',
    'shots.alt3':'AR-karta — kamera orqali 3D obyekt',
    'shots.alt4':'Karta pleyeri — oila ovozi bilan',
    'feat.title':'Imkoniyatlar',
    'feat1t':'Kommunikator','feat1d':'104 ta ARASAAC belgisi — kartalardan gap qurish.',
    'feat2t':'Жалғау — morfologiya','feat2d':'Qozoq qoʻshimchalarini avtomatik qoʻshuvchi dvigatel.',
    'feat3t':'Ona ovozi','feat3d':'Oila aʼzosi ovozini yozib olish — kartalar shu ovoz bilan yangraydi.',
    'feat4t':'Jadval','feat4d':'Vizual kun tartibi — harakatlar tartib bilan.',
    'feat5t':'SOS + ogʻriq shkalasi','feat5d':'Shoshilinch yordam taxtasi va vizual ogʻriq shkalasi.',
    'feat6t':'Pasport & eGov','feat6d':'Bola maʼlumotlari va egov.kz xizmatlari navigatori.',
    'tts.title':'Nutq sintezi (TTS)',
    'tts.sub':'Ovoz doim mavjud: offline neyron Piper/MMS, internet boʻlsa cloud zaxirasi va qurilma ovozlari.',
    'tts.th1':'Til','tts.th2':'Ovozlar','tts.th3':'Dvigatel','tts.th4':'Turi',
    'tts.g1':'Local · offline — internetsiz',
    'tts.vm':'Ovozlar menejeri: avtoyuklash + nazorat (sha256)',
    'tts.vm2':'9 ovoz · oʻzini tiklaydi: model oʻchsa — HuggingFace / GitHub koʻzguvidan fonda yuklanadi, progress-barlar va URL dan oʻrnatish — «Ovozlar laboratoriyasi»da.',
    'tts.g2':'Cloud · fallback — internet orqali',
    'tts.g3':'Browser — Web Speech',
    'tts.browser':'Qurilma ovozlari',
    'tts.chainh':'Fallback zanjiri',
    'demo.title':'Demo: qurilma ovozlari (Web Speech)',
    'demo.note':'Bular qurilma ovozlari (Web Speech). Android’da Google TTS bilan qozoq tili eng yaxshi eshitiladi; toʻliq ilovada neyron offline ovozlar (Piper, MMS) qoʻshilgan.',
    'demo.sample':'Men suv ichmoqchiman. Rahmat!',
    'demo.speak':'Aytish',
    'demo.langLabel':'Tilni tanlash',
    'demo.nosynth':'Bu brauzerda speechSynthesis (Web Speech) qoʻllab-quvvatlanmaydi.',
    'demo.novoice':'%s uchun qurilma ovozi topilmadi — brauzer standart ovozdan foydalanadi.',
    'demo.empty':'Avval matn yozing.',
    'demo.speaking':'Aytilmoqda…',
    'demo.done':'Tayyor.',
    'demo.error':'Ovozni ijro etib boʻlmadi.',
    'links.title':'Havolalar',
    'links.app':'Ilova · aytu-delta.vercel.app',
    'foot.tag':'Eshitilish — har bir bolaning huquqi.'
  }
};

var SUPPORTED = ['kk','ru','uz'];
var LANGKEY = 'aytu-lang';
var SELECT_MAP = { kk:'kk-KZ', ru:'ru-RU', uz:'uz-UZ' };
var current = 'kk';

function getInitialLang(){
  try{
    var s = localStorage.getItem(LANGKEY);
    if(SUPPORTED.indexOf(s) > -1) return s;
  }catch(e){}
  return 'kk';
}

function isSampleText(v){
  for(var i=0;i<SUPPORTED.length;i++){
    if(v === I18N[SUPPORTED[i]]['demo.sample']) return true;
  }
  return false;
}

function apply(lang){
  var dict = I18N[lang];
  if(!dict) return;
  current = lang;
  document.documentElement.lang = lang;
  document.title = dict['meta.title'];

  var els = document.querySelectorAll('[data-i18n]');
  for(var i=0;i<els.length;i++){
    var k = els[i].getAttribute('data-i18n');
    if(dict[k]) els[i].textContent = dict[k];
  }
  var alts = document.querySelectorAll('[data-i18n-alt]');
  for(var j=0;j<alts.length;j++){
    var ka = alts[j].getAttribute('data-i18n-alt');
    if(dict[ka]) alts[j].setAttribute('alt', dict[ka]);
  }
  var arias = document.querySelectorAll('[data-i18n-aria]');
  for(var m=0;m<arias.length;m++){
    var kr = arias[m].getAttribute('data-i18n-aria');
    if(dict[kr]) arias[m].setAttribute('aria-label', dict[kr]);
  }

  var btns = document.querySelectorAll('.langs button');
  for(var b=0;b<btns.length;b++){
    btns[b].setAttribute('aria-pressed', btns[b].getAttribute('data-setlang') === lang ? 'true' : 'false');
  }

  var sel = document.getElementById('demo-lang');
  var ta = document.getElementById('demo-text');
  if(sel && SELECT_MAP[lang]) sel.value = SELECT_MAP[lang];
  if(ta && (ta.value === '' || isSampleText(ta.value))) ta.value = dict['demo.sample'];

  try{ localStorage.setItem(LANGKEY, lang); }catch(e){}
}

var langBtns = document.querySelectorAll('.langs button');
for(var i=0;i<langBtns.length;i++){
  langBtns[i].addEventListener('click', function(){
    apply(this.getAttribute('data-setlang'));
  });
}

/* Web Speech demo — device voices only; the full app adds neural offline voices */
var speakBtn = document.getElementById('demo-speak');
var statusEl = document.getElementById('demo-status');
var synth = ('speechSynthesis' in window) ? window.speechSynthesis : null;
var voices = [];

function loadVoices(){
  if(synth){
    try{ voices = synth.getVoices() || []; }catch(e){ voices = []; }
  }
}
if(synth){
  loadVoices();
  if(typeof synth.addEventListener === 'function'){
    synth.addEventListener('voiceschanged', loadVoices);
  }else if('onvoiceschanged' in synth){
    synth.onvoiceschanged = loadVoices;
  }
}

function setStatus(msg){
  if(statusEl) statusEl.textContent = msg || '';
}

if(speakBtn){
  speakBtn.addEventListener('click', function(){
    var dict = I18N[current];
    if(!synth){
      setStatus(dict['demo.nosynth']);
      return;
    }
    var ta = document.getElementById('demo-text');
    var text = ta ? ta.value.trim() : '';
    if(!text){
      setStatus(dict['demo.empty']);
      if(ta) ta.focus();
      return;
    }
    var lang = (document.getElementById('demo-lang') || {}).value || 'kk-KZ';
    try{ synth.cancel(); }catch(e){}

    var u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    var pref = lang.slice(0,2).toLowerCase();
    var picked = null;
    for(var i=0;i<voices.length;i++){
      if(voices[i].lang && voices[i].lang.toLowerCase().indexOf(pref) === 0){
        picked = voices[i];
        break;
      }
    }
    if(picked){
      u.voice = picked;
      setStatus(dict['demo.speaking']);
    }else{
      setStatus((dict['demo.novoice'] || '').replace('%s', lang));
    }
    u.onend = function(){ setStatus(dict['demo.done']); };
    u.onerror = function(){ setStatus(dict['demo.error']); };
    try{
      synth.speak(u);
    }catch(e){
      setStatus(dict['demo.error']);
    }
  });
}

apply(getInitialLang());
})();
