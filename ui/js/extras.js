'use strict';
/* ============ ميزات إضافية: Issues / Tags / Releases / Actions / إعدادات الـ repo ============ */
Object.assign(ICONS, {
  circleDot: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="1.5"/>',
  checkCircle: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>',
  xCircle: '<circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>',
  tag: '<path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/>',
  play: '<polygon points="5 3 19 12 5 21 5 3"/>',
  msg: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  pkg: '<line x1="16.5" y1="9.4" x2="7.5" y2="4.21"/><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.84 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/>',
  users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  bolt: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
});

/* صورة المستخدم مع بديل لو فشل التحميل */
function avatarEl(url, name, size = 22) {
  const letter = (name || '?').trim().charAt(0).toUpperCase() || '?';
  const fb = () => h('span', { class: 'av fb', style: { width: size + 'px', height: size + 'px', fontSize: Math.round(size * 0.5) + 'px' } }, letter);
  if (!url) return fb();
  const img = h('img', { class: 'av', src: url + (url.includes('?') ? '&' : '?') + 's=' + size * 2, alt: name || '', style: { width: size + 'px', height: size + 'px' } });
  img.addEventListener('error', () => img.replaceWith(fb()));
  return img;
}
const labChip = l => h('span', { class: 'lab', style: { '--lc': '#' + (l.color || '888888') }, title: l.description || '' }, l.name);
function resetExtras() { S.issues = null; S.labels = null; S.tags = null; S.releases = null; S.runs = null; S.workflows = null; }
const needRepo = () => !!S.repo;

/* ====================== Labels ====================== */
async function loadLabels() {
  if (S.labels) return S.labels;
  try { S.labels = await ghAll(rp('/labels'), 3); } catch { S.labels = []; }
  return S.labels;
}
async function doManageLabels() {
  if (!needRepo()) return;
  await loadLabels();
  const list = h('div', { class: 'lab-list' });
  const name = h('input', { class: 'input small', placeholder: 'اسم الـ label', dir: 'auto' });
  const color = h('input', { type: 'color', value: '#4cc2ff', class: 'colorpick' });
  const desc = h('input', { class: 'input small', placeholder: 'وصف (اختياري)', dir: 'auto' });
  const fill = () => {
    list.innerHTML = '';
    if (!S.labels.length) list.append(h('div', { class: 'hint pad' }, 'مفيش labels لسه.'));
    S.labels.forEach(l => list.append(h('div', { class: 'lab-row' }, labChip(l), h('span', { class: 'hint grow', dir: 'auto' }, l.description || ''),
      canPush() ? h('button', { class: 'icon-btn danger', title: 'حذف', onclick: async () => {
        if (!await confirmBox({ title: 'حذف label', message: `هتحذف "${l.name}" من كل الـ issues.`, okLabel: 'احذف', danger: true })) return;
        try { await gh('DELETE', rp('/labels/' + encodeURIComponent(l.name))); S.labels = S.labels.filter(x => x.name !== l.name); fill(); } catch (e) { toast(e.message, 'err'); }
      } }, ico('trash', 15)) : null)));
  };
  fill();
  const body = h('div', null, list, canPush() ? h('div', { class: 'lab-new' }, h('h5', { class: 'sec' }, 'label جديد'), h('div', { class: 'row' }, name, color, desc,
    h('button', { class: 'btn small primary', onclick: async () => {
      if (!name.value.trim()) { toast('اكتب اسم', 'err'); return; }
      try { const l = await gh('POST', rp('/labels'), { name: name.value.trim(), color: color.value.slice(1), description: desc.value.trim() }); S.labels.push(l); name.value = ''; desc.value = ''; fill(); } catch (e) { toast(e.message, 'err'); }
    } }, ico('plus', 14), 'أضف'))) : null);
  openModal({ title: 'Labels', body, wide: true, actions: [{ label: 'تمام', kind: 'primary' }] });
}
function labelPicker(selected) {
  const set = new Set(selected);
  const box = h('div', { class: 'lab-pick' });
  (S.labels || []).forEach(l => {
    const b = h('button', { type: 'button', class: 'lab-opt' + (set.has(l.name) ? ' on' : ''), style: { '--lc': '#' + l.color }, onclick: () => { set.has(l.name) ? set.delete(l.name) : set.add(l.name); b.classList.toggle('on'); } }, l.name);
    box.append(b);
  });
  if (!(S.labels || []).length) box.append(h('span', { class: 'hint' }, 'مفيش labels في الـ repo ده.'));
  return { el: box, get: () => [...set] };
}

