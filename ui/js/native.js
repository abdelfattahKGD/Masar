'use strict';
/* جسر النسخة Native (Tauri). في المتصفح العادي كل حاجة هنا بتتجاهل نفسها.
   - اختيار فولدر حقيقي من النظام + مسح بـ Rust (.gitignore، المخفي، .git...)
   - الملفات بتفضل على الديسك وبتتقرأ وقت الرفع بس (مش في الذاكرة ولا في IndexedDB)
   - رفع الـ blobs بالتوازي مع إعادة محاولة، وأي ملف اترفع بيتحفظ الـ sha بتاعه (استئناف لو فشل) */

const NATIVE = !!(window.__TAURI__ && window.__TAURI__.core);
const nativeInvoke = (cmd, args) => window.__TAURI__.core.invoke(cmd, args);
const webUploadFolder = window.doUploadFolder; // الطريقة العادية (المتصفح) كبديل
const nativeReadB64 = abs => nativeInvoke('read_local_file', { abs });

Object.assign(EN_DICT, {
  'اختار المجلد': 'Choose folder',
  'اتخطّى (أكبر من 50MB)': 'skipped (over 50MB)',
});

async function nativeUploadLocal(changes, say) {
  const todo = changes.filter(c => c.op === 'put' && c.local && !c.sha);
  if (!todo.length) return;
  if (!NATIVE) throw new Error('الملفات المحلية متاحة في نسخة سطح المكتب/الموبايل بس.');
  const CONC = 6;
  let next = 0, done = 0, failure = null;
  const worker = async () => {
    while (!failure) {
      const i = next++;
      if (i >= todo.length) return;
      const c = todo[i];
      try {
        c.sha = await nativeInvoke('upload_local_blob', { token: S.token, repo: R(), abs: c.local });
        say(`برفع الملفات (${++done}/${todo.length})…`);
      } catch (e) { failure = new Error(`${c.path}: ${e}`); }
    }
  };
  try { await Promise.all(Array.from({ length: Math.min(CONC, todo.length) }, worker)); }
  finally { savePending(); } // اللي اترفع فعلًا يفضل متسجل، والمحاولة الجاية تكمّل من عنده
  if (failure) throw failure;
}

/* ---------- مقارنة الفولدر بالـ repo (زي git status) ---------- */

/* دوال صافية (من غير DOM) علشان تتختبر لوحدها */
function syncRows(list, dir, baseOf) {
  return list.map(it => { const full = joinPath(dir, it.path); return { it, full, base: baseOf(full) }; });
}
function classifySync(rows, hashes, treeMap, root, isDeleted) {
  const news = [], mods = [], same = [];
  let k = 0;
  for (const r of rows) {
    if (!r.base) { news.push(r); continue; }
    const sha = hashes[k++];
    (sha && sha === r.base.sha ? same : mods).push(r);
  }
  const local = new Set(rows.map(r => r.full));
  const pre = root ? root + '/' : '';
  const gone = [];
  for (const [p, e] of treeMap) {
    if (e.type === 'blob' && p.startsWith(pre) && !local.has(p) && !isDeleted(p)) gone.push(p);
  }
  return { news, mods, same, gone };
}

function syncSection(title, badge, rows, labelOf, sizeOf, checked) {
  const LIMIT = 300;
  const master = h('input', { type: 'checkbox', checked });
  const boxes = [];
  const list = h('div', { style: { maxHeight: '200px', overflow: 'auto', margin: '4px 0 10px' } });
  rows.slice(0, LIMIT).forEach(r => {
    const cb = h('input', { type: 'checkbox', checked });
    boxes.push({ cb, r });
    list.append(h('label', { dir: 'ltr', style: { display: 'flex', gap: '8px', alignItems: 'center', padding: '2px 0' } },
      cb, h('code', null, labelOf(r)), sizeOf ? h('small', { class: 'hint' }, fmtSize(sizeOf(r))) : null));
  });
  if (rows.length > LIMIT) list.append(h('div', { class: 'hint' }, `… +${rows.length - LIMIT}`));
  master.addEventListener('change', () => boxes.forEach(b => { b.cb.checked = master.checked; }));
  const el = h('div', null,
    h('label', { style: { display: 'flex', gap: '8px', alignItems: 'center' } }, master, h('span', { class: 'badge ' + badge }, title), h('b', null, String(rows.length))),
    list);
  const picked = () => [...boxes.filter(b => b.cb.checked).map(b => b.r), ...(master.checked ? rows.slice(LIMIT) : [])];
  return { el, picked };
}

