// Turns a file into something to read. Libraries load only when needed.
// A document is { pages?, parts?, text?() }.
//   pages: { n, size(i), draw(i, canvas, scale) } to see it as it is. parts: [{ name, blocks: [{ h, html, text, page? }] }] to read it as text.
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const loaded = {};
const lib = src => loaded[src] ??= new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'lib/' + src; s.onload = ok; s.onerror = () => { delete loaded[src]; no(new Problem('No se ha podido cargar el lector. Revisa la conexión.')); }; document.head.append(s); });
class Problem extends Error {}                     // its message is for the person
const KINDS = { pdf: 'PDF', docx: 'Word', pptx: 'PowerPoint', epub: 'EPUB', txt: 'Texto', md: 'Texto', csv: 'Tabla', tsv: 'Tabla', json: 'Datos', html: 'Web', htm: 'Web', xhtml: 'Web', jpg: 'Imagen', jpeg: 'Imagen', png: 'Imagen', gif: 'Imagen', webp: 'Imagen', heic: 'Imagen', heif: 'Imagen', svg: 'Imagen', bmp: 'Imagen', avif: 'Imagen' };
const OTHER = { doc: 'Word antiguo (.doc). Guárdalo como .docx o PDF', ppt: 'PowerPoint antiguo (.ppt). Guárdalo como .pptx o PDF', xls: 'Excel. Guárdalo como PDF o CSV', xlsx: 'Excel. Guárdalo como PDF o CSV', pages: 'Pages. Expórtalo como PDF', key: 'Keynote. Expórtalo como PDF', numbers: 'Numbers. Expórtalo como PDF', odt: 'LibreOffice. Guárdalo como PDF', odp: 'LibreOffice. Guárdalo como PDF', rtf: 'RTF. Guárdalo como PDF o .docx', mobi: 'Kindle. Conviértelo a EPUB', azw3: 'Kindle. Conviértelo a EPUB' };
function extOf(name, buf) {                        // the name first; if it says nothing, the first bytes
  const e = /\.([a-z0-9]{1,6})$/i.exec(name)?.[1].toLowerCase(); if (e && (KINDS[e] || OTHER[e])) return e;
  const h = String.fromCharCode(...new Uint8Array(buf, 0, Math.min(8, buf.byteLength))); if (h.startsWith('%PDF')) return 'pdf'; if (h.startsWith('\x89PNG')) return 'png'; if (h.startsWith('\xff\xd8')) return 'jpg';
  return new Uint8Array(buf, 0, Math.min(2000, buf.byteLength)).includes(0) ? e || '' : 'txt';
}
function decode(buf) {                             // files saved by Windows in Spain are often Windows-1252
  const b = new Uint8Array(buf); if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b); if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('windows-1252').decode(b); }
}

