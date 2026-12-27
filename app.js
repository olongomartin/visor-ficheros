{
const $ = s => document.querySelector(s), root = document.documentElement, el = $('#reader'), WIDE = matchMedia('(min-width:900px)'), TOUCH = matchMedia('(pointer:coarse)'), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mark = Object.fromEntries(Object.entries({ left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', set: 'M4 8h9M17 8h3M4 16h3M11 16h9M15 5.500v5M9 13.500v5', list: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01', x: 'M6 6l12 12M18 6L6 18', out: 'M12 15V4M7.500 8.500L12 4l4.500 4.500M5 13v6h14v-6', flag: 'M7 4h10v16l-5-4-5 4z', bin: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10.500 11v5M13.500 11v5', plus: 'M12 5v14M5 12h14', pen: 'M5 19l1-4L16.500 4.500l3 3L9 18zM14 7l3 3', down: 'M12 4v11M7.500 10.500L12 15l4.500-4.500M5 19h14', dots: 'M5 12h.01M12 12h.01M19 12h.01', find: 'M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13zM15.500 15.500L20 20', ok: 'M5 12.500l4.500 4.500L19 7.500', book: 'M12 6.500C10 5 7 4.500 4 4.500v13c3 0 6 .5 8 2 2-1.500 5-2 8-2v-13c-3 0-6 .5-8 2zM12 6.500v13', gear: 'M10.300 3h3.400l.5 2.500 1.800 1 2.400-.8 1.700 3-1.900 1.700v2.200l1.900 1.700-1.700 3-2.400-.8-1.800 1-.5 2.500h-3.400l-.5-2.500-1.800-1-2.400.8-1.700-3 1.900-1.700v-2.200L3.900 8.700l1.700-3 2.400.8 1.800-1zM12 8.800a2.700 2.700 0 1 0 0 5.400 2.700 2.700 0 0 0 0-5.400z', save: 'M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6', back: 'M5 4v5h5M5.500 9A7.500 7.500 0 1 1 4.500 13.500', sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400', moon: 'M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z' }).map(([k, d]) => [k, `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`]));

// ---------- Small messages ----------
let toastWait; function toast(text, label, act) { const t = $('#toast'); t.innerHTML = `<span>${esc(text)}</span>${label ? `<button>${esc(label)}</button>` : ''}`; if (label) t.querySelector('button').onclick = () => { t.hidden = true; act(); }; t.hidden = false; clearTimeout(toastWait); toastWait = setTimeout(() => { t.hidden = true; }, label ? 8000 : 5000); }
const busy = s => { $('#busy').hidden = !s; $('#busy').textContent = s || ''; };
const fail = e => { console.error(e); const m = e instanceof Problem ? e.message : 'No se ha podido abrir el fichero.'; if (m) toast(m); };

// ---------- Files kept in this browser (IndexedDB). Without it they last until the app is closed ----------
let base = null, FILES = []; const session = new Map();
const ask = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const openBase = () => new Promise(ok => { try { const r = indexedDB.open('visor', 1); r.onupgradeneeded = () => { r.result.createObjectStore('meta', { keyPath: 'id' }); r.result.createObjectStore('data'); }; r.onsuccess = () => ok(r.result); r.onerror = r.onblocked = () => ok(null); setTimeout(() => ok(null), 4000); } catch { ok(null); } });
const write = (stores, fn) => new Promise((ok, no) => { const t = base.transaction(stores, 'readwrite'); fn(t); t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error); });
const plainMeta = ({ temp, ...m }) => m;
async function keep(m, buf) { try { if (!base) throw new Error('no base'); await write(['meta', 'data'], t => { t.objectStore('meta').put(plainMeta(m)); t.objectStore('data').put(buf, m.id); }); } catch (e) { console.error(e); m.temp = true; session.set(m.id, buf); } }
const saveMeta = m => { if (base && !m.temp) write(['meta'], t => t.objectStore('meta').put(plainMeta(m))).catch(console.error); };
const load = async m => session.get(m.id) || ask(base.transaction('data').objectStore('data').get(m.id));

// The text read from pictures is kept beside the file, under its id and ':ocr'
const loadOcr = async m => session.get(m.id + ':ocr') || (base ? ask(base.transaction('data').objectStore('data').get(m.id + ':ocr')) : null);
const keepOcr = async (m, v) => { if (base && !m.temp) try { return await write(['data'], t => t.objectStore('data').put(v, m.id + ':ocr')); } catch (e) { console.error(e); } session.set(m.id + ':ocr', v); };
// The text of a document: its own, or else what was read from its pictures. scan: it is made of pictures
async function textOf(m, doc, say) {
  if (doc.parts) return { x: doc.parts }; const x = doc.text ? await doc.text(say) : []; if (x.length && wordCountOf(x) >= doc.pages.n * 15) return { x }; const ocr = await loadOcr(m); return { x: ocr ? Ocr.parts(ocr) : x, scan: true, ocr };
}