/* ====================== Issues ====================== */
async function loadIssues() {
  if (!S.repo) return;
  try {
    const r = await gh('GET', rp(`/issues?state=${S.issueState || 'open'}&per_page=60&sort=updated&direction=desc`));
    S.issues = r.filter(i => !i.pull_request);
  } catch (e) { S.issues = e.status === 410 ? 'disabled' : []; if (e.status !== 410) toast(e.message, 'err'); }
  if (S.tab === 'issues') renderMain();
}
function viewIssues() {
  const root = h('div', { class: 'prs' });
  const seg = (k, l) => h('button', { class: 'seg' + ((S.issueState || 'open') === k ? ' on' : ''), onclick: () => { S.issueState = k; S.issues = null; renderMain(); loadIssues(); } }, l);
  const q = h('input', { class: 'input small', placeholder: 'فلتر بالعنوان…', type: 'search', value: S.issueQ || '', dir: 'auto', oninput: e => { S.issueQ = e.target.value; apply(); } });
  root.append(h('div', { class: 'g-toolbar' }, h('div', { class: 'segs' }, seg('open', 'مفتوحة'), seg('closed', 'مقفولة'), seg('all', 'الكل')), q, h('span', { class: 'grow' }),
    h('button', { class: 'btn small', onclick: doManageLabels }, ico('tag', 14), 'Labels'),
    h('button', { class: 'btn small primary', onclick: () => doNewIssue() }, ico('plus', 14), 'Issue جديد')));
  if (S.issues === null) { loadIssues(); loadLabels(); root.append(h('div', { class: 'loading-box big' }, h('span', { class: 'spin' }), 'بجيب الـ issues…')); return root; }
  if (S.issues === 'disabled') { root.append(h('div', { class: 'empty-repo' }, h('div', { class: 'big-ico' }, ico('circleDot', 36)), h('h3', null, 'الـ Issues مقفولة للـ repo ده'), h('p', null, 'تقدر تفعّلها من إعدادات الـ repo.'), S.repo.permissions?.admin ? h('button', { class: 'btn', onclick: doRepoSettings }, ico('sliders', 15), 'إعدادات الـ repo') : null)); return root; }
  if (!S.issues.length) { root.append(h('div', { class: 'empty-repo' }, h('div', { class: 'big-ico' }, ico('circleDot', 36)), h('h3', null, 'مفيش issues هنا'), h('p', null, 'الـ Issue بيتابع مهمة أو مشكلة أو فكرة. اعمل واحد جديد من الزرار فوق.'))); return root; }
  const list = h('div');
  S.issues.forEach(is => {
    const closed = is.state === 'closed';
    list.append(h('button', { class: 'pr-row issue', 'data-t': (is.title || '').toLowerCase(), onclick: () => openIssue(is.number) },
      h('span', { class: 'i-state ' + (closed ? 'closed' : 'open') }, ico(closed ? 'checkCircle' : 'circleDot', 18)),
      h('span', { class: 'pr-main' },
        h('span', { class: 'pr-t', dir: 'auto' }, is.title, ...(is.labels || []).map(labChip)),
        h('span', { class: 'pr-m', dir: 'ltr' }, `#${is.number} • ${is.user.login} • `, h('span', { dir: 'rtl' }, timeAgo(is.updated_at)))),
      is.assignees?.length ? h('span', { class: 'avs' }, is.assignees.slice(0, 3).map(a => avatarEl(a.avatar_url, a.login, 22))) : null,
      is.comments ? h('span', { class: 'cm-n' }, ico('msg', 14), is.comments) : null));
  });
  root.append(list);
  function apply() { const t = (S.issueQ || '').toLowerCase(); $$('.pr-row.issue', list).forEach(r => { r.hidden = t && !r.dataset.t.includes(t); }); }
  apply();
  return root;
}
async function doNewIssue() {
  if (!needRepo()) return;
  await loadLabels();
  const title = h('input', { class: 'input', dir: 'auto', placeholder: 'عنوان الـ issue' });
  const body = h('textarea', { class: 'input', rows: 7, dir: 'auto', placeholder: 'اوصف المشكلة أو الفكرة (بيدعم Markdown)' });
  const picker = labelPicker([]);
  const me = h('input', { type: 'checkbox' });
  openModal({
    title: 'Issue جديد', wide: true,
    body: h('div', { class: 'form' }, h('label', { class: 'field' }, h('span', { class: 'lbl' }, 'العنوان'), title), h('label', { class: 'field' }, h('span', { class: 'lbl' }, 'الوصف'), body),
      h('div', { class: 'field' }, h('span', { class: 'lbl' }, 'Labels'), picker.el), h('label', { class: 'check' }, me, h('span', null, 'أسندها لي'))),
    actions: [{ label: 'إلغاء', kind: 'ghost' }, { label: 'اعمل الـ Issue', kind: 'primary', icon: 'plus', onClick: async () => {
      if (!title.value.trim()) { toast('اكتب عنوان', 'err'); return false; }
      const payload = { title: title.value.trim(), body: body.value, labels: picker.get() };
      if (me.checked && S.me) payload.assignees = [S.me.login];
      const is = await busy('بعمل الـ issue…', () => gh('POST', rp('/issues'), payload));
      toast(`اتعمل Issue #${is.number}`, 'ok'); S.issues = null; if (S.tab === 'issues') renderMain(); else setTab('issues');
    } }],
  });
}
async function openIssue(n) {
  const body = h('div', { class: 'prd' }, h('div', { class: 'loading-box' }, h('span', { class: 'spin' }), 'بحمّل الـ issue…'));
  const m = openModal({ title: `Issue #${n}`, body, wide: true, actions: [{ label: 'إغلاق', kind: 'ghost' }] });
  const render = async () => {
    try {
      await loadLabels();
      const [is, comments] = await Promise.all([gh('GET', rp('/issues/' + n)), ghAll(rp(`/issues/${n}/comments`), 3)]);
      body.innerHTML = '';
      const closed = is.state === 'closed';
      const cmt = (u, date, text, extra) => h('div', { class: 'cmt' }, avatarEl(u.avatar_url, u.login, 30),
        h('div', { class: 'cmt-b' }, h('div', { class: 'cmt-h' }, h('b', { dir: 'ltr' }, u.login), h('span', { class: 'hint' }, ' ' + timeAgo(date)), extra || null),
          text ? h('div', { class: 'md', dir: 'auto', html: mdToHtml(text, { repo: R(), ref: S.repo.default_branch }) }) : h('div', { class: 'hint' }, 'من غير وصف.')));
      body.append(
        h('div', { class: 'prd-h' }, h('span', { class: 'state ' + (closed ? 'merged' : 'open') }, closed ? 'مقفول' : 'مفتوح'), h('h4', { dir: 'auto' }, is.title)),
        h('div', { class: 'row', style: { marginBottom: '10px' } }, ...(is.labels || []).map(labChip), is.assignees?.length ? h('span', { class: 'hint' }, 'مسند لـ ' + is.assignees.map(a => a.login).join('، ')) : null),
        cmt(is.user, is.created_at, is.body),
        ...comments.map(c => cmt(c.user, c.created_at, c.body)),
        h('div', { class: 'cmt-new' },
          h('textarea', { class: 'input', rows: 4, dir: 'auto', placeholder: 'اكتب تعليق…', id: 'cmtTa' }),
          h('div', { class: 'row', style: { justifyContent: 'flex-end', marginTop: '8px' } },
            canPush() ? h('button', { class: 'btn small', onclick: async () => { try { await busy('…', () => gh('PATCH', rp('/issues/' + n), { state: closed ? 'open' : 'closed', ...(closed ? {} : { state_reason: 'completed' }) })); S.issues = null; toast(closed ? 'اتفتح تاني' : 'اتقفل', 'ok'); render(); if (S.tab === 'issues') renderMain(); } catch (e) { toast(e.message, 'err'); } } }, ico(closed ? 'circleDot' : 'checkCircle', 14), closed ? 'افتحه تاني' : 'اقفل الـ issue') : null,
            canPush() ? h('button', { class: 'btn small', onclick: () => editIssue(is, render) }, ico('edit', 14), 'تعديل') : null,
            canPush() ? h('button', { class: 'btn small', onclick: () => editIssueLabels(is, render) }, ico('tag', 14), 'Labels') : null,
            h('button', { class: 'btn small', onclick: () => openExternal(is.html_url) }, ico('external', 14), 'GitHub'),
            h('button', { class: 'btn small primary', onclick: async () => {
              const ta = $('#cmtTa', body); if (!ta.value.trim()) { toast('اكتب تعليق', 'err'); return; }
              try { await busy('…', () => gh('POST', rp(`/issues/${n}/comments`), { body: ta.value })); S.issues = null; render(); } catch (e) { toast(e.message, 'err'); }
            } }, ico('msg', 14), 'علّق'))));
    } catch (e) { body.innerHTML = ''; body.append(h('div', { class: 'banner err' }, ico('alert', 16), e.message)); }
  };
  render();
  void m;
}
async function editIssue(is, after) {
  const v = await formBox({ title: 'تعديل الـ Issue', wide: true, fields: [{ name: 'title', label: 'العنوان', value: is.title, required: true }, { name: 'body', label: 'الوصف', type: 'textarea', rows: 8, value: is.body || '', noTrim: true }], okLabel: 'احفظ' });
  if (!v) return;
  try { await busy('…', () => gh('PATCH', rp('/issues/' + is.number), { title: v.title, body: v.body })); S.issues = null; after(); } catch (e) { toast(e.message, 'err'); }
}
async function editIssueLabels(is, after) {
  const picker = labelPicker((is.labels || []).map(l => l.name));
  openModal({ title: 'Labels', body: picker.el, actions: [{ label: 'إلغاء', kind: 'ghost' }, { label: 'احفظ', kind: 'primary', onClick: async () => { await gh('PUT', rp(`/issues/${is.number}/labels`), { labels: picker.get() }); S.issues = null; after(); } }] });
}

