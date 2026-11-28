'use strict';
/* ============ نظرة عامة، مقارنة، لوحة أوامر، اختصارات ============ */
const LANG_COLORS = ['#f1e05a', '#3572A5', '#e34c26', '#b07219', '#178600', '#dea584', '#89e051', '#00ADD8', '#c6538c', '#563d7c'];

/* ---------- نظرة عامة ---------- */
async function loadOverview() {
  const full = R();
  S.overview = { full, loading: true };
  const safe = (p, d) => gh('GET', p).catch(() => d);
  const [langs, contribs, rel] = await Promise.all([safe(rp('/languages'), {}), safe(rp('/contributors?per_page=12'), []), safe(rp('/releases/latest'), null)]);
  if (!S.repo || S.repo.full_name !== full) return;
  S.overview = { full, langs: langs || {}, contribs: Array.isArray(contribs) ? contribs : [], rel };
  if (S.tab === 'overview') renderMain();
}
function copyRow(label, text) {
  return h('div', { class: 'copy-row' }, h('span', { class: 'lbl' }, label), h('code', { dir: 'ltr' }, text), h('button', { class: 'icon-btn', title: 'نسخ', onclick: () => copyText(text) }, ico('copy', 15)));
}
function viewOverview() {
  const r = S.repo, root = h('div', { class: 'overview' });
  if (!S.overview || S.overview.full !== r.full_name || S.overview.loading) {
    if (!S.overview || S.overview.full !== r.full_name) loadOverview();
    root.append(h('div', { class: 'loading-box big' }, h('span', { class: 'spin' }), 'بجهّز النظرة العامة…'));
    return root;
  }
  const o = S.overview;
  root.append(h('div', { class: 'ov-head card' },
    h('div', { class: 'ov-t' }, avatarEl(r.owner?.avatar_url, r.owner?.login, 44), h('div', null, h('h2', { dir: 'ltr' }, r.full_name), r.fork && r.parent ? h('div', { class: 'hint' }, 'Fork من ', h('b', { dir: 'ltr' }, r.parent.full_name)) : null)),
    r.description ? h('p', { class: 'ov-d', dir: 'auto' }, r.description) : h('p', { class: 'hint' }, 'مفيش وصف للـ repo ده.'),
    (r.topics || []).length ? h('div', { class: 'row' }, r.topics.map(t => h('span', { class: 'chip topic' }, t))) : null,
    r.homepage ? h('a', { href: r.homepage, target: '_blank', rel: 'noopener', dir: 'ltr' }, r.homepage) : null));
  const st = (ic, l, v) => h('div', { class: 'stat' }, h('b', null, h('span', { class: 'st-i' }, ico(ic, 16)), typeof v === 'number' ? v.toLocaleString('en') : v), h('span', null, l));
  root.append(h('div', { class: 'stats' },
    st('star', 'نجوم', r.stargazers_count ?? 0), st('fork', 'Forks', r.forks_count ?? 0), st('eye', 'متابعين', r.subscribers_count ?? r.watchers_count ?? 0),
    st('circleDot', 'Issues مفتوحة', r.open_issues_count ?? 0), st('file', 'الحجم', fmtSize((r.size || 0) * 1024)), st('flag', 'الترخيص', r.license?.spdx_id || r.license?.name || '—')));
  const grid = h('div', { class: 'ov-grid' });
  grid.append(h('section', { class: 'card' }, h('h3', null, ico('download', 18), 'نسخ المشروع (Clone)'),
    copyRow('HTTPS', r.clone_url), copyRow('SSH', r.ssh_url), copyRow('Command', `git clone ${r.clone_url}`),
    h('div', { class: 'row', style: { marginTop: '10px' } }, h('button', { class: 'btn small', onclick: () => openExternal(`${r.html_url}/archive/refs/heads/${encodeURIComponent(S.branch)}.zip`) }, ico('download', 14), 'تحميل ZIP'), h('button', { class: 'btn small', onclick: () => openExternal(r.html_url) }, ico('external', 14), 'على GitHub'))));
  const total = Object.values(o.langs).reduce((a, b) => a + b, 0);
  const langCard = h('section', { class: 'card' }, h('h3', null, ico('code', 18), 'اللغات'));
  if (total) {
    const entries = Object.entries(o.langs).sort((a, b) => b[1] - a[1]);
    langCard.append(h('div', { class: 'lang-bar', dir: 'ltr' }, entries.map(([n, b], i) => h('span', { style: { width: (b / total * 100) + '%', background: LANG_COLORS[i % LANG_COLORS.length] }, title: n }))),
      h('div', { class: 'lang-leg', dir: 'ltr' }, entries.slice(0, 8).map(([n, b], i) => h('span', { class: 'lg-i' }, h('i', { style: { background: LANG_COLORS[i % LANG_COLORS.length] } }), n, h('small', null, (b / total * 100).toFixed(1) + '%')))));
  } else langCard.append(h('div', { class: 'hint' }, 'مفيش كود يتحلل لسه.'));
  grid.append(langCard);
  grid.append(h('section', { class: 'card' }, h('h3', null, ico('users', 18), 'أكتر المساهمين'),
    o.contribs.length ? h('div', { class: 'contribs' }, o.contribs.map(c => h('button', { class: 'contrib', onclick: () => openExternal(c.html_url) }, avatarEl(c.avatar_url, c.login, 30), h('span', { dir: 'ltr' }, c.login), h('small', null, c.contributions + ' commit')))) : h('div', { class: 'hint' }, 'مفيش بيانات.')));
  grid.append(h('section', { class: 'card' }, h('h3', null, ico('pkg', 18), 'آخر Release'),
    o.rel ? h('div', null, h('div', { class: 'row' }, h('b', { dir: 'auto' }, o.rel.name || o.rel.tag_name), h('code', { dir: 'ltr' }, o.rel.tag_name), h('span', { class: 'hint' }, timeAgo(o.rel.published_at))), h('button', { class: 'btn small', style: { marginTop: '8px' }, onclick: () => { S.relMode = 'releases'; setTab('releases'); } }, 'كل الـ Releases')) : h('div', { class: 'hint' }, 'لسه مفيش Release.')));
  root.append(grid);
  root.append(h('div', { class: 'hint' }, `اتعمل ${fmtDate(r.created_at)} • آخر تحديث ${timeAgo(r.pushed_at)}`));
  return root;
}

