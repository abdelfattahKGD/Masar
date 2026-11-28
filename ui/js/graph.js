'use strict';
/* ============ الرسم البصري للمسارات (Metro-style graph) ============ */
const G_RH = 46, G_LW = 26, G_PAD = 20, G_TOP = 10;

function commitToNode(c) {
  const date = c.commit?.committer?.date || c.commit?.author?.date || null;
  return {
    sha: c.sha, parents: (c.parents || []).map(p => p.sha), msg: c.commit?.message || '',
    name: c.commit?.author?.name || c.author?.login || '', login: c.author?.login || null, avatar: c.author?.avatar_url || null,
    date, t: date ? Date.parse(date) : 0, url: c.html_url,
  };
}

/* تحميل الـ commits لكل الفروع (+ upstream لو ده Fork) */
async function loadGraph(force = false) {
  if (!S.repo || isEmptyRepo()) { S.graph = null; return; }
  const full = R();
  const sig = full + '|' + S.branches.map(b => b.name + ':' + b.commit.sha).join(',') + '|' + S.prefs.depth + '|' + S.prefs.maxBranches;
  if (!force && S.graph && S.graph.sig === sig) return;
  S.graphLoading = true; S.graphError = null; if (S.tab === 'graph') renderMain();
  try {
    const def = S.repo.default_branch;
    const sorted = [...S.branches].sort((a, b) => (b.name === def) - (a.name === def) || (b.name === S.branch) - (a.name === S.branch));
    const picked = sorted.slice(0, S.prefs.maxBranches);
    if (S.branch && !picked.find(b => b.name === S.branch)) { const cur = S.branches.find(b => b.name === S.branch); if (cur) picked.push(cur); }
    const heads = new Map(); // sha -> [{name, kind}]
    picked.forEach(b => { const a = heads.get(b.commit.sha) || []; a.push({ name: b.name, kind: 'branch', isDefault: b.name === def }); heads.set(b.commit.sha, a); });
    const commits = new Map();
    const depth = S.prefs.depth;
    const jobs = [...heads.keys()].map(sha => ({ path: `/repos/${full}/commits?sha=${sha}&per_page=${depth}`, sha }));
    let upstreamSha = null;
    const parent = S.repo.fork && S.repo.parent ? S.repo.parent : null;
    if (parent) jobs.push({ path: `/repos/${parent.full_name}/commits?sha=${encodeURIComponent(parent.default_branch || 'HEAD')}&per_page=${depth}`, upstream: true });
    const results = await pool(jobs, 5, async j => {
      try { return await gh('GET', j.path); } catch (e) { if (j.upstream) return []; throw e; }
    });
    results.forEach((list, i) => {
      if (jobs[i].upstream && list.length) {
        upstreamSha = list[0].sha;
        const a = heads.get(upstreamSha) || [];
        a.push({ name: 'upstream/' + (parent.default_branch || 'main'), kind: 'upstream' });
        heads.set(upstreamSha, a);
      }
      list.forEach(c => { if (!commits.has(c.sha)) commits.set(c.sha, commitToNode(c)); });
    });
    const mainBranch = S.branches.find(b => b.name === def);
    S.graph = { sig, full, commits, heads, mainSha: mainBranch ? mainBranch.commit.sha : (upstreamSha || null), upstreamSha, parent, truncatedBranches: Math.max(0, S.branches.length - picked.length) };
  } catch (e) {
    S.graph = null; S.graphError = 'معرفتش أحمّل المسار: ' + e.message;
  } finally {
    S.graphLoading = false;
    if (S.tab === 'graph' && S.page === 'repo') renderMain();
  }
}