// ---------- The shelf ----------
const sizeOf = n => n < 1e6 ? `${Math.max(1, Math.round(n / 1e3))} KB` : `${(n / 1e6).toLocaleString('es-ES', { maximumFractionDigits: 1 })} MB`;
const KIND = f => f.kind || KINDS[f.ext] || 'Fichero', KINDLIST = 'PDF, Word, PowerPoint, EPUB, texto, tablas CSV, páginas web e imágenes';
const BINDS = ['#8a1c3a', '#1f3a70', '#2f5d50', '#6b3f1d', '#4b2c5e', '#234e5f'], nameOf = f => f.name.replace(/\.[^.]+$/, ''), twoOf = f => { const n = nameOf(f), i = f.ext === 'epub' || f.free ? n.lastIndexOf(' - ') : -1; return i > 0 ? [n.slice(0, i), n.slice(i + 3)] : [n, '']; };
// A document without a first page to show gets a drawn cover: its title on a cloth of its own colour
const coverOf = f => f.thumb ? `<img ${f.wide ? 'class="lie"' : ''} src="${esc(f.thumb)}" alt="">` : `<span class="cloth" style="--c:${BINDS[[...f.name].reduce((n, c) => Math.imul(n ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 997 % BINDS.length]}"><span>${esc(twoOf(f)[0].replace(/[_-]+/g, ' ').slice(0, 70))}</span>${twoOf(f)[1] ? `<i>${esc(twoOf(f)[1].slice(0, 50))}</i>` : ''}</span>`;
const ORDER = { recent: ['Recientes', (a, b) => b.opened - a.opened], name: ['Título', (a, b) => a.name.localeCompare(b.name, 'es', { numeric: true })], kind: ['Tipo', (a, b) => KIND(a).localeCompare(KIND(b), 'es') || a.name.localeCompare(b.name, 'es', { numeric: true })] };
let order = 'recent'; try { order = localStorage.getItem('visor-orden') || order; } catch { /* the usual order */ } if (!ORDER[order]) order = 'recent';
const progress = f => f.done >= 100 ? 'Leído' : f.done ? `${+f.done} %` : 'Sin empezar';
const SHOP = typeof FREE !== 'undefined'; $('.tabs').hidden = !SHOP;       // the free books come only with the installed copy
const NONE = '\u0000', catsOf = () => [...new Set(FILES.map(f => f.cat).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es', { numeric: true })); let cat = '', page = 'mine';       // cat: '' all of them, NONE those without category
const card = f => `<li class="file"><button class="go" data-a="read" data-id="${f.id}" aria-label="Leer ${esc(nameOf(f))}"><span class="cover">${coverOf(f)}${f.done ? `<span class="track"><i style="width:${+f.done}%"></i></span>` : ''}</span></button><div class="cap"><span><b>${esc(twoOf(f)[0])}</b>${twoOf(f)[1] ? `<small class="by">${esc(twoOf(f)[1])}</small>` : ''}<small>${f.temp ? 'Solo hasta que cierres' : `${esc(KIND(f))}, ${progress(f).toLowerCase()}`}</small></span><button class="rbtn" data-a="menu" data-id="${f.id}" aria-label="Opciones de ${esc(f.name)}">${mark.dots}</button></div></li>`;
const chip = (on, t, d, n) => `<button ${d} aria-pressed="${on}">${esc(t)}${n == null ? '' : ` <small>${n}</small>`}</button>`;
function shelf() {
  for (const b of document.querySelectorAll('.tabs button')) b.setAttribute('aria-current', b.dataset.a === page ? 'page' : 'false'); root.classList.toggle('bare', SHOP && (page === 'free' || !FILES.some(f => f.done && f.done < 100))); if (page === 'free') { gear(); return freeShelf(); }
  const cats = catsOf(), loose = FILES.filter(f => !f.cat).length; if (cat && !(cat === NONE ? loose && cats.length : cats.includes(cat))) cat = '';
  const s = $('#shelf'), w = plain(filter.trim()), fs = [...FILES].filter(f => (!w || plain(f.name + ' ' + KIND(f) + ' ' + (f.cat || '')).includes(w)) && (!cat || (cat === NONE ? !f.cat : f.cat === cat))).sort(ORDER[order][1]), now = w || cat ? null : [...FILES].sort(ORDER.recent[1]).find(f => f.done && f.done < 100);
  const groups = !cats.length || w ? [['', fs]] : (cat ? [cat] : [...cats, NONE]).map(c => [c, fs.filter(f => c === NONE ? !f.cat : f.cat === c)]).filter(g => g[1].length), y = s.querySelector('.cats')?.scrollLeft || 0;
  s.innerHTML = FILES.length ? `${now ? `<section class="now" aria-label="Seguir leyendo"><button class="go" data-a="read" data-id="${now.id}"><span class="cover">${coverOf(now)}</span><span class="what"><small>Seguir leyendo</small><b>${esc(twoOf(now)[0])}</b>${twoOf(now)[1] ? `<small>${esc(twoOf(now)[1])}</small>` : ''}<span class="track"><i style="width:${+now.done}%"></i></span><small>${progress(now)} leído</small><span class="on">${mark.book}Continuar</span></span></button></section>` : ''}
  <div class="open"><h2>Biblioteca <small>${FILES.length}</small></h2>${FILES.length > 3 ? `<select id="order" aria-label="Ordenar por">${Object.entries(ORDER).map(([k, [t]]) => `<option value="${k}" ${k === order ? 'selected' : ''}>${t}</option>`).join('')}</select>` : ''}</div>
  ${FILES.length > 3 ? `<div class="sift"><label class="seek">${mark.find}<input type="search" id="find" aria-label="Buscar en la biblioteca" placeholder="Buscar" value="${esc(filter)}" autocomplete="off"></label></div>` : ''}
  <div class="cats" role="group" aria-label="Categorías">${cats.length ? chip(!cat, 'Todos', 'data-a="cat" data-id=""', FILES.length) + cats.map(c => chip(cat === c, c, `data-a="cat" data-id="${esc(c)}"`, FILES.filter(f => f.cat === c).length)).join('') + (loose ? chip(cat === NONE, 'Sin categoría', 'data-a="cat" data-id="-none-"', loose) : '') : ''}<button class="more" data-a="newcat">${mark.plus}${cats.length ? 'Categoría' : 'Crear categoría'}</button></div>${fs.length ? '' : '<p>Ningún documento con ese nombre.</p>'}
  ${groups.map(([c, l]) => `<section class="group">${c ? `<div class="ghead"><h3>${c === NONE ? 'Sin categoría' : esc(c)}</h3>${c === NONE ? '' : `<button class="rbtn" data-a="editcat" data-id="${esc(c)}" aria-label="Cambiar la categoría ${esc(c)}">${mark.pen}</button>`}</div>` : ''}<ul class="grid">${l.map(card).join('')}</ul></section>`).join('')}`
  : `<div class="empty"><svg class="pile" viewBox="0 0 300 210" aria-hidden="true"><path d="M20 186h260" stroke="#d2a63a" stroke-width="6" stroke-linecap="round"/><g transform="rotate(-9 90 110)"><path fill="#8a1c3a" d="M44 44h84a6 6 0 0 1 6 6v132H44z"/><path fill="#6d1230" d="M44 44h12v138H44z"/><path stroke="#f0cf7c" stroke-width="4" d="M72 74h46M72 86h32"/></g><g transform="rotate(8 215 110)"><path fill="#2b4682" d="M172 50h84v132h-90V56a6 6 0 0 1 6-6z"/><path fill="#1c3263" d="M244 50h12v132h-12z"/><circle cx="206" cy="104" r="17" fill="#d2a63a"/></g><path fill="#fff" stroke="#b3bccb" stroke-width="2" d="M96 24h82l28 28v132H96z"/><path fill="#dde2ea" stroke="#b3bccb" stroke-width="2" d="M178 24v28h28z"/><path stroke="#16294f" stroke-width="6" stroke-linecap="round" d="M114 70h52"/><path stroke="#a9b3c6" stroke-width="4" stroke-linecap="round" d="M114 92h74M114 106h74M114 120h66M114 134h74M114 148h48"/></svg>
  <h2>Crea tu biblioteca</h2><div class="two"><button class="main" data-a="pick">Importar ficheros</button>${SHOP ? '<button data-a="free">Ver libros gratis</button>' : ''}</div><button class="link" data-a="recover">${mark.back}Recuperar una copia</button><p class="soft">${KINDLIST}. Se guardan solo en este dispositivo y no se envían a ningún sitio.</p><p id="net" class="soft" role="status"></p></div>`; gear(); netLine(); if (y) s.querySelector('.cats').scrollLeft = y;
}
// ---------- Without internet: the installed copy says when everything it needs is on the device ----------
let net = ''; const HOME = matchMedia('(display-mode:standalone)').matches || navigator.standalone === true;
function netLine() {
  const p = tuning.querySelector('#net') || $('#net'); if (!p) return; const loose = alone && !HOME && (/iPhone|iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1));       // an iPad calls itself a Mac
  p.innerHTML = { '': '', wait: 'Guardando la app para usarla sin internet…', no: 'La app no se ha guardado entera. Ábrela otra vez con internet.', ok: `<span class="ready">${mark.ok}Lista para usar sin internet</span>` }[net] + (loose ? '<span class="tip">Para no perder tus libros, ábrela desde la pantalla de inicio: en Safari pulsa Compartir y Añadir a pantalla de inicio. Safari puede borrar lo guardado en una web que llevas días sin abrir.</span>' : '');
}
async function settleIn() {
  const sw = navigator.serviceWorker, had = !!sw.controller; net = 'wait'; netLine();
  sw.addEventListener('message', ev => { if (ev.data?.ready != null) { net = ev.data.ready ? 'ok' : 'no'; netLine(); } });
  sw.addEventListener('controllerchange', () => { if (had) toast('Hay una versión nueva del visor.', 'Actualizar', () => { if (R) keepPlace(true); setTimeout(() => location.reload(), 150); }); });
  try { const reg = await sw.register('sw.js'); (await sw.ready).active.postMessage('check'); reg.addEventListener('updatefound', () => { const n = reg.installing; n?.addEventListener('statechange', () => { if (n.state === 'activated') n.postMessage('check'); }); }); }
  catch (e) { console.error(e); try { (await Promise.race([sw.ready, new Promise((_, no) => setTimeout(no, 4000))])).active.postMessage('check'); } catch { net = 'no'; netLine(); } }
  try { await navigator.storage?.persist?.(); } catch { /* the browser decides */ }
}
// ---------- What can be done with one document ----------
const menu = $('#menu'), shutTop = '<button class="rbtn" data-a="end" aria-label="Cerrar">' + mark.x + '</button>'; function openMenu(id) {
  const f = FILES.find(f => f.id === id); if (!f) return; const cats = catsOf(); menu.innerHTML = `<div class="top"><span class="cover">${coverOf(f)}</span><div><h2>${esc(nameOf(f))}</h2><p class="soft">${esc(KIND(f))}, ${sizeOf(f.size)}<br>${progress(f)}${f.done && f.done < 100 ? ' leído' : ''}</p></div>${shutTop}</div>
  <form class="put" data-id="${f.id}"><b>Categoría</b><div class="cats wrap">${cats.map(c => chip(f.cat === c, c, `type="button" data-c="put" data-v="${esc(c)}"`)).join('')}${f.cat ? '<button type="button" data-c="put" data-v="">Ninguna</button>' : ''}</div><div class="line"><input type="text" id="m-cat" maxlength="40" placeholder="Nueva categoría" aria-label="Nueva categoría" autocomplete="off"><button>Añadir</button></div></form>
  <div class="acting">${[['read', 'book', 'Leer'], ['export', 'out', 'Exportar'], ['del', 'bin', 'Quitar de la biblioteca']].map(([a, i, t]) => `<button data-a="${a}" data-id="${f.id}">${mark[i]}${t}</button>`).join('')}</div>`; if (!menu.open) menu.showModal();
}
// ---------- Categories: one per document, kept with it ----------
const tidy = t => t.replace(/\s+/g, ' ').trim().slice(0, 40), sameCat = t => catsOf().find(c => plain(c) === plain(t)) || t;
const setCat = (f, c) => { if ((f.cat || '') === c) return; if (c) f.cat = c; else delete f.cat; saveMeta(f); };
function editCat(name = '') {
  const fs = [...FILES].sort(ORDER.name[1]); menu.innerHTML = `<div class="top"><div><h2>${name ? 'Cambiar categoría' : 'Nueva categoría'}</h2></div>${shutTop}</div><form class="cated" data-old="${esc(name)}"><label class="nm">Nombre<input type="text" id="c-name" maxlength="40" value="${esc(name)}" placeholder="Novela, Trabajo, Para el cole…" autocomplete="off" required></label><b>Documentos</b><ul class="check">${fs.map(f => `<li><label class="tick"><input type="checkbox" value="${f.id}" ${name && f.cat === name ? 'checked' : ''}><span>${esc(nameOf(f))}${f.cat && f.cat !== name ? `<small>Ahora en ${esc(f.cat)}</small>` : ''}</span></label></li>`).join('')}</ul><p class="said" role="status"></p><div class="acts">${name ? '<button type="button" data-c="drop">Eliminar categoría</button>' : ''}<button class="main">Guardar</button></div></form>`; menu.showModal(); if (!name && !TOUCH.matches) $('#c-name').focus();
}
menu.addEventListener('submit', ev => {
  ev.preventDefault(); const t = ev.target; if (t.matches('.put')) { const c = tidy($('#m-cat').value); if (c) putCat(t.dataset.id, sameCat(c)); return; }
  const old = t.dataset.old, name = tidy($('#c-name').value), on = new Set([...t.querySelectorAll(':checked')].map(i => i.value)), c = plain(name) === plain(old) ? name : sameCat(name); if (!name) return; if (!on.size) { t.querySelector('.said').textContent = 'Elige al menos un documento.'; return; }
  for (const f of FILES) if (on.has(f.id)) setCat(f, c); else if (old && f.cat === old) setCat(f, c !== old && c !== name ? f.cat : ''); if (cat === old && cat) cat = c; menu.close(); shelf();
});
const putCat = (id, c) => { const f = FILES.find(f => f.id === id); setCat(f, c); shelf(); openMenu(id); };
menu.addEventListener('click', ev => {
  const b = ev.target.closest('[data-c]'); if (!b) return; if (b.dataset.c === 'put') return putCat(b.closest('form').dataset.id, b.dataset.v);
  const old = b.closest('form').dataset.old, had = FILES.filter(f => f.cat === old); for (const f of had) setCat(f, ''); menu.close(); shelf(); toast(`Categoría eliminada: ${old}. Los documentos siguen aquí.`, 'Deshacer', () => { for (const f of had) if (FILES.includes(f)) setCat(f, old); shelf(); });
});
// ---------- Free books: a list that comes with the app; each book is fetched only when it is asked for ----------
let look = { q: '', lang: '', kind: '' }; const getting = new Map(), fileOf = b => `${b.title.replace(/[/:]/g, ' ')} - ${b.by}.epub`, mineOf = b => FILES.find(f => f.free === b.id || f.name === fileOf(b));
const freeAct = b => { const m = mineOf(b), g = getting.get(b.id); return g != null ? `<button disabled><span role="status">${g ? g + ' %' : 'Bajando…'}</span></button>` : m ? `<button class="main" data-a="read" data-id="${m.id}">${mark.book}Leer</button>` : `<button data-a="get" data-id="${b.id}" aria-label="Descargar ${esc(b.title)}">${mark.down}Descargar</button>`; };
function freeList() {
  const w = plain(look.q.trim()), l = FREE.filter(b => (!w || plain(`${b.title} ${b.by} ${b.kind}`).includes(w)) && (!look.lang || b.lang === look.lang) && (!look.kind || b.kind === look.kind)), kinds = [...new Set(l.map(b => b.kind))], brief = !w && !look.kind;       // with nothing chosen, each kind shows its first three
  $('#gratis').innerHTML = l.length ? kinds.map(k => { const all = l.filter(b => b.kind === k); return `<section class="group"><div class="ghead"><h3>${esc(k)} <small>${all.length}</small></h3></div><ul class="books">${(brief && all.length > 5 ? all.slice(0, 3) : all).map(b => `<li><span class="cover">${coverOf({ name: b.title + '.epub' })}</span><div><b>${esc(b.title)}</b><small>${esc(b.by)}, ${esc(/^\d/.test(b.year) ? b.year : b.year[0].toLowerCase() + b.year.slice(1))}</small><p>${esc(b.about)}</p><div class="foot"><span data-get="${b.id}">${freeAct(b)}</span><small>${b.lang === 'es' ? 'Español' : 'Inglés'}, unas ${b.pages} páginas, ${sizeOf(b.size)}</small></div></div></li>`).join('')}</ul>${brief && all.length > 5 ? `<button class="rest" data-a="kind" data-id="${esc(k)}" aria-label="Ver los ${all.length} de ${esc(k)}">Ver los ${all.length}</button>` : ''}</section>`; }).join('') : '<p>Ningún libro con ese nombre en esta lista.</p>';
}
function freeShelf() {
  $('#shelf').innerHTML = `<div class="open"><h2>Libros gratis</h2></div><p class="soft">${FREE.length} clásicos libres de derechos. Descarga los que quieras: pasan a tu biblioteca y se leen sin internet.</p>
  <div class="sift"><label class="seek">${mark.find}<input type="search" id="f-find" aria-label="Buscar libros gratis" placeholder="Título o autor" value="${esc(look.q)}" autocomplete="off"></label><select id="f-lang" aria-label="Idioma">${[['', 'Idiomas'], ['es', 'Español'], ['en', 'Inglés']].map(([v, t]) => `<option value="${v}" ${v === look.lang ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
  <div class="cats" role="group" aria-label="Género">${['', ...new Set(FREE.map(b => b.kind))].map(k => chip(look.kind === k, k || 'Todos', `data-a="kind" data-id="${esc(k)}"`)).join('')}</div><div id="gratis"></div>
  <footer class="soft"><p>Los textos son de <a href="https://www.gutenberg.org/" target="_blank" rel="noopener">Project Gutenberg</a>, sin cambios en el texto y con su licencia dentro. Son libres en España porque sus autores, traductores y editores murieron en 1945 o antes, o son ediciones antiguas sin traductor conocido. En otros países puede ser distinto.</p></footer>`; freeList();
}
async function getFree(id) {
  const b = FREE.find(b => b.id === id); if (!b || getting.has(id) || mineOf(b)) return; const paint = () => { const s = document.querySelector(`[data-get="${id}"]`); if (s) s.innerHTML = freeAct(b); }; getting.set(id, 0); paint();
  try {
    const r = await fetch(`free/${id}.epub`); if (!r.ok) throw new Error('HTTP ' + r.status); const bits = []; let n = 0; if (r.body?.getReader) { const rd = r.body.getReader(); for (;;) { const { done, value } = await rd.read(); if (done) break; bits.push(value); n += value.length; const p = Math.min(99, Math.floor(100 * n / b.size)); if (p !== getting.get(id)) { getting.set(id, p); paint(); } } } else bits.push(await r.arrayBuffer());
    const buf = await new Blob(bits).arrayBuffer(); if (buf.byteLength !== b.size) throw new Error('size ' + buf.byteLength); const m = await bring(fileOf(b), buf, { free: id, cat: sameCat(b.kind) }); toast(m.temp ? `${b.title} se ha abierto, pero no cabe en este dispositivo: solo dura hasta que cierres.` : `${b.title} ya está en tu biblioteca.`, 'Leer', () => { location.hash = 'doc-' + m.id; });
  } catch (e) { console.error(e); toast('No se ha podido descargar. Comprueba que tienes internet y prueba otra vez.'); } finally { getting.delete(id); if (page === 'free') paint(); else shelf(); }
}
let filter = '';
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
async function add(list) {
  const files = [...list]; if (!files.length) return; let last = null, bad = [], good = 0, note = '';
  for (const [i, f] of files.entries()) {
    busy(files.length > 1 ? `Abriendo ${i + 1} de ${files.length}…` : 'Abriendo…');
    try {
      if (/\.zip$/i.test(f.name)) { const z = await zipReader(f), C = await readCopy(z); note = C ? await choose(C) : await loose(z); good++; last = null; continue; }
      const buf = await f.arrayBuffer();
      if (/\.json$/i.test(f.name)) { const L = parseLibrary(decode(buf)); if (L) { note = await choose({ name: L.name, saved: 0, docs: L.docs.map(d => ({ m: { name: d.file, size: d.size, cat: d.category, kind: d.type }, d })) }); good++; last = null; continue; } }
      const old = FILES.find(x => x.name === f.name && x.size === f.size); if (old) { last = old; good++; continue; }
      last = await bring(f.name, buf, { opened: Date.now() + i, ...(cat && cat !== NONE && page === 'mine' ? { cat } : {}) }); good++;
    } catch (e) { console.error(e); if (!(e instanceof Problem) || e.message) bad.push([f.name, e instanceof Problem ? e.message : 'No se ha podido abrir.']); }
  }
  busy(''); shelf(); if (bad.length) toast(bad.length === 1 ? `${files.length > 1 ? bad[0][0] + ': ' : ''}${bad[0][1]}` : `${bad.length} ficheros no se han podido abrir: ${bad.map(b => b[0]).join(', ')}`);
  else if (note) toast(note);
  if (last && good === 1 && files.length === 1) location.hash = 'doc-' + last.id; try { navigator.storage?.persist?.()?.catch?.(() => {}); } catch { /* the browser decides */ }
}
async function bring(name, buf, more) {
  const doc = await readDoc(name, buf, again => { busy(''); return askPassword(name, again); });
  try { const m = { id: uid(), name, ext: extOf(name, buf), size: buf.byteLength, added: Date.now(), opened: Date.now(), done: 0, ...more }; await cover(m, doc); await keep(m, buf); FILES.push(m); return m; } finally { doc.close(); }
}
async function cover(m, doc) {
  if (doc.pages) try { const { w } = doc.pages.size(0), c = document.createElement('canvas'); await doc.pages.draw(0, c, Math.min(4, 320 / w)); m.thumb = c.toDataURL('image/jpeg', .8); m.wide = c.width > c.height; c.width = 0; } catch (e) { console.error(e); }
  else m.peek = doc.parts.flatMap(p => p.blocks).slice(0, 14).map(b => b.text).filter(Boolean).join('\n').slice(0, 520);
}
// A zip that is not a copy: whatever can be read inside it
async function loose(z) {
  const names = [...z.keys()].filter(k => !/(^|\/)(\.|__MACOSX)/.test(k) && KINDS[extOf(k, new ArrayBuffer(0))]); if (!names.length) throw new Problem('En ese zip no hay nada que se pueda leer aquí.'); let n = 0, had = 0, bad = 0;
  for (const [i, k] of names.entries()) { busy(`Abriendo ${i + 1} de ${names.length}…`); try { const name = k.split('/').pop(), buf = await z.get(k)(); if (hasIt({ name, size: buf.byteLength })) { had++; continue; } await bring(name, buf, { opened: Date.now() + i }); n++; } catch (e) { console.error(e); bad++; } } return tally(n, had, bad);
}
// Brings documents back from a copy, all of them or only some. What is already here stays as it is.
const hasIt = m => FILES.some(f => f.name === m.name && f.size === m.size), tally = (n, had, bad) => `${n} ${n === 1 ? 'documento recuperado' : 'documentos recuperados'}${had ? `, ${had} ya ${had === 1 ? 'estaba' : 'estaban'}` : ''}${bad ? `, ${bad} no se ${bad === 1 ? 'ha' : 'han'} podido leer` : ''}.`;
async function choose(C) {
  busy(''); const fresh = C.docs.filter(d => !hasIt(d.m)); if (!C.docs.length) throw new Problem('Esa copia está vacía.'); if (!fresh.length) return C.docs.length === 1 ? 'Ese documento ya está en tu biblioteca.' : 'Todo lo de esa copia ya está en tu biblioteca.'; if (C.docs.length === 1) return restore(C, fresh);
  const picked = await new Promise(ok => {
    const on = new Set(fresh); let got = null; const draw = () => { const y = out.querySelector('.check')?.scrollTop; out.innerHTML = `<div class="top"><h2>Recuperar una copia</h2><button class="rbtn" data-g="end" aria-label="Cerrar">${mark.x}</button></div><p class="soft">${C.docs.length} documentos${C.saved ? `, copia guardada ${dayOf(C.saved)}` : ''}. Los que ya tienes no se tocan.</p>
      <div class="pickhead"><b>${on.size} de ${fresh.length} elegidos</b><button data-g="all">${on.size === fresh.length ? 'Quitar todos' : 'Elegir todos'}</button></div><ul class="check">${C.docs.map((d, i) => `<li><label class="tick"><input type="checkbox" data-n="${i}" ${on.has(d) ? 'checked' : ''} ${fresh.includes(d) ? '' : 'disabled'}><span>${esc(nameOf(d.m))}<small>${fresh.includes(d) ? esc([KIND(d.m), sizeOf(d.m.size), d.m.done ? progress(d.m).toLowerCase() : ''].filter(Boolean).join(', ')) : 'Ya está en tu biblioteca'}</small></span></label></li>`).join('')}</ul><div class="acts"><button class="main" data-g="go" ${on.size ? '' : 'disabled'}>Recuperar ${on.size === fresh.length ? 'todo' : on.size}</button></div>`; if (y) out.querySelector('.check').scrollTop = y; };
    out.onclick = ev => { const g = ev.target.closest('[data-g]')?.dataset.g || (ev.target === out ? 'end' : ''); if (g === 'all') { if (on.size === fresh.length) on.clear(); else fresh.forEach(d => on.add(d)); draw(); } else if (g) { if (g === 'go') got = C.docs.filter(d => on.has(d)); out.close(); } };
    out.onchange = ev => { const n = ev.target.dataset.n; if (n == null) return; const d = C.docs[n]; if (ev.target.checked) on.add(d); else on.delete(d); draw(); out.querySelector(`[data-n="${n}"]`).focus({ preventScroll: true }); };
    out.addEventListener('close', () => { out.onclick = out.onchange = null; ok(got); }, { once: true }); draw(); if (!out.open) out.showModal();
  });
  return picked ? restore(C, picked) : '';
}
async function restore(C, docs) {
  let n = 0, bad = 0; const start = Date.now(), first = !FILES.length, had = C.docs.filter(d => hasIt(d.m)).length;
  for (const [i, it] of docs.entries()) {
    busy(`Recuperando ${i + 1} de ${docs.length}…`); let doc; try {
      if (it.d) { const d = it.d, full = !!d.original, buf = full ? from64(d.original) : new TextEncoder().encode(JSON.stringify({ sections: d.sections })).buffer, m = { id: uid(), name: d.file, ext: full ? extOf(d.file, buf) : 'lib', kind: d.type, size: d.size || buf.byteLength, added: Date.now(), opened: start - i, done: 0, ...(d.category ? { cat: sameCat(d.category) } : {}), ...(full ? d.reading : { textOnly: true, srcPages: d.pages }) };
        doc = await readDoc(d.file, buf, again => { busy(''); return askPassword(d.file, again); }, m.ext); await cover(m, doc); await keep(m, buf); if (full && d.ocr) await keepOcr(m, d.ocr); FILES.push(m); }
      else { const buf = await it.get(), m = { id: uid(), ...it.m, size: it.m.size || buf.byteLength, added: it.m.added || Date.now(), opened: start - i, ...(it.m.cat ? { cat: sameCat(it.m.cat) } : {}) }; await keep(m, buf); if (it.ocr) await keepOcr(m, it.ocr); FILES.push(m); }
      n++;
    } catch (e) { console.error(e); bad++; } finally { doc?.close(); }
  }
  if (C.saved && first && n === C.docs.length) noteCopy(C.saved); return tally(n, had, bad);
}

// ---------- Settings: everything about bringing files in, taking them out and keeping a copy ----------
const tuning = $('#settings'); $('#gear').innerHTML = mark.gear;
const dayOf = t => { const d = new Date(t), days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5); return days <= 0 ? `hoy a las ${d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}` : days === 1 ? 'ayer' : `el ${d.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) })}`; };
let copied = 0; try { copied = +localStorage.getItem('visor-copia') || 0; } catch { /* as if there were none */ }
const noteCopy = t => { copied = t; try { localStorage.setItem('visor-copia', t); } catch { /* until the app is closed */ } gear(); }, uncopied = () => FILES.filter(f => !copied || f.added > copied).length;
function gear() { const n = uncopied(), g = $('#gear'); g.classList.toggle('due', !!n); g.setAttribute('aria-label', n ? `Ajustes. ${n === 1 ? 'Hay 1 documento' : `Hay ${n} documentos`} sin copia` : 'Ajustes'); }
function openSettings() {
  const n = FILES.length, left = uncopied(), size = FILES.reduce((s, f) => s + f.size, 0), row = (a, i, t, d, off) => `<button data-a="${a}" ${off ? 'disabled' : ''}>${mark[i]}<span><b>${t}</b><small>${d}</small></span>${mark.right}</button>`;
  tuning.innerHTML = `<div class="top"><h2>Ajustes</h2>${shutTop}</div><div class="rows">
  <h3>Importar</h3><div class="acting">${row('pick', 'plus', 'Importar ficheros', KINDLIST)}</div>
  <h3>Copia de seguridad</h3>${n ? `<p class="state ${left ? 'due' : 'good'}">${left ? '' : mark.ok}<span>${!copied ? 'Aún no has guardado ninguna copia.' : `Última copia: ${dayOf(copied)}. ${left ? `${left === 1 ? 'Hay 1 documento nuevo' : `Hay ${left} documentos nuevos`} desde entonces.` : 'Están todos tus documentos.'}`}</span></p>` : ''}
  <div class="acting">${row('backup', 'save', 'Guardar copia de todo', n ? `${n === 1 ? 'Tu documento' : `Tus ${n} documentos`} con marcadores, página y categorías. Unos ${sizeOf(size)}` : 'Cuando tengas algún documento', !n)}${row('recover', 'back', 'Recuperar una copia', 'Todos los documentos o solo los que elijas')}</div>
  <h3>Exportar</h3><div class="acting">${row('export', 'out', 'Exportar títulos', 'Uno, varios o todos, y en qué formato', !n)}</div>
  <h3>En este dispositivo</h3><p class="soft">${n ? `${n} ${n === 1 ? 'documento' : 'documentos'}, ${sizeOf(size)}` : 'Aún no hay documentos'}. No se envían a ningún sitio.</p><p id="net" class="soft" role="status"></p></div>`; netLine(); if (!tuning.open) tuning.showModal();
}
function pickFile(accept) { const i = $('#pick'); if (accept) i.accept = accept; else i.removeAttribute('accept'); i.click(); }

// ---------- Export: choose, prepare, look at the result, download ----------
const out = $('#out'); let X = null, downloads = null; const alone = window.top === window && !window.claude;        // the installed copy, outside Claude: the browser's own ways of saving
const own = { async save({ filename, data }) {
  const f = new File([data], filename, { type: data.type || 'application/octet-stream' });
  if (TOUCH.matches && navigator.canShare?.({ files: [f] })) try { return await navigator.share({ files: [f] }); } catch (e) { if (e.name === 'AbortError') throw { code: 'declined' }; console.error(e); }
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
} };
if (alone) downloads = own; else (async () => { try { downloads = await window.claude?.use?.('downloads'); } catch (e) { console.error(e); } })();
const libName = () => { try { return localStorage.getItem('visor-nombre') || 'Mi biblioteca'; } catch { return 'Mi biblioteca'; } };
// one: only that document; without it, the whole library is ticked
function startExport(one) { const inCat = !one && cat && page === 'mine' ? f => cat === NONE ? !f.cat : f.cat === cat : () => true, list = () => [...FILES].filter(f => !one || f.id === one).sort((a, b) => b.opened - a.opened); X = { list, one, pick: new Set(list().filter(inCat).map(f => f.id)), kind: 'copy', split: false, name: libName(), docs: null, run: 0 }; drawExport(); if (!out.open) out.showModal(); }
const chosen = () => X.list().filter(f => X.pick.has(f.id));
function drawExport() {
  const fs = X.list(), n = X.pick.size, big = chosen().reduce((s, f) => s + f.size, 0), two = (k, l, o) => `<div class="chips" role="group" aria-label="${l}"><span>${l}</span>${o.map(([v, t]) => `<button data-x="set" data-k="${k}" data-v="${v}" aria-pressed="${String(X[k]) === v}">${t}</button>`).join('')}</div>`, top = t => `<div class="top"><h2>${t}</h2><button class="rbtn" data-x="end" aria-label="Cerrar">${mark.x}</button></div>`;
  if (X.kind === 'copy' && X.blob) { const no = X.lost, k = X.got; out.innerHTML = `<div class="top"><h2>Copia lista</h2><button class="rbtn" data-x="end" aria-label="Cerrar">${mark.x}</button></div><div class="ready2">${mark.save}<b>${esc(X.file)}</b><span class="soft">${k} ${k === 1 ? 'documento' : 'documentos'}, ${sizeOf(X.blob.size)}</span></div>${no.length ? `<p class="said">No se ${no.length === 1 ? 'ha' : 'han'} podido incluir: ${esc(no.join(', '))}</p>` : ''}${TOUCH.matches && downloads === own ? '<p class="soft">Pulsa Guardar y elige <b>Guardar en Archivos</b>. En iCloud Drive la tendrás aunque cambies de móvil.</p>' : ''}<div class="acts"><button class="main" data-x="save" ${downloads ? '' : 'disabled'}>Guardar</button></div>${downloads ? '' : '<p class="soft">Aquí no se puede descargar. Abre el visor en claude.ai o en la app de Claude.</p>'}`; return; }
  if (X.docs) { const D = X.docs, ok = D.filter(d => d.d), no = D.filter(d => !d.d), w = ok.reduce((s, d) => s + d.d.words, 0);
    out.innerHTML = `${top('Revisa antes de descargar')}<p><b>${esc(X.file)}</b><br><span class="soft">${ok.length} de ${D.length} ${D.length === 1 ? 'documento' : 'documentos'}, ${w.toLocaleString('es-ES')} palabras, ${sizeOf(X.blob?.size || 0)}</span></p>
    <ul class="check">${D.map((d, i) => `<li class="${d.d ? d.warn ? 'warn' : '' : 'no'}"><details ${d.d ? '' : 'inert'}><summary><b>${esc(titleOf(d.f.name))}</b><small>${esc(d.d ? infoOf(d.d) + `, ${d.d.sections.length} ${d.d.sections.length === 1 ? 'apartado' : 'apartados'}` : '')}${d.warn ? `${d.d ? '. ' : ''}<em>${esc(d.warn)}</em>` : ''}</small></summary>${d.d ? `<pre>${esc(docMd(d.d).slice(0, 1500))}${docMd(d.d).length > 1500 ? '…' : ''}</pre>` : ''}</details></li>`).join('')}</ul>
    <div class="acts"><button data-x="back">Volver</button>${ok.length && X.kind === 'md' && !X.split ? '<button data-x="copy">Copiar</button>' : ''}<button class="main" data-x="save" ${ok.length && downloads ? '' : 'disabled'}>Descargar</button></div>${downloads ? '' : '<p class="soft">Aquí no se puede descargar. Abre el visor en claude.ai o en la app de Claude.</p>'}`; return; }
  const y = out.querySelector('.check')?.scrollTop;
  out.innerHTML = `${X.one ? `${top('Exportar documento')}<p><b>${esc(fs[0].name)}</b><br><span class="soft">${esc(KIND(fs[0]))}, ${sizeOf(fs[0].size)}</span></p>` : `${top('Exportar títulos')}<label class="nm">Nombre<input type="text" id="x-name" maxlength="80" value="${esc(X.name)}" autocomplete="off"></label>`}
  ${two('kind', 'Formato', [['copy', 'Copia'], ['epub', 'EPUB'], ['md', 'Markdown'], ['json', 'JSON']])}<p class="soft">${X.kind === 'copy' ? `<b>Recomendado.</b> ${X.one ? 'El fichero original' : 'Los ficheros originales'}, con marcadores, página y categoría, para recuperar${X.one ? 'lo' : 'los'} aquí. Es un zip de unos ${sizeOf(big)}.` : X.kind === 'json' ? 'El texto en apartados, para otros programas o una IA. No guarda imágenes ni marcadores.' : X.kind === 'epub' ? `Libro electrónico, para apps de lectura donde cambias la letra.${X.one ? '' : ' Un libro por documento, en un zip.'} Sin imágenes.` : 'Texto con títulos, listas y tablas, para leer o editar en cualquier sitio. Sin imágenes.'}</p>
  ${X.one || X.kind !== 'md' ? '' : two('split', 'Ficheros', [['false', 'Uno solo'], ['true', 'Uno por documento (zip)']])}
  ${X.one ? '' : `<div class="pickhead"><b>${n} de ${fs.length} elegidos</b><button data-x="all">${n === fs.length ? 'Quitar todos' : 'Elegir todos'}</button></div>
  <ul class="check">${fs.map(f => `<li><label class="tick"><input type="checkbox" data-id="${f.id}" ${X.pick.has(f.id) ? 'checked' : ''}><span>${esc(titleOf(f.name))}<small>${esc(KIND(f))}, ${sizeOf(f.size)}</small></span></label></li>`).join('')}</ul>`}
  <div class="acts"><button class="main" data-x="make" ${n ? '' : 'disabled'}>${X.kind === 'copy' ? 'Preparar copia' : 'Preparar y revisar'}</button></div>`; if (y) out.querySelector('.check').scrollTop = y;
}
async function make() {
  const x = X, run = ++x.run, fs = chosen(), D = [], live = () => X === x && x.run === run; x.name = x.name.trim() || 'Mi biblioteca'; if (!x.one) try { localStorage.setItem('visor-nombre', x.name); } catch { /* only now */ }
  out.innerHTML = '<div class="work" role="status"><b>Preparando…</b><p></p><button data-x="stop">Cancelar</button></div>'; const say = t => { if (live()) out.querySelector('.work p').textContent = t; };
  if (x.kind === 'copy') {
    x.lost = []; x.got = 0; x.full = fs.length === FILES.length; x.began = Date.now(); const each = async function* () { for (const [i, f] of fs.entries()) { if (!live()) return; say(`${i + 1} de ${fs.length}: ${f.name}`); const buf = await load(f).catch(() => null); if (!buf) { x.lost.push(f.name); continue; } x.got++; yield { m: f, buf, ocr: await loadOcr(f) }; } };
    try { const b = await makeCopy(x.name, each()); if (!live()) return; if (!x.got) throw new Error('nothing to keep'); x.blob = b; } catch (e) { console.error(e); if (live()) { toast('No se ha podido preparar la copia. Prueba con menos documentos.'); drawExport(); } return; }
    x.file = `${fs.length === 1 ? safeName(nameOf(fs[0])) : x.full ? 'Copia del visor' : safeName(x.name)} ${new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10)}.zip`; drawExport(); return;
  }
  for (const [i, f] of fs.entries()) {
    say(`${i + 1} de ${fs.length}: ${f.name}`); let doc; try {
      const buf = await load(f); if (!buf) throw new Problem('El navegador ha borrado este fichero.'); doc = await readDoc(f.name, buf, again => askPassword(f.name, again, out), f.ext); if (!live()) return;
      const got = await textOf(f, doc, (a, b) => say(`${i + 1} de ${fs.length}: ${f.name}, página ${a} de ${b}`)), parts = got.x, part = got.ocr && got.ocr.pages.includes(null) ? got.ocr.pages.filter(Boolean).length : 0; if (!live()) return; const words = wordCountOf(parts), pics = picturesOf(parts), pages = doc.image ? 1 : doc.pages?.n || f.srcPages || 0;
      const none = 'Son imágenes. Ábrelo y pulsa Texto para leerlo antes'; if (!parts.length) { D.push({ f, warn: none + '. No se exporta' }); continue; }
      D.push({ f, warn: part ? `Leídas ${part} de ${pages} páginas` : got.ocr ? 'Texto leído de imágenes: puede tener erratas' : words < pages * 15 ? 'Muy poco texto para sus páginas. Revísalo' : pics ? `${pics} ${pics === 1 ? 'imagen no incluida' : 'imágenes no incluidas'}` : '', d: { title: titleOf(f.name), file: f.name, type: KIND(f), size: f.size, ...(pages ? { pages } : {}), words, added: new Date(f.added).toISOString(), ...(f.cat ? { category: f.cat } : {}), sections: sectionsOf(parts) } });
    } catch (e) { console.error(e); D.push({ f, warn: e instanceof Problem && e.message ? e.message : 'No se ha podido leer' }); } finally { doc?.close(); }
  }
  const docs = D.map(d => d.d).filter(Boolean), one = docs.length === 1 && fs.length === 1 ? docs[0].title : x.name; if (docs.length) try { x.blob = x.kind === 'json' ? jsonFile(x.name, docs) : x.kind === 'epub' ? docs.length === 1 && x.list().length === 1 ? await epubOf(docs[0]) : await zipOf(docs, 'epub', epubOf) : x.split ? await zipOf(docs, 'md', docMd) : new Blob([allMd(x.name, docs)], { type: 'text/markdown' }); } catch (e) { console.error(e); toast('No hay memoria para tanto. Elige menos documentos.'); if (live()) drawExport(); return; }
  if (!live()) return; x.file = safeName(one) + (x.kind === 'json' ? '.json' : x.kind === 'epub' ? x.list().length === 1 ? '.epub' : '.zip' : x.split ? '.zip' : '.md'); x.docs = D; drawExport();
}
const XDO = {
  end: () => out.close(), all: () => { X.pick = X.pick.size === FILES.length ? new Set() : new Set(FILES.map(f => f.id)); drawExport(); }, set: t => { const v = t.dataset.v; X[t.dataset.k] = v === 'true' ? true : v === 'false' ? false : v; drawExport(); }, make, stop: () => { X.run++; drawExport(); }, back: () => { X.docs = X.blob = null; drawExport(); },
  copy: async () => { try { await navigator.clipboard.writeText(allMd(X.name, X.docs.map(d => d.d).filter(Boolean))); say('Copiado.'); } catch (e) { console.error(e); say('No se ha podido copiar. Usa Descargar.'); } },
  save: async () => { try { await downloads.save({ filename: X.file, data: X.blob }); if (X.kind === 'copy') { if (X.full && !X.lost.length) noteCopy(X.began); const n = X.file; out.close(); toast('Copia guardada: ' + n); return; } say('Exportado: ' + X.file); } catch (e) { console.error(e); if (e?.code !== 'declined') say({ rate_limited: 'Espera un momento y prueba otra vez.', too_large: 'Es demasiado grande. Elige menos documentos.', host_unavailable: 'Esta app no puede guardar ficheros. Abre el visor en un navegador.' }[e?.code] || 'No se ha podido descargar.'); } },
};
const say = t => { let p = out.querySelector('.said'); if (!p) { p = document.createElement('p'); p.className = 'said'; p.setAttribute('role', 'status'); out.append(p); } p.textContent = t; };
out.addEventListener('click', ev => { if (!X) return; const b = ev.target.closest('[data-x]'); if (b) XDO[b.dataset.x](b); else if (ev.target === out && !out.querySelector('.work')) out.close(); });
out.addEventListener('close', () => { if (X) X.run++; X = null; out.innerHTML = ''; });
out.addEventListener('input', ev => { const t = ev.target; if (!X) return; else if (t.id === 'x-name') X.name = t.value; else if (t.dataset.id) { if (t.checked) X.pick.add(t.dataset.id); else X.pick.delete(t.dataset.id); drawExport(); out.querySelector(`[data-id="${t.dataset.id}"]`)?.focus({ preventScroll: true }); } });

const gone = new Map();
function remove(id) {
  const m = FILES.find(f => f.id === id); FILES = FILES.filter(f => f !== m); shelf(); const wipe = () => { gone.delete(id); session.delete(id); session.delete(id + ':ocr'); if (base) write(['meta', 'data'], t => { t.objectStore('meta').delete(id); t.objectStore('data').delete(id); t.objectStore('data').delete(id + ':ocr'); }).catch(console.error); };
  gone.set(id, setTimeout(wipe, 8200)); toast(`Quitado: ${m.name}`, 'Deshacer', () => { clearTimeout(gone.get(id)); gone.delete(id); FILES.push(m); shelf(); });
}
function askPassword(name, again, inside = document.body) {
  return new Promise(ok => { const d = document.createElement('div'); d.className = 'ask'; d.style.cssText = 'position:fixed;z-index:80'; d.innerHTML = `<form><label>${again ? 'Esa contraseña no vale. Prueba otra vez.' : `Contraseña de ${esc(name)}`}<input type="password" id="pass" autocomplete="off"></label><div><button type="button">Cancelar</button><button class="main">Abrir</button></div></form>`; const end = v => { d.remove(); ok(v); }; d.querySelector('form').onsubmit = e => { e.preventDefault(); end(d.querySelector('input').value); }; d.querySelector('[type=button]').onclick = () => end(null); inside.append(d); d.querySelector('input').focus(); });
}

// ---------- The reader ----------
const LOOK = { size: 19, face: 'serif', tone: 'auto', gap: 'normal', mode: 'pages', sheets: WIDE.matches ? 'scroll' : 'pages' };
try { Object.assign(LOOK, JSON.parse(localStorage.getItem('visor-look') || '{}')); } catch { /* the usual look */ }
const lookSaved = () => { try { localStorage.setItem('visor-look', JSON.stringify(LOOK)); } catch { /* until the app is closed */ } };
const isDark = () => LOOK.tone === 'night' || (LOOK.tone === 'auto' && (root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme:dark)').matches));
let R = null; const q = s => el.querySelector(s), sheets = () => R.view === 'page', paged = () => (sheets() ? LOOK.sheets : LOOK.mode) === 'pages';
// R: m (its card), doc, view, x (parts), ch, p, f (part, block, how much of it), page/pages (screens of the part), sheet, zoom

async function openFile(m) {
  busy('Abriendo…'); let doc; const turnNo = openFile.n = (openFile.n || 0) + 1;
  try { const buf = await load(m); if (!buf) throw new Problem('Este navegador ha borrado el fichero para hacer sitio. Quítalo y ábrelo otra vez.'); doc = await readDoc(m.name, buf, again => { busy(''); return askPassword(m.name, again); }, m.ext); }
  catch (e) { busy(''); if (turnNo === openFile.n) { fail(e); location.hash = ''; } return; }
  busy(''); if (turnNo !== openFile.n) return doc.close(); const w = m.place || {};
  R = { m, doc, view: doc.pages ? 'page' : 'text', x: doc.parts, ch: w.ch || 0, p: w.p || 0, f: w.f || 0, page: 0, pages: 1, sheet: clamp(w.sheet || 0, 0, (doc.pages?.n || 1) - 1), zoom: 1, q: '', panel: '', cache: new Map() };
  el.innerHTML = `<div class="hold"></div><div class="rpanel" hidden></div><div class="rbot"><i class="rgo" aria-hidden="true"></i><div class="bar"><button class="rbtn" data-r="close" aria-label="Cerrar el fichero">${mark.x}</button><span class="wide name">${esc(m.name)}</span><button class="rbtn" data-r="parts" aria-label="Índice, páginas y buscador">${mark.list}</button><button class="rbtn" data-r="less"></button><button class="rbtn up" data-r="more"></button><button class="rbtn" data-r="flip"></button><button class="rbtn" data-r="flag" aria-pressed="false">${mark.flag}</button><button class="rbtn" data-r="look" aria-label="Más opciones">${mark.set}</button>${doc.pages ? '<button class="swap" data-r="swap"></button>' : ''}<button class="rbtn wide" data-r="prev" aria-label="Página anterior">${mark.left}</button><label class="wide"><input type="range" min="1" aria-label="Página"></label><button class="rbtn wide" data-r="next" aria-label="Página siguiente">${mark.right}</button></div><p class="rat"></p></div><p class="sr" role="status"></p>`;
  const hold = q('.hold'); hold.style.display = 'contents'; el.hidden = false; root.classList.add('reads'); for (const e of [$('#shelf'), $('header')]) e.inert = true;
  m.opened = Date.now(); saveMeta(m); if (doc.pages && m.view === 'text') await swap('text', true);
  else if (doc.text && !m.view && !WIDE.matches && doc.pages.size(0).h > doc.pages.size(0).w) {       // on a phone, a book in PDF opens as text; a worksheet or slides, as they are
    const x = await getText().catch(() => []); if (R?.doc !== doc) return; if (doc.pages.n > 4 && wordCountOf(x) > doc.pages.n * 120) { R.view = m.view = 'text'; toast('En texto, para cambiar la letra con A− y A+. Página muestra el original.'); } else { m.view = 'page'; if (R.scan) toast('Este PDF son imágenes. Se puede leer su texto para cambiar la letra.', 'Leer texto', () => { if (R?.m === m) askOcr(); }); } saveMeta(m);
  }
  if (R?.doc === doc) show();
}
function closeFile() {
  openFile.n = (openFile.n || 0) + 1; if (!R) return; R.stopOcr?.(); keepPlace(true); eye.disconnect(); near?.disconnect(); for (const c of R.cache.values()) c.canvas.width = 0; R.doc.close(); R = null; el.hidden = true; el.innerHTML = ''; root.classList.remove('reads'); for (const e of [$('#shelf'), $('header')]) e.inert = false; shelf();
}
const dress = () => { el.dataset.tone = LOOK.tone; el.dataset.face = LOOK.face; el.dataset.gap = LOOK.gap; el.dataset.mode = LOOK.mode; el.toggleAttribute('data-dark', isDark()); el.style.setProperty('--rs', LOOK.size + 'px'); };
function show() {
  eye.disconnect(); near?.disconnect(); q('.hold').innerHTML = sheets() ? `<div class="pwin ${paged() ? 'one' : 'all'} ${R.doc.image ? 'kimg' : ''}" tabindex="-1"><div class="stage"></div></div>` : '<div class="rwin" tabindex="-1"><article class="rtext"></article></div>';
  dress(); if (sheets()) lay(); else part(); eye.observe(win()); win().focus({ preventScroll: true });
}
const win = () => q('.pwin,.rwin');

// ----- As text: columns the size of the screen, moved sideways -----
const lines = () => q('.rtext').querySelectorAll('[data-n]');
function part(end) {
  R.ch = clamp(R.ch, 0, R.x.length - 1); const P = R.x[R.ch], bs = P.blocks; R.p = clamp(R.p, 0, bs.length - 1);
  q('.rtext').innerHTML = `${bs[0].h || P.plain || P.cut || R.x.length < 2 ? '' : `<h2 class="rtitle">${esc(P.name)}</h2>`}${bs.map((b, i) => `<div class="b${b.h ? ' t-h' : ''}${b.lines ? ' lines' : ''}" data-n="${i}">${b.html}</div>`).join('')}${R.ch < R.x.length - 1 ? `<div class="rnext"><button data-r="nextpart">Sigue: ${esc(R.x[R.ch + 1].name.slice(0, 80))}</button></div>` : ''}<i class="rstop"></i>`; settle(end);
}
function settle(end) {
  const w0 = win(), text = q('.rtext'); if (!text || !w0.clientHeight) return; el.style.setProperty('--wh', w0.clientHeight + 'px');
  if (!paged()) { text.style.cssText = ''; R.page = 0; R.pages = 1; const e = lines()[R.p]; w0.scrollTop = end ? 1e7 : R.p || R.f ? e.offsetTop + R.f * e.offsetHeight - 12 : 0; return foot(); }
  w0.scrollTop = 0; const w = w0.clientWidth, m = Math.max(22, Math.round(w * .06)), two = w >= 900, side = !two && w > 700 ? Math.round((w - 620) / 2) : m, col = two ? (w - 4 * side) / 2 : w - 2 * side;
  text.style.cssText = `height:${w0.clientHeight}px;padding:10px ${side}px 6px;column-width:${col}px;column-gap:${2 * side}px`; R.w = w; R.pages = pageOf(q('.rstop').getClientRects()[0] || text.getBoundingClientRect()) + 1;
  if (end) R.page = R.pages - 1; else if (!R.p && !R.f) R.page = 0; else { const r = lines()[R.p].getClientRects(), a = pageOf(r[0]), b = pageOf(r[r.length - 1]); R.page = Math.min(b, a + Math.floor(R.f * (b - a + 1) + .001)); }
  slide(false); foot();
}
const pageOf = r => Math.max(0, Math.floor((r.left - q('.rtext').getBoundingClientRect().left + 1) / R.w));
const calm = matchMedia('(prefers-reduced-motion:reduce)');
const slide = (soft, dx = 0) => { const t = sheets() ? q('.stage') : q('.rtext'); if (!t) return; t.style.transition = soft && !calm.matches ? 'transform .22s ease-out' : 'none'; t.style.transform = sheets() ? (dx ? `translate3d(${dx}px,0,0)` : '') : `translate3d(${dx - R.page * R.w}px,0,0)`; };
function where() {
  if (sheets()) return; const ps = lines(), w = win(); let lo = 0, hi = ps.length - 1; if (hi < 0) return;
  const last = e => { if (!paged()) return e.offsetTop + e.offsetHeight > w.scrollTop + 14; const r = e.getClientRects(); return pageOf(r[r.length - 1]) >= R.page; };
  while (lo < hi) { const mid = (lo + hi) >> 1; if (last(ps[mid])) hi = mid; else lo = mid + 1; }
  const e = ps[lo]; R.p = lo; if (!paged()) R.f = clamp((w.scrollTop + 12 - e.offsetTop) / e.offsetHeight, 0, .99); else { const r = e.getClientRects(), a = pageOf(r[0]), b = pageOf(r[r.length - 1]); R.f = Math.max(0, R.page - a) / (b - a + 1); }
}
function goPart(n, end, p = 0) { if (n < 0 || n >= R.x.length) return; R.ch = n; R.p = p; R.f = 0; part(end); if (end) where(); foot(); keepPlace(); }
function turn(by) {
  if (!paged()) return win().scrollBy({ top: by * win().clientHeight * .85, behavior: calm.matches ? 'auto' : 'smooth' });
  if (sheets()) { const to = R.sheet + by; if (to < 0 || to >= R.doc.pages.n) return slide(true); return goSheet(to, by); }
  const to = R.page + by; if (to < 0) return R.ch ? goPart(R.ch - 1, true) : slide(true); if (to >= R.pages) return R.ch < R.x.length - 1 ? goPart(R.ch + 1) : slide(true);
  R.page = to; slide(true); where(); foot(); keepPlace(); q('.sr').textContent = `Página ${R.page + 1} de ${R.pages}`;
}

// ----- As it is: each page drawn on a canvas, only those near the screen -----
let near; const boxes = () => q('.stage').children;
const fitOf = i => { const w = win(), { w: a, h: b } = R.doc.pages.size(i); return paged() ? Math.min(w.clientWidth / a, w.clientHeight / b) : Math.min(w.clientWidth, 860) / a; };
const sizeBox = (b, i) => { const s = fitOf(i) * R.zoom, z = R.doc.pages.size(i); b.style.width = Math.floor(z.w * s) + 'px'; b.style.height = Math.floor(z.h * s) + 'px'; };
function lay() {
  const w = win(), stage = q('.stage'); if (!w.clientHeight) return; near?.disconnect(); R.w = w.clientWidth; w.classList.toggle('fit', paged() && R.zoom <= 1);
  if (paged()) { if (boxes().length !== 1) stage.innerHTML = '<div class="pbox"></div>'; const b = boxes()[0]; b.dataset.p = R.sheet; sizeBox(b, R.sheet); fill(b); }
  else {
    if (boxes().length !== R.doc.pages.n || stage.dataset.all !== '1') { stage.innerHTML = Array.from({ length: R.doc.pages.n }, (_, i) => `<div class="pbox" data-p="${i}"></div>`).join(''); stage.dataset.all = 1; }
    [...boxes()].forEach(sizeBox); near = new IntersectionObserver(es => { for (const e of es) { const b = e.target; b.near = e.isIntersecting; if (b.near) fill(b); else if (b.firstChild) { const i = +b.dataset.p, c = R?.cache.get(i); if (c) { c.canvas.width = 0; R.cache.delete(i); } b.replaceChildren(); } } }, { root: w, rootMargin: '80% 0px' }); for (const b of boxes()) near.observe(b);
  }
  foot();
}
let chain = Promise.resolve();
// One page is drawn at a time. What is no longer wanted when its turn comes is skipped.
function draw(i) {
  const r = R, key = Math.round(fitOf(i) * r.zoom * 1000), had = r.cache.get(i); if (had?.key === key) return Promise.resolve(had.canvas);
  const run = async () => {
    if (R !== r || !sheets() || Math.round(fitOf(i) * r.zoom * 1000) !== key || (paged() ? Math.abs(i - r.sheet) > 1 : !boxes()[i]?.near)) return null; if (r.cache.get(i)?.key === key) return r.cache.get(i).canvas;
    const c = document.createElement('canvas'), z = r.doc.pages.size(i); let s = key / 1000 * Math.min(3, devicePixelRatio || 1); s = Math.min(s, Math.sqrt(9e6 / (z.w * z.h))); await r.doc.pages.draw(i, c, s);       // iPhones refuse very large canvases
    const z2 = r.doc.pages.size(i), out = r.cache.get(i); if (R !== r) { c.width = 0; return null; } if (z2.w !== z.w || z2.h !== z.h) { const b = [...boxes()].find(b => +b.dataset.p === i); if (b) sizeBox(b, i); }
    r.cache.set(i, { key: Math.round(fitOf(i) * r.zoom * 1000) === key || z2.w !== z.w ? Math.round(fitOf(i) * r.zoom * 1000) : key, canvas: c }); if (out) setTimeout(() => { out.canvas.width = 0; }, 100);
    if (paged()) for (const [k, v] of r.cache) if (Math.abs(k - r.sheet) > 1) { v.canvas.width = 0; r.cache.delete(k); } return c;
  };
  const p = chain.then(run).catch(e => { console.error(e); return null; }); chain = p; return p;
}
async function fill(b) {
  const i = +b.dataset.p, r = R, had = R.cache.get(i); if (had) { if (b.firstChild !== had.canvas) b.replaceChildren(had.canvas); } else if (b.firstChild) b.replaceChildren();
  const c = await draw(i); if (c && R === r && +b.dataset.p === i && b.isConnected) { if (b.firstChild !== c) b.replaceChildren(c); if (paged()) for (const n of [i + 1, i - 1]) if (n >= 0 && n < r.doc.pages.n) draw(n); }
}
function goSheet(n, by = 0) {
  R.sheet = clamp(n, 0, R.doc.pages.n - 1); q('.sr').textContent = `Página ${R.sheet + 1} de ${R.doc.pages.n}`;
  if (paged()) { slide(false); lay(); const w = win(); w.scrollTop = 0; w.scrollLeft = by < 0 ? 1e6 : 0; if (by && !calm.matches) q('.stage').animate?.([{ transform: `translateX(${by * 60}px)`, opacity: .4 }, { transform: 'none', opacity: 1 }], { duration: 170, easing: 'ease-out' }); }
  else { win().scrollTop = boxes()[R.sheet].offsetTop - 10; foot(); } keepPlace();
}
// Keeps the point (cx, cy) of the window where it was
function zoomTo(z, cx = win().clientWidth / 2, cy = win().clientHeight / 2) {
  z = clamp(z, paged() ? 1 : .4, 6); if (Math.abs(z - 1) < .04) z = 1; const w = win(), b = paged() ? boxes()[0] : boxes()[R.sheet], fx = (w.scrollLeft + cx - b.offsetLeft) / b.offsetWidth, fy = (w.scrollTop + cy - b.offsetTop) / b.offsetHeight;
  if (z === R.zoom) return; R.zoom = z; lay(); w.scrollLeft = fx * b.offsetWidth + b.offsetLeft - cx; w.scrollTop = fy * b.offsetHeight + b.offsetTop - cy;
}

// ----- From page to text and back, on the same page of the PDF -----
async function getText() { if (R.x) return R.x; const r = R; busy('Leyendo el texto…'); try { const t = await textOf(r.m, r.doc, (a, b) => busy(`Leyendo el texto… ${Math.round(100 * a / b)} %`)); r.scan = t.scan; r.ocr = t.ocr; if (t.x.length) r.x = t.x; return t.x; } finally { busy(''); } }
async function swap(to, first, asked) {
  const r = R; if (to === 'text') {
    let x; try { x = await getText(); } catch (e) { fail(e); return; } if (R !== r) return; if (!first && !asked && r.scan && !(r.ocr && !r.ocr.pages.includes(null) && x.length)) return askOcr(); if (!x.length) return;
    if (!first) toText(r.sheet);
    r.view = 'text';
  } else { where(); r.sheet = r.from && r.from.ch === r.ch && r.from.page === r.page && r.from.size === LOOK.size && paged() ? r.from.sheet : r.x[r.ch].blocks[r.p].page ?? r.sheet; r.view = 'page'; r.zoom = 1; }
  if (!first) { const s = r.sheet; r.m.view = r.view; show(); if (to === 'text') cameFrom(s); keepPlace(); }
}
const cameFrom = sheet => { R.from = { sheet, ch: R.ch, page: R.page, size: LOOK.size }; };      // going back without having moved returns to the same page
function toText(page) { const b0 = R.x[R.ch]?.blocks[R.p]; if (b0?.page === page) return; R.f = 0; for (let c = 0; c < R.x.length; c++) { const p = R.x[c].blocks.findIndex(b => b.page >= page); if (p >= 0) { R.ch = c; R.p = p; return; } } R.ch = R.x.length - 1; R.p = R.x[R.ch].blocks.length - 1; }

// ----- Bookmarks: { sheet } on a page, or { ch, p, f } in the text (sheet too when it comes from a PDF) -----
const marksHere = () => (R.m.marks || []).filter(k => {
  if (sheets()) return k.sheet === R.sheet; const b = R.x[R.ch].blocks[R.p]; if (k.ch == null) return b.page === k.sheet; if (k.ch !== R.ch) return false;
  if (!paged()) return k.p === R.p; const r = lines()[k.p]?.getClientRects(); if (!r?.length) return false; const a = pageOf(r[0]), z = pageOf(r[r.length - 1]); return Math.min(z, a + Math.floor(k.f * (z - a + 1) + .001)) === R.page;
});
function flag() {
  const here = marksHere(), all = R.m.marks || []; if (here.length) { R.m.marks = all.filter(k => !here.includes(k)); toast('Marcador quitado'); }
  else { if (!sheets()) where(); const b = sheets() ? null : R.x[R.ch].blocks[R.p]; R.m.marks = [...all, { ...(b ? { ch: R.ch, p: R.p, f: +R.f.toFixed(3), ...(b.page == null ? {} : { sheet: b.page }), text: b.text.slice(0, 90) } : { sheet: R.sheet }), at: Date.now() }]; toast('Marcador puesto. Está en el índice.'); }
  saveMeta(R.m); foot();
}
const markName = k => k.text || `Página ${k.sheet + 1}`, markPlace = k => k.sheet != null ? (k.text ? `Página ${k.sheet + 1}` : '') : R.x?.[k.ch]?.name || '';
const markList = () => { const a = [...(R.m.marks || [])].sort((a, b) => (a.sheet ?? 0) - (b.sheet ?? 0) || (a.ch ?? 0) - (b.ch ?? 0) || (a.p ?? 0) - (b.p ?? 0)); return a.length ? `<h3>Marcadores</h3>${a.map(k => `<div class="mk"><button class="rline" data-r="mark" data-at="${+k.at}">${esc(markName(k))}<small>${esc(markPlace(k))}</small></button><button class="rbtn" data-r="unmark" data-at="${+k.at}" aria-label="Quitar marcador">${mark.x}</button></div>`).join('')}<h3>Índice</h3>` : ''; };
function goMark(k) {
  if (sheets()) return goSheet(k.sheet ?? 0); if (k.ch == null) { toText(k.sheet); goPart(R.ch, false, R.p); return cameFrom(k.sheet); }
  R.ch = k.ch; R.p = k.p; R.f = k.f; part(); keepPlace();
}
function restart() {
  const b = { ch: R.ch, p: R.p, f: R.f, sheet: R.sheet }, m = R.m, go = w => { if (R?.m !== m) return; Object.assign(R, w); if (sheets()) { R.zoom = 1; goSheet(R.sheet); } else { part(); keepPlace(); } }; shut(); go({ ch: 0, p: 0, f: 0, sheet: 0 }); toast('Desde el principio', 'Deshacer', () => go(b));
}

// ----- Pictures to text: page by page, kept every few pages, so it can stop and go on -----
function askOcr() {
  const r = R, n = r.doc.pages.n, read = r.ocr ? r.ocr.pages.filter(Boolean).length : 0, d = document.createElement('div'); d.className = 'ask'; let lang = r.ocr?.lang || (() => { try { return localStorage.getItem('visor-idioma'); } catch { return null; } })() || 'spa', stop = false, light = null;
  const end = () => { d.remove(); light?.release?.().catch?.(() => {}); }, see = async () => { end(); if (R !== r) return; r.x = null; r.sums = null; await swap('text', false, true); };
  const draw = () => { d.innerHTML = `<form><h2>${read ? 'Seguir leyendo el texto' : 'Leer el texto de las imágenes'}</h2><p>${read ? `Leídas ${read} de ${n} páginas.` : `${n === 1 ? 'Esta página es una imagen' : `Este PDF son ${n} imágenes`}. Sirve para un apuro: sale el texto seguido, sin el diseño de la página, y puede haber erratas. Se lee aquí mismo, sin enviarlo a ningún sitio.`}</p><div class="chips" role="group" aria-label="Idioma"><span>Idioma del texto</span>${[['spa', 'Español'], ['eng', 'Inglés'], ['spa+eng', 'Los dos']].map(([v, t]) => `<button type="button" data-l="${v}" aria-pressed="${lang === v}">${t}</button>`).join('')}</div><div>${read ? '<button type="button" data-o="see">Ver lo leído</button>' : '<button type="button" data-o="no">Cancelar</button>'}<button class="main" data-o="go">${read ? 'Seguir' : 'Leer texto'}</button></div>${read ? '<button type="button" data-o="no">Cancelar</button>' : ''}</form>`; };
  const go = async () => {
    try { localStorage.setItem('visor-idioma', lang); } catch { /* only now */ } d.innerHTML = '<form><h2>Leyendo el texto</h2><p role="status">Preparando el lector…</p><progress max="1" value="0"></progress><p class="soft">Deja el visor abierto. Si paras, se guarda lo leído.</p><div><button type="button" data-o="stop">Parar</button></div></form>'; const p = d.querySelector('p'), bar = d.querySelector('progress'); let w, times = [];
    const kept = r.ocr?.pages.length === n ? { ...r.ocr, lang, pages: [...r.ocr.pages] } : { lang, n, pages: Array(n).fill(null) }; let fresh = 0; try {
      light = await navigator.wakeLock?.request?.('screen').catch(() => null); w = await Ocr.start(lang); const todo = kept.pages.map((x, i) => x ? -1 : i).filter(i => i >= 0), from = R === r ? r.sheet : 0; todo.sort((a, b) => (a < from) - (b < from) || a - b);      // from the page that is open onwards
      for (const [k, i] of todo.entries()) { if (stop || R !== r) break; const left = times.length > 1 ? Math.ceil((todo.length - k) * times.reduce((a, b) => a + b) / times.length / 60000) : 0; p.textContent = `Página ${n - todo.length + k + 1} de ${n}${left ? `, ${left === 1 ? 'queda 1 minuto' : `quedan unos ${left} minutos`}` : ''}`; bar.value = (n - todo.length + k) / n; const t = Date.now(); kept.pages[i] = await Ocr.page(w, r.doc.pages, i); times.push(Date.now() - t); if (++fresh % 5 === 0) await keepOcr(r.m, kept); }
    } catch (e) { console.error(e); toast(e instanceof Problem ? e.message : 'No se ha podido leer el texto en este navegador.'); } finally { w?.terminate().catch(() => {}); }
    if (fresh) { await keepOcr(r.m, kept); r.ocr = kept; } if (R !== r) return end(); if (!fresh) return end(); if (!Ocr.parts(kept).length) { end(); return toast('No aparece ningún texto en estas imágenes.'); } see();
  };
  d.addEventListener('click', ev => { const l = ev.target.closest('[data-l]'), o = ev.target.closest('[data-o]')?.dataset.o; if (l) { lang = l.dataset.l; draw(); } else if (o === 'no') end(); else if (o === 'see') see(); else if (o === 'stop') { stop = true; ev.target.disabled = true; ev.target.textContent = 'Parando…'; } });
  d.addEventListener('submit', ev => { ev.preventDefault(); go(); }); r.stopOcr = () => { stop = true; d.remove(); }; draw(); el.append(d); d.querySelector('.main').focus();
}

// ----- The row at the bottom -----
function done() { if (sheets()) return R.doc.pages.n < 2 ? 100 : Math.round(100 * (R.sheet + 1) / R.doc.pages.n); const s = R.sums ??= R.x.reduce((a, p) => [...a, a.at(-1) + p.blocks.reduce((n, b) => n + b.text.length + 1, 0)], [0]), bs = R.x[R.ch].blocks; const at = paged() ? (R.page + 1) / R.pages : bs.slice(0, R.p).reduce((n, b) => n + b.text.length + 1, 0) / (s[R.ch + 1] - s[R.ch]); const w = win(); if (!paged() && R.ch === R.x.length - 1 && w && w.scrollTop + w.clientHeight > w.scrollHeight - 60) return 100; return Math.round(100 * (s[R.ch] + at * (s[R.ch + 1] - s[R.ch])) / s.at(-1)); }
function foot() {
  const sh = sheets(), n = sh ? R.doc.pages.n : R.pages, i = sh ? R.sheet : R.page, name = !sh && R.x.length > 1 ? R.x[R.ch].name : '';
  q('.rat').textContent = [name.length > 30 ? name.slice(0, 28) + '…' : name, sh || paged() ? `página ${i + 1} de ${n}` : '', sh ? (R.zoom === 1 ? '' : `${Math.round(R.zoom * 100)} %`) : `${done()} %`].filter(Boolean).join(', ').replace(/^p/, 'P');
  q('.rgo').style.width = done() + '%'; const s = q('.bar input'); s.max = n; s.value = i + 1; s.disabled = n < 2 || (!sh && !paged()); s.setAttribute('aria-valuetext', `Página ${i + 1} de ${n}`);
  const [a, b] = [q('[data-r=less]'), q('[data-r=more]')]; a.textContent = sh ? '−' : 'A−'; b.textContent = sh ? '+' : 'A+'; a.style.fontSize = sh ? '22px' : ''; b.style.fontSize = sh ? '22px' : ''; a.setAttribute('aria-label', sh ? 'Alejar' : 'Letra más pequeña'); b.setAttribute('aria-label', sh ? 'Acercar' : 'Letra más grande'); a.disabled = sh ? R.zoom <= (paged() ? 1 : .4) : LOOK.size <= 13; b.disabled = sh ? R.zoom >= 6 : LOOK.size >= 37;
  const f = q('[data-r=flip]'), d = isDark(); if (f.dataset.d !== String(d)) { f.dataset.d = d; f.innerHTML = d ? mark.sun : mark.moon; f.setAttribute('aria-label', d ? 'Modo claro' : 'Modo oscuro'); } const g = q('[data-r=flag]'), on = marksHere().length > 0, t = q('.swap'); g.setAttribute('aria-pressed', on); g.setAttribute('aria-label', on ? 'Quitar el marcador' : 'Poner un marcador'); if (t) { t.textContent = sh ? 'Texto' : 'Página'; t.setAttribute('aria-label', sh ? 'Ver como texto adaptado a la pantalla' : 'Ver la página original'); }
}
let keeping; function keepPlace(now) { const m = R.m, r = R; clearTimeout(keeping); const go = () => { m.place = { ch: r.ch, p: r.p, f: +r.f.toFixed(3), sheet: r.sheet }; m.done = r.last; saveMeta(m); }; if (win()) r.last = done(); if (now) go(); else keeping = setTimeout(go, 1500); }

// ----- Index, search and look -----
const plain = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘]/g, "'").replace(/[“”]/g, '"');
function found() {
  const w = plain(R.q.trim()), out = []; let n = 0; R.x.forEach((P, ch) => P.blocks.forEach((b, i) => { const t = b.text.normalize('NFC'), s = plain(t), at = s.indexOf(w); if (at < 0) return; n++; if (out.length >= 80) return; const same = s.length === t.length; out.push({ ch, i, page: b.page, name: b.page == null ? P.name : `Página ${b.page + 1}`, a: same ? (at > 40 ? '…' : '') + t.slice(Math.max(0, at - 40), at) : '', m: same ? t.slice(at, at + w.length) : '', z: same ? t.slice(at + w.length, at + w.length + 70) : t.slice(0, 110) }); })); return { n, out };
}
async function partList() {
  if (R.q.trim().length > 1) { if (!R.x) { await getText(); if (!R) return ''; } if (!R.x) return '<p class="soft">Son imágenes. Lee antes su texto con el botón Texto.</p>'; const f = found(); return `<p class="soft" role="status">${f.n ? `${f.n} ${f.n === 1 ? 'resultado' : 'resultados'}${f.n > 80 ? ', aquí los 80 primeros' : ''}` : 'No aparece. Prueba con menos palabras.'}</p>${f.out.map(r => `<button class="rline" data-r="hit" data-ch="${r.ch}" data-n="${r.i}" data-page="${r.page ?? ''}"><small>${esc(r.name)}</small>${esc(r.a)}<mark>${esc(r.m)}</mark>${esc(r.z)}</button>`).join('')}`; }
  if (sheets()) { const o = R.outline ??= await R.doc.outline?.() || []; if (!R) return ''; const now = o.findLastIndex?.(x => x.page <= R.sheet); return o.map((x, i) => `<button class="rline" data-r="sheet" data-page="${x.page}" ${i === now ? 'aria-current="true"' : ''}>${esc(x.name)}<small>Página ${x.page + 1}</small></button>`).join(''); }
  return R.x.length < 2 ? '' : R.x.map((P, i) => `<button class="rline" data-r="part" data-ch="${i}" ${i === R.ch ? 'aria-current="true"' : ''}>${esc(P.name)}</button>`).join('');
}
async function fillList() { const r = R, s = R.q, h = (s.trim().length > 1 ? '' : markList()) + await partList().catch(e => { fail(e); return ''; }); if (R !== r || R.q !== s || !q('.rlist')) return; q('.rlist').innerHTML = h; const c = q('.rlist [aria-current]'); if (c && !q('.mk')) c.scrollIntoView({ block: 'center' }); else q('.rlist').scrollTop = 0; }
function panel(which) {
  const e = q('.rpanel'); R.panel = R.panel === which ? '' : which; e.hidden = !R.panel; if (!R.panel) return win().focus({ preventScroll: true }); e.classList.toggle('low', which === 'look');
  const sh = sheets(), chips = (k, l, o) => `<div class="chips" role="group" aria-label="${l}"><span>${l}</span>${o.map(([v, t]) => `<button data-r="set" data-k="${k}" data-v="${v}" aria-pressed="${LOOK[k] === v}">${t}</button>`).join('')}</div>`, n = sh ? R.doc.pages.n : paged() ? R.pages : 1, i = sh ? R.sheet : R.page;
  const phone = Math.min(screen.width, screen.height) < 500;
  e.innerHTML = `<div class="rsheet r-${which}" role="dialog" aria-label="${which === 'parts' ? 'Índice y buscador' : 'Más opciones'}"><div class="top"><h2>${which === 'parts' ? 'Índice y buscador' : 'Más opciones'}</h2><button class="rbtn" data-r="shut" aria-label="Cerrar">${mark.x}</button></div>${which === 'parts' ? `${R.doc.image && !R.x ? '' : `<label>Buscar<input id="r-q" type="search" value="${esc(R.q)}" placeholder="Una palabra o una frase" autocomplete="off"></label>`}${n > 1 ? `<label class="rpage"><output>Página ${i + 1} de ${n}</output><input type="range" min="1" max="${n}" value="${i + 1}"></label>` : ''}<div class="rlist"></div>${R.doc.image ? '' : '<button data-r="restart">Empezar desde el principio</button>'}`
    : `${chips('tone', 'Color', [['white', 'Claro'], ['paper', 'Papel'], ['night', 'Oscuro'], ['auto', 'Automático']])}${chips(sh ? 'sheets' : 'mode', 'Moverse', [['pages', 'Pasar páginas'], ['scroll', 'Ir bajando']])}${sh ? '' : chips('face', 'Letra', [['serif', 'De libro'], ['sans', 'Sencilla']]) + chips('gap', 'Espacio', [['normal', 'Normal'], ['wide', 'Amplio']])}${phone ? '<div class="chips" role="group" aria-label="Si algo tapa la pantalla"><span>Si algo tapa la pantalla</span><button data-r="room" data-t="16">Bajar inicio</button><button data-r="room" data-t="-16">Subir inicio</button><button data-r="room" data-b="12">Subir botones</button><button data-r="room" data-b="-12">Bajar botones</button></div>' : ''}<button data-r="export" class="xp">${mark.out}Exportar este documento</button>`}</div>`;
  if (which === 'parts') fillList(); if (!TOUCH.matches) e.querySelector('input,button')?.focus({ preventScroll: true });
}
const shut = () => { if (R.panel) panel(R.panel); };
const leave = () => { location.hash = page === 'free' ? 'gratis' : ''; };
const DO = {
  flag, restart, mark: t => { const k = R.m.marks.find(k => k.at === +t.dataset.at); shut(); if (k) goMark(k); }, unmark: t => { R.m.marks = R.m.marks.filter(k => k.at !== +t.dataset.at); saveMeta(R.m); foot(); fillList(); },
  close: leave, export: () => { shut(); keepPlace(true); startExport(R.m.id); }, parts: () => panel('parts'), look: () => panel('look'), shut, prev: () => turn(-1), next: () => turn(1), nextpart: () => goPart(R.ch + 1), swap: () => swap(sheets() ? 'text' : 'page'),
  less: () => bigger(-1), more: () => bigger(1), flip: () => { LOOK.tone = isDark() ? 'white' : 'night'; lookSaved(); dress(); foot(); if (R.panel === 'look') { R.panel = ''; panel('look'); } },
  part: t => { shut(); goPart(+t.dataset.ch); }, sheet: t => { shut(); goSheet(+t.dataset.page); },
  hit: t => { const n = +t.dataset.n; shut(); if (sheets()) return goSheet(+t.dataset.page); goPart(+t.dataset.ch, false, n); const e = lines()[n]; e.classList.add('flash'); setTimeout(() => e.classList.remove('flash'), 2500); },
  room: t => { if (t.dataset.t) Phone.drop(+t.dataset.t); else Phone.lift(+t.dataset.b); },
  set: t => { const k = t.dataset.k; if (!sheets()) where(); LOOK[k] = t.dataset.v; lookSaved(); for (const b of t.parentNode.querySelectorAll('button')) b.setAttribute('aria-pressed', b === t); if (k === 'mode' || k === 'sheets') { R.zoom = 1; show(); if (k === 'sheets') goSheet(R.sheet); } else { dress(); if (k === 'tone') foot(); else settle(); } },
};
function bigger(by) { if (sheets()) return zoomTo(R.zoom * (by > 0 ? 1.3 : 1 / 1.3)); LOOK.size = clamp(LOOK.size + by * 2, 13, 37); lookSaved(); dress(); settle(); keepPlace(); }

// ----- Fingers, mouse and keys -----
const eye = new ResizeObserver(() => { if (!R || !win()) return; if (sheets()) { if (R.w !== win().clientWidth || paged()) { const s = R.sheet; lay(); if (!paged()) { R.sheet = s; win().scrollTop = boxes()[s].offsetTop - 10; } } } else settle(); });
let t0 = null, moved = 0, pinch = null, lastTap = 0;
el.addEventListener('click', ev => {
  if (!R) return; const b = ev.target.closest('[data-r]'); if (b) return DO[b.dataset.r](b); if (ev.target.classList.contains('rpanel')) return shut();
  if (!ev.target.closest('.rwin,.pwin') || ev.target.closest('a') || moved || String(getSelection())) return; const x = ev.clientX / innerWidth, still = !sheets() || R.zoom <= 1;
  if (paged() && still && (x < .3 || x > .7)) return turn(x < .3 ? -1 : 1);
  if (sheets()) { const now = Date.now(), r = win().getBoundingClientRect(); if (now - lastTap < 350) { lastTap = 0; zoomTo(R.zoom > 1 ? 1 : 2.2, ev.clientX - r.left, ev.clientY - r.top); } else lastTap = now; }
});
el.addEventListener('input', ev => {
  if (ev.target.id === 'r-q') { R.q = ev.target.value; clearTimeout(R.wait); R.wait = setTimeout(() => { if (R?.panel === 'parts') fillList(); }, 250); return; }
  if (ev.target.type !== 'range') return; const n = ev.target.value - 1, o = q('.rpage output'); if (sheets()) goSheet(n); else { R.page = n; slide(false); where(); foot(); keepPlace(); } if (o) o.textContent = `Página ${n + 1} de ${ev.target.max}`;
});
const gapOf = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
el.addEventListener('touchstart', ev => {
  moved = 0; t0 = null; if (!R || !ev.target.closest('.rwin,.pwin')) return; const t = ev.touches, w = win();
  if (sheets() && t.length === 2) { const r = w.getBoundingClientRect(); slide(false); pinch = { d: gapOf(t), x: (t[0].clientX + t[1].clientX) / 2 - r.left, y: (t[0].clientY + t[1].clientY) / 2 - r.top, k: 1 }; return; }
  if (t.length === 1 && paged()) t0 = { x: t[0].clientX, y: t[0].clientY, at: Date.now(), on: null, free: !sheets() || w.scrollWidth <= w.clientWidth + 1, start: w.scrollLeft <= 1, end: w.scrollLeft + w.clientWidth >= w.scrollWidth - 1 };
}, { passive: true });
el.addEventListener('touchmove', ev => {
  if (pinch) { if (ev.cancelable) ev.preventDefault(); if (ev.touches.length < 2) return; moved = 1; pinch.k = clamp(gapOf(ev.touches) / pinch.d, .4 / R.zoom, 6 / R.zoom); const s = q('.stage'), w = win(), ox = w.scrollLeft + pinch.x, oy = w.scrollTop + pinch.y; s.style.transition = 'none'; s.style.transform = `translate(${ox * (1 - pinch.k)}px,${oy * (1 - pinch.k)}px) scale(${pinch.k})`; return; }
  if (!t0) return; if (ev.touches.length > 1 || String(getSelection())) { if (t0.on) slide(true); t0 = null; return; }
  const dx = ev.touches[0].clientX - t0.x, dy = ev.touches[0].clientY - t0.y; if (t0.on == null && Math.hypot(dx, dy) > 9) t0.on = Math.abs(dx) > Math.abs(dy); if (t0.on == null) return; moved = 1; if (t0.on) t0.dx = dx; if (!t0.free) return; if (ev.cancelable) ev.preventDefault(); if (!t0.on) return;
  const [i, n] = sheets() ? [R.sheet, R.doc.pages.n] : [R.page, R.pages], wall = (dx > 0 && !i) || (dx < 0 && i === n - 1); slide(false, wall ? dx / 3 : dx);
}, { passive: false });
const drop = ev => {
  if (pinch) { if (ev.touches.length > 1) return; const p = pinch; pinch = null; slide(false); if (p.k !== 1) { const z = R.zoom * p.k; zoomTo(z, p.x, p.y); } setTimeout(() => { moved = 0; }, 60); return; }
  if (!t0) return; const { dx = 0, at, on, free, start, end } = t0; t0 = null;
  if (on) { const far = free ? Math.abs(dx) > R.w * .22 || (Math.abs(dx) > 30 && Date.now() - at < 300) : Math.abs(dx) > 70 && (dx > 0 ? start : end); if (far && ev.type === 'touchend') turn(dx < 0 ? 1 : -1); else if (free) slide(true); } setTimeout(() => { moved = 0; }, 60);
};
el.addEventListener('touchend', drop); el.addEventListener('touchcancel', drop);
for (const k of ['gesturestart', 'gesturechange']) el.addEventListener(k, ev => { if (R && sheets()) ev.preventDefault(); });
el.addEventListener('wheel', ev => { if (!R || !sheets() || !(ev.ctrlKey || ev.metaKey) || !ev.target.closest('.pwin')) return; ev.preventDefault(); const r = win().getBoundingClientRect(); zoomTo(R.zoom * Math.exp(-ev.deltaY / 250), ev.clientX - r.left, ev.clientY - r.top); }, { passive: false });
el.addEventListener('scroll', ev => {
  if (!R || !ev.target.matches?.('.rwin,.pwin')) return; if (!sheets() && paged()) { ev.target.scrollLeft = ev.target.scrollTop = 0; return; } if (paged()) return;
  if (sheets()) { const y = ev.target.scrollTop + ev.target.clientHeight * .4, bs = boxes(); let lo = 0, hi = bs.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (bs[m].offsetTop <= y) lo = m; else hi = m - 1; } if (lo !== R.sheet) { R.sheet = lo; foot(); } }
  clearTimeout(R.still); R.still = setTimeout(() => { if (R && win() && !paged()) { where(); foot(); keepPlace(); } }, 150);
}, true);
el.addEventListener('load', ev => { if (R && ev.target.tagName === 'IMG' && !sheets()) { clearTimeout(R.pic); R.pic = setTimeout(() => { if (R && !sheets()) settle(); }, 60); } }, true);
addEventListener('keydown', ev => {
  if (!R || out.open || tuning.open || ev.altKey || ev.target.closest?.('.ask')) return; const k = ev.key;
  if ((ev.ctrlKey || ev.metaKey) && k.toLowerCase() === 'f') { ev.preventDefault(); if (R.panel !== 'parts') panel('parts'); q('#r-q')?.focus(); return; }
  if (ev.ctrlKey || ev.metaKey) return; if (k === 'Escape') { if (R.panel) shut(); else leave(); return; } if (R.panel || ev.target.matches?.('input') || (k === ' ' && ev.target.closest?.('button'))) return;
  if (k === '+' || k === '-') return bigger(k === '+' ? 1 : -1); const side = { ArrowRight: 1, ArrowLeft: -1 }[k], by = side || { PageDown: 1, ' ': ev.shiftKey ? -1 : 1, PageUp: -1 }[k];
  if (!by) { if (!paged()) { if (k === 'ArrowDown' || k === 'ArrowUp') { ev.preventDefault(); win().scrollBy(0, k === 'ArrowDown' ? 60 : -60); } } return; } ev.preventDefault(); if (side && !paged()) { if (sheets()) goSheet(R.sheet + by); else goPart(R.ch + by); } else turn(by);
});
document.addEventListener('visibilitychange', () => { if (R && document.hidden) keepPlace(true); });
for (const m of [matchMedia('(prefers-color-scheme:dark)')]) m.addEventListener('change', () => { if (R) { dress(); foot(); } });
new MutationObserver(() => { if (R) { dress(); foot(); } }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });

// ---------- Start ----------
const ADO = { settings: openSettings, pick: () => pickFile(''), recover: () => pickFile('.zip,.json,application/zip,application/json'), backup: () => { startExport(); X.pick = new Set(FILES.map(f => f.id)); make(); }, export: startExport, read: id => { location.hash = 'doc-' + id; }, mine: () => { location.hash = ''; }, free: () => { location.hash = 'gratis'; }, get: getFree, kind: k => { look.kind = k; shelf(); const c = [...document.querySelectorAll('.cats [data-a=kind]')].find(b => b.dataset.id === k); c?.focus({ preventScroll: true }); c?.scrollIntoView({ block: 'nearest', inline: 'center' }); if ($('.tabs').getBoundingClientRect().top < 0) scrollTo(0, 0); }, cat: c => { cat = c === '-none-' ? NONE : c; shelf(); }, newcat: () => editCat(), editcat: editCat, menu: openMenu, del: remove, end: () => {} };
for (const e of [$('#shelf'), $('header')]) e.addEventListener('click', ev => { const b = ev.target.closest('[data-a]'); if (b) ADO[b.dataset.a](b.dataset.id); });
for (const d of [menu, tuning]) d.addEventListener('click', ev => { const b = ev.target.closest('[data-a]'); if (b || ev.target === d) d.close(); if (b) ADO[b.dataset.a](b.dataset.id); });
$('#shelf').addEventListener('change', ev => { if (ev.target.id === 'f-lang') { look.lang = ev.target.value; freeList(); return; } if (ev.target.id !== 'order') return; order = ev.target.value; try { localStorage.setItem('visor-orden', order); } catch { /* only now */ } shelf(); $('#order').focus({ preventScroll: true }); });
$('#shelf').addEventListener('input', ev => { if (ev.target.id === 'f-find') { look.q = ev.target.value; freeList(); return; } if (ev.target.id !== 'find') return; filter = ev.target.value; const at = ev.target.selectionStart; shelf(); const i = $('#find'); i.focus(); i.setSelectionRange(at, at); });
$('#pick').addEventListener('change', ev => { const fs = [...ev.target.files]; ev.target.value = ''; add(fs); });
let over = 0; const hasFiles = ev => [...(ev.dataTransfer?.types || [])].includes('Files');
addEventListener('dragenter', ev => { if (hasFiles(ev)) { over++; $('#drop').hidden = false; } }); addEventListener('dragleave', ev => { if (hasFiles(ev) && --over <= 0) { over = 0; $('#drop').hidden = true; } });
addEventListener('dragover', ev => { if (hasFiles(ev)) ev.preventDefault(); }); addEventListener('drop', ev => { if (!hasFiles(ev)) return; ev.preventDefault(); over = 0; $('#drop').hidden = true; const fs = [...ev.dataTransfer.files]; if (R) location.hash = ''; add(fs); });
function route() { const id = /^#doc-([a-z0-9]+)$/.exec(location.hash)?.[1], m = id && FILES.find(f => f.id === id); if (R?.m === m && m) return; const to = m ? page : SHOP && location.hash === '#gratis' ? 'free' : 'mine', other = to !== page; page = to; const was = !!R; closeFile(); if (m) openFile(m); else if (other || !was) { shelf(); if (other) scrollTo(0, 0); } }
addEventListener('hashchange', route);
(async () => { base = await openBase(); if (base) try { FILES = await ask(base.transaction('meta').objectStore('meta').getAll()); } catch (e) { console.error(e); } route(); if (page === 'mine') shelf(); if (alone && 'serviceWorker' in navigator && document.querySelector('link[rel=manifest]')) settleIn(); })();
}
