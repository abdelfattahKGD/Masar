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
  let added = 0, replaced = 0;
  for (const it of list) {
    const full = joinPath(S.path, it.path);
    const existed = !!effEntry(full);
    stagePut(full, { local: it.local, size: it.file.size });
    existed ? replaced++ : added++;
  }
  const parts = [];
  if (added) parts.push(`${added} جديد`);
  if (replaced) parts.push(`${replaced} اتبدّل`);
  if (res.too_large.length) parts.push(`${res.too_large.length} اتخطّى (أكبر من 50MB)`);
  toast('اتجهّز: ' + parts.join('، '), res.too_large.length ? 'err' : 'info');
  renderMain(); renderChrome();
}

if (NATIVE) window.doUploadFolder = nativeUploadFolder;