/* ============ تخطيط الـ lanes (دالة صافية) ============ */
function layoutGraph(commits, mainSha) {
  const nodes = [...commits.values()];
  const childCount = new Map(nodes.map(n => [n.sha, 0]));
  nodes.forEach(n => n.parents.forEach(p => { if (childCount.has(p)) childCount.set(p, childCount.get(p) + 1); }));
  const ready = nodes.filter(n => childCount.get(n.sha) === 0);
  const order = [];
  while (ready.length) {
    let bi = 0;
    for (let i = 1; i < ready.length; i++) if (ready[i].t > ready[bi].t) bi = i;
    const n = ready.splice(bi, 1)[0];
    order.push(n);
    n.parents.forEach(p => {
      if (childCount.has(p)) { const c = childCount.get(p) - 1; childCount.set(p, c); if (c === 0) ready.push(commits.get(p)); }
    });
  }
  const lanes = [];
  if (mainSha && commits.has(mainSha)) lanes[0] = mainSha;
  const row = new Map(), laneOf = new Map(), edges = [];
  const freeLane = () => { let f = lanes.findIndex(x => x == null); if (f === -1) f = lanes.length; return f; };
  order.forEach((n, r) => {
    row.set(n.sha, r);
    const idxs = [];
    lanes.forEach((s, i) => { if (s === n.sha) idxs.push(i); });
    let lane;
    if (idxs.length) lane = idxs[0]; else lane = freeLane();
    idxs.slice(1).forEach(j => { lanes[j] = null; });
    laneOf.set(n.sha, lane);
    lanes[lane] = null;
    n.parents.forEach((p, pi) => {
      if (!commits.has(p)) { edges.push({ from: n.sha, to: null, fromRow: r, fromLane: lane, runLane: lane, stub: true }); return; }
      if (pi === 0) { lanes[lane] = p; edges.push({ from: n.sha, to: p, fromRow: r, fromLane: lane, runLane: lane }); }
      else {
        let e = lanes.indexOf(p);
        if (e === -1) { e = freeLane(); lanes[e] = p; }
        edges.push({ from: n.sha, to: p, fromRow: r, fromLane: lane, runLane: e });
      }
    });
  });
  let numLanes = 1;
  laneOf.forEach(l => { numLanes = Math.max(numLanes, l + 1); });
  edges.forEach(e => { numLanes = Math.max(numLanes, e.runLane + 1, e.fromLane + 1); });
  return { order, row, laneOf, edges, numLanes };
}

function ancestorsOf(commits, sha) {
  const out = new Set();
  const stack = [sha];
  while (stack.length) {
    const s = stack.pop();
    if (out.has(s) || !commits.has(s)) continue;
    out.add(s);
    commits.get(s).parents.forEach(p => stack.push(p));
  }
  return out;
}

const laneVar = l => `var(--l${l % 6})`;

function edgePath(e, L) {
  const gx = l => G_PAD + l * G_LW, gy = r => G_TOP + r * G_RH + G_RH / 2;
  const x1 = gx(e.fromLane), y1 = gy(e.fromRow), xr = gx(e.runLane), B = 16;
  if (e.stub) return `M${x1} ${y1} L${x1} ${y1 + 26}`;
  const toRow = L.row.get(e.to), x2 = gx(L.laneOf.get(e.to)), y2 = gy(toRow);
  let d = `M${x1} ${y1}`;
  if (x1 !== xr) { d += ` C${x1} ${y1 + B * 0.6} ${xr} ${y1 + B * 0.4} ${xr} ${y1 + B}`; }
  if (xr !== x2) {
    d += ` L${xr} ${y2 - B} C${xr} ${y2 - B * 0.4} ${x2} ${y2 - B * 0.6} ${x2} ${y2}`;
  } else d += ` L${x2} ${y2}`;
  return d;
}

