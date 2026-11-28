'use strict';
/* ============ التخزين المحلي ============ */
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};
const IDB = {
  db: null,
  async open() {
    if (this.db) return this.db;
    return (this.db = await new Promise((res, rej) => {
      const r = indexedDB.open('masar', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    }));
  },
  async get(k) {
    try { const db = await this.open(); return await new Promise((res, rej) => { const q = db.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); } catch { return undefined; }
  },
  async set(k, v) {
    try { const db = await this.open(); await new Promise((res, rej) => { const q = db.transaction('kv', 'readwrite').objectStore('kv').put(v, k); q.onsuccess = () => res(); q.onerror = () => rej(q.error); }); } catch { /* ignore */ }
  },
  async del(k) {
    try { const db = await this.open(); await new Promise((res, rej) => { const q = db.transaction('kv', 'readwrite').objectStore('kv').delete(k); q.onsuccess = () => res(); q.onerror = () => rej(q.error); }); } catch { /* ignore */ }
  },
  async clear() {
    try { const db = await this.open(); await new Promise((res, rej) => { const q = db.transaction('kv', 'readwrite').objectStore('kv').clear(); q.onsuccess = () => res(); q.onerror = () => rej(q.error); }); } catch { /* ignore */ }
  },
};

/* ============ الحالة العامة ============ */
const DEFAULT_PREFS = { theme: 'auto', depth: 40, maxBranches: 14, authorName: '', authorEmail: '', showAvatars: true };
const S = {
  token: LS.get('masar.token', ''),
  prefs: Object.assign({}, DEFAULT_PREFS, LS.get('masar.prefs', {})),
  me: null, scopes: null, rate: null, online: true,
  repos: [], reposLoaded: false, repoFilter: 'all', repoQuery: '', recent: LS.get('masar.recent', []),
  page: 'welcome',          // welcome | repo | settings | home
  repo: null, branches: [], branch: null, headSha: null,
  tree: null,               // {map, treeSha, truncated}
  tab: 'graph', path: '', fileView: null, // {path, mode:'view'|'edit', ...}
  pending: new Map(),
  graph: null, graphMode: 'all', graphLoading: false,
  starred: null, fork: null, // fork: {ahead, behind}
  prs: null, prState: 'open',
};
const savePrefs = () => LS.set('masar.prefs', S.prefs);

/* ============ طبقة GitHub API ============ */
class ApiError extends Error {
  constructor(status, message, data) { super(message); this.status = status; this.data = data; }
}
function readRate(res) {
  const rem = res.headers.get('x-ratelimit-remaining');
  if (rem != null) {
    S.rate = { remaining: +rem, limit: +res.headers.get('x-ratelimit-limit'), reset: +res.headers.get('x-ratelimit-reset') * 1000 };
    if (typeof renderStatus === 'function') renderStatus();
  }
  const sc = res.headers.get('x-oauth-scopes');
  if (sc != null) S.scopes = sc.split(',').map(s => s.trim()).filter(Boolean);
}
function explain(status, data) {
  const msg = (data && data.message) || '';
  const detail = data && Array.isArray(data.errors) && data.errors.length ? ' — ' + data.errors.map(e => e.message || e.code || JSON.stringify(e)).join('، ') : '';
  if (status === 401) return 'التوكن غلط أو منتهي. ادخل الإعدادات وحط توكن جديد.';
  if (status === 403 && /rate limit/i.test(msg)) {
    const t = S.rate?.reset ? new Date(S.rate.reset).toLocaleTimeString(LOC(), { hour: '2-digit', minute: '2-digit' }) : '';
    return 'وصلت للحد الأقصى من طلبات GitHub.' + (t ? ' بيتجدد الساعة ' + t : '');
  }
  if (status === 403) return 'مفيش صلاحية للعملية دي. راجع صلاحيات التوكن. (' + msg + ')';
  if (status === 404) return 'مش موجود، أو التوكن مالوش صلاحية عليه. (' + (msg || 'Not Found') + ')';
  if (status === 409) return msg || 'فيه تعارض في العملية';
  if (status === 422) return (msg || 'بيانات مش مقبولة') + detail;
  return (msg || 'حصل خطأ من GitHub') + detail + ` (${status})`;
}
async function gh(method, path, body, opts = {}) {
  const url = path.startsWith('http') ? path : 'https://api.github.com' + path;
  const headers = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  if (S.token) headers.Authorization = 'Bearer ' + S.token;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let res;
  try {
    res = await fetch(url, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  } catch {
    S.online = false; if (typeof renderStatus === 'function') renderStatus();
    throw new ApiError(0, 'مفيش اتصال بالإنترنت، أو GitHub مش بيرد.', null);
  }
  S.online = true;
  readRate(res);
  if (opts.raw) return res;
  if (res.status === 204) return null;
  const txt = await res.text();
  let data = null;
  try { data = txt ? JSON.parse(txt) : null; } catch { data = txt; }
  if (!res.ok) throw new ApiError(res.status, explain(res.status, data), data);
  return data;
}
async function ghAll(path, max = 10, per = 100) {
  const out = [];
  for (let p = 1; p <= max; p++) {
    const r = await gh('GET', `${path}${path.includes('?') ? '&' : '?'}per_page=${per}&page=${p}`);
    const arr = Array.isArray(r) ? r : (r.items || []);
    out.push(...arr);
    if (arr.length < per) break;
  }
  return out;
}
async function pool(items, n, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); }
  }));
  return out;
}
const R = () => S.repo.full_name;
const rp = (suffix = '') => `/repos/${S.repo.full_name}${suffix}`;
const canPush = () => !!(S.repo && S.repo.permissions && S.repo.permissions.push);
const isOwnRepo = () => S.repo && S.me && S.repo.owner.login.toLowerCase() === S.me.login.toLowerCase();
const isEmptyRepo = () => S.repo && S.branches.length === 0;