/* ====================== Tags و Releases ====================== */
async function loadTags() { try { S.tags = await ghAll(rp('/tags'), 3); } catch (e) { S.tags = []; toast(e.message, 'err'); } if (S.tab === 'releases') renderMain(); }
async function loadReleases() { try { S.releases = await gh('GET', rp('/releases?per_page=30')); } catch (e) { S.releases = []; toast(e.message, 'err'); } if (S.tab === 'releases') renderMain(); }
function viewReleases() {
  const root = h('div', { class: 'prs' });
  const mode = S.relMode || 'releases';
  const seg = (k, l) => h('button', { class: 'seg' + (mode === k ? ' on' : ''), onclick: () => { S.relMode = k; renderMain(); } }, l);
  root.append(h('div', { class: 'g-toolbar' }, h('div', { class: 'segs' }, seg('releases', 'Releases'), seg('tags', 'Tags')), h('span', { class: 'grow' }),
    h('button', { class: 'btn small', disabled: canPush() ? null : true, onclick: () => doNewTag() }, ico('tag', 14), 'Tag جديد'),
    h('button', { class: 'btn small primary', disabled: canPush() ? null : true, onclick: () => doNewRelease() }, ico('pkg', 14), 'Release جديد')));
  if (mode === 'tags') {
    if (S.tags === null) { loadTags(); root.append(h('div', { class: 'loading-box big' }, h('span', { class: 'spin' }), 'بجيب الـ tags…')); return root; }
    if (!S.tags.length) { root.append(h('div', { class: 'empty-repo' }, h('div', { class: 'big-ico' }, ico('tag', 36)), h('h3', null, 'مفيش tags'), h('p', null, 'الـ Tag علامة ثابتة على commit معيّن، زي رقم نسخة (v1.0.0).'))); return root; }
    S.tags.forEach(t => root.append(h('div', { class: 'pr-row' }, h('span', { class: 'i-state tag' }, ico('tag', 18)),
      h('span', { class: 'pr-main' }, h('span', { class: 'pr-t', dir: 'ltr' }, t.name), h('span', { class: 'pr-m', dir: 'ltr' }, shortSha(t.commit.sha))),
      h('button', { class: 'btn tiny', onclick: () => openCommit(t.commit.sha) }, 'الـ commit'),
      canPush() ? h('button', { class: 'btn tiny', onclick: () => doNewRelease(t.name) }, 'Release منه') : null,
      t.zipball_url ? h('button', { class: 'btn tiny', onclick: () => openExternal(`${S.repo.html_url}/archive/refs/tags/${encodeURIComponent(t.name)}.zip`) }, ico('download', 12), 'ZIP') : null,
      canPush() ? h('button', { class: 'icon-btn danger', title: 'حذف الـ tag', onclick: () => doDeleteTag(t.name) }, ico('trash', 15)) : null)));
    return root;
  }
  if (S.releases === null) { loadReleases(); root.append(h('div', { class: 'loading-box big' }, h('span', { class: 'spin' }), 'بجيب الـ releases…')); return root; }
  if (!S.releases.length) { root.append(h('div', { class: 'empty-repo' }, h('div', { class: 'big-ico' }, ico('pkg', 36)), h('h3', null, 'مفيش releases'), h('p', null, 'الـ Release بينشر نسخة من مشروعك برقم وملاحظات، فوق Tag.'))); return root; }
  S.releases.forEach((r, i) => {
    root.append(h('div', { class: 'rel' },
      h('div', { class: 'rel-h' }, h('h4', { dir: 'auto' }, r.name || r.tag_name),
        r.draft ? h('span', { class: 'state draft' }, 'مسودة') : (r.prerelease ? h('span', { class: 'state closed' }, 'Pre-release') : (i === 0 ? h('span', { class: 'state open' }, 'الأحدث') : null)),
        h('code', { dir: 'ltr' }, r.tag_name), h('span', { class: 'grow' }), h('span', { class: 'hint' }, timeAgo(r.published_at || r.created_at))),
      r.body ? h('div', { class: 'md', dir: 'auto', html: mdToHtml(r.body, { repo: R(), ref: r.tag_name }) }) : null,
      r.assets?.length ? h('div', { class: 'assets' }, r.assets.map(a => h('button', { class: 'asset', onclick: () => openExternal(a.browser_download_url) }, ico('download', 13), h('span', { dir: 'ltr' }, a.name), h('span', { class: 'hint' }, fmtSize(a.size))))) : null,
      h('div', { class: 'row', style: { marginTop: '8px' } },
        canPush() ? h('button', { class: 'btn tiny', onclick: () => doEditRelease(r) }, ico('edit', 12), 'تعديل') : null,
        canPush() ? h('button', { class: 'btn tiny danger', onclick: () => doDeleteRelease(r) }, ico('trash', 12), 'حذف') : null,
        h('button', { class: 'btn tiny', onclick: () => openExternal(r.html_url) }, ico('external', 12), 'GitHub'))));
  });
  return root;
}
async function doNewTag(fromSha = null) {
  if (!needPush()) return;
  const v = await formBox({
    title: 'Tag جديد', intro: 'العلامة بتتحط على آخر commit في الفرع اللي تختاره.',
    fields: [{ name: 'name', label: 'اسم الـ tag', dir: 'ltr', required: true, placeholder: 'v1.0.0' }, { name: 'from', label: 'على الفرع', type: 'select', value: S.branch, options: S.branches.map(b => ({ v: b.name, l: b.name })) },
      { name: 'ann', type: 'checkbox', label: 'Tag بوصف (Annotated)', value: false }, { name: 'msg', label: 'الوصف (للـ Annotated)', type: 'textarea', rows: 2 }], okLabel: 'اعمل الـ Tag',
  });
  if (!v) return;
  if (/\s/.test(v.name)) { toast('اسم الـ tag من غير مسافات', 'err'); return; }
  try {
    await busy('بعمل الـ tag…', async () => {
      const sha = fromSha || S.branches.find(b => b.name === v.from).commit.sha;
      let ref = sha;
      if (v.ann) ref = (await gh('POST', rp('/git/tags'), { tag: v.name, message: v.msg || v.name, object: sha, type: 'commit', ...(authorOverride().author ? { tagger: { name: S.prefs.authorName, email: S.prefs.authorEmail, date: new Date().toISOString() } } : {}) })).sha;
      await gh('POST', rp('/git/refs'), { ref: 'refs/tags/' + v.name, sha: ref });
    });
    toast('اتعمل الـ tag ' + v.name, 'ok'); S.tags = null; S.relMode = 'tags'; if (S.tab === 'releases') renderMain(); else setTab('releases');
  } catch (e) { toast(e.message, 'err'); }
}
async function doDeleteTag(name) {
  if (!await confirmBox({ title: 'حذف Tag', message: `هتحذف الـ tag "${name}" من GitHub. الـ commits نفسها مش هتتأثر.`, okLabel: 'احذف', danger: true })) return;
  try { await gh('DELETE', rp('/git/refs/tags/' + encPath(name))); S.tags = null; toast('اتحذف', 'ok'); renderMain(); } catch (e) { toast(e.message, 'err'); }
}
async function doNewRelease(tagName = null) {
  if (!needPush()) return;
  if (S.tags === null) await loadTags();
  const tagSel = h('select', { class: 'input' }, h('option', { value: '' }, '— tag جديد —'), ...(S.tags || []).map(t => h('option', { value: t.name, selected: t.name === tagName }, t.name)));
  const newTag = h('input', { class: 'input', dir: 'ltr', placeholder: 'v1.0.0', hidden: !!tagName });
  const target = h('select', { class: 'input' }, S.branches.map(b => h('option', { value: b.name, selected: b.name === S.repo.default_branch }, b.name)));
  const title = h('input', { class: 'input', dir: 'auto', placeholder: 'عنوان الـ release' });
  const notes = h('textarea', { class: 'input', rows: 8, dir: 'auto', placeholder: 'ملاحظات النسخة (Markdown)' });
  const draft = h('input', { type: 'checkbox' }), pre = h('input', { type: 'checkbox' });
  const sync = () => { newTag.hidden = !!tagSel.value; target.closest('.field').hidden = !!tagSel.value; };
  tagSel.addEventListener('change', sync);
  const gen = h('button', { class: 'btn tiny', type: 'button', onclick: async () => {
    const tn = tagSel.value || newTag.value.trim(); if (!tn) { toast('اختار أو اكتب tag الأول', 'err'); return; }
    try { const g = await busy('…', () => gh('POST', rp('/releases/generate-notes'), { tag_name: tn, ...(tagSel.value ? {} : { target_commitish: target.value }) })); notes.value = g.body; if (!title.value) title.value = g.name || tn; } catch (e) { toast(e.message, 'err'); }
  } }, ico('zap', 12), 'ولّد الملاحظات تلقائي');
  const body = h('div', { class: 'form' },
    h('label', { class: 'field' }, h('span', { class: 'lbl' }, 'الـ Tag'), tagSel, newTag),
    h('label', { class: 'field' }, h('span', { class: 'lbl' }, 'يتعمل من الفرع (للـ tag الجديد)'), target),
    h('label', { class: 'field' }, h('span', { class: 'lbl' }, 'العنوان'), title),
    h('div', { class: 'field' }, h('span', { class: 'lbl' }, 'الملاحظات '), gen, notes),
    h('label', { class: 'check' }, draft, h('span', null, 'مسودة (متتنشرش دلوقتي)')), h('label', { class: 'check' }, pre, h('span', null, 'Pre-release')));
  sync();
  openModal({ title: 'Release جديد', body, wide: true, actions: [{ label: 'إلغاء', kind: 'ghost' }, { label: 'انشر', kind: 'primary', icon: 'pkg', onClick: async () => {
    const tn = tagSel.value || newTag.value.trim(); if (!tn) { toast('اختار أو اكتب tag', 'err'); return false; }
    await busy('بنشر…', () => gh('POST', rp('/releases'), { tag_name: tn, ...(tagSel.value ? {} : { target_commitish: target.value }), name: title.value.trim() || tn, body: notes.value, draft: draft.checked, prerelease: pre.checked }));
    toast('اتنشر الـ release ✓', 'ok'); S.releases = null; S.tags = null; S.relMode = 'releases'; if (S.tab === 'releases') renderMain(); else setTab('releases');
  } }] });
}
async function doEditRelease(r) {
  const v = await formBox({ title: 'تعديل الـ Release', wide: true, fields: [{ name: 'name', label: 'العنوان', value: r.name || r.tag_name }, { name: 'body', label: 'الملاحظات', type: 'textarea', rows: 8, value: r.body || '', noTrim: true }, { name: 'draft', type: 'checkbox', label: 'مسودة', value: r.draft }, { name: 'pre', type: 'checkbox', label: 'Pre-release', value: r.prerelease }], okLabel: 'احفظ' });
  if (!v) return;
  try { await busy('…', () => gh('PATCH', rp('/releases/' + r.id), { name: v.name, body: v.body, draft: v.draft, prerelease: v.pre })); S.releases = null; renderMain(); toast('اتحفظ', 'ok'); } catch (e) { toast(e.message, 'err'); }
}
async function doDeleteRelease(r) {
  if (!await confirmBox({ title: 'حذف Release', message: `هتحذف الـ release "${r.name || r.tag_name}". الـ tag نفسه بيفضل موجود.`, okLabel: 'احذف', danger: true })) return;
  try { await gh('DELETE', rp('/releases/' + r.id)); S.releases = null; renderMain(); toast('اتحذف', 'ok'); } catch (e) { toast(e.message, 'err'); }
}

