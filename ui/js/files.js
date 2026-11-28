'use strict';
/* ============ شاشة الملفات ============ */
const STATUS_LABEL = { new: 'جديد', mod: 'معدّل', del: 'هيتحذف', move: 'منقول' };

function fileIcon(name, type) {
  if (type === 'dir') return 'folder';
  if (isImage(name)) return 'image';
  if (['js', 'ts', 'jsx', 'tsx', 'py', 'rs', 'go', 'java', 'c', 'cpp', 'h', 'cs', 'php', 'rb', 'html', 'css', 'json', 'yml', 'yaml', 'toml', 'sh', 'bat', 'ps1'].includes(extOf(name))) return 'code';
  return 'file';
}
const needPush = () => {
  if (canPush()) return true;
  toast('الـ repo ده للقراءة بس. اعمل Fork الأول وبعدها تعدّل في نسختك.', 'err');
  return false;
};

function viewFiles() {
  if (S.fileView) return viewFile();
  const root = h('div', { class: 'files' });
  if (isEmptyRepo() && !S.pending.size) return viewEmptyRepo();
  if (!S.tree) { root.append(h('div', { class: 'loading-box' }, h('span', { class: 'spin' }), 'بحمّل الملفات…')); return root; }
  if (!canPush()) root.append(h('div', { class: 'banner info' }, ico('lock', 16), h('span', null, 'قراءة فقط: مش عندك صلاحية تعدّل هنا. '), S.repo.fork ? null : h('button', { class: 'btn small', onclick: doFork }, ico('fork', 14), 'اعمل Fork')));
  if (S.tree.truncated) root.append(h('div', { class: 'banner warn' }, ico('alert', 16), 'الـ repo كبير جدًا وGitHub رجّع جزء من الملفات بس.'));

  // مسار التنقل
  const crumbs = h('div', { class: 'crumbs', dir: 'ltr' });
  const seg = (label, path, isHome) => {
    const el = h('button', { class: 'crumb' + (path === S.path ? ' cur' : ''), onclick: () => { S.path = path; renderMain(); } }, isHome ? ico('home', 14) : null, label);
    setupDropTarget(el, path);
    return el;
  };
  crumbs.append(seg(S.repo.name, '', true));
  let acc = '';
  S.path.split('/').filter(Boolean).forEach(part => { acc = joinPath(acc, part); crumbs.append(h('span', { class: 'sep' }, '/'), seg(part, acc)); });

  const filter = h('input', { class: 'input small', placeholder: 'فلتر بالاسم…', type: 'search', oninput: e => { list.dataset.q = e.target.value.toLowerCase(); applyFilter(); } });
  const bar = h('div', { class: 'file-bar' }, crumbs, h('span', { class: 'grow' }), filter,
    h('button', { class: 'btn small', onclick: doNewFile }, ico('filePlus', 15), 'ملف'),
    h('button', { class: 'btn small', onclick: doNewFolder }, ico('folderPlus', 15), 'مجلد'),
    h('button', { class: 'btn small', onclick: doUpload }, ico('upload', 15), 'رفع'),
    h('button', { class: 'btn small', title: 'رفع مجلد كامل', onclick: doUploadFolder }, ico('folderPlus', 15), 'مجلد ↑'));
  root.append(bar);

  const list = h('div', { class: 'flist' });
  const entries = listDir(S.path);
  if (S.path) {
    const up = h('div', { class: 'frow up', onclick: () => { S.path = dirname(S.path); renderMain(); } }, h('span', { class: 'fi' }, ico('chevR', 16)), h('span', { class: 'fn' }, '..'));
    setupDropTarget(up, dirname(S.path));
    list.append(up);
  }
  if (!entries.length) list.append(h('div', { class: 'empty-note' }, 'المجلد فاضي. اسحب ملفات هنا أو دوس "رفع" أو "ملف".'));
  entries.forEach(en => list.append(fileRow(en)));
  root.append(list);

  function applyFilter() {
    const q = list.dataset.q || '';
    $$('.frow[data-name]', list).forEach(r => { r.hidden = q && !r.dataset.name.toLowerCase().includes(q); });
  }

  // README
  const readmeEntry = entries.find(e => e.type === 'file' && /^readme(\.(md|markdown|txt))?$/i.test(e.name) && e.status !== 'del');
  if (readmeEntry) {
    const box = h('div', { class: 'readme' }, h('div', { class: 'readme-h' }, ico('file', 15), readmeEntry.name), h('div', { class: 'md', dir: 'auto' }, h('span', { class: 'spin' })));
    root.append(box);
    loadFileContent(readmeEntry.path).then(c => {
      const md = $('.md', box);
      if (c.text == null) { box.remove(); return; }
      if (isMarkdown(readmeEntry.name)) md.innerHTML = mdToHtml(c.text, { repo: R(), ref: S.branch, dir: S.path });
      else md.innerHTML = `<pre dir="ltr"><code>${esc(c.text)}</code></pre>`;
    }).catch(() => box.remove());
  }

  // سحب وإفلات ملفات من الجهاز
  root.addEventListener('dragover', e => { if ([...(e.dataTransfer?.types || [])].includes('Files')) { e.preventDefault(); root.classList.add('drop'); } });
  root.addEventListener('dragleave', e => { if (e.target === root) root.classList.remove('drop'); });
  root.addEventListener('drop', async e => {
    root.classList.remove('drop');
    if (!e.dataTransfer?.files?.length) return;
    e.preventDefault();
    if (!needPush()) return;
    const items = await filesFromDataTransfer(e.dataTransfer);
    await stageUploads(items, S.path);
  });
  return root;
}

