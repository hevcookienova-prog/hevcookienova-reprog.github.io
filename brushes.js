// ================= Brush Catalog: Sub Tool panel (group tabs + brush list), catalog dialog, brush import =================
// Needs the brush engine in script.js (BRUSHES, BRUSH_GROUPS, stampAt / segment, selectBrush ...).
(function () {
  const panel = document.querySelector('.panel[data-icon="psub"]');
  const list = panel.querySelector('.list');
  const ic = n => `<svg class="ic"><use href="#i-${n}"/></svg>`;
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const GICON = { Pen: 'pen', Pencil: 'pencil', Marker: 'marker', Brush: 'brush', Airbrush: 'airbrush', Screentone: 'tone' };
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  };
  document.querySelector('svg[aria-hidden="true"]').insertAdjacentHTML('beforeend',
    '<symbol id="i-star" viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.8l6-.8z"/></symbol>' +
    '<symbol id="i-catalog" viewBox="0 0 24 24"><path d="M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z"/></symbol>' +
    '<symbol id="i-list" viewBox="0 0 24 24"><path d="M4 6h16 M4 12h16 M4 18h16"/></symbol>');

  // ---------- favourites + imported brushes (saved on this device) ----------
  const favs = new Set(LS.get('mp-brushfav', []));
  const saveFavs = () => LS.set('mp-brushfav', [...favs]);

  const NUM = { sizeMul: [0.1, 8], press: [0, 1], alpha: [0.05, 1], flow: [0.02, 1], spacing: [0.02, 3], hard: [0, 1], round: [0.05, 1], angle: [-360, 360],
    count: [1, 80], jSize: [0, 1], jPos: [0, 1], jAngle: [0, 6.3], dots: [0.2, 6], dsize: [0.03, 0.6], dmin: [0.5, 6], amin: [0, 1], fall: [0.2, 2] };
  const uid = () => 'u-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  function sanitize(o) {                                  // only known fields, clamped, so a bad file can never break drawing
    if (!o || typeof o !== 'object') return null;
    const d = { id: typeof o.id === 'string' && /^u-[\w-]{3,40}$/.test(o.id) && !BRUSHES.some(b => b.id === o.id) ? o.id : uid(),
      group: BRUSH_GROUPS.includes(o.group) ? o.group : 'Brush', name: String(o.name || 'Imported brush').slice(0, 40),
      desc: String(o.desc || 'Imported brush').slice(0, 120), mode: o.mode === 'ink' ? 'ink' : 'stamp', imported: true };
    if (d.mode === 'stamp') d.style = BRUSH_STYLES.has(o.style) ? o.style : 'round';
    if (d.style === 'image') {
      if (typeof o.tip !== 'string' || !/^data:image\/(png|jpeg|webp);base64,/.test(o.tip) || o.tip.length > 400000) return null;
      d.tip = o.tip;
    }
    for (const k in NUM) if (typeof o[k] === 'number' && isFinite(o[k])) d[k] = Math.min(NUM[k][1], Math.max(NUM[k][0], o[k]));
    if (d.sizeMul == null) d.sizeMul = 1.5;
    if (d.press == null) d.press = 0.5;
    if (d.alpha == null) d.alpha = 1;
    if (o.perp === true) d.perp = true;
    if (o.shape === 'ellipse') d.shape = 'ellipse';
    return d;
  }
  function loadTip(def, done) {                           // image tip -> white mask canvas
    const im = new Image();
    im.onload = () => {
      const k = Math.min(1, 128 / Math.max(im.width, im.height));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k));
      const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(im, 0, 0, c.width, c.height);
      def._mask = c; def._tk = null;
      done && done();
    };
    im.onerror = () => done && done();
    im.src = def.tip;
  }
  function addBrush(d) { BRUSHES.push(d); if (d.style === 'image') loadTip(d, () => { renderItems(); catRefresh && catRefresh(); }); return d; }
  function saveCustom() {
    const out = BRUSHES.filter(b => b.imported).map(b => { const o = {}; for (const k in b) if (k[0] !== '_') o[k] = b[k]; return o; });
    if (!LS.set('mp-brushes', out) && typeof toast === 'function') toast('Could not save imported brushes on this device (storage is full)');
  }
  LS.get('mp-brushes', []).forEach(o => { const d = sanitize(o); if (d) addBrush(d); });

  // image -> brush tip: a transparent PNG uses its alpha, any other picture uses darkness as ink
  function imageToDef(file) {
    return new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onerror = () => rej(new Error('read'));
      fr.onload = () => {
        const im = new Image();
        im.onerror = () => rej(new Error('image'));
        im.onload = () => {
          const k = Math.min(1, 128 / Math.max(im.width, im.height));
          const c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k));
          const x = c.getContext('2d', { willReadFrequently: true });
          x.drawImage(im, 0, 0, c.width, c.height);
          const img = x.getImageData(0, 0, c.width, c.height), p = img.data;
          let hasAlpha = false;
          for (let i = 3; i < p.length; i += 4) if (p[i] < 250) { hasAlpha = true; break; }
          for (let i = 0; i < p.length; i += 4) {
            const a = hasAlpha ? p[i + 3] : (255 - (0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2])) * p[i + 3] / 255;
            p[i] = p[i + 1] = p[i + 2] = 255; p[i + 3] = a;
          }
          x.putImageData(img, 0, 0);
          const name = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 40) || 'Image tip';
          res(sanitize({ name, desc: 'Brush made from an imported image.', group: 'Brush', mode: 'stamp', style: 'image', tip: c.toDataURL('image/png'),
            sizeMul: 2, press: 0.4, alpha: 1, flow: 1, spacing: 0.25, jAngle: 0 }));
        };
        im.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }
  async function importFiles(files) {
    const got = []; let bad = 0;
    for (const f of files) {
      try {
        if (/\.json$/i.test(f.name) || f.type === 'application/json') {
          const j = JSON.parse(await f.text());
          (Array.isArray(j) ? j : Array.isArray(j.brushes) ? j.brushes : [j]).slice(0, 100).forEach(o => { const d = sanitize(o); if (d) got.push(d); else bad++; });
        } else if (/^image\//.test(f.type) || /\.(png|jpe?g|webp|gif|bmp)$/i.test(f.name)) {
          const d = await imageToDef(f); if (d) got.push(d); else bad++;
        } else bad++;
      } catch (e) { bad++; }
    }
    got.forEach(addBrush);
    if (got.length) saveCustom();
    renderItems(); catRefresh && catRefresh(got[0]);
    if (typeof toast === 'function') toast(got.length ? `Imported ${got.length} brush${got.length > 1 ? 'es' : ''}` + (bad ? ` (${bad} skipped)` : '') : 'Nothing imported. Use brush .json files or pictures.');
    return got;
  }
  const fileIn = Object.assign(document.createElement('input'), { type: 'file', multiple: true });   // no accept: some phones grey out .json otherwise
  fileIn.addEventListener('change', () => { const f = [...fileIn.files]; fileIn.value = ''; if (f.length) importFiles(f); });
  const pickFiles = () => fileIn.click();
  function exportBrushes() {
    const mine = BRUSHES.filter(b => b.imported);
    const src = mine.length ? mine : BRUSHES;
    const data = src.map(b => { const o = {}; for (const k in b) if (k[0] !== '_' && k !== 'imported') o[k] = b[k]; return o; });
    const url = URL.createObjectURL(new Blob([JSON.stringify({ app: 'KomaPaint', brushes: data }, null, 1)], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: mine.length ? 'my-brushes.json' : 'komapaint-brushes.json' });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    if (typeof toast === 'function') toast(mine.length ? 'Exported your imported brushes' : 'Exported the built-in catalog (a template for your own brushes)');
  }

  // ---------- Sub Tool panel: group tabs, brush list, catalog button ----------
  list.innerHTML = '';
  const tabs = el('div', 'st-tabs');
  BRUSH_GROUPS.forEach(g => {
    const b = el('button', 'st-tab', ic(GICON[g]));
    b.dataset.g = g; b.title = g; b.setAttribute('aria-label', g);
    b.addEventListener('click', () => { viewGroup = g; setTool(g); renderItems(); sync(); });
    tabs.appendChild(b);
  });
  const items = el('div', 'st-items');
  const foot = el('div', 'st-foot');
  const bCat = el('button', 'st-cat', ic('catalog') + '<span>Brush Catalog</span>');
  bCat.title = 'Browse, try and import brushes';
  const bImp = el('button', 'st-ib', ic('import')); bImp.title = 'Import brushes (.json or pictures)'; bImp.setAttribute('aria-label', 'Import brushes');
  foot.append(bCat, bImp);
  list.append(tabs, items, foot);
  bCat.addEventListener('click', () => openCatalog());
  bImp.addEventListener('click', pickFiles);

  let viewGroup = 'Pen';
  function renderItems() {
    items.innerHTML = '';
    BRUSHES.filter(d => d.group === viewGroup).forEach(def => {
      const item = el('div', 'item brush');
      item.dataset.id = def.id; item.title = def.desc || def.name;
      const cv = document.createElement('canvas'); cv.width = 480; cv.height = 88;
      const label = el('span', 'bl'); label.textContent = def.name;
      const star = el('button', 'bstar' + (favs.has(def.id) ? ' on' : ''), ic('star'));
      star.title = 'Favorite'; star.setAttribute('aria-label', 'Favorite');
      star.addEventListener('click', e => { e.stopPropagation(); favs.has(def.id) ? favs.delete(def.id) : favs.add(def.id); saveFavs(); star.classList.toggle('on', favs.has(def.id)); });
      item.append(cv, label, star);
      item.addEventListener('click', () => selectBrush(def));
      items.appendChild(item);
      def._cv = cv; renderPreview(cv, def);
    });
    sync();
    clampPanel();
  }
  function clampPanel() {                                 // keep a floating Sub Tool palette on screen when the list gets longer
    if (!panel.classList.contains('floating') || panel.classList.contains('iconified') || document.body.classList.contains('mobile-ui')) return;
    requestAnimationFrame(() => {
      const r = panel.getBoundingClientRect();
      if (r.bottom > window.innerHeight - 4) panel.style.top = Math.max(0, window.innerHeight - r.height - 4) + 'px';
    });
  }
  function renderPreviews() { BRUSHES.forEach(d => d._cv && d._cv.isConnected && renderPreview(d._cv, d)); }
  function sync() {
    if (DRAW_TOOLS.has(tool) && viewGroup !== tool) { viewGroup = tool; renderItems(); return; }
    tabs.querySelectorAll('.st-tab').forEach(b => b.classList.toggle('on', b.dataset.g === viewGroup));
    items.querySelectorAll('.item').forEach(i => i.classList.toggle('active', DRAW_TOOLS.has(tool) && i.dataset.id === activeBrush.id));
  }

  // ---------- Brush Catalog dialog ----------
  let catRefresh = null;
  function openCatalog() {
    if (document.getElementById('saveDlg')) return;
    const dlg = el('div'); dlg.id = 'saveDlg';
    dlg.innerHTML =
      `<div class="sd-box bc-box" role="dialog" aria-label="Brush Catalog">
        <div class="sd-head"><b>Brush Catalog</b><span class="bc-count"></span><button class="sd-x" aria-label="Close">${ic('close')}</button></div>
        <div class="bc-bar">
          <label class="bc-search">${ic('search')}<input type="search" placeholder="Search brushes" autocomplete="off"></label>
          <span class="grow"></span>
          <button class="btn bc-imp">${ic('import')}<span>Import…</span></button>
          <button class="btn bc-exp" title="Saves your imported brushes (or the whole catalog as a template)">${ic('export')}<span>Export</span></button>
        </div>
        <div class="bc-main"><nav class="bc-cats"></nav><div class="bc-grid"></div>
          <aside class="bc-side">
            <div class="bc-prev"><canvas width="560" height="150"></canvas></div>
            <h3 class="bc-name"></h3><p class="bc-desc"></p><p class="bc-tags"></p>
            <div class="bc-padhead"><span>Try it</span><button class="bc-clr" title="Clear">${ic('trash')}</button></div>
            <div class="bc-pad"><canvas class="p0"></canvas><canvas class="p1"></canvas></div>
            <div class="bc-own" hidden><label>Group <select class="bc-grp">${BRUSH_GROUPS.map(g => `<option>${g}</option>`).join('')}</select></label><button class="btn danger bc-del">${ic('trash')}<span>Delete</span></button></div>
          </aside>
        </div>
        <div class="sd-foot"><button class="btn bc-fav">${ic('star')}<span>Favorite</span></button><span class="grow"></span><button class="btn primary bc-use">Use this brush</button><button class="btn bc-close">Close</button></div>
      </div>`;
    document.body.appendChild(dlg);
    const $ = s => dlg.querySelector(s);
    const cats = $('.bc-cats'), grid = $('.bc-grid'), q = $('.bc-search input');
    let cat = BRUSH_GROUPS.includes(tool) ? tool : 'All', sel = activeBrush, query = '';

    const catList = () => [['All', 'catalog'], ['Favorites', 'star'], ...BRUSH_GROUPS.map(g => [g, GICON[g]]), ['Imported', 'import']];
    const inCat = d => cat === 'All' ? true : cat === 'Favorites' ? favs.has(d.id) : cat === 'Imported' ? !!d.imported : d.group === cat;
    const match = d => !query || (d.name + ' ' + d.group + ' ' + (d.desc || '')).toLowerCase().includes(query);
    function drawCats() {
      cats.innerHTML = '';
      catList().forEach(([n, icon]) => {
        const cnt = BRUSHES.filter(d => (n === 'All' ? true : n === 'Favorites' ? favs.has(d.id) : n === 'Imported' ? d.imported : d.group === n)).length;
        const b = el('button', 'bc-cat' + (n === cat ? ' on' : ''), `${ic(icon)}<span>${n}</span><em>${cnt}</em>`);
        b.addEventListener('click', () => { cat = n; drawCats(); drawGrid(); });
        cats.appendChild(b);
      });
    }
    function drawGrid() {
      grid.innerHTML = '';
      const arr = BRUSHES.filter(d => inCat(d) && match(d));
      $('.bc-count').textContent = `${arr.length} brush${arr.length === 1 ? '' : 'es'}`;
      if (!arr.length) grid.appendChild(el('p', 'bc-empty', cat === 'Favorites' ? 'Tap the star on a brush to keep it here.' : cat === 'Imported' ? 'Nothing imported yet. Use Import… with a brush .json file or a picture to use as a tip.' : 'No brushes match your search.'));
      arr.forEach(def => {
        const c = el('div', 'bc-card' + (sel === def ? ' on' : '') + (activeBrush === def && DRAW_TOOLS.has(tool) ? ' cur' : ''));
        c.tabIndex = 0; c.dataset.id = def.id;
        const cv = document.createElement('canvas'); cv.width = 360; cv.height = 84;
        c.append(cv, el('span', 'bc-nm', ''), el('em', 'bc-gr', ''));
        c.children[1].textContent = def.name; c.children[2].textContent = def.group;
        const star = el('button', 'bstar' + (favs.has(def.id) ? ' on' : ''), ic('star')); star.title = 'Favorite';
        star.addEventListener('click', e => { e.stopPropagation(); toggleFav(def); });
        c.appendChild(star);
        c.addEventListener('click', () => select(def));
        c.addEventListener('dblclick', () => use(def));
        c.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); use(def); } else if (e.key === ' ') { e.preventDefault(); select(def); } });
        grid.appendChild(c);
        renderPreview(cv, def, toRGB(getComputedStyle(document.documentElement).getPropertyValue('--text')));
      });
    }
    function toggleFav(def) {
      favs.has(def.id) ? favs.delete(def.id) : favs.add(def.id); saveFavs();
      drawCats(); drawGrid(); side(); renderItems();
    }
    function side() {
      if (!sel) return;
      renderPreview($('.bc-prev canvas'), sel, toRGB(getComputedStyle(document.documentElement).getPropertyValue('--text')));
      $('.bc-prev canvas').style.opacity = sel.alpha;
      $('.bc-name').textContent = sel.name;
      $('.bc-desc').textContent = sel.desc || '';
      $('.bc-tags').textContent = [sel.group, sel.mode === 'ink' ? 'Smooth line' : ({ round: 'Soft / round tip', chisel: 'Flat tip', grain: 'Textured', bristle: 'Bristles', spray: 'Spray', splat: 'Splatter', water: 'Watercolor', image: 'Image tip' })[sel.style],
        sel.press > 0.5 ? 'Strong pressure response' : sel.press > 0 ? 'Light pressure response' : 'Constant width', sel.alpha < 1 ? `${Math.round(sel.alpha * 100)}% opacity` : ''].filter(Boolean).join(' · ');
      $('.bc-fav').classList.toggle('on', favs.has(sel.id));
      $('.bc-fav span').textContent = favs.has(sel.id) ? 'Favorited' : 'Favorite';
      $('.bc-own').hidden = !sel.imported;
      if (sel.imported) $('.bc-grp').value = sel.group;
      $('.bc-use').disabled = false;
    }
    function select(def) { sel = def; grid.querySelectorAll('.bc-card').forEach(c => c.classList.toggle('on', c.dataset.id === def.id)); side(); }
    function use(def) { selectBrush(def || sel); close(); }
    catRefresh = nb => { if (nb) { cat = 'Imported'; sel = nb; } drawCats(); drawGrid(); side(); };

    // ---- try-it pad: draws with the real engine, with the current paint colour ----
    const pad = $('.bc-pad'), p0 = $('.p0'), p1 = $('.p1');
    let padDown = null;
    function sizePad() {
      const r = pad.getBoundingClientRect(), w = Math.max(100, Math.round(r.width)), h = Math.max(60, Math.round(r.height));
      [p0, p1].forEach(c => { if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } });
    }
    const padBg = () => { const c = toRGB(fgColor()); return 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2] > 190 ? '#2b2b2b' : '#ffffff'; };
    function clearPad() { sizePad(); pad.style.background = padBg(); p0.getContext('2d').clearRect(0, 0, p0.width, p0.height); p1.getContext('2d').clearRect(0, 0, p1.width, p1.height); }
    const padPt = e => { const r = p1.getBoundingClientRect(); return { x: (e.clientX - r.left) * p1.width / r.width, y: (e.clientY - r.top) * p1.height / r.height }; };
    const padW = (e, d) => Math.min(brush.size, 36) * d.sizeMul * ((1 - d.press) + d.press * (e.pointerType === 'pen' ? (e.pressure || 0.5) : 0.7));
    pad.addEventListener('pointerdown', e => {
      if (!sel) return;
      e.preventDefault(); pad.setPointerCapture(e.pointerId); sizePad();
      const d = sel, ctx = p1.getContext('2d'), col = toRGB(fgColor()), pt = padPt(e);
      ctx.lineCap = ctx.lineJoin = 'round'; ctx.strokeStyle = ctx.fillStyle = `rgb(${col})`; ctx.globalAlpha = 1;
      p1.style.opacity = d.alpha;
      padDown = { id: e.pointerId, d, ctx, col, pt, mid: pt, st: newStroke(d) };
      dot(ctx, d, col, pt, padW(e, d) * (d.press ? 0.5 : 1), padDown.st);
    });
    pad.addEventListener('pointermove', e => {
      if (!padDown || e.pointerId !== padDown.id) return;
      const g = padDown, s = padPt(e), m = { x: (g.pt.x + s.x) / 2, y: (g.pt.y + s.y) / 2 };
      segment(g.ctx, g.d, g.col, g.mid, g.pt, s, m, padW(e, g.d), g.st);
      g.pt = s; g.mid = m;
    });
    const padEnd = e => {
      if (!padDown || e.pointerId !== padDown.id) return;
      const c0 = p0.getContext('2d'); c0.globalAlpha = padDown.d.alpha; c0.drawImage(p1, 0, 0); c0.globalAlpha = 1;
      p1.getContext('2d').clearRect(0, 0, p1.width, p1.height);
      padDown = null;
    };
    pad.addEventListener('pointerup', padEnd); pad.addEventListener('pointercancel', padEnd);
    $('.bc-clr').addEventListener('click', clearPad);

    // ---- wiring ----
    q.addEventListener('input', () => { query = q.value.trim().toLowerCase(); drawGrid(); });
    $('.bc-imp').addEventListener('click', pickFiles);
    $('.bc-exp').addEventListener('click', exportBrushes);
    $('.bc-fav').addEventListener('click', () => sel && toggleFav(sel));
    $('.bc-use').addEventListener('click', () => use());
    $('.bc-grp').addEventListener('change', e => { if (sel && sel.imported) { sel.group = e.target.value; saveCustom(); renderItems(); drawCats(); drawGrid(); side(); } });
    $('.bc-del').addEventListener('click', () => {
      if (!sel || !sel.imported) return;
      const i = BRUSHES.indexOf(sel); if (i < 0) return;
      BRUSHES.splice(i, 1); favs.delete(sel.id); saveFavs(); saveCustom();
      if (activeBrush === sel) { activeBrush = BRUSHES.find(d => d.id === TOOL_BRUSH[tool]) || BRUSHES[0]; updateTitle(); }
      Object.keys(groupBrush).forEach(k => { if (groupBrush[k] === sel) delete groupBrush[k]; });
      sel = activeBrush; renderItems(); drawCats(); drawGrid(); side();
    });
    const onKey = e => { if (e.key === 'Escape') close(); };
    function close() { catRefresh = null; document.removeEventListener('keydown', onKey); dlg.remove(); }
    document.addEventListener('keydown', onKey);
    $('.sd-x').onclick = $('.bc-close').onclick = close;
    dlg.addEventListener('pointerdown', e => { if (e.target === dlg) close(); });

    drawCats(); drawGrid(); side(); requestAnimationFrame(clearPad);
    const cur = grid.querySelector('.bc-card.on'); if (cur) cur.scrollIntoView({ block: 'nearest' });
  }

  window.mpBrushUI = { sync, renderPreviews, openCatalog, importFiles, pickFiles, exportBrushes };
  renderItems();
  setTool(tool, false);
})();