/* ====================== Actions ====================== */
async function loadRuns() {
  try { const r = await gh('GET', rp('/actions/runs?per_page=30')); S.runs = r.workflow_runs || []; } catch (e) { S.runs = []; if (e.status !== 404) toast(e.message, 'err'); }
  if (S.tab === 'actions') renderMain();
}
function runIcon(r) {
  if (r.status !== 'completed') return h('span', { class: 'run-i run' }, h('span', { class: 'spin' }));
  const c = r.conclusion;
  if (c === 'success') return h('span', { class: 'run-i ok' }, ico('checkCircle', 18));
  if (c === 'failure' || c === 'timed_out') return h('span', { class: 'run-i bad' }, ico('xCircle', 18));
  return h('span', { class: 'run-i skip' }, ico('circleDot', 18));
}
const runLabel = r => r.status !== 'completed' ? (r.status === 'queued' ? 'في الانتظار' : 'شغّال') : ({ success: 'نجح', failure: 'فشل', cancelled: 'اتلغى', skipped: 'اتخطّى', timed_out: 'خلّص الوقت' }[r.conclusion] || r.conclusion || '');
function viewActions() {
  const root = h('div', { class: 'prs' });
  root.append(h('div', { class: 'g-toolbar' }, h('span', { class: 'hint' }, 'آخر عمليات GitHub Actions'), h('span', { class: 'grow' }),
    h('button', { class: 'btn small ghost', onclick: () => { S.runs = null; renderMain(); } }, ico('refresh', 14), 'تحديث'),
    h('button', { class: 'btn small primary', disabled: canPush() ? null : true, onclick: doDispatch }, ico('play', 14), 'شغّل Workflow')));
  if (S.runs === null) { loadRuns(); root.append(h('div', { class: 'loading-box big' }, h('span', { class: 'spin' }), 'بجيب العمليات…')); return root; }
  if (!S.runs.length) { root.append(h('div', { class: 'empty-repo' }, h('div', { class: 'big-ico' }, ico('play', 36)), h('h3', null, 'مفيش عمليات'), h('p', null, 'لما تضيف Workflow في المجلد .github/workflows وتشتغل، هتظهر هنا.'))); return root; }
  S.runs.forEach(r => root.append(h('button', { class: 'pr-row', onclick: () => openRun(r.id) }, runIcon(r),
    h('span', { class: 'pr-main' }, h('span', { class: 'pr-t', dir: 'auto' }, r.display_title || r.name), h('span', { class: 'pr-m', dir: 'ltr' }, `${r.name} #${r.run_number} • ${r.head_branch || ''} • ${r.event} • ${r.actor?.login || ''} • `, h('span', { dir: 'rtl' }, timeAgo(r.created_at)))),
    h('span', { class: 'state ' + (r.conclusion === 'success' ? 'open' : r.conclusion === 'failure' ? 'closed' : 'draft') }, runLabel(r)))));
  return root;
}
async function openRun(id) {
  const body = h('div', { class: 'prd' }, h('div', { class: 'loading-box' }, h('span', { class: 'spin' }), 'بحمّل…'));
  const m = openModal({ title: 'تفاصيل العملية', body, wide: true, actions: [{ label: 'إغلاق', kind: 'ghost' }] });
  try {
    const [run, jobs] = await Promise.all([gh('GET', rp('/actions/runs/' + id)), gh('GET', rp(`/actions/runs/${id}/jobs`))]);
    body.innerHTML = '';
    body.append(h('div', { class: 'prd-h' }, runIcon(run), h('h4', { dir: 'auto' }, run.display_title || run.name)),
      h('div', { class: 'prd-meta', dir: 'ltr' }, h('code', null, run.name + ' #' + run.run_number), h('code', null, run.head_branch || ''), h('span', { class: 'hint' }, run.event + ' • ' + run.actor?.login)),
      h('div', { class: 'row' }, canPush() && run.status === 'completed' ? h('button', { class: 'btn small', onclick: async () => { try { await gh('POST', rp(`/actions/runs/${id}/rerun`)); toast('بيعيد التشغيل', 'ok'); m.close(); S.runs = null; if (S.tab === 'actions') renderMain(); } catch (e) { toast(e.message, 'err'); } } }, ico('refresh', 14), 'أعد التشغيل') : null,
        canPush() && run.conclusion === 'failure' ? h('button', { class: 'btn small', onclick: async () => { try { await gh('POST', rp(`/actions/runs/${id}/rerun-failed-jobs`)); toast('بيعيد الفاشلة بس', 'ok'); m.close(); S.runs = null; if (S.tab === 'actions') renderMain(); } catch (e) { toast(e.message, 'err'); } } }, 'أعد الفاشلة بس') : null,
        canPush() && run.status !== 'completed' ? h('button', { class: 'btn small danger', onclick: async () => { try { await gh('POST', rp(`/actions/runs/${id}/cancel`)); toast('اتلغى', 'ok'); m.close(); S.runs = null; if (S.tab === 'actions') renderMain(); } catch (e) { toast(e.message, 'err'); } } }, 'الغي') : null,
        h('button', { class: 'btn small', onclick: () => openExternal(run.html_url) }, ico('external', 14), 'السجل على GitHub')),
      h('h5', { class: 'sec' }, 'الـ Jobs'));
    (jobs.jobs || []).forEach(j => body.append(h('details', { class: 'cfile', open: j.conclusion === 'failure' ? true : null },
      h('summary', null, runIcon(j), h('span', { class: 'cn', dir: 'ltr' }, j.name), h('span', { class: 'hint' }, runLabel(j))),
      h('div', null, (j.steps || []).map(s => h('div', { class: 'step', dir: 'ltr' }, runIcon(s), s.name))))));
  } catch (e) { body.innerHTML = ''; body.append(h('div', { class: 'banner err' }, ico('alert', 16), e.message)); }
}
async function doDispatch() {
  if (!needPush()) return;
  let wfs;
  try { wfs = (await gh('GET', rp('/actions/workflows'))).workflows.filter(w => w.state === 'active'); } catch (e) { toast(e.message, 'err'); return; }
  if (!wfs.length) { toast('مفيش Workflows في الـ repo ده.', 'info'); return; }
  const v = await formBox({ title: 'شغّل Workflow', intro: 'بيشتغل بس لو الـ workflow فيه <code dir="ltr">workflow_dispatch</code>.', fields: [{ name: 'wf', label: 'الـ Workflow', type: 'select', options: wfs.map(w => ({ v: String(w.id), l: w.name })) }, { name: 'ref', label: 'على الفرع', type: 'select', value: S.branch, options: S.branches.map(b => ({ v: b.name, l: b.name })) }], okLabel: 'شغّل' });
  if (!v) return;
  try { await busy('…', () => gh('POST', rp(`/actions/workflows/${v.wf}/dispatches`), { ref: v.ref })); toast('اتبعت أمر التشغيل ✓', 'ok'); await sleep(1500); S.runs = null; if (S.tab === 'actions') renderMain(); } catch (e) { toast(e.message, 'err'); }
}

