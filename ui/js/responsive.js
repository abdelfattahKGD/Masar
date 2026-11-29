'use strict';
/* الأدراج وشريط التنقل السفلي للشاشات الصغيرة. بيتحمّل بعد views.js ومش بيغيّر فيه حاجة غير تغليف renderAll. */
(function () {
  Object.assign(EN_DICT, { 'المشاريع': 'Repos', 'الأدوات': 'Tools', 'الرئيسية': 'Home' });
  const mq = matchMedia('(max-width: 860px)');
  const nav = document.createElement('nav'); nav.id = 'bnav'; nav.className = 'bnav'; nav.hidden = true;
  const scrim = document.createElement('div'); scrim.className = 'drawer-scrim'; scrim.hidden = true;
  const shell = () => document.querySelector('.shell');
  const ITEMS = [['repos', 'folder', 'المشاريع'], ['main', 'home', 'الرئيسية'], ['tools', 'sliders', 'الأدوات']];
  let open = null, lastKey = '';

  function setDrawer(which) {
    open = which === open ? null : which;
    const s = shell(); if (!s) return;
    s.classList.toggle('open-repos', open === 'repos');
    s.classList.toggle('open-tools', open === 'tools');
    scrim.hidden = !open;
    nav.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.k === (open || 'main')));
  }
  function build() {
    nav.innerHTML = '';
    ITEMS.forEach(([k, ic, label]) => {
      const b = document.createElement('button'); b.type = 'button'; b.dataset.k = k;
      b.append(ico(ic, 20), document.createTextNode(T(label)));
      b.onclick = () => (k === 'main' ? (setDrawer(null), document.querySelector('#view')?.scrollTo({ top: 0, behavior: 'smooth' })) : setDrawer(k));
      nav.append(b);
    });
    nav.querySelector('[data-k="' + (open || 'main') + '"]').classList.add('on');
  }
  function sync() {
    build();
    nav.hidden = !(mq.matches && S.token && S.page !== 'welcome');
    const key = S.page + '|' + (S.repo ? S.repo.full_name : '');
    if (key !== lastKey) { lastKey = key; if (open) setDrawer(open); }
  }

  scrim.onclick = () => open && setDrawer(open);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && open && !document.querySelector('.overlay')) setDrawer(open); });
  // أي ضغطة جوه القايمة أو الأدوات بتقفل الدرج بعد ما الأكشن يشتغل
  document.addEventListener('click', e => {
    if (open && e.target.closest('#repoList, #blocks') && e.target.closest('button, .repo-item, a, [role=button]')) setTimeout(() => open && setDrawer(open), 60);
  });
  mq.addEventListener('change', () => { if (open) setDrawer(open); sync(); });

  const app = document.getElementById('app');
  app.append(nav); document.body.append(scrim);
  const orig = window.renderAll;
  window.renderAll = function (...a) { const r = orig.apply(this, a); sync(); return r; };
  const origChrome = window.renderChrome;
  window.renderChrome = function (...a) { const r = origChrome.apply(this, a); sync(); return r; };
  sync();
})();