// ---------- HTML from any origin: cleaned, then cut into blocks ----------
const CLEAN = { USE_PROFILES: { html: true }, FORBID_TAGS: ['style', 'form', 'input', 'button', 'select', 'textarea', 'video', 'audio', 'template', 'dialog'], ALLOWED_ATTR: ['href', 'src', 'alt', 'colspan', 'rowspan', 'start', 'data-pic'], ALLOW_DATA_ATTR: false, RETURN_DOM: true };
const BLOCK = 'p,h1,h2,h3,h4,h5,h6,ul,ol,dl,table,pre,blockquote,figure,hr,div,section,article,main,header,footer,aside,nav,center,details', HOLDER = /^(DIV|SECTION|ARTICLE|MAIN|HEADER|FOOTER|ASIDE|NAV|CENTER|BODY|DETAILS)$/;
async function blocksOf(html, pics = []) {
  await lib('purify.min.js'); const root = DOMPurify.sanitize(html, CLEAN), out = []; let line = '';
  for (const a of root.querySelectorAll('a[href]')) if (/^https?:\/\//i.test(a.getAttribute('href'))) { a.target = '_blank'; a.rel = 'noopener'; } else a.removeAttribute('href');
  for (const i of root.querySelectorAll('img')) { const p = pics[i.dataset.pic]; if (p) i.src = p; i.removeAttribute('data-pic'); if (!/^(blob:|data:image\/)/.test(i.getAttribute('src') || '')) i.replaceWith(i.alt ? `[${i.alt}]` : ''); }
  const push = (el, html) => { const text = el.textContent.replace(/\s+/g, ' ').trim(); if (text || el.tagName === 'HR' || el.tagName === 'IMG' || el.querySelector('img')) out.push({ h: +/^H([1-6])$/.exec(el.tagName)?.[1] || 0, html, text }); };
  const flush = () => { if (!line.trim()) { line = ''; return; } const p = document.createElement('p'); p.innerHTML = line; line = ''; push(p, p.outerHTML); };
  const walk = n => { for (const c of n.childNodes) {
    if (c.nodeType === 3) line += esc(c.data); else if (c.nodeType !== 1) continue;
    else if (HOLDER.test(c.tagName) || (!c.matches(BLOCK) && c.querySelector(BLOCK))) { flush(); walk(c); flush(); } else if (c.matches(BLOCK)) { flush(); push(c, c.outerHTML); } else line += c.outerHTML;
  } };
  walk(root); flush(); return out;
}
// Parts: by the highest heading that appears at least twice; very long ones are cut so that every page turns fast
function partsOf(blocks, title = 'Inicio') {
  let level = 0; for (let l = 1; l <= 3 && !level; l++) if (blocks.filter(b => b.h === l).length > 1) level = l;
  const parts = []; for (const b of blocks) { if (!parts.length || (level && b.h && b.h <= level && parts.at(-1).blocks.some(x => !x.h))) parts.push({ name: b.h ? b.text : title, blocks: [] }); parts.at(-1).blocks.push(b); }
  return cutLong(parts);
}
function cutLong(parts) {
  const out = []; for (const p of parts) { let cur = null, size = 0, k = 1; for (const b of p.blocks) { if (!cur || size > 60000 || cur.blocks.length >= 350) { cur = { ...p, name: cur ? `${p.name} (${++k})` : p.name, blocks: [], cut: k > 1 }; out.push(cur); size = 0; } cur.blocks.push(b); size += b.text.length; } }
  return out;
}

// ---------- Plain text ----------
const CHAPTER = /^(chapter|cap[ií]tulo|act|acto|scene|escena|part|parte|book|libro|letter|carta|stave)\s+([ivxlcdm]+|\d+|[a-záéíóú]+)\b.{0,60}$/i;
const flow = p => { const a = p.split('\n'), head = a.slice(0, -1); return head.length && head.filter(l => l.length > 55).length >= head.length * .6 ? a.map(l => l.trim()).join(' ') : p; };   // lines cut by the editor run on; verse stays
function textBlocks(t) {
  t = t.replace(/\r\n?/g, '\n').replace(/\t/g, '  '); let ps = t.split(/\n[ \t]*\n+/); if (ps.length < 3 && t.length > 1500) ps = t.split('\n');
  return ps.map(p => p.replace(/^\n+|\s+$/g, '')).filter(p => p.trim()).map(p => { const h = CHAPTER.test(p.trim()) ? 2 : 0, s = flow(p); return { h, html: h ? `<h2>${esc(s.trim())}</h2>` : `<p>${esc(s)}</p>`, text: s, lines: s.includes('\n') }; });
}
function csvRows(text) {
  const t = text.replace(/^\ufeff/, ''), bare = t.slice(0, 5000).replace(/"[^"]*"/g, ''), sep = [';', '\t', ','].map(c => [bare.split(c).length, c]).sort((a, b) => b[0] - a[0])[0][1], rows = [[]]; let v = '', q = false;
  for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c !== '"') v += c; else if (t[i + 1] === '"') { v += c; i++; } else q = false; } else if (c === '"' && !v) q = true; else if (c === sep) { rows.at(-1).push(v); v = ''; } else if (c === '\n') { rows.at(-1).push(v.replace(/\r$/, '')); v = ''; rows.push([]); } else v += c; }
  rows.at(-1).push(v); return rows.filter(r => r.some(x => x.trim()));
}
function csvParts(text) {
  const [head, ...rows] = csvRows(text); if (!head) return []; const th = `<tr>${head.map(c => `<th>${esc(c)}</th>`).join('')}</tr>`, parts = [];
  for (let i = 0; i < Math.max(1, rows.length); i += 200) { const part = { name: `Filas ${i + 1} a ${Math.min(rows.length, i + 200) || 1}`, blocks: [] }; for (let j = i; j < Math.min(rows.length, i + 200) || j === i; j += 20) { const some = rows.slice(j, Math.min(j + 20, i + 200)); part.blocks.push({ h: 0, html: `<table>${th}${some.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table>`, text: [j ? '' : head.join(' '), ...some.map(r => r.join(' '))].join(' ') }); if (j + 20 >= rows.length) break; } parts.push(part); }
  return parts;
}