/* ---------- مقارنة فرعين ---------- */
async function doCompare() {
  if (!S.repo || S.branches.length < 2) { toast('محتاج فرعين على الأقل.', 'info'); return; }
  const def = S.repo.default_branch;
  const mk = (sel) => h('select', { class: 'input' }, S.branches.map(b => h('option', { value: b.name, selected: b.name === sel }, b.name)));
  const baseSel = mk(def), headSel = mk(S.branch !== def ? S.branch : (S.branches.find(b => b.name !== def) || S.branches[0]).name);
  const out = h('div', { class: 'cmp-out' });
  const run = async () => {
    if (baseSel.value === headSel.value) { out.innerHTML = ''; out.append(h('div', { class: 'hint pad' }, 'اختار فرعين مختلفين.')); return; }
    out.innerHTML = ''; out.append(h('div', { class: 'loading-box' }, h('span', { class: 'spin' }), 'بقارن…'));
    try {
      const c = await gh('GET', rp(`/compare/${encodeURIComponent(baseSel.value)}...${encodeURIComponent(headSel.value)}?per_page=100`));
      out.innerHTML = '';
      out.append(h('div', { class: 'cmp-sum' }, `${headSel.value} متقدّم بـ `, h('b', null, c.ahead_by), ' commit ومتأخر بـ ', h('b', null, c.behind_by), ` عن ${baseSel.value} — ${c.files?.length || 0} ملف متغيّر`));
      if (c.commits?.length) {
        out.append(h('h5', { class: 'sec' }, 'الـ Commits'));
        c.commits.slice(-30).reverse().forEach(cm => out.append(h('button', { class: 'hist-row', onclick: () => openCommit(cm.sha) }, h('span', { class: 'hm', dir: 'auto' }, firstLine(cm.commit.message)), h('span', { class: 'hmeta' }, (cm.commit.author?.name || '') + ' • ' + timeAgo(cm.commit.author?.date) + ' • ', h('code', null, shortSha(cm.sha))))));
      }
      if (c.files?.length) { out.append(h('h5', { class: 'sec' }, 'الملفات')); c.files.forEach(f => out.append(fileDiffDetails(f.filename, f.status, f.additions, f.deletions, f.patch))); }
      if (!c.commits?.length && !c.files?.length) out.append(h('div', { class: 'empty-note' }, 'الفرعين متطابقين.'));
    } catch (e) { out.innerHTML = ''; out.append(h('div', { class: 'banner err' }, ico('alert', 16), e.message)); }
  };
  openModal({ title: 'مقارنة فرعين', wide: true, body: h('div', null, h('div', { class: 'two' }, h('label', { class: 'field' }, h('span', { class: 'lbl' }, 'الأساس (base)'), baseSel), h('label', { class: 'field' }, h('span', { class: 'lbl' }, 'الفرع المقارَن (head)'), headSel)), h('button', { class: 'btn primary', onclick: run }, ico('search', 15), 'قارن'), out), actions: [{ label: 'إغلاق', kind: 'ghost' }] });
}

