'use strict';
/* ============ التبويبات والرسم العام ============ */
function renderAll() { renderChrome(); renderMain(); }
function renderChrome() { renderHeader(); renderSidebar(); renderBlocks(); renderTabs(); renderStatus(); }
function setTab(t) {
  if (S.fileView?.mode === 'edit' && t !== 'files' && editorDirty() && !ask('فيه تعديلات مش محفوظة في المحرر. تسيبها؟')) return;
  S.page = S.repo ? 'repo' : S.page;
  S.tab = t;
  if (t !== 'files' && S.fileView?.mode === 'edit') S.fileView = null;
  renderTabs(); renderMain();
  if (t === 'graph') loadGraph();
  if (t === 'prs' && S.prs === null) loadPRs();
}
function applyTheme() {
  const t = S.prefs.theme === 'auto' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : S.prefs.theme;
  document.documentElement.dataset.theme = t;
}

/* ============ الشريط العلوي ============ */
function renderHeader() {
  const top = $('#top');
  top.innerHTML = '';
  const logo = h('button', { class: 'brand', title: 'الرئيسية', onclick: () => { if (!S.token) return; S.page = S.repo ? 'repo' : 'home'; S.repo && (S.page = 'home'); S.repo = null; S.pending = new Map(); renderAll(); } },
    h('span', { class: 'brand-mark', html: BRAND_SVG }), h('span', { class: 'brand-name' }, 'مسار'));
  top.append(logo);
  if (S.repo && S.page === 'repo') {
    const r = S.repo;
    const tr = h('div', { class: 'top-repo' });
    tr.append(h('div', { class: 'repo-crumb' },
      avatarEl(r.owner?.avatar_url, r.owner?.login, 22),
      h('span', { class: 'rc-name', dir: 'ltr' }, h('span', { class: 'rc-owner' }, r.owner.login + ' / '), r.name),
      r.private ? h('span', { class: 'chip', title: 'خاص' }, ico('lock', 12)) : null,
      r.fork ? h('span', { class: 'chip', title: 'Fork من ' + (r.parent?.full_name || '') }, ico('fork', 12), 'Fork') : null,
      !canPush() ? h('span', { class: 'chip ro', title: 'قراءة فقط' }, 'قراءة فقط') : null));
    const brBtn = h('button', { class: 'branch-btn', title: 'تحويل الفرع', onclick: () => openBranchMenu(brBtn) }, ico('branch', 15), h('span', { dir: 'ltr' }, S.branch || '—'), ico('chevD', 14));
    tr.append(brBtn);
    tr.append(h('button', { class: 'icon-btn' + (S.starred ? ' on' : ''), title: S.starred ? 'شيل من المفضلة' : 'ضيف للمفضلة', onclick: toggleStar }, ico('star', 17)));
    tr.append(h('button', { class: 'icon-btn', title: 'تحديث من GitHub (Pull)', onclick: () => reloadRepo() }, ico('refresh', 17)));
      top.append(tr);
  }
  top.append(h('span', { class: 'grow' }));
  if (S.token) top.append(h('button', { class: 'btn small ghost', onclick: openExplore }, ico('search', 15), h('span', { class: 'hide-s' }, 'استكشاف')));
  top.append(h('button', { class: 'btn small ghost lang-btn', title: 'Language / اللغة', onclick: toggleLang }, LANG === 'ar' ? 'EN' : 'ع'));
  top.append(h('button', { class: 'icon-btn', title: 'الوضع الداكن / الفاتح', onclick: () => { const cur = document.documentElement.dataset.theme; S.prefs.theme = cur === 'dark' ? 'light' : 'dark'; savePrefs(); applyTheme(); renderHeader(); } }, ico(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon', 17)));
  if (S.me) top.append(h('button', { class: 'user-chip' + (S.page === 'settings' ? ' on' : ''), title: 'الإعدادات', onclick: () => { S.page = 'settings'; renderAll(); } }, avatarEl(S.me.avatar_url, S.me.name || S.me.login, 28), h('span', { class: 'uc-n' }, h('b', { dir: 'auto' }, S.me.name || S.me.login), h('small', { dir: 'ltr' }, '@' + S.me.login)), ico('sliders', 15)));
  else if (S.token) top.append(h('button', { class: 'btn small', onclick: () => { S.page = 'settings'; renderAll(); } }, ico('sliders', 15), 'الإعدادات'));
}
function openBranchMenu(anchor) {
  const list = h('div', { class: 'bm-list' });
  const q = h('input', { class: 'input small', placeholder: 'دوّر على فرع…', dir: 'ltr' });
  const fill = () => {
    list.innerHTML = '';
    const term = q.value.toLowerCase();
    const arr = S.branches.filter(b => b.name.toLowerCase().includes(term));
    if (!arr.length) list.append(h('div', { class: 'hint pad' }, 'مفيش فروع بالاسم ده.'));
    arr.forEach(b => list.append(h('button', { class: 'bm-item' + (b.name === S.branch ? ' cur' : ''), dir: 'ltr', onclick: () => switchBranch(b.name) },
      b.name === S.branch ? ico('check', 14) : h('span', { class: 'sp' }), h('span', { class: 'bn' }, b.name), b.name === S.repo.default_branch ? h('span', { class: 'chip' }, 'default') : null, h('code', null, shortSha(b.commit.sha)))));
  };
  q.addEventListener('input', fill); fill();
  const p = popover(anchor, h('div', { class: 'bm' }, h('div', { class: 'bm-h' }, q), list, canPush() ? h('button', { class: 'bm-foot', onclick: () => { closePopovers(); doNewBranch(); } }, ico('plus', 14), 'فرع جديد…') : null), { width: 320 });
  setTimeout(() => q.focus(), 10);
  return p;
}

/* ============ استكشاف repo ============ */
function parseRepoInput(s) {
  s = s.trim().replace(/^https?:\/\/(www\.)?github\.com\//i, '').replace(/\.git$/i, '').replace(/\/+$/, '');
  const m = s.match(/^([\w.-]+)\/([\w.-]+)/);
  return m ? m[1] + '/' + m[2] : null;
}
function openExplore() {
  const results = h('div', { class: 'ex-list' }, h('div', { class: 'hint pad' }, 'اكتب اسم repo (مثلًا owner/name) أو لينك GitHub، أو كلمة تدوّر بيها.'));
  const input = h('input', { class: 'input', dir: 'auto', placeholder: 'owner/repo أو كلمة بحث…' });
  let m;
  const go = async () => {
    const v = input.value.trim(); if (!v) return;
    const direct = parseRepoInput(v);
    if (direct && (/github\.com/i.test(v) || /^[\w.-]+\/[\w.-]+$/.test(v))) { m.close(); openRepo(direct).catch(e => toast(e.message, 'err')); return; }
    results.innerHTML = ''; results.append(h('div', { class: 'loading-box' }, h('span', { class: 'spin' }), 'بدوّر…'));
    try {
      const r = await gh('GET', '/search/repositories?q=' + encodeURIComponent(v) + '&per_page=20');
      results.innerHTML = '';
      if (!r.items.length) results.append(h('div', { class: 'hint pad' }, 'مفيش نتائج.'));
      r.items.forEach(it => results.append(h('button', { class: 'ex-item', onclick: () => { m.close(); openRepo(it.full_name).catch(e => toast(e.message, 'err')); } },
        h('div', { class: 'ex-t', dir: 'ltr' }, it.full_name, it.fork ? ico('fork', 12) : null), it.description ? h('div', { class: 'ex-d', dir: 'auto' }, it.description) : null,
        h('div', { class: 'ex-m' }, h('span', null, '★ ' + it.stargazers_count.toLocaleString('en')), it.language ? h('span', null, it.language) : null, h('span', null, 'اتحدّث ' + timeAgo(it.pushed_at))))));
    } catch (e) { results.innerHTML = ''; results.append(h('div', { class: 'banner err' }, e.message)); }
  };
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
  m = openModal({ title: 'استكشاف repos على GitHub', body: h('div', { class: 'explore' }, h('div', { class: 'row' }, input, h('button', { class: 'btn primary', onclick: go }, ico('search', 15), 'روح')), h('p', { class: 'hint' }, 'تقدر تفتح أي repo عام، وتعمله Fork وتعدّل في نسختك.'), results), wide: true });
}

/* ============ قائمة الـ repos ============ */
function renderSidebar() {
  const list = $('#repoList'), fil = $('#repoFilters');
  const side = $('#side');
  side.hidden = !S.token || S.page === 'welcome';
  list.innerHTML = ''; fil.innerHTML = '';
  if (!S.token) return;
  const me = S.me?.login?.toLowerCase();
  const filters = [['all', 'الكل'], ['mine', 'بتاعتي'], ['fork', 'Forks'], ['private', 'خاصة']];
  filters.forEach(([k, l]) => fil.append(h('button', { class: 'fchip' + (S.repoFilter === k ? ' on' : ''), onclick: () => { S.repoFilter = k; renderSidebar(); } }, l)));
  if (!S.reposLoaded) { list.append(h('div', { class: 'loading-box' }, h('span', { class: 'spin' }), 'بجيب الـ repos…')); return; }
  const q = S.repoQuery.toLowerCase();
  let arr = S.repos.filter(r => (!q || r.full_name.toLowerCase().includes(q) || (r.description || '').toLowerCase().includes(q)));
  if (S.repoFilter === 'mine') arr = arr.filter(r => r.owner.login.toLowerCase() === me);
  if (S.repoFilter === 'fork') arr = arr.filter(r => r.fork);
  if (S.repoFilter === 'private') arr = arr.filter(r => r.private);
  const item = r => h('button', { class: 'ritem' + (S.repo && S.repo.full_name === r.full_name ? ' on' : ''), onclick: () => openRepo(r.full_name).catch(e => toast(e.message, 'err')), title: r.description || r.full_name },
    h('span', { class: 'ri-ico' }, ico(r.private ? 'lock' : r.fork ? 'fork' : 'folder', 15)),
    h('span', { class: 'ri-main' }, h('span', { class: 'ri-name', dir: 'ltr' }, r.owner.login.toLowerCase() === me ? r.name : r.full_name), h('span', { class: 'ri-meta' }, r.pushed_at ? 'آخر تحديث ' + timeAgo(r.pushed_at).replace(/^من /, '') : '')));
  const known = new Set(S.repos.map(r => r.full_name.toLowerCase()));
  const extra = S.recent.filter(x => !known.has(x.toLowerCase())).filter(x => !q || x.toLowerCase().includes(q));
  if (extra.length) {
    list.append(h('div', { class: 'sec-t' }, 'فتحتها قريب'));
    extra.forEach(f => list.append(h('button', { class: 'ritem' + (S.repo && S.repo.full_name.toLowerCase() === f.toLowerCase() ? ' on' : ''), onclick: () => openRepo(f).catch(e => toast(e.message, 'err')) }, h('span', { class: 'ri-ico' }, ico('globe', 15)), h('span', { class: 'ri-main' }, h('span', { class: 'ri-name', dir: 'ltr' }, f)))));
    list.append(h('div', { class: 'sec-t' }, 'الـ repos بتاعتي (' + arr.length + ')'));
  }
  if (!arr.length) list.append(h('div', { class: 'hint pad' }, q ? 'مفيش نتيجة.' : 'مفيش repos هنا.'));
  arr.forEach(r => list.append(item(r)));
}

/* ============ البلوكات ============ */
function renderBlocks() {
  const el = $('#blocks');
  el.innerHTML = '';
  el.hidden = !S.token || S.page === 'welcome';
  if (!S.token) return;
  const hasRepo = !!S.repo && S.page === 'repo';
  const write = hasRepo && canPush();
  const n = hasRepo ? pendingCount() : 0;
  const why = (cond, msg) => cond ? null : msg;
  const tile = (o) => {
    const disabled = !!o.off;
    return h('button', { class: `tile c${o.c}${o.wide ? ' wide' : ''}${o.danger ? ' danger' : ''}${o.on ? ' on' : ''}`, disabled: disabled || null, title: disabled ? o.off : (o.tip || o.label), onclick: () => { if (!disabled) o.fn(); } },
      h('span', { class: 'tile-ico' }, ico(o.icon, 20), o.badge ? h('span', { class: 'tile-badge' }, o.badge) : null),
      h('span', { class: 'tile-l' }, o.label), h('span', { class: 'tile-s', dir: 'ltr' }, o.sub));
  };
  const noRepo = 'افتح repo الأول';
  const noWrite = hasRepo ? 'قراءة فقط: اعمل Fork الأول' : noRepo;
  const group = (title, c, tiles) => h('section', { class: 'bgroup c' + c }, h('h4', null, h('span', { class: 'line' }), title), h('div', { class: 'tiles' }, tiles));
  el.append(h('div', { class: 'blocks-title' }, 'البلوكات'),
    group('التعديلات', 0, [
      tile({ c: 0, icon: 'arrowUp', label: 'Commit و Push', sub: 'Commit & Push', badge: n || null, wide: true, on: n > 0, off: why(write, noWrite), fn: doCommitPush, tip: 'ابعت التغييرات المجهّزة لـ GitHub' }),
      tile({ c: 0, icon: 'filePlus', label: 'ملف جديد', sub: 'New file', off: why(write, noWrite), fn: () => { setTab('files'); doNewFile(); } }),
      tile({ c: 0, icon: 'folderPlus', label: 'مجلد جديد', sub: 'New folder', off: why(write, noWrite), fn: () => { setTab('files'); doNewFolder(); } }),
      tile({ c: 0, icon: 'upload', label: 'رفع ملفات', sub: 'Upload', off: why(write, noWrite), fn: () => { setTab('files'); doUpload(); } }),
      tile({ c: 0, icon: 'undo', label: 'تجاهل', sub: 'Discard', off: why(write && n > 0, n ? noWrite : 'مفيش تغييرات مجهّزة'), fn: doDiscardAll }),
    ]),
    group('الفروع', 1, [
      tile({ c: 1, icon: 'branch', label: 'فرع جديد', sub: 'Branch', off: why(write, noWrite), fn: () => doNewBranch() }),
      tile({ c: 1, icon: 'merge', label: 'دمج', sub: 'Merge', off: why(write, noWrite), fn: doMerge }),
      tile({ c: 1, icon: 'rename', label: 'تغيير الاسم', sub: 'Rename', off: why(write, noWrite), fn: doRenameBranch }),
      tile({ c: 1, icon: 'trash', label: 'حذف فرع', sub: 'Delete', danger: true, off: why(write, noWrite), fn: doDeleteBranch }),
      tile({ c: 1, icon: 'flag', label: 'فرع أساسي', sub: 'Set default', off: why(hasRepo && S.repo.permissions?.admin, hasRepo ? 'محتاج صلاحية Admin' : noRepo), fn: doSetDefault }),
    ]),
    group('التعاون', 3, [
      tile({ c: 3, icon: 'fork', label: 'Fork', sub: 'Fork', off: why(hasRepo && !isOwnRepo(), hasRepo ? 'ده repo بتاعك' : noRepo), fn: doFork }),
      tile({ c: 3, icon: 'pr', label: 'Pull Request', sub: 'Pull request', off: why(hasRepo, noRepo), fn: () => doCreatePR() }),
      tile({ c: 3, icon: 'refresh', label: 'مزامنة Fork', sub: 'Sync fork', off: why(hasRepo && S.repo.fork && canPush(), hasRepo ? 'مش Fork، أو مفيش صلاحية' : noRepo), fn: doSyncFork }),
      tile({ c: 3, icon: 'arrowDown', label: 'تحديث', sub: 'Pull', off: why(hasRepo, noRepo), fn: () => reloadRepo() }),
    ]),
    group('المتابعة والإصدارات', 5, [
      tile({ c: 5, icon: 'circleDot', label: 'Issue جديد', sub: 'New issue', off: why(hasRepo, noRepo), fn: () => doNewIssue() }),
      tile({ c: 5, icon: 'tag', label: 'Tag جديد', sub: 'New tag', off: why(write, noWrite), fn: () => doNewTag() }),
      tile({ c: 5, icon: 'pkg', label: 'Release', sub: 'New release', off: why(write, noWrite), fn: () => doNewRelease() }),
      tile({ c: 5, icon: 'play', label: 'شغّل Workflow', sub: 'Run workflow', off: why(write, noWrite), fn: doDispatch }),
      tile({ c: 5, icon: 'search', label: 'مقارنة', sub: 'Compare', off: why(hasRepo, noRepo), fn: doCompare }),
      tile({ c: 5, icon: 'sliders', label: 'إعدادات الـ repo', sub: 'Repo settings', off: why(hasRepo, noRepo), fn: doRepoSettings }),
    ]),
    group('الـ Repo', 4, [
      tile({ c: 4, icon: 'plus', label: 'Repo جديد', sub: 'New repo', fn: doNewRepo }),
      tile({ c: 4, icon: 'star', label: S.starred ? 'شيل النجمة' : 'نجمة', sub: 'Star', on: !!S.starred, off: why(hasRepo, noRepo), fn: toggleStar }),
      tile({ c: 4, icon: 'external', label: 'على GitHub', sub: 'Open', off: why(hasRepo, noRepo), fn: () => openExternal(S.repo.html_url) }),
      tile({ c: 4, icon: 'download', label: 'تحميل ZIP', sub: 'Download', off: why(hasRepo, noRepo), fn: () => openExternal(`${S.repo.html_url}/archive/refs/heads/${encodeURIComponent(S.branch)}.zip`) }),
      tile({ c: 4, icon: 'trash', label: 'حذف الـ repo', sub: 'Delete repo', danger: true, off: why(hasRepo && S.repo.permissions?.admin, hasRepo ? 'محتاج صلاحية Admin' : noRepo), fn: doDeleteRepo }),
    ]));
}

function renderTabs() {
  const el = $('#tabs');
  el.innerHTML = '';
  el.hidden = !(S.repo && S.page === 'repo');
  if (el.hidden) return;
  const n = pendingCount();
  [['overview', 'نظرة عامة', 'home'], ['graph', 'المسار', 'commit'], ['files', 'الملفات', 'folder'], ['changes', 'التغييرات', 'edit'], ['issues', 'Issues', 'circleDot'], ['prs', 'Pull Requests', 'pr'], ['releases', 'Tags و Releases', 'tag'], ['actions', 'Actions', 'play']].forEach(([k, l, ic]) =>
    el.append(h('button', { class: 'tab' + (S.tab === k ? ' on' : ''), onclick: () => setTab(k) }, ico(ic, 16), l, k === 'changes' && n ? h('span', { class: 'cnt' }, n) : null)));
}
function renderStatus() {
  const el = $('#status');
  if (!el) return;
  el.innerHTML = '';
  const r = S.rate;
  el.append(h('span', { class: 'st-item' }, h('span', { class: 'dotc ' + (S.online ? 'ok' : 'bad') }), S.online ? (S.me ? 'متصل بـ GitHub' : 'مش داخل') : 'مفيش اتصال'));
  if (r) el.append(h('span', { class: 'st-item', title: 'طلبات GitHub المتبقية في الساعة', dir: 'ltr' }, `API ${r.remaining.toLocaleString('en')}/${r.limit.toLocaleString('en')}`));
  if (S.repo && S.page === 'repo') {
    const n = pendingCount();
    el.append(h('span', { class: 'st-item' }, n ? `${n} تغيير مجهّز` : 'مفيش تغييرات مجهّزة'));
    if (S.headSha) el.append(h('span', { class: 'st-item', dir: 'ltr' }, h('code', null, shortSha(S.headSha))));
  }
  el.append(h('span', { class: 'grow' }), h('span', { class: 'st-item' }, 'مسار 1.0'));
}

/* ============ المحتوى الرئيسي ============ */
function renderMain() {
  const v = $('#view');
  const keep = v.scrollTop;
  v.innerHTML = '';
  v.className = 'view';
  if (S.page === 'welcome') v.append(viewWelcome());
  else if (S.page === 'settings') v.append(viewSettings());
  else if (S.page === 'home' || !S.repo) v.append(viewHome());
  else if (S.tab === 'graph') v.append(viewGraph());
  else if (S.tab === 'files') v.append(viewFiles());
  else if (S.tab === 'changes') v.append(viewChanges());
  else if (S.tab === 'prs') v.append(viewPRs());
  else if (S.tab === 'issues') v.append(viewIssues());
  else if (S.tab === 'releases') v.append(viewReleases());
  else if (S.tab === 'actions') v.append(viewActions());
  else if (S.tab === 'overview') v.append(viewOverview());
  if (S.tab === 'graph' && S.page === 'repo') filterGraphRows();
  v.scrollTop = keep;
}

/* ---------- المسار ---------- */
function viewGraph() {
  if (isEmptyRepo()) return viewEmptyRepo();
  const root = h('div', { class: 'graph-view' });
  if (S.repo.fork && S.fork && S.fork.parent) {
    const f = S.fork;
    root.append(h('div', { class: 'forkbar' }, ico('fork', 18),
      h('div', { class: 'fk-t' }, h('b', { dir: 'ltr' }, f.parent.full_name), f.ahead == null ? ' — مقدرتش أقارن' : ` — إنت متقدّم بـ ${f.ahead} commit${f.behind ? ` ومتأخر بـ ${f.behind}` : ''}`),
      f.behind > 0 && canPush() ? h('button', { class: 'btn small', onclick: doSyncFork }, ico('refresh', 14), 'زامن مع الأصل') : null,
      f.ahead > 0 ? h('button', { class: 'btn small primary', onclick: () => doCreatePR(S.repo.default_branch) }, ico('pr', 14), 'ابعت PR للأصل') : null));
  }
  const seg = (k, l) => h('button', { class: 'seg' + (S.graphMode === k ? ' on' : ''), onclick: () => { S.graphMode = k; renderMain(); } }, l);
  root.append(h('div', { class: 'g-toolbar' },
    h('div', { class: 'segs' }, seg('all', 'كل المسارات'), seg('path', 'مساري بس')),
    h('span', { class: 'g-hint' }, ico('pin', 14), `المنوّر هو الطريق اللي وصّلك لـ `, h('b', { dir: 'ltr' }, S.branch)),
    h('span', { class: 'grow' }),
    h('input', { class: 'input small gsearch', type: 'search', dir: 'auto', placeholder: 'ابحث في الـ commits…', value: S.graphQ || '', oninput: e => { S.graphQ = e.target.value; filterGraphRows(); } }), h('span', { class: 'hint', id: 'gHits' }),
    h('button', { class: 'btn small ghost', onclick: () => loadGraph(true) }, ico('refresh', 14), 'تحديث')));
  if (!S.graph && !S.graphLoading && !S.graphError) loadGraph();
  if (S.graphLoading || (!S.graph && !S.graphError)) { root.append(h('div', { class: 'loading-box big' }, h('span', { class: 'spin' }), 'برسم المسار…')); return root; }
  if (!S.graph) { root.append(h('div', { class: 'banner err' }, ico('alert', 16), S.graphError || 'معرفتش أرسم المسار.', h('button', { class: 'btn small', onclick: () => loadGraph(true) }, 'جرّب تاني'))); return root; }
  const { el, count } = buildGraphEl();
  const legend = h('div', { class: 'g-legend' }, ...S.branches.slice(0, 24).map(b => {
    const dv = S.diverge && S.diverge[b.name];
    return h('button', { class: 'lg' + (b.name === S.branch ? ' cur' : ''), dir: 'ltr', onclick: () => switchBranch(b.name), title: 'حوّل للفرع ده' }, ico('branch', 12), b.name, dv ? h('span', { class: 'dv' }, (dv.ahead ? '↑' + dv.ahead : '') + (dv.behind ? ' ↓' + dv.behind : '')) : null);
  }), h('button', { class: 'btn tiny ghost', onclick: async () => { S.diverge = {}; await pool(S.branches.slice(0, 24), 4, async b => { S.diverge[b.name] = await branchDivergence(b.name); }); renderMain(); } }, 'قارن بالأساسي'));
  root.append(legend);
  if (S.graph.truncatedBranches) root.append(h('div', { class: 'hint pad' }, `معروض أول ${S.prefs.maxBranches} فرع بس. تقدر تزوّد العدد من الإعدادات.`));
  root.append(el);
  root.append(h('div', { class: 'hint pad center' }, `${count} commit معروض (آخر ${S.prefs.depth} لكل فرع). اضغط على أي نقطة تشوف التفاصيل.`));
  return root;
}

/* ---------- التغييرات ---------- */
function describeChange(c) {
  if (c.op === 'del') return 'del';
  if (c.from) return 'move';
  return c.isNew ? 'new' : 'mod';
}
function suggestMessage(items) {
  if (items.length === 1) {
    const c = items[0], n = basename(c.path), k = describeChange(c);
    return k === 'new' ? `Add ${n}` : k === 'del' ? `Delete ${n}` : k === 'move' ? `Move ${basename(c.from)} to ${c.path}` : `Update ${n}`;
  }
  const cnt = k => items.filter(c => describeChange(c) === k).length;
  const parts = [];
  if (cnt('new')) parts.push(`add ${cnt('new')}`);
  if (cnt('mod')) parts.push(`update ${cnt('mod')}`);
  if (cnt('del')) parts.push(`delete ${cnt('del')}`);
  if (cnt('move')) parts.push(`move ${cnt('move')}`);
  const s = parts.join(', ') + ' files';
  return s.charAt(0).toUpperCase() + s.slice(1);
}
function viewChanges() {
  const root = h('div', { class: 'changes' });
  const all = [...S.pending.values()];
  const movedFrom = new Set(all.filter(c => c.op === 'put' && c.from).map(c => c.from));
  const items = all.filter(c => !(c.op === 'del' && movedFrom.has(c.path))).sort((a, b) => a.path.localeCompare(b.path));
  if (!items.length) {
    root.append(h('div', { class: 'empty-repo' }, h('div', { class: 'big-ico' }, ico('edit', 36)), h('h3', null, 'مفيش تغييرات مجهّزة'),
      h('p', null, 'أي ملف تعدّله أو ترفعه أو تحذفه أو تنقله بيتجمّع هنا الأول. وإنت اللي بتقرر إمتى تبعتهم لـ GitHub بضغطة واحدة.'),
      h('button', { class: 'btn', onclick: () => setTab('files') }, ico('folder', 16), 'روح للملفات')));
    return root;
  }
  const sum = h('div', { class: 'ch-sum' }, h('b', null, `${items.length} تغيير`), h('span', { class: 'hint' }, ` على الفرع `), h('code', { dir: 'ltr' }, S.branch));
  root.append(sum);
  const list = h('div', { class: 'ch-list' });
  items.forEach(c => {
    const kind = describeChange(c);
    const det = h('details', { class: 'ch-item' },
      h('summary', null, h('span', { class: 'badge ' + kind }, STATUS_LABEL[kind]), h('span', { class: 'cn', dir: 'ltr' }, c.path, c.from ? h('span', { class: 'from' }, '  ← ' + c.from) : null),
        h('span', { class: 'cs2' }, c.op === 'put' ? fmtSize(c.size) : ''),
        h('button', { class: 'icon-btn', title: 'تراجع عن التغيير ده', onclick: ev => { ev.preventDefault(); unstage(c.path); if (c.from) unstage(c.from); renderMain(); renderChrome(); } }, ico('undo', 15))));
    let done = false;
    det.addEventListener('toggle', async () => {
      if (!det.open || done) return; done = true;
      const box = h('div', { class: 'ch-diff' }, h('span', { class: 'spin' })); det.append(box);
      try { box.innerHTML = ''; box.append(await changeDiffEl(c, kind)); } catch (e) { box.innerHTML = ''; box.append(h('div', { class: 'banner err' }, e.message)); }
    });
    list.append(det);
  });
  root.append(list);

  const msg = h('textarea', { class: 'input', rows: 3, dir: 'auto', placeholder: 'اوصف التغييرات باختصار…' }, S.commitMsg || '');
  msg.addEventListener('input', () => { S.commitMsg = msg.value; });
  const nb = h('input', { type: 'checkbox' });
  const nbName = h('input', { class: 'input small', dir: 'ltr', value: 'update-' + new Date().toISOString().slice(0, 10), hidden: true });
  nb.addEventListener('change', () => { nbName.hidden = !nb.checked; });
  const go = async () => {
    const message = msg.value.trim() || suggestMessage(items);
    let newBranch = null;
    if (nb.checked) {
      newBranch = nbName.value.trim().replace(/\s+/g, '-');
      if (!branchNameOK(newBranch)) { toast('اسم الفرع مش مقبول', 'err'); return; }
      if (S.branches.find(b => b.name === newBranch)) { toast('فيه فرع بنفس الاسم', 'err'); return; }
    }
    try {
      await commitPending(message, { newBranch });
      S.commitMsg = '';
      toast(newBranch ? `اتعمل Commit على الفرع الجديد ${newBranch} ✓` : 'اتبعت لـ GitHub ✓', 'ok');
      renderAll(); loadGraph(true);
      if (newBranch && S.branches.length > 1) {
        const ok = await confirmBox({ title: 'Pull Request؟', message: `الـ commit اتبعت على الفرع "${newBranch}". تحب تعمل Pull Request منه دلوقتي؟`, okLabel: 'اعمل PR' });
        if (ok) doCreatePR(newBranch);
      }
    } catch (e) { if (e.message !== 'اتلغى') { toast(e.message, 'err'); if (/protect|rule|review|required/i.test(e.message)) toast('الفرع ده محمي. جرّب تبعت التغييرات على فرع جديد (علّم على الخيار اللي فوق) وبعدها اعمل Pull Request.', 'info', 9000); } }
  };
  msg.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') go(); });
  const suggestBtn = h('button', { class: 'btn tiny ghost', type: 'button', onclick: () => { msg.value = suggestMessage(items); S.commitMsg = msg.value; } }, 'اقترح رسالة');
  root.append(h('div', { class: 'commit-box' },
    h('div', { class: 'cb-h' }, h('h4', null, 'Commit و Push'), suggestBtn),
    chipsRow(msg),
    msg,
    canPush() ? h('label', { class: 'check' }, nb, h('span', null, 'ابعتهم على فرع جديد (بدل ما تلمس '), h('b', { dir: 'ltr' }, S.branch), h('span', null, ')')) : null, nbName,
    h('div', { class: 'cb-f' },
      h('span', { class: 'hint' }, 'هيتعمل commit واحد فيه كل التغييرات ويتبعت فورًا.'), h('span', { class: 'grow' }),
      h('button', { class: 'btn ghost', onclick: doDiscardAll }, 'تجاهل الكل'),
      h('button', { class: 'btn primary big', disabled: canPush() ? null : true, onclick: go }, ico('arrowUp', 17), `Commit و Push (${items.length})`))));
  return root;
}
async function changeDiffEl(c, kind) {
  const wrap = h('div');
  if (kind === 'move' && c.text == null && !c.b64 && !c.local) { wrap.append(h('div', { class: 'diff-note' }, 'نقل بس من غير تغيير في المحتوى.')); return wrap; }
  const base = baseEntry(c.from || c.path);
  let oldText = '';
  if (kind !== 'new') { if (!base) return wrap; const b = await getBlob(base.sha); if (b.text == null) { wrap.append(h('div', { class: 'diff-note' }, 'ملف ثنائي.')); return wrap; } oldText = b.text; }
  let newText = '';
  if (kind !== 'del') {
    if (c.text != null) newText = c.text;
    else if (c.b64) { const bytes = b64ToBytes(c.b64); if (!looksText(bytes)) { wrap.append(h('div', { class: 'diff-note' }, `ملف ثنائي (${fmtSize(bytes.length)}).`)); return wrap; } newText = bytesToText(bytes); }
    else if (c.local) {
      if ((c.size || 0) > 1e6) { wrap.append(h('div', { class: 'diff-note' }, `ملف كبير من جهازك (${fmtSize(c.size)}).`)); return wrap; }
      const bytes = b64ToBytes(await nativeReadB64(c.local));
      if (!looksText(bytes)) { wrap.append(h('div', { class: 'diff-note' }, `ملف ثنائي (${fmtSize(bytes.length)}).`)); return wrap; }
      newText = bytesToText(bytes);
    }
    else if (c.sha) { const b = await getBlob(c.sha); newText = b.text ?? ''; }
  }
  const r = renderOps(diffLines(splitLines(oldText), splitLines(newText)));
  wrap.append(h('div', { class: 'diff-sum' }, h('span', { class: 'plus' }, '+' + r.added), ' ', h('span', { class: 'minus' }, '-' + r.removed)), h('div', { html: r.html }));
  return wrap;
}

/* ---------- Pull Requests ---------- */
function viewPRs() {
  const root = h('div', { class: 'prs' });
  const seg = (k, l) => h('button', { class: 'seg' + (S.prState === k ? ' on' : ''), onclick: () => { S.prState = k; S.prs = null; renderMain(); loadPRs(); } }, l);
  root.append(h('div', { class: 'g-toolbar' }, h('div', { class: 'segs' }, seg('open', 'مفتوحة'), seg('closed', 'مقفولة'), seg('all', 'الكل')), h('span', { class: 'grow' }),
    h('button', { class: 'btn small primary', onclick: () => doCreatePR(), disabled: S.branches.length ? null : true }, ico('plus', 14), 'Pull Request جديد')));
  if (S.prs === null) { loadPRs(); root.append(h('div', { class: 'loading-box big' }, h('span', { class: 'spin' }), 'بجيب الـ PRs…')); return root; }
  if (!S.prs.length) { root.append(h('div', { class: 'empty-repo' }, h('div', { class: 'big-ico' }, ico('pr', 36)), h('h3', null, 'مفيش Pull Requests هنا'), h('p', null, 'الـ PR بيطلب دمج فرع في فرع تاني بعد مراجعة. اعمل واحد من البلوك أو الزرار فوق.'))); return root; }
  S.prs.forEach(pr => {
    const st = pr.merged_at ? ['merged', 'اتدمج'] : pr.state === 'open' ? [pr.draft ? 'draft' : 'open', pr.draft ? 'مسودة' : 'مفتوح'] : ['closed', 'مقفول'];
    root.append(h('button', { class: 'pr-row', onclick: () => openPR(pr.number) },
      h('span', { class: 'state ' + st[0] }, st[1]),
      h('span', { class: 'pr-main' }, h('span', { class: 'pr-t', dir: 'auto' }, pr.title), h('span', { class: 'pr-m', dir: 'ltr' }, `#${pr.number} • ${pr.head.label} → ${pr.base.ref} • ${pr.user.login} • `, h('span', { dir: 'rtl' }, timeAgo(pr.updated_at))))));
  });
  return root;
}

/* ---------- الصفحة الرئيسية ---------- */
function viewHome() {
  const me = S.me;
  const root = h('div', { class: 'home' });
  root.append(h('div', { class: 'hero' },
    h('div', { class: 'hero-art', html: HERO_SVG }),
    h('div', { class: 'hero-t' }, h('h1', null, me ? `أهلًا ${me.name || me.login}` : 'أهلًا بيك في مسار'), h('p', null, 'اختار repo من القايمة اللي على اليمين، أو ابدأ بواحد جديد. كل أوامر Git بقت بلوكات على الشمال، والمسار بيوريك إنت واقف فين.'),
      h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: doNewRepo }, ico('plus', 16), 'Repo جديد'), h('button', { class: 'btn', onclick: openExplore }, ico('search', 16), 'استكشاف repo')))));
  const tips = [
    ['commit', 'المسار', 'كل الفروع والـ commits على خريطة واحدة. الطريق اللي وصّلك للفرع الحالي بينوّر.'],
    ['edit', 'تجهيز التغييرات', 'عدّل وارفع وانقل واحذف براحتك. مفيش حاجة بتتبعت غير لما تدوس Commit و Push.'],
    ['fork', 'Fork و Pull Request', 'افتح أي repo، اعمله Fork، عدّل، وابعت PR للأصل بضغطتين.'],
    ['merge', 'دمج وحل التعارض', 'لو فرعين عدّلوا نفس الملف، هتختار النسخة اللي تفضلها أو تعدّلها بإيدك.'],
  ];
  root.append(h('div', { class: 'tips' }, tips.map(([ic, t, d], i) => h('div', { class: 'tip c' + i }, h('span', { class: 'tip-i' }, ico(ic, 20)), h('h4', null, t), h('p', null, d)))));
  if (me) {
    root.append(h('div', { class: 'stats' },
      stat('الـ repos العامة', me.public_repos), stat('الخاصة', me.total_private_repos ?? '—'), stat('متابِعين', me.followers), stat('بيتابع', me.following)));
  }
  return root;
}
const stat = (l, n) => h('div', { class: 'stat' }, h('b', null, typeof n === 'number' ? n.toLocaleString('en') : n), h('span', null, l));

/* ---------- الترحيب / تسجيل الدخول ---------- */
function viewWelcome() {
  const input = h('input', { class: 'input big', type: 'password', dir: 'ltr', placeholder: 'ghp_… أو github_pat_…', autocomplete: 'off', spellcheck: 'false' });
  const eye = h('button', { class: 'icon-btn', type: 'button', title: 'إظهار / إخفاء', onclick: () => { input.type = input.type === 'password' ? 'text' : 'password'; } }, ico('eye', 17));
  const err = h('div', { class: 'banner err', hidden: true });
  const go = async () => {
    err.hidden = true;
    if (!input.value.trim()) { input.focus(); return; }
    try { await signIn(input.value.trim()); } catch (e) { err.hidden = false; err.textContent = e.message; }
  };
  input.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  return h('div', { class: 'welcome' },
    h('div', { class: 'w-art', html: HERO_SVG }),
    h('div', { class: 'w-card' },
      h('h1', null, 'مسار'),
      h('p', { class: 'lead' }, 'Git و GitHub من غير أوامر. بلوكات تدوس عليها، وخريطة بتوريك إنت واقف فين.'),
      h('label', { class: 'field' }, h('span', { class: 'lbl' }, 'التوكن بتاعك من GitHub (Personal Access Token)'), h('div', { class: 'pw' }, input, eye)),
      err,
      h('button', { class: 'btn primary big', onclick: go }, ico('key', 17), 'دخول'),
      tokenHelp(),
      h('p', { class: 'hint' }, 'التوكن بيتحفظ على جهازك بس، وبيتبعت لـ GitHub مباشرة. مفيش سيرفر وسيط.')));
}
function tokenHelp() {
  return h('details', { class: 'help' }, h('summary', null, 'إزاي أجيب التوكن؟'),
    h('ol', null,
      h('li', null, 'افتح ', h('a', { href: 'https://github.com/settings/tokens/new?scopes=repo,delete_repo&description=Masar', target: '_blank', rel: 'noopener' }, 'صفحة إنشاء توكن (Classic)'), '.'),
      h('li', null, 'سمّيه "Masar"، وحدّد مدة الصلاحية.'),
      h('li', null, 'علّم على ', h('code', null, 'repo'), ' (لازم)، و', h('code', null, 'delete_repo'), ' (لو عايز تحذف repos).'),
      h('li', null, 'دوس Generate token وانسخه هنا. بيظهر مرة واحدة بس.')),
    h('p', { class: 'hint' }, 'بديل: توكن Fine-grained من ', h('a', { href: 'https://github.com/settings/personal-access-tokens/new', target: '_blank', rel: 'noopener' }, 'هنا'), ' بصلاحيات Contents و Pull requests و Administration على Read & write.'));
}
async function fetchMe(token) {
  const prev = S.token; S.token = token;
  try {
    const res = await gh('GET', '/user', undefined, { raw: true });
    const txt = await res.text(); let data = null; try { data = JSON.parse(txt); } catch { /* ignore */ }
    if (!res.ok) throw new ApiError(res.status, explain(res.status, data), data);
    return data;
  } catch (e) { S.token = prev; throw e; }
}
async function signIn(token) {
  const me = await busy('بتحقق من التوكن…', () => fetchMe(token));
  S.token = token; S.me = me; LS.set('masar.token', token);
  S.page = 'home'; S.repo = null;
  toast(`أهلًا ${me.name || me.login} 👋`, 'ok');
  renderAll();
  loadRepos();
}
async function loadRepos() {
  const cache = LS.get('masar.repoCache', null);
  if (cache && S.me && cache.user === S.me.login && Array.isArray(cache.list)) { S.repos = cache.list; S.reposLoaded = true; } else S.reposLoaded = false;
  renderSidebar();
  try {
    S.repos = await ghAll('/user/repos?sort=pushed&affiliation=owner,collaborator,organization_member', 10);
    LS.set('masar.repoCache', { user: S.me?.login, list: S.repos.map(r => ({ id: r.id, name: r.name, full_name: r.full_name, owner: { login: r.owner.login, avatar_url: r.owner.avatar_url }, private: r.private, fork: r.fork, pushed_at: r.pushed_at, description: r.description })) });
  } catch (e) { toast(e.message, 'err'); if (!S.reposLoaded) S.repos = []; }
  S.reposLoaded = true; renderSidebar();
}
function signOut() {
  S.token = ''; S.me = null; S.scopes = null; S.repos = []; S.reposLoaded = false; S.repo = null; S.page = 'welcome'; S.pending = new Map();
  LS.del('masar.token'); LS.del('masar.repoCache');
  renderAll();
}

/* ---------- الإعدادات ---------- */
function viewSettings() {
  const me = S.me;
  const root = h('div', { class: 'settings' });
  root.append(h('h2', { class: 'page-t' }, ico('sliders', 22), 'الإعدادات'));

  // الحساب
  const acc = h('section', { class: 'card' }, h('h3', null, ico('user', 18), 'الحساب'));
  if (me) {
    acc.append(h('div', { class: 'acct' },
      avatarEl(me.avatar_url, me.name || me.login, 76),
      h('div', { class: 'acct-t' }, h('div', { class: 'acct-n', dir: 'auto' }, me.name || me.login), h('a', { class: 'acct-l', href: me.html_url, target: '_blank', rel: 'noopener', dir: 'ltr' }, '@' + me.login), me.bio ? h('div', { class: 'hint', dir: 'auto' }, me.bio) : null)),
      h('div', { class: 'kv' },
        kv('الإيميل', me.email || 'مخفي أو مش متاح', true), kv('الشركة', me.company || '—'), kv('الموقع', me.location || '—'),
        kv('الخطة', me.plan?.name || '—'), kv('اتسجّل', fmtDate(me.created_at)),
        kv('repos عامة', me.public_repos), kv('repos خاصة', me.total_private_repos ?? '—'), kv('متابِعين / بيتابع', `${me.followers} / ${me.following}`)));
  } else acc.append(h('p', { class: 'hint' }, 'مش داخل بحساب. حط التوكن تحت.'));
  root.append(acc);

  // التوكن
  const tok = h('input', { class: 'input', type: 'password', dir: 'ltr', value: '', placeholder: S.token ? maskToken(S.token) + '  (محفوظ)' : 'ghp_… أو github_pat_…', autocomplete: 'off', spellcheck: 'false' });
  const eye = h('button', { class: 'icon-btn', type: 'button', onclick: () => { tok.type = tok.type === 'password' ? 'text' : 'password'; } }, ico('eye', 17));
  const save = async () => {
    const v = tok.value.trim(); if (!v) { toast('الصق التوكن الأول', 'err'); return; }
    try { await busy('بتحقق…', async () => { const me2 = await fetchMe(v); S.token = v; S.me = me2; LS.set('masar.token', v); }); toast('التوكن شغال ✓', 'ok'); tok.value = ''; renderChrome(); loadRepos(); renderMain(); }
    catch (e) { toast(e.message, 'err'); }
  };
  tok.addEventListener('keydown', e => { if (e.key === 'Enter') save(); });
  const scopes = S.scopes;
  const tokCard = h('section', { class: 'card' }, h('h3', null, ico('key', 18), 'التوكن'),
    h('label', { class: 'field' }, h('span', { class: 'lbl' }, 'Personal Access Token'), h('div', { class: 'pw' }, tok, eye)),
    h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: save }, ico('check', 16), 'حفظ والتحقق'),
      S.token ? h('button', { class: 'btn danger', onclick: async () => { if (await confirmBox({ title: 'تسجيل خروج', message: 'هيتمسح التوكن من الجهاز ده. التغييرات المجهّزة اللي ما اتبعتتش هتفضل محفوظة.', okLabel: 'اخرج', danger: true })) signOut(); } }, ico('logout', 16), 'نسيان التوكن / خروج') : null),
    S.token ? h('div', { class: 'tok-state' },
      h('div', { class: 'ts-r' }, h('span', { class: 'dotc ' + (me ? 'ok' : 'bad') }), me ? 'التوكن شغال' : 'التوكن مش متحقق منه'),
      scopes && scopes.length ? h('div', { class: 'scopes' }, h('span', { class: 'hint' }, 'الصلاحيات: '), scopes.map(s => h('code', { class: 'scope' }, s))) : h('div', { class: 'hint' }, 'مفيش صلاحيات معروضة (ده طبيعي في توكن Fine-grained).'),
      scopes && scopes.length && !scopes.includes('repo') ? h('div', { class: 'banner warn' }, ico('alert', 16), 'التوكن مفيهوش صلاحية repo. مش هتقدر تعدّل في repos.') : null,
      S.rate ? h('div', { class: 'hint', dir: 'auto' }, `طلبات GitHub المتاحة: ${S.rate.remaining.toLocaleString('en')} من ${S.rate.limit.toLocaleString('en')} — بتتجدد ${new Date(S.rate.reset).toLocaleTimeString(LOC(), { hour: '2-digit', minute: '2-digit' })}`) : null) : null,
    tokenHelp(),
    h('div', { class: 'hint' }, ico('lock', 12), ' التوكن محفوظ في بيانات التطبيق على جهازك بنص عادي. متستخدمش التطبيق على جهاز مش بتاعك.'));
  root.append(tokCard);

  // التفضيلات
  const sel = (key, opts, num) => h('select', { class: 'input small', onchange: e => { S.prefs[key] = num ? +e.target.value : e.target.value; savePrefs(); if (key === 'theme') { applyTheme(); renderHeader(); } if (key === 'lang') { setLang(S.prefs.lang); return; } if (key === 'zoom') applyZoom(); if (key === 'depth' || key === 'maxBranches') S.graph = null; toast('اتحفظ', 'ok', 1200); } }, opts.map(([v, l]) => h('option', { value: v, selected: String(S.prefs[key]) === String(v) }, l)));
  const aName = h('input', { class: 'input small', dir: 'auto', value: S.prefs.authorName, placeholder: 'الاسم اللي يظهر في الـ commits' });
  const aMail = h('input', { class: 'input small', dir: 'ltr', value: S.prefs.authorEmail, placeholder: 'email@example.com' });
  const saveAuthor = debounce(() => { S.prefs.authorName = aName.value.trim(); S.prefs.authorEmail = aMail.value.trim(); savePrefs(); toast('اتحفظ', 'ok', 1200); }, 600);
  aName.addEventListener('input', saveAuthor); aMail.addEventListener('input', saveAuthor);
  root.append(h('section', { class: 'card' }, h('h3', null, ico('sliders', 18), 'تفضيلات'),
    h('div', { class: 'prefs' },
      prefRow('اللغة / Language', sel('lang', [['ar', 'العربية'], ['en', 'English']])),
      prefRow('المظهر', sel('theme', [['auto', 'تلقائي (زي الويندوز)'], ['dark', 'داكن'], ['light', 'فاتح']])),
      prefRow('حجم الواجهة', sel('zoom', [[90, '90%'], [100, '100%'], [115, '115%'], [130, '130%']], true)),
      prefRow('عدد الـ commits لكل فرع في المسار', sel('depth', [[20, '20'], [40, '40'], [80, '80'], [150, '150']], true)),
      prefRow('أقصى عدد فروع في المسار', sel('maxBranches', [[8, '8'], [14, '14'], [25, '25'], [40, '40']], true)),
      prefRow('صور الأشخاص في المسار', h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: S.prefs.showAvatars ? true : null, onchange: e => { S.prefs.showAvatars = e.target.checked; savePrefs(); } }), h('span', null, 'اعرضها'))),
      prefRow('اسم صاحب الـ commit (اختياري)', aName), prefRow('إيميل صاحب الـ commit (اختياري)', aMail)),
    h('div', { class: 'hint' }, 'لو سبت الاسم والإيميل فاضيين، GitHub بيستخدم بيانات حسابك.')));

  // بيانات
  root.append(h('section', { class: 'card' }, h('h3', null, ico('trash', 18), 'بيانات التطبيق'),
    h('div', { class: 'row' },
      h('button', { class: 'btn', onclick: async () => { if (await confirmBox({ title: 'مسح التغييرات المحفوظة', message: 'هيتمسح كل التغييرات المجهّزة في كل الـ repos والفروع (اللي لسه ما اتبعتتش).', okLabel: 'امسحها', danger: true })) { await IDB.clear(); S.pending = new Map(); renderAll(); toast('اتمسحت', 'ok'); } } }, 'امسح التغييرات المجهّزة'),
      h('button', { class: 'btn danger', onclick: async () => { if (await confirmBox({ title: 'مسح كل البيانات', message: 'هيتمسح التوكن والتفضيلات والتغييرات المجهّزة من الجهاز ده.', okLabel: 'امسح كل حاجة', danger: true })) { await IDB.clear(); ['masar.token', 'masar.prefs', 'masar.recent'].forEach(LS.del); location.reload(); } } }, 'امسح كل بيانات التطبيق'))));
  return root;
}
const kv = (k, v, ltr) => h('div', { class: 'kv-i' }, h('span', { class: 'k' }, k), h('span', { class: 'v', dir: ltr ? 'ltr' : 'auto' }, String(v)));
const prefRow = (l, ctl) => h('div', { class: 'pref' }, h('span', null, l), ctl);
const maskToken = t => t.length > 10 ? t.slice(0, 4) + '••••••••••' + t.slice(-4) : '••••••';

