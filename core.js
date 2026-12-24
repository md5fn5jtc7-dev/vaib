// Общее ядро «Вайба»: данные всех разделов, связи между ними, настройки вида,
// быстрое добавление «+», поиск и синхронизация iPhone ↔ компьютер через GitHub.
// Подключается в <head> каждой страницы — после стилей, до скрипта раздела.
(function(){
'use strict';
const me = document.currentScript;
const BASE = new URL('./', me.src).href;
const here = location.href.split('#')[0].split('?')[0].replace(/index\.html$/, '');
const REL = here.startsWith(BASE) ? here.slice(BASE.length) : '';
const PAGE = REL.replace(/\/$/, '') || 'today';
const IN_FRAME = window.top !== window;

const KEYS = {habits:'habits-app-v1', nedelya:'nedelya-v1', celi:'celi-v1', plany:'plany-v1', nishi:'nishi-v1', resheniya:'resheniya-v1', journal:'vaib-journal'};
const SYNC_APPS = Object.keys(KEYS);
const KEY_APP = Object.fromEntries(Object.entries(KEYS).map(([a,k]) => [k,a]));
const NAMES = {habits:'Привычки', nedelya:'Неделя', celi:'Цели', plany:'Планы', nishi:'Ниши', resheniya:'Решения', journal:'Дневник дня'};
const CATS = ['Напитки','Алкоголь','Пиво','Бакалея','Крупы','Морозилка','Бытовая','Остальное'];
// разделы списка покупок — их можно менять в «Неделе» (✏️ Разделы)
function listCats(){
  try { const n = JSON.parse(localStorage.getItem('nedelya-v1')); if(n && Array.isArray(n.cats) && n.cats.length){ listCats.other = n.cats.includes(n.other) ? n.other : n.cats[n.cats.length-1]; return n.cats; } } catch(e){}
  listCats.other = 'Остальное'; return CATS;
}
const DAYS_SHORT = ['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
const MONTHS_GEN = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];

const pad = n => String(n).padStart(2,'0');
const dkey = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const parseKey = k => { const [y,m,d] = k.split('-').map(Number); return new Date(y,m-1,d); };
const today = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
const addDays = (d,n) => new Date(d.getFullYear(), d.getMonth(), d.getDate()+n);
const wdi = d => (d.getDay()+6)%7;
const uid = p => (p||'v') + Date.now().toString(36) + Math.random().toString(36).slice(2,6);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function hash(s){ let h = 5381; for(let i=0; i<s.length; i++) h = (h*33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36) + ':' + s.length; }

/* ================= Хранилище ================= */
const rawSet = Storage.prototype.setItem;
let frozen = false, userActed = false, syncTimer = null;
const SYNC_KEY = 'vaib-sync';
function syncCfg(){ try { return JSON.parse(localStorage.getItem(SYNC_KEY)) || {}; } catch(e){ return {}; } }
function saveSyncCfg(c){ try { rawSet.call(localStorage, SYNC_KEY, JSON.stringify(c)); } catch(e){} }
// Перехватываем сохранение: помним, когда раздел менялся руками (для синхронизации),
// и не даём странице перезаписать свежие данные, пока она перезагружается.
Storage.prototype.setItem = function(k, v){
  if(this === localStorage && KEY_APP[k]){
    if(frozen) return;
    if(userActed && !IN_FRAME){ const c = syncCfg(); c.mt = c.mt || {}; c.mt[KEY_APP[k]] = Date.now(); saveSyncCfg(c); }
    if(!IN_FRAME) scheduleSync();
  }
  return rawSet.call(this, k, v);
};
['pointerdown','keydown','touchstart'].forEach(t => addEventListener(t, () => { userActed = true; }, {capture:true, passive:true}));

function read(app){ try { const r = localStorage.getItem(KEYS[app]); return r ? JSON.parse(r) : null; } catch(e){ return null; } }
function write(app, obj){ try { localStorage.setItem(KEYS[app], JSON.stringify(obj)); return true; } catch(e){ toast('Не удалось сохранить'); return false; } }
function reloadPage(){ frozen = true; location.reload(); }
// Записали данные раздела, который сейчас открыт, — перезагружаем страницу, чтобы она их увидела.
function touched(app){ if(PAGE === 'today'){ if(window.VaibDash) window.VaibDash.render(); } else if(app === PAGE) reloadPage(); }

// Вернулись на страницу кнопкой «назад» — данные могли поменяться в другом разделе.
addEventListener('pageshow', e => { if(e.persisted && !IN_FRAME) reloadPage(); });

/* ================= Настройки ================= */
const SET_KEY = 'vaib-settings';
const DEFAULT_SETTINGS = {theme:'auto', accent:'#0A84FF', icon:'1', tabs:null, hidden:[], bg:'none', cardBg:'auto', iconStyle:'emoji', morning:'12:00', evening:'19:00',
  reminders:[{on:true, t:'09:00', text:'План дня в «Вайбе»', day:''}, {on:true, t:'21:00', text:'Отметь привычки', day:''}, {on:true, t:'18:00', text:'Обзор недели', day:'SU'}],
  backupAt:null};
function settings(){ let s = {}; try { s = JSON.parse(localStorage.getItem(SET_KEY)) || {}; } catch(e){} return Object.assign({}, DEFAULT_SETTINGS, s); }
function saveSettings(s){ try { localStorage.setItem(SET_KEY, JSON.stringify(s)); } catch(e){} }
const ACCENTS = [['#0A84FF','Синий'],['#5E5CE6','Индиго'],['#AF52DE','Фиолетовый'],['#FF2D55','Розовый'],['#FF9500','Оранжевый'],['#34C759','Зелёный'],['#00A3A3','Бирюзовый'],['#8E8E93','Графит']];
const ICONS = [['1','Тёмная'],['2','Светлая'],['3','Галочка'],['4','Закат']];

/* ================= Японские фоны ================= */
// у каждого фона есть светлый и тёмный вид — он сам подстраивается под тему
const BGS = [['none','Без фона'],['washi','Васи'],['seigaiha','Волны'],['sakura','Сакура'],['matcha','Маття'],['aizome','Индиго'],
  ['sun','Солнце'],['sumie','Горы'],['shoji','Сёдзи'],['bamboo','Бамбук'],['moon','Луна']];
const svgUrl = x => `url("data:image/svg+xml,${encodeURIComponent(x)}")`;
const SVGNS = "xmlns='http://www.w3.org/2000/svg'";
const noise = (rgb, a) => svgUrl(`<svg ${SVGNS} width='180' height='180'><filter id='n'><feTurbulence baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 ${rgb[0]} 0 0 0 0 ${rgb[1]} 0 0 0 0 ${rgb[2]} 0 0 0 ${a} 0'/></filter><rect width='100%' height='100%' filter='url(#n)'/></svg>`);
const waves = (bg, st, k) => { const c = (x,y) => [19,13,7].map(r => `<circle cx='${x*k}' cy='${y*k}' r='${r*k}'/>`).join('');
  return svgUrl(`<svg ${SVGNS} width='${40*k}' height='${20*k}'><g fill='${bg}' stroke='${st}' stroke-width='${1.2*Math.sqrt(k)}'>${c(0,10)}${c(40,10)}${c(20,20)}</g></svg>`); };
const petals = col => svgUrl(`<svg ${SVGNS} width='90' height='90'><g fill='${col}'><ellipse cx='14' cy='16' rx='5' ry='3' transform='rotate(30 14 16)'/><ellipse cx='62' cy='34' rx='4' ry='2.5' transform='rotate(-20 62 34)'/><ellipse cx='34' cy='70' rx='5' ry='3' transform='rotate(70 34 70)'/><ellipse cx='80' cy='80' rx='3' ry='2' transform='rotate(10 80 80)'/><ellipse cx='40' cy='40' rx='2.5' ry='1.6' transform='rotate(50 40 40)'/></g></svg>`);
const mountains = (a, b) => svgUrl(`<svg ${SVGNS} viewBox='0 0 200 80'><path d='M0 60 L40 30 L70 50 L110 15 L150 45 L200 25 V80 H0Z' fill='${a}'/><path d='M0 70 L50 48 L90 64 L140 40 L200 60 V80 H0Z' fill='${b}'/></svg>`);
const bamboo = (a, b) => svgUrl(`<svg ${SVGNS} width='70' height='140'><g fill='${a}'><rect x='12' y='0' width='8' height='140' rx='3'/><rect x='48' y='0' width='5' height='140' rx='2'/></g><g fill='${b}'><rect x='11' y='46' width='10' height='3' rx='1.5'/><rect x='47' y='104' width='7' height='3' rx='1.5'/><path d='M20 48 q14 -10 26 -6 q-14 6 -26 6z'/></g></svg>`);
function bgDef(id, dark){
  const L = !dark;
  switch(id){
    case 'washi':    return L ? {c:'#F3ECDD', pat: noise([.45,.38,.28], .13)} : {c:'#1E1A15', pat: noise([.9,.85,.75], .06)};
    case 'seigaiha': return L ? {c:'#EAF0F6', pat: waves('#EAF0F6','#C3D3E6',1)} : {c:'#111A2B', pat: waves('#111A2B','#22314F',1)};
    case 'sakura':   return L ? {c:'#FBEFF1', pat: petals('#F1BFCB')} : {c:'#22151B', pat: petals('#5A2E3D')};
    case 'matcha':   return L ? {c:'#E3EBD3', pat: noise([.3,.4,.2], .08)} : {c:'#161F14', pat: noise([.6,.8,.5], .05)};
    case 'aizome':   return L ? {c:'#DCE3F2', pat: waves('#DCE3F2','#B5C3E2',2)} : {c:'#1C2A4A', pat: waves('#1C2A4A','#2F4471',2)};
    case 'sun':      return L ? {c:'#F6EFE3', pat: `radial-gradient(circle at right -18px top 118px, #D9503A 0 78px, transparent 79px)`}
                              : {c:'#1B1714', pat: `radial-gradient(circle at right -18px top 118px, #A63A2B 0 78px, transparent 79px)`};
    case 'sumie':    return L ? {c:'#EEEDE9', pat: `${mountains('#D3D2CC','#B4B3AD')} bottom/100% auto no-repeat`}
                              : {c:'#15171B', pat: `${mountains('#20232A','#2B2F37')} bottom/100% auto no-repeat`};
    case 'shoji':    { const ln = L ? 'rgba(140,105,70,.26)' : 'rgba(210,180,140,.10)';
                       return {c: L ? '#F5ECDC' : '#1D1915', pat: `repeating-linear-gradient(90deg,transparent 0 46px,${ln} 46px 48px),repeating-linear-gradient(0deg,transparent 0 62px,${ln} 62px 64px)`}; }
    case 'bamboo':   return L ? {c:'#EDF3E6', pat: bamboo('#D2E2C2','#B5CE9E')} : {c:'#111811', pat: bamboo('#1C2A1B','#28402A')};
    case 'moon':     return L ? {c:'#EEF0F6', pat: `radial-gradient(circle at right 48px top 138px, #FFF6D8 0 30px, rgba(255,240,200,.35) 31px 46px, transparent 47px), ${mountains('#DCE0EA','#C9CEDC')} bottom/100% auto no-repeat`}
                              : {c:'#151A2C', pat: `radial-gradient(circle at right 48px top 138px, #F3E7C4 0 30px, rgba(243,231,196,.08) 31px 46px, transparent 47px), ${mountains('#1D2338','#252C45')} bottom/100% auto no-repeat`};
  }
  return null;
}

/* Цвет карточек с записями: [светлая тема, тёмная тема] */
const CARD_TONES = {washi:['#FCF4DF','#302A20'], seigaiha:['#D9E7F6','#1D2B45'], sakura:['#FCDCE4','#3B222D'], matcha:['#F3F8DF','#26351F'],
  aizome:['#CFDAF2','#23345B'], sun:['#FBE0D2','#3A241D'], sumie:['#DFDED8','#262A31'], shoji:['#FFF7E2','#322A20'], bamboo:['#D9EBC8','#1F3120'], moon:['#DBE1F4','#262E4D']};
// какой цвет у карточек сейчас: «в тон фону», «обычные» или выбранный отдельно; null — обычные
function cardTone(s, dark){
  const id = s.cardBg === 'auto' || !s.cardBg ? s.bg : s.cardBg;
  return CARD_TONES[id] ? CARD_TONES[id][dark ? 1 : 0] : null;
}

/* ================= Японские значки ================= */
const ICON_STYLES = [['emoji','Смайлики'],['hanko','Печать'],['enso','Энсо'],['kamon','Герб'],['kanji','Иероглиф'],['sumi','Тушь']];
const sv = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const SV = {
  sun: sv('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>'),
  flame: sv('<path d="M12 3c.8 3.2 4.5 5 4.5 9.5a4.5 4.5 0 0 1-9 0c0-2.3 1.2-3.6 2.3-4.6.1 2 1 3 2.2 3.3C12.4 8.6 11 6.2 12 3z"/>'),
  cal: sv('<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4M8 14h2M14 14h2M8 17h2"/>'),
  target: sv('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1" fill="currentColor"/>'),
  compass: sv('<circle cx="12" cy="12" r="8.5"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>'),
  scale: sv('<path d="M12 4v16M8 20h8M5 7h14M5 7l-2.5 6a2.5 2.5 0 0 0 5 0zM19 7l-2.5 6a2.5 2.5 0 0 0 5 0z"/>'),
  torii: sv('<path d="M3 5.5c6 1.3 12 1.3 18 0M5 9h14M7 6.5V20M17 6.5V20M12 6.8V9"/>'),
  sprout: sv('<path d="M12 20v-8M12 12c0-4-3-6.5-7-6.5 0 4 3 6.5 7 6.5zM12 10c0-3 2.3-5.5 6.5-5.5 0 3.3-2.3 5.5-6.5 5.5z"/>'),
  branch: sv('<circle cx="12" cy="4.5" r="2"/><circle cx="5.5" cy="19.5" r="2"/><circle cx="18.5" cy="19.5" r="2"/><path d="M12 6.5v5M5.500 17.500v-3a3 3 0 0 1 3-3h7a3 3 0 0 1 3 3v3"/>'),
  mountain: sv('<path d="M2.5 19.5l6.5-11 4 6.5 2.5-3.5 6 8z"/>')
};
// раздел → [иероглиф, значок для «Герба», значок для «Туши»]
const TAB_JP = {'':['今',SV.sun,SV.torii], 'habits/':['習',SV.flame,SV.sprout], 'nedelya/':['週',SV.cal,SV.cal],
  'celi/':['的',SV.target,SV.mountain], 'plany/':['計',SV.branch,SV.branch], 'nishi/':['探',SV.compass,SV.compass], 'resheniya/':['決',SV.scale,SV.scale]};
function tabIcon(path, emoji, style){
  style = style || settings().iconStyle;
  const j = TAB_JP[path];
  if(!j || !ICON_STYLES.some(x => x[0] === style) || style === 'emoji') return emoji;
  if(style === 'hanko') return `<span class="jpi hanko">${j[0]}</span>`;
  if(style === 'enso')  return `<span class="jpi enso"><b>${j[0]}</b></span>`;
  if(style === 'kamon') return `<span class="jpi kamon">${j[1]}</span>`;
  if(style === 'kanji') return `<span class="jpi kanji">${j[0]}</span>`;
  return `<span class="jpi sumi">${j[2]}</span>`;
}
function refreshTabIcons(){
  const st = settings().iconStyle;
  document.querySelectorAll('.vb-tabbar a .i[data-p]').forEach(el => {
    el.innerHTML = tabIcon(el.dataset.p, el.dataset.e, st);
    el.classList.toggle('jp', st !== 'emoji');
  });
}

const origMedia = new WeakMap();
function applyTheme(){
  const s = settings();
  // тема: включаем или выключаем тёмные правила во всех стилях страницы
  const walk = rules => { for(const r of rules){
    if(r.media && r.cssRules){
      if(!origMedia.has(r)) origMedia.set(r, r.media.mediaText);
      const txt = origMedia.get(r);
      if(/prefers-color-scheme:\s*dark/.test(txt)) r.media.mediaText = s.theme === 'light' ? 'not all' : s.theme === 'dark' ? 'all' : txt;
      walk(r.cssRules);
    }
  }};
  for(const sh of document.styleSheets){ try { walk(sh.cssRules); } catch(e){} }
  const dark = s.theme === 'dark' || (s.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.style.colorScheme = s.theme === 'auto' ? '' : s.theme;
  document.documentElement.classList.toggle('vb-dark', dark);
  document.querySelectorAll('meta[name="theme-color"]').forEach(m => { m.setAttribute('content', dark ? '#000000' : '#F2F2F7'); m.removeAttribute('media'); });
  let st = document.getElementById('vb-accent');
  if(!st){ st = document.createElement('style'); st.id = 'vb-accent'; document.head.appendChild(st); }
  st.textContent = `:root:root{--accent:${s.accent};--today:${s.accent};--vb-accent:${s.accent}}
    .vb-tabbar a.on{color:${s.accent}!important}
    @media (min-width:900px){.vb-tabbar a.on{background:color-mix(in srgb,${s.accent} 16%,transparent)!important}}`;
  // японский фон
  const bg = bgDef(s.bg, dark);
  document.documentElement.classList.toggle('vb-bg', !!bg);
  if(bg){
    st.textContent += `:root:root{--bg:${bg.c};--vb-bg:${bg.c}}
      html.vb-bg{background:${bg.c}!important}
      html.vb-bg body{background:transparent!important}
      html.vb-bg body::before{content:'';position:fixed;inset:0;z-index:-1;pointer-events:none;background:${bg.pat}}
      html.vb-bg .screen{background:${bg.pat};background-color:${bg.c}}`;
    document.querySelectorAll('meta[name="theme-color"]').forEach(m => m.setAttribute('content', bg.c));
  }
  // карточки, окна, поля и нижняя панель
  const card = cardTone(s, dark);
  if(card){
    const mix = p => { const t = dark ? 255 : 40; return '#' + [1,3,5].map(i => Math.round(parseInt(card.slice(i,i+2),16)*(1-p) + t*p).toString(16).padStart(2,'0')).join(''); };
    const field = mix(.07), line = mix(.13), muted = dark ? '#B6B6C0' : '#57575D';
    st.textContent += `:root:root{--card:${card};--sheet:${card};--field:${field};--line:${line};--muted:${muted};
        --vb-card:${card};--vb-field:${field};--vb-line:${line};--vb-muted:${muted}}
      .vb-tabbar{background:${card}E6!important}
      .vb-tabbar a:not(.on){color:${muted}}`;
  }
  const ic = `${BASE}icon-${s.icon === '1' ? '' : s.icon + '-'}180.png`;
  document.querySelectorAll('link[rel="apple-touch-icon"],link[rel="icon"]').forEach(l => l.setAttribute('href', ic));
}

/* ================= Стили общих панелей ================= */
const css = document.createElement('style');
css.textContent = `
:root{--vb-bg:#F2F2F7;--vb-card:#fff;--vb-text:#1C1C1E;--vb-muted:#8E8E93;--vb-line:#E5E5EA;--vb-field:#F2F2F7;--vb-accent:#0A84FF}
@media (prefers-color-scheme: dark){:root{--vb-bg:#000;--vb-card:#1C1C1E;--vb-text:#F2F2F7;--vb-line:#2C2C2E;--vb-field:#2C2C2E}}
.vb-fab{position:fixed;right:16px;bottom:calc(env(safe-area-inset-bottom) + 74px);z-index:9;width:54px;height:54px;border-radius:27px;
  background:var(--vb-accent);color:#fff;font:400 34px/54px -apple-system,sans-serif;text-align:center;border:0;cursor:pointer;
  box-shadow:0 6px 18px rgba(0,0,0,.22);-webkit-tap-highlight-color:transparent}
.vb-fab:active{transform:scale(.94)}
.jpi{display:inline-grid;place-items:center;box-sizing:border-box;line-height:1;vertical-align:middle;--jp:#B8362A;
  font-family:"Hiragino Mincho ProN","Hiragino Mincho Pro","Yu Mincho","Noto Serif JP",serif;font-style:normal}
.jpi svg{width:100%;height:100%;display:block}
.jpi.hanko{width:26px;height:26px;border:2px solid var(--jp);border-radius:6px;color:var(--jp);font-size:15px;font-weight:700;opacity:.8}
.jpi.enso{width:28px;height:28px;border-radius:50%;border-style:solid;border-color:currentColor;border-width:3px 2px 1px 3.5px;transform:rotate(-20deg);font-size:14px}
.jpi.enso>b{transform:rotate(20deg);font-weight:600}
.jpi.kamon{width:24px;height:24px;border-radius:50%;background:#2E3F66;color:#fff;padding:5px;outline:1.5px solid #2E3F66;outline-offset:2px}
.jpi.kanji{font-size:22px;height:26px;font-weight:600}
.jpi.sumi{width:25px;height:25px}
.jpi.sumi svg{stroke-width:2.1}
html.vb-dark .jpi.kamon{background:#4A5F94;outline-color:#4A5F94}
html.vb-dark .jpi.enso{border-color:#C9C9D1}
html.vb-dark .vb-tabbar a:not(.on) .jpi.hanko{--jp:#EE7A69;opacity:1}
a.on .jpi.hanko,.jpi.hanko.on{background:var(--jp);color:#fff;opacity:1}
a.on .jpi.enso,.jpi.enso.on{border-color:var(--jp)}
a.on .jpi.kamon,.jpi.kamon.on{background:var(--jp);outline-color:var(--jp)}
a.on .jpi.kanji,a.on .jpi.sumi,.jpi.kanji.on,.jpi.sumi.on{color:var(--jp)}
.vb-tabbar .i.jp{filter:none!important;opacity:1!important;height:28px;display:flex;align-items:center;justify-content:center}
@media (min-width:900px){.vb-tabbar .i.jp{width:28px;height:28px;transform:scale(.86)}}
html.vb-has-tabbar body{padding-bottom:calc(env(safe-area-inset-bottom) + 132px)!important}
.vb-bd{position:fixed;inset:0;background:rgba(0,0,0,.35);z-index:200;display:flex;align-items:flex-end;justify-content:center;animation:vbfade .2s}
@keyframes vbfade{from{opacity:0}}
.vb-sh{background:var(--vb-card);color:var(--vb-text);width:100%;max-width:600px;max-height:calc(100% - 24px);overflow-y:auto;overscroll-behavior:contain;
  border-radius:20px 20px 0 0;padding:8px 18px calc(env(safe-area-inset-bottom) + 18px);animation:vbup .25s ease;
  font:17px/1.35 -apple-system,BlinkMacSystemFont,"SF Pro Text","Helvetica Neue",sans-serif;-webkit-user-select:none;user-select:none}
@keyframes vbup{from{transform:translateY(100%)}}
.vb-sh .vb-grab{width:38px;height:5px;border-radius:3px;background:var(--vb-line);margin:0 auto 10px}
.vb-sh h2{font-size:20px;margin:4px 0 12px}
.vb-sh p{color:var(--vb-muted);font-size:15px;margin:6px 0}
:where(.vb-sh) button{font:inherit;color:inherit;background:none;border:0;padding:0;cursor:pointer;text-align:inherit}
.vb-sh input,.vb-sh textarea,.vb-sh select{-webkit-user-select:text;user-select:text}
.vb-in{display:block;width:100%;font:inherit;font-size:17px;padding:12px 14px;border-radius:12px;border:0;background:var(--vb-field);color:var(--vb-text);outline:none;margin:0 0 8px}
textarea.vb-in{resize:none;font-size:16px;line-height:1.35}
.vb-lbl{font-size:13px;font-weight:600;color:var(--vb-muted);text-transform:uppercase;margin:14px 2px 6px}
.vb-btn{display:block;width:100%;padding:14px;border-radius:14px;font-weight:700!important;text-align:center!important;margin-top:10px;background:var(--vb-field)}
.vb-btn.pr{background:var(--vb-accent);color:#fff!important}
.vb-btn.red{color:#FF3B30!important}
.vb-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.vb-dest{display:flex;align-items:center;gap:8px;padding:12px;border-radius:14px;background:var(--vb-field);font-weight:600;font-size:15px}
.vb-dest .e{font-size:20px}
.vb-ch .r{border-left:5px solid var(--bc);background:color-mix(in srgb,var(--bc) 14%,var(--vb-card));border-radius:12px;padding:8px 12px;color:var(--vb-text)}
.vb-ch small{display:block;font-size:11px;font-weight:700;color:var(--vb-muted);text-transform:uppercase}
.vb-ch b{font-size:16px;word-break:break-word}
.vb-ch span{display:block;font-size:13px;opacity:.8;margin-top:2px;white-space:pre-line}
.vb-ch .ar{font-size:12px;font-weight:600;color:var(--vb-muted);padding:4px 14px}
.vb-chips{display:flex;flex-wrap:wrap;gap:6px}
.vb-chip{padding:8px 12px;border-radius:18px;background:var(--vb-field);font-size:15px;font-weight:600}
.vb-chip.on{background:var(--vb-accent);color:#fff}
.vb-res{display:flex;gap:10px;align-items:center;width:100%;padding:10px 2px;border-top:1px solid var(--vb-line)}
.vb-res .e{font-size:18px;flex:none}
.vb-res .t{flex:1;min-width:0}
.vb-res .t small{display:block;color:var(--vb-muted);font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.vb-res mark{background:color-mix(in srgb,var(--vb-accent) 25%,transparent);color:inherit;border-radius:3px}
.vb-toast{position:fixed;left:50%;bottom:calc(env(safe-area-inset-bottom) + 140px);transform:translate(-50%,20px);background:rgba(30,30,30,.94);color:#fff;
  padding:10px 18px;border-radius:22px;font:15px -apple-system,sans-serif;z-index:300;opacity:0;transition:.25s;pointer-events:none;white-space:nowrap;max-width:92vw;overflow:hidden;text-overflow:ellipsis}
.vb-toast.show{opacity:1;transform:translate(-50%,0)}
.vb-side{display:none}
@media (min-width:900px){
  .vb-fab{display:none}
  html.vb-has-tabbar body{padding-bottom:0!important}
  .vb-bd{align-items:center}
  .vb-sh{border-radius:20px;max-height:85vh;padding-bottom:18px}
  .vb-toast{bottom:28px}
  .vb-side{display:flex;flex-direction:column;gap:2px;margin-top:14px;padding-top:14px;border-top:0.5px solid rgba(128,128,128,.3)}
  .vb-side button{display:flex;align-items:center;gap:10px;padding:9px 12px;border-radius:10px;font:600 15px -apple-system,sans-serif;color:inherit;background:none;border:0;cursor:pointer;text-align:left}
  .vb-side button:hover{background:rgba(128,128,128,.12)}
  .vb-side .k{margin-left:auto;font-size:12px;font-weight:500;color:#8E8E93}
}`;
document.head.appendChild(css);
applyTheme();
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);

/* ================= Общие панели ================= */
let sheetEl = null, sheetLockY = null;
function openSheet(html, onClose){
  closeSheet();
  sheetEl = document.createElement('div');
  sheetEl.className = 'vb-bd';
  sheetEl.innerHTML = `<div class="vb-sh"><div class="vb-grab"></div>${html}</div>`;
  sheetEl._onClose = onClose;
  sheetEl.addEventListener('click', e => { if(e.target === sheetEl) closeSheet(); });
  document.body.appendChild(sheetEl);
  if(document.body.style.position !== 'fixed'){
    sheetLockY = scrollY; const b = document.body.style; b.position='fixed'; b.top=`-${sheetLockY}px`; b.left='0'; b.right='0'; b.width='100%';
  }
  fitSheet();
  return sheetEl.firstChild;
}
function closeSheet(){
  if(!sheetEl) return;
  const f = sheetEl._onClose; sheetEl.remove(); sheetEl = null;
  if(sheetLockY !== null){ const y = sheetLockY; sheetLockY = null; const b = document.body.style; b.position=''; b.top=''; b.left=''; b.right=''; b.width=''; scrollTo(0,y); }
  if(f) f();
}
// панель всегда над клавиатурой iPhone
function fitSheet(){
  if(!sheetEl || !window.visualViewport) return;
  const vv = visualViewport;
  sheetEl.style.top = vv.offsetTop + 'px'; sheetEl.style.height = vv.height + 'px'; sheetEl.style.bottom = 'auto';
}
if(window.visualViewport){ visualViewport.addEventListener('resize', fitSheet); visualViewport.addEventListener('scroll', fitSheet); }
document.addEventListener('touchmove', e => {
  if(!sheetEl) return;
  const sh = e.target.closest && e.target.closest('.vb-sh');
  if(sh && sh.scrollHeight > sh.clientHeight + 1) return;
  if(e.target.tagName === 'TEXTAREA') return;
  if(e.cancelable) e.preventDefault();
}, {passive:false});
let toastEl = null, toastT = null;
function toast(m){
  if(!toastEl){ toastEl = document.createElement('div'); toastEl.className = 'vb-toast'; document.body.appendChild(toastEl); }
  toastEl.textContent = m; toastEl.classList.add('show'); clearTimeout(toastT);
  toastT = setTimeout(() => toastEl.classList.remove('show'), 2200);
}
const go = path => { location.href = BASE + path; };

/* ================= Связи между разделами ================= */
// «Неделя» сама переносит дела при смене дня. Если сегодня её ещё не открывали —
// незаметно открываем её в скрытом окне, чтобы она навела порядок, и только потом что-то в неё пишем.
function ensureNedelya(){
  return new Promise(res => {
    const s = read('nedelya');
    if(!s || !s.lastDate || s.lastDate >= dkey(today()) || PAGE === 'nedelya'){ res(); return; }
    const f = document.createElement('iframe');
    f.style.cssText = 'position:absolute;width:1px;height:1px;left:-9999px;top:0;border:0;visibility:hidden';
    f.src = BASE + 'nedelya/?bg=1';
    const done = () => { setTimeout(() => { f.remove(); res(); }, 50); };
    f.onload = done; setTimeout(done, 4000);
    document.body.appendChild(f);
  });
}
function nedelyaState(){
  const s = read('nedelya') || {};
  const w = () => ({0:[],1:[],2:[],3:[],4:[],5:[],6:[]});
  for(const k of ['req','once','temp']) if(!s[k]) s[k] = w();
  if(!Array.isArray(s.order)) s.order = [];
  if(!s.history) s.history = {};
  if(!s.lastDate) s.lastDate = dkey(today());
  if(!s.version) s.version = 3;
  return s;
}
function celiState(){ const s = read('celi') || {}; if(!Array.isArray(s.goals)) s.goals = []; if(!Array.isArray(s.cols)) s.cols = ['Низкая','Средняя','Высокая']; if(!s.version) s.version = 1; return s; }

/* ---- «Планы»: цель → планы А, Б, В с ветками А1, А2 ---- */
function planyState(){
  const s = read('plany') || {}; s.version = 1; s.kind = 'plany';
  s.list = (Array.isArray(s.list) ? s.list : []).filter(g => g && g.id);
  for(const g of s.list){
    for(const k of ['title','why','deadline','link']) if(typeof g[k] !== 'string') g[k] = '';
    g.plans = (Array.isArray(g.plans) ? g.plans : []).filter(p => p && p.id);
    const ids = new Set(g.plans.map(p => p.id));
    for(const p of g.plans){ for(const k of ['title','cond','deadline','plus','risk','note']) if(typeof p[k] !== 'string') p[k] = ''; if(!Array.isArray(p.steps)) p.steps = []; if(!ids.has(p.parent)) p.parent = null; }
    if(!ids.has(g.cur)) g.cur = null;
  }
  return s;
}
const PLAN_ABC = 'АБВГДЕЖЗИКЛМНОПРСТУФХЦЧШЭЮЯ';
const planLetter = i => PLAN_ABC[i % PLAN_ABC.length] + (i >= PLAN_ABC.length ? Math.floor(i / PLAN_ABC.length) + 1 : '');
const planLabelAfter = (l, i) => l + (/\d/.test(l) ? '.' : '') + (i+1);
function planLabels(g){
  const out = {}, walk = (id, l) => g.plans.filter(p => p.parent === id).forEach((p,i) => { out[p.id] = id ? planLabelAfter(l, i) : planLetter(i); walk(p.id, out[p.id]); });
  walk(null, ''); return out;
}
// ближайший шаг текущего плана каждой цели — для «Сегодня»
function planNext(){
  return planyState().list.filter(g => !g.done && g.cur).map(g => { const p = g.plans.find(x => x.id === g.cur), s = p.steps.find(x => !x.done && x.text.trim()); return {goal:g, plan:p, label:planLabels(g)[p.id], step:s}; });
}
const findPlanStep = (s, gid, pid, sid) => { const g = s.list.find(x => x.id === gid), p = g && g.plans.find(x => x.id === pid); return p && p.steps.find(x => x.id === sid); };
function togglePlanStep(gid, pid, sid){ const s = planyState(), x = findPlanStep(s, gid, pid, sid); if(!x) return; x.done = !x.done; if(x.done) x.doneAt = new Date().toISOString(); else delete x.doneAt; write('plany', s); }
function planStep(gid, pid, sid){ return findPlanStep(planyState(), gid, pid, sid); }
function achieveGoal(gid){ const c = celiState(), g = c.goals.find(x => x.id === gid); if(!g) return; g.done = true; g.doneAt = new Date().toISOString(); write('celi', c); }

// Отметка шага цели: обновляет «Цели» и связанные дела в «Неделе» (кроме раздела, который делает это сам)
function setGoalAction(gid, aid, done, skip){
  if(skip !== 'celi'){
    const c = celiState(), g = c.goals.find(x => x.id === gid), a = g && (g.actions||[]).find(x => x.id === aid);
    if(a && a.done !== done){ a.done = done; if(done) a.doneAt = new Date().toISOString(); else delete a.doneAt; write('celi', c); }
  }
  if(skip !== 'nedelya'){
    const s = read('nedelya'); if(!s) return;
    let ch = false;
    for(const sec of ['req','once']) for(let w=0; w<7; w++) for(const it of (s[sec] && s[sec][w]) || []) if(it.link === gid + ':' + aid && it.done !== done){ it.done = done; ch = true; }
    if(ch) write('nedelya', s);
  }
}
async function planAction(gid, aid, dateKey){
  await ensureNedelya();
  const c = celiState(), g = c.goals.find(x => x.id === gid), a = g && g.actions.find(x => x.id === aid);
  if(!a) return false;
  const s = nedelyaState(), w = wdi(parseKey(dateKey)), link = gid + ':' + aid;
  for(const sec of ['req','once']) for(let d=0; d<7; d++) s[sec][d] = s[sec][d].filter(x => !(sec === 'once' && x.link === link));
  s.once[w].push({id: uid('i'), text: a.text, done: !!a.done, link});
  write('nedelya', s);
  return true;
}
function goalOfLink(link){
  if(!link) return null;
  const [gid, aid] = link.split(':'); const c = read('celi');
  const g = c && (c.goals||[]).find(x => x.id === gid);
  return g ? {goal: g, action: (g.actions||[]).find(x => x.id === aid)} : null;
}
// Цепочка «зачем»: от цели вверх до цели жизни
const LEVELS = {strat:'Стратегическая цель', tact:'Тактическая цель', oper:'Операционная цель', proj:'Проект'};
function goalChain(gid, c){
  c = c || celiState(); const out = []; let g = c.goals.find(x => x.id === gid), last = null;
  for(let i=0; g && i<6; i++){ out.push({id:g.id, t:g.title || 'Без названия', l:(g.parent && LEVELS[g.lvl]) || 'Цель', w:g.why || ''}); last = g; if(!g.parent || g.parent === 'life') break; g = c.goals.find(x => x.id === g.parent); }
  const clr = (last && last.parent && last.clr) || '#8E8E93'; out.forEach(x => x.c = clr);
  if(last && last.parent) out.push({id:'life', t:(c.life && c.life.title) || 'Цель жизни пока не записана', l:'Цель жизни', w:(c.life && c.life.why) || '', c:'#BF5AF2'});
  return out;
}
function chainHtml(gid, taskText, c){
  const rows = goalChain(gid, c); if(taskText) rows.unshift({id:'', t:taskText, l:'Задача', w:'', c:rows.length ? rows[0].c : '#8E8E93'});
  return `<div class="vb-ch">${rows.map((r,i) => `${i ? '<div class="ar">↑ ради чего</div>' : ''}<div class="r" ${r.id ? `data-goal="${r.id}"` : ''} style="--bc:${r.c}"><small>${r.l}</small><b>${esc(r.t)}</b>${taskText && r.w ? `<span>${esc(r.w)}</span>` : ''}</div>`).join('')}</div>`;
}
function whySheet(link){
  const r = goalOfLink(link); if(!r){ toast('Эта цель уже удалена'); return; }
  const g = r.goal, on = !!g.parent;
  const sh = openSheet(`<h2>🎯 Зачем я это делаю</h2>${chainHtml(g.id, (r.action && r.action.text) || 'Задача')}
    ${on ? '' : '<p style="font-size:14px">Цель ещё не на карте. Прикрепи её — и здесь будет видна вся цепочка до цели жизни.</p>'}
    <button class="vb-btn pr" data-w="map">${on ? 'Показать на карте' : 'Открыть карту целей'}</button><button class="vb-btn" data-w="no">Закрыть</button>`);
  sh.addEventListener('click', e => { const b = e.target.closest('[data-w],[data-goal]'); if(!b) return;
    if(b.dataset.w === 'no') closeSheet(); else if(b.dataset.w === 'map') go('celi/?map=' + g.id); else go(b.dataset.goal === 'life' ? 'celi/?map=life' : 'celi/?open=' + b.dataset.goal); });
}
// Серия привычки (как в «Привычках»: выходные дни не ломают серию)
function habitStreak(h, s){
  if(!s) s = read('habits'); if(!s || !h) return 0;
  if(h.type === 'quit'){
    const sl = (s.slips && s.slips[h.id]) || {}; let n = 0;
    for(let d = today(); dkey(d) >= (h.start || dkey(today())); d = addDays(d,-1)){ if(sl[dkey(d)]) break; n++; if(n > 4000) break; }
    return n;
  }
  const map = (s.done && s.done[h.id]) || {}; const t = today();
  let d = map[dkey(t)] ? t : addDays(t,-1), n = 0;
  for(let i=0; i<4000; i++){
    const k = dkey(d);
    if(map[k]) n++;
    else if(Array.isArray(h.days) && !h.days[wdi(d)]){ /* выходной */ }
    else break;
    d = addDays(d,-1);
    if(!Object.keys(map).length) break;
  }
  return n;
}
function toggleHabit(hid){
  const s = read('habits'); if(!s) return;
  const k = dkey(today());
  s.done = s.done || {}; s.done[hid] = s.done[hid] || {};
  if(s.done[hid][k]) delete s.done[hid][k]; else s.done[hid][k] = 1;
  write('habits', s);
}
async function toggleNedelya(sec, w, id){
  await ensureNedelya();
  const s = nedelyaState(); const it = (s[sec][w] || []).find(x => x.id === id); if(!it) return;
  it.done = !it.done; write('nedelya', s);
  if(it.link){ const [gid, aid] = it.link.split(':'); setGoalAction(gid, aid, it.done, 'nedelya'); }
}

/* ================= Быстрое добавление ================= */
function dayChips(sel, name){
  const t = today();
  return `<div class="vb-chips" data-name="${name}">${[0,1,2,3,4,5,6].map(i => { const d = addDays(t,i);
    return `<button class="vb-chip ${i===sel?'on':''}" data-v="${dkey(d)}">${i===0?'Сегодня':i===1?'Завтра':DAYS_SHORT[wdi(d)]+' '+d.getDate()}</button>`; }).join('')}</div>`;
}
function chipVal(root, name){ const b = root.querySelector(`.vb-chips[data-name="${name}"] .vb-chip.on`); return b ? b.dataset.v : null; }
function wireChips(root){
  root.querySelectorAll('.vb-chips').forEach(g => g.addEventListener('click', e => {
    const b = e.target.closest('.vb-chip'); if(!b) return;
    g.querySelectorAll('.vb-chip').forEach(x => x.classList.toggle('on', x === b));
  }));
}
const DESTS = [
  ['task','📋','Дело на день'], ['buy','🛒','Покупка'], ['goal','🎯','Новая цель'], ['step','👣','Шаг к цели'], ['plan','🔀','План А, Б, В'],
  ['habit','🔥','Привычка'], ['niche','🧭','Ниша'], ['dec','⚖️','Решение']
];
function quickAdd(prefill){
  const sh = openSheet(`<h2>Быстро добавить</h2>
    <textarea class="vb-in" id="vbQText" rows="2" maxlength="300" placeholder="Что добавить? Например: купить молоко"></textarea>
    <div class="vb-lbl">Куда</div>
    <div class="vb-grid">${DESTS.map(([k,e,t]) => `<button class="vb-dest" data-d="${k}"><span class="e">${e}</span>${t}</button>`).join('')}</div>
    <div id="vbQStep"></div>`);
  const ta = sh.querySelector('#vbQText');
  if(prefill) ta.value = prefill;
  try { ta.focus({preventScroll:true}); } catch(e){}
  sh.querySelector('.vb-grid').addEventListener('click', e => {
    const b = e.target.closest('.vb-dest'); if(!b) return;
    const text = ta.value.trim();
    if(!text){ toast('Сначала напиши, что добавить'); ta.focus(); return; }
    quickStep(b.dataset.d, text);
  });
}
function quickStep(kind, text){
  const back = `<button class="vb-btn" data-q="back">‹ Назад</button>`;
  const title = `<p style="color:var(--vb-text);font-weight:700;font-size:17px">«${esc(text)}»</p>`;
  let html = '';
  if(kind === 'task') html = `<h2>📋 Дело на какой день?</h2>${title}${dayChips(0,'day')}<button class="vb-btn pr" data-q="save">Добавить</button>`;
  else if(kind === 'buy') html = `<h2>🛒 Покупка</h2>${title}<div class="vb-lbl">День</div>${dayChips(0,'day')}<div class="vb-lbl">Раздел</div>
      <div class="vb-chips" data-name="cat">${listCats().map(c => `<button class="vb-chip ${c===listCats.other?'on':''}" data-v="${esc(c)}">${esc(c)}</button>`).join('')}</div>
      <button class="vb-btn pr" data-q="save">Добавить в список</button>`;
  else if(kind === 'goal'){ const c = celiState();
    html = `<h2>🎯 Новая цель</h2>${title}<div class="vb-lbl">Значимость</div>
      <div class="vb-chips" data-name="col">${[0,1,2].map(i => `<button class="vb-chip ${i===1?'on':''}" data-v="${i}">${['🟢','🟡','🔴'][i]} ${esc(c.cols[i])}</button>`).join('')}</div>
      <button class="vb-btn pr" data-q="save">Создать цель</button>`; }
  else if(kind === 'step'){ const c = celiState(); const gs = c.goals.filter(g => !g.done).sort((a,b) => b.col - a.col);
    html = `<h2>👣 Шаг к какой цели?</h2>${title}` + (gs.length ? `<div class="vb-chips" data-name="goal">${gs.map((g,i) => `<button class="vb-chip ${i===0?'on':''}" data-v="${g.id}">${['🟢','🟡','🔴'][g.col]} ${esc(g.title || 'Без названия')}</button>`).join('')}</div>
      <button class="vb-btn pr" data-q="save">Добавить шаг</button>` : `<p>Пока нет целей. Сначала создай цель.</p>`); }
  else if(kind === 'plan') html = `<h2>🔀 Новая цель в «Планы»</h2>${title}<p>Создам цель с планом А и открою схему, чтобы добавить запасные планы.</p><button class="vb-btn pr" data-q="save">Создать</button>`;
  else if(kind === 'habit') html = `<h2>🔥 Новая привычка</h2>${title}<p>Будет каждый день. Дни, цвет и тип можно поменять в «Привычках».</p><button class="vb-btn pr" data-q="save">Создать привычку</button>`;
  else if(kind === 'niche') html = `<h2>🧭 Новая ниша</h2>${title}<p>Откроется оценка ниши по критериям — название уже будет вписано.</p><button class="vb-btn pr" data-q="save">Оценить нишу</button>`;
  else if(kind === 'dec') html = `<h2>⚖️ Новое решение</h2>${title}<p>Создам черновик решения и открою его.</p><button class="vb-btn pr" data-q="save">Создать решение</button>`;
  const sh = openSheet(html + back);
  wireChips(sh);
  sh.addEventListener('click', async e => {
    const b = e.target.closest('[data-q]'); if(!b) return;
    if(b.dataset.q === 'back'){ quickAdd(text); return; }
    b.disabled = true;
    await quickSave(kind, text, sh);
  });
}
async function quickSave(kind, text, sh){
  if(kind === 'task' || kind === 'buy'){
    await ensureNedelya();
    const s = nedelyaState(), dk = chipVal(sh,'day') || dkey(today()), w = wdi(parseKey(dk));
    if(kind === 'task') s.once[w].push({id: uid('i'), text, done:false});
    else s.temp[w].push({id: uid('i'), text, done:false, cat: chipVal(sh,'cat') || (listCats(), listCats.other)});
    write('nedelya', s); closeSheet();
    toast(kind === 'task' ? '📋 Добавлено в «Неделю»' : '🛒 Добавлено в список на день');
    touched('nedelya');
  } else if(kind === 'goal'){
    const c = celiState();
    c.goals.push({id: uid('g'), col: +(chipVal(sh,'col') || 1), title: text, why:'', deadline:'', done:false, doneAt:'', created: new Date().toISOString(), actions:[]});
    write('celi', c); closeSheet(); toast('🎯 Цель добавлена'); touched('celi');
  } else if(kind === 'step'){
    const c = celiState(), g = c.goals.find(x => x.id === chipVal(sh,'goal')); if(!g){ closeSheet(); return; }
    g.actions.push({id: uid('g'), text, done:false});
    write('celi', c); closeSheet(); toast('👣 Шаг добавлен к «' + (g.title||'').slice(0,20) + '»'); touched('celi');
  } else if(kind === 'habit'){
    const s = read('habits') || {version:2, habits:[], done:{}, notes:{}, slips:{}, moods:{}, settings:{warnOn:true, warnTime:'20:00'}, perfect:[], seen:null, lastSummary:null};
    const COLORS = ['#E5484D','#F76B15','#D69E00','#30A46C','#12A594','#0090FF','#3E63DD','#8E4EC6','#D6409F','#8D6E5A'];
    const id = uid('h');
    s.habits.push({id, name: text.slice(0,60), color: COLORS[s.habits.length % COLORS.length], type:'do', days:[1,1,1,1,1,1,1], start: dkey(today()), createdAt: Date.now()});
    for(const k of ['done','notes','slips','moods']){ s[k] = s[k] || {}; s[k][id] = {}; }
    write('habits', s); closeSheet(); toast('🔥 Привычка создана'); touched('habits');
  } else if(kind === 'plan'){
    const s = planyState(), pid = uid('p'), id = uid('p');
    s.list.push({id, title: text.slice(0,200), why:'', deadline:'', link:'', done:false, doneAt:'', created: new Date().toISOString(), cur: pid, plans:[{id: pid, parent:null, title:'Основной план', cond:'', deadline:'', plus:'', risk:'', note:'', steps:[]}]});
    if(!write('plany', s)) return; closeSheet(); if(PAGE === 'plany') frozen = true; go('plany/?open=' + id);
  } else if(kind === 'niche'){
    closeSheet(); go('nishi/?new=' + encodeURIComponent(text));
  } else if(kind === 'dec'){
    const s = read('resheniya') || {version:1, decisions:[], templates:[]};
    const id = uid('x');
    s.decisions.push({id, title: text.slice(0,120), created: new Date().toISOString(), status:'draft'});
    write('resheniya', s); closeSheet(); go('resheniya/?open=' + id);
  }
}

/* ================= Поиск ================= */
function searchIndex(){
  const out = [];
  const n = read('nedelya');
  if(n){
    const SEC = {req:'Обязательное', once:'Дело', temp:'Список на день'};
    for(const sec of ['req','once','temp']) for(let w=0; w<7; w++) for(const it of (n[sec] && n[sec][w]) || [])
      out.push({e:'📋', t: it.text, s: `${NAMES.nedelya} · ${['Пн','Вт','Ср','Чт','Пт','Сб','Вс'][w]} · ${SEC[sec]}${it.note ? ' · ' + it.note : ''}`, x: it.note || '', url:'nedelya/'});
    for(const it of n.order || []) out.push({e:'🛒', t: it.text, s:'Нужно заказать', x:'', url:'nedelya/'});
  }
  const c = read('celi');
  if(c) for(const g of c.goals || []){
    out.push({e:'🎯', t: g.title || 'Без названия', s: `${NAMES.celi}${g.done ? ' · достигнута' : ''}${g.why ? ' · ' + g.why : ''}`, x: g.why || '', url:'celi/?open=' + g.id});
    for(const a of g.actions || []) out.push({e:'👣', t: a.text, s:`Шаг к цели «${g.title}»${a.done ? ' · сделано' : ''}`, x:'', url:'celi/?open=' + g.id});
  }
  for(const g of planyState().list){
    const L = planLabels(g);
    out.push({e:'🔀', t: g.title || 'Без названия', s: NAMES.plany + (g.done ? ' · достигнута' : ''), x: g.why, url:'plany/?open=' + g.id});
    for(const p of g.plans){ const url = `plany/?open=${g.id}&plan=${p.id}`; out.push({e:'🔀', t: p.title || 'План ' + L[p.id], s:`План ${L[p.id]} · ${g.title}${p.cond ? ' · если ' + p.cond : ''}`, x:[p.plus,p.risk,p.note].join(' '), url});
      for(const a of p.steps) out.push({e:'👣', t: a.text, s:`Шаг плана ${L[p.id]} · ${g.title}${a.done ? ' · сделано' : ''}`, x:'', url}); }
  }
  const h = read('habits');
  if(h) for(const x of h.habits || []){
    const notes = Object.values((h.notes && h.notes[x.id]) || {}).join(' · ');
    out.push({e:'🔥', t: x.name, s: NAMES.habits + (notes ? ' · ' + notes : ''), x: notes, url:'habits/'});
  }
  const ni = read('nishi');
  if(ni) for(const x of ni.niches || []) out.push({e:'🧭', t: x.name, s: NAMES.nishi + (x.notes ? ' · ' + x.notes : ''), x: x.notes || '', url:'nishi/?open=' + x.id});
  const r = read('resheniya');
  if(r) for(const d of r.decisions || []) out.push({e:'⚖️', t: d.title || 'Без названия', s: NAMES.resheniya + (d.problem ? ' · ' + d.problem : ''), x: [d.problem, d.goal, d.why].filter(Boolean).join(' '), url:'resheniya/?open=' + d.id});
  return out;
}
function mark(s, q){ const i = s.toLowerCase().indexOf(q); return i < 0 ? esc(s) : esc(s.slice(0,i)) + '<mark>' + esc(s.slice(i, i+q.length)) + '</mark>' + esc(s.slice(i+q.length)); }
function search(){
  const sh = openSheet(`<h2>🔍 Поиск</h2><input class="vb-in" id="vbS" placeholder="Дела, цели, планы, привычки, ниши, решения…" autocomplete="off" enterkeyhint="search"><div id="vbSR"></div>`);
  const inp = sh.querySelector('#vbS'), box = sh.querySelector('#vbSR'), idx = searchIndex();
  const run = () => {
    const q = inp.value.trim().toLowerCase();
    if(!q){ box.innerHTML = `<p>Ищет по всем разделам сразу: тексты, заметки, цели и их шаги.</p>`; return; }
    const res = idx.filter(r => r.t.toLowerCase().includes(q) || r.s.toLowerCase().includes(q) || r.x.toLowerCase().includes(q)).slice(0, 60);
    box.innerHTML = res.length ? res.map(r => `<button class="vb-res" data-url="${esc(r.url)}"><span class="e">${r.e}</span><span class="t">${mark(r.t,q)}<small>${mark(r.s,q)}</small></span></button>`).join('')
      : `<p>Ничего не нашлось.</p>`;
  };
  inp.addEventListener('input', run); run();
  box.addEventListener('click', e => { const b = e.target.closest('[data-url]'); if(b){ closeSheet(); go(b.dataset.url); } });
  try { inp.focus({preventScroll:true}); } catch(e){}
}

/* ================= Синхронизация через GitHub ================= */
const GIST_DESC = 'Вайб — синхронизация (не удалять)';
const GIST_FILE = 'vaib.json';
let syncing = false, syncAgain = false;
function scheduleSync(){
  const c = syncCfg(); if(!c.token || !c.gist) return;
  clearTimeout(syncTimer); syncTimer = setTimeout(() => sync(), 4000);
}
async function gh(path, opts = {}){
  const c = syncCfg();
  const res = await fetch('https://api.github.com' + path, Object.assign({cache:'no-store'}, opts, {
    headers: Object.assign({'Authorization': 'Bearer ' + (opts.token || c.token), 'Accept':'application/vnd.github+json'}, opts.body ? {'Content-Type':'application/json'} : {})
  }));
  if(!res.ok){ const err = new Error('GitHub ' + res.status); err.status = res.status; throw err; }
  return res.status === 204 ? null : res.json();
}
async function readGist(id, token){
  const g = await gh('/gists/' + id, {token});
  const f = g.files && g.files[GIST_FILE];
  if(!f) return {data:{}, mt:{}};
  let txt = f.content;
  if(f.truncated && f.raw_url){ txt = await (await fetch(f.raw_url, {cache:'no-store'})).text(); }
  try { const o = JSON.parse(txt); return {data: o.data || {}, mt: o.mt || {}}; } catch(e){ return {data:{}, mt:{}}; }
}
function localPack(){
  const c = syncCfg(), data = {}, mt = {};
  for(const a of SYNC_APPS){ const r = localStorage.getItem(KEYS[a]); if(r){ data[a] = r; mt[a] = (c.mt && c.mt[a]) || 0; } }
  return {data, mt};
}
async function writeGist(id, pack){
  await gh('/gists/' + id, {method:'PATCH', body: JSON.stringify({files: {[GIST_FILE]: {content: JSON.stringify({vaib:1, date:new Date().toISOString(), data: pack.data, mt: pack.mt})}}})});
}
async function sync(){
  const c = syncCfg(); if(!c.token || !c.gist || IN_FRAME) return;
  if(syncing){ syncAgain = true; return; }
  if(!navigator.onLine) return;
  syncing = true; clearTimeout(syncTimer); syncTimer = null;
  try {
    const remote = await readGist(c.gist);
    const cfg = syncCfg(); cfg.base = cfg.base || {}; cfg.mt = cfg.mt || {};
    const out = {data: Object.assign({}, remote.data), mt: Object.assign({}, remote.mt)};
    let push = false; const pulled = [];
    for(const a of SYNC_APPS){
      const lraw = localStorage.getItem(KEYS[a]), rraw = typeof remote.data[a] === 'string' ? remote.data[a] : null;
      const lh = lraw ? hash(lraw) : '', rh = rraw ? hash(rraw) : '', base = cfg.base[a] || '';
      if(lh === rh){ cfg.base[a] = lh; continue; }
      const lc = lh !== base, rc = rh !== base;
      let dir = null;
      if(lc && !rc) dir = 'push'; else if(!lc && rc) dir = 'pull';
      else dir = (cfg.mt[a] || 0) > (remote.mt[a] || 0) ? 'push' : 'pull';
      if(dir === 'pull' && rraw === null) dir = 'push';
      if(dir === 'push' && lraw === null) dir = 'pull';
      if(dir === 'push'){ out.data[a] = lraw; out.mt[a] = cfg.mt[a] || Date.now(); cfg.base[a] = lh; push = true; }
      else if(rraw !== null){ rawSet.call(localStorage, KEYS[a], rraw); cfg.base[a] = rh; cfg.mt[a] = remote.mt[a] || 0; pulled.push(a); }
    }
    if(push) await writeGist(c.gist, out);
    cfg.last = Date.now(); cfg.err = '';
    saveSyncCfg(Object.assign(syncCfg(), {base: cfg.base, mt: cfg.mt, last: cfg.last, err: ''}));
    if(pulled.length){
      if(PAGE === 'today'){ if(window.VaibDash) window.VaibDash.render(); }
      else if(pulled.includes(PAGE)) { toast('☁️ Получены изменения с другого устройства'); setTimeout(reloadPage, 600); }
    }
  } catch(e){
    const cfg = syncCfg(); cfg.err = e.status === 401 ? 'Ключ GitHub не подходит или отозван' : e.status === 404 ? 'Облачная копия не найдена' : 'Нет связи с GitHub'; saveSyncCfg(cfg);
  } finally {
    syncing = false;
    if(syncAgain){ syncAgain = false; scheduleSync(); }
  }
}
async function connectSync(token){
  token = token.trim();
  if(!token) throw new Error('Вставь ключ');
  let gists;
  try { gists = await gh('/gists?per_page=100', {token}); }
  catch(e){ throw new Error(e.status === 401 ? 'Ключ не подходит. Проверь, что скопировал его целиком.' : 'Не удалось связаться с GitHub. Проверь интернет.'); }
  const found = gists.find(g => g.description === GIST_DESC && g.files && g.files[GIST_FILE]);
  const cfg = {token, gist:null, base:{}, mt: syncCfg().mt || {}};
  if(found){
    cfg.gist = found.id;
    const remote = await readGist(found.id, token);
    const has = Object.keys(remote.data).length;
    const local = localPack();
    if(has && Object.keys(local.data).length){
      if(confirm('В облаке уже есть данные «Вайба» с другого устройства.\n\nОК — взять данные из облака (данные на этом устройстве заменятся).\nОтмена — оставить данные этого устройства и заменить ими облако.')){
        for(const a of SYNC_APPS) if(typeof remote.data[a] === 'string'){ rawSet.call(localStorage, KEYS[a], remote.data[a]); cfg.base[a] = hash(remote.data[a]); cfg.mt[a] = remote.mt[a] || 0; }
      } else {
        await writeGist(found.id, local);
        for(const a of Object.keys(local.data)) cfg.base[a] = hash(local.data[a]);
      }
    } else if(has){
      for(const a of SYNC_APPS) if(typeof remote.data[a] === 'string'){ rawSet.call(localStorage, KEYS[a], remote.data[a]); cfg.base[a] = hash(remote.data[a]); cfg.mt[a] = remote.mt[a] || 0; }
    } else {
      await writeGist(found.id, local);
      for(const a of Object.keys(local.data)) cfg.base[a] = hash(local.data[a]);
    }
  } else {
    const local = localPack();
    const g = await gh('/gists', {token, method:'POST', body: JSON.stringify({description: GIST_DESC, public:false,
      files: {[GIST_FILE]: {content: JSON.stringify({vaib:1, date:new Date().toISOString(), data: local.data, mt: local.mt})}}})});
    cfg.gist = g.id;
    for(const a of Object.keys(local.data)) cfg.base[a] = hash(local.data[a]);
  }
  cfg.last = Date.now();
  saveSyncCfg(cfg);
  return found ? 'linked' : 'created';
}
function disconnectSync(){ saveSyncCfg({mt: syncCfg().mt || {}}); }
function syncStatus(){
  const c = syncCfg();
  if(!c.token || !c.gist) return {on:false};
  return {on:true, last: c.last || 0, err: c.err || ''};
}

/* ================= Напоминания в Календарь ================= */
function icsFile(){
  const s = settings(), t = today();
  const stamp = new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+/,'');
  const ev = s.reminders.filter(r => r.on && /^\d{2}:\d{2}$/.test(r.t)).map((r,i) => {
    let d = t;
    if(r.day === 'SU') while(d.getDay() !== 0) d = addDays(d,1);
    const ds = dkey(d).replace(/-/g,'') + 'T' + r.t.replace(':','') + '00';
    return ['BEGIN:VEVENT', `UID:vaib-${i}-${r.t.replace(':','')}-${r.day||'D'}@vaib`, `DTSTAMP:${stamp}`, `DTSTART:${ds}`, 'DURATION:PT10M',
      r.day === 'SU' ? 'RRULE:FREQ=WEEKLY;BYDAY=SU' : 'RRULE:FREQ=DAILY', `SUMMARY:${r.text.replace(/[,;\\]/g, m => '\\' + m)}`,
      `URL:${BASE}`, `DESCRIPTION:Открыть «Вайб»: ${BASE}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${r.text.replace(/[,;\\]/g, m => '\\' + m)}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT'].join('\r\n');
  });
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Vaib//RU','CALSCALE:GREGORIAN','X-WR-CALNAME:Вайб', ...ev, 'END:VCALENDAR'].join('\r\n');
}
function downloadIcs(){
  const blob = new Blob([icsFile()], {type:'text/calendar'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url;
  if(!/iPhone|iPad/.test(navigator.userAgent)) a.download = 'vaib-napominaniya.ics';
  else a.target = '_blank';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/* ================= Кнопки на странице ================= */
function mountUi(){
  if(IN_FRAME) return;
  const fab = document.createElement('button');
  fab.className = 'vb-fab'; fab.textContent = '+'; fab.setAttribute('aria-label', 'Быстро добавить');
  fab.addEventListener('click', () => quickAdd());
  document.body.appendChild(fab);
  const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? '⌘' : 'Ctrl+';
  const addSide = () => {
    const nav = document.querySelector('.vb-tabbar'); if(!nav){ setTimeout(addSide, 50); return; }
    if(nav.querySelector('.vb-side')) return;
    const box = document.createElement('div'); box.className = 'vb-side';
    box.innerHTML = `<button data-vb="add"><span>➕</span>Добавить<span class="k">${mac}J</span></button><button data-vb="search"><span>🔍</span>Поиск<span class="k">${mac}K</span></button>`;
    box.addEventListener('click', e => { const b = e.target.closest('[data-vb]'); if(!b) return; b.dataset.vb === 'add' ? quickAdd() : search(); });
    nav.appendChild(box);
  };
  addSide();
  document.addEventListener('keydown', e => {
    if(!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return;
    const k = e.key.toLowerCase();
    if(k === 'k' || k === 'л'){ e.preventDefault(); search(); }
    else if(k === 'j' || k === 'о'){ e.preventDefault(); quickAdd(); }
  });
  document.addEventListener('keydown', e => { if(e.key === 'Escape' && sheetEl) closeSheet(); });
  // синхронизация: при открытии, при возвращении в приложение и при уходе с него
  setTimeout(sync, 600);
  document.addEventListener('visibilitychange', () => { if(document.visibilityState === 'visible') sync(); else if(syncTimer){ sync(); } });
  addEventListener('online', () => sync());
}
if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountUi); else mountUi();

// Ссылки вида ?open=… — раздел откроет нужную запись; потом убираем их из адреса
function param(name){ return new URLSearchParams(location.search).get(name); }
function clearParams(){ try { history.replaceState(null, '', location.pathname); } catch(e){} }

window.Vaib = {BASE, PAGE, KEYS, NAMES, CATS, read, write, dkey, parseKey, today, addDays, wdi, uid, esc,
  settings, saveSettings, applyTheme, ACCENTS, ICONS, BGS, bgDef, CARD_TONES, ICON_STYLES, tabIcon, refreshTabIcons, openSheet, closeSheet, toast, go,
  planyState, planLabels, planLetter, planLabelAfter, planNext, togglePlanStep, planStep, achieveGoal,
  ensureNedelya, setGoalAction, planAction, goalOfLink, goalChain, chainHtml, whySheet, habitStreak, toggleHabit, toggleNedelya,
  quickAdd, search, sync, connectSync, disconnectSync, syncStatus, downloadIcs, param, clearParams, reloadPage, wireChips, chipVal, dayChips};
})();
