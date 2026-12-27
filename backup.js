// The backup: a plain zip with every original file and a list (visor-copia.json) with places, bookmarks and categories.
// Files are stored as they are and handled as pieces of a Blob, so that a big library does not have to fit in memory twice.
const COPY = 'visor-copia', LISTED = 'visor-copia.json', TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 8; k--;) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crcOf = u => { let c = ~0; for (let i = 0; i < u.length; i++) c = TABLE[(c ^ u[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
function zipMaker() {
  const parts = [], list = [], now = new Date(), time = now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1, day = now.getFullYear() - 1980 << 9 | now.getMonth() + 1 << 5 | now.getDate(); let at = 0;
  const fields = (size, set) => { const v = new DataView(new ArrayBuffer(size)); let p = 0; for (const [n, x] of set) { if (n === 4) v.setUint32(p, x, true); else v.setUint16(p, x, true); p += n; } return v.buffer; };
  return {
    add(name, data) { const u = new Uint8Array(data), n = new TextEncoder().encode(name), same = [[2, 20], [2, 0x800], [2, 0], [2, time], [2, day], [4, crcOf(u)], [4, u.length], [4, u.length], [2, n.length], [2, 0]]; parts.push(fields(30, [[4, 0x04034b50], ...same]), n, new Blob([u])); list.push(fields(46, [[4, 0x02014b50], [2, 20], ...same, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]]), n); at += 30 + n.length + u.length; if (at > 4e9) throw new Error('zip too big'); },
    done() { const size = list.reduce((s, x) => s + x.byteLength, 0), k = list.length / 2; return new Blob([...parts, ...list, fields(22, [[4, 0x06054b50], [2, 0], [2, 0], [2, k], [2, k], [4, size], [4, at], [2, 0]])], { type: 'application/zip' }); },
  };
}
// name → function that gives its bytes. Also reads zips packed again by the computer or the phone.
async function zipReader(file) {
  const bad = () => { throw new Problem('El fichero zip está dañado o incompleto.'); }, cut = async (a, n) => new DataView(await file.slice(a, a + n).arrayBuffer()), tail = Math.min(file.size, 65557), end = await cut(file.size - tail, tail); let e = tail - 22; while (e >= 0 && end.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) bad();
  const size = end.getUint32(e + 12, true), from = end.getUint32(e + 16, true); if (from + size > file.size) bad(); const v = await cut(from, size), out = new Map();
  for (let p = 0; p + 46 <= size && v.getUint32(p, true) === 0x02014b50;) {
    const how = v.getUint16(p + 10, true), crc = v.getUint32(p + 16, true), len = v.getUint32(p + 20, true), n = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true), name = new TextDecoder().decode(new Uint8Array(v.buffer, p + 46, n)); p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    if (!name.endsWith('/')) out.set(name, async () => { const h = await cut(at, 30); if (h.byteLength < 30) bad(); const a = at + 30 + h.getUint16(26, true) + h.getUint16(28, true), body = file.slice(a, a + len); if (how && how !== 8) bad(); const buf = await (how ? new Response(body.stream().pipeThrough(new DecompressionStream('deflate-raw'))) : body).arrayBuffer().catch(bad); if (crcOf(new Uint8Array(buf)) !== crc) bad(); return buf; });
  }
  return out;
}
// docs: [{ m, buf, ocr }] one at a time, from an async iterator
async function makeCopy(name, docs) {
  const z = zipMaker(), used = new Set(), list = [];
  for await (const { m, buf, ocr } of docs) {
    const dot = m.name.lastIndexOf('.'), ext = m.ext === 'lib' ? '.json' : dot > 0 ? m.name.slice(dot).replace(/[^.\w]/g, '') : '', base = safeName(dot > 0 ? m.name.slice(0, dot) : m.name); let k = base; for (let i = 2; used.has((k + ext).toLowerCase()); i++) k = `${base} (${i})`; used.add((k + ext).toLowerCase());
    const path = 'Libros/' + k + ext; z.add(path, buf); const { id, temp, opened, peek, ...rest } = m; list.push({ path, ...rest, ...(ocr ? { ocr } : {}) });
  }
  z.add(LISTED, new TextEncoder().encode(JSON.stringify({ format: COPY, version: 1, name, saved: new Date().toISOString(), documents: list }))); return z.done();
}
// What comes in is checked field by field. Each document: { m, get }. null: it is not a copy made here.
async function readCopy(files) {
  const at = [...files.keys()].find(k => k === LISTED || k.endsWith('/' + LISTED)); if (!at) return null; let j; try { j = JSON.parse(new TextDecoder().decode(await files.get(at)())); } catch { j = null; } if (j?.format !== COPY || !Array.isArray(j.documents)) return null;
  const root = at.slice(0, -LISTED.length), str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '', num = v => Number.isFinite(v) && v >= 0 ? v : 0, find = p => files.get(root + p) || files.get([...files.keys()].find(k => k.normalize() === (root + p).normalize()));
  return { name: str(j.name, 80), saved: Date.parse(j.saved) || 0, docs: j.documents.filter(d => d && str(d.name, 250) && (KINDS[d.ext] || d.ext === 'lib')).map(d => { const thumb = str(d.thumb, 4e5), cat = str(d.cat, 40).replace(/\s+/g, ' ').trim(), ocr = ocrOf(d.ocr);
    return { m: { name: str(d.name, 250), ext: d.ext, size: num(d.size), added: num(d.added), ...readingOf(d), ...(d.view === 'page' ? { view: 'page' } : {}), ...(str(d.kind, 20) ? { kind: str(d.kind, 20) } : {}), ...(cat ? { cat } : {}), ...(/^\d+$/.test(d.free) ? { free: d.free } : {}), ...(/^data:image\/jpeg;base64,[\w+/=]+$/.test(thumb) ? { thumb, wide: !!d.wide } : {}), ...(d.textOnly ? { textOnly: true, srcPages: num(d.srcPages) } : {}) }, ocr, get: find(str(d.path, 400)) }; }) };
}