function fileRow(en) {
  const row = h('div', { class: 'frow' + (en.status ? ' st-' + en.status : ''), 'data-name': en.name, draggable: canPush() ? 'true' : null,
    onclick: ev => { if (ev.target.closest('.fa')) return; if (en.type === 'dir') { S.path = en.path; renderMain(); } else if (en.type === 'file') openFile(en.path); } },
  h('span', { class: 'fi ' + en.type }, ico(fileIcon(en.name, en.type), 17)),
  h('span', { class: 'fn' }, h('bdi', null, en.name), en.status ? h('span', { class: 'badge ' + en.status }, STATUS_LABEL[en.status] || 'متغيّر') : null),
  h('span', { class: 'fs' }, en.type === 'dir' ? (en.count ? en.count + ' ملف' : '') : fmtSize(en.size)),
  h('span', { class: 'fa' },
    en.type === 'file' && en.status !== 'del' ? h('button', { class: 'icon-btn', title: 'تحميل', onclick: () => downloadPath(en.path) }, ico('download', 15)) : null,
    canPush() && en.status !== 'del' ? h('button', { class: 'icon-btn', title: 'نقل / تغيير الاسم', onclick: () => doMove(en) }, ico('rename', 15)) : null,
    canPush() ? (en.status === 'del'
      ? h('button', { class: 'icon-btn', title: 'تراجع عن الحذف', onclick: () => { en.type === 'dir' ? unstageDir(en.path) : unstage(en.path); renderMain(); renderChrome(); } }, ico('undo', 15))
      : h('button', { class: 'icon-btn danger', title: 'حذف', onclick: () => doDeleteEntry(en) }, ico('trash', 15))) : null));
  if (canPush()) {
    row.addEventListener('dragstart', e => { e.dataTransfer.setData('text/masar-path', en.path); e.dataTransfer.effectAllowed = 'move'; row.classList.add('dragging'); });
    row.addEventListener('dragend', () => row.classList.remove('dragging'));
  }
  if (en.type === 'dir') setupDropTarget(row, en.path);
  return row;
}

function setupDropTarget(el, destDir) {
  el.addEventListener('dragover', e => { const t = [...(e.dataTransfer?.types || [])]; if (t.includes('text/masar-path') || t.includes('Files')) { e.preventDefault(); e.stopPropagation(); el.classList.add('over'); } });
  el.addEventListener('dragleave', () => el.classList.remove('over'));
  el.addEventListener('drop', async e => {
    el.classList.remove('over');
    const src = e.dataTransfer.getData('text/masar-path');
    if (src) {
      e.preventDefault(); e.stopPropagation();
      if (!needPush()) return;
      const name = basename(src);
      const dest = joinPath(destDir, name);
      if (dest === src || destDir === src || destDir.startsWith(src + '/')) return;
      await moveEntry(src, dest);
    } else if (e.dataTransfer.files?.length) {
      e.preventDefault(); e.stopPropagation();
      if (!needPush()) return;
      const items = await filesFromDataTransfer(e.dataTransfer);
      await stageUploads(items, destDir);
    }
  });
}

