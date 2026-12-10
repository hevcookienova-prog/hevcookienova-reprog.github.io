// KomaPaint - reference windows: floating image viewers that move, resize, pan and zoom independently of the drawing canvas.
// They also pick colours into the paint colour. Loaded after script.js.
(() => {
  'use strict';
  const wins = [];
  const ic = n => `<svg class="ic sm"><use href="#i-${n}"/></svg>`;
  const input = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', multiple: true, hidden: true });
  document.body.appendChild(input);
  const clampN = (v, a, b) => Math.min(b, Math.max(a, v));

  async function addFiles(files) {
    for (const f of files) {
      try { const snap = (await snapshotFiles([f]))[0]; const img = await decodeImage(snap); create(img, f.name); }
      catch (e) { toast('Could not open that reference image'); }
    }
  }
  input.addEventListener('change', () => { const fs = [...input.files]; input.value = ''; addFiles(fs); });

  function create(img0, name) {
    const img = { width: img0.width, height: img0.height };
    const mobile = document.body.classList.contains('mobile-ui');
    const w = Math.min(mobile ? innerWidth * 0.7 : 340, innerWidth - 20), h = Math.min(mobile ? innerHeight * 0.35 : 300, innerHeight - 140);
    const n = wins.length;
    const st = { x: Math.max(8, innerWidth - w - 24 - (n % 5) * 28), y: 110 + (n % 5) * 28, w, h, tx: 0, ty: 0, s: 1, flip: false, op: 1, pick: false };
    const cv0 = document.createElement('canvas'); cv0.width = img.width; cv0.height = img.height;
    cv0.getContext('2d', { willReadFrequently: true }).drawImage(img0, 0, 0);
    if (img0.close) img0.close();
    const el = document.createElement('div');
    el.className = 'rw'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Reference: ' + name);
    el.innerHTML = `<div class="rw-h"><span class="rw-t"></span>
      <button class="rw-b" data-a="pick" title="Pick colour from the image">${ic('eyedrop')}</button>
      <button class="rw-b" data-a="flip" title="Flip horizontally">${ic('fliph')}</button>
      <button class="rw-b" data-a="fit" title="Fit image">${ic('fit')}</button>
      <button class="rw-b" data-a="out" title="Zoom out">${ic('minus')}</button><button class="rw-b" data-a="in" title="Zoom in">${ic('plus')}</button>
      <button class="rw-b" data-a="close" title="Close">${ic('close')}</button></div>
      <div class="rw-v"><div class="rw-i"></div></div>
      <div class="rw-f"><input type="range" min="15" max="100" value="100" title="Opacity" aria-label="Reference opacity"><i class="rw-rs" title="Resize"></i></div>`;
    el.querySelector('.rw-t').textContent = name.replace(/\.[^.]+$/, '');
    const view = el.querySelector('.rw-v'), inner = el.querySelector('.rw-i');
    const url = cv0.toDataURL('image/png');
    inner.style.cssText = `width:${img.width}px;height:${img.height}px;background:url(${url}) 0 0/100% 100% no-repeat`;
    document.body.appendChild(el);
    wins.push(el);
    const apply = () => {
      st.w = clampN(st.w, 180, innerWidth - 8); st.h = clampN(st.h, 130, innerHeight - 8);
      st.x = clampN(st.x, 4 - st.w + 60, innerWidth - 60); st.y = clampN(st.y, 0, innerHeight - 40);
      Object.assign(el.style, { left: st.x + 'px', top: st.y + 'px', width: st.w + 'px', height: st.h + 'px', opacity: st.op });
      inner.style.transform = `translate(${st.tx}px,${st.ty}px) scale(${st.flip ? -st.s : st.s},${st.s})`;
      inner.style.transformOrigin = '0 0';
      el.classList.toggle('picking', st.pick);
    };
    const fit = () => {
      const vw = st.w, vh = st.h - 62; st.s = Math.min(vw / img.width, vh / img.height);
      st.tx = (vw - img.width * st.s * (st.flip ? -1 : 1)) / 2 - (st.flip ? 0 : 0);
      st.tx = st.flip ? (vw + img.width * st.s) / 2 : (vw - img.width * st.s) / 2;
      st.ty = (vh - img.height * st.s) / 2; apply();
    };
    const zoomAt = (f, mx, my) => {                                     // keep the image point under (mx,my) fixed
      const ns = clampN(st.s * f, 0.02, 40), r = ns / st.s;
      st.tx = mx - (mx - st.tx) * r; st.ty = my - (my - st.ty) * r; st.s = ns; apply();
    };
    const front = () => { el.style.zIndex = ++topZ; };
    el.addEventListener('pointerdown', front, true);
    // move the window by its header
    const hd = el.querySelector('.rw-h');
    hd.addEventListener('pointerdown', e => {
      if (e.target.closest('button')) return;
      e.preventDefault(); hd.setPointerCapture(e.pointerId);
      const sx = e.clientX - st.x, sy = e.clientY - st.y;
      const mv = ev => { st.x = ev.clientX - sx; st.y = ev.clientY - sy; apply(); };
      const up = () => { hd.removeEventListener('pointermove', mv); hd.removeEventListener('pointerup', up); hd.removeEventListener('pointercancel', up); };
      hd.addEventListener('pointermove', mv); hd.addEventListener('pointerup', up); hd.addEventListener('pointercancel', up);
    });
    // resize
    const rs = el.querySelector('.rw-rs');
    rs.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation(); rs.setPointerCapture(e.pointerId);
      const sx = e.clientX, sy = e.clientY, w0 = st.w, h0 = st.h;
      const mv = ev => { st.w = w0 + ev.clientX - sx; st.h = h0 + ev.clientY - sy; apply(); };
      const up = () => { rs.removeEventListener('pointermove', mv); rs.removeEventListener('pointerup', up); rs.removeEventListener('pointercancel', up); };
      rs.addEventListener('pointermove', mv); rs.addEventListener('pointerup', up); rs.addEventListener('pointercancel', up);
    });
    // pan / pinch / pick inside the view
    const ptrs = new Map();
    let moved = 0, pinch = null;
    const sample = (cx, cy) => {
      const r = view.getBoundingClientRect(), x = cx - r.left, y = cy - r.top;
      let ix = (x - st.tx) / (st.flip ? -st.s : st.s), iy = (y - st.ty) / st.s;
      ix = Math.floor(ix); iy = Math.floor(iy);
      if (ix < 0 || iy < 0 || ix >= img.width || iy >= img.height) return;
      const d = cv0.getContext('2d').getImageData(ix, iy, 1, 1).data;
      if (d[3] < 8) return;
      const o = rgb2hsv(d[0], d[1], d[2]);
      if (o.s > 0.5 && o.v > 0.5) hsv.h = o.h;
      hsv.s = o.s; hsv.v = o.v; paintColor();
    };
    view.addEventListener('pointerdown', e => {
      view.setPointerCapture(e.pointerId);
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0;
      if (st.pick) sample(e.clientX, e.clientY);
      if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1 }; }
    });
    view.addEventListener('pointermove', e => {
      const p = ptrs.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      if (ptrs.size === 2 && pinch) {
        p.x = e.clientX; p.y = e.clientY;
        const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y) || 1, r = view.getBoundingClientRect();
        zoomAt(d / pinch.d, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top); pinch.d = d; return;
      }
      p.x = e.clientX; p.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
      if (st.pick) { sample(e.clientX, e.clientY); return; }
      st.tx += dx; st.ty += dy; apply();
    });
    const lift = e => { ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null; };
    view.addEventListener('pointerup', lift); view.addEventListener('pointercancel', lift);
    view.addEventListener('wheel', e => { e.preventDefault(); const r = view.getBoundingClientRect(); zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
    view.addEventListener('dblclick', () => fit());
    el.querySelector('input[type=range]').addEventListener('input', e => { st.op = +e.target.value / 100; apply(); });
    el.querySelector('.rw-h').addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      const a = b.dataset.a, r = view.getBoundingClientRect(), cx = r.width / 2, cy = r.height / 2;
      if (a === 'close') { wins.splice(wins.indexOf(el), 1); el.remove(); }
      else if (a === 'fit') fit();
      else if (a === 'in') zoomAt(1.25, cx, cy);
      else if (a === 'out') zoomAt(1 / 1.25, cx, cy);
      else if (a === 'flip') { st.flip = !st.flip; st.tx = (cx * 2) - st.tx; b.classList.toggle('on', st.flip); apply(); }
      else if (a === 'pick') { st.pick = !st.pick; b.classList.toggle('on', st.pick); apply(); }
    });
    front(); fit();
  }
  // images dropped on the window or pasted anywhere (not into a text field) open as references with Shift+drop / the menu
  document.addEventListener('dragover', e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files') && e.shiftKey) e.preventDefault(); });
  document.addEventListener('drop', e => { if (e.shiftKey && e.dataTransfer && e.dataTransfer.files.length) { e.preventDefault(); addFiles([...e.dataTransfer.files].filter(f => f.type.startsWith('image/'))); } });
  const add = () => input.click();
  document.getElementById('refBtn').addEventListener('click', add);
  window.kpRef = { add, count: () => wins.length, addFiles, closeAll: () => { wins.splice(0).forEach(w => w.remove()); } };
})();
