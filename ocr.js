// Reads the text of pages that are pictures, on this device (Tesseract). Nothing is sent anywhere.
// What is kept: { lang, n, pages: [[paragraph, ...] or null] }, so that a long book can be read in several goes.
const Ocr = {
  async start(lang) {
    if (!window.Tesseract) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'ocr/tesseract.min.js'; s.onload = ok; s.onerror = () => { s.remove(); no(new Problem('No se ha podido cargar el lector de imágenes. Revisa la conexión.')); }; document.head.append(s); });
    const at = f => new URL('ocr/' + f, document.baseURI).href; return Tesseract.createWorker(lang, 1, { workerPath: at('worker.min.js'), corePath: at('core.wasm.js'), langPath: at('').replace(/\/$/, ''), workerBlobURL: false, gzip: true, errorHandler: e => console.error(e) });
  },
  async page(worker, pages, i) {
    const c = document.createElement('canvas'), probe = pages.size(i); let s = Math.min(3, Math.max(1, 1700 / probe.w)); s = Math.min(s, Math.sqrt(8e6 / (probe.w * probe.h))); await pages.draw(i, c, s); const { data } = await worker.recognize(c); c.width = 0; const out = []; let first = true;
    for (const p of data.paragraphs || []) { if (first && p.lines.length) { first = false; const t = p.lines[0].text.trim(); if (t.length < 45 && /^\W*\d{1,2}[:.]\d{2}(?!\d)/.test(t)) p.lines.shift(); }      // the phone's clock and battery on a screenshot
      const ls = p.lines.filter(l => l.confidence > 35 && /[\p{L}\p{N}]/u.test(l.text)).map(l => l.text.replace(/\s+/g, ' ').trim()); if (ls.length) out.push(ls.reduce((t, l) => /\p{L}[-¬]$/u.test(t) && /^\p{Ll}/u.test(l) ? t.slice(0, -1) + l : t ? t + ' ' + l : l, '')); }
    return out;
  },
  parts(kept) {
    const ps = kept?.pages || [], count = new Map(), key = t => t.replace(/\d+/g, '#').toLowerCase(), ends = p => new Set([p[0], p.at(-1)].filter(Boolean).map(key)); for (const p of ps) if (p) for (const k of ends(p)) count.set(k, (count.get(k) || 0) + 1);
    const blocks = [], many = ps.filter(Boolean).length; ps.forEach((p, page) => p?.forEach((t, i) => {
      if ((!i || i === p.length - 1) && (/^[-–—\s]*\d{1,4}[-–—\s]*$/.test(t) || (many > 2 && t.length < 90 && count.get(key(t)) >= Math.max(3, many * .3)))) return;      // page numbers and running titles
      const last = blocks.at(-1); if (last && last.page < page && !/[.!?:;»”"…]$/.test(last.text) && /^\p{Ll}/u.test(t)) last.text = /\p{Ll}-$/u.test(last.text) ? last.text.slice(0, -1) + t : last.text + ' ' + t; else blocks.push({ h: 0, page, text: t });
    }));
    const parts = []; for (const b of blocks) { b.html = `<p>${esc(b.text)}</p>`; const k = Math.floor(b.page / 10); if (parts.at(-1)?.k !== k) parts.push({ k, plain: true, name: kept.n <= 10 ? 'Texto' : `Páginas ${k * 10 + 1} a ${Math.min(kept.n, k * 10 + 10)}`, blocks: [] }); parts.at(-1).blocks.push(b); }
    return cutLong(parts).map(p => ({ ...p, plain: true }));
  },
};