/* يبني عنصر الرسم الكامل */
function buildGraphEl() {
  const g = S.graph;
  const curBranch = S.branches.find(b => b.name === S.branch);
  const headSha = curBranch ? curBranch.commit.sha : null;
  let commits = g.commits;
  const lit = headSha ? ancestorsOf(g.commits, headSha) : new Set();
  if (S.graphMode === 'path' && lit.size) {
    commits = new Map([...g.commits].filter(([s]) => lit.has(s)));
  }
  const L = layoutGraph(commits, g.mainSha);
  const w = G_PAD * 2 + (L.numLanes - 1) * G_LW + 8;
  const hgt = G_TOP + L.order.length * G_RH + 30;
  const gx = l => G_PAD + l * G_LW, gy = r => G_TOP + r * G_RH + G_RH / 2;

  let dim = '', glow = '', main = '', nodes = '';
  L.edges.forEach(e => {
    const d = edgePath(e, L);
    const c = laneVar(e.runLane);
    if (lit.has(e.from)) {
      glow += `<path class="ge-glow" d="${d}" style="--c:${c}"/>`;
      main += `<path class="ge lit${e.stub ? ' stub' : ''}" d="${d}" style="--c:${c}"/>`;
    } else dim += `<path class="ge dim${e.stub ? ' stub' : ''}" d="${d}" style="--c:${c}"/>`;
  });
  L.order.forEach((n, r) => {
    const lane = L.laneOf.get(n.sha), c = laneVar(lane);
    const isLit = lit.has(n.sha), isHere = n.sha === headSha, merge = n.parents.length > 1;
    if (isHere) nodes += `<circle class="here-ring" cx="${gx(lane)}" cy="${gy(r)}" r="13" style="--c:${c}"/>`;
    nodes += `<circle class="gn ${isLit ? 'lit' : 'dim'}${merge ? ' merge' : ''}${isHere ? ' here' : ''}" data-sha="${n.sha}" cx="${gx(lane)}" cy="${gy(r)}" r="${merge ? 7.5 : 6}" style="--c:${c}"/>`;
  });
  const svg = `<svg class="g-svg" width="${w}" height="${hgt}" viewBox="0 0 ${w} ${hgt}" xmlns="http://www.w3.org/2000/svg"><defs><filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3.2"/></filter></defs>${dim}${glow}${main}${nodes}</svg>`;

  const rows = h('div', { class: 'g-rows', style: { paddingTop: G_TOP + 'px' } });
  L.order.forEach(n => {
    const lane = L.laneOf.get(n.sha), isLit = lit.has(n.sha), isHere = n.sha === headSha;
    const pills = (g.heads.get(n.sha) || []).map(hd => h('span', {
      class: 'pill' + (hd.name === S.branch && hd.kind === 'branch' ? ' cur' : '') + (hd.kind === 'upstream' ? ' up' : '') + (hd.isDefault ? ' def' : ''),
      style: { '--c': laneVar(lane) }, title: hd.kind === 'upstream' ? 'آخر نسخة في الـ repo الأصلي' : (hd.name === S.branch ? 'الفرع الحالي' : 'اضغط للتحويل لهذا الفرع'),
      onclick: ev => { if (hd.kind === 'branch') { ev.stopPropagation(); switchBranch(hd.name); } },
    }, hd.kind === 'upstream' ? ico('fork', 12) : (hd.name === S.branch ? ico('check', 12) : null), hd.name));
    rows.append(h('div', { class: 'g-row' + (isLit ? '' : ' dim') + (isHere ? ' here' : ''), 'data-sha': n.sha, style: { height: G_RH + 'px' } },
      isHere ? h('span', { class: 'here-tag', style: { '--c': laneVar(lane) } }, ico('pin', 13), 'أنت هنا') : null,
      pills.length ? h('span', { class: 'g-pills' }, pills) : null,
      h('span', { class: 'g-msg', dir: 'auto' }, firstLine(n.msg) || '(من غير رسالة)'),
      h('span', { class: 'g-meta' },
        S.prefs.showAvatars && n.avatar ? h('img', { class: 'av', src: n.avatar + (n.avatar.includes('?') ? '&' : '?') + 's=40', alt: '', loading: 'lazy' }) : null,
        h('span', { dir: 'auto' }, n.name), h('span', { class: 'dot' }, '•'), h('span', null, timeAgo(n.date)), h('code', null, shortSha(n.sha)))));
  });
  const wrap = h('div', { class: 'graph', dir: 'ltr' }, h('div', { class: 'g-svgwrap', html: svg }), rows);
  wrap.addEventListener('click', ev => {
    const t = ev.target.closest('[data-sha]');
    if (t) openCommit(t.getAttribute('data-sha'));
  });
  return { el: wrap, count: L.order.length, litCount: lit.size };
}

/* ملخص ahead/behind لكل فرع مقابل الفرع الأساسي (بيتحمّل لما المستخدم يطلب) */
async function branchDivergence(name) {
  const def = S.repo.default_branch;
  if (name === def) return null;
  try {
    const c = await gh('GET', rp(`/compare/${encodeURIComponent(def)}...${encodeURIComponent(name)}?per_page=1`));
    return { ahead: c.ahead_by, behind: c.behind_by };
  } catch { return null; }
}
