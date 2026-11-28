'use strict';
/* ============ اللغة / Language ============ */
let LANG = (() => {
  try { const p = JSON.parse(localStorage.getItem('masar.prefs') || '{}'); if (p.lang === 'ar' || p.lang === 'en') return p.lang; } catch { /* ignore */ }
  return (navigator.language || 'ar').toLowerCase().startsWith('ar') ? 'ar' : 'en';
})();
const LOC = () => (LANG === 'ar' ? 'ar-EG' : 'en-US');
const AR_RE = /[\u0600-\u06FF]/;
const plural = (n, one, many) => `${n} ${+n === 1 ? one : many}`;

/* أنماط للنصوص اللي فيها متغيّرات: [regex, دالة التحويل] */
const PATTERNS = [
  [/^هيتعمل من النسخة (<code dir="ltr">.*?<\/code>)(?: — (.*))?\.$/s, m => `It will be created from version ${m[1]}${m[2] ? ' — ' + m[2] : ''}.`],
  [/^اتعمل الفرع (.+)$/, m => `Branch created: ${m[1]}`],
  [/^متأكد إنك عايز تحذف الفرع "(.+)" من GitHub؟$/, m => `Are you sure you want to delete branch "${m[1]}" from GitHub?`],
  [/^الاسم الجديد لـ (.+)$/, m => `New name for ${m[1]}`],
  [/^هتخلّي "(.+)" هو الفرع الأساسي للـ repo\. \(محتاج صلاحية Admin\)$/, m => `You're making "${m[1]}" the repo's default branch. (Needs Admin permission)`],
  [/^برفع الملفات \((\d+)\/(\d+)\)…$/, m => `Uploading files (${m[1]}/${m[2]})…`],
  [/^هتدمج "(.+)" جوه "(.+)"\. العملية بتتسجل في GitHub فورًا\.$/, m => `You're merging "${m[1]}" into "${m[2]}". It's recorded on GitHub immediately.`],
  [/^"(.+)" فيه كل تغييرات "(.+)" بالفعل\. مفيش حاجة تتدمج\.$/, m => `"${m[1]}" already contains all changes of "${m[2]}". Nothing to merge.`],
  [/^تم دمج "(.+)" في "(.+)" ✓$/, m => `Merged "${m[1]}" into "${m[2]}" ✓`],
  [/^فيه (\d+) ملف اتعدّل في الفرعين\. (?:و(\d+) ملف هيتدمج لوحده\. )?اختار لكل ملف النسخة اللي تفضل، أو عدّلها بإيدك\.$/, m => `${plural(m[1], 'file was', 'files were')} changed in both branches. ${m[2] ? plural(m[2], 'file', 'files') + ' will merge automatically. ' : ''}Pick the version you prefer for each file, or edit it yourself.`],
  [/^نسخة (.+?)( \(محذوف\))?$/, m => `${m[1]} version${m[2] ? ' (deleted)' : ''}`],
  [/^حل التعارض: (.+) ← (.+)$/, m => `Resolve conflict: ${m[1]} ← ${m[2]}`],
  [/^الملف (.+) لسه فيه علامات تعارض\. تكمّل برضه؟$/, m => `The file ${m[1]} still has conflict markers. Continue anyway?`],
  [/^هتعمل نسخة خاصة بيك من (.+) على حسابك\. تقدر تعدّل فيها براحتك وبعدها تبعت Pull Request للأصل\.$/, m => `You'll create your own copy of ${m[1]} on your account. You can edit it freely and then send a Pull Request to the original.`],
  [/^GitHub بيجهّز النسخة… \((\d+)\)$/, m => `GitHub is preparing the copy… (${m[1]})`],
  [/^اتعمل الـ Fork: (.+)$/, m => `Fork created: ${m[1]}`],
  [/^اتعمل الـ PR #(\d+)$/, m => `PR #${m[1]} created`],
  [/^(\d+) commit • (\d+) ملف • $/, m => `${plural(m[1], 'commit', 'commits')} • ${plural(m[2], 'file', 'files')} • `],
  [/^هتدمج PR #(\d+) في (.+)\.$/, m => `You're merging PR #${m[1]} into ${m[2]}.`],
  [/^الملفات \((\d+)\)$/, m => `Files (${m[1]})`],
  [/^هنعمل commit جديد على "(.+)" شكل المشروع فيه زي ما كان عند (\w+)\. التاريخ القديم كله بيفضل محفوظ ومفيش حاجة بتتمسح\.( \(تنبيه: عندك تغييرات مجهّزة لسه، وهتفضل زي ما هي\.\))?$/, m => `We'll create a new commit on "${m[1]}" where the project looks as it did at ${m[2]}. All old history stays saved and nothing is deleted.${m[3] ? " (Note: you still have staged changes; they'll stay as they are.)" : ''}`],
  [/^<p>هتحذف <b dir="ltr">(.*?)<\/b> بكل ملفاته وتاريخه\. <b>مفيش رجوع من العملية دي\.<\/b><\/p><p class="hint">محتاج صلاحية Admin، وتوكن فيه صلاحية <code>delete_repo<\/code>\.<\/p>$/s, m => `<p>You're deleting <b dir="ltr">${m[1]}</b> with all its files and history. <b>This cannot be undone.</b></p><p class="hint">Needs Admin permission and a token with the <code>delete_repo</code> scope.</p>`],
  [/^هتمسح (\d+) تغيير مجهّز ومش هتتنفّذ على GitHub\.$/, m => `You're discarding ${plural(m[1], 'staged change', 'staged changes')}; they won't be applied to GitHub.`],
  [/^<div class="dl skip"><span class="n"><\/span><span class="n"><\/span><span class="c">… (\d+) سطر متشابه …<\/span><\/div>$/, m => `<div class="dl skip"><span class="n"></span><span class="n"></span><span class="c">… ${m[1]} identical lines …</span></div>`],
  [/^هتحذف "(.+)" من كل الـ issues\.$/, m => `You're deleting "${m[1]}" from all issues.`],
  [/^اتعمل Issue #(\d+)$/, m => `Issue #${m[1]} created`],
  [/^هتحذف الـ tag "(.+)" من GitHub\. الـ commits نفسها مش هتتأثر\.$/, m => `You're deleting the tag "${m[1]}" from GitHub. The commits themselves are not affected.`],
  [/^هتحذف الـ release "(.+)"\. الـ tag نفسه بيفضل موجود\.$/s, m => `You're deleting the release "${m[1]}". The tag itself stays.`],
  [/^هتشيل (.+) من الـ repo\.$/, m => `You're removing ${m[1]} from the repo.`],
  [/^اتعمل (.+) • آخر تحديث (.+)$/, m => `Created ${m[1]} • Last updated ${m[2]}`],
  [/^(.+) متقدّم بـ $/, m => `${m[1]} is ahead by `],
  [/^ عن (.+) — (\d+) ملف متغيّر$/, m => ` relative to ${m[1]} — ${plural(m[2], 'file', 'files')} changed`],
  [/^(\d+) نتيجة$/, m => `${plural(m[1], 'result', 'results')}`],
  [/^هتحذف المجلد "(.+)" بكل اللي فيه \((\d+) ملف\)\. مش هيتنفّذ غير لما تعمل Commit، وتقدر تتراجع قبلها\.$/, m => `You're deleting the folder "${m[1]}" with everything in it (${plural(m[2], 'file', 'files')}). It only happens when you Commit, and you can undo before that.`],
  [/^هتحذف "(.+)"\. مش هيتنفّذ غير لما تعمل Commit، وتقدر تتراجع قبلها\.$/, m => `You're deleting "${m[1]}". It only happens when you Commit, and you can undo before that.`],
  [/^هيتعمل جوه (.+)\/ — تقدر تكتب مسار فرعي زي docs\/intro\.md$/, m => `It will be created inside ${m[1]}/ — you can type a sub-path like docs/intro.md`],
  [/^(\d+) جديد$/, m => `${m[1]} new`],
  [/^(\d+) اتبدّل$/, m => `${m[1]} replaced`],
  [/^(\d+) اتخطّى \(أكبر من 50MB\)$/, m => `${m[1]} skipped (larger than 50MB)`],
  [/^اتجهّز: (.+)$/s, m => 'Staged: ' + m[1].split('، ').map(T).join(', ')],
  [/^… اتعرض أول (\d+) سطر من (\d+)\. حمّل الملف عشان تشوفه كله\.$/, m => `… showing the first ${m[1]} of ${m[2]} lines. Download the file to see it all.`],
  [/^(\d+) سطر • (.+?)( • فيه تعديلات)?$/, m => `${plural(m[1], 'line', 'lines')} • ${m[2]}${m[3] ? ' • has edits' : ''}`],
  [/^(\d+) تغيير مجهّز$/, m => `${plural(m[1], 'staged change', 'staged changes')}`],
  [/^ — إنت متقدّم بـ (\d+) commit(?: ومتأخر بـ (\d+))?$/, m => ` — you are ahead by ${plural(m[1], 'commit', 'commits')}${m[2] ? ` and behind by ${m[2]}` : ''}`],
  [/^معروض أول (\d+) فرع بس\. تقدر تزوّد العدد من الإعدادات\.$/, m => `Showing only the first ${m[1]} branches. You can raise the number in Settings.`],
  [/^(\d+) commit معروض \(آخر (\d+) لكل فرع\)\. اضغط على أي نقطة تشوف التفاصيل\.$/, m => `${plural(m[1], 'commit', 'commits')} shown (last ${m[2]} per branch). Click any dot to see details.`],
  [/^(\d+) تغيير$/, m => `${plural(m[1], 'change', 'changes')}`],
  [/^اتعمل Commit على الفرع الجديد (.+) ✓$/, m => `Committed to the new branch ${m[1]} ✓`],
  [/^الـ commit اتبعت على الفرع "(.+)"\. تحب تعمل Pull Request منه دلوقتي؟$/, m => `The commit was pushed to branch "${m[1]}". Create a Pull Request from it now?`],
  [/^Commit و Push \((\d+)\)$/, m => `Commit & Push (${m[1]})`],
  [/^ملف ثنائي \((.+)\)\.$/, m => `Binary file (${m[1]}).`],
  [/^أهلًا (.+) 👋$/, m => `Welcome ${m[1]} 👋`],
  [/^أهلًا (.+)$/, m => `Welcome ${m[1]}`],
  [/^طلبات GitHub المتاحة: (.+) من (.+) — بتتجدد (.+)$/, m => `GitHub requests available: ${m[1]} of ${m[2]} — resets at ${m[3]}`],
  [/^وصلت للحد الأقصى من طلبات GitHub\.(?: بيتجدد الساعة (.+))?$/, m => `You've hit GitHub's request limit.${m[1] ? ' It resets at ' + m[1] : ''}`],
  [/^مفيش صلاحية للعملية دي\. راجع صلاحيات التوكن\. \((.*)\)$/s, m => `You don't have permission for this action. Check your token permissions. (${m[1]})`],
  [/^مش موجود، أو التوكن مالوش صلاحية عليه\. \((.*)\)$/s, m => `Not found, or the token has no access to it. (${m[1]})`],
  [/^بيانات مش مقبولة(.*)$/s, m => 'Invalid data' + m[1]],
  [/^حصل خطأ من GitHub(.*) \((\d+)\)$/s, m => `GitHub returned an error${m[1]} (${m[2]})`],
  [/^الملف مش موجود: (.+)$/, m => `File not found: ${m[1]}`],
  [/^فيه ملف بنفس الاسم في الوجهة: (.+)$/, m => `A file with the same name exists in the destination: ${m[1]}`],
  [/^فيه ملف بنفس الاسم: (.+)$/, m => `A file with the same name exists: ${m[1]}`],
  [/^معرفتش أحمّل المسار: (.+)$/s, m => `Couldn't load the graph: ${m[1]}`],
  [/^اتعمل الـ tag (.+)$/, m => `Tag created: ${m[1]}`],
  [/^مسند لـ (.+)$/, m => `Assigned to ${m[1]}`],
  [/^الـ repos بتاعتي \((\d+)\)$/, m => `My repos (${m[1]})`],
  [/^آخر تحديث (.+)$/, m => `Last updated ${m[1]}`],
  [/^اتحدّث (.+)$/, m => `Updated ${m[1]}`],
  [/^"(.+)" مطلوب$/, m => `"${T(m[1])}" is required`],
  [/^(.+) \(نفس الـ repo\)$/, m => `${m[1]} (this repo)`],
  [/^(.+) \(الأصل\)$/, m => `${m[1]} (upstream)`],
];

function T(s) {
  if (LANG === 'ar' || typeof s !== 'string' || !AR_RE.test(s)) return s;
  const hit = EN_DICT[s];
  if (hit !== undefined) return hit;
  for (const [re, fn] of PATTERNS) { const m = s.match(re); if (m) return fn(m); }
  const t = s.trim();
  if (t !== s && EN_DICT[t] !== undefined) return s.replace(t, EN_DICT[t]);
  return s;
}
const ask = msg => confirm(T(msg));

function applyLang() {
  const root = document.documentElement;
  root.lang = LANG; root.dir = LANG === 'ar' ? 'rtl' : 'ltr';
  document.title = LANG === 'ar' ? 'مسار' : 'Masar';
  $$('[data-i18n-ph]').forEach(el => { el.placeholder = T(el.dataset.i18nPh); });
  $$('[data-i18n-title]').forEach(el => { el.title = T(el.dataset.i18nTitle); });
  const bl = $('#busy .busy-label'); if (bl) bl.textContent = T('استنى شوية…');
}
function setLang(l) {
  LANG = l; S.prefs.lang = l; savePrefs();
  applyLang();
  $$('.overlay').forEach(o => o.remove()); closePopovers();
  renderAll();
}
function toggleLang() { setLang(LANG === 'ar' ? 'en' : 'ar'); }
function applyZoom() { document.body.style.zoom = String((S.prefs.zoom || 100) / 100); }
