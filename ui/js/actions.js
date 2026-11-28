'use strict';
/* ============ فتح الـ repo وتحميل الحالة ============ */
async function loadBranchState({ keepPending = false } = {}) {
  const b = S.branches.find(x => x.name === S.branch);
  S.headSha = b ? b.commit.sha : null;
  S.tree = S.headSha ? await loadTree(S.headSha) : { map: new Map(), treeSha: null, truncated: false };
  if (!keepPending) await loadPending();
}
function pickDefaultBranch() {
  const def = S.repo.default_branch;
  return S.branches.find(b => b.name === def) ? def : (S.branches[0] ? S.branches[0].name : null);
}
async function openRepo(full) {
  closePopovers();
  if (S.fileView?.mode === 'edit' && editorDirty() && !ask('فيه تعديلات مش محفوظة في المحرر. تفتح repo تاني؟')) return;
  await busy('بفتح الـ repo…', async () => {
    const repo = await gh('GET', '/repos/' + full);
    S.repo = repo;
    S.branches = await ghAll(`/repos/${repo.full_name}/branches`, 5);
    S.branch = pickDefaultBranch();
    S.page = 'repo'; S.tab = 'graph'; S.path = ''; S.fileView = null; S.graph = null; S.graphError = null; S.diverge = null; S.overview = null; S.graphQ = ''; resetExtras(); S.fork = null; S.prs = null; S.starred = null;
    await loadBranchState();
  });
  S.recent = [full, ...S.recent.filter(x => x.toLowerCase() !== full.toLowerCase())].slice(0, 8);
  LS.set('masar.recent', S.recent);
  renderAll();
  loadGraph(); loadFork(); loadStar();
}
async function reloadRepo({ silent = false } = {}) {
  if (!S.repo) return;
  const run = async () => {
    S.repo = await gh('GET', '/repos/' + S.repo.full_name);
    S.branches = await ghAll(rp('/branches'), 5);
    if (!S.branches.find(b => b.name === S.branch)) S.branch = pickDefaultBranch();
    await loadBranchState({ keepPending: true });
    await loadPending();
    S.graph = null; S.prs = null; S.overview = null; resetExtras();
  };
  if (silent) await run(); else await busy('بحدّث من GitHub…', run);
  renderAll();
  loadGraph(true); loadFork();
}
async function loadFork() {
  S.fork = null;
  if (!S.repo || !S.repo.fork || !S.repo.parent) { if (S.tab === 'graph') renderMain(); return; }
  try {
    const p = S.repo.parent;
    const c = await gh('GET', `/repos/${p.full_name}/compare/${encodeURIComponent(p.default_branch)}...${S.repo.owner.login}:${encodeURIComponent(S.repo.default_branch)}?per_page=1`);
    S.fork = { ahead: c.ahead_by, behind: c.behind_by, parent: p };
  } catch { S.fork = { ahead: null, behind: null, parent: S.repo.parent }; }
  renderChrome(); if (S.tab === 'graph') renderMain();
}
async function loadStar() {
  try { const r = await gh('GET', '/user/starred/' + R(), undefined, { raw: true }); S.starred = r.status === 204; } catch { S.starred = null; }
  renderHeader();
}
async function toggleStar() {
  try {
    if (S.starred) await gh('DELETE', '/user/starred/' + R()); else await gh('PUT', '/user/starred/' + R());
    S.starred = !S.starred; renderHeader(); toast(S.starred ? 'اتحط في المفضلة' : 'اتشال من المفضلة', 'info', 1800);
  } catch (e) { toast(e.message, 'err'); }
}

async function switchBranch(name) {
  closePopovers();
  if (name === S.branch) return;
  if (S.fileView?.mode === 'edit' && editorDirty() && !ask('فيه تعديلات مش محفوظة في المحرر. تحوّل الفرع؟')) return;
  S.branch = name; S.fileView = null; S.path = ''; S.prs = null;
  await busy('بحوّل للفرع…', () => loadBranchState());
  renderAll();
  if (S.tab === 'graph') loadGraph();
}

