// KomaPaint - Studio mode: manga production workspace. Projects > chapters > pages, page ordering, reader preview, batch export (ZIP / PDF).
// Pages are ordinary works (they also show in the works menu). Loaded after script.js.
(() => {
  'use strict';
  const ic = n => `<svg class="ic"><use href="#i-${n}"/></svg>`;
  const mk = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const SIZES = [['B5 manga · 200 dpi', 1433, 2023, 200], ['B5 manga · 300 dpi', 2150, 3035, 300], ['A4 · 150 dpi', 1240, 1754, 150], ['A5 · 300 dpi', 1748, 2480, 300]];
  const S = { projects: [], pid: null, cid: null, meta: new Map(), urls: [] };
  try { S.pid = localStorage.getItem('kp-st-p'); S.cid = localStorage.getItem('kp-st-c'); } catch (e) {}
  const remember = () => { try { localStorage.setItem('kp-st-p', S.pid || ''); localStorage.setItem('kp-st-c', S.cid || ''); } catch (e) {} };
  const proj = () => S.projects.find(p => p.id === S.pid) || null;
  const chap = () => { const p = proj(); return p ? p.chapters.find(c => c.id === S.cid) || null : null; };

  // ---------- storage ----------
  async function load() {
    try { S.projects = (await idb('studio', 'readonly', t => t.objectStore('studio').getAll())) || []; } catch (e) { S.projects = []; storeWarn(); }
    S.projects.sort((a, b) => a.created - b.created);
    const metas = (await idb('meta', 'readonly', t => t.objectStore('meta').getAll()).catch(() => [])) || [];
    S.meta = new Map(metas.map(m => [m.id, m]));
    if (!proj()) S.pid = S.projects.length ? S.projects[0].id : null;
    const p = proj();
    if (p && !chap()) S.cid = p.chapters.length ? p.chapters[0].id : null;
    if (!p) S.cid = null;
  }
  const save = p => { p.modified = Date.now(); return idb('studio', 'readwrite', t => t.objectStore('studio').put(JSON.parse(JSON.stringify(p)))).catch(() => storeWarn()); };

  // ---------- dialogs ----------
  function dialog(title, bodyHtml, okLabel, onOk) {
    return new Promise(res => {
      if (document.getElementById('saveDlg')) return res(null);
      const dlg = mk('div'); dlg.id = 'saveDlg';
      dlg.innerHTML = `<div class="sd-box" role="dialog" aria-label="${esc(title)}"><div class="sd-head"><b>${esc(title)}</b><button class="sd-x" aria-label="Close">${ic('close')}</button></div>
        <div class="sd-body">${bodyHtml}</div><div class="sd-foot">${okLabel ? `<button class="btn primary" data-ok>${esc(okLabel)}</button>` : ''}<button class="btn" data-no>${okLabel ? 'Cancel' : 'Close'}</button></div></div>`;
      document.body.appendChild(dlg);
      const done = v => { document.removeEventListener('keydown', key); dlg.remove(); res(v); };
      const key = e => { if (e.key === 'Escape') done(null); };
      document.addEventListener('keydown', key);
      dlg.querySelector('.sd-x').onclick = dlg.querySelector('[data-no]').onclick = () => done(null);
      const ok = dlg.querySelector('[data-ok]');
      if (ok) ok.onclick = async () => { const v = await onOk(dlg); if (v !== false) done(v); };
      dlg.addEventListener('pointerdown', e => { if (e.target === dlg) done(null); });
      const f = dlg.querySelector('input,select'); if (f) setTimeout(() => f.focus(), 40);
    });
  }
  const sizeOpts = sel => SIZES.map((s, i) => `<option value="${i}"${i === sel ? ' selected' : ''}>${s[0]} (${s[1]}×${s[2]})</option>`).join('');
  async function newProject() {
    const r = await dialog('New manga project', `<div class="sd-grid"><label>Title</label><input type="text" id="npN" value="My manga" maxlength="60" autocomplete="off">
      <label>Page size</label><select id="npS">${sizeOpts(0)}</select><label>Reading</label><select id="npD"><option value="rtl">Right to left (manga)</option><option value="ltr">Left to right</option></select></div>`, 'Create', d => {
      const n = d.querySelector('#npN').value.replace(/\s+/g, ' ').trim();
      if (!n) { toast('Give the project a title'); return false; }
      return { n, s: +d.querySelector('#npS').value, dir: d.querySelector('#npD').value };
    });
    if (!r) return;
    const sz = SIZES[r.s], p = { id: uid(), name: r.n, created: Date.now(), modified: Date.now(), w: sz[1], h: sz[2], dpi: sz[3], dir: r.dir,
      chapters: [{ id: uid(), name: 'Chapter 1', pages: [] }] };
    S.projects.push(p); S.pid = p.id; S.cid = p.chapters[0].id; remember();
    await save(p); render();
  }
  async function ask(title, label, initial) { const v = await askText(title, label, '', initial || ''); return v && v.replace(/\s+/g, ' ').trim().slice(0, 60); }
  async function renameProject() { const p = proj(); const n = p && await ask('Rename project', 'Rename', p.name); if (n) { p.name = n; await save(p); render(); } }
  async function deleteProject() {
    const p = proj(); if (!p || !(await askConfirm('Delete project', `Delete “${p.name}”? The pages stay in your works menu.`, 'Delete'))) return;
    S.projects.splice(S.projects.indexOf(p), 1); S.pid = S.cid = null;
    await idb('studio', 'readwrite', t => t.objectStore('studio').delete(p.id)).catch(() => {});
    await load(); remember(); render();
  }
  async function addChapter() {
    const p = proj(); if (!p) return;
    const n = await ask('New chapter', 'Add', `Chapter ${p.chapters.length + 1}`); if (!n) return;
    const c = { id: uid(), name: n, pages: [] }; p.chapters.push(c); S.cid = c.id; remember(); await save(p); render();
  }
  async function renameChapter(c) { const n = await ask('Rename chapter', 'Rename', c.name); if (n) { c.name = n; await save(proj()); render(); } }
  async function deleteChapter(c) {
    const p = proj(); if (!(await askConfirm('Delete chapter', `Delete “${c.name}” from the project? Its pages stay in your works menu.`, 'Delete'))) return;
    p.chapters.splice(p.chapters.indexOf(c), 1); S.cid = p.chapters[0] ? p.chapters[0].id : null; remember(); await save(p); render();
  }
  async function moveChapter(c, d) {
    const p = proj(), i = p.chapters.indexOf(c), j = i + d; if (j < 0 || j >= p.chapters.length) return;
    [p.chapters[i], p.chapters[j]] = [p.chapters[j], p.chapters[i]]; await save(p); render();
  }

  // ---------- pages ----------
  const PNG = c => toBlob(c, 'image/png');
  async function createWork(name, w, h, dpi, drawImg) {
    const id = uid(), now = Date.now();
    const paper = mk('canvas'); paper.width = w; paper.height = h;
    const px = paper.getContext('2d'); px.fillStyle = '#fff'; px.fillRect(0, 0, w, h);
    const top = mk('canvas'); top.width = w; top.height = h;
    if (drawImg) drawImg(top.getContext('2d'), w, h);
    const base = { visible: true, opacity: 1, blend: 'normal', lock: false, alphaLock: false, type: 'raster', pinned: false, hold: 1, folder: null };
    const layersData = [{ name: 'Paper', ...base, png: await PNG(paper) }, { name: 'Layer 1', ...base, png: await PNG(top) }];
    const k = Math.min(1, 360 / Math.max(w, h)), tc = mk('canvas'); tc.width = Math.max(1, Math.round(w * k)); tc.height = Math.max(1, Math.round(h * k));
    const tx = tc.getContext('2d'); tx.fillStyle = '#fff'; tx.fillRect(0, 0, tc.width, tc.height); tx.drawImage(top, 0, 0, tc.width, tc.height);
    const meta = { id, name, created: now, modified: now, fav: false, w, h, dpi, n: 2, thumb: await toBlob(tc, 'image/jpeg', 0.82) };
    await idb(['meta', 'data'], 'readwrite', t => {
      t.objectStore('data').put({ id, layers: layersData, active: 1, paper: 0, counts: { layer: 1, manga: 0, text: 0 }, extra: {} });
      return t.objectStore('meta').put(meta);
    });
    S.meta.set(id, meta);
    return id;
  }
  async function addPages(n) {
    const p = proj(), c = chap(); if (!c) { toast('Add a chapter first'); return; }
    busy(`Creating ${n} page${n === 1 ? '' : 's'}…`);
    try {
      for (let i = 0; i < n; i++) c.pages.push(await createWork(`${p.name} · ${c.name} · p${c.pages.length + 1}`, p.w, p.h, p.dpi));
      await save(p);
    } catch (e) { toast('Could not create the page (storage full?)'); }
    busy(); render();
  }
  async function addPagesDialog() {
    const r = await dialog('Add pages', `<div class="sd-grid"><label>How many</label><input type="number" id="apN" min="1" max="50" value="1"></div>`, 'Add', d => Math.max(1, Math.min(50, Math.round(+d.querySelector('#apN').value) || 1)));
    if (r) addPages(r);
  }
  const imgInput = Object.assign(mk('input'), { type: 'file', accept: 'image/*', multiple: true, hidden: true });
  document.body.appendChild(imgInput);
  imgInput.addEventListener('change', async () => {
    const files = [...imgInput.files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })); imgInput.value = '';
    const p = proj(), c = chap(); if (!c || !files.length) return;
    busy('Importing images…');
    let bad = 0;
    for (const raw of files) {
      try {
        const f = (await snapshotFiles([raw]))[0], img = await decodeImage(f);
        const k = Math.min(1, MAX_SIDE / Math.max(img.width, img.height), Math.sqrt(MAX_PIXELS / (img.width * img.height)));
        const w = Math.max(16, Math.round(img.width * k)), h = Math.max(16, Math.round(img.height * k));
        c.pages.push(await createWork(`${p.name} · ${c.name} · p${c.pages.length + 1}`, w, h, p.dpi, x => { x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, w, h); }));
        if (img.close) img.close();
      } catch (e) { bad++; }
    }
    await save(p); busy(); render();
    if (bad) toast(`${bad} image${bad === 1 ? '' : 's'} could not be read`);
  });
  async function movePage(c, from, to) {
    if (to < 0 || to >= c.pages.length || from === to) return;
    c.pages.splice(to, 0, c.pages.splice(from, 1)[0]); await save(proj()); render();
  }
  async function removePage(c, i) {
    if (!(await askConfirm('Remove page', `Remove page ${i + 1} from this chapter? The drawing stays in your works menu.`, 'Remove'))) return;
    c.pages.splice(i, 1); await save(proj()); render();
  }
  async function openPage(id) {
    if (!S.meta.has(id)) { toast('That page no longer exists'); return; }
    await openWork(id); close();
  }

  // ---------- rendering a saved page (preview + export) ----------
  async function renderPage(id, width, white = true) {
    const [meta, data] = await Promise.all([idb('meta', 'readonly', t => t.objectStore('meta').get(id)), idb('data', 'readonly', t => t.objectStore('data').get(id))]);
    if (!meta || !data) throw new Error('missing');
    const w = Math.max(1, Math.round(width || meta.w)), h = Math.max(1, Math.round(w * meta.h / meta.w));
    const out = mk('canvas'); out.width = w; out.height = h;
    const c = out.getContext('2d'); c.imageSmoothingQuality = 'high';
    if (white) { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); }
    const fl = new Map(((data.extra && data.extra.folders) || []).map(f => [f.id, f.visible !== false]));
    for (const o of data.layers) {
      if (!o.visible || (o.folder && fl.get(o.folder) === false) || !o.png) continue;
      const img = await decodeImage(o.png);
      c.globalAlpha = o.opacity; c.globalCompositeOperation = o.blend === 'normal' ? 'source-over' : o.blend;
      c.drawImage(img, 0, 0, w, h); if (img.close) img.close();
    }
    return { canvas: out, meta };
  }
  const bytes = async blob => new Uint8Array(await blob.arrayBuffer());
  // minimal ZIP (stored) and PDF writers
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = b => { let c = ~0; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
  function zip(files) {                                 // files: [{ name, data: Uint8Array }]
    const enc = new TextEncoder(), parts = [], cen = []; let off = 0;
    const d = new Date(), time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    files.forEach(f => {
      const nm = enc.encode(f.name), crc = crc32(f.data), h = new DataView(new ArrayBuffer(30));
      [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [8, 0, 2], [10, time, 2], [12, date, 2], [14, crc, 4], [18, f.data.length, 4], [22, f.data.length, 4], [26, nm.length, 2], [28, 0, 2]]
        .forEach(([o, v, n]) => (n === 4 ? h.setUint32(o, v, true) : h.setUint16(o, v, true)));
      parts.push(new Uint8Array(h.buffer), nm, f.data);
      const c = new DataView(new ArrayBuffer(46));
      [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [10, 0, 2], [12, time, 2], [14, date, 2], [16, crc, 4], [20, f.data.length, 4], [24, f.data.length, 4], [28, nm.length, 2], [30, 0, 2], [32, 0, 2], [34, 0, 2], [36, 0, 2], [38, 0, 4], [42, off, 4]]
        .forEach(([o, v, n]) => (n === 4 ? c.setUint32(o, v, true) : c.setUint16(o, v, true)));
      cen.push(new Uint8Array(c.buffer), nm);
      off += 30 + nm.length + f.data.length;
    });
    const cl = cen.reduce((a, b) => a + b.length, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cl, true); e.setUint32(16, off, true);
    return new Blob([...parts, ...cen, new Uint8Array(e.buffer)], { type: 'application/zip' });
  }
  function pdf(pages) {                                 // pages: [{ jpg: Uint8Array, w, h, pw, ph }] (pw/ph in points)
    const enc = new TextEncoder(), chunks = [], offs = []; let len = 0;
    const push = x => { const b = typeof x === 'string' ? enc.encode(x) : x; chunks.push(b); len += b.length; };
    const obj = (n, body) => { offs[n] = len; push(`${n} 0 obj\n`); body(); push('\nendobj\n'); };
    push('%PDF-1.4\n%âãÏÓ\n');
    obj(1, () => push('<</Type/Catalog/Pages 2 0 R>>'));
    obj(2, () => push(`<</Type/Pages/Count ${pages.length}/Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}]>>`));
    pages.forEach((p, i) => {
      const a = 3 + i * 3, ct = `q ${p.pw.toFixed(2)} 0 0 ${p.ph.toFixed(2)} 0 0 cm /Im0 Do Q`;
      obj(a, () => push(`<</Type/Page/Parent 2 0 R/MediaBox [0 0 ${p.pw.toFixed(2)} ${p.ph.toFixed(2)}]/Resources<</XObject<</Im0 ${a + 2} 0 R>>>>/Contents ${a + 1} 0 R>>`));
      obj(a + 1, () => push(`<</Length ${ct.length}>>\nstream\n${ct}\nendstream`));
      obj(a + 2, () => { push(`<</Type/XObject/Subtype/Image/Width ${p.w}/Height ${p.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${p.jpg.length}>>\nstream\n`); push(p.jpg); push('\nendstream'); });
    });
    const n = 3 + pages.length * 3, xr = len;
    push(`xref\n0 ${n}\n0000000000 65535 f \n`);
    for (let i = 1; i < n; i++) push(String(offs[i]).padStart(10, '0') + ' 00000 n \n');
    push(`trailer\n<</Size ${n}/Root 1 0 R>>\nstartxref\n${xr}\n%%EOF`);
    return new Blob(chunks, { type: 'application/pdf' });
  }
  function saveBlob(blob, name) {
    const url = URL.createObjectURL(blob), a = Object.assign(mk('a'), { href: url, download: name });
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 15000);
  }
  const safe = n => n.replace(/[^\p{L}\p{N} ._-]+/gu, '').trim() || 'manga';

  // ---------- export ----------
  async function exportDialog() {
    const p = proj(), c = chap(); if (!p) return;
    const total = p.chapters.reduce((a, x) => a + x.pages.length, 0);
    const r = await dialog('Export pages', `<div class="sd-grid"><label>What</label><select id="exW"><option value="c">This chapter (${c ? c.pages.length : 0} pages)</option><option value="p">Whole project (${total} pages)</option></select>
      <label>Format</label><select id="exF"><option value="png">PNG images (ZIP)</option><option value="jpg">JPG images (ZIP)</option><option value="pdf">PDF document</option></select>
      <label>Size</label><select id="exS"><option value="1">Full size</option><option value="0.5">Half size</option><option value="0.25">Quarter size</option></select></div><div class="sd-info" id="exI"></div>`, 'Export',
      d => ({ w: d.querySelector('#exW').value, f: d.querySelector('#exF').value, s: +d.querySelector('#exS').value }));
    if (!r) return;
    const sets = r.w === 'p' ? p.chapters : [c];
    const list = []; sets.forEach((ch, ci) => ch.pages.forEach((id, pi) => list.push({ id, ch, ci, pi })));
    if (!list.length) { toast('There are no pages to export'); return; }
    await flushSave();
    const files = [], pdfPages = [], pad = Math.max(3, String(list.length).length);
    try {
      for (let i = 0; i < list.length; i++) {
        busy(`Exporting page ${i + 1} of ${list.length}…`);
        const it = list[i], meta = S.meta.get(it.id); if (!meta) continue;
        const { canvas } = await renderPage(it.id, meta.w * r.s);
        if (r.f === 'png') files.push({ name: `${r.w === 'p' ? safe(it.ch.name) + '/' : ''}${String(it.pi + 1).padStart(pad, '0')}.png`, data: await bytes(await PNG(canvas)) });
        else if (r.f === 'jpg') files.push({ name: `${r.w === 'p' ? safe(it.ch.name) + '/' : ''}${String(it.pi + 1).padStart(pad, '0')}.jpg`, data: await bytes(await toBlob(canvas, 'image/jpeg', 0.92)) });
        else pdfPages.push({ jpg: await bytes(await toBlob(canvas, 'image/jpeg', 0.9)), w: canvas.width, h: canvas.height, pw: meta.w * 72 / (meta.dpi || 150) * r.s, ph: meta.h * 72 / (meta.dpi || 150) * r.s });
        canvas.width = canvas.height = 1;
      }
      const base = safe(r.w === 'p' ? p.name : `${p.name} - ${c.name}`);
      if (r.f === 'pdf') saveBlob(pdf(pdfPages), base + '.pdf'); else saveBlob(zip(files), base + '.zip');
      toast('Export ready');
    } catch (e) { toast('Export failed' + (e && e.message ? ` (${e.message})` : '')); }
    busy();
  }

  // ---------- preview (reader) ----------
  async function preview() {
    const p = proj(), c = chap(); if (!c || !c.pages.length) { toast('This chapter has no pages yet'); return; }
    await flushSave();
    const urls = [];
    try {
      for (let i = 0; i < c.pages.length; i++) {
        busy(`Preparing preview ${i + 1} / ${c.pages.length}…`);
        try { const { canvas } = await renderPage(c.pages[i], 900); urls.push(URL.createObjectURL(await toBlob(canvas, 'image/jpeg', 0.85))); }
        catch (e) { urls.push(''); }
      }
    } finally { busy(); }
    const ov = mk('div', 'st-prev'); let mode = 'scroll';
    ov.innerHTML = `<div class="sp-bar"><b></b><span class="grow"></span><div class="kf-seg"><button data-m="scroll" class="on">Scroll</button><button data-m="spread">Spreads</button></div><button class="btn" data-x>Close</button></div><div class="sp-body"></div>`;
    ov.querySelector('b').textContent = `${p.name} · ${c.name}`;
    const body = ov.querySelector('.sp-body');
    const pg = i => (urls[i] ? `<img alt="Page ${i + 1}" src="${urls[i]}">` : `<div class="sp-miss">Page ${i + 1} is missing</div>`);
    const draw = () => {
      body.className = 'sp-body ' + mode;
      if (mode === 'scroll') body.innerHTML = urls.map((_, i) => `<figure>${pg(i)}<figcaption>${i + 1}</figcaption></figure>`).join('');
      else {
        const rtl = p.dir === 'rtl', rows = [[0]];                      // the first page stands alone, like a book cover
        for (let i = 1; i < urls.length; i += 2) rows.push(i + 1 < urls.length ? [i, i + 1] : [i]);
        body.innerHTML = rows.map(r => { const a = rtl ? [...r].reverse() : r; return `<div class="sp-row${r.length === 1 ? ' one' : ''}">${a.map(pg).join('')}</div>`; }).join('');
      }
    };
    ov.querySelectorAll('.kf-seg button').forEach(b => b.addEventListener('click', () => { mode = b.dataset.m; ov.querySelectorAll('.kf-seg button').forEach(x => x.classList.toggle('on', x === b)); draw(); }));
    const end = () => { document.removeEventListener('keydown', key); ov.remove(); urls.forEach(u => u && URL.revokeObjectURL(u)); };
    const key = e => { if (e.key === 'Escape') end(); };
    document.addEventListener('keydown', key);
    ov.querySelector('[data-x]').onclick = end;
    draw(); document.body.appendChild(ov);
  }

  // ---------- the workspace ----------
  const root = mk('section', 'st-root'); root.id = 'studio'; root.hidden = true;
  document.body.appendChild(root);
  let busyEl = null;
  function busy(msg) {
    if (!msg) { if (busyEl) busyEl.remove(); busyEl = null; return; }
    if (!busyEl) { busyEl = mk('div', 'st-busy'); document.body.appendChild(busyEl); }
    busyEl.textContent = msg;
  }
  function render() {
    S.urls.forEach(u => URL.revokeObjectURL(u)); S.urls = [];
    const p = proj(), c = chap();
    root.innerHTML = `<header class="lh"><div class="lh-logo">${ic('manga')}<span>STUDIO</span></div><span class="grow"></span>
      <button class="lbtn" id="stBack">${ic('home')}<span>Works</span></button><button class="lh-draw" id="stDraw">${ic('brush')}<span>Draw</span></button></header>
      <div class="st-main"><aside class="st-side"><div class="st-sh"><b>Projects</b><button class="lbtn" id="stNewP">${ic('plus')}New</button></div><div class="st-plist"></div><div class="st-chs"></div></aside>
      <div class="st-work"></div></div>`;
    const pl = root.querySelector('.st-plist');
    if (!S.projects.length) pl.innerHTML = '<p class="empty">No projects yet. Create one to start a manga.</p>';
    S.projects.forEach(x => {
      const b = mk('button', 'st-p' + (x.id === S.pid ? ' on' : ''), `${ic('manga')}<span></span>`); b.querySelector('span').textContent = x.name;
      b.addEventListener('click', () => { S.pid = x.id; S.cid = x.chapters[0] ? x.chapters[0].id : null; remember(); render(); });
      pl.appendChild(b);
    });
    const chs = root.querySelector('.st-chs'), work = root.querySelector('.st-work');
    if (p) {
      chs.innerHTML = `<div class="st-sh"><b>Chapters</b><button class="lbtn" id="stNewC">${ic('plus')}Add</button></div>`;
      p.chapters.forEach(x => {
        const r = mk('div', 'st-c' + (x.id === S.cid ? ' on' : ''), `<button class="st-cn"><span></span><small>${x.pages.length}</small></button><span class="st-ca"><button data-a="up" title="Move up" aria-label="Move chapter up">${ic('up')}</button><button data-a="dn" title="Move down" aria-label="Move chapter down">${ic('down')}</button><button data-a="rn" title="Rename" aria-label="Rename chapter">${ic('pencil')}</button><button data-a="del" title="Delete chapter" aria-label="Delete chapter">${ic('trash')}</button></span>`);
        r.querySelector('.st-cn span').textContent = x.name;
        r.querySelector('.st-cn').addEventListener('click', () => { S.cid = x.id; remember(); render(); });
        r.querySelector('.st-ca').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const a = b.dataset.a; if (a === 'up') moveChapter(x, -1); else if (a === 'dn') moveChapter(x, 1); else if (a === 'rn') renameChapter(x); else deleteChapter(x); });
        chs.appendChild(r);
      });
      root.querySelector('#stNewC').addEventListener('click', addChapter);
      work.innerHTML = `<div class="st-tools"><div class="st-title"><b></b><small></small></div><span class="grow"></span>
        <button class="lbtn" id="stAdd">${ic('plus')}Add pages</button><button class="lbtn" id="stImp">${ic('import')}Import images</button>
        <button class="lbtn" id="stPrev">${ic('eye')}Preview</button><button class="lbtn primary" id="stExp">${ic('export')}Export</button>
        <button class="lbtn" id="stRnP" title="Rename project" aria-label="Rename project">${ic('pencil')}</button><button class="lbtn danger" id="stDelP" title="Delete project" aria-label="Delete project">${ic('trash')}</button></div><div class="st-grid"></div>`;
      work.querySelector('.st-title b').textContent = p.name;
      work.querySelector('.st-title small').textContent = c ? `${c.name} · ${c.pages.length} page${c.pages.length === 1 ? '' : 's'} · ${p.w}×${p.h}px · ${p.dir === 'rtl' ? 'right to left' : 'left to right'}` : 'No chapter yet';
      const grid = work.querySelector('.st-grid');
      if (c) {
        if (!c.pages.length) grid.innerHTML = '<p class="empty">This chapter has no pages. Use “Add pages” or “Import images”.</p>';
        c.pages.forEach((id, i) => {
          const m = S.meta.get(id), card = mk('div', 'st-pg' + (m ? '' : ' gone'));
          const url = m && m.thumb ? URL.createObjectURL(m.thumb) : ''; if (url) S.urls.push(url);
          card.innerHTML = `<div class="st-th">${url ? `<img alt="" src="${url}" draggable="false">` : `<span>${m ? '' : 'Missing'}</span>`}</div><div class="st-pn"><b>${i + 1}</b><span></span></div>
            <div class="st-pa"><button data-a="l" title="Move earlier" aria-label="Move page earlier">${ic('aleft')}</button><button data-a="r" title="Move later" aria-label="Move page later">${ic('aright')}</button><button data-a="o" title="Open in editor" aria-label="Open page">${ic('brush')}</button><button data-a="x" title="Remove from chapter" aria-label="Remove page">${ic('trash')}</button></div>`;
          card.querySelector('.st-pn span').textContent = m ? fmtDate(m.modified) : '';
          card.querySelector('.st-th').addEventListener('click', () => (m ? openPage(id) : null));
          card.querySelector('.st-pa').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const a = b.dataset.a; if (a === 'l') movePage(c, i, i - 1); else if (a === 'r') movePage(c, i, i + 1); else if (a === 'o') openPage(id); else removePage(c, i); });
          card.draggable = true;
          card.addEventListener('dragstart', e => { e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', String(i)); } catch (er) {} card.classList.add('drag'); });
          card.addEventListener('dragend', () => card.classList.remove('drag'));
          card.addEventListener('dragover', e => { e.preventDefault(); card.classList.add('dropt'); });
          card.addEventListener('dragleave', () => card.classList.remove('dropt'));
          card.addEventListener('drop', e => { e.preventDefault(); card.classList.remove('dropt'); const from = parseInt(e.dataTransfer.getData('text/plain')); if (!isNaN(from)) movePage(c, from, i); });
          grid.appendChild(card);
        });
      }
      work.querySelector('#stAdd').addEventListener('click', addPagesDialog);
      work.querySelector('#stImp').addEventListener('click', () => imgInput.click());
      work.querySelector('#stPrev').addEventListener('click', preview);
      work.querySelector('#stExp').addEventListener('click', exportDialog);
      work.querySelector('#stRnP').addEventListener('click', renameProject);
      work.querySelector('#stDelP').addEventListener('click', deleteProject);
    } else work.innerHTML = '<div class="st-welcome"><h2>Manga studio</h2><p>Organise a manga into chapters and pages, reorder pages, read it back as a book and export the whole thing as images or a PDF.</p><button class="lbtn primary" id="stFirst">Create your first project</button></div>';
    const f = root.querySelector('#stFirst'); if (f) f.addEventListener('click', newProject);
    root.querySelector('#stNewP').addEventListener('click', newProject);
    root.querySelector('#stBack').addEventListener('click', () => { close(); showLauncher(); });
    root.querySelector('#stDraw').addEventListener('click', () => { close(); if (currentId) showEditor(); else openNewCanvasDialog(); });
  }
  async function open() {
    if (typeof cur !== 'undefined' && cur) return;
    await flushSave();
    await load(); root.hidden = false; document.body.classList.add('in-studio'); render();
  }
  function close() { root.hidden = true; document.body.classList.remove('in-studio'); S.urls.forEach(u => URL.revokeObjectURL(u)); S.urls = []; if (window.kpTabs) kpTabs.refresh && kpTabs.refresh(); }

  // ---------- inside the editor: studio button + previous / next page ----------
  function locate() {
    if (!currentId) return null;
    for (const p of S.projects) for (const c of p.chapters) { const i = c.pages.indexOf(currentId); if (i >= 0) return { p, c, i }; }
    return null;
  }
  function decorate(bar) {
    const st = mk('button', 'dt-studio', `${ic('manga')}<span>Studio</span>`); st.title = 'Open Studio mode';
    st.addEventListener('click', open); bar.prepend(st);
    const at = locate();
    if (at) {
      const nav = mk('div', 'dt-pages', `<button data-d="-1" title="Previous page" aria-label="Previous page"${at.i ? '' : ' disabled'}>${ic('aleft')}</button><span></span><button data-d="1" title="Next page" aria-label="Next page"${at.i < at.c.pages.length - 1 ? '' : ' disabled'}>${ic('aright')}</button>`);
      nav.querySelector('span').textContent = `${at.c.name} · p${at.i + 1}/${at.c.pages.length}`;
      nav.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.disabled) return; const id = at.c.pages[at.i + +b.dataset.d]; if (id) openWork(id); });
      bar.appendChild(nav);
    }
  }
  const lh = document.querySelector('#launcher .lh'), themeBtn = document.getElementById('lTheme');
  const lb = mk('button', 'lbtn', `${ic('manga')}<span>Studio</span>`); lb.id = 'lStudio'; lb.title = 'Studio mode: manga projects, chapters and pages';
  lb.addEventListener('click', open); if (lh && themeBtn) themeBtn.before(lb);
  load().then(() => { if (window.kpTabs) kpTabs.refresh(); });
  window.kpStudio = { open, close, decorate, reload: load };
})();
