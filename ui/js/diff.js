'use strict';
/* ============ مقارنة الأسطر (LCS) ============ */
function splitLines(t) {
  if (t == null || t === '') return [];
  const l = t.replace(/\r\n/g, '\n').split('\n');
  if (l[l.length - 1] === '') l.pop();
  return l;
}
/* يرجّع مصفوفة عمليات: {t:'=', l} | {t:'-', l} | {t:'+', l} */
function diffLines(a, b) {
  let s = 0;
  while (s < a.length && s < b.length && a[s] === b[s]) s++;
  let ea = a.length, eb = b.length;
  while (ea > s && eb > s && a[ea - 1] === b[eb - 1]) { ea--; eb--; }
  const A = a.slice(s, ea), B = b.slice(s, eb);
  const n = A.length, m = B.length;
  const ops = [];
  for (let i = 0; i < s; i++) ops.push({ t: '=', l: a[i] });
  if (n * m > 4000000) {
    A.forEach(l => ops.push({ t: '-', l }));
    B.forEach(l => ops.push({ t: '+', l }));
  } else if (n === 0 || m === 0) {
    A.forEach(l => ops.push({ t: '-', l }));
    B.forEach(l => ops.push({ t: '+', l }));
  } else {
    const W = m + 1;
    const dp = new Uint32Array((n + 1) * W);
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        dp[i * W + j] = A[i] === B[j] ? dp[(i + 1) * W + j + 1] + 1 : Math.max(dp[(i + 1) * W + j], dp[i * W + j + 1]);
      }
    }
    let i = 0, j = 0;
    while (i < n && j < m) {
      if (A[i] === B[j]) { ops.push({ t: '=', l: A[i] }); i++; j++; }
      else if (dp[(i + 1) * W + j] >= dp[i * W + j + 1]) { ops.push({ t: '-', l: A[i++] }); }
      else { ops.push({ t: '+', l: B[j++] }); }
    }
    while (i < n) ops.push({ t: '-', l: A[i++] });
    while (j < m) ops.push({ t: '+', l: B[j++] });
  }
  for (let i = ea; i < a.length; i++) ops.push({ t: '=', l: a[i] });
  return ops;
}

/* عرض الفروقات كـ HTML مع طي الأسطر المتشابهة */
function renderOps(ops, ctx = 3) {
  const keep = new Array(ops.length).fill(false);
  ops.forEach((o, i) => { if (o.t !== '=') for (let k = Math.max(0, i - ctx); k <= Math.min(ops.length - 1, i + ctx); k++) keep[k] = true; });
  let ln1 = 0, ln2 = 0, out = '', skipped = 0, added = 0, removed = 0, lines = 0;
  const flush = () => { if (skipped) { out += `<div class="dl skip"><span class="n"></span><span class="n"></span><span class="c">… ${skipped} سطر متشابه …</span></div>`; skipped = 0; } };
  ops.forEach((o, i) => {
    if (o.t !== '+') ln1++;
    if (o.t !== '-') ln2++;
    if (o.t === '+') added++;
    if (o.t === '-') removed++;
    if (!keep[i]) { skipped++; return; }
    flush();
    if (++lines > 1500) return;
    const cls = o.t === '+' ? 'add' : o.t === '-' ? 'del' : 'eq';
    out += `<div class="dl ${cls}"><span class="n">${o.t === '+' ? '' : ln1}</span><span class="n">${o.t === '-' ? '' : ln2}</span><span class="s">${o.t === '=' ? '&nbsp;' : o.t}</span><span class="c">${esc(o.l) || '&nbsp;'}</span></div>`;
  });
  flush();
  if (lines > 1500) out += '<div class="dl skip"><span class="c">… الباقي مخفي (الملف كبير) …</span></div>';
  return { html: `<div class="diff" dir="ltr">${out}</div>`, added, removed };
}

/* patch جاهز من GitHub API */
function renderPatch(patch) {
  if (!patch) return '<div class="diff-note">مفيش عرض للتغيير (ملف ثنائي أو كبير جدًا).</div>';
  const lines = patch.split('\n');
  let out = '', n = 0;
  for (const l of lines) {
    if (++n > 2500) { out += '<div class="dl skip"><span class="c">… الباقي مخفي …</span></div>'; break; }
    const cls = l.startsWith('@@') ? 'hunk' : l[0] === '+' ? 'add' : l[0] === '-' ? 'del' : 'eq';
    out += `<div class="dl ${cls}"><span class="c">${esc(l) || '&nbsp;'}</span></div>`;
  }
  return `<div class="diff" dir="ltr">${out}</div>`;
}

/* دمج بعلامات تعارض بين نسختين (للحل اليدوي) */
function markerMerge(baseText, headText, baseName = 'base', headName = 'head') {
  const ops = diffLines(splitLines(baseText), splitLines(headText));
  const out = [];
  let dels = [], adds = [];
  const flush = () => {
    if (dels.length || adds.length) {
      out.push('<<<<<<< ' + baseName, ...dels, '=======', ...adds, '>>>>>>> ' + headName);
      dels = []; adds = [];
    }
  };
  for (const o of ops) {
    if (o.t === '=') { flush(); out.push(o.l); }
    else if (o.t === '-') dels.push(o.l);
    else adds.push(o.l);
  }
  flush();
  return out.join('\n') + '\n';
}