/* ---------- بحث في المسار ---------- */
function filterGraphRows() {
  const q = (S.graphQ || '').trim().toLowerCase();
  const rows = $$('.g-row');
  let hits = 0;
  rows.forEach(r => {
    const hit = q && r.textContent.toLowerCase().includes(q);
    r.classList.toggle('hit', !!hit); r.classList.toggle('nomatch', !!q && !hit);
    if (hit) hits++;
  });
  const c = $('#gHits'); if (c) c.textContent = q ? T(`${hits} نتيجة`) : '';
}

/* ---------- أنواع الـ Commit ---------- */
function chipsRow(msg) {
  const types = [['feat', 'ميزة'], ['fix', 'إصلاح'], ['docs', 'توثيق'], ['style', 'تنسيق'], ['refactor', 'تحسين كود'], ['test', 'اختبار'], ['chore', 'صيانة']];
  return h('div', { class: 'chips-row' }, h('span', { class: 'hint' }, 'نوع التغيير: '), types.map(([t, l]) => h('button', { type: 'button', class: 'fchip', title: l, onclick: () => {
    const body = msg.value.replace(/^(feat|fix|docs|style|refactor|test|chore)(\([^)]*\))?:\s*/i, '');
    msg.value = `${t}: ${body}`; S.commitMsg = msg.value; msg.focus();
  } }, t)));
}

