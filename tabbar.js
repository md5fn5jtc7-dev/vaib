// Навигация «Вайба»: на телефоне — вкладки внизу, на компьютере — меню слева (вид задаёт tabbar.css).
(function(){
  const me = document.currentScript;
  const base = new URL('./', me.src).href;              // корень приложения
  const TABS = [
    ['',           '🏠', 'Сегодня'],
    ['habits/',    '🔥', 'Привычки'],
    ['nedelya/',   '📋', 'Неделя'],
    ['celi/',      '🎯', 'Цели'],
    ['plany/',     '🔀', 'Планы'],
    ['nishi/',     '🧭', 'Ниши'],
    ['resheniya/', '⚖️', 'Решения']
  ];
  // порядок и видимость вкладок из настроек «Вайба»
  let order = TABS;
  try {
    const st = JSON.parse(localStorage.getItem('vaib-settings')) || {};
    if(Array.isArray(st.tabs)){
      const byPath = Object.fromEntries(TABS.map(t => [t[0], t]));
      order = st.tabs.filter(p => byPath[p]).map(p => byPath[p]);
      for(const t of TABS) if(!order.includes(t)) order.push(t);
    }
    const hid = Array.isArray(st.hidden) ? st.hidden : [];
    order = order.filter(t => t[0] === '' || !hid.includes(t[0]));
  } catch(e){}
  const here = location.href.split('#')[0].split('?')[0].replace(/index\.html$/, '');
  const rel = here.startsWith(base) ? here.slice(base.length) : '';
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  const nav = document.createElement('nav');
  nav.className = 'vb-tabbar';
  const jp = !!(window.Vaib && Vaib.settings().iconStyle && Vaib.settings().iconStyle !== 'emoji');
  nav.innerHTML = `<div class="brand">Вайб</div>` + order.map(([p, icon, title], i) =>
    `<a href="${base + p}" class="${rel === p ? 'on' : ''}"><span class="i${jp ? ' jp' : ''}" data-p="${p}" data-e="${icon}">${window.Vaib ? Vaib.tabIcon(p, icon) : icon}</span><span class="t">${title}</span><span class="k">${isMac ? '⌘' : 'Ctrl+'}${i+1}</span></a>`
  ).join('');
  document.body.appendChild(nav);
  const root = document.documentElement;
  root.classList.add('vb-has-tabbar', 'vb-page-' + (rel.replace(/\/$/, '') || 'today'));
  if(me.dataset.toast === 'bottom') root.classList.add('vb-toast-up');
  // ⌘1…⌘N (Ctrl+1…6 на Windows) — переход между разделами
  document.addEventListener('keydown', e => {
    if(!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return;
    const n = +e.key;
    if(n >= 1 && n <= order.length){ e.preventDefault(); location.href = base + order[n-1][0]; }
  });
  try { localStorage.setItem('vaib-last', rel); } catch(e){}
})();
