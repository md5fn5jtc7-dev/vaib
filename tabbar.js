// Навигация «Вайба»: на телефоне — вкладки внизу, на компьютере — меню слева (вид задаёт tabbar.css).
(function(){
  const me = document.currentScript;
  const base = new URL('./', me.src).href;              // корень приложения
  const TABS = [
    ['',           '🏠', 'Сегодня'],
    ['habits/',    '🔥', 'Привычки'],
    ['nedelya/',   '📋', 'Неделя'],
    ['celi/',      '🎯', 'Цели'],
    ['nishi/',     '🧭', 'Ниши'],
    ['resheniya/', '⚖️', 'Решения']
  ];
  const here = location.href.split('#')[0].split('?')[0].replace(/index\.html$/, '');
  const rel = here.startsWith(base) ? here.slice(base.length) : '';
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  const nav = document.createElement('nav');
  nav.className = 'vb-tabbar';
  nav.innerHTML = `<div class="brand">Вайб</div>` + TABS.map(([p, icon, title], i) =>
    `<a href="${base + p}" class="${rel === p ? 'on' : ''}"><span class="i">${icon}</span><span class="t">${title}</span><span class="k">${isMac ? '⌘' : 'Ctrl+'}${i+1}</span></a>`
  ).join('');
  document.body.appendChild(nav);
  const root = document.documentElement;
  root.classList.add('vb-has-tabbar', 'vb-page-' + (rel.replace(/\/$/, '') || 'today'));
  if(me.dataset.toast === 'bottom') root.classList.add('vb-toast-up');
  // ⌘1…⌘6 (Ctrl+1…6 на Windows) — переход между разделами
  document.addEventListener('keydown', e => {
    if(!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return;
    const n = +e.key;
    if(n >= 1 && n <= TABS.length){ e.preventDefault(); location.href = base + TABS[n-1][0]; }
  });
  try { localStorage.setItem('vaib-last', rel); } catch(e){}
})();