/* ---------- لوحة الأوامر (Ctrl+K) ---------- */
function paletteItems() {
  const items = [];
  const inRepo = !!S.repo && S.page === 'repo';
  const write = inRepo && canPush();
  const A = (label, icon, run, ok = true, sub = 'أمر') => { if (ok) items.push({ label, sub, icon, run }); };
  if (inRepo) {
    [['overview', 'نظرة عامة', 'home'], ['graph', 'المسار', 'commit'], ['files', 'الملفات', 'folder'], ['changes', 'التغييرات', 'edit'], ['issues', 'Issues', 'circleDot'], ['prs', 'Pull Requests', 'pr'], ['releases', 'Tags و Releases', 'tag'], ['actions', 'Actions', 'play']]
      .forEach(([k, l, ic]) => items.push({ label: l, sub: 'تبويب', icon: ic, run: () => setTab(k) }));
  }
  A('ملف جديد', 'filePlus', () => { setTab('files'); doNewFile(); }, write);
  A('مجلد جديد', 'folderPlus', () => { setTab('files'); doNewFolder(); }, write);
  A('رفع ملفات', 'upload', () => { setTab('files'); doUpload(); }, write);
  A('Commit و Push', 'arrowUp', doCommitPush, write && S.pending.size > 0);
  A('فرع جديد', 'branch', () => doNewBranch(), write);
  A('دمج فرع', 'merge', doMerge, write);
  A('مقارنة فرعين', 'search', doCompare, inRepo);
  A('Fork', 'fork', doFork, inRepo && !isOwnRepo());
  A('Pull Request جديد', 'pr', () => doCreatePR(), inRepo);
  A('Issue جديد', 'circleDot', () => doNewIssue(), inRepo);
  A('Tag جديد', 'tag', () => doNewTag(), write);
  A('Release جديد', 'pkg', () => doNewRelease(), write);
  A('شغّل Workflow', 'play', doDispatch, write);
  A('إعدادات الـ repo', 'sliders', doRepoSettings, inRepo);
  A('تحديث من GitHub', 'refresh', () => reloadRepo(), inRepo);
  A('Repo جديد', 'plus', doNewRepo, !!S.token);
  A('استكشاف repos', 'search', openExplore, !!S.token);
  A('الإعدادات', 'sliders', () => { S.page = 'settings'; renderAll(); }, !!S.token);
  A('تغيير اللغة', 'globe', toggleLang);
  A('الوضع الداكن / الفاتح', 'moon', () => { S.prefs.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; savePrefs(); applyTheme(); renderHeader(); });
  A('اختصارات الكيبورد', 'zap', openShortcuts);
  if (inRepo) S.branches.forEach(b => items.push({ label: b.name, sub: 'فرع', icon: 'branch', run: () => switchBranch(b.name) }));
  if (inRepo && S.tree) { let n = 0; for (const [p, e] of S.tree.map) { if (e.type !== 'blob') continue; items.push({ label: p, sub: 'ملف', icon: fileIcon(p, 'file'), run: () => { setTab('files'); openFile(p); } }); if (++n > 4000) break; } }
  S.repos.forEach(r => items.push({ label: r.full_name, sub: 'Repo', icon: r.private ? 'lock' : 'folder', run: () => openRepo(r.full_name).catch(e => toast(e.message, 'err')) }));
  return items;
}
function openPalette() {
  if (!S.token) return;
  closePopovers();
  const all = paletteItems();
  const input = h('input', { class: 'input big', dir: 'auto', placeholder: 'ابحث عن ملف أو فرع أو repo أو أمر…', autocomplete: 'off', spellcheck: 'false' });
  const list = h('div', { class: 'pal-list' });
  let sel = 0, shown = [], m;
  const score = (q, s) => {
    q = q.toLowerCase(); s = s.toLowerCase();
    if (!q) return 1;
    const i = s.indexOf(q); if (i >= 0) return 1000 - i * 2 - s.length * 0.1;
    let j = 0, sc = 0; for (const ch of s) { if (ch === q[j]) { j++; sc++; } }
    return j === q.length ? sc : 0;
  };
  const draw = () => {
    list.innerHTML = '';
    shown.forEach((it, i) => list.append(h('button', { class: 'pal-item' + (i === sel ? ' on' : ''), onmousemove: () => { if (sel !== i) { sel = i; $$('.pal-item', list).forEach((x, k) => x.classList.toggle('on', k === i)); } }, onclick: () => go(i) },
      ico(it.icon || 'zap', 16), h('span', { class: 'pl', dir: 'auto' }, it.label), h('span', { class: 'ps' }, it.sub))));
    if (!shown.length) list.append(h('div', { class: 'hint pad' }, 'مفيش نتيجة.'));
    const on = $('.pal-item.on', list); on && on.scrollIntoView({ block: 'nearest' });
  };
  const filter = () => {
    const q = input.value.trim();
    shown = all.map(it => ({ it, s: score(q, it.label) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 40).map(x => x.it);
    sel = 0; draw();
  };
  const go = i => { const it = shown[i]; if (!it) return; m.close(); setTimeout(() => it.run(), 30); };
  input.addEventListener('input', filter);
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(shown.length - 1, sel + 1); draw(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); draw(); }
    else if (e.key === 'Enter') { e.preventDefault(); go(sel); }
  });
  m = openModal({ title: 'لوحة الأوامر', className: 'palette', body: h('div', null, input, list) });
  filter();
}
function openShortcuts() {
  const rows = [['Ctrl + K', 'لوحة الأوامر (بحث في كل حاجة)'], ['Ctrl + /', 'بحث في الـ repos'], ['Ctrl + S', 'حفظ الملف في التغييرات (في المحرر)'], ['Ctrl + Enter', 'Commit (في خانة الرسالة)'], ['?', 'الاختصارات دي'], ['Esc', 'إغلاق النافذة']];
  openModal({ title: 'اختصارات الكيبورد', body: h('div', { class: 'kbds' }, rows.map(([k, d]) => h('div', { class: 'kbd-row' }, h('kbd', { dir: 'ltr' }, k), h('span', null, d)))), actions: [{ label: 'تمام', kind: 'primary' }] });
}