/* نقل ملف أو مجلد (تجهيز فقط، التنفيذ مع الـ Commit) */
async function moveEntry(from, to) {
  const isDirPath = !effEntry(from);
  try {
    if (!isDirPath) {
      if (effEntry(to)) throw new Error('فيه ملف بنفس الاسم في الوجهة: ' + to);
      await stageMove(from, to);
    } else {
      const files = filesUnder(from);
      if (!files.length) throw new Error('المجلد فاضي');
      for (const f of files) { const t = to + f.slice(from.length); if (effEntry(t)) throw new Error('فيه ملف بنفس الاسم: ' + t); }
      for (const f of files) await stageMove(f, to + f.slice(from.length));
    }
    toast('اتجهّز النقل. هيتنفّذ مع الـ Commit.', 'info');
    renderMain(); renderChrome();
  } catch (e) { toast(e.message, 'err'); }
}
async function doMove(en) {
  if (!needPush()) return;
  const v = await formBox({ title: 'نقل / تغيير الاسم', fields: [{ name: 'to', label: 'المسار الجديد', value: en.path, dir: 'ltr', required: true, hint: 'اكتب المسار الكامل، مثلًا: src/utils/helper.js' }], okLabel: 'جهّز النقل' });
  if (!v) return;
  const to = v.to.replace(/^\/+|\/+$/g, '');
  if (to && to !== en.path) await moveEntry(en.path, to);
}
async function doDeleteEntry(en) {
  if (!needPush()) return;
  const files = en.type === 'dir' ? filesUnder(en.path) : [en.path];
  const ok = await confirmBox({ title: 'حذف', message: en.type === 'dir' ? `هتحذف المجلد "${en.name}" بكل اللي فيه (${files.length} ملف). مش هيتنفّذ غير لما تعمل Commit، وتقدر تتراجع قبلها.` : `هتحذف "${en.name}". مش هيتنفّذ غير لما تعمل Commit، وتقدر تتراجع قبلها.`, okLabel: 'حضّر الحذف', danger: true });
  if (!ok) return;
  files.forEach(stageDel);
  toast('اتجهّز الحذف. هيتنفّذ مع الـ Commit.', 'info');
  renderMain(); renderChrome();
}