/* ============ Git Data helpers ============ */
const blobCache = new Map();
async function getBlob(sha) {
  if (blobCache.has(sha)) return blobCache.get(sha);
  const r = await gh('GET', rp('/git/blobs/' + sha));
  const bytes = r.encoding === 'base64' ? b64ToBytes(r.content) : new TextEncoder().encode(r.content);
  const text = looksText(bytes) ? bytesToText(bytes) : null;
  const v = { bytes, text, size: bytes.length };
  if (blobCache.size > 80) blobCache.delete(blobCache.keys().next().value);
  blobCache.set(sha, v);
  return v;
}
const commitCache = new Map();
async function getCommitRaw(sha) {
  const k = R() + '@' + sha;
  if (commitCache.has(k)) return commitCache.get(k);
  const c = await gh('GET', rp('/git/commits/' + sha));
  commitCache.set(k, c);
  return c;
}
async function loadTree(commitSha) {
  const c = await getCommitRaw(commitSha);
  const t = await gh('GET', rp('/git/trees/' + c.tree.sha + '?recursive=1'));
  const map = new Map();
  for (const e of t.tree) map.set(e.path, { type: e.type, sha: e.sha, size: e.size, mode: e.mode });
  return { map, treeSha: c.tree.sha, truncated: !!t.truncated };
}
function authorOverride() {
  const { authorName: n, authorEmail: e } = S.prefs;
  if (n && e) { const who = { name: n, email: e, date: new Date().toISOString() }; return { author: who, committer: who }; }
  return {};
}