// ---------- Zip files: PowerPoint and EPUB ----------
const unzip = async buf => { await lib('jszip.min.js'); try { return await JSZip.loadAsync(buf); } catch { throw new Problem('El fichero está dañado o no es del tipo que dice su nombre.'); } };
const xml = async (zip, p) => { const f = zip.file(p); return f ? new DOMParser().parseFromString(await f.async('string'), 'application/xml') : null; };
const named = (n, name) => [...n.getElementsByTagName('*')].filter(e => e.localName === name);
const join = (base, rel) => { const out = base.split('/').slice(0, -1); let r = rel.split('#')[0]; try { r = decodeURIComponent(r); } catch { /* as it is */ } if (r.startsWith('/')) return r.slice(1); for (const s of r.split('/')) if (s === '..') out.pop(); else if (s && s !== '.') out.push(s); return out.join('/'); };
const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml' };
function picker(zip, urls) {                       // pictures of the file, each made once
  const seen = new Map(); return async path => { if (!seen.has(path)) { const f = zip.file(path), m = MIME[path.split('.').pop().toLowerCase()]; let u = null; if (f && m) { u = URL.createObjectURL(new Blob([await f.async('arraybuffer')], { type: m })); urls.push(u); } seen.set(path, u); } return seen.get(path); };
}
async function readPptx(buf, urls) {
  const zip = await unzip(buf), pic = picker(zip, urls), deck = await xml(zip, 'ppt/presentation.xml'), rels = async p => { const d = await xml(zip, p.replace(/([^/]+)$/, '_rels/$1.rels')); return new Map((d ? named(d, 'Relationship') : []).map(r => [r.getAttribute('Id'), join(p, r.getAttribute('Target') || '')])); };
  if (!deck) throw new Problem('Este PowerPoint no se puede leer.'); const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', all = await rels('ppt/presentation.xml'), parts = [];
  for (const [i, id] of named(deck, 'sldId').entries()) {
    const path = all.get(id.getAttributeNS(R, 'id')), d = path && await xml(zip, path); if (!d) continue; const own = await rels(path), blocks = []; let name = '';
    const words = p => named(p, 'r').concat(named(p, 'br'), named(p, 'fld')).length ? [...p.childNodes].map(r => r.localName === 'br' ? ' ' : r.localName === 'r' || r.localName === 'fld' ? named(r, 't').map(t => t.textContent).join('') : '').join('').trim() : '';
    for (const e of named(d, 'sp').concat(named(d, 'graphicFrame'), named(d, 'pic')).sort((a, b) => a.compareDocumentPosition(b) & 4 ? -1 : 1)) {
      if (e.localName === 'pic') { const b = named(e, 'blip')[0], u = b && await pic(own.get(b.getAttributeNS(R, 'embed')) || ''); if (u) blocks.push({ h: 0, html: `<img src="${u}" alt="">`, text: '' }); continue; }
      const tbl = named(e, 'tbl')[0]; if (tbl) { const rows = named(tbl, 'tr').map(r => named(r, 'tc').map(c => named(c, 'p').map(words).join(' '))); blocks.push({ h: 0, html: `<table>${rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table>`, text: rows.flat().join(' ') }); continue; }
      const kind = named(e, 'ph')[0]?.getAttribute('type'), ps = named(e, 'p').map(words).filter(Boolean); if (!ps.length || /^(sldNum|dt|ftr)$/.test(kind) || (ps.length === 1 && ps[0] === String(i + 1))) continue;
      if (/^(title|ctrTitle)$/.test(kind) && !name) { name = ps.join(' '); blocks.unshift({ h: 2, html: `<h2>${esc(name)}</h2>`, text: name }); } else for (const p of ps) blocks.push({ h: 0, html: `<p>${esc(p)}</p>`, text: p });
    }
    if (!name) { const b = blocks.find(b => b.text); if (b) { name = b.text.slice(0, 60); if (b.text.length < 90 && !b.html.startsWith('<table')) { b.h = 2; b.html = `<h2>${esc(b.text)}</h2>`; } } } if (!blocks.length) blocks.push({ h: 0, html: '<p>(Diapositiva sin texto)</p>', text: '' }); parts.push({ name: `${i + 1}. ${name || 'Diapositiva'}`, blocks, plain: true });
  }
  return parts;
}
async function readEpub(buf, urls) {
  const zip = await unzip(buf); if (zip.file('META-INF/rights.xml')) throw new Problem('Este libro tiene protección anticopia (DRM) y solo se abre en su propia app.');
  const opfAt = named(await xml(zip, 'META-INF/container.xml') || new Document(), 'rootfile')[0]?.getAttribute('full-path'), opf = opfAt && await xml(zip, opfAt); if (!opf) throw new Problem('Este EPUB no se puede leer.');
  const pic = picker(zip, urls), items = new Map(named(opf, 'item').map(i => [i.getAttribute('id'), { path: join(opfAt, i.getAttribute('href') || ''), type: i.getAttribute('media-type'), nav: /\bnav\b/.test(i.getAttribute('properties') || '') }])), titles = new Map();
  const nav = [...items.values()].find(i => i.nav), ncx = [...items.values()].find(i => i.type === 'application/x-dtbncx+xml');
  if (nav) { const d = await xml(zip, nav.path); for (const a of d ? named(d, 'a') : []) { const p = join(nav.path, a.getAttribute('href') || ''); if (!titles.has(p)) titles.set(p, a.textContent.replace(/\s+/g, ' ').trim()); } }
  if (!titles.size && ncx) { const d = await xml(zip, ncx.path); for (const n of d ? named(d, 'navPoint') : []) { const p = join(ncx.path, named(n, 'content')[0]?.getAttribute('src') || ''); if (!titles.has(p)) titles.set(p, named(n, 'text')[0]?.textContent.trim() || ''); } }
  const parts = []; for (const ref of named(opf, 'itemref')) {
    const it = items.get(ref.getAttribute('idref')), f = it && !it.nav && zip.file(it.path); if (!f) continue; const d = new DOMParser().parseFromString(await f.async('string'), 'text/html'), pics = [];
    for (const i of d.querySelectorAll('img,image')) { const src = i.getAttribute('src') || i.getAttribute('xlink:href') || i.getAttribute('href') || '', u = src && await pic(join(it.path, src)), n = d.createElement('img'); if (!u) continue; n.dataset.pic = pics.push(u) - 1; n.alt = i.getAttribute('alt') || ''; (i.closest('svg') || i).replaceWith(n); }
    const blocks = await blocksOf(d.body.innerHTML, pics); if (!blocks.length) continue; const name = titles.get(it.path) || blocks.find(b => b.h)?.text;
    if (!name && parts.length && blocks.length < 4 && blocks.every(b => b.text)) parts.at(-1).blocks.push(...blocks); else parts.push({ name: name || (parts.length ? `Parte ${parts.length + 1}` : 'Portada'), blocks });
  }
  return cutLong(parts);
}

