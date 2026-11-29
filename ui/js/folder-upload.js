'use strict';
/* رفع مجلدات كاملة (إضافة منفصلة): زرار اختيار مجلد + معاينة قبل التجهيز.
   بيحافظ على الهيكل والمجلدات المخفية (زي .github) ويستثني .git وملفات النظام. */

Object.assign(EN_DICT, {
  'مجلد ↑': 'Folder ↑',
  'رفع مجلد كامل': 'Upload a whole folder',
  'رفع مجلد': 'Upload folder',
  'ارفع مجلد': 'Upload folder',
  'مكان الرفع': 'Upload destination',
  'محتويات المجلد مباشرة هنا': 'Folder contents directly here',
  'استبعد node_modules': 'Exclude node_modules',
  'جهّز الرفع': 'Stage upload',
  'مجلد فاضي أو كله ملفات مستثناة.': 'The folder is empty or all files were excluded.',
  'معاينة الرفع': 'Upload preview',
  'مخفي': 'hidden',
  'هيستبدل ملفات موجودة': 'will replace existing files',
  'ملفات النظام و .git بتتستثنى دايمًا.': 'System files and .git are always excluded.',
});
PATTERNS.push(
  [/^جوه مجلد (.+)$/, m => `Inside folder ${m[1]}`],
  [/^(\d+) ملف • (.+)$/, m => `${plural(m[1], 'file', 'files')} • ${m[2]}`],
  [/^(\d+) ملف هيستبدل ملفات موجودة$/, m => `${plural(m[1], 'file', 'files')} will replace existing files`],
  [/^الوجهة: (.+)$/, m => `Destination: ${m[1]}`],
);

const JUNK_FILES = new Set(['.DS_Store', 'Thumbs.db', 'desktop.ini']);
const isJunk = p => p.split('/').some(s => s === '.git') || JUNK_FILES.has(p.split('/').pop());
const hasNM = p => p.split('/').includes('node_modules');

function doUploadFolder() {
  if (!needPush()) return;
  const input = $('#folderPick');
  input.value = '';
  input.onchange = async () => {
    const items = [...input.files].map(f => ({ file: f, path: f.webkitRelativePath || f.name }));
    if (items.length) await stageUploads(items, S.path);
  };
  input.click();
}

/* بتتنده من stageUploads. بترجّع الملفات النهائية (أو null لو لغى). الملفات المفردة بتعدّي زي ما هي. */
async function previewUploads(items, dir) {
  if (!items.some(i => i.path.includes('/'))) return items;
  let list = items.filter(i => !isJunk(i.path));
  const nmCount = list.filter(i => hasNM(i.path)).length;
  const tops = new Set(list.map(i => i.path.split('/')[0]));
  const single = tops.size === 1 && list.every(i => i.path.includes('/')) ? [...tops][0] : null;

  const sizeOf = l => l.reduce((a, i) => a + i.file.size, 0);
  const groups = new Map();
  for (const i of list) { const t = i.path.includes('/') ? i.path.split('/').slice(0, single ? 2 : 1).join('/') : i.path; groups.set(t, (groups.get(t) || 0) + 1); }
  const rows = [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(0, 14)
    .map(([n, c]) => `<li dir="ltr"><code>${esc(n)}</code>${n.split('/').pop().startsWith('.') ? ' <small>(' + T('مخفي') + ')</small>' : ''} <small>— ${c}</small></li>`).join('');
  const more = groups.size > 14 ? `<li>… +${groups.size - 14}</li>` : '';
  const intro = `<p>${T(`${list.length} ملف • ${fmtSize(sizeOf(list))}`)}</p><ul class="hint" style="margin:6px 0;padding-inline-start:18px">${rows}${more}</ul><p class="hint">${T('ملفات النظام و .git بتتستثنى دايمًا.')}</p>`;

  const fields = [];
  if (single) fields.push({ name: 'where', type: 'select', label: T('مكان الرفع'), value: 'flat',
    options: [{ v: 'flat', l: T('محتويات المجلد مباشرة هنا') + (dir ? ' (' + dir + '/)' : '') }, { v: 'keep', l: T(`جوه مجلد ${single}`) }] });
  if (nmCount) fields.push({ name: 'nm', type: 'checkbox', label: T('استبعد node_modules') + ` (${nmCount})`, value: true });

  const v = await formBox({ title: T('معاينة الرفع'), intro, fields, okLabel: T('جهّز الرفع'), wide: false });
  if (!v) return null;
  if (nmCount && v.nm) list = list.filter(i => !hasNM(i.path));
  if (single && v.where === 'flat') list = list.map(i => ({ file: i.file, path: i.path.slice(single.length + 1), local: i.local }));
  if (!list.length) { toast('مجلد فاضي أو كله ملفات مستثناة.', 'err'); return null; }
  list.root = (single && v.where !== 'flat') ? joinPath(dir, single) : dir; // جذر الفولدر المرفوع (لاكتشاف الملفات المحذوفة)
  return list;
}