/* ============ التغييرات المعلّقة (Staging) ============ */
const pendingKey = () => `pending:${S.repo.full_name}:${S.branch}`;
async function loadPending() {
  S.pending = new Map();
  if (!S.repo || !S.branch) return;
  const arr = await IDB.get(pendingKey());
  if (Array.isArray(arr)) arr.forEach(c => S.pending.set(c.path, c));
}
let saveTimer;
function savePending() {
  if (!S.repo || !S.branch) return;
  const key = pendingKey(); const vals = [...S.pending.values()];
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { vals.length ? IDB.set(key, vals) : IDB.del(key); }, 150);
}
const baseEntry = p => { const b = S.tree?.map.get(p); return b && b.type === 'blob' ? b : null; };
function effEntry(p) {
  const c = S.pending.get(p);
  if (c) return c.op === 'del' ? null : { type: 'blob', sha: c.sha, size: c.size, pending: c };
  return baseEntry(p);
}
function stagePut(path, { text = null, b64 = null, sha = null, size = 0, from = null, mode = null, local = null }) {
  const base = baseEntry(path);
  S.pending.set(path, { path, op: 'put', text, b64, sha, size, local, isNew: !base, from, mode: mode || base?.mode || '100644' });
  savePending();
}
function stageDel(path) {
  const c = S.pending.get(path);
  if (!baseEntry(path)) { S.pending.delete(path); savePending(); return; }
  if (c && c.op === 'del') return;
  S.pending.set(path, { path, op: 'del', isNew: false });
  savePending();
}
function unstage(path) { S.pending.delete(path); savePending(); }
function discardAll() { S.pending.clear(); savePending(); }
async function stageMove(from, to) {
  const src = effEntry(from);
  if (!src) throw new Error('الملف مش موجود: ' + from);
  if (from === to) return;
  const c = src.pending;
  if (c) {
    // ملف معلّق (جديد أو معدّل)
    const copy = { ...c, path: to, from: c.isNew ? null : (c.from || from) };
    const wasNew = !baseEntry(to);
    S.pending.delete(from);
    if (baseEntry(from)) S.pending.set(from, { path: from, op: 'del', isNew: false });
    S.pending.set(to, { ...copy, isNew: wasNew });
  } else {
    const b = baseEntry(from);
    const toBase = baseEntry(to);
    S.pending.set(to, { path: to, op: 'put', text: null, b64: null, sha: b.sha, size: b.size || 0, isNew: !toBase, from, mode: b.mode });
    S.pending.set(from, { path: from, op: 'del', isNew: false });
  }
  savePending();
}
/* كل الملفات الفعلية (مع التغييرات) تحت مجلد */
function filesUnder(dir) {
  const pre = dir ? dir + '/' : '';
  const out = new Set();
  if (S.tree) for (const [p, e] of S.tree.map) if (e.type === 'blob' && p.startsWith(pre)) out.add(p);
  for (const [p, c] of S.pending) if (c.op === 'put' && p.startsWith(pre)) out.add(p);
  return [...out].filter(p => effEntry(p));
}
function listDir(dir) {
  const pre = dir ? dir + '/' : '';
  const map = new Map();
  const touch = (p, e, status) => {
    if (!p.startsWith(pre)) return;
    const rest = p.slice(pre.length);
    if (!rest) return;
    const i = rest.indexOf('/');
    if (i === -1) {
      map.set(rest, { name: rest, path: p, type: e.type === 'commit' ? 'sub' : 'file', size: e.size, sha: e.sha, status });
    } else {
      const dn = rest.slice(0, i);
      let d = map.get(dn);
      if (!d) { d = { name: dn, path: pre + dn, type: 'dir', status: null, count: 0 }; map.set(dn, d); }
      if (d.type === 'dir') { d.count++; if (status === 'del') d.dels = (d.dels || 0) + 1; else if (status === 'new') d.news = (d.news || 0) + 1; else if (status) d.chg = true; }
    }
  };
  if (S.tree) for (const [p, e] of S.tree.map) {
    if (e.type === 'tree') continue;
    const c = S.pending.get(p);
    if (c && c.op === 'del') touch(p, e, 'del');
    else if (c && c.op === 'put') touch(p, { type: 'blob', size: c.size, sha: c.sha }, c.from ? 'move' : 'mod');
    else touch(p, e, null);
  }
  for (const [p, c] of S.pending) if (c.op === 'put' && !baseEntry(p)) touch(p, { type: 'blob', size: c.size, sha: c.sha }, c.from ? 'move' : 'new');
  map.forEach(d => { if (d.type !== 'dir') return; if (d.dels && d.dels === d.count) d.status = 'del'; else if (d.news && d.news === d.count) d.status = 'new'; else if (d.dels || d.news || d.chg) d.status = 'mod'; });
  return [...map.values()].sort((a, b) => (a.type === 'dir') === (b.type === 'dir') ? a.name.localeCompare(b.name, 'en', { numeric: true }) : a.type === 'dir' ? -1 : 1);
}
function unstageDir(dir) { const pre = dir + '/'; for (const [p, c] of [...S.pending]) if (p.startsWith(pre) && c.op === 'del') S.pending.delete(p); savePending(); }
const pendingCount = () => {
  // الـ move بيتحسب كتغيير واحد
  let n = 0;
  for (const c of S.pending.values()) {
    if (c.op === 'del') { const moved = [...S.pending.values()].some(x => x.op === 'put' && x.from === c.path); if (!moved) n++; } else n++;
  }
  return n;
};