/* ============ إنشاء ============ */
async function doNewFile() {
  if (!needPush()) return;
  if (!S.tree) return;
  const v = await formBox({ title: 'ملف جديد', fields: [{ name: 'name', label: 'اسم الملف', dir: 'ltr', required: true, placeholder: 'notes.md', hint: S.path ? `هيتعمل جوه ${S.path}/ — تقدر تكتب مسار فرعي زي docs/intro.md` : 'تقدر تكتب مسار فرعي زي docs/intro.md' }], okLabel: 'افتح المحرر' });
  if (!v) return;
  const path = joinPath(S.path, v.name.replace(/^\/+/, ''));
  if (effEntry(path)) { toast('فيه ملف بنفس الاسم', 'err'); return; }
  setTab('files');
  S.fileView = { path, mode: 'edit', isNew: true, original: '', text: '' };
  renderMain();
}
async function doNewFolder() {
  if (!needPush()) return;
  const v = await formBox({ title: 'مجلد جديد', intro: 'Git مبيحفظش مجلدات فاضية، فهنعمل جواه ملف <code dir="ltr">.gitkeep</code> فاضي.', fields: [{ name: 'name', label: 'اسم المجلد', dir: 'ltr', required: true, placeholder: 'docs' }], okLabel: 'جهّز المجلد' });
  if (!v) return;
  const p = joinPath(S.path, v.name.replace(/^\/+|\/+$/g, ''), '.gitkeep');
  if (effEntry(p)) { toast('المجلد موجود', 'err'); return; }
  stagePut(p, { text: '', size: 0 });
  setTab('files'); renderMain(); renderChrome();
  toast('اتجهّز المجلد.', 'info');
}
function doUpload() {
  if (!needPush()) return;
  const input = $('#filePick');
  input.value = '';
  input.onchange = async () => {
    const items = [...input.files].map(f => ({ file: f, path: f.name }));
    if (items.length) await stageUploads(items, S.path);
  };
  input.click();
}
async function filesFromDataTransfer(dt) {
  const out = [];
  const entries = [...(dt.items || [])].map(i => (i.webkitGetAsEntry ? i.webkitGetAsEntry() : null)).filter(Boolean);
  if (!entries.length) return [...dt.files].map(f => ({ file: f, path: f.name }));
  const readAll = async rd => { const all = []; for (;;) { const b = await new Promise((res, rej) => rd.readEntries(res, rej)); if (!b.length) break; all.push(...b); } return all; };
  async function walk(en, base) {
    if (en.isFile) { const f = await new Promise((res, rej) => en.file(res, rej)); out.push({ file: f, path: base + en.name }); }
    else if (en.isDirectory) { for (const c of await readAll(en.createReader())) await walk(c, base + en.name + '/'); }
  }
  for (const en of entries) await walk(en, '');
  return out;
}
async function stageUploads(items, dir) {
  items = await previewUploads(items, dir);
  if (!items) return;
  const MAX = 50 * 1024 * 1024;
  let added = 0, replaced = 0, skipped = 0;
  await busy('بجهّز الملفات…', async () => {
    for (const { file, path } of items) {
      if (file.size > MAX) { skipped++; continue; }
      const full = joinPath(dir, path);
      const existed = !!effEntry(full);
      const bytes = new Uint8Array(await file.arrayBuffer());
      const base = baseEntry(full);
      stagePut(full, looksText(bytes) && bytes.length < 2e6 ? { text: bytesToText(bytes), size: bytes.length } : { b64: bytesToB64(bytes), size: bytes.length });
      if (base && !S.pending.get(full)?.isNew) { /* تعديل لملف موجود */ }
      existed ? replaced++ : added++;
    }
  });
  const parts = [];
  if (added) parts.push(`${added} جديد`);
  if (replaced) parts.push(`${replaced} اتبدّل`);
  if (skipped) parts.push(`${skipped} اتخطّى (أكبر من 50MB)`);
  toast('اتجهّز: ' + parts.join('، '), skipped ? 'err' : 'info');
  renderMain(); renderChrome();
}

/* ============ قراءة محتوى ملف (من التغييرات المعلّقة أو من GitHub) ============ */
async function loadFileContent(path) {
  const c = S.pending.get(path);
  if (c && c.op === 'put') {
    if (c.text != null) return { text: c.text, bytes: new TextEncoder().encode(c.text), size: c.size ?? c.text.length, pending: true };
    if (c.local) { const bytes = b64ToBytes(await nativeReadB64(c.local)); return { text: looksText(bytes) && bytes.length < 2e6 ? bytesToText(bytes) : null, bytes, size: bytes.length, pending: true }; }
    if (c.b64) { const bytes = b64ToBytes(c.b64); return { text: looksText(bytes) ? bytesToText(bytes) : null, bytes, size: bytes.length, pending: true }; }
    if (c.sha) return getBlob(c.sha);
  }
  const b = baseEntry(path);
  if (!b) throw new Error('الملف مش موجود');
  return getBlob(b.sha);
}
async function downloadPath(path) {
  try { const c = await busy('بنزّل…', () => loadFileContent(path)); downloadBytes(basename(path), c.bytes); }
  catch (e) { toast(e.message, 'err'); }
}

/* ============ عارض الملف والمحرر ============ */
function openFile(path) { S.fileView = { path, mode: 'view' }; renderMain(); }
function closeFile() { S.fileView = null; renderMain(); }

