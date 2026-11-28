'use strict';
/* ============ تشغيل التطبيق ============ */
async function boot() {
  applyLang(); applyTheme();
  matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', () => { if (S.prefs.theme === 'auto') { applyTheme(); renderHeader(); } });

  $('#repoSearch').addEventListener('input', debounce(e => { S.repoQuery = e.target.value; renderSidebar(); }, 120));
  $('#btnNewRepo').addEventListener('click', doNewRepo);
  applyZoom();
  $('#btnReload').addEventListener('click', () => loadRepos());

  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openPalette(); }
    else if ((e.ctrlKey || e.metaKey) && e.key === '/') { e.preventDefault(); $('#repoSearch').focus(); }
    else if (e.key === '?' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) { openShortcuts(); }
  });
  window.addEventListener('beforeunload', e => {
    if (editorDirty()) { e.preventDefault(); e.returnValue = ''; }
  });
  window.addEventListener('unhandledrejection', e => {
    const m = e.reason && e.reason.message;
    if (m && m !== 'اتلغى') toast(m, 'err');
  });
  window.addEventListener('online', () => { S.online = true; renderStatus(); });
  window.addEventListener('offline', () => { S.online = false; renderStatus(); });
  // منع فتح الملفات المسحوبة بالغلط في المتصفح
  window.addEventListener('dragover', e => { if (!e.target.closest?.('.files')) e.preventDefault(); });
  window.addEventListener('drop', e => { if (!e.target.closest?.('.files')) e.preventDefault(); });

  if (location.protocol.startsWith('http') && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

  if (!S.token) { S.page = 'welcome'; renderAll(); return; }
  S.page = 'home'; renderAll();
  try {
    S.me = await fetchMe(S.token);
    renderAll();
    loadRepos();
  } catch (e) {
    if (e.status === 401) { toast(e.message, 'err'); S.page = 'settings'; }
    else { toast(e.message, 'err'); }
    renderAll();
  }
}
document.addEventListener('DOMContentLoaded', boot);