/* ============ ماركداون (آمن وبسيط) ============ */
function mdInline(s, ctx) {
  s = esc(s);
  const codes = [];
  s = s.replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+&quot;[^&]*&quot;)?\)/g, (_, alt, url) => `<img alt="${alt}" src="${mdUrl(url, ctx, true)}">`);
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+&quot;[^&]*&quot;)?\)/g, (_, t, url) => `<a href="${mdUrl(url, ctx)}" target="_blank" rel="noopener noreferrer">${t}</a>`);
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/__([^_]+)__/g, '<strong>$1</strong>');
  s = s.replace(/(^|[\s(])\*([^*\s][^*]*)\*(?=[\s).,!?:;]|$)/g, '$1<em>$2</em>').replace(/(^|[\s(])_([^_\s][^_]*)_(?=[\s).,!?:;]|$)/g, '$1<em>$2</em>');
  s = s.replace(/~~([^~]+)~~/g, '<del>$1</del>');
  s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[+i]}</code>`);
  return s;
}
function mdUrl(url, ctx, isImg) {
  url = url.replace(/&amp;/g, '&');
  if (/^(https?:|mailto:)/i.test(url)) return esc(url);
  if (/^[a-z][a-z0-9+.-]*:/i.test(url)) return '#';
  if (url.startsWith('#')) return esc(url);
  if (ctx && ctx.repo) {
    const p = url.startsWith('/') ? url.slice(1) : joinPath(ctx.dir || '', url);
    return esc(isImg ? `https://raw.githubusercontent.com/${ctx.repo}/${ctx.ref}/${p}` : `https://github.com/${ctx.repo}/blob/${ctx.ref}/${p}`);
  }
  return '#';
}
function mdToHtml(src, ctx) {
  const lines = String(src).replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let i = 0, para = [];
  const flushPara = () => { if (para.length) { out.push('<p>' + mdInline(para.join(' '), ctx) + '</p>'); para = []; } };
  while (i < lines.length) {
    const line = lines[i];
    const fence = line.match(/^\s*(```|~~~)\s*([\w+-]*)/);
    if (fence) {
      flushPara();
      const buf = []; i++;
      while (i < lines.length && !lines[i].trim().startsWith(fence[1])) buf.push(lines[i++]);
      i++;
      out.push(`<pre dir="ltr"><code>${esc(buf.join('\n'))}</code></pre>`);
      continue;
    }
    const hd = line.match(/^(#{1,6})\s+(.*?)\s*#*\s*$/);
    if (hd) { flushPara(); out.push(`<h${hd[1].length}>${mdInline(hd[2], ctx)}</h${hd[1].length}>`); i++; continue; }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) { flushPara(); out.push('<hr>'); i++; continue; }
    if (/^\s*>/.test(line)) {
      flushPara();
      const buf = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) buf.push(lines[i++].replace(/^\s*>\s?/, ''));
      out.push('<blockquote>' + mdToHtml(buf.join('\n'), ctx) + '</blockquote>');
      continue;
    }
    if (/^\s*\|.*\|\s*$/.test(line) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(lines[i + 1])) {
      flushPara();
      const cells = r => r.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
      const head = cells(line); i += 2;
      let t = '<div class="tbl"><table><thead><tr>' + head.map(c => `<th>${mdInline(c, ctx)}</th>`).join('') + '</tr></thead><tbody>';
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) { t += '<tr>' + cells(lines[i++]).map(c => `<td>${mdInline(c, ctx)}</td>`).join('') + '</tr>'; }
      out.push(t + '</tbody></table></div>');
      continue;
    }
    const li = line.match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);
    if (li) {
      flushPara();
      const ordered = /\d/.test(li[2]);
      const items = [];
      while (i < lines.length) {
        const m = lines[i].match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);
        if (!m) { if (/^\s{2,}\S/.test(lines[i]) && items.length) { items[items.length - 1].text += ' ' + lines[i].trim(); i++; continue; } break; }
        const task = m[3].match(/^\[( |x|X)\]\s+(.*)$/);
        items.push({ indent: m[1].length, text: task ? task[2] : m[3], task: task ? task[1] !== ' ' : null });
        i++;
      }
      const tag = ordered ? 'ol' : 'ul';
      let html = `<${tag}>`;
      items.forEach(it => { html += `<li style="margin-inline-start:${Math.min(it.indent, 8) * 6}px">${it.task === null ? '' : `<input type="checkbox" disabled ${it.task ? 'checked' : ''}> `}${mdInline(it.text, ctx)}</li>`; });
      out.push(html + `</${tag}>`);
      continue;
    }
    if (!line.trim()) { flushPara(); i++; continue; }
    para.push(line.trim()); i++;
  }
  flushPara();
  return out.join('\n');
}