function viewFile() {
  const fv = S.fileView;
  const root = h('div', { class: 'fileview' });
  const entry = effEntry(fv.path);
  const status = S.pending.get(fv.path) ? (S.pending.get(fv.path).isNew ? 'new' : (S.pending.get(fv.path).from ? 'move' : 'mod')) : null;
  const head = h('div', { class: 'fv-head' },
    h('button', { class: 'btn small ghost', onclick: () => { if (fv.mode === 'edit' && editorDirty() && !ask('فيه تعديلات مش محفوظة. تخرج من غير حفظ؟')) return; S.path = dirname(fv.path); closeFile(); } }, ico('chevR', 15), 'رجوع'),
    h('div', { class: 'fv-path', dir: 'ltr' }, fv.path), status ? h('span', { class: 'badge ' + status }, STATUS_LABEL[status]) : null,
    h('span', { class: 'grow' }));
  root.append(head);
  const body = h('div', { class: 'fv-body' });
  root.append(body);

  if (fv.mode === 'edit') { buildEditor(head, body); return root; }
  const actions = h('div', { class: 'fv-actions' });
  head.append(actions);
  body.append(h('div', { class: 'loading-box' }, h('span', { class: 'spin' }), 'بحمّل الملف…'));
  if (!entry) { body.innerHTML = ''; body.append(h('div', { class: 'empty-note' }, 'الملف ده مش موجود (ممكن يكون اتحذف).')); return root; }
  loadFileContent(fv.path).then(c => {
    if (S.fileView !== fv) return;
    body.innerHTML = '';
    const isMd = isMarkdown(fv.path);
    const mdBtn = isMd && c.text != null ? h('button', { class: 'btn small', onclick: () => { fv.raw = !fv.raw; renderMain(); } }, ico('eye', 15), fv.raw ? 'عرض منسّق' : 'عرض الكود') : null;
    actions.append(mdBtn,
      c.text != null && canPush() ? h('button', { class: 'btn small primary', onclick: () => { S.fileView = { path: fv.path, mode: 'edit', original: c.text, text: c.text, isNew: false }; renderMain(); } }, ico('edit', 15), 'تعديل') : null,
      h('button', { class: 'btn small', onclick: () => openFileHistory(fv.path) }, ico('clock', 15), 'التاريخ'),
      h('button', { class: 'btn small', onclick: () => downloadPath(fv.path) }, ico('download', 15), 'تحميل'),
      h('button', { class: 'btn small', onclick: () => copyText(`${S.repo.html_url}/blob/${S.branch}/${fv.path}`) }, ico('external', 15), 'نسخ الرابط'),
      c.text != null ? h('button', { class: 'btn small', onclick: () => copyText(c.text) }, ico('copy', 15), 'نسخ') : null,
      canPush() ? h('button', { class: 'btn small', onclick: () => doMove({ path: fv.path, name: basename(fv.path), type: 'file' }) }, ico('rename', 15), 'نقل') : null,
      canPush() ? h('button', { class: 'btn small danger', onclick: async () => { await doDeleteEntry({ path: fv.path, name: basename(fv.path), type: 'file' }); if (!effEntry(fv.path)) { S.path = dirname(fv.path); closeFile(); } } }, ico('trash', 15), 'حذف') : null);
    if (isImage(fv.path)) {
      const ext = extOf(fv.path);
      const mime = ext === 'svg' ? 'image/svg+xml' : 'image/' + (ext === 'jpg' ? 'jpeg' : ext);
      const url = URL.createObjectURL(new Blob([c.bytes], { type: mime }));
      body.append(h('div', { class: 'imgview' }, h('img', { src: url, alt: basename(fv.path) }), h('div', { class: 'hint' }, fmtSize(c.size))));
    } else if (c.text != null) {
      if (isMd && !fv.raw) body.append(h('div', { class: 'md card', dir: 'auto', html: mdToHtml(c.text, { repo: R(), ref: S.branch, dir: dirname(fv.path) }) }));
      else body.append(codeView(c.text));
    } else {
      body.append(h('div', { class: 'empty-note' }, h('p', null, 'ملف ثنائي (مش نص)، مقدرش أعرضه.'), h('p', { class: 'hint' }, fmtSize(c.size))));
    }
  }).catch(e => { body.innerHTML = ''; body.append(h('div', { class: 'banner err' }, ico('alert', 16), e.message)); });
  return root;
}
function codeView(text) {
  const lines = text.split('\n');
  const MAXL = 4000;
  const shown = lines.slice(0, MAXL);
  const nums = shown.map((_, i) => i + 1).join('\n');
  const wrap = h('div', { class: 'code', dir: 'ltr' },
    h('pre', { class: 'ln' }, nums),
    h('pre', { class: 'src' }, h('code', null, shown.join('\n'))));
  if (lines.length > MAXL) wrap.append(h('div', { class: 'diff-note' }, `… اتعرض أول ${MAXL} سطر من ${lines.length}. حمّل الملف عشان تشوفه كله.`));
  return wrap;
}
async function openFileHistory(path) {
  const body = h('div', { class: 'hist' }, h('div', { class: 'loading-box' }, h('span', { class: 'spin' }), 'بحمّل التاريخ…'));
  openModal({ title: 'تاريخ الملف', body, wide: true, actions: [{ label: 'إغلاق', kind: 'ghost' }] });
  try {
    const list = await gh('GET', rp(`/commits?sha=${encodeURIComponent(S.branch)}&path=${encodeURIComponent(path)}&per_page=30`));
    body.innerHTML = '';
    if (!list.length) body.append(h('div', { class: 'empty-note' }, 'مفيش تاريخ لسه (الملف جديد).'));
    list.forEach(c => body.append(h('button', { class: 'hist-row', onclick: () => { $$('.overlay').forEach(o => o.remove()); openCommit(c.sha); } },
      h('span', { class: 'hm', dir: 'auto' }, firstLine(c.commit.message)),
      h('span', { class: 'hmeta' }, (c.commit.author?.name || '') + ' • ' + timeAgo(c.commit.author?.date) + ' • ', h('code', null, shortSha(c.sha))))));
  } catch (e) { body.innerHTML = ''; body.append(h('div', { class: 'banner err' }, e.message)); }
}