/* ============ شعار ورسومات ============ */
const BRAND_SVG = `<svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true"><path d="M10 4v24" stroke="#FFB02E" stroke-width="3.2" stroke-linecap="round" fill="none"/><path d="M10 12c0 6 12 4 12 12" stroke="#FF6B81" stroke-width="3.2" stroke-linecap="round" fill="none"/><circle cx="10" cy="6" r="3.2" fill="#0E1726" stroke="#FFB02E" stroke-width="2.4"/><circle cx="10" cy="25" r="3.2" fill="#0E1726" stroke="#FFB02E" stroke-width="2.4"/><circle cx="22" cy="24" r="3.2" fill="#FF6B81" stroke="#FF6B81" stroke-width="2"/></svg>`;
const HERO_SVG = `<svg viewBox="0 0 360 220" width="100%" aria-hidden="true"><g fill="none" stroke-linecap="round" stroke-width="7"><path d="M40 20V200" stroke="var(--l0)"/><path d="M40 70C40 110 130 90 130 130V200" stroke="var(--l1)"/><path d="M40 120C40 160 230 120 230 170V200" stroke="var(--l3)" opacity=".85"/><path d="M130 130C130 100 200 110 200 70V20" stroke="var(--l1)" opacity=".55" stroke-dasharray="2 12"/></g><g stroke-width="5"><circle cx="40" cy="30" r="9" fill="var(--bg)" stroke="var(--l0)"/><circle cx="40" cy="70" r="9" fill="var(--l0)" stroke="var(--l0)"/><circle cx="130" cy="130" r="9" fill="var(--l1)" stroke="var(--l1)"/><circle cx="40" cy="120" r="9" fill="var(--bg)" stroke="var(--l0)"/><circle cx="230" cy="170" r="9" fill="var(--bg)" stroke="var(--l3)"/><circle cx="130" cy="190" r="9" fill="var(--bg)" stroke="var(--l1)"/></g><circle cx="130" cy="130" r="17" fill="none" stroke="var(--l1)" stroke-width="2.5" class="here-ring"/></svg>`;