/* ====================== إعدادات الـ repo والمتعاونين ====================== */
async function doRepoSettings() {
  if (!S.repo) return;
  const r = S.repo, admin = !!r.permissions?.admin;
  const f = {
    name: h('input', { class: 'input', dir: 'ltr', value: r.name, disabled: admin ? null : true }),
    desc: h('input', { class: 'input', dir: 'auto', value: r.description || '', disabled: admin ? null : true }),
    home: h('input', { class: 'input', dir: 'ltr', value: r.homepage || '', placeholder: 'https://', disabled: admin ? null : true }),
    topics: h('input', { class: 'input', dir: 'ltr', value: (r.topics || []).join(', '), placeholder: 'cli, git, tools', disabled: admin ? null : true }),
    priv: h('input', { type: 'checkbox', checked: r.private ? true : null, disabled: admin ? null : true }),
    iss: h('input', { type: 'checkbox', checked: r.has_issues ? true : null, disabled: admin ? null : true }),
    del: h('input', { type: 'checkbox', checked: r.delete_branch_on_merge ? true : null, disabled: admin ? null : true }),
    arch: h('input', { type: 'checkbox', checked: r.archived ? true : null, disabled: admin ? null : true }),
  };
  const collab = h('div', { class: 'collab' });
  const body = h('div', { class: 'form' },
    !admin ? h('div', { class: 'banner info' }, ico('lock', 16), 'محتاج صلاحية Admin عشان تعدّل الإعدادات.') : null,
    h('label', { class: 'field' }, h('span', { class: 'lbl' }, 'اسم الـ repo'), f.name), h('label', { class: 'field' }, h('span', { class: 'lbl' }, 'الوصف'), f.desc),
    h('label', { class: 'field' }, h('span', { class: 'lbl' }, 'الموقع'), f.home), h('label', { class: 'field' }, h('span', { class: 'lbl' }, 'Topics (بفاصلة)'), f.topics),
    h('label', { class: 'check' }, f.priv, h('span', null, 'خاص (Private)')), h('label', { class: 'check' }, f.iss, h('span', null, 'فعّل الـ Issues')),
    h('label', { class: 'check' }, f.del, h('span', null, 'امسح الفرع تلقائي بعد دمج الـ PR')), h('label', { class: 'check' }, f.arch, h('span', null, 'Archive (للقراءة بس)')),
    admin ? h('h5', { class: 'sec' }, ico('users', 15), ' المتعاونون') : null, admin ? collab : null);
  const fillCollab = async () => {
    collab.innerHTML = '';
    try {
      const list = await ghAll(rp('/collaborators'), 3);
      list.forEach(c => collab.append(h('div', { class: 'lab-row' }, avatarEl(c.avatar_url, c.login, 24), h('b', { dir: 'ltr' }, c.login), h('span', { class: 'hint grow' }, c.role_name || ''),
        c.login.toLowerCase() !== S.repo.owner.login.toLowerCase() ? h('button', { class: 'icon-btn danger', title: 'شيله', onclick: async () => { if (!await confirmBox({ title: 'إزالة متعاون', message: `هتشيل ${c.login} من الـ repo.`, okLabel: 'شيله', danger: true })) return; try { await gh('DELETE', rp('/collaborators/' + c.login)); fillCollab(); } catch (e) { toast(e.message, 'err'); } } }, ico('trash', 15)) : null)));
      const u = h('input', { class: 'input small', dir: 'ltr', placeholder: 'username على GitHub' });
      const perm = h('select', { class: 'input small' }, [['push', 'كتابة'], ['pull', 'قراءة'], ['admin', 'Admin']].map(([v, l]) => h('option', { value: v }, l)));
      collab.append(h('div', { class: 'row', style: { marginTop: '8px' } }, u, perm, h('button', { class: 'btn small', onclick: async () => { if (!u.value.trim()) return; try { await gh('PUT', rp('/collaborators/' + u.value.trim()), { permission: perm.value }); toast('اتبعتله دعوة ✓', 'ok'); u.value = ''; } catch (e) { toast(e.message, 'err'); } } }, ico('plus', 14), 'ادعي')));
    } catch (e) { collab.append(h('div', { class: 'hint' }, e.message)); }
  };
  if (admin) fillCollab();
  openModal({ title: 'إعدادات الـ repo', body, wide: true, actions: [{ label: 'إغلاق', kind: 'ghost' }, admin ? { label: 'احفظ', kind: 'primary', onClick: async () => {
    const payload = { name: f.name.value.trim(), description: f.desc.value, homepage: f.home.value.trim(), private: f.priv.checked, has_issues: f.iss.checked, delete_branch_on_merge: f.del.checked, archived: f.arch.checked };
    const updated = await busy('بحفظ…', async () => {
      const u = await gh('PATCH', rp(''), payload);
      const names = f.topics.value.split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
      try { await gh('PUT', `/repos/${u.full_name}/topics`, { names }); } catch { /* ignore */ }
      return u;
    });
    toast('اتحفظت الإعدادات ✓', 'ok');
    S.repos = S.repos.map(x => x.id === updated.id ? { ...x, ...updated } : x);
    await openRepo(updated.full_name);
  } } : null].filter(Boolean) });
}
