// ================= Animation: frame-by-frame, onion skin, playback, GIF / video export =================
// Every layer above the Paper is one frame. Layers marked "pinned" stay visible on all frames (backgrounds, line art).
// Loaded after script.js. It only changes how layers are *shown* (never their saved visibility), so documents stay normal.
(() => {
  const A = { on: false, fps: 8, onion: true, playing: false, playL: null, seq: [], si: 0, timer: 0, next: 0, idx: 0 };
  try { const s = JSON.parse(localStorage.getItem('mp-anim') || '{}'); if (s.fps) A.fps = clamp(+s.fps | 0, 1, 60); if (s.onion === false) A.onion = false; } catch (e) {}
  const saveCfg = () => { try { localStorage.setItem('mp-anim', JSON.stringify({ fps: A.fps, onion: A.onion })); } catch (e) {} };

  const frames = () => layers.filter(l => l !== paperLayer && !l.pinned);
  const pinned = () => layers.filter(l => l !== paperLayer && l.pinned);
  const holdOf = l => clamp(l.hold | 0 || 1, 1, 24);
  const curFrame = () => {
    if (A.playing && A.playL) return A.playL;
    const fr = frames();
    return fr.includes(activeLayer) ? activeLayer : fr[clamp(A.idx, 0, fr.length - 1)];
  };

  // ---------- show only the current frame (plus pinned layers, plus faint neighbours as onion skin) ----------
  const baseStyle = applyLayerStyle, baseActive = setActive, baseList = renderLayerList, baseThumb = drawThumb;
  const ONION = { prev: ['.3', 'sepia(1) saturate(5) hue-rotate(-35deg)'], next: ['.2', 'sepia(1) saturate(5) hue-rotate(75deg)'] };
  window.applyLayerStyle = function (l) {
    baseStyle(l);
    if (!l || !l.canvas) return;
    const c = l.canvas.style;
    c.filter = '';
    if (!A.on || l === paperLayer || l.pinned || !l.visible) return;
    const fr = frames(), cur = curFrame(), i = fr.indexOf(l), ci = fr.indexOf(cur);
    if (l === cur) return;
    if (A.onion && !A.playing && ci >= 0 && (i === ci - 1 || i === ci + 1)) {
      const o = i < ci ? ONION.prev : ONION.next;
      c.opacity = String(l.opacity * +o[0]); c.filter = o[1]; c.mixBlendMode = 'normal';
    } else c.display = 'none';
  };
  const refresh = () => layers.forEach(l => window.applyLayerStyle(l));
  window.setActive = function (l) {
    baseActive(l);
    if (A.on) { const i = frames().indexOf(l); if (i >= 0) A.idx = i; mark(); }
  };
  let stripT = 0;
  window.renderLayerList = function () { baseList(); if (A.on && !stripT) stripT = requestAnimationFrame(() => { stripT = 0; buildStrip(); }); };
  window.drawThumb = function (l) { baseThumb(l); if (A.on && l && l._atl && l._atl.isConnected) drawCard(l); };

  // ---------- icons ----------
  document.querySelector('svg[aria-hidden="true"]').insertAdjacentHTML('beforeend',
    '<symbol id="i-aplay" viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z" fill="currentColor"/></symbol>' +
    '<symbol id="i-apause" viewBox="0 0 24 24"><path d="M7 5h3.5v14H7z M13.5 5H17v14h-3.5z" fill="currentColor"/></symbol>' +
    '<symbol id="i-aprev" viewBox="0 0 24 24"><path d="M18 5l-9 7 9 7z M6 5v14"/></symbol>' +
    '<symbol id="i-anext" viewBox="0 0 24 24"><path d="M6 5l9 7-9 7z M18 5v14"/></symbol>' +
    '<symbol id="i-onion" viewBox="0 0 24 24"><circle cx="9" cy="12" r="6"/><circle cx="15" cy="12" r="6"/></symbol>' +
    '<symbol id="i-pin" viewBox="0 0 24 24"><path d="M9 4h6l-1 6 3 3H7l3-3z M12 13v8"/></symbol>' +
    '<symbol id="i-aleft" viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></symbol>' +
    '<symbol id="i-aright" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></symbol>');

  // ---------- timeline bar ----------
  const mk = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const ic = n => `<svg class="ic"><use href="#i-${n}"/></svg>`;
  const bar = mk('div', 'anim-tl');
  const closeB = mk('button', 'atl-b', ic('close')); closeB.title = 'Close animation mode';
  const row = mk('div', 'atl-row');
  const strip = mk('div', 'atl-strip');
  bar.append(mk('div', 'atl-top'), strip);
  bar.firstChild.append(closeB, row);

  const btn = (icon, title, fn) => { const b = mk('button', 'atl-b', ic(icon)); b.title = title; b.addEventListener('click', fn); return b; };
  const sep = () => mk('i', 'atl-sep');
  const stepper = (label, get, set, lo, hi, title) => {
    const g = mk('div', 'atl-step'), v = mk('b'), m = mk('button', '', '−'), p = mk('button', '', '+');
    g.title = title || label;
    const upd = () => { v.textContent = get(); };
    const hold = (b, d) => {
      let t = 0, r = 0;
      const go = () => { set(clamp(get() + d, lo, hi)); upd(); };
      b.addEventListener('pointerdown', e => { e.preventDefault(); go(); t = setTimeout(() => { r = setInterval(go, 90); }, 420); });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => b.addEventListener(n, () => { clearTimeout(t); clearInterval(r); }));
    };
    hold(m, -1); hold(p, 1);
    g.append(mk('small', '', label), m, v, p);
    g.upd = upd; upd();
    return g;
  };
  const playB = btn('aplay', 'Play / pause (Space)', () => togglePlay());
  const onionB = btn('onion', 'Onion skin: faint previous / next frame', () => { A.onion = !A.onion; saveCfg(); sync(); refresh(); });
  const pinB = btn('pin', 'Pin this layer so it shows on every frame', () => togglePin());
  const fpsS = stepper('FPS', () => A.fps, v => { A.fps = v; saveCfg(); if (A.playing) { A.next = performance.now(); } if (typeof markDirty === 'function') markDirty(); }, 1, 60, 'Frames per second');
  const holdS = stepper('Hold', () => { const f = curFrame(); return f ? holdOf(f) : 1; }, v => { const f = curFrame(); if (f) { f.hold = v; buildStrip(); if (typeof markDirty === 'function') markDirty(); } }, 1, 24, 'How many beats this frame stays on screen');
  row.append(playB, btn('aprev', 'Previous frame', () => step(-1)), btn('anext', 'Next frame', () => step(1)), sep(), fpsS, onionB, sep(),
    btn('newlayer', 'New frame', addFrame), btn('copy', 'Duplicate frame', dupFrame), btn('trash', 'Delete frame', delFrame), sep(),
    btn('aleft', 'Move frame earlier', () => moveFrame(-1)), btn('aright', 'Move frame later', () => moveFrame(1)), holdS, pinB, sep(),
    btn('export', 'Export animation (GIF / video)', () => openAnimExport()));
  closeB.addEventListener('click', () => setOn(false));
  document.querySelector('.center').insertBefore(bar, document.querySelector('.status'));
  new ResizeObserver(() => document.documentElement.style.setProperty('--atl-h', bar.offsetHeight + 'px')).observe(bar);

  function sync() {
    playB.innerHTML = ic(A.playing ? 'apause' : 'aplay');
    onionB.classList.toggle('on', A.onion);
    const a = activeLayer;
    pinB.classList.toggle('on', !!(a && a.pinned));
    fpsS.upd(); holdS.upd();
  }

  // ---------- strip of frame thumbnails ----------
  function drawCard(l) {
    const c = l._atl, x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    x.drawImage(l.canvas, 0, 0, c.width, c.height);
  }
  function card(l, label) {
    const el = mk('div', 'atl-f' + (l.visible ? '' : ' dim') + (l.pinned ? ' pin' : ''));
    const cw = 72, ch = clamp(Math.round(cw * stroke.height / stroke.width), 40, 110);
    const cvs = mk('canvas'); cvs.width = cw * 2; cvs.height = ch * 2; cvs.style.height = ch + 'px';
    l._atl = cvs; drawCard(l);
    el.append(cvs, mk('span', 'atl-n', label));
    if (!l.pinned && holdOf(l) > 1) el.append(mk('span', 'atl-h', '×' + holdOf(l)));
    el._l = l;
    el.addEventListener('click', () => { if (A.playing) togglePlay(); if (l !== activeLayer) setActive(l); });
    return el;
  }
  function buildStrip() {
    strip.innerHTML = '';
    pinned().forEach(l => strip.append(card(l, ic('pin'))));
    if (pinned().length) strip.append(mk('i', 'atl-sep'));
    frames().forEach((l, i) => strip.append(card(l, String(i + 1))));
    mark(); sync();
  }
  function mark() {
    const cur = A.playing ? A.playL : activeLayer;
    let hit = null;
    [...strip.children].forEach(el => { const on = el._l && el._l === cur; el.classList.toggle('on', !!on); if (on) hit = el; });
    if (hit) { const r = hit.getBoundingClientRect(), s = strip.getBoundingClientRect(); if (r.left < s.left + 6 || r.right > s.right - 6) strip.scrollLeft += r.left - s.left - (s.width - r.width) / 2; }
    sync();
  }

  // ---------- frame actions ----------
  function step(d) {
    const fr = frames(); if (!fr.length) return;
    const i = fr.indexOf(curFrame());
    if (A.playing) togglePlay();
    setActive(fr[(i + d + fr.length) % fr.length]);
  }
  function addFrame() { if (A.playing) togglePlay(); layerActions.new(); }
  function dupFrame() {
    if (A.playing) togglePlay();
    const f = curFrame(); if (!f) return;
    if (activeLayer !== f) setActive(f);
    layerActions.dup(); activeLayer.hold = f.hold; buildStrip();
  }
  function delFrame() {
    if (A.playing) togglePlay();
    const f = curFrame();
    if (frames().length <= 1) return toast('An animation needs at least one frame');
    if (activeLayer !== f) setActive(f);
    layerActions.del();
    const fr = frames(); if (fr.length && !fr.includes(activeLayer)) setActive(fr[clamp(A.idx, 0, fr.length - 1)]);
  }
  function moveFrame(d) {
    const f = curFrame(), fr = frames(), i = fr.indexOf(f), o = fr[i + d];
    if (!f || !o) return;
    const a = layers.indexOf(f), b = layers.indexOf(o);
    [layers[a], layers[b]] = [layers[b], layers[a]];
    syncDOM(); renderLayerList(); refresh();
  }
  function togglePin() {
    const l = activeLayer;
    if (!l || l === paperLayer) return toast('The paper is always shown');
    if (!l.pinned && frames().length <= 1) return toast('Keep at least one layer as a frame');
    l.pinned = !l.pinned;
    toast(l.pinned ? 'Pinned: shows on every frame' : 'Unpinned: now a frame');
    const fr = frames(); if (!fr.includes(activeLayer)) A.idx = clamp(A.idx, 0, fr.length - 1);
    renderLayerList(); refresh();
  }

  // ---------- playback ----------
  function togglePlay() {
    if (!A.on) setOn(true);
    if (A.playing) {
      A.playing = false; clearTimeout(A.timer); A.playL = null; bar.classList.remove('playing');
      refresh(); mark(); return;
    }
    const fr = frames().filter(l => l.visible);
    if (fr.length < 2) return toast('Add a second frame to play');
    A.seq = []; fr.forEach(l => { for (let k = 0; k < holdOf(l); k++) A.seq.push(l); });
    const start = A.seq.indexOf(curFrame());
    A.si = Math.max(0, start);
    A.playing = true; bar.classList.add('playing'); A.next = performance.now();
    tick();
  }
  function tick() {
    if (!A.playing) return;
    A.playL = A.seq[A.si]; A.si = (A.si + 1) % A.seq.length;
    refresh(); mark();
    A.next += 1000 / A.fps;
    const now = performance.now();
    if (A.next < now - 250) A.next = now;                         // fell behind (slow device): don't try to catch up
    A.timer = setTimeout(tick, Math.max(0, A.next - now));
  }
  document.addEventListener('pointerdown', e => {                 // touching the canvas stops playback instead of drawing
    if (A.playing && area.contains(e.target)) { e.stopPropagation(); e.preventDefault(); togglePlay(); }
  }, true);
  document.addEventListener('keydown', e => {
    if (!A.on || e.ctrlKey || e.metaKey || e.altKey || document.getElementById('saveDlg')) return;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement && document.activeElement.tagName)) return;
    if (!launcher.hidden) return;
    if (e.key === ' ') { e.preventDefault(); togglePlay(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
  });

  function setOn(v) {
    if (v === A.on) return;
    if (!v && A.playing) togglePlay();
    A.on = v;
    document.body.classList.toggle('anim-on', v);
    if (v) {
      if (!frames().length) layerActions.new();
      const fr = frames(); if (!fr.includes(activeLayer) && !pinned().includes(activeLayer)) setActive(fr[0]);
      A.idx = Math.max(0, fr.indexOf(activeLayer));
      buildStrip();
    }
    refresh();
    requestAnimationFrame(() => { fitPaper(); applyCanvasView(); });
  }

  // ================= GIF encoder =================
  function quantize(px, n, maxColors, transparent) {
    const hist = new Uint32Array(32768), sr = new Uint32Array(32768), sg = new Uint32Array(32768), sb = new Uint32Array(32768);
    for (let i = 0; i < n; i++) {
      const o = i * 4; if (transparent && px[o + 3] < 128) continue;
      const k = (px[o] >> 3) << 10 | (px[o + 1] >> 3) << 5 | (px[o + 2] >> 3);
      hist[k]++; sr[k] += px[o]; sg[k] += px[o + 1]; sb[k] += px[o + 2];          // real colours, so flat areas stay exact
    }
    const keys = [];
    for (let k = 0; k < 32768; k++) if (hist[k]) keys.push(k);
    const comp = (k, ch) => ch === 0 ? k >> 10 : ch === 1 ? (k >> 5) & 31 : k & 31;
    let boxes = [keys];
    while (boxes.length < maxColors) {
      let bi = -1, best = 1;
      boxes.forEach((b, i) => { if (b.length > best) { best = b.length; bi = i; } });
      if (bi < 0) break;
      const b = boxes[bi];
      let ch = 0, rg = -1;
      for (let c = 0; c < 3; c++) { let lo = 31, hi = 0; for (const k of b) { const v = comp(k, c); if (v < lo) lo = v; if (v > hi) hi = v; } if (hi - lo > rg) { rg = hi - lo; ch = c; } }
      b.sort((x, y) => comp(x, ch) - comp(y, ch));
      let tot = 0; for (const k of b) tot += hist[k];
      let acc = 0, cut = 1;
      for (let i = 0; i < b.length; i++) { acc += hist[b[i]]; if (acc >= tot / 2) { cut = clamp(i + 1, 1, b.length - 1); break; } }
      boxes.splice(bi, 1, b.slice(0, cut), b.slice(cut));
    }
    const pal = new Uint8Array(256 * 3);
    boxes.forEach((b, i) => {
      let r = 0, g = 0, bl = 0, t = 0;
      for (const k of b) { r += sr[k]; g += sg[k]; bl += sb[k]; t += hist[k]; }
      t = t || 1;
      pal[i * 3] = Math.round(r / t); pal[i * 3 + 1] = Math.round(g / t); pal[i * 3 + 2] = Math.round(bl / t);
    });
    const used = Math.max(1, boxes.length), cache = new Int16Array(32768).fill(-1), idx = new Uint8Array(n), T = 255;
    for (let i = 0; i < n; i++) {
      const o = i * 4;
      if (transparent && px[o + 3] < 128) { idx[i] = T; continue; }
      const k = (px[o] >> 3) << 10 | (px[o + 1] >> 3) << 5 | (px[o + 2] >> 3);
      let c = cache[k];
      if (c < 0) {
        const m = hist[k], r = sr[k] / m, g = sg[k] / m, b = sb[k] / m;
        let bd = 1e9; c = 0;
        for (let j = 0; j < used; j++) { const dr = pal[j * 3] - r, dg = pal[j * 3 + 1] - g, db = pal[j * 3 + 2] - b, d = dr * dr * 2 + dg * dg * 4 + db * db * 3; if (d < bd) { bd = d; c = j; } }
        cache[k] = c;
      }
      idx[i] = c;
    }
    return { pal, idx };
  }
  function lzw(idx, minCode) {
    const clearC = 1 << minCode, eoi = clearC + 1, out = [];
    let cur = 0, nb = 0, size = minCode + 1, next = eoi + 1, dict = new Map();
    const emit = (code, s) => { cur |= code << nb; nb += s; while (nb >= 8) { out.push(cur & 255); cur >>>= 8; nb -= 8; } };
    emit(clearC, size);
    let prefix = idx[0];
    for (let i = 1; i < idx.length; i++) {
      const k = idx[i], key = prefix * 256 + k, hit = dict.get(key);
      if (hit !== undefined) { prefix = hit; continue; }
      emit(prefix, size);
      if (next < 4096) { dict.set(key, next++); if (next > (1 << size) && size < 12) size++; }
      else { emit(clearC, size); dict.clear(); size = minCode + 1; next = eoi + 1; }
      prefix = k;
    }
    emit(prefix, size);
    if (next < 4096) { next++; if (next > (1 << size) && size < 12) size++; }
    emit(eoi, size);
    if (nb > 0) out.push(cur & 255);
    return out;
  }
  // frames: [{ px: Uint8ClampedArray (RGBA), delay: centiseconds }]
  async function encodeGIF(fr, w, h, loop, transparent, onProgress) {
    const parts = [], u16 = v => [v & 255, v >> 8 & 255];
    parts.push(new Uint8Array([71, 73, 70, 56, 57, 97, ...u16(w), ...u16(h), 0x70, 0, 0]));
    if (loop) parts.push(new Uint8Array([0x21, 0xFF, 11, ...'NETSCAPE2.0'.split('').map(c => c.charCodeAt(0)), 3, 1, 0, 0, 0]));
    for (let i = 0; i < fr.length; i++) {
      if (onProgress) await onProgress(i);
      const { pal, idx } = quantize(fr[i].px, w * h, transparent ? 255 : 256, transparent);
      parts.push(new Uint8Array([0x21, 0xF9, 4, (transparent ? 2 << 2 | 1 : 1 << 2), ...u16(Math.max(2, fr[i].delay)), 255, 0]));
      parts.push(new Uint8Array([0x2C, 0, 0, 0, 0, ...u16(w), ...u16(h), 0x87]), pal);
      const data = lzw(idx, 8), blk = [8];
      for (let p = 0; p < data.length; p += 255) { const c = data.slice(p, p + 255); blk.push(c.length, ...c); }
      blk.push(0);
      parts.push(new Uint8Array(blk));
    }
    parts.push(new Uint8Array([0x3B]));
    return new Blob(parts, { type: 'image/gif' });
  }

  // ================= Export dialog =================
  function composeFrame(frame, w, h, transparent) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingQuality = 'high';
    if (!transparent) { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); }
    layers.forEach(l => {
      const show = l === frame || (l.pinned && l.visible) || (l === paperLayer && !transparent && l.visible);
      if (!show) return;
      x.globalAlpha = l.opacity; x.globalCompositeOperation = l.blend === 'normal' ? 'source-over' : l.blend;
      x.drawImage(l.canvas, 0, 0, w, h);
    });
    x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    return c;
  }
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  function openAnimExport() {
    if (document.getElementById('saveDlg') || cur) return;
    if (A.playing) togglePlay();
    const fr = frames().filter(l => l.visible);
    if (!fr.length) return toast('Nothing to export yet');
    const W = stroke.width, H = stroke.height, ar = H / W, w0 = Math.min(W, 720);
    const webm = !!VIDEO_MIME;
    const dlg = document.createElement('div');
    dlg.id = 'saveDlg';
    dlg.innerHTML = `<div class="sd-box" role="dialog" aria-label="Export animation">
      <div class="sd-head"><b>Export animation</b><button class="sd-x" id="aeX" aria-label="Close">${icon('close')}</button></div>
      <div class="sd-body"><div class="sd-form">
        <label>Format</label><select id="aeFmt"><option value="gif">Animated GIF</option>${webm ? '<option value="webm">WebM video</option>' : ''}<option value="png">PNG images (one per frame)</option></select>
        <label>Width (px)</label><input type="number" id="aeW" min="16" max="4096" value="${w0}">
        <label>Height (px)</label><input type="number" id="aeH" min="16" max="4096" value="${Math.round(w0 * ar)}">
        <label>FPS</label><input type="number" id="aeFps" min="1" max="60" value="${A.fps}">
        <label>Name</label><input type="text" id="aeName" value="Animation" autocomplete="off" spellcheck="false">
        <label class="sd-chk" id="aeLoopL"><input type="checkbox" id="aeLoop" checked> Loop forever</label>
        <label class="sd-chk" id="aeTrL"><input type="checkbox" id="aeTr"> Transparent background (hide paper)</label>
      </div><div class="sd-info" id="aeInfo"></div></div>
      <div class="sd-foot"><button class="btn primary" id="aeOk">Export</button><button class="btn" id="aeCancel">Cancel</button><button class="btn" id="aeShare">Share</button></div></div>`;
    document.body.appendChild(dlg);
    const $ = id => dlg.querySelector('#' + id);
    const num = (id, lo, hi) => clamp(Math.round(+$(id).value || lo), lo, hi);
    let abort = false, busy = false;
    const beats = fr.reduce((s, l) => s + holdOf(l), 0);
    function info() {
      const f = $('aeFmt').value, fps = num('aeFps', 1, 60);
      $('aeLoopL').hidden = f !== 'gif'; $('aeTrL').hidden = f === 'webm';
      $('aeInfo').textContent = `${fr.length} frame${fr.length > 1 ? 's' : ''} · ${(beats / fps).toFixed(1)} s · ${num('aeW', 16, 4096)} × ${num('aeH', 16, 4096)} px`;
    }
    const close = () => { abort = true; document.removeEventListener('keydown', onKey); dlg.remove(); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    $('aeX').onclick = $('aeCancel').onclick = close;
    dlg.addEventListener('pointerdown', e => { if (e.target === dlg) close(); });
    dlg.addEventListener('input', info);
    $('aeW').addEventListener('input', () => { $('aeH').value = Math.round($('aeW').value * ar); info(); });
    $('aeH').addEventListener('input', () => { $('aeW').value = Math.round($('aeH').value / ar); info(); });
    info();

    async function build(share) {
      const fmt = $('aeFmt').value, w = num('aeW', 16, 4096), h = num('aeH', 16, 4096), fps = num('aeFps', 1, 60);
      const name = cleanName($('aeName').value), tr = $('aeTr').checked && fmt !== 'webm', files = [];
      const prog = (i, what) => { $('aeInfo').textContent = `${what} ${i + 1} / ${fr.length}…`; return sleep(0); };
      if (fmt === 'gif') {
        const data = [];
        for (let i = 0; i < fr.length; i++) {
          if (abort) return null;
          await prog(i, 'Drawing frame');
          const c = composeFrame(fr[i], w, h, tr);
          data.push({ px: c.getContext('2d').getImageData(0, 0, w, h).data, delay: Math.round(100 * holdOf(fr[i]) / fps) });
        }
        const blob = await encodeGIF(data, w, h, $('aeLoop').checked, tr, i => prog(i, 'Encoding frame'));
        files.push([blob, name + '.gif']);
      } else if (fmt === 'webm') {
        const out = document.createElement('canvas'); out.width = w; out.height = h;
        const x = out.getContext('2d');
        const rec = new MediaRecorder(out.captureStream(fps), { mimeType: VIDEO_MIME });
        const chunks = [], done = new Promise(r => { rec.onstop = r; });
        rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
        rec.start();
        for (let i = 0; i < fr.length; i++) {
          if (abort) { rec.stop(); return null; }
          await prog(i, 'Recording frame');
          x.drawImage(composeFrame(fr[i], w, h, false), 0, 0);
          await sleep(1000 * holdOf(fr[i]) / fps);
        }
        await sleep(1000 / fps); rec.stop(); await done;
        files.push([new Blob(chunks, { type: 'video/webm' }), name + '.webm']);
      } else {
        for (let i = 0; i < fr.length; i++) {
          if (abort) return null;
          await prog(i, 'Rendering frame');
          const blob = await new Promise(r => composeFrame(fr[i], w, h, tr).toBlob(r, 'image/png'));
          files.push([blob, `${name}${String(i + 1).padStart(4, '0')}.png`]);
        }
      }
      return files;
    }
    const lock = v => { busy = v; ['aeOk', 'aeShare'].forEach(id => { $(id).disabled = v; }); };
    $('aeOk').onclick = async () => {
      lock(true);
      try {
        const files = await build();
        if (!files) return;
        for (const [blob, nm] of files) {
          const url = URL.createObjectURL(blob);
          const a = Object.assign(document.createElement('a'), { href: url, download: nm });
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 20000);
          await sleep(300);
        }
        close(); toast('Export started. If nothing downloads, try Share.');
      } catch (e) { toast('Export failed: ' + (e.message || e)); lock(false); info(); }
    };
    const canShare = !!(navigator.share && navigator.canShare);
    if (!canShare) $('aeShare').hidden = true;
    $('aeShare').onclick = async () => {
      lock(true);
      try {
        const files = await build();
        if (!files) return;
        const fl = files.map(([b, n]) => new File([b], n, { type: b.type }));
        if (!navigator.canShare({ files: fl })) { toast('Sharing these files is not supported here. Use Export instead.'); lock(false); info(); return; }
        await navigator.share({ files: fl, title: fl[0].name }); close();
      } catch (e) { if (e.name !== 'AbortError') toast('Sharing failed: ' + (e.message || e)); lock(false); info(); }
    };
  }

  window.mpAnim = {
    isOn: () => A.on, isPlaying: () => A.playing, onionOn: () => A.onion,
    toggle: () => setOn(!A.on), togglePlay, add: () => { setOn(true); addFrame(); }, dup: dupFrame, del: delFrame,
    onion: () => { A.onion = !A.onion; saveCfg(); sync(); refresh(); }, pin: togglePin,
    exportDlg: openAnimExport, getFps: () => A.fps, setFps: v => { A.fps = clamp(+v | 0 || 8, 1, 60); sync(); },
    _encodeGIF: encodeGIF,
  };
})();