/* ============ الفروع ============ */
const branchNameOK = n => n && !/[\s~^:?*[\\]|\.\.|\/\/|^\/|\/$|\.lock$|@\{/.test(n);
async function doNewBranch(fromSha = null, fromLabel = null) {
  if (!needPush()) return;
  const hasPending = S.pending.size > 0 && !fromSha;
  const v = await formBox({
    title: 'فرع جديد',
    intro: fromSha ? `هيتعمل من النسخة <code dir="ltr">${shortSha(fromSha)}</code>${fromLabel ? ' — ' + esc(fromLabel) : ''}.` : null,
    fields: [
      { name: 'name', label: 'اسم الفرع', dir: 'ltr', required: true, placeholder: 'feature/my-idea', hint: 'من غير مسافات.' },
      !fromSha && { name: 'from', label: 'يتعمل من', type: 'select', value: S.branch, options: S.branches.map(b => ({ v: b.name, l: b.name })) },
      { name: 'go', type: 'checkbox', label: 'حوّلني للفرع الجديد', value: true },
      hasPending && { name: 'carry', type: 'checkbox', label: 'خُد التغييرات المجهّزة معايا للفرع الجديد', value: true },
    ].filter(Boolean),
    okLabel: 'اعمل الفرع',
  });
  if (!v) return;
  const name = v.name.replace(/\s+/g, '-');
  if (!branchNameOK(name)) { toast('اسم الفرع مش مقبول', 'err'); return; }
  if (S.branches.find(b => b.name === name)) { toast('فيه فرع بنفس الاسم', 'err'); return; }
  try {
    await busy('بعمل الفرع…', async () => {
      const sha = fromSha || S.branches.find(b => b.name === (v.from || S.branch)).commit.sha;
      await gh('POST', rp('/git/refs'), { ref: 'refs/heads/' + name, sha });
      const carried = v.carry ? new Map(S.pending) : null;
      const oldKey = pendingKey();
      S.branches = await ghAll(rp('/branches'), 5);
      if (v.go) {
        if (carried) { S.pending.clear(); savePending(); }
        S.branch = name; S.fileView = null;
        await loadBranchState();
        if (carried) { S.pending = carried; savePending(); }
      } else if (carried) { /* بيفضل في الفرع القديم */ }
      void oldKey;
    });
    S.graph = null;
    toast(`اتعمل الفرع ${name}`, 'ok');
    renderAll(); loadGraph();
  } catch (e) { toast(e.message, 'err'); }
}
async function doDeleteBranch() {
  if (!needPush()) return;
  const def = S.repo.default_branch;
  const options = S.branches.filter(b => b.name !== def).map(b => ({ v: b.name, l: b.name }));
  if (!options.length) { toast('مفيش فروع تانية غير الفرع الأساسي.', 'info'); return; }
  const v = await formBox({ title: 'حذف فرع', intro: 'الحذف بيشيل الفرع من GitHub. الـ commits اللي اندمجت قبل كده مش هتتأثر.', fields: [{ name: 'name', label: 'الفرع', type: 'select', value: options.find(o => o.v === S.branch)?.v || options[0].v, options }], okLabel: 'احذف الفرع', okKind: 'danger' });
  if (!v) return;
  const ok = await confirmBox({ title: 'تأكيد الحذف', message: `متأكد إنك عايز تحذف الفرع "${v.name}" من GitHub؟`, okLabel: 'احذف', danger: true });
  if (!ok) return;
  try {
    await busy('بحذف الفرع…', async () => {
      await gh('DELETE', rp('/git/refs/heads/' + encPath(v.name)));
      IDB.del(`pending:${R()}:${v.name}`);
      S.branches = await ghAll(rp('/branches'), 5);
      if (S.branch === v.name) { S.branch = pickDefaultBranch(); S.fileView = null; S.path = ''; await loadBranchState(); }
    });
    S.graph = null; toast('اتحذف الفرع', 'ok'); renderAll(); loadGraph();
  } catch (e) { toast(e.message, 'err'); }
}
async function doRenameBranch() {
  if (!needPush()) return;
  const v = await formBox({ title: 'تغيير اسم الفرع', fields: [{ name: 'name', label: `الاسم الجديد لـ ${S.branch}`, value: S.branch, dir: 'ltr', required: true }], okLabel: 'غيّر الاسم' });
  if (!v) return;
  const nn = v.name.replace(/\s+/g, '-');
  if (nn === S.branch) return;
  if (!branchNameOK(nn)) { toast('اسم الفرع مش مقبول', 'err'); return; }
  try {
    await busy('بغيّر الاسم…', async () => {
      const old = S.branch, hold = new Map(S.pending);
      await gh('POST', rp(`/branches/${encPath(old)}/rename`), { new_name: nn });
      IDB.del(`pending:${R()}:${old}`);
      S.branches = await ghAll(rp('/branches'), 5);
      S.branch = nn;
      await loadBranchState({ keepPending: true });
      S.pending = hold; savePending();
      if (!S.repo.default_branch || old === S.repo.default_branch) S.repo = await gh('GET', '/repos/' + R());
    });
    S.graph = null; toast('اتغيّر الاسم', 'ok'); renderAll(); loadGraph();
  } catch (e) { toast(e.message, 'err'); }
}
async function doSetDefault() {
  if (S.branch === S.repo.default_branch) { toast('الفرع ده هو الأساسي بالفعل.', 'info'); return; }
  const ok = await confirmBox({ title: 'تعيين كفرع أساسي', message: `هتخلّي "${S.branch}" هو الفرع الأساسي للـ repo. (محتاج صلاحية Admin)`, okLabel: 'اعتمده' });
  if (!ok) return;
  try { S.repo = await busy('…', () => gh('PATCH', '/repos/' + R(), { default_branch: S.branch })); S.graph = null; toast('اتغيّر الفرع الأساسي', 'ok'); renderAll(); loadGraph(); }
  catch (e) { toast(e.message, 'err'); }
}

/* ============ Commit & Push ============ */
async function commitPending(message, { newBranch = null } = {}) {
  if (!needPush()) throw new Error('مفيش صلاحية');
  if (!S.pending.size) throw new Error('مفيش تغييرات تتعمل لها Commit');
  return busy('بعمل Commit…', async say => {
    if (isEmptyRepo()) {
      const first = [...S.pending.values()].find(c => c.op === 'put');
      if (!first) throw new Error('الـ repo فاضي. لازم تضيف ملف الأول.');
      say('بعمل أول commit…');
      await gh('PUT', rp('/contents/' + encPath(first.path)), { message, content: first.text != null ? textToB64(first.text) : (first.local ? await nativeReadB64(first.local) : (first.b64 || '')) });
      S.pending.delete(first.path); savePending();
      S.repo = await gh('GET', '/repos/' + R());
      S.branches = await ghAll(rp('/branches'), 5);
      S.branch = pickDefaultBranch();
      await loadBranchState({ keepPending: true });
      if (!S.pending.size) { await sleepRender(); return; }
    }
    const branch = S.branch;
    say('بتأكد من آخر نسخة…');
    const ref = await gh('GET', rp('/git/ref/heads/' + encPath(branch)));
    const parentSha = ref.object.sha;
    if (parentSha !== S.headSha && !ask('الفرع اتغيّر على GitHub بعد ما فتحته. هكمّل فوق آخر نسخة (أي تعديل على نفس الملفات هيكتب فوق القديم). تكمّل؟')) throw new Error('اتلغى');
    const base = await getCommitRaw(parentSha);
    const entries = [];
    let i = 0;
    const changes = [...S.pending.values()];
    await nativeUploadLocal(changes, say);
    const total = changes.filter(c => c.op === 'put' && !c.sha).length;
    for (const c of changes) {
      if (c.op === 'del') { entries.push({ path: c.path, mode: baseEntry(c.path)?.mode || '100644', type: 'blob', sha: null }); continue; }
      let sha = c.sha;
      if (!sha) {
        say(`برفع الملفات (${++i}/${total})…`);
        const blob = c.text != null ? { content: c.text, encoding: 'utf-8' } : { content: c.b64 || '', encoding: 'base64' };
        sha = (await gh('POST', rp('/git/blobs'), blob)).sha;
      }
      entries.push({ path: c.path, mode: c.mode || '100644', type: 'blob', sha });
    }
    say('بكوّن الـ tree…');
    const tree = await gh('POST', rp('/git/trees'), { base_tree: base.tree.sha, tree: entries });
    say('بعمل الـ commit…');
    const nc = await gh('POST', rp('/git/commits'), { message, tree: tree.sha, parents: [parentSha], ...authorOverride() });
    say('بعمل Push…');
    if (newBranch) await gh('POST', rp('/git/refs'), { ref: 'refs/heads/' + newBranch, sha: nc.sha });
    else await gh('PATCH', rp('/git/refs/heads/' + encPath(branch)), { sha: nc.sha });
    S.pending.clear(); savePending();
    S.branches = await ghAll(rp('/branches'), 5);
    if (newBranch) S.branch = newBranch;
    S.fileView = null;
    await loadBranchState({ keepPending: true });
    S.pending = new Map();
    S.graph = null; S.prs = null;
    return nc;
  });
}
const sleepRender = async () => { S.graph = null; };
async function doCommitPush() {
  if (!S.pending.size) { toast('مفيش تغييرات مجهّزة.', 'info'); return; }
  setTab('changes');
}

/* ============ الدمج (Merge) ============ */
async function doMerge() {
  if (!needPush()) return;
  if (S.branches.length < 2) { toast('محتاج فرعين على الأقل عشان تدمج.', 'info'); return; }
  const def = S.repo.default_branch;
  const v = await formBox({
    title: 'دمج فرع في فرع',
    intro: 'الدمج بياخد كل تغييرات الفرع الأول ويحطها في الفرع التاني.',
    fields: [
      { name: 'head', label: 'ادمج الفرع (من)', type: 'select', value: S.branch !== def ? S.branch : (S.branches.find(b => b.name !== def)?.name), options: S.branches.map(b => ({ v: b.name, l: b.name })) },
      { name: 'base', label: 'جوه الفرع (إلى)', type: 'select', value: def, options: S.branches.map(b => ({ v: b.name, l: b.name })) },
      { name: 'del', type: 'checkbox', label: 'امسح الفرع (من) بعد الدمج', value: false },
    ],
    okLabel: 'ادمج',
  });
  if (!v) return;
  if (v.head === v.base) { toast('اختار فرعين مختلفين.', 'err'); return; }
  const ok = await confirmBox({ title: 'تأكيد الدمج', message: `هتدمج "${v.head}" جوه "${v.base}". العملية بتتسجل في GitHub فورًا.`, okLabel: 'ادمج دلوقتي' });
  if (!ok) return;
  await runMerge(v.base, v.head, v.del);
}
async function runMerge(base, head, deleteHead = false) {
  try {
    const res = await busy('بدمج…', async () => {
      let r;
      try { r = await gh('POST', rp('/merges'), { base, head, commit_message: `Merge branch '${head}' into ${base}` }); }
      catch (e) { if (e.status === 409) return 'conflict'; throw e; }
      return r === null ? 'uptodate' : 'merged';
    });
    if (res === 'conflict') {
      toast('فيه تعارض بين الفرعين. هفتحلك شاشة الحل.', 'info');
      return openConflictResolver(base, head, deleteHead);
    }
    if (res === 'uptodate') { toast(`"${base}" فيه كل تغييرات "${head}" بالفعل. مفيش حاجة تتدمج.`, 'info'); return; }
    await afterMerge(base, head, deleteHead);
  } catch (e) { toast(e.message, 'err'); }
}
async function afterMerge(base, head, deleteHead) {
  await busy('بحدّث…', async () => {
    if (deleteHead && head !== S.repo.default_branch) { try { await gh('DELETE', rp('/git/refs/heads/' + encPath(head))); IDB.del(`pending:${R()}:${head}`); } catch { /* ignore */ } }
    S.branches = await ghAll(rp('/branches'), 5);
    S.branch = S.branches.find(b => b.name === base) ? base : pickDefaultBranch();
    S.fileView = null; S.path = '';
    await loadBranchState();
    S.graph = null; S.prs = null;
  });
  toast(`تم دمج "${head}" في "${base}" ✓`, 'ok');
  setTab('graph'); renderAll(); loadGraph();
}

/* حل التعارض على مستوى الملف */
async function openConflictResolver(baseName, headName, deleteHead = false) {
  try {
    const info = await busy('بحلل التعارض…', async () => {
      const [bb, hb] = await Promise.all([gh('GET', rp('/branches/' + encPath(baseName))), gh('GET', rp('/branches/' + encPath(headName)))]);
      const baseSha = bb.commit.sha, headSha = hb.commit.sha;
      const cmp = await gh('GET', rp(`/compare/${encodeURIComponent(baseSha)}...${encodeURIComponent(headSha)}?per_page=1`));
      const mbSha = cmp.merge_base_commit.sha;
      const [mb, bt, ht] = await Promise.all([loadTree(mbSha), loadTree(baseSha), loadTree(headSha)]);
      if (mb.truncated || bt.truncated || ht.truncated) throw new Error('الـ repo كبير جدًا لحل التعارض من هنا. استخدم GitHub مباشرة.');
      const get = (m, p) => { const e = m.get(p); return e && e.type === 'blob' ? e : null; };
      const key = e => e ? e.sha + ':' + e.mode : null;
      const paths = new Set();
      for (const T of [mb, bt, ht]) for (const [p, e] of T.map) if (e.type === 'blob') paths.add(p);
      const auto = [], conflicts = [];
      for (const p of paths) {
        const m = get(mb.map, p), b = get(bt.map, p), hh = get(ht.map, p);
        const bCh = key(m) !== key(b), hCh = key(m) !== key(hh);
        if (hCh && !bCh) auto.push({ path: p, entry: hh });
        else if (hCh && bCh && key(b) !== key(hh)) conflicts.push({ path: p, base: b, head: hh });
      }
      return { baseSha, headSha, bt, auto, conflicts };
    });
    if (!info.conflicts.length) { toast('مفيش تعارض حقيقي. جرّب الدمج تاني.', 'info'); return; }
    await showConflictDialog(baseName, headName, info, deleteHead);
  } catch (e) { toast(e.message, 'err'); }
}
async function showConflictDialog(baseName, headName, info, deleteHead) {
  const choices = new Map();
  const body = h('div', { class: 'conflicts' },
    h('p', { class: 'intro' }, `فيه ${info.conflicts.length} ملف اتعدّل في الفرعين. ${info.auto.length ? `و${info.auto.length} ملف هيتدمج لوحده. ` : ''}اختار لكل ملف النسخة اللي تفضل، أو عدّلها بإيدك.`));
  info.conflicts.forEach(cf => {
    const bothText = cf.base && cf.head;
    const state = { choice: 'head', manual: null };
    choices.set(cf.path, state);
    const manualBox = h('div', { class: 'manual', hidden: true });
    const radio = (val, label, disabled) => h('label', { class: 'rd' + (disabled ? ' off' : '') }, h('input', { type: 'radio', name: 'c-' + cf.path, value: val, checked: val === 'head', disabled: disabled || null, onchange: async () => { state.choice = val; manualBox.hidden = val !== 'manual'; if (val === 'manual' && state.manual == null) await prepManual(); } }), label);
    async function prepManual() {
      manualBox.innerHTML = ''; manualBox.append(h('span', { class: 'spin' }));
      try {
        const [a, b] = await Promise.all([getBlob(cf.base.sha), getBlob(cf.head.sha)]);
        if (a.text == null || b.text == null) { manualBox.innerHTML = ''; manualBox.append(h('div', { class: 'hint' }, 'ملف ثنائي: اختار نسخة واحدة.')); return; }
        state.manual = markerMerge(a.text, b.text, baseName, headName);
        const ta = h('textarea', { class: 'editor small', dir: 'auto', wrap: 'off', oninput: () => { state.manual = ta.value; } }, state.manual);
        manualBox.innerHTML = ''; manualBox.append(h('div', { class: 'hint' }, 'امسح علامات <<<<<<< ======= >>>>>>> واترك اللي عايزه.'), ta);
      } catch (e) { manualBox.innerHTML = ''; manualBox.append(h('div', { class: 'banner err' }, e.message)); }
    }
    body.append(h('div', { class: 'cf' },
      h('div', { class: 'cf-h', dir: 'ltr' }, ico('alert', 15), cf.path),
      h('div', { class: 'cf-opts' },
        radio('base', `نسخة ${baseName}${cf.base ? '' : ' (محذوف)'}`),
        radio('head', `نسخة ${headName}${cf.head ? '' : ' (محذوف)'}`),
        radio('manual', 'أعدّلها بإيدي', !bothText)),
      manualBox));
  });
  openModal({
    title: `حل التعارض: ${headName} ← ${baseName}`, body, wide: true,
    actions: [
      { label: 'إلغاء', kind: 'ghost' },
      {
        label: 'كمّل الدمج', kind: 'primary', icon: 'merge', onClick: async () => {
          for (const cf of info.conflicts) { const s = choices.get(cf.path); if (s.choice === 'manual' && (s.manual == null || /^(<<<<<<<|>>>>>>>)/m.test(s.manual)) && !ask(`الملف ${cf.path} لسه فيه علامات تعارض. تكمّل برضه؟`)) return false; }
          await busy('بكمّل الدمج…', async say => {
            const entries = [];
            const put = (path, e) => entries.push(e ? { path, mode: e.mode, type: 'blob', sha: e.sha } : { path, mode: '100644', type: 'blob', sha: null });
            info.auto.forEach(a => put(a.path, a.entry));
            for (const cf of info.conflicts) {
              const s = choices.get(cf.path);
              if (s.choice === 'head') put(cf.path, cf.head);
              else if (s.choice === 'manual') {
                say('برفع النسخة المعدّلة…');
                const b = await gh('POST', rp('/git/blobs'), { content: s.manual ?? '', encoding: 'utf-8' });
                entries.push({ path: cf.path, mode: (cf.head || cf.base).mode, type: 'blob', sha: b.sha });
              }
            }
            say('بكوّن الـ commit…');
            let treeSha = info.bt.treeSha;
            if (entries.length) treeSha = (await gh('POST', rp('/git/trees'), { base_tree: info.bt.treeSha, tree: entries })).sha;
            const nc = await gh('POST', rp('/git/commits'), { message: `Merge branch '${headName}' into ${baseName}`, tree: treeSha, parents: [info.baseSha, info.headSha], ...authorOverride() });
            await gh('PATCH', rp('/git/refs/heads/' + encPath(baseName)), { sha: nc.sha });
          });
          await afterMerge(baseName, headName, deleteHead);
        },
      },
    ],
  });
}

/* ============ Fork والمزامنة ============ */
async function doFork() {
  if (!S.repo) return;
  if (isOwnRepo()) { toast('ده repo بتاعك أصلًا. مش بتقدر تعمله Fork لنفس حسابك.', 'info'); return; }
  const ok = await confirmBox({ title: 'Fork', message: `هتعمل نسخة خاصة بيك من ${R()} على حسابك. تقدر تعدّل فيها براحتك وبعدها تبعت Pull Request للأصل.`, okLabel: 'اعمل Fork' });
  if (!ok) return;
  try {
    const fork = await busy('بعمل Fork… (ممكن ياخد لحظات)', async say => {
      const f = await gh('POST', rp('/forks'), {});
      for (let i = 0; i < 25; i++) {
        await sleep(1500);
        say(`GitHub بيجهّز النسخة… (${i + 1})`);
        try { await gh('GET', `/repos/${f.full_name}/commits?per_page=1`); return f; } catch { /* لسه */ }
      }
      return f;
    });
    S.repos = [fork, ...S.repos.filter(r => r.full_name !== fork.full_name)];
    toast(`اتعمل الـ Fork: ${fork.full_name}`, 'ok');
    await openRepo(fork.full_name);
  } catch (e) { toast(e.message, 'err'); }
}
async function doSyncFork() {
  if (!S.repo?.fork) { toast('ده مش Fork.', 'info'); return; }
  if (!needPush()) return;
  const br = S.repo.default_branch;
  try {
    const r = await busy('بزامن مع الأصل…', () => gh('POST', rp('/merge-upstream'), { branch: br }));
    toast(r?.message || 'اتزامن', 'ok');
    await reloadRepo({ silent: true });
  } catch (e) { toast(e.message, 'err'); }
}

/* ============ Pull Requests ============ */
async function loadPRs() {
  if (!S.repo) return;
  try { S.prs = await gh('GET', rp(`/pulls?state=${S.prState}&per_page=50&sort=updated&direction=desc`)); }
  catch (e) { S.prs = []; toast(e.message, 'err'); }
  if (S.tab === 'prs') renderMain();
}
async function doCreatePR(prefillHead = null) {
  if (!needPushOrFork()) return;
  const parent = S.repo.fork && S.repo.parent ? S.repo.parent : null;
  const targets = [{ v: R(), l: R() + ' (نفس الـ repo)' }];
  if (parent) targets.unshift({ v: parent.full_name, l: parent.full_name + ' (الأصل)' });
  const baseSel = h('select', { class: 'input' });
  const headSel = h('select', { class: 'input' }, S.branches.map(b => h('option', { value: b.name, selected: b.name === (prefillHead || S.branch) }, b.name)));
  const targetSel = h('select', { class: 'input' }, targets.map(t => h('option', { value: t.v }, t.l)));
  const title = h('input', { class: 'input', dir: 'auto', placeholder: 'عنوان الـ Pull Request' });
  const bodyTa = h('textarea', { class: 'input', rows: 5, dir: 'auto', placeholder: 'اشرح التغييرات (اختياري)' });
  const draft = h('input', { type: 'checkbox' });
  const branchCache = new Map();
  async function fillBase() {
    const t = targetSel.value;
    baseSel.innerHTML = '';
    let list = t === R() ? S.branches : branchCache.get(t);
    if (!list) { try { list = await ghAll(`/repos/${t}/branches`, 3); branchCache.set(t, list); } catch { list = []; } }
    const def = t === R() ? S.repo.default_branch : parent?.default_branch;
    list.forEach(b => baseSel.append(h('option', { value: b.name, selected: b.name === def }, b.name)));
  }
  targetSel.addEventListener('change', fillBase);
  const autoTitle = () => { if (!title.value.trim()) title.value = headSel.value.replace(/[-_/]+/g, ' '); };
  autoTitle();
  await fillBase();
  const body = h('div', { class: 'form' },
    parent ? h('label', { class: 'field' }, h('span', { class: 'lbl' }, 'ابعت الـ PR إلى'), targetSel) : null,
    h('div', { class: 'two' }, h('label', { class: 'field' }, h('span', { class: 'lbl' }, 'من الفرع (head)'), headSel), h('label', { class: 'field' }, h('span', { class: 'lbl' }, 'إلى الفرع (base)'), baseSel)),
    h('label', { class: 'field' }, h('span', { class: 'lbl' }, 'العنوان'), title),
    h('label', { class: 'field' }, h('span', { class: 'lbl' }, 'الوصف'), bodyTa),
    h('label', { class: 'check' }, draft, h('span', null, 'Draft (مسودة)')));
  openModal({
    title: 'Pull Request جديد', body, wide: true,
    actions: [{ label: 'إلغاء', kind: 'ghost' }, {
      label: 'ابعت الـ PR', kind: 'primary', icon: 'pr', onClick: async () => {
        if (!title.value.trim()) { toast('اكتب عنوان', 'err'); return false; }
        const target = parent ? targetSel.value : R();
        const head = target === R() ? headSel.value : `${S.repo.owner.login}:${headSel.value}`;
        const pr = await busy('بعمل الـ PR…', () => gh('POST', `/repos/${target}/pulls`, { title: title.value.trim(), head, base: baseSel.value, body: bodyTa.value, draft: draft.checked, maintainer_can_modify: true }));
        toast(`اتعمل الـ PR #${pr.number}`, 'ok');
        S.prs = null;
        if (target === R()) { setTab('prs'); setTimeout(() => openPR(pr.number), 100); }
        else { toast('الـ PR اتبعت للـ repo الأصلي. بيتفتح على GitHub.', 'info'); openExternal(pr.html_url); }
      },
    }],
  });
}
const needPushOrFork = () => {
  if (!S.repo) return false;
  if (S.branches.length === 0) { toast('الـ repo فاضي.', 'err'); return false; }
  return true;
};
async function openPR(number) {
  const body = h('div', { class: 'prd' }, h('div', { class: 'loading-box' }, h('span', { class: 'spin' }), 'بحمّل الـ PR…'));
  const m = openModal({ title: `Pull Request #${number}`, body, wide: true, actions: [{ label: 'إغلاق', kind: 'ghost' }] });
  try {
    let pr = await gh('GET', rp('/pulls/' + number));
    if (pr.mergeable == null && pr.state === 'open') { await sleep(1200); pr = await gh('GET', rp('/pulls/' + number)); }
    const files = await gh('GET', rp(`/pulls/${number}/files?per_page=60`));
    body.innerHTML = '';
    const sameRepo = pr.head.repo && pr.head.repo.full_name === R();
    const merged = pr.merged;
    const state = merged ? ['merged', 'اتدمج'] : pr.state === 'open' ? [pr.draft ? 'draft' : 'open', pr.draft ? 'مسودة' : 'مفتوح'] : ['closed', 'مقفول'];
    body.append(
      h('div', { class: 'prd-h' }, h('span', { class: 'state ' + state[0] }, state[1]), h('h4', { dir: 'auto' }, pr.title)),
      h('div', { class: 'prd-meta', dir: 'ltr' }, h('code', null, pr.head.label), ico('arrowDown', 14), h('code', null, pr.base.label), h('span', { class: 'hint' }, ` • ${pr.user.login} • ${timeAgo(pr.created_at)}`)),
      pr.body ? h('div', { class: 'md card', dir: 'auto', html: mdToHtml(pr.body, { repo: R(), ref: pr.base.ref }) }) : null,
      h('div', { class: 'prd-stats' }, `${pr.commits} commit • ${pr.changed_files} ملف • `, h('span', { class: 'plus' }, '+' + pr.additions), ' ', h('span', { class: 'minus' }, '-' + pr.deletions)));
    if (pr.state === 'open') {
      const allowed = [['merge', 'Merge commit', pr.base.repo?.allow_merge_commit !== false], ['squash', 'Squash', pr.base.repo?.allow_squash_merge !== false], ['rebase', 'Rebase', pr.base.repo?.allow_rebase_merge !== false]].filter(x => x[2]);
      const sel = h('select', { class: 'input small' }, allowed.map(a => h('option', { value: a[0] }, a[1])));
      const del = h('input', { type: 'checkbox', checked: sameRepo && pr.head.ref !== S.repo.default_branch ? true : null, disabled: sameRepo ? null : true });
      const conflict = pr.mergeable === false;
      const bar = h('div', { class: 'prd-actions' },
        conflict ? h('div', { class: 'banner warn' }, ico('alert', 16), 'فيه تعارض مع الفرع الأساسي.', sameRepo ? h('button', { class: 'btn small', onclick: () => { m.close(); openConflictResolver(pr.base.ref, pr.head.ref, false); } }, 'حل التعارض') : null) : null,
        canPush() ? h('div', { class: 'row' }, sel, h('label', { class: 'check inline' }, del, h('span', null, 'امسح الفرع بعد الدمج')),
          h('button', { class: 'btn primary', disabled: conflict || pr.draft ? true : null, onclick: async () => {
            const ok = await confirmBox({ title: 'دمج الـ PR', message: `هتدمج PR #${number} في ${pr.base.ref}.`, okLabel: 'ادمج' });
            if (!ok) return;
            try {
              await busy('بدمج…', async () => {
                await gh('PUT', rp(`/pulls/${number}/merge`), { merge_method: sel.value });
                if (del.checked && sameRepo) { try { await gh('DELETE', rp('/git/refs/heads/' + encPath(pr.head.ref))); } catch { /* ignore */ } }
              });
              m.close(); toast('اتدمج ✓', 'ok'); await reloadRepo({ silent: true }); S.prs = null; loadPRs();
            } catch (e) { toast(e.message, 'err'); }
          } }, ico('merge', 16), 'ادمج')) : null,
        canPush() ? h('button', { class: 'btn small danger', onclick: async () => { try { await gh('PATCH', rp('/pulls/' + number), { state: 'closed' }); m.close(); toast('اتقفل', 'ok'); loadPRs(); } catch (e) { toast(e.message, 'err'); } } }, 'اقفل الـ PR') : null,
        h('button', { class: 'btn small', onclick: () => openExternal(pr.html_url) }, ico('external', 14), 'على GitHub'));
      body.append(bar);
    } else if (!merged) {
      body.append(h('div', { class: 'prd-actions' }, canPush() ? h('button', { class: 'btn small', onclick: async () => { try { await gh('PATCH', rp('/pulls/' + number), { state: 'open' }); m.close(); toast('اتفتح تاني', 'ok'); loadPRs(); } catch (e) { toast(e.message, 'err'); } } }, 'افتحه تاني') : null, h('button', { class: 'btn small', onclick: () => openExternal(pr.html_url) }, ico('external', 14), 'على GitHub')));
    }
    body.append(h('h5', { class: 'sec' }, 'الملفات المتغيّرة'));
    files.forEach(f => body.append(fileDiffDetails(f.filename, f.status, f.additions, f.deletions, f.patch)));
  } catch (e) { body.innerHTML = ''; body.append(h('div', { class: 'banner err' }, ico('alert', 16), e.message)); }
}
function fileDiffDetails(name, status, add, del, patch) {
  const d = h('details', { class: 'cfile' }, h('summary', null, h('span', { class: 'cs ' + status }, status === 'added' ? 'جديد' : status === 'removed' ? 'محذوف' : status === 'renamed' ? 'منقول' : 'معدّل'), h('span', { class: 'cn', dir: 'ltr' }, name), h('span', { class: 'cd' }, h('span', { class: 'plus' }, '+' + add), ' ', h('span', { class: 'minus' }, '-' + del))));
  let done = false;
  d.addEventListener('toggle', () => { if (d.open && !done) { done = true; d.append(h('div', { html: renderPatch(patch) })); } });
  return d;
}

/* ============ تفاصيل commit ============ */
async function openCommit(sha) {
  const body = h('div', { class: 'cd' }, h('div', { class: 'loading-box' }, h('span', { class: 'spin' }), 'بحمّل الـ commit…'));
  const m = openModal({ title: 'تفاصيل الـ Commit', body, wide: true, actions: [{ label: 'إغلاق', kind: 'ghost' }] });
  try {
    let c, repoFull = R();
    try { c = await gh('GET', rp('/commits/' + sha)); }
    catch (e) { const p = S.repo.parent; if (e.status === 404 && p) { c = await gh('GET', `/repos/${p.full_name}/commits/${sha}`); repoFull = p.full_name; } else throw e; }
    const msg = c.commit.message;
    const [title, ...rest] = msg.split('\n');
    body.innerHTML = '';
    const own = repoFull === R();
    body.append(
      h('h4', { class: 'cmsg', dir: 'auto' }, title),
      rest.join('\n').trim() ? h('pre', { class: 'cbody', dir: 'auto' }, rest.join('\n').trim()) : null,
      h('div', { class: 'cmeta' },
        c.author?.avatar_url ? h('img', { class: 'av', src: c.author.avatar_url + '&s=48', alt: '' }) : null,
        h('span', { dir: 'auto' }, c.commit.author?.name || c.author?.login || ''), h('span', { class: 'dot' }, '•'), h('span', null, fmtDate(c.commit.author?.date)), h('code', { dir: 'ltr' }, c.sha),
        c.stats ? h('span', { class: 'cstats' }, h('span', { class: 'plus' }, '+' + c.stats.additions), ' ', h('span', { class: 'minus' }, '-' + c.stats.deletions)) : null),
      h('div', { class: 'cactions' },
        h('button', { class: 'btn small', disabled: own && canPush() ? null : true, title: own ? '' : 'الـ commit ده من repo تاني', onclick: () => { m.close(); doNewBranch(c.sha, title); } }, ico('branch', 14), 'فرع جديد من هنا'),
        h('button', { class: 'btn small', disabled: own && canPush() ? null : true, onclick: () => { m.close(); doRestoreVersion(c.sha); } }, ico('undo', 14), 'ارجع لهذه النسخة'),
        h('button', { class: 'btn small', onclick: () => copyText(c.sha) }, ico('copy', 14), 'نسخ SHA'),
        h('button', { class: 'btn small', onclick: () => openExternal(c.html_url) }, ico('external', 14), 'على GitHub')),
      h('h5', { class: 'sec' }, `الملفات (${c.files?.length || 0})`));
    (c.files || []).forEach(f => body.append(fileDiffDetails(f.filename, f.status, f.additions, f.deletions, f.patch)));
    if (c.parents?.length > 1) body.append(h('div', { class: 'hint' }, 'ده commit دمج (Merge)، فمعروض فيه الفروقات مقابل الأب الأول بس.'));
  } catch (e) { body.innerHTML = ''; body.append(h('div', { class: 'banner err' }, ico('alert', 16), e.message)); }
}
async function doRestoreVersion(sha) {
  if (!needPush()) return;
  const ok = await confirmBox({ title: 'الرجوع لنسخة قديمة', message: `هنعمل commit جديد على "${S.branch}" شكل المشروع فيه زي ما كان عند ${shortSha(sha)}. التاريخ القديم كله بيفضل محفوظ ومفيش حاجة بتتمسح.${S.pending.size ? ' (تنبيه: عندك تغييرات مجهّزة لسه، وهتفضل زي ما هي.)' : ''}`, okLabel: 'ارجع للنسخة دي' });
  if (!ok) return;
  try {
    await busy('برجّع النسخة…', async () => {
      const c = await getCommitRaw(sha);
      const ref = await gh('GET', rp('/git/ref/heads/' + encPath(S.branch)));
      const nc = await gh('POST', rp('/git/commits'), { message: `Restore ${shortSha(sha)}: ${firstLine(c.message)}`, tree: c.tree.sha, parents: [ref.object.sha], ...authorOverride() });
      await gh('PATCH', rp('/git/refs/heads/' + encPath(S.branch)), { sha: nc.sha });
      S.branches = await ghAll(rp('/branches'), 5);
      await loadBranchState({ keepPending: true });
      S.graph = null;
    });
    toast('اتعمل commit بالرجوع للنسخة القديمة ✓', 'ok'); renderAll(); loadGraph();
  } catch (e) { toast(e.message, 'err'); }
}

/* ============ إنشاء وحذف repo ============ */
async function doNewRepo() {
  const v = await formBox({
    title: 'Repo جديد',
    fields: [
      { name: 'name', label: 'الاسم', dir: 'ltr', required: true, placeholder: 'my-project' },
      { name: 'description', label: 'وصف (اختياري)' },
      { name: 'private', type: 'checkbox', label: 'خاص (Private)', value: true },
      { name: 'init', type: 'checkbox', label: 'ضيف ملف README', value: true },
      { name: 'gi', label: 'ملف .gitignore (اختياري)', type: 'select', value: '', options: [['', 'من غير'], ['Node', 'Node'], ['Python', 'Python'], ['Rust', 'Rust'], ['Java', 'Java'], ['Go', 'Go'], ['C++', 'C++'], ['VisualStudio', 'Visual Studio']].map(([v, l]) => ({ v, l })) },
      { name: 'lic', label: 'الترخيص (اختياري)', type: 'select', value: '', options: [['', 'من غير'], ['mit', 'MIT'], ['apache-2.0', 'Apache 2.0'], ['gpl-3.0', 'GPL 3.0'], ['bsd-3-clause', 'BSD 3-Clause']].map(([v, l]) => ({ v, l })) },
    ], okLabel: 'اعمل الـ repo',
  });
  if (!v) return;
  try {
    const repo = await busy('بعمل الـ repo…', () => gh('POST', '/user/repos', { name: v.name.replace(/\s+/g, '-'), description: v.description, private: v.private, auto_init: v.init, ...(v.gi ? { gitignore_template: v.gi } : {}), ...(v.lic ? { license_template: v.lic } : {}) }));
    S.repos = [repo, ...S.repos]; toast('اتعمل الـ repo ✓', 'ok');
    await sleep(600);
    await openRepo(repo.full_name);
  } catch (e) { toast(e.message, 'err'); }
}
async function doDeleteRepo() {
  if (!S.repo) return;
  const ok = await confirmBox({ title: 'حذف الـ repo نهائيًا', html: true, message: `<p>هتحذف <b dir="ltr">${esc(R())}</b> بكل ملفاته وتاريخه. <b>مفيش رجوع من العملية دي.</b></p><p class="hint">محتاج صلاحية Admin، وتوكن فيه صلاحية <code>delete_repo</code>.</p>`, requireText: R(), okLabel: 'احذف نهائيًا', danger: true });
  if (!ok) return;
  try {
    await busy('بحذف…', () => gh('DELETE', '/repos/' + R()));
    const full = R();
    S.repos = S.repos.filter(r => r.full_name !== full);
    S.recent = S.recent.filter(x => x !== full); LS.set('masar.recent', S.recent);
    S.repo = null; S.page = 'home'; S.pending = new Map();
    toast('اتحذف الـ repo', 'ok'); renderAll();
  } catch (e) { toast(e.message, 'err'); }
}
async function doDiscardAll() {
  if (!S.pending.size) { toast('مفيش تغييرات مجهّزة.', 'info'); return; }
  const ok = await confirmBox({ title: 'تجاهل كل التغييرات', message: `هتمسح ${pendingCount()} تغيير مجهّز ومش هتتنفّذ على GitHub.`, okLabel: 'تجاهلهم', danger: true });
  if (!ok) return;
  discardAll(); S.fileView = null; renderMain(); renderChrome(); toast('اتمسحت التغييرات المجهّزة', 'info');
}