// ---------- PDF ----------
// willReadFrequently: Safari's engine misplaced half of the text when the canvas was drawn by the graphics card
async function openPdf(buf, askPassword) {
  await lib('pdf.min.js'); pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('lib/pdf.worker.min.js', document.baseURI).href;
  const task = pdfjsLib.getDocument({ data: buf.slice(0), isEvalSupported: false }); let quit = false;
  task.onPassword = async (give, why) => { const p = await askPassword(why === 2); if (p == null) { quit = true; task.destroy(); } else give(p); };
  let pdf; try { pdf = await task.promise; } catch (e) { console.error(e); throw new Problem(quit ? '' : 'Este PDF está dañado y no se puede abrir.'); }
  const sizes = []; const page = async i => { const p = await pdf.getPage(i + 1); if (!sizes[i]) { const v = p.getViewport({ scale: 1 }); sizes[i] = { w: v.width, h: v.height }; } return p; }; await page(0); let text;
  return {
    pages: { n: pdf.numPages, size: i => sizes[i] || sizes[0], async draw(i, canvas, scale) { const p = await page(i), v = p.getViewport({ scale }); canvas.width = Math.floor(v.width); canvas.height = Math.floor(v.height); await p.render({ canvasContext: canvas.getContext('2d', { alpha: false, willReadFrequently: true }), viewport: v }).promise; } },
    text: say => text ??= pdfText(pdf, say).catch(e => { text = null; throw e; }), outline: () => outlineOf(pdf), close: () => task.destroy(),
  };
}
async function outlineOf(pdf) {
  const top = await pdf.getOutline().catch(() => null) || [], list = top.length === 1 && top[0].items?.length ? [top[0], ...top[0].items] : top, out = [];
  for (const o of list) try { const d = typeof o.dest === 'string' ? await pdf.getDestination(o.dest) : o.dest; if (d?.[0] == null) continue; out.push({ name: o.title.replace(/\s+/g, ' ').trim() || 'Sin título', page: typeof d[0] === 'number' ? d[0] : await pdf.getPageIndex(d[0]) }); } catch { /* an entry that leads nowhere */ }
  return out.sort((a, b) => a.page - b.page);
}
const norm = s => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
async function pdfText(pdf, say) {
  const pages = [], sizes = new Map();
  for (let i = 1; i <= pdf.numPages; i++) {
    if (i % 10 === 0) say?.(i, pdf.numPages); const p = await pdf.getPage(i), c = await p.getTextContent(), ls = []; let l = null, end = true;
    for (const t of c.items) {
      const h = Math.hypot(t.transform[2], t.transform[3]), [x, y] = [t.transform[4], t.transform[5]];
      if (t.str.trim()) { if (end || !l || Math.abs(y - l.y) > Math.max(h, l.h) * .6) ls.push(l = { s: '', x, y, h, x2: x }); else if (x - l.x2 > h * .25 && !/\s$/.test(l.s) && !/^\s/.test(t.str)) l.s += ' '; l.s += t.str; l.h = Math.max(l.h, h); l.x2 = x + t.width; end = false; const k = Math.round(h * 2) / 2; sizes.set(k, (sizes.get(k) || 0) + t.str.length); }
      else if (l && t.str) l.s += ' ';
      if (t.hasEOL) end = true;
    }
    for (const x of ls) x.s = x.s.replace(/\s+/g, ' ').trim(); pages.push(ls.filter(x => x.s)); p.cleanup();
  }
  const body = [...sizes].sort((a, b) => b[1] - a[1])[0]?.[0] || 10, count = new Map(), key = l => l.s.replace(/\d+/g, '#').toLowerCase(), edge = ls => { const o = [...ls].sort((a, b) => b.y - a.y); return new Set([...o.slice(0, 2), ...o.slice(-2)]); };
  // what repeats at the top or the bottom of the pages (title, number) is not part of the text
  const edges = pages.map(edge); for (const e of edges) for (const k of new Set([...e].map(key))) count.set(k, (count.get(k) || 0) + 1);
  const blocks = []; let cur = null, full = false; const close = () => { if (cur) { const t = cur.t.trim(); if (t) blocks.push({ h: cur.h, page: cur.page, text: t, html: cur.h ? `<h3>${esc(t)}</h3>` : `<p>${esc(t)}</p>` }); cur = null; } };
  pages.forEach((ls, page) => {
    const keep = ls.filter(l => !(edges[page].has(l) && (/^[-–—\s]*(p[aá]g(ina|e)?\.?\s*)?\d{1,4}[-–—\s]*$/i.test(l.s) || (pages.length > 2 && count.get(key(l)) >= Math.max(3, pages.length * .3)))));
    const long = keep.filter(l => l.h < body * 1.2), right = Math.max(0, ...long.map(l => l.x2)), gaps = keep.slice(1).map((l, i) => keep[i].y - l.y).filter(g => g > body * .7 && g < body * 3).sort((a, b) => a - b), step = gaps[gaps.length >> 1] || body * 1.3, left = Math.min(...long.map(l => l.x)); let prev = null;
    for (const l of keep) {
      const h = l.h > body * 1.18 && l.s.length < 140 ? 3 : 0, runs = cur && cur.h === h && !/[.!?:;»”"]$/.test(cur.t) && (/^\p{Ll}/u.test(l.s) || (!prev && !h && full && l.x - left < body * .5)), down = prev && prev.y - l.y;
      const item = /^([•●▪◦‣■–]|\d{1,3}[.)]|[a-hA-H][.)])\s/.test(l.s);
      const same = cur && cur.h === h && !item && (prev ? (down > 0 ? down < step * 1.45 + (h ? l.h : 0) && (h || prev.x2 > right - (right - prev.x) * .22 || runs) && !(l.x - prev.x > body * .8 && l.x - prev.x < body * 5 && !runs) : runs) : runs);
      if (!same) { close(); cur = { t: l.s, h, page }; } else cur.t = /\p{Ll}-$/u.test(cur.t) && /^\p{Ll}/u.test(l.s) ? cur.t.slice(0, -1) + l.s : cur.t + ' ' + l.s;
      prev = l;
    }
    if (prev) full = prev.x2 > right - body * 2;
  });
  close(); if (blocks.reduce((n, b) => n + b.text.length, 0) < 20) return [];
  const list = await outlineOf(pdf), starts = []; for (const o of list) { let i = blocks.findIndex(b => b.page === o.page && norm(b.text).startsWith(norm(o.name).slice(0, 40))); if (i < 0) i = blocks.findIndex(b => b.page >= o.page); if (i >= 0 && i > (starts.at(-1)?.i ?? -1)) starts.push({ i, name: o.name }); }
  if (starts.length > 1) { if (starts[0].i) starts.unshift({ i: 0, name: 'Inicio' }); return cutLong(starts.map((s, k) => ({ name: s.name, blocks: blocks.slice(s.i, starts[k + 1]?.i) }))); }
  const parts = []; for (const b of blocks) { const k = Math.floor(b.page / 10); if (parts.at(-1)?.k !== k) parts.push({ k, name: pages.length <= 10 ? 'Texto' : `Páginas ${k * 10 + 1} a ${Math.min(pages.length, k * 10 + 10)}`, blocks: [], plain: true }); parts.at(-1).blocks.push(b); }
  return cutLong(parts).map(p => ({ ...p, plain: true }));
}