function syncReview({ news, mods, same, gone }) {
  return new Promise(resolve => {
    let settled = false;
    const body = h('div');
    body.append(h('p', null, `${same.length} ملف مطابق للي على GitHub (هيتخطّى)`));
    const secs = [];
    if (news.length) secs.push(['news', syncSection('جديد', 'new', news, r => r.full, r => r.it.file.size, true)]);
    if (mods.length) secs.push(['mods', syncSection('معدّل', 'mod', mods, r => r.full, r => r.it.file.size, true)]);
    if (gone.length) {
      secs.push(['gone', syncSection('مش موجود في الفولدر', 'del', gone, p => p, null, false)]);
      body.append(h('p', { class: 'hint' }, 'الملفات دي موجودة على GitHub ومش في الفولدر اللي اخترته. مش هتتحذف إلا لو علّمت عليها.'));
    }
    secs.forEach(([, s]) => body.append(s.el));
    const m = openModal({
      title: 'التغييرات في الفولدر', body, wide: true,
      onClose: () => { if (!settled) { settled = true; resolve(null); } },
      actions: [
        { label: 'إلغاء', kind: 'ghost' },
        { label: 'جهّز التغييرات', kind: 'primary', onClick: () => {
          settled = true;
          const out = { news: [], mods: [], gone: [] };
          secs.forEach(([k, s]) => { out[k] = s.picked(); });
          resolve(out);
        } },
      ],
    });
    return m;
  });
}

async function nativeUploadFolder() {
  if (!needPush()) return;
  let res;
  try { res = await nativeInvoke('pick_and_scan_folder', {}); }
  catch (e) { if (String(e) === 'UNSUPPORTED') return webUploadFolder(); throw e; }
  if (!res) return;
  const items = res.files.map(f => ({ file: { size: f.size }, path: f.path, local: f.abs }));
  if (!items.length) { toast('مجلد فاضي أو كله ملفات مستثناة.', 'err'); return; }
  const list = await previewUploads(items, S.path);
  if (!list) return;

  // قارن بالمحتوى الحالي على GitHub
  const rows = syncRows(list, S.path, baseEntry);
  const hashable = rows.filter(r => r.base);
  const hashes = hashable.length
    ? await busy('بقارن الملفات…', () => nativeInvoke('hash_local_files', { abs: hashable.map(r => r.it.local) }))
    : [];
  const cls = classifySync(rows, hashes, S.tree.map, list.root ?? S.path, p => S.pending.get(p)?.op === 'del');

  // ملف مطابق وكان متجهّز قبل كده من الجهاز: شيله من التغييرات المعلّقة
  for (const r of cls.same) { const c = S.pending.get(r.full); if (c && c.local) unstage(r.full); }

  if (!cls.news.length && !cls.mods.length && !cls.gone.length) {
    toast('مفيش تغييرات: الفولدر مطابق للي على GitHub ✓', 'ok');
    renderMain(); renderChrome();
    return;
  }
  const pick = await syncReview(cls);
  if (!pick) return;
  for (const r of [...pick.news, ...pick.mods]) stagePut(r.full, { local: r.it.local, size: r.it.file.size });
  for (const p of pick.gone) stageDel(p);

  const parts = [];
  if (pick.news.length) parts.push(`${pick.news.length} جديد`);
  if (pick.mods.length) parts.push(`${pick.mods.length} اتعدّل`);
  if (pick.gone.length) parts.push(`${pick.gone.length} هيتحذف`);
  if (res.too_large.length) parts.push(`${res.too_large.length} اتخطّى (أكبر من 50MB)`);
  toast(parts.length ? 'اتجهّز: ' + parts.join('، ') : 'مفيش حاجة اتجهّزت', res.too_large.length ? 'err' : 'info');
  renderMain(); renderChrome();
}

if (NATIVE) window.doUploadFolder = nativeUploadFolder;