/* المحرر */
let editorEl = null;
const editorDirty = () => !!(editorEl && S.fileView && S.fileView.mode === 'edit' && editorEl.value !== S.fileView.original);
function buildEditor(head, body) {
  const fv = S.fileView;
  const ta = h('textarea', { class: 'editor', spellcheck: 'false', dir: 'auto', wrap: 'off' }, fv.text ?? '');
  editorEl = ta;
  const info = h('span', { class: 'hint' }, '');
  const upd = () => { fv.text = ta.value; const n = ta.value.split('\n').length; info.textContent = `${n} سطر • ${fmtSize(new TextEncoder().encode(ta.value).length)}` + (editorDirty() ? ' • فيه تعديلات' : ''); };
  ta.addEventListener('input', upd);
  ta.addEventListener('keydown', e => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const s = ta.selectionStart, en = ta.selectionEnd;
      ta.setRangeText('  ', s, en, 'end'); upd();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(false); }
  });
  const save = (thenCommit) => {
    const text = ta.value;
    const base = baseEntry(fv.path);
    if (!fv.isNew && text === fv.original && !S.pending.has(fv.path)) { toast('مفيش تغيير يتحفظ', 'info'); return; }
    if (!fv.isNew && base && text === fv.original && S.pending.get(fv.path)?.op === 'put' && S.pending.get(fv.path).text === text) { /* نفس المعلّق */ }
    stagePut(fv.path, { text, size: new TextEncoder().encode(text).length });
    fv.original = text;
    toast('اتحفظ في التغييرات. لسه ما اتعملش Commit.', 'info');
    renderChrome();
    if (thenCommit) { S.fileView = null; setTab('changes'); } else { S.fileView = { path: fv.path, mode: 'view' }; renderMain(); }
  };
  head.append(info,
    h('button', { class: 'btn small ghost', onclick: () => { if (editorDirty() && !ask('فيه تعديلات مش محفوظة. تلغيها؟')) return; if (fv.isNew) { S.path = dirname(fv.path); closeFile(); } else { S.fileView = { path: fv.path, mode: 'view' }; renderMain(); } } }, 'إلغاء'),
    h('button', { class: 'btn small', onclick: () => save(false) }, ico('check', 15), 'حفظ (Ctrl+S)'),
    h('button', { class: 'btn small primary', onclick: () => save(true) }, ico('arrowUp', 15), 'حفظ وروح للـ Commit'));
  body.append(ta);
  upd();
  setTimeout(() => ta.focus(), 30);
}

function viewEmptyRepo() {
  return h('div', { class: 'empty-repo' },
    h('div', { class: 'big-ico' }, ico('commit', 40)),
    h('h3', null, 'الـ repo ده فاضي'),
    h('p', null, 'لسه مفيهوش أي commit. ضيف أول ملف، وبعد أول Commit هيظهر المسار هنا.'),
    canPush() ? h('div', { class: 'row' },
      h('button', { class: 'btn primary', onclick: async () => { setTab('files'); await doNewFile(); } }, ico('filePlus', 16), 'ملف جديد'),
      h('button', { class: 'btn', onclick: doUpload }, ico('upload', 16), 'ارفع ملفات')) : null);
}