// ---------- Pictures ----------
async function openImage(buf, ext) {
  const url = URL.createObjectURL(new Blob([buf], { type: MIME[ext] || 'image/' + ext })), im = new Image(); im.src = url;
  try { await im.decode(); } catch { URL.revokeObjectURL(url); throw new Problem('Este navegador no puede mostrar esa imagen.'); } const w = im.naturalWidth || 800, h = im.naturalHeight || 800;
  return { image: true, pages: { n: 1, size: () => ({ w, h }), async draw(i, c, s) { c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(h * s)); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); } }, close: () => URL.revokeObjectURL(url) };
}

async function readDoc(name, buf, askPassword, known) {
  const ext = known || extOf(name, buf); if (ext === 'lib') { const parts = await sectionParts(buf); if (!parts.length) throw new Problem('Este documento no tiene texto.'); return { parts, close() {} }; } if (OTHER[ext]) throw new Problem(`No puedo abrir ficheros de ${OTHER[ext]}.`); if (!KINDS[ext]) throw new Problem('No puedo abrir este tipo de fichero.');
  if (ext === 'pdf') return openPdf(buf, askPassword); if (KINDS[ext] === 'Imagen') return openImage(buf, ext);
  const urls = [], title = name.replace(/\.[^.]+$/, ''); let parts;
  if (ext === 'docx') { await lib('mammoth.browser.min.js'); let r; try { r = await mammoth.convertToHtml({ arrayBuffer: buf }); } catch (e) { console.error(e); throw new Problem('Este Word está dañado, protegido o no se puede leer.'); } parts = partsOf(await blocksOf(r.value), title); }
  else if (ext === 'pptx') parts = await readPptx(buf, urls); else if (ext === 'epub') parts = await readEpub(buf, urls);
  else if (ext === 'csv' || ext === 'tsv') parts = csvParts(decode(buf));
  else if (ext === 'md') { await lib('marked.min.js'); parts = partsOf(await blocksOf(marked.parse(decode(buf))), title); }
  else if (ext === 'json') { let t = decode(buf); try { t = JSON.stringify(JSON.parse(t), null, 2); } catch { /* as it is */ } parts = cutLong([{ name: title, blocks: t.split('\n').reduce((a, l, i) => { if (i % 40) a[a.length - 1] += '\n' + l; else a.push(l); return a; }, []).map(x => ({ h: 0, html: `<pre>${esc(x)}</pre>`, text: x })) }]); }
  else if (/htm/.test(ext)) parts = partsOf(await blocksOf(decode(buf)), title); else parts = partsOf(textBlocks(decode(buf)), title);
  if (!parts.length) throw new Problem('Este fichero no tiene nada que leer.');
  return { parts, close: () => urls.forEach(u => URL.revokeObjectURL(u)) };
}
