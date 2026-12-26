// The library as data: every document becomes sections of Markdown, saved as JSON (which can be opened here again) or as Markdown.
const LIBRARY = 'visor-biblioteca';
const mdEsc = s => s.replace(/[\\`*<]/g, '\\$&').replace(/(^|[^\p{L}\p{N}])_|_(?![\p{L}\p{N}])/gu, m => m.replace('_', '\\_')).replace(/\](?=[([])/g, '\\]');
const lineEsc = s => s.replace(/^(\s*)([#>+-])(?=\s|$|#)/, '$1\\$2').replace(/^(\s*\d+)([.)])(?=\s)/, '$1\\$2').replace(/^(\s*)([-=]{3,}\s*)$/, '$1\\$2');
function inlineMd(n) {
  let s = ''; for (const c of n.childNodes) {
    if (c.nodeType === 3) { s += mdEsc(c.data.replace(/\s+/g, ' ')); continue; } if (c.nodeType !== 1) continue; const t = c.tagName, x = () => inlineMd(c), wrap = m => { const v = x(), k = v.trim(); return k ? v.replace(k, () => m + k + m) : v; };
    if (t === 'BR') s += '  \n'; else if (t === 'IMG') s += c.alt ? `[${mdEsc(c.alt)}]` : ''; else if (t === 'STRONG' || t === 'B') s += wrap('**'); else if (t === 'EM' || t === 'I') s += wrap('*'); else if (t === 'CODE') s += '`' + c.textContent.replace(/`/g, "'") + '`';
    else if (t === 'A' && c.getAttribute('href')) s += `[${x()}](${c.getAttribute('href').replace(/[()\s]/g, encodeURIComponent)})`; else s += (c.matches(BLOCK) ? ' ' : '') + x();
  } return s;
}
function blockMd(e, depth = 0) {
  const t = e.tagName, h = /^H([1-6])$/.exec(t); if (h) { const s = inlineMd(e).replace(/\s+/g, ' ').trim(); return s && '#'.repeat(Math.min(6, Math.max(3, +h[1]))) + ' ' + s; }
  if (t === 'HR') return '---'; if (t === 'PRE') return '```\n' + e.textContent.replace(/\n$/, '').replace(/```/g, "'''") + '\n```';
  if (t === 'BLOCKQUOTE') return [...(e.querySelector(BLOCK) ? e.children : [e])].map(c => c === e ? lineEsc(inlineMd(e).trim()) : blockMd(c)).filter(Boolean).join('\n\n').split('\n').map(l => '> ' + l).join('\n');
  if (t === 'UL' || t === 'OL') return [...e.children].filter(c => c.tagName === 'LI').map((li, i) => { const m = t === 'OL' ? `${(+e.getAttribute('start') || 1) + i}. ` : '- ', c = li.cloneNode(true), subs = [...c.children].filter(x => /^(UL|OL)$/.test(x.tagName)); subs.forEach(x => x.remove()); return m + lineEsc(inlineMd(c).replace(/\s*\n\s*|\s{2,}/g, ' ').trim()) + subs.map(x => '\n' + blockMd(x).split('\n').map(l => ' '.repeat(m.length) + l).join('\n')).join(''); }).join('\n');
  if (t === 'TABLE') { const rows = [...e.rows].map(r => [...r.cells].map(c => inlineMd(c).replace(/\s+/g, ' ').trim().replace(/\|/g, '\\|'))), n = Math.max(0, ...rows.map(r => r.length)); if (!n) return ''; const row = r => `| ${Array.from({ length: n }, (_, i) => r[i] || ' ').join(' | ')} |`; return [row(rows[0]), `|${' --- |'.repeat(n)}`, ...rows.slice(1).map(row)].join('\n'); }
  return inlineMd(e).split('\n').map(l => lineEsc(l.replace(/^\s+/, ''))).join('\n').trim();
}
const holder = document.implementation.createHTMLDocument('');            // nothing inside it loads or runs
function toMd(b) { if (b.lines) return b.text.split('\n').map(l => lineEsc(mdEsc(l.trimEnd()))).join('  \n'); const d = holder.createElement('div'); d.innerHTML = b.html; return [...d.children].map(c => blockMd(c)).filter(Boolean).join('\n\n'); }
const wordsIn = s => (s.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) || []).length, same = (a, b) => a.replace(/\W+/g, '').toLowerCase() === b.replace(/\W+/g, '').toLowerCase();
// parts of the reader → { title, pages?, text }. The heading that gives a section its name is not repeated in its text.
const sectionsOf = parts => parts.map(p => { let bs = p.blocks; if (bs[0]?.h && same(bs[0].text, p.name.replace(/^\d+\. /, ''))) bs = bs.slice(1); const pages = p.blocks.map(b => b.page).filter(n => n != null); return { title: p.name, ...(pages.length ? { pages: [Math.min(...pages) + 1, Math.max(...pages) + 1] } : {}), text: bs.reduce((s, b) => { const m = toMd(b); if (!m) return s; return s + (s ? '\n\n' : '') + m; }, '') }; });
const wordCountOf = parts => parts.reduce((n, p) => n + p.blocks.reduce((k, b) => k + wordsIn(b.text), 0), 0);
const picturesOf = parts => parts.reduce((n, p) => n + p.blocks.reduce((k, b) => k + (b.html.match(/<img\b/g) || []).length, 0), 0);
const titleOf = name => name.replace(/\.[^.]+$/, '');
const infoOf = d => [d.type, d.pages && `${d.pages} ${d.pages === 1 ? 'página' : 'páginas'}`, `${d.words.toLocaleString('es-ES')} palabras`].filter(Boolean).join(', ');
const docMd = d => `# ${mdEsc(d.title)}\n\n*${mdEsc(d.file)} (${infoOf(d)})*\n\n${d.sections.map(s => (d.sections.length > 1 ? `## ${mdEsc(s.title)}\n\n` : '') + s.text).join('\n\n').trim()}\n`;
const allMd = (name, docs) => docs.length === 1 ? docMd(docs[0]) : `# ${mdEsc(name)}\n\n${docs.map((d, i) => `${i + 1}. ${mdEsc(d.title)} (${infoOf(d)})`).join('\n')}\n\n${docs.map(d => '---\n\n' + docMd(d)).join('\n')}`;
const safeName = s => s.replace(/[\\/:*?"<>|#%\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90) || 'Biblioteca';
const to64 = buf => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => no(r.error); r.readAsDataURL(new Blob([buf])); });
const from64 = s => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; };
// Written one document at a time, so that a big library does not need one huge text in memory
const jsonFile = (name, docs) => new Blob([`{\n"format": "${LIBRARY}",\n"version": 1,\n"name": ${JSON.stringify(name)},\n"exported": "${new Date().toISOString()}",\n"documents": [\n`, ...docs.flatMap((d, i) => [i ? ',\n' : '', JSON.stringify(d, null, 1)]), '\n]\n}\n'], { type: 'application/json' });
async function zipOf(docs, ext, make) { await lib('jszip.min.js'); const z = new JSZip(), used = new Set(); for (const d of docs) { const n = safeName(d.title); let k = n; for (let i = 2; used.has(k.toLowerCase()); i++) k = `${n} (${i})`; used.add(k.toLowerCase()); z.file(`${k}.${ext}`, await make(d)); } return z.generateAsync({ type: 'blob', compression: 'DEFLATE' }); }
// EPUB 3 with an index for older readers too. Each section is one chapter.
async function epubOf(d) {
  await lib('jszip.min.js'); await lib('marked.min.js'); await lib('purify.min.js'); const z = new JSZip(), id = 'visor-' + Math.random().toString(36).slice(2), all = d.sections.map(s => s.text).join(' '), lang = (all.match(/\b(de|la|que|el|los|una)\b/gi) || []).length > (all.match(/\b(the|of|and|to|was|is)\b/gi) || []).length ? 'es' : 'en', x = s => esc(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '');
  const page = (t, body) => `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${lang}" lang="${lang}"><head><title>${x(t)}</title><link rel="stylesheet" type="text/css" href="s.css"/></head><body>${body}</body></html>`, names = d.sections.map((s, i) => s.title || `Parte ${i + 1}`), xs = new XMLSerializer();
  z.file('mimetype', 'application/epub+zip', { compression: 'STORE' }); z.file('META-INF/container.xml', '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="b/b.opf" media-type="application/oebps-package+xml"/></rootfiles></container>');
  z.file('b/s.css', 'body{margin:5%}h1{text-align:center;font-weight:normal;margin:1em 0 1.5em}p{margin:0 0 .7em}table{border-collapse:collapse}td,th{border:1px solid;padding:.3em}');
  d.sections.forEach((s, i) => { const r = DOMPurify.sanitize(marked.parse(s.text), CLEAN); z.file(`b/c${i}.xhtml`, page(names[i], `<h1>${x(names[i])}</h1>${[...r.childNodes].map(n => xs.serializeToString(n)).join('').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '')}`)); });
  z.file('b/nav.xhtml', page('Índice', `<nav epub:type="toc"><h1>Índice</h1><ol>${names.map((n, i) => `<li><a href="c${i}.xhtml">${x(n)}</a></li>`).join('')}</ol></nav>`));
  z.file('b/toc.ncx', `<?xml version="1.0" encoding="UTF-8"?><ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><head><meta name="dtb:uid" content="${id}"/></head><docTitle><text>${x(d.title)}</text></docTitle><navMap>${names.map((n, i) => `<navPoint id="n${i}" playOrder="${i + 1}"><navLabel><text>${x(n)}</text></navLabel><content src="c${i}.xhtml"/></navPoint>`).join('')}</navMap></ncx>`);
  z.file('b/b.opf', `<?xml version="1.0" encoding="UTF-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">${id}</dc:identifier><dc:title>${x(d.title)}</dc:title><dc:language>${lang}</dc:language><meta property="dcterms:modified">${new Date().toISOString().slice(0, 19)}Z</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/><item id="css" href="s.css" media-type="text/css"/>${names.map((_, i) => `<item id="c${i}" href="c${i}.xhtml" media-type="application/xhtml+xml"/>`).join('')}</manifest><spine toc="ncx">${names.map((_, i) => `<itemref idref="c${i}"/>`).join('')}</spine></package>`);
  return z.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType: 'application/epub+zip' });
}
// A library made here, or null. What comes in is checked field by field.
function parseLibrary(text) {
  let j; try { j = JSON.parse(text.replace(/^\ufeff/, '')); } catch { return null; } if (j?.format !== LIBRARY || !Array.isArray(j.documents)) return null; const str = (v, d = '') => typeof v === 'string' ? v : d;
  return { name: str(j.name).slice(0, 80), docs: j.documents.filter(d => d && typeof d === 'object').map(d => ({ title: str(d.title, 'Sin título').slice(0, 200), file: str(d.file).slice(0, 250) || str(d.title, 'Sin título').slice(0, 200), type: str(d.type, 'Texto').slice(0, 20), category: str(d.category).replace(/\s+/g, ' ').trim().slice(0, 40), size: +d.size || 0, pages: +d.pages || 0, sections: (Array.isArray(d.sections) ? d.sections : []).filter(s => s && typeof s.text === 'string').map(s => ({ title: str(s.title).slice(0, 300), text: s.text })), original: str(d.original), reading: readingOf(d.reading), ocr: ocrOf(d.ocr) })) };
}
const ocrOf = o => Array.isArray(o?.pages) && o.pages.length < 20000 ? { lang: /^(spa|eng|spa\+eng)$/.test(o.lang) ? o.lang : 'spa', n: o.pages.length, pages: o.pages.map(p => Array.isArray(p) ? p.filter(t => typeof t === 'string') : null) } : null;
function readingOf(r) {
  const n = (v, max = 1e6) => Number.isFinite(v) && v >= 0 ? Math.min(v, max) : 0, out = { done: Math.round(n(r?.done, 100)) }, w = r?.place; if (w) out.place = { ch: n(w.ch), p: n(w.p), f: n(w.f, .999), sheet: n(w.sheet) }; if (r?.view === 'text') out.view = 'text';
  if (Array.isArray(r?.marks)) out.marks = r.marks.filter(k => k && typeof k === 'object').slice(0, 500).map((k, i) => ({ ...(Number.isFinite(k.ch) ? { ch: n(k.ch), p: n(k.p), f: n(k.f, .999) } : {}), ...(Number.isFinite(k.sheet) ? { sheet: n(k.sheet) } : {}), ...(typeof k.text === 'string' ? { text: k.text.slice(0, 90) } : {}), at: n(k.at, 1e14) || i })); return out;
}
// A document that came without its original file: it is read from its sections
async function sectionParts(buf) {
  await lib('marked.min.js'); const { sections } = JSON.parse(new TextDecoder().decode(buf)), parts = [];
  for (const s of sections) { const blocks = await blocksOf(marked.parse(s.text)); if (!s.title && !blocks.length) continue; const t = s.title || 'Texto', plain = /^(Páginas \d|Filas \d|Texto$)/.test(t); if (!plain) blocks.unshift({ h: 2, html: `<h2>${esc(t)}</h2>`, text: t }); if (blocks.length) parts.push({ name: t, plain: true, blocks }); }
  return cutLong(parts);
}
