'use strict';
/* ============ مساعدات عامة ============ */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'html') e.innerHTML = T(v);
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') { for (const [sk, sv] of Object.entries(v)) { if (sk.startsWith('--')) e.style.setProperty(sk, sv); else e.style[sk] = sv; } }
    else e.setAttribute(k, v === true ? '' : (k === 'title' || k === 'placeholder' || k === 'alt' || k === 'aria-label' ? T(v) : v));
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    e.append(kid.nodeType ? kid : document.createTextNode(typeof kid === 'string' ? T(kid) : kid));
  }
  return e;
}

/* ============ الأيقونات ============ */
const ICONS = {
  plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
  folder: '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>',
  file: '<path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><polyline points="13 2 13 9 20 9"/>',
  filePlus: '<path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><polyline points="13 2 13 9 20 9"/><line x1="12" y1="18" x2="12" y2="12"/><line x1="9" y1="15" x2="15" y2="15"/>',
  folderPlus: '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/><line x1="12" y1="11" x2="12" y2="17"/><line x1="9" y1="14" x2="15" y2="14"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
  refresh: '<polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>',
  branch: '<line x1="6" y1="3" x2="6" y2="15"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M18 9a9 9 0 0 1-9 9"/>',
  merge: '<circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M6 21V9a9 9 0 0 0 9 9"/>',
  pr: '<circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M13 6h3a2 2 0 0 1 2 2v7"/><line x1="6" y1="9" x2="6" y2="21"/>',
  commit: '<circle cx="12" cy="12" r="4"/><line x1="1.05" y1="12" x2="7" y2="12"/><line x1="17.01" y1="12" x2="22.96" y2="12"/>',
  fork: '<circle cx="12" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><circle cx="18" cy="6" r="3"/><path d="M18 9v1a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V9"/><line x1="12" y1="12" x2="12" y2="15"/>',
  sliders: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
  search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
  edit: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>',
  external: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  undo: '<polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>',
  star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
  moon: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>',
  sun: '<circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
  arrowUp: '<line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/>',
  arrowDown: '<line x1="12" y1="5" x2="12" y2="19"/><polyline points="19 12 12 19 5 12"/>',
  chevL: '<polyline points="15 18 9 12 15 6"/>',
  chevR: '<polyline points="9 18 15 12 9 6"/>',
  chevD: '<polyline points="6 9 12 15 18 9"/>',
  move: '<polyline points="5 9 2 12 5 15"/><polyline points="9 5 12 2 15 5"/><polyline points="15 19 12 22 9 19"/><polyline points="19 9 22 12 19 15"/><line x1="2" y1="12" x2="22" y2="12"/><line x1="12" y1="2" x2="12" y2="22"/>',
  alert: '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  key: '<path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/>',
  home: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  list: '<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>',
  code: '<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>',
  globe: '<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
  pin: '<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>',
  rename: '<path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>',
  flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/>',
  zap: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
};
function icon(name, size = 18) {
  return `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
}
function ico(name, size = 18) {
  const s = document.createElement('span');
  s.className = 'ico';
  s.innerHTML = icon(name, size);
  return s;
}

/* ============ نصوص وأرقام ============ */
function fmtSize(n) {
  if (n == null) return '';
  if (n < 1024) return n + ' B';
  if (n < 1048576) return (n / 1024).toFixed(n < 10240 ? 1 : 0) + ' KB';
  return (n / 1048576).toFixed(1) + ' MB';
}
function timeAgo(d) {
  if (!d) return '';
  const s = (Date.now() - new Date(d).getTime()) / 1000;
  if (LANG === 'en') {
    if (s < 45) return 'just now';
    const m = Math.round(s / 60); if (m < 60) return m === 1 ? '1 min ago' : `${m} min ago`;
    const hr = Math.round(m / 60); if (hr < 24) return hr === 1 ? '1 hour ago' : `${hr} hours ago`;
    const dd = Math.round(hr / 24); if (dd < 30) return dd === 1 ? '1 day ago' : `${dd} days ago`;
    const mo = Math.round(dd / 30); if (mo < 12) return mo === 1 ? '1 month ago' : `${mo} months ago`;
    const y = Math.round(mo / 12); return y === 1 ? '1 year ago' : `${y} years ago`;
  }
  if (s < 45) return 'دلوقتي';
  const m = Math.round(s / 60);
  if (m < 60) return m === 1 ? 'من دقيقة' : m === 2 ? 'من دقيقتين' : m <= 10 ? `من ${m} دقايق` : `من ${m} دقيقة`;
  const hr = Math.round(m / 60);
  if (hr < 24) return hr === 1 ? 'من ساعة' : hr === 2 ? 'من ساعتين' : hr <= 10 ? `من ${hr} ساعات` : `من ${hr} ساعة`;
  const dd = Math.round(hr / 24);
  if (dd < 30) return dd === 1 ? 'من يوم' : dd === 2 ? 'من يومين' : dd <= 10 ? `من ${dd} أيام` : `من ${dd} يوم`;
  const mo = Math.round(dd / 30);
  if (mo < 12) return mo === 1 ? 'من شهر' : mo === 2 ? 'من شهرين' : mo <= 10 ? `من ${mo} شهور` : `من ${mo} شهر`;
  const y = Math.round(mo / 12);
  return y === 1 ? 'من سنة' : y === 2 ? 'من سنتين' : `من ${y} سنين`;
}
function fmtDate(d) {
  if (!d) return '';
  try { return new Date(d).toLocaleString(LOC(), { dateStyle: 'medium', timeStyle: 'short' }); } catch { return String(d); }
}
const shortSha = s => (s || '').slice(0, 7);
const firstLine = s => String(s || '').split('\n')[0];
const joinPath = (...p) => p.filter(Boolean).join('/').replace(/\/+/g, '/');
const dirname = p => { const i = p.lastIndexOf('/'); return i === -1 ? '' : p.slice(0, i); };
const basename = p => p.slice(p.lastIndexOf('/') + 1);
const encPath = p => p.split('/').map(encodeURIComponent).join('/');
const extOf = n => { const b = basename(n); const i = b.lastIndexOf('.'); return i <= 0 ? '' : b.slice(i + 1).toLowerCase(); };
const IMG_EXT = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'ico', 'svg', 'avif']);
const isImage = n => IMG_EXT.has(extOf(n));
const isMarkdown = n => ['md', 'markdown', 'mdx'].includes(extOf(n));
function debounce(fn, ms = 200) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ============ Base64 / bytes ============ */
function bytesToB64(bytes) {
  let bin = '';
  const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
  return btoa(bin);
}
function b64ToBytes(b64) {
  const bin = atob(String(b64).replace(/\s/g, ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
const textToB64 = t => bytesToB64(new TextEncoder().encode(t));
function bytesToText(bytes) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return null; }
}
function looksText(bytes) {
  const n = Math.min(bytes.length, 8000);
  for (let i = 0; i < n; i++) if (bytes[i] === 0) return false;
  return bytesToText(bytes) !== null;
}
function downloadBytes(name, bytes, mime = 'application/octet-stream') {
  const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
  const a = h('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); toast('اتنسخ', 'ok', 1500); }
  catch { toast('مقدرتش أنسخ', 'err'); }
}
function openExternal(url) { window.open(url, '_blank', 'noopener'); }

/* ============ إشعارات ============ */
function toast(msg, kind = 'ok', ms = 3600) {
  const t = h('div', { class: 'toast ' + kind, role: 'status' }, h('span', { class: 't-ico', html: icon(kind === 'err' ? 'alert' : kind === 'info' ? 'zap' : 'check', 16) }), h('span', null, msg));
  $('#toasts').append(t);
  requestAnimationFrame(() => t.classList.add('in'));
  const kill = () => { t.classList.remove('in'); setTimeout(() => t.remove(), 250); };
  setTimeout(kill, kind === 'err' ? Math.max(ms, 6000) : ms);
  t.addEventListener('click', kill);
}
let busyCount = 0;
async function busy(label, fn) {
  busyCount++;
  const el = $('#busy');
  el.querySelector('.busy-label').textContent = T(label || 'استنى شوية…');
  el.hidden = false;
  try { return await fn((l) => { el.querySelector('.busy-label').textContent = T(l); }); }
  finally { if (--busyCount <= 0) { busyCount = 0; el.hidden = true; } }
}

/* ============ نوافذ ============ */
function openModal({ title, body, actions = [], wide = false, onClose, className = '' }) {
  const overlay = h('div', { class: 'overlay' });
  const bodyEl = h('div', { class: 'modal-body' });
  if (typeof body === 'string') bodyEl.innerHTML = T(body); else if (body) bodyEl.append(body);
  const foot = h('div', { class: 'modal-foot' });
  let closed = false;
  const box = h('div', { class: 'modal ' + (wide ? 'wide ' : '') + className, role: 'dialog', 'aria-modal': 'true' },
    h('div', { class: 'modal-head' }, h('h3', null, title), h('button', { class: 'icon-btn', title: 'إغلاق', onclick: () => api.close() }, ico('x'))),
    bodyEl, actions.length ? foot : null);
  const onKey = e => { if (e.key === 'Escape' && overlay === $$('.overlay').pop()) api.close(); };
  const api = {
    el: box, body: bodyEl, foot,
    close(result) {
      if (closed) return; closed = true;
      document.removeEventListener('keydown', onKey);
      overlay.remove();
      onClose && onClose(result);
    },
  };
  actions.forEach(a => {
    const b = h('button', {
      class: 'btn ' + (a.kind || ''), type: 'button',
      onclick: async () => {
        if (b.disabled) return;
        if (a.onClick) {
          b.disabled = true;
          try { const r = await a.onClick(api); if (r === false) { b.disabled = false; return; } }
          catch (e) { b.disabled = false; toast(e.message || String(e), 'err'); return; }
        }
        api.close(a.result);
      },
    }, a.icon ? [ico(a.icon, 16), a.label] : a.label);
    a.el = b; foot.append(b);
  });
  overlay.append(box);
  overlay.addEventListener('mousedown', e => { if (e.target === overlay) api.close(); });
  document.addEventListener('keydown', onKey);
  $('#modals').append(overlay);
  const first = box.querySelector('input:not([type=hidden]),textarea,select');
  if (first) setTimeout(() => first.focus(), 30);
  return api;
}

function confirmBox({ title, message, okLabel = 'تأكيد', danger = false, requireText = null, html = false }) {
  return new Promise(resolve => {
    let settled = false;
    const body = h('div', { class: 'confirm' });
    if (html) body.innerHTML = T(message); else body.append(h('p', null, message));
    let input = null;
    if (requireText) {
      input = h('input', { class: 'input', dir: 'ltr', placeholder: requireText });
      body.append(h('p', { class: 'hint' }, 'اكتب ', h('b', { dir: 'ltr' }, requireText), ' عشان تأكد:'), input);
    }
    const m = openModal({
      title, body,
      onClose: () => { if (!settled) { settled = true; resolve(false); } },
      actions: [
        { label: 'لا، إلغاء', kind: 'ghost' },
        { label: okLabel, kind: danger ? 'danger' : 'primary', onClick: () => { if (requireText && input.value.trim() !== requireText) { toast('النص مش مطابق', 'err'); return false; } settled = true; resolve(true); } },
      ],
    });
    if (input) input.addEventListener('keydown', e => { if (e.key === 'Enter') m.foot.lastChild.click(); });
  });
}

/* fields: {name,label,type,value,placeholder,options,hint,required,dir} */
function formBox({ title, intro, fields, okLabel = 'تمام', wide = false, okKind = 'primary' }) {
  return new Promise(resolve => {
    let settled = false;
    const body = h('form', { class: 'form', onsubmit: e => { e.preventDefault(); m.foot.lastChild.click(); } });
    if (intro) body.append(h('p', { class: 'intro', html: intro }));
    const inputs = {};
    fields.forEach(f => {
      let inp;
      if (f.type === 'textarea') inp = h('textarea', { class: 'input', rows: f.rows || 4, placeholder: f.placeholder || '', dir: f.dir || 'auto' }, f.value || '');
      else if (f.type === 'select') inp = h('select', { class: 'input' }, (f.options || []).map(o => h('option', { value: o.v, selected: o.v === f.value }, o.l)));
      else if (f.type === 'checkbox') inp = h('input', { type: 'checkbox', checked: !!f.value });
      else inp = h('input', { class: 'input', type: f.type || 'text', value: f.value ?? '', placeholder: f.placeholder || '', dir: f.dir || 'auto', autocomplete: 'off', spellcheck: 'false' });
      inputs[f.name] = inp;
      if (f.type === 'checkbox') body.append(h('label', { class: 'check' }, inp, h('span', null, f.label), f.hint ? h('small', null, f.hint) : null));
      else body.append(h('label', { class: 'field' }, h('span', { class: 'lbl' }, f.label), inp, f.hint ? h('small', { class: 'hint' }, f.hint) : null));
      if (f.onChange) inp.addEventListener('input', () => f.onChange(inp, inputs));
    });
    const m = openModal({
      title, body, wide,
      onClose: () => { if (!settled) { settled = true; resolve(null); } },
      actions: [
        { label: 'إلغاء', kind: 'ghost' },
        {
          label: okLabel, kind: okKind, onClick: () => {
            const out = {};
            for (const f of fields) {
              const el = inputs[f.name];
              out[f.name] = f.type === 'checkbox' ? el.checked : (f.noTrim ? el.value : el.value.trim());
              if (f.required && !out[f.name]) { toast(`"${f.label}" مطلوب`, 'err'); el.focus(); return false; }
            }
            settled = true; resolve(out);
          },
        },
      ],
    });
  });
}

/* قائمة منبثقة بسيطة */
function popover(anchor, content, { align = 'start', width } = {}) {
  closePopovers();
  const p = h('div', { class: 'pop', style: width ? { width: width + 'px' } : null }, content);
  document.body.append(p);
  const r = anchor.getBoundingClientRect();
  const pw = p.offsetWidth;
  let left = align === 'end' ? r.right - pw : r.left;
  left = Math.max(8, Math.min(left, innerWidth - pw - 8));
  p.style.left = left + 'px';
  p.style.top = Math.min(r.bottom + 6, innerHeight - 120) + 'px';
  function outside(e) { if (!p.contains(e.target) && !anchor.contains(e.target)) closePopovers(); }
  setTimeout(() => document.addEventListener('mousedown', outside), 0);
  p._outside = outside;
  return p;
}
function closePopovers() {
  $$('.pop').forEach(p => { document.removeEventListener('mousedown', p._outside); p.remove(); });
}
