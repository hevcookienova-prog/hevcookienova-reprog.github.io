// KomaPaint - perspective ruler: one-point / two-point guides with draggable vanishing points and optional stroke snapping.
// Guides belong to the document (saved with it). Loaded after script.js.
(() => {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const P = { mode: 'off', hy: 0, v1: { x: 0, y: 0 }, v2: { x: 0, y: 0 }, n: 18, show: true, snap: true, init: false };
  const COL = ['#ff5a7a', '#3aa6ff', '#35c97a'];

  const svg = document.createElementNS(NS, 'svg');
  svg.id = 'perspSvg'; svg.setAttribute('aria-hidden', 'true');
  const gLines = document.createElementNS(NS, 'g'), gHandles = document.createElementNS(NS, 'g');
  svg.append(gLines, gHandles);
  document.body.appendChild(svg);

  const W = () => stroke.width, H = () => stroke.height;
  function defaults() {
    P.hy = Math.round(H() * 0.42);
    P.v1 = { x: P.mode === '1' ? Math.round(W() / 2) : Math.round(-W() * 0.25), y: P.hy };
    P.v2 = { x: Math.round(W() * 1.25), y: P.hy };
    P.init = true;
  }
  docExt.list.push({ key: 'persp',
    get: () => ({ ...P, v1: { ...P.v1 }, v2: { ...P.v2 } }),
    set: v => { if (v && v.mode) Object.assign(P, { mode: 'off', n: 18, show: true, snap: true, init: false }, v, { v1: { ...v.v1 }, v2: { ...v.v2 } }); else { P.mode = 'off'; P.init = false; P.n = 18; P.show = true; P.snap = true; }
                sync(); draw(); } });

  // canvas px -> screen px (inverse of pos())
  function toScreen(x, y) {
    const c = areaCenter(), kx = W() / c.pw, ky = H() / c.ph;
    const lx = (x / kx - c.pw / 2) * cv.z, ly = (y / ky - c.ph / 2) * cv.z, cs = Math.cos(cv.rot), sn = Math.sin(cv.rot);
    return { x: c.x + cv.tx + lx * cs - ly * sn, y: c.y + cv.ty + lx * sn + ly * cs };
  }
  const el = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
  const vps = () => (P.mode === '1' ? [P.v1] : P.mode === '2' ? [P.v1, P.v2] : []);

  let raf = 0;
  function draw() { if (!raf) raf = requestAnimationFrame(render); }
  function render() {
    raf = 0;
    gLines.replaceChildren(); gHandles.replaceChildren();
    const on = P.mode !== 'off' && document.getElementById('launcher').hidden;
    svg.style.display = on ? '' : 'none';
    if (!on) return;
    const c = areaCenter();
    Object.assign(svg.style, { left: c.l + 'px', top: c.t + 'px', width: c.w + 'px', height: c.h + 'px' });
    svg.setAttribute('viewBox', `${c.l} ${c.t} ${c.w} ${c.h}`);
    const L = Math.hypot(c.w, c.h) * 4 + 4000;
    const h1 = toScreen(0, P.hy), h2 = toScreen(W(), P.hy);
    if (P.show) {
      const hd = Math.hypot(h2.x - h1.x, h2.y - h1.y) || 1, ux = (h2.x - h1.x) / hd, uy = (h2.y - h1.y) / hd;
      gLines.appendChild(el('line', { x1: h1.x - ux * L, y1: h1.y - uy * L, x2: h1.x + ux * L, y2: h1.y + uy * L, stroke: COL[2], 'stroke-width': 1.5, 'stroke-dasharray': '8 5', opacity: .85 }));
      vps().forEach((v, i) => {
        const s = toScreen(v.x, v.y), n = P.n;
        for (let k = 0; k < n; k++) {
          const a = (k / n) * Math.PI + cv.rot, dx = Math.cos(a) * L, dy = Math.sin(a) * L;
          gLines.appendChild(el('line', { x1: s.x - dx, y1: s.y - dy, x2: s.x + dx, y2: s.y + dy, stroke: COL[i], 'stroke-width': 1, opacity: .5 }));
        }
      });
    }
    vps().forEach((v, i) => {
      const s = toScreen(v.x, v.y);
      const g = el('g', { class: 'pv-h', transform: `translate(${s.x} ${s.y})` });
      g.append(el('circle', { r: 14, fill: COL[i], 'fill-opacity': .18, stroke: COL[i], 'stroke-width': 2 }), el('circle', { r: 3.5, fill: COL[i] }));
      g.addEventListener('pointerdown', e => startDrag(e, v, g));
      gHandles.appendChild(g);
    });
  }
  function startDrag(e, v, g) {
    e.preventDefault(); e.stopPropagation();
    g.setPointerCapture(e.pointerId);
    const mv = ev => {
      const p = pos({ clientX: ev.clientX - touchOff.x, clientY: ev.clientY - touchOff.y });
      v.x = Math.round(p.x); v.y = P.hy = Math.round(p.y);
      if (P.mode === '2') { P.v1.y = P.v2.y = P.hy; } else P.v1.y = P.hy;
      draw();
    };
    const up = () => { g.removeEventListener('pointermove', mv); g.removeEventListener('pointerup', up); g.removeEventListener('pointercancel', up); markDirty(); };
    g.addEventListener('pointermove', mv); g.addEventListener('pointerup', up); g.addEventListener('pointercancel', up);
  }
  window.addEventListener('kp-view', draw);
  window.addEventListener('resize', draw);
  new MutationObserver(draw).observe(document.getElementById('launcher'), { attributes: true, attributeFilter: ['hidden'] });

  // ---- snapping: the stroke locks to the guide closest to the direction of its first movement ----
  function snap(p, c) {
    if (P.mode === 'off' || !P.snap || !c || c.erase === undefined) return p;
    const s = c.sn || (c.sn = { line: null });
    const p0 = c.p0, k = W() / areaCenter().pw / cv.z, dx = p.x - p0.x, dy = p.y - p0.y, d = Math.hypot(dx, dy);
    if (!s.line) {
      if (d < 7 * k) return p0;                                   // wait for a clear direction
      const cand = [{ x: 0, y: 1 }, { x: 1, y: 0 }];             // vertical, horizontal
      if (P.mode === '2') cand.pop();                             // two-point: horizontals are not guides
      vps().forEach(v => { const l = Math.hypot(v.x - p0.x, v.y - p0.y); if (l > 1e-6) cand.push({ x: (v.x - p0.x) / l, y: (v.y - p0.y) / l }); });
      let best = null, bs = 9;
      cand.forEach(u => { const cr = Math.abs(u.x * dy - u.y * dx) / d; if (cr < bs) { bs = cr; best = u; } });
      s.line = best;
    }
    const t = dx * s.line.x + dy * s.line.y;
    return { x: p0.x + s.line.x * t, y: p0.y + s.line.y * t };
  }

  // ---- panel ----
  const panel = document.createElement('div');
  panel.id = 'perspPanel'; panel.className = 'kp-float'; panel.hidden = true;
  panel.innerHTML = `<div class="kf-h"><b>Perspective ruler</b><button class="kf-x" aria-label="Close">${'<svg class="ic sm"><use href="#i-close"/></svg>'}</button></div>
    <div class="kf-seg"><button data-m="off">Off</button><button data-m="1">1-point</button><button data-m="2">2-point</button></div>
    <label class="kf-row"><input type="checkbox" id="pgShow"> Show guides</label>
    <label class="kf-row"><input type="checkbox" id="pgSnap"> Snap strokes to guides</label>
    <label class="kf-row">Lines <input type="range" id="pgN" min="4" max="60" step="1"><b id="pgNv"></b></label>
    <div class="kf-btns"><button id="pgReset" class="btn">Reset guides</button></div>
    <p class="kf-tip">Drag the round handles to move the vanishing points. With snapping on, start a stroke and it locks to the guide closest to your first movement.</p>`;
  document.body.appendChild(panel);
  const $ = s => panel.querySelector(s);
  function sync() {
    panel.querySelectorAll('.kf-seg button').forEach(b => b.classList.toggle('on', b.dataset.m === P.mode));
    $('#pgShow').checked = P.show; $('#pgSnap').checked = P.snap; $('#pgN').value = P.n; $('#pgNv').textContent = P.n;
    const b = document.getElementById('perspBtn'); if (b) b.classList.toggle('active', P.mode !== 'off');
  }
  panel.querySelectorAll('.kf-seg button').forEach(b => b.addEventListener('click', () => {
    const was = P.mode; P.mode = b.dataset.m;
    if (P.mode !== 'off' && !P.init) defaults();
    if (P.mode === '1' && was !== '1' && (P.v1.x < 0 || P.v1.x > W())) P.v1.x = Math.round(W() / 2);
    if (P.mode === '2' && was !== '2' && P.v2.x <= P.v1.x) { P.v1.x = Math.round(-W() * 0.25); P.v2.x = Math.round(W() * 1.25); }
    if (P.mode !== 'off') P.v1.y = P.v2.y = P.hy;
    sync(); draw(); markDirty();
  }));
  $('#pgShow').addEventListener('change', e => { P.show = e.target.checked; draw(); markDirty(); });
  $('#pgSnap').addEventListener('change', e => { P.snap = e.target.checked; markDirty(); });
  $('#pgN').addEventListener('input', e => { P.n = +e.target.value; $('#pgNv').textContent = P.n; draw(); });
  $('#pgN').addEventListener('change', () => markDirty());
  $('#pgReset').addEventListener('click', () => { const m = P.mode; defaults(); P.mode = m; sync(); draw(); markDirty(); });
  $('.kf-x').addEventListener('click', () => { panel.hidden = true; });
  const openPanel = () => { if (P.mode === 'off') { P.mode = '1'; if (!P.init) defaults(); markDirty(); } panel.hidden = false; panel.style.zIndex = ++topZ; sync(); draw(); };
  const toggle = () => { if (panel.hidden) openPanel(); else panel.hidden = true; };
  document.getElementById('perspBtn').addEventListener('click', toggle);
  sync();
  window.kpPersp = { toggle, open: openPanel, isOn: () => P.mode !== 'off', snap, snapping: () => P.mode !== 'off' && P.snap, state: P };
})();
