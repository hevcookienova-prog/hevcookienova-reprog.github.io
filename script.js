// Theme switch
const root = document.documentElement;
const toggle = document.getElementById('themeToggle');
try {
  const saved = localStorage.getItem('csp-theme');
  if (saved) root.dataset.theme = saved;
} catch (e) {}
toggle.addEventListener('click', () => {
  const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
  root.dataset.theme = next;
  try { localStorage.setItem('csp-theme', next); } catch (e) {}
  if (typeof renderAllPreviews === 'function') renderAllPreviews();
});

// Panels: drag, minimize, collapse to icon strip, dock back
const dock = document.querySelector('.dock');
const toolbox = document.querySelector('.toolbox');
const iconbar = document.getElementById('iconbar');
const panels = [...document.querySelectorAll('.panel')];
let topZ = 50;

const updateDock = () => dock.classList.toggle('empty', !dock.querySelector('.panel:not(.iconified)'));
const updateIconbar = () => iconbar.classList.toggle('has-icons', iconbar.children.length > 0);

function iconify(panel) {
  panel.classList.add('iconified');
  if (!panel._icon) {
    const b = document.createElement('button');
    b.className = 'tool';
    b.title = panel.dataset.title;
    b.innerHTML = `<svg class="ic"><use href="#i-${panel.dataset.icon}"/></svg>`;
    b.addEventListener('click', () => toggleFromIcon(panel));
    panel._icon = b;
    iconbar.appendChild(b);
  }
  panel._icon.classList.remove('open');
  updateIconbar();
}

function toggleFromIcon(panel) {
  const btn = panel._icon;
  if (panel.classList.contains('iconified')) {
    if (!panel.classList.contains('floating')) {
      panel.classList.add('floating');
      panel.style.width = Math.min(260, window.innerWidth - 60) + 'px';
      document.body.appendChild(panel);
      updateDock();
    }
    panel.classList.remove('iconified', 'min');
    panel.style.zIndex = ++topZ;
    placePanel(panel, btn);
    btn.classList.add('open');
  } else {
    iconify(panel);
  }
}

// FIX (misrender): floating panels used to open at the height of their toolbar icon (bottom of the screen), all at the same spot,
// measured before their content had laid out - so they piled on top of each other and ran off the bottom edge (the Layer panel's
// "new layer" buttons ended up outside the window). Now a panel opens beside the toolbox in the first free slot, is kept
// inside the window, shrinks (its inner list scrolls) when there is not enough height, and is re-fitted when its content or the window changes.
const floatTop = () => { const w = document.querySelector('.workspace'); return w ? Math.max(0, w.getBoundingClientRect().top) : 0; };
const openFloaters = except => panels.filter(p => p !== except && p.classList.contains('floating') && !p.classList.contains('iconified'));
function fitPanel(panel) {
  if (document.body.classList.contains('mobile-ui') && panel.classList.contains('m-open')) return;
  const top0 = floatTop() + 6, vh = window.innerHeight, vw = window.innerWidth;
  panel.style.maxHeight = Math.max(160, vh - top0 - 8) + 'px';
  const h = panel.offsetHeight, w = panel.offsetWidth;                  // offset sizes ignore the pop-in animation's scale
  const rt = parseFloat(panel.style.top) || 0, rl = parseFloat(panel.style.left) || 0;
  const top = Math.min(Math.max(top0, rt), Math.max(top0, vh - h - 8));
  const left = Math.min(Math.max(8 - w + 60, rl), vw - 60);
  if (Math.abs(top - rt) > 0.5) panel.style.top = top + 'px';
  if (Math.abs(left - rl) > 0.5) panel.style.left = left + 'px';
}
function placePanel(panel, btn) {
  if (document.body.classList.contains('mobile-ui')) return;
  const bar = toolbox.getBoundingClientRect(), top0 = floatTop() + 6, vh = window.innerHeight;
  const x = bar.right + 8;
  panel.style.left = x + 'px';
  panel.style.top = top0 + 'px';
  panel.style.maxHeight = Math.max(160, vh - top0 - 8) + 'px';
  const h = panel.offsetHeight, w = panel.offsetWidth;
  const others = openFloaters(panel).map(p => ({ top: parseFloat(p.style.top) || 0, bottom: (parseFloat(p.style.top) || 0) + p.offsetHeight, left: parseFloat(p.style.left) || 0, right: (parseFloat(p.style.left) || 0) + p.offsetWidth })).filter(r => r.left < x + w && r.right > x);
  const free = y => others.every(r => y + h <= r.top - 4 || y >= r.bottom + 4);
  const want = btn ? Math.min(btn.getBoundingClientRect().top, vh - h - 8) : top0;
  let y = null;
  const cand = [want, top0, ...others.map(r => r.bottom + 6), ...others.map(r => r.top - h - 6)];       // the icon's own height first, then the free gaps
  for (const c of cand) { const cy = Math.max(top0, Math.min(c, vh - h - 8)); if (free(cy)) { y = cy; break; } }
  if (y === null) { const n = others.length; panel.style.left = x + (n % 6) * 26 + 'px'; y = Math.min(top0 + (n % 6) * 26, Math.max(top0, vh - h - 8)); }   // nothing free: fan out like cards
  panel.style.top = y + 'px';
  if (!panel._ro && window.ResizeObserver) { panel._ro = new ResizeObserver(() => { if (panel.classList.contains('floating') && !panel.classList.contains('iconified') && !panel.classList.contains('dragging')) fitPanel(panel); }); panel._ro.observe(panel); }
  requestAnimationFrame(() => fitPanel(panel));
}
window.addEventListener('resize', () => panels.forEach(p => { if (p.classList.contains('floating') && !p.classList.contains('iconified')) fitPanel(p); }));

panels.forEach(panel => {
  const header = panel.querySelector('header');
  const minBtn = panel.querySelector('.pmin');
  let drag = null;

  minBtn.addEventListener('click', e => {
    e.stopPropagation();
    iconify(panel);
  });

  header.addEventListener('pointerdown', e => {
    if (e.target.closest('button')) return;
    const r = panel.getBoundingClientRect();
    drag = { dx: e.clientX - r.left, dy: e.clientY - r.top, w: r.width, moved: false, sx: e.clientX, sy: e.clientY };
    header.setPointerCapture(e.pointerId);
  });

  header.addEventListener('pointermove', e => {
    if (!drag) return;
    if (!drag.moved) {
      if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 4) return;
      drag.moved = true;
      const r = panel.getBoundingClientRect();
      panel.classList.add('floating', 'dragging');
      panel.style.width = drag.w + 'px';
      panel.style.left = r.left + 'px';
      panel.style.top = r.top + 'px';
      document.body.appendChild(panel);
      panel.style.zIndex = ++topZ;
      updateDock();
    }
    const x = Math.min(Math.max(e.clientX - drag.dx, 60 - drag.w), window.innerWidth - 60);
    const y = Math.min(Math.max(e.clientY - drag.dy, 0), window.innerHeight - 30);
    panel.style.left = x + 'px';
    panel.style.top = y + 'px';
  });

  const end = e => {
    if (!drag) return;
    drag = null;
    panel.classList.remove('dragging');
    if (header.hasPointerCapture(e.pointerId)) header.releasePointerCapture(e.pointerId);
  };
  header.addEventListener('pointerup', end);
  header.addEventListener('pointercancel', end);

  header.addEventListener('dblclick', e => {
    if (e.target.closest('button') || !panel.classList.contains('floating')) return;
    if (panel._icon) { panel._icon.remove(); panel._icon = null; updateIconbar(); }
    panel.classList.remove('floating', 'iconified');
    panel.style.cssText = '';
    dock.appendChild(panel);
    updateDock();
  });
});
updateDock();

// ================= Tools & brushes =================
const toolBtns = [...document.querySelectorAll('.toolscroll > .tool:not(.action)')];
const optTitle = document.querySelector('.opt-title');
const area = document.querySelector('.canvas-area');

// ---- Brush catalog: every brush is plain data, the engine below reads these fields ----
//  mode 'ink'   = smooth variable-width line (pens, markers)
//  mode 'stamp' = a tip is stamped along the path. style: round | chisel | grain | bristle | spray | splat | water | image
//  sizeMul   size relative to the Brush size slider        press   how much pen pressure / speed changes the width (0-1)
//  alpha     whole-stroke opacity (a stroke never darkens itself)      flow  opacity of each stamp (builds up inside a stroke)
//  spacing   gap between stamps as a fraction of the width  hard    edge hardness 0-1         round   tip squash 0.05-1
//  angle     fixed tip angle in degrees (omit = follow the stroke)     perp    long side of the tip across the stroke
//  count     bristles / spray dots / splats per stamp               jSize / jPos / jAngle   random size, position, angle
//  dots, dsize, dmin, amin, fall   grain tuning (dot count, dot size, min dot size, min dot opacity, edge falloff)
const BRUSH_GROUPS = ['Pen', 'Pencil', 'Marker', 'Brush', 'Airbrush', 'Screentone'];
const BRUSH_DEFS = [
  // ---- Pen: nib pens ----
  { id: 'gpen',     group: 'Pen', name: 'G-Pen',           desc: 'Classic manga nib. Pressure makes the line thick and thin.', mode: 'ink', sizeMul: 1,   press: 0.75, alpha: 1 },
  { id: 'maru',     group: 'Pen', name: 'Maru Pen',        desc: 'Round, thin and even. Good for fine detail and hatching.',    mode: 'ink', sizeMul: 0.7, press: 0.5,  alpha: 1 },
  { id: 'mapping',  group: 'Pen', name: 'Mapping Pen',     desc: 'Very fine, constant-width technical line.',                   mode: 'ink', sizeMul: 0.4, press: 0,    alpha: 1 },
  { id: 'turnip',   group: 'Pen', name: 'Turnip Pen',      desc: 'Strong taper: a hairline when light, bold when pressed.',     mode: 'ink', sizeMul: 1.2, press: 0.95, alpha: 1 },
  { id: 'callig',   group: 'Pen', name: 'Calligraphy Nib', desc: 'Angled flat nib. Thick across, thin along the angle.',        mode: 'stamp', style: 'chisel', shape: 'ellipse', angle: 38, round: 0.16, sizeMul: 1.5, press: 0.25, alpha: 1, flow: 1, spacing: 0.06 },
  { id: 'brushpen', group: 'Pen', name: 'Brush Pen',       desc: 'Soft pointed tip with a very wide pressure range.',           mode: 'ink', sizeMul: 1.7, press: 0.98, alpha: 1 },
  // ---- Pencil ----
  { id: 'pencil',   group: 'Pencil', name: 'Pencil',            desc: 'Everyday HB graphite with paper grain.',            mode: 'stamp', style: 'grain', sizeMul: 1.3, press: 0.6, alpha: 1 },
  { id: 'soft4b',   group: 'Pencil', name: '4B Soft Pencil',    desc: 'Wide, dark and smudgy shading pencil.',             mode: 'stamp', style: 'grain', sizeMul: 2,   press: 0.7, alpha: 0.9, dots: 2.4, dsize: 0.1, amin: 0.12, fall: 0.6, flow: 0.8 },
  { id: 'mech',     group: 'Pencil', name: 'Mechanical Pencil', desc: 'Hard, thin lead for sketch lines.',                 mode: 'stamp', style: 'grain', sizeMul: 0.55, press: 0.3, alpha: 0.95, dots: 2.2, dsize: 0.22, dmin: 1, amin: 0.5, spacing: 0.15 },
  { id: 'colored',  group: 'Pencil', name: 'Colored Pencil',    desc: 'Waxy, slightly see-through, builds up in layers.',  mode: 'stamp', style: 'grain', sizeMul: 1.2, press: 0.55, alpha: 0.85, dots: 1.9, dsize: 0.12, amin: 0.3, spacing: 0.14 },
  { id: 'charcoal', group: 'Pencil', name: 'Charcoal',          desc: 'Coarse, broken texture for rough tonal work.',      mode: 'stamp', style: 'grain', sizeMul: 2.4, press: 0.5, alpha: 0.9, dots: 3, dsize: 0.2, dmin: 2, amin: 0.08, spacing: 0.12, fall: 0.8 },
  // ---- Marker ----
  { id: 'marker',   group: 'Marker', name: 'Marker',          desc: 'Round, even ink. Strokes never darken where they overlap.', mode: 'ink', sizeMul: 1.5, press: 0, alpha: 0.85 },
  { id: 'chisel',   group: 'Marker', name: 'Chisel Marker',   desc: 'Flat chisel tip held at an angle.',                         mode: 'stamp', style: 'chisel', angle: 32, round: 0.28, sizeMul: 2.2, press: 0, alpha: 0.92, flow: 1, spacing: 0.08 },
  { id: 'highlight', group: 'Marker', name: 'Highlighter',    desc: 'Wide translucent band for highlighting.',                   mode: 'stamp', style: 'chisel', angle: 0, round: 0.32, sizeMul: 3.2, press: 0, alpha: 0.4, flow: 1, spacing: 0.08 },
  { id: 'felt',     group: 'Marker', name: 'Felt Pen',        desc: 'Soft felt tip, semi-transparent.',                          mode: 'ink', sizeMul: 2, press: 0.3, alpha: 0.55 },
  { id: 'alcohol',  group: 'Marker', name: 'Alcohol Marker',  desc: 'Slightly soft edge, bright and saturated.',                 mode: 'stamp', style: 'round', hard: 0.82, sizeMul: 2.1, press: 0.15, alpha: 0.78, flow: 1, spacing: 0.09 },
  // ---- Brush: paint ----
  { id: 'round',    group: 'Brush', name: 'Round Brush', desc: 'Bristle brush with visible hair streaks.',      mode: 'stamp', style: 'bristle', count: 16, round: 1,    sizeMul: 2.5, press: 0.6, alpha: 1, flow: 0.92, spacing: 0.1 },
  { id: 'flat',     group: 'Brush', name: 'Flat Brush',  desc: 'Wide flat bristles that follow the stroke.',    mode: 'stamp', style: 'bristle', count: 20, round: 0.3, perp: true, sizeMul: 3, press: 0.3, alpha: 1, flow: 0.95, spacing: 0.1 },
  { id: 'oil',      group: 'Brush', name: 'Oil Paint',   desc: 'Thick, streaky paint with many bristles.',      mode: 'stamp', style: 'bristle', count: 30, round: 1,    sizeMul: 3.2, press: 0.4, alpha: 1, flow: 1, spacing: 0.08, jPos: 0.02 },
  { id: 'water',    group: 'Brush', name: 'Watercolor',  desc: 'Transparent wash with a darker pooled edge.',   mode: 'stamp', style: 'water', sizeMul: 3, press: 0.5, alpha: 0.75, flow: 0.4, spacing: 0.08 },
  // ---- Airbrush ----
  { id: 'airbrush', group: 'Airbrush', name: 'Soft Airbrush', desc: 'Smooth, feathered spray for gradients.',    mode: 'stamp', style: 'round', hard: 0, sizeMul: 3, press: 0.5, alpha: 1, flow: 0.16, spacing: 0.12 },
  { id: 'hardair',  group: 'Airbrush', name: 'Hard Airbrush', desc: 'Airbrush with a firmer edge.',               mode: 'stamp', style: 'round', hard: 0.6, sizeMul: 2.5, press: 0.5, alpha: 1, flow: 0.22, spacing: 0.1 },
  { id: 'spray',    group: 'Airbrush', name: 'Spray',         desc: 'Fine grainy spray paint dots.',              mode: 'stamp', style: 'spray', count: 46, sizeMul: 3.4, press: 0.4, alpha: 1, flow: 0.85, spacing: 0.2 },
  { id: 'splatter', group: 'Airbrush', name: 'Splatter',      desc: 'Random droplets of different sizes.',        mode: 'stamp', style: 'splat', count: 6, sizeMul: 3, press: 0.3, alpha: 1, flow: 1, spacing: 1.1 },
  // ---- Screentone (v1.8.0): a dot grid locked to the canvas. pitch = dot spacing in px at 150 dpi, tangle = grid angle, tone = default darkness (0-1) ----
  { id: 'tone1', group: 'Screentone', name: 'L1 · Fine / Light',        desc: 'Fine, light tone for soft shading and skin. Dots stay on the canvas grid, so overlapping strokes never blob.', mode: 'stamp', style: 'tone', sizeMul: 4, press: 0, alpha: 1, spacing: 0.15, pitch: 4,  tangle: 45, tone: 0.22 },
  { id: 'tone2', group: 'Screentone', name: 'L2 · Medium',              desc: 'The everyday 45° tone for mid-tone areas and clothing.',                                                       mode: 'stamp', style: 'tone', sizeMul: 4, press: 0, alpha: 1, spacing: 0.15, pitch: 6,  tangle: 45, tone: 0.42 },
  { id: 'tone3', group: 'Screentone', name: 'L3 · Heavy shadow',        desc: 'Tight, dense dots for deep shadow. Dots nearly touch.',                                                        mode: 'stamp', style: 'tone', sizeMul: 4, press: 0, alpha: 1, spacing: 0.15, pitch: 6,  tangle: 45, tone: 0.78 },
  { id: 'tone4', group: 'Screentone', name: 'L4 · Coarse / Stylized',   desc: 'Big, bold dots at a 15° angle for retro and pop-art looks.',                                                   mode: 'stamp', style: 'tone', sizeMul: 4, press: 0, alpha: 1, spacing: 0.15, pitch: 14, tangle: 15, tone: 0.5 },
];
const BRUSH_STYLES = new Set(['round', 'chisel', 'grain', 'bristle', 'spray', 'splat', 'water', 'image']);
const BRUSHES = BRUSH_DEFS.slice();                       // the live catalog (built-ins first, then imported brushes)
const ERASER = { mode: 'ink', sizeMul: 1, press: 0.75, alpha: 1 };
const TOOL_BRUSH = { Pen: 'gpen', Pencil: 'pencil', Marker: 'marker', Brush: 'round', Airbrush: 'airbrush', Screentone: 'tone2' };   // first brush of each tool
const DRAW_TOOLS = new Set(Object.keys(TOOL_BRUSH));
const groupBrush = {};                                    // last brush used in each tool
let activeBrush = BRUSHES.find(d => d.id === TOOL_BRUSH.Pen);
let tool = 'Pen';

const tmpCtx = document.createElement('canvas').getContext('2d');
function toRGB(str) {
  tmpCtx.fillStyle = '#000';
  tmpCtx.fillStyle = str.trim();
  const h = tmpCtx.fillStyle;
  if (h[0] === '#') return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  return (h.match(/\d+/g) || [0, 0, 0]).slice(0, 3).map(Number);
}

// --- brush drawing primitives (shared by the canvas, the previews and the catalog test pad) ---
const TAU = Math.PI * 2;
// rnd: plain Math.random, except while a stroke is being drawn: then it is seeded, so the stroke can be replayed
// identically (the flick taper redraws the end of the stroke without changing the grain / spray texture before it)
let _seed = 0, _seeded = false;
function rnd() {
  if (!_seeded) return Math.random();
  _seed = (_seed + 0x6D2B79F5) | 0;
  let t = Math.imul(_seed ^ (_seed >>> 15), 1 | _seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function newStroke(def, toneV) {                          // per-stroke state: smoothed direction + fixed bristles (so streaks run along the stroke)
  const st = { ang: 0, has: false, bris: null };
  if (def.style === 'tone') {                             // Screentone: darkness for this stroke, and the grid cells it has already inked
    st.toneV = toneV != null ? toneV : (def.tone == null ? 0.4 : def.tone);
    st.cells = new Set(); st.pscale = 1;
  }
  if (def.style === 'bristle') {
    st.bris = Array.from({ length: def.count || 14 }, () => {
      const a = rnd() * TAU, d = Math.sqrt(rnd());
      return { ox: Math.cos(a) * d, oy: Math.sin(a) * d, a: 0.45 + rnd() * 0.55, s: 0.7 + rnd() * 0.7 };
    });
  }
  return st;
}
function tintedTip(def, col) {                            // imported image tips: white mask recoloured with the paint colour
  if (!def._mask) return null;
  const key = col.join(',');
  if (def._tk !== key) {
    const c = def._tc || (def._tc = document.createElement('canvas'));
    c.width = def._mask.width; c.height = def._mask.height;
    const x = c.getContext('2d');
    x.globalCompositeOperation = 'source-over';
    x.clearRect(0, 0, c.width, c.height);
    x.drawImage(def._mask, 0, 0);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = `rgb(${col})`; x.fillRect(0, 0, c.width, c.height);
    def._tk = key;
  }
  return def._tc;
}
function stampAt(ctx, def, col, x, y, w, ang, st) {
  if (def.jSize) w *= 1 - rnd() * def.jSize;
  if (def.jPos) { const a = rnd() * TAU, d = rnd() * def.jPos * w; x += Math.cos(a) * d; y += Math.sin(a) * d; }
  const r = w / 2, fl = def.flow == null ? 1 : def.flow;
  let A = def.angle == null ? (ang || 0) : def.angle * Math.PI / 180;
  if (def.perp && def.angle == null) A += Math.PI / 2;
  if (def.jAngle) A += (rnd() - 0.5) * def.jAngle;
  const rd = def.round || 1;
  switch (def.style) {
    case 'chisel': {
      ctx.save(); ctx.translate(x, y); ctx.rotate(A);
      ctx.globalAlpha = fl; ctx.fillStyle = `rgb(${col})`;
      if (def.shape === 'ellipse') { ctx.beginPath(); ctx.ellipse(0, 0, r, Math.max(0.4, r * rd), 0, 0, TAU); ctx.fill(); }
      else ctx.fillRect(-r, -r * rd, w, Math.max(1, w * rd));
      ctx.restore();
      break;
    }
    case 'round': case 'water': {
      const hard = def.style === 'water' ? 0 : (def.hard == null ? 0 : def.hard);
      ctx.save(); ctx.translate(x, y);
      if (rd !== 1) { ctx.rotate(A); ctx.scale(1, rd); }
      if (def.style === 'water') {                        // pooled edge: a bit denser near the rim
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
        g.addColorStop(0, `rgba(${col},${fl * 0.55})`); g.addColorStop(0.7, `rgba(${col},${fl * 0.75})`);
        g.addColorStop(0.92, `rgba(${col},${fl})`); g.addColorStop(1, `rgba(${col},0)`);
        ctx.fillStyle = g;
      } else if (hard >= 0.98) ctx.fillStyle = `rgba(${col},${fl})`;
      else {
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
        g.addColorStop(0, `rgba(${col},${fl})`); g.addColorStop(hard, `rgba(${col},${fl})`); g.addColorStop(1, `rgba(${col},0)`);
        ctx.fillStyle = g;
      }
      ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
      ctx.restore();
      break;
    }
    case 'grain': {
      ctx.fillStyle = `rgb(${col})`;
      const n = Math.max(3, Math.round(r * (def.dots || 1.2))), d = Math.max(def.dmin || 1.5, r * (def.dsize || 0.14));
      const amin = def.amin == null ? 0.35 : def.amin, fall = def.fall || 0.5;
      for (let i = 0; i < n; i++) {
        const a = rnd() * TAU, dist = Math.pow(rnd(), fall) * r;
        ctx.globalAlpha = (amin + rnd() * (1 - amin)) * fl;
        ctx.fillRect(x + Math.cos(a) * dist, y + Math.sin(a) * dist, d, d);
      }
      ctx.globalAlpha = 1;
      break;
    }
    case 'bristle': {
      const bs = st && st.bris; if (!bs) break;
      const cs = Math.cos(A), sn = Math.sin(A), br = Math.max(0.7, w / bs.length * 1.7);
      ctx.fillStyle = `rgb(${col})`;
      for (const b of bs) {
        const lx = b.ox * r, ly = b.oy * r * rd;
        ctx.globalAlpha = b.a * fl;
        ctx.beginPath(); ctx.arc(x + lx * cs - ly * sn, y + lx * sn + ly * cs, br * b.s, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
      break;
    }
    case 'tone': {                                        // Screentone: dots sit on a grid fixed to the CANVAS, not to the brush
      if (!st) break;
      const dpiK = (typeof docDpi === 'number' && docDpi > 0 ? docDpi : 150) / 150;     // same print density at any document dpi
      const pitch = Math.max(2, Math.min(80, (def.pitch || 6) * dpiK * (st.pscale || 1)));
      const th = (def.tangle == null ? 45 : def.tangle) * Math.PI / 180, cs = Math.cos(th), sn = Math.sin(th);
      const c = Math.max(0, Math.min(1, st.toneV)); if (c <= 0) break;
      // dot radius from the ink coverage: a circle in one grid cell, growing until neighbours touch (c = pi/4), then to full cover
      const dr = c <= Math.PI / 4 ? pitch * Math.sqrt(c / Math.PI)
        : pitch * (0.5 + (Math.SQRT1_2 - 0.5) * (c - Math.PI / 4) / (1 - Math.PI / 4));
      const rad = Math.max(0.45, dr), R = r / pitch;
      const i0 = (x * cs + y * sn) / pitch, j0 = (-x * sn + y * cs) / pitch;            // this stamp's place on the grid
      ctx.fillStyle = `rgb(${col})`; ctx.globalAlpha = 1;
      ctx.beginPath();
      let any = false;
      for (let i = Math.ceil(i0 - R); i <= Math.floor(i0 + R); i++) {
        for (let j = Math.ceil(j0 - R); j <= Math.floor(j0 + R); j++) {
          if ((i - i0) * (i - i0) + (j - j0) * (j - j0) > R * R) continue;
          const key = (i + 40000) * 100000 + (j + 40000);                                // each grid cell is inked once per stroke
          if (st.cells.has(key)) continue;
          st.cells.add(key);
          const dx = pitch * (i * cs - j * sn), dy = pitch * (i * sn + j * cs);
          ctx.moveTo(dx + rad, dy); ctx.arc(dx, dy, rad, 0, TAU); any = true;
        }
      }
      if (any) ctx.fill();
      break;
    }
    case 'spray': {
      ctx.fillStyle = `rgb(${col})`;
      const n = Math.min(80, def.count || 40), d = Math.max(1, r * 0.045);
      for (let i = 0; i < n; i++) {
        const a = rnd() * TAU, dist = Math.pow(rnd(), 0.8) * r;
        ctx.globalAlpha = (0.4 + rnd() * 0.6) * fl;
        ctx.fillRect(x + Math.cos(a) * dist, y + Math.sin(a) * dist, d, d);
      }
      ctx.globalAlpha = 1;
      break;
    }
    case 'splat': {
      ctx.fillStyle = `rgb(${col})`;
      const n = def.count || 5;
      for (let i = 0; i < n; i++) {
        const a = rnd() * TAU, dist = Math.pow(rnd(), 0.6) * r * 1.1, rad = Math.max(0.8, r * (0.03 + Math.pow(rnd(), 3) * 0.3));
        ctx.globalAlpha = (0.7 + rnd() * 0.3) * fl;
        ctx.beginPath(); ctx.arc(x + Math.cos(a) * dist, y + Math.sin(a) * dist, rad, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
      break;
    }
    case 'image': {
      const tc = tintedTip(def, col); if (!tc) break;
      ctx.save(); ctx.translate(x, y); ctx.rotate(A); ctx.globalAlpha = fl;
      ctx.drawImage(tc, -r, -r * (tc.height / tc.width), w, w * (tc.height / tc.width));
      ctx.restore();
      break;
    }
  }
}
function dot(ctx, def, col, p, w, st) {
  if (def.mode === 'ink') { ctx.beginPath(); ctx.arc(p.x, p.y, w / 2, 0, TAU); ctx.fill(); }
  else stampAt(ctx, def, col, p.x, p.y, w, st ? st.ang : 0, st);
}
function segment(ctx, def, col, prevMid, prevPt, s, m, w, st, w0) {
  if (w0 == null) w0 = w;
  if (def.mode === 'ink') {
    if (Math.abs(w - w0) < 0.12 || ctx.globalAlpha < 1) {   // constant width (or a see-through eraser, which must not double up)
      ctx.lineWidth = (w + w0) / 2;
      ctx.beginPath();
      ctx.moveTo(prevMid.x, prevMid.y);
      ctx.quadraticCurveTo(prevPt.x, prevPt.y, m.x, m.y);
      ctx.stroke();
      return;
    }
    // tapering piece: walk the curve in short steps and ease the width from w0 to w, so no steps show in the line
    const len = Math.hypot(prevPt.x - prevMid.x, prevPt.y - prevMid.y) + Math.hypot(m.x - prevPt.x, m.y - prevPt.y);
    const n = Math.max(2, Math.min(28, Math.ceil(len / Math.max(1.2, Math.min(w, w0) * 0.35))));
    let px = prevMid.x, py = prevMid.y;
    for (let i = 1; i <= n; i++) {
      const t = i / n, u = 1 - t;
      const x = u * u * prevMid.x + 2 * u * t * prevPt.x + t * t * m.x, y = u * u * prevMid.y + 2 * u * t * prevPt.y + t * t * m.y;
      ctx.lineWidth = Math.max(0.3, w0 + (w - w0) * (i - 0.5) / n);
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(x, y); ctx.stroke();
      px = x; py = y;
    }
  } else {
    const dx = s.x - prevPt.x, dy = s.y - prevPt.y, d = Math.hypot(dx, dy);
    if (st && d > 0.3) {                                  // smoothed stroke direction for angled tips
      const a = Math.atan2(dy, dx);
      if (!st.has) { st.ang = a; st.has = true; }
      else st.ang += Math.atan2(Math.sin(a - st.ang), Math.cos(a - st.ang)) * 0.35;
    }
    const sp = Math.max(1, Math.min(w, w0) * (def.spacing || (def.style === 'round' ? 0.12 : 0.2)));
    const n = Math.max(1, Math.ceil(d / sp));
    for (let i = 1; i <= n; i++)
      stampAt(ctx, def, col, prevPt.x + dx * i / n, prevPt.y + dy * i / n, w0 + (w - w0) * i / n, st ? st.ang : 0, st);
  }
}

// --- brush previews (Sub Tool list and the catalog) ---
function renderPreview(cv, def, colOverride) {
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.lineCap = ctx.lineJoin = 'round';
  const col = colOverride || toRGB(getComputedStyle(document.documentElement).getPropertyValue('--text'));
  ctx.strokeStyle = ctx.fillStyle = `rgb(${col})`;
  cv.style.opacity = def.alpha;
  const W = cv.width, H = cv.height, N = 60, base = Math.min(H * 0.34, 14 * def.sizeMul);
  const at = t => ({ x: 40 + t * (W - 80), y: H * 0.56 + Math.sin(t * Math.PI * 2) * H * 0.2 });
  const st = newStroke(def);
  if (st.cells) st.pscale = 0.4;                          // tone previews are tiny, so use a finer grid to show several dots
  let pt = at(0), mid = pt;
  dot(ctx, def, col, pt, base * (1 - def.press), st);
  for (let i = 1; i <= N; i++) {
    const t = i / N, s = at(t);
    const m = { x: (pt.x + s.x) / 2, y: (pt.y + s.y) / 2 };
    const pf = Math.pow(Math.sin(Math.PI * t), 0.6);
    segment(ctx, def, col, mid, pt, s, m, Math.max(1, base * ((1 - def.press) + def.press * pf)), st);
    pt = s; mid = m;
  }
}
function renderAllPreviews() { if (window.mpBrushUI) mpBrushUI.renderPreviews(); }
function markBrush() { if (window.mpBrushUI) mpBrushUI.sync(); }
var prefsReady = false;                                   // per-brush settings are switched on once the sliders exist
function updateTitle() {
  optTitle.textContent = tool === 'Eraser' ? 'Eraser · Hard' : tool === 'Fill' ? 'Fill · Bucket' : DRAW_TOOLS.has(tool) ? `${tool} · ${activeBrush.name}` : tool;
  if (prefsReady) syncBrushPrefs();
}
function setTool(name, resetBrush = true) {
  tool = name;
  toolBtns.forEach(b => b.classList.toggle('active', b.title === name));
  if (resetBrush && TOOL_BRUSH[name]) activeBrush = groupBrush[name] || BRUSHES.find(d => d.id === TOOL_BRUSH[name]);
  markBrush(); updateTitle();
  document.querySelector('.tooloptions').classList.toggle('fill', name === 'Fill');
  document.querySelector('.tooloptions').classList.toggle('tone-on', name === 'Screentone');
  area.style.cursor = (name === 'Operation' || name === 'Rotate view') ? 'grab' : (DRAW_TOOLS.has(name) || name === 'Eraser' || name === 'Fill') ? 'crosshair' : 'default';
  if (xReady) applyXOpts(name);
}
function selectBrush(def) {
  activeBrush = def;
  if (def.style === 'tone') {                             // each Screentone level starts at its own darkness; the slider then fine-tunes it
    const ts = document.querySelector('.tooloptions .slider[data-key="tone"]');
    if (ts && ts._set && !brushPrefs[def.id]) { applyingPrefs = true; try { ts._set(def.tone); } finally { applyingPrefs = false; } }
  }
  groupBrush[def.group] = def;
  if (tool !== def.group) setTool(def.group, false);
  markBrush(); updateTitle();
}
toolBtns.forEach(b => b.addEventListener('click', () => {
  const again = tool === b.title && (DRAW_TOOLS.has(b.title) || b.title === 'Eraser');
  setTool(b.title);
  if (again) {                                            // tapping the tool you are already on opens its Sub Tool list
    const p = document.querySelector('.panel[data-icon="psub"]');
    if (p && p.classList.contains('iconified')) toggleFromIcon(p);
  }
}));
setTool('Pen');

// ---- Tool option sliders (size, opacity, stabilization) ----
let savedFlick = 60;
try { const f = parseFloat(localStorage.getItem('kp-flick')); if (f >= 0 && f <= 100) savedFlick = f; } catch (e) {}
const brush = { size: 12, opacity: 100, stab: 10, flick: savedFlick, tone: 42 };
document.querySelectorAll('.tooloptions .slider[data-key]').forEach(s => {
  const key = s.dataset.key, fill = s.firstElementChild, out = s.nextElementSibling;
  let down = false;
  const set = v => {
    v = Math.min(1, Math.max(0, v));
    fill.style.setProperty('--v', v * 100 + '%');
    const n = key === 'size' ? Math.pow(200, v) : v * 100;
    brush[key] = n;
    if (key === 'flick') { try { localStorage.setItem('kp-flick', String(Math.round(n))); } catch (e) {} }
    out.textContent = key === 'size' ? n.toFixed(1) : Math.round(n);
    if (prefsReady && !applyingPrefs) storeBrushPrefs();
  };
  let rect = null;                                     // PERF: measured once per drag, not on every pointer move
  const at = e => {
    const r = rect || (rect = s.getBoundingClientRect());
    set((e.clientX - r.left) / r.width);
    if (key === 'size') { const c = areaCenter(); showRing(c.x, c.y); }
  };
  s._set = set;
  s.addEventListener('pointerdown', e => { down = true; rect = null; s.setPointerCapture(e.pointerId); at(e); });
  s.addEventListener('pointermove', e => { if (down) at(e); });
  ['pointerup', 'pointercancel'].forEach(t => s.addEventListener(t, () => { down = false; if (key === 'size') hideRing(); }));
});
document.querySelector('.tooloptions .slider[data-key="size"]')._set(Math.log(12) / Math.log(200));
document.querySelector('.tooloptions .slider[data-key="stab"]')._set(0.12);
document.querySelector('.tooloptions .slider[data-key="flick"]')._set(brush.flick / 100);
document.querySelector('.tooloptions .slider[data-key="tone"]')._set(0.42);

// ---- Per-brush settings: every brush (and the eraser) remembers its own size, opacity, stabilization, flick taper and tone ----
let brushPrefs = {}, prefKey = null, applyingPrefs = false;
try { brushPrefs = JSON.parse(localStorage.getItem('kp-brushprefs') || '{}') || {}; } catch (e) { brushPrefs = {}; }
const brushKeyNow = () => (tool === 'Eraser' ? 'eraser' : DRAW_TOOLS.has(tool) && activeBrush ? activeBrush.id : null);
function storeBrushPrefs() {
  if (!prefKey) return;
  brushPrefs[prefKey] = { size: +brush.size.toFixed(2), opacity: Math.round(brush.opacity), stab: Math.round(brush.stab), flick: Math.round(brush.flick), tone: Math.round(brush.tone) };
  try { localStorage.setItem('kp-brushprefs', JSON.stringify(brushPrefs)); } catch (e) {}
}
function syncBrushPrefs() {
  const key = brushKeyNow();
  if (!key || key === prefKey) return;
  prefKey = key;
  const q = k => document.querySelector(`.tooloptions .slider[data-key="${k}"]`), pr = brushPrefs[key];
  if (pr) {                                              // known brush: bring its own values back
    applyingPrefs = true;
    try {
      q('size')._set(Math.log(Math.max(1, pr.size)) / Math.log(200)); q('opacity')._set(pr.opacity / 100);
      q('stab')._set(pr.stab / 100); q('flick')._set(pr.flick / 100); q('tone')._set(pr.tone / 100);
    } finally { applyingPrefs = false; }
  } else storeBrushPrefs();                              // first time: starts from the current values, then diverges
  window.dispatchEvent(new Event('kp-brushprefs'));
}
prefsReady = true; syncBrushPrefs();

// ================= Canvas =================
const paper = document.getElementById('paper');
const stroke = document.getElementById('stroke');
const sctx = stroke.getContext('2d');
let main = null, mctx = null;          // active layer canvas + context
let cur = null, pan = null, rotDrag = null, fillTap = null;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const fgColor = () => getComputedStyle(document.querySelector('.swatch .fg')).backgroundColor;
const widthFor = (e, def) => brush.size * def.sizeMul *
  (e.pointerType === 'pen' ? (1 - def.press) + def.press * (e.pressure || 0.5) : 1);

// ---- Canvas view: zoom / rotate / pan ----
const cv = { z: 1, rot: 0, tx: 0, ty: 0 };
const Z_MIN = 0.25, Z_MAX = 64;
const statusZoom = document.querySelector('.status span');
const navSlider = document.querySelector('.nav .slider');
const navFill = navSlider.firstElementChild;
const rotSlider = document.getElementById('rotSlider');
const rotFill = rotSlider.firstElementChild, rotOut = document.getElementById('rotOut');
// Touch position: manual nudge (screen px) for pen / finger drawing, set in View > Touch position
const touchOff = { x: 0, y: 0 };
try { const o = JSON.parse(localStorage.getItem('csp-touchoff') || '{}'); touchOff.x = +o.x || 0; touchOff.y = +o.y || 0; } catch (e) {}
// Screen point the page rotates / zooms around = the real centre of the page. The area has uneven padding
// (toolbars on top), so the centre of the area is NOT the centre of the page; using it shifted every stroke.
// PERF: this used to call getBoundingClientRect + offsetWidth on every pointer event (forced layout, once per
// coalesced event). The result only changes when the layout does, so it is cached and dropped on resize / scroll / stroke start.
let geo = null;
const dropGeo = () => { geo = null; };
const areaCenter = () => {
  if (geo) return geo;
  const r = area.getBoundingClientRect(), pw = paper.offsetWidth, ph = paper.offsetHeight;
  return geo = { x: r.left - area.scrollLeft + paper.offsetLeft + pw / 2,
                 y: r.top - area.scrollTop + paper.offsetTop + ph / 2, w: r.width, h: r.height, pw, ph, l: r.left, t: r.top };
};
new ResizeObserver(dropGeo).observe(area);
new ResizeObserver(dropGeo).observe(paper);
window.addEventListener('resize', dropGeo);
window.addEventListener('scroll', dropGeo, true);
area.addEventListener('pointerdown', dropGeo, true);

// screen point -> canvas pixel (undoes pan, rotation and zoom)
const pos = e => {
  const c = areaCenter();
  const dx = e.clientX + touchOff.x - c.x - cv.tx, dy = e.clientY + touchOff.y - c.y - cv.ty;
  const cs = Math.cos(-cv.rot), sn = Math.sin(-cv.rot);
  const lx = (dx * cs - dy * sn) / cv.z, ly = (dx * sn + dy * cs) / cv.z;
  const kx = stroke.width / c.pw, ky = stroke.height / c.ph;
  return { x: (lx + c.pw / 2) * kx, y: (ly + c.ph / 2) * ky };
};

// Stroke dynamics (touch/mouse) - the line has "weight": it starts thin, and the faster the finger moves the thinner it
// gets, so a quick flick ends in a hairline (like Procreate / Ibis / Clip Studio on a touch screen).
// dist = canvas px drawn, v = screen px/ms.  brush.flick (0-100) sets how strong the speed thinning is; pens with press 0 stay even.
const dynW = (def, w, dist, v) => {
  if (!def.press) return w;
  const fl = def === ERASER ? 0 : brush.flick / 60;
  const L = Math.max(10, w * 2.5), st = Math.min(1, dist / L);
  const startF = 0.3 + 0.7 * st * (2 - st);
  const ve = Math.max(0, v - 0.35);                                   // slow, careful strokes keep their full width
  const speedF = 1 - clamp(def.press * 1.15 * fl, 0, 0.94) * ve / (ve + 1.6);
  return w * (1 - def.press + def.press * startF) * speedF;
};

// PERF: applyCanvasView runs on every pointer event of a pan / pinch / wheel. It used to read paper.offsetWidth (a forced layout) and
// rewrite five text / style values each time (one layout per event, 61 for a 60-event pan). Now only the paper's transform is written
// right away (compositor only); the readouts, rulers and handles are refreshed once per frame, and only when their value changed.
let viewRaf = 0;
const vcache = {};
const setTxt = (el, t, key) => { if (vcache[key] !== t) { vcache[key] = t; el.textContent = t; } };
const setVar = (el, name, v, key) => { if (vcache[key] !== v) { vcache[key] = v; el.style.setProperty(name, v); } };
function applyCanvasView() {
  const c = areaCenter();
  cv.rot = Math.atan2(Math.sin(cv.rot), Math.cos(cv.rot));
  const half = Math.hypot(c.pw, c.ph) / 2 * cv.z;
  const lx = c.w / 2 + half - 60, ly = c.h / 2 + half - 60;
  cv.tx = clamp(cv.tx, -lx, lx);
  cv.ty = clamp(cv.ty, -ly, ly);
  paper.style.transform = `translate(${cv.tx}px, ${cv.ty}px) rotate(${cv.rot}rad) scale(${cv.z})`;
  if (!viewRaf) viewRaf = requestAnimationFrame(viewUI);
}
function viewUI() {
  viewRaf = 0;
  const c = areaCenter();
  const pix = cv.z > 3 ? 'pixelated' : '';
  if (vcache.pix !== pix) { vcache.pix = pix; paper.style.imageRendering = pix; }       // crisp pixels when zoomed far in
  const deg = Math.round(cv.rot * 180 / Math.PI);
  setTxt(statusZoom, (cv.z * 100).toFixed(1) + '%' + (deg ? ` · ${deg}°` : ''), 'sz');
  setVar(rotFill, '--v', (deg + 180) / 360 * 100 + '%', 'rf');
  setTxt(rotOut, deg + '°', 'ro');
  setVar(navFill, '--v', Math.log(cv.z / Z_MIN) / Math.log(Z_MAX / Z_MIN) * 100 + '%', 'nf');
  // rulers follow the page: ticks every 10 / 20 / 50 ... canvas px, drawn from the page's top-left corner (hidden while the page is turned)
  const wrap = rulerWrap, k = c.pw * cv.z / stroke.width;
  if (wrap) {
    if (deg % 360 !== 0 || !isFinite(k) || k <= 0) setVar(wrap, '--rs', '0px', 'rs');
    else {
      const step = [10, 20, 50, 100, 200, 500, 1000, 2000].find(n => n * k >= 7) || 2000;
      setVar(wrap, '--rs', step * k + 'px', 'rs');
      setVar(wrap, '--rx', (c.x + cv.tx - c.pw * cv.z / 2 - c.l) + 'px', 'rx');
      setVar(wrap, '--ry', (c.y + cv.ty - c.ph * cv.z / 2 - c.t) + 'px', 'ry');
    }
  }
  if (textUiReady) updateTextBox();      // keep the text handles the same size on screen
  if (selTfReady) updateSelBox();
  window.dispatchEvent(new Event('kp-view'));
}
const rulerWrap = document.querySelector('.canvas-wrap');
// change zoom/rotation while keeping the canvas point under (mx,my) fixed
function setViewAt(z, rot, mx, my) {
  z = clamp(z, Z_MIN, Z_MAX);
  const c = areaCenter();
  const dx = mx - c.x - cv.tx, dy = my - c.y - cv.ty;
  const cs = Math.cos(-cv.rot), sn = Math.sin(-cv.rot);
  const qx = (dx * cs - dy * sn) / cv.z, qy = (dx * sn + dy * cs) / cv.z;
  const c1 = Math.cos(rot), s1 = Math.sin(rot);
  cv.tx = mx - c.x - z * (qx * c1 - qy * s1);
  cv.ty = my - c.y - z * (qx * s1 + qy * c1);
  cv.z = z; cv.rot = rot;
  applyCanvasView();
}
const zoomAt = (z, mx, my) => setViewAt(z, cv.rot, mx, my);
const zoomCenter = f => { const c = areaCenter(); zoomAt(cv.z * f, c.x, c.y); };
const rotateCenter = deg => { const c = areaCenter(); setViewAt(cv.z, cv.rot + deg * Math.PI / 180, c.x, c.y); };

area.addEventListener('wheel', e => {
  e.preventDefault();
  if (e.altKey) setViewAt(cv.z, cv.rot + e.deltaY * 0.002, e.clientX, e.clientY);
  else zoomAt(cv.z * Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY);
}, { passive: false });
const navBtns = document.querySelectorAll('.navbar > .ic');
navBtns[0].addEventListener('click', () => zoomCenter(1 / 1.25));
navBtns[navBtns.length - 1].addEventListener('click', () => zoomCenter(1.25));
let navDown = false;
const navAt = e => {
  const r = navSlider.getBoundingClientRect(), c = areaCenter();
  zoomAt(Z_MIN * Math.pow(Z_MAX / Z_MIN, clamp((e.clientX - r.left) / r.width, 0, 1)), c.x, c.y);
};
navSlider.addEventListener('pointerdown', e => { navDown = true; navSlider.setPointerCapture(e.pointerId); navAt(e); });
navSlider.addEventListener('pointermove', e => { if (navDown) navAt(e); });
['pointerup', 'pointercancel'].forEach(t => navSlider.addEventListener(t, () => { navDown = false; }));
document.querySelector('.cmdbar button[title="Fit to window"]').addEventListener('click', () => {
  cv.z = 1; cv.rot = 0; cv.tx = cv.ty = 0; applyCanvasView();
});
document.querySelector('.cmdbar button[title="Rotate left"]').addEventListener('click', () => rotateCenter(-15));
document.querySelector('.cmdbar button[title="Rotate right"]').addEventListener('click', () => rotateCenter(15));
// Rotate controls: angle slider (-180..180), 90° buttons, double-tap = reset
const rotateTo = rad => { const c = areaCenter(); setViewAt(cv.z, rad, c.x, c.y); };
let rotDown = false;
const rotAt = e => {
  const r = rotSlider.getBoundingClientRect();
  rotateTo((clamp((e.clientX - r.left) / r.width, 0, 1) * 360 - 180) * Math.PI / 180);
};
rotSlider.addEventListener('pointerdown', e => { rotDown = true; rotSlider.setPointerCapture(e.pointerId); rotAt(e); });
rotSlider.addEventListener('pointermove', e => { if (rotDown) rotAt(e); });
['pointerup', 'pointercancel'].forEach(t => rotSlider.addEventListener(t, () => { rotDown = false; }));
rotSlider.addEventListener('dblclick', () => rotateTo(0));
document.querySelectorAll('.rotbar [data-rot]').forEach(b =>
  b.addEventListener('click', () => rotateCenter(+b.dataset.rot)));
// Size the paper to the exact canvas aspect ratio so drawing lands under the pen at any window size
function fitPaper() {
  const cs = getComputedStyle(area);
  const w = area.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const h = area.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  if (w <= 0 || h <= 0) return;
  const r = stroke.width / stroke.height, pw = Math.min(w, h * r);
  dropGeo();
  paper.style.width = pw + 'px';
  paper.style.height = pw / r + 'px';
  applyCanvasView();
}
new ResizeObserver(fitPaper).observe(area);
window.addEventListener('resize', applyCanvasView);
fitPaper();

// ---- Brush size ring ----
const ring = document.createElement('div');
ring.className = 'ring';
document.body.appendChild(ring);
let cursorOn = true, ringT = 0, ringOn = false, ringD = 0;                          // brush cursor on/off (remembered)
try { cursorOn = localStorage.getItem('kp-cursor') !== '0'; } catch (e) {}
function setCursorOn(v) { cursorOn = v; try { localStorage.setItem('kp-cursor', v ? '1' : '0'); } catch (e) {} if (!v) hideRing(); }
function showRing(x, y) {
  clearTimeout(ringT);
  if (!cursorOn || (!DRAW_TOOLS.has(tool) && tool !== 'Eraser')) { hideRing(); return; }
  const def = tool === 'Eraser' ? ERASER : activeBrush;
  const d = Math.round(Math.max(6, brush.size * def.sizeMul * (areaCenter().pw / stroke.width) * cv.z) * 2) / 2;   // same size the stroke will be
  if (!ringOn) { ring.style.display = 'block'; ringOn = true; }
  if (d !== ringD) { ring.style.width = ring.style.height = d + 'px'; ringD = d; }
  ring.style.transform = `translate3d(${x}px,${y}px,0) translate(-50%,-50%)`;      // transform only: no layout, no repaint of the page
}
function hideRing() { clearTimeout(ringT); if (ringOn) { ring.style.display = 'none'; ringOn = false; } }
area.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') hideRing(); });
['pointerup', 'pointercancel'].forEach(t => area.addEventListener(t, e => { if (e.pointerType === 'touch') { clearTimeout(ringT); ringT = setTimeout(hideRing, 450); } }));

// ================= Layers =================
const layers = [];                 // bottom -> top
let activeLayer = null, layerSeq = 0, layerCount = 0;
const BLENDS = { normal: 'Normal', multiply: 'Multiply', screen: 'Screen', overlay: 'Overlay', darken: 'Darken', lighten: 'Lighten' };
const layersEl = document.querySelector('.layers');
const blendSel = document.querySelector('.layer-opts select');
const lSlider = document.querySelector('.layer-opts .slider');
const lFill = lSlider.firstElementChild, lOut = lSlider.nextElementSibling;
const icon = n => `<svg class="ic"><use href="#i-${n}"/></svg>`;

blendSel.innerHTML = Object.entries(BLENDS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');

// ---- Per-document extras (folders, perspective guides ...): each feature registers get() / set(v); set(undefined) = reset ----
const docExt = { list: [], save() { const o = {}; this.list.forEach(p => { try { o[p.key] = p.get(); } catch (e) {} }); return o; },
                 load(o) { this.list.forEach(p => { try { p.set(o ? o[p.key] : undefined); } catch (e) {} }); } };
// ---- Layer folders: a folder is a named group of neighbouring layers (layer.folder = folder id) ----
const folders = [];                                   // { id, name, open, visible }
let folderSeq = 0, activeFolder = null;
const folderById = id => (id ? folders.find(f => f.id === id) : null) || null;
const folderLayers = f => layers.filter(l => l.folder === f.id);
const layerShown = l => l.visible && (!l.folder || (folderById(l.folder) || { visible: true }).visible);
docExt.list.push({ key: 'folders',
  get: () => JSON.parse(JSON.stringify(folders)),
  set: v => { folders.length = 0; (v || []).forEach(f => folders.push({ id: f.id, name: f.name, open: f.open !== false, visible: f.visible !== false }));
              folderSeq = folders.reduce((m, f) => Math.max(m, parseInt(String(f.id).slice(1)) || 0), 0); activeFolder = null; } });
function normalizeFolders() {                         // members of one folder sit side by side; a layer pulled out of the middle lands above the folder
  const out = [];
  for (const l of layers) {
    if (l.folder && (l === paperLayer || !folderById(l.folder))) l.folder = null;
    if (l.folder) {
      let j = -1;
      for (let i = out.length - 1; i >= 0; i--) if (out[i].folder === l.folder) { j = i; break; }
      if (j >= 0) { out.splice(j + 1, 0, l); continue; }
    }
    out.push(l);
  }
  layers.splice(0, layers.length, ...out);
}
function stackItems() {                               // bottom -> top; a folder with its layers is one item
  const items = [], seen = new Set();
  for (const l of layers) {
    const f = folderById(l.folder);
    if (f) { if (!seen.has(f.id)) { seen.add(f.id); items.push({ f, m: folderLayers(f) }); } } else items.push({ l });
  }
  return items;
}
const setFromItems = items => layers.splice(0, layers.length, ...items.flatMap(it => (it.l ? [it.l] : it.m)));
function insertLayerAbove(l) {                        // new layers go above the active layer, inside its folder (or on top of the selected folder)
  let at = layers.indexOf(activeLayer), f = folderById(activeLayer && activeLayer.folder);
  if (activeFolder && folders.includes(activeFolder)) {
    f = activeFolder;
    const m = folderLayers(f);
    if (m.length) at = layers.indexOf(m[m.length - 1]);
  }
  l.folder = f ? f.id : null;
  if (f) f.open = true;
  layers.splice(at + 1, 0, l);
  normalizeFolders();
}
function moveToFolder(l, f) {
  if (l === paperLayer) { toast('The paper layer cannot go into a folder'); return; }
  if (!f) l.folder = null;
  else {
    const m = folderLayers(f).filter(x => x !== l);
    l.folder = f.id; f.open = true;
    if (m.length) { layers.splice(layers.indexOf(l), 1); layers.splice(layers.indexOf(m[m.length - 1]) + 1, 0, l); }
  }
  normalizeFolders(); syncDOM(); renderLayerList();
}
function makeFolder(name) {
  const f = { id: 'f' + (++folderSeq), name: name || `Folder ${folderSeq}`, open: true, visible: true };
  folders.push(f);
  return f;
}
function removeFolder(f) {                            // ungroup: the layers stay where they are
  layers.forEach(l => { if (l.folder === f.id) l.folder = null; });
  folders.splice(folders.indexOf(f), 1);
  if (activeFolder === f) activeFolder = null;
  layers.forEach(applyLayerStyle); renderLayerList();
}
async function renameFolder(f) {
  const v = await askText('Rename folder', 'Rename', 'Folder name', f.name);
  const n = v && v.replace(/\s+/g, ' ').trim().slice(0, 60);
  if (n) { f.name = n; renderLayerList(); }
}
function moveStack(dir) {                             // dir +1 = up
  if (activeFolder) {
    const it = stackItems(), i = it.findIndex(x => x.f === activeFolder), j = i + dir;
    if (i < 0 || j < 0 || j >= it.length) return;
    [it[i], it[j]] = [it[j], it[i]]; setFromItems(it);
  } else if (folderById(activeLayer.folder)) {
    const m = folderLayers(folderById(activeLayer.folder)), i = m.indexOf(activeLayer), j = i + dir;
    if (j < 0 || j >= m.length) return;
    const a = layers.indexOf(m[i]), b = layers.indexOf(m[j]);
    [layers[a], layers[b]] = [layers[b], layers[a]];
  } else {
    const it = stackItems(), i = it.findIndex(x => x.l === activeLayer), j = i + dir;
    if (i < 0 || j < 0 || j >= it.length) return;
    [it[i], it[j]] = [it[j], it[i]]; setFromItems(it);
  }
  syncDOM(); renderLayerList();
}
function openFolderPicker(anchor) {
  document.querySelectorAll('.kp-pop').forEach(p => p.remove());
  const l = activeLayer, pop = document.createElement('div');
  pop.className = 'kp-pop';
  const add = (label, fn, on) => {
    const b = document.createElement('button');
    b.innerHTML = `${icon(on ? 'check' : 'folder')}<span></span>`; b.querySelector('span').textContent = label;
    b.addEventListener('click', () => { pop.remove(); fn(); });
    pop.appendChild(b);
  };
  add('No folder', () => moveToFolder(l, null), !l.folder);
  folders.forEach(f => add(f.name, () => moveToFolder(l, f), l.folder === f.id));
  add('New folder with this layer…', async () => {
    if (l === paperLayer) return toast('The paper layer cannot go into a folder');
    const f = makeFolder(); moveToFolder(l, f);
  });
  document.body.appendChild(pop);
  const r = anchor.getBoundingClientRect();
  pop.style.left = Math.max(6, Math.min(innerWidth - pop.offsetWidth - 6, r.left)) + 'px';
  pop.style.top = Math.max(6, r.top - pop.offsetHeight - 6) + 'px';
  setTimeout(() => document.addEventListener('pointerdown', function h(e) { if (!pop.contains(e.target)) { pop.remove(); document.removeEventListener('pointerdown', h, true); } }, true), 0);
}

function makeLayer(name, white = false) {
  const canvas = document.createElement('canvas');
  canvas.width = stroke.width; canvas.height = stroke.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (white) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
  return { id: ++layerSeq, name, canvas, ctx, visible: true, opacity: 1, blend: 'normal', lock: false, alphaLock: false };
}
function applyLayerStyle(l) {
  const st = l.canvas.style, d = layerShown(l) ? '' : 'none', o = String(l.opacity);
  if (st.display !== d) st.display = d;
  if (st.opacity !== o) st.opacity = o;
  if (st.mixBlendMode !== l.blend) st.mixBlendMode = l.blend;
  if (l === activeLayer && stroke.style.mixBlendMode !== l.blend) stroke.style.mixBlendMode = l.blend;
}
// PERF: this used to re-append every layer canvas on each layer click, which makes the browser rebuild and re-upload every full-size
// canvas. Now the DOM is only touched if the stacking order is not already right.
function syncDOM() {
  const want = [];
  layers.forEach(l => { want.push(l.canvas); if (l === activeLayer) want.push(stroke); });
  const have = [...paper.children].filter(n => n.tagName === 'CANVAS');
  if (have.length === want.length && want.every((n, i) => n === have[i])) return;
  want.forEach(n => paper.appendChild(n));
}
function drawThumb(l) {
  if (!l._thumb) return;
  const t = l._thumb, c = t.getContext('2d');
  const k = Math.min(t.width / l.canvas.width, t.height / l.canvas.height);
  const w = l.canvas.width * k, h = l.canvas.height * k;
  c.clearRect(0, 0, t.width, t.height);
  c.drawImage(l.canvas, (t.width - w) / 2, (t.height - h) / 2, w, h);
}
function syncLayerControls() {
  if (!activeLayer) return;
  blendSel.value = activeLayer.blend;
  lFill.style.setProperty('--v', activeLayer.opacity * 100 + '%');
  lOut.textContent = Math.round(activeLayer.opacity * 100);
  document.querySelector('[data-act="alphalock"]').classList.toggle('on', activeLayer.alphaLock);
  document.querySelector('[data-act="lock"]').classList.toggle('on', activeLayer.lock);
}
let quietList = false;                               // set while a layer is only being selected: nothing in the document changed
function layerRow(l, inFolder) {
  const row = document.createElement('div');
  row.className = 'layer' + (l === activeLayer && !activeFolder ? ' active' : '') + (inFolder ? ' infolder' : '');
  row.innerHTML = `<span class="eye${l.visible ? '' : ' off'}">${icon('eye')}</span>` +
    `<div class="lthumb"><canvas width="72" height="72"></canvas></div>` +
    `<div class="linfo"><strong></strong><small></small></div>` +
    `<span class="lks">${l.type === 'vector' ? icon('manga') : l.type === 'text' ? icon('text') : ''}${l.alphaLock ? icon('select') : ''}${l.lock ? icon('lock') : ''}</span>`;
  row.querySelector('strong').textContent = l.name;
  row.querySelector('small').textContent = `${BLENDS[l.blend]} · ${Math.round(l.opacity * 100)}%`;
  l._thumb = row.querySelector('canvas');
  drawThumb(l);
  row.querySelector('.eye').addEventListener('click', e => {
    e.stopPropagation();
    l.visible = !l.visible;
    applyLayerStyle(l);
    renderLayerList();
  });
  row.addEventListener('click', () => { if (l !== activeLayer || activeFolder) setActive(l, true); });
  row.querySelector('strong').addEventListener('dblclick', () => {
    const n = prompt('Layer name', l.name);
    if (n && n.trim()) { l.name = n.trim(); renderLayerList(); }
  });
  wireDrag(row, { l });
  return row;
}
function folderRow(f, n) {
  const row = document.createElement('div');
  row.className = 'layer folder' + (f === activeFolder ? ' active' : '') + (f.open ? ' open' : '');
  row.innerHTML = `<span class="fchev" title="Expand / collapse">${icon('chev')}</span><span class="eye${f.visible ? '' : ' off'}">${icon('eye')}</span>` +
    `<span class="ficon">${icon('folder')}</span><div class="linfo"><strong></strong><small></small></div>`;
  row.querySelector('strong').textContent = f.name;
  row.querySelector('small').textContent = n ? `${n} layer${n === 1 ? '' : 's'}` : 'Empty folder';
  row.querySelector('.fchev').addEventListener('click', e => { e.stopPropagation(); f.open = !f.open; renderLayerList(); });
  row.querySelector('.eye').addEventListener('click', e => {
    e.stopPropagation(); f.visible = !f.visible;
    folderLayers(f).forEach(applyLayerStyle); renderLayerList();
  });
  row.addEventListener('click', () => { activeFolder = f; quietList = true; try { renderLayerList(); } finally { quietList = false; } });
  row.querySelector('strong').addEventListener('dblclick', () => renameFolder(f));
  wireDrag(row, { f });
  return row;
}
let dragSrc = null;
function wireDrag(row, ref) {                         // drag a layer onto a folder (move in) or onto another row (place above it)
  row.draggable = true;
  row.addEventListener('dragstart', e => { dragSrc = ref; e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', 'kp'); } catch (er) {} });
  row.addEventListener('dragend', () => { dragSrc = null; layersEl.querySelectorAll('.dropt').forEach(x => x.classList.remove('dropt')); });
  row.addEventListener('dragover', e => { if (dragSrc) { e.preventDefault(); row.classList.add('dropt'); } });
  row.addEventListener('dragleave', () => row.classList.remove('dropt'));
  row.addEventListener('drop', e => {
    e.preventDefault(); row.classList.remove('dropt');
    const src = dragSrc; dragSrc = null;
    if (!src || (src.l && src.l === ref.l) || (src.f && src.f === ref.f)) return;
    if (src.l) {
      if (ref.f) { moveToFolder(src.l, ref.f); return; }
      if (src.l === paperLayer && ref.l.folder) return;
      layers.splice(layers.indexOf(src.l), 1);
      layers.splice(layers.indexOf(ref.l) + 1, 0, src.l);
      src.l.folder = ref.l.folder || null;
      normalizeFolders(); syncDOM(); renderLayerList();
    } else if (src.f) {
      const target = ref.f || folderById(ref.l.folder), it = stackItems().filter(x => x.f !== src.f);
      const at = it.findIndex(x => (target ? x.f === target : x.l === ref.l));
      if (at < 0) return;
      it.splice(at + 1, 0, { f: src.f, m: folderLayers(src.f) });
      setFromItems(it); syncDOM(); renderLayerList();
    }
  });
}
function renderLayerList() {
  if (!quietList) markDirty();
  layersEl.innerHTML = '';
  const rows = [], done = new Set();
  folders.forEach(f => { if (!folderLayers(f).length) rows.push({ f, m: [] }); });      // empty folders sit at the top of the list
  [...layers].reverse().forEach(l => {
    const f = folderById(l.folder);
    if (!f) { rows.push({ l }); return; }
    if (done.has(f.id)) return;
    done.add(f.id); rows.push({ f, m: folderLayers(f).reverse() });
  });
  rows.forEach(r => {
    if (r.f) { layersEl.appendChild(folderRow(r.f, r.m.length)); if (r.f.open) r.m.forEach(l => layersEl.appendChild(layerRow(l, true))); }
    else layersEl.appendChild(layerRow(r.l, false));
  });
}
// vector layers keep their shapes as data and redraw them: manga panels ('vector') and text ('text')
function isVec(L) { return L.type === 'vector' || L.type === 'text'; }
function setActive(l, quiet) {                       // quiet: the layer was only selected (tapped in the list), nothing in the document changed
  activeLayer = l; main = l.canvas; mctx = l.ctx; activeFolder = null;
  layers.forEach(applyLayerStyle);
  syncDOM();
  quietList = !!quiet; try { renderLayerList(); } finally { quietList = false; }
  syncLayerControls();
  if (textUiReady) { syncTextInputs(); updateTextBox(); }
  if (selTfReady) updateSelBox();
}

blendSel.addEventListener('change', () => {
  activeLayer.blend = blendSel.value;
  applyLayerStyle(activeLayer); renderLayerList();
});
let lDown = false;
let lRect = null;
const lAt = e => {
  const r = lRect || (lRect = lSlider.getBoundingClientRect());
  activeLayer.opacity = clamp((e.clientX - r.left) / r.width, 0, 1);
  applyLayerStyle(activeLayer);
  lFill.style.setProperty('--v', activeLayer.opacity * 100 + '%');
  lOut.textContent = Math.round(activeLayer.opacity * 100);
};
lSlider.addEventListener('pointerdown', e => { lDown = true; lRect = null; lSlider.setPointerCapture(e.pointerId); lAt(e); });
lSlider.addEventListener('pointermove', e => { if (lDown) lAt(e); });
['pointerup', 'pointercancel'].forEach(t => lSlider.addEventListener(t, () => { if (lDown) { lDown = false; renderLayerList(); } }));

const layerActions = {
  alphalock() { activeLayer.alphaLock = !activeLayer.alphaLock; syncLayerControls(); renderLayerList(); },
  lock() { activeLayer.lock = !activeLayer.lock; syncLayerControls(); renderLayerList(); },
  up() { moveStack(1); },
  down() { moveStack(-1); },
  folder() { const f = makeFolder(); activeFolder = f; layerActions.new(); },
  tofolder() { openFolderPicker(document.querySelector('[data-act="tofolder"]') || document.body); },
  new() {
    const l = makeLayer(`Layer ${++layerCount}`);
    insertLayerAbove(l);
    setActive(l);
  },
  dup() {
    const l = makeLayer(activeLayer.name + ' copy');
    l.ctx.drawImage(activeLayer.canvas, 0, 0);
    Object.assign(l, { visible: activeLayer.visible, opacity: activeLayer.opacity, blend: activeLayer.blend });
    if (activeLayer.type === 'vector') Object.assign(l, JSON.parse(JSON.stringify({ type: 'vector', panels: activeLayer.panels, border: activeLayer.border, fill: activeLayer.fill })));
    else if (activeLayer.type === 'text') Object.assign(l, JSON.parse(JSON.stringify({ type: 'text', texts: activeLayer.texts })));
    insertLayerAbove(l);
    setActive(l);
  },
  merge() {
    const i = layers.indexOf(activeLayer);
    if (i < 1) return;
    const below = layers[i - 1], top = activeLayer;
    if ((below.folder || null) !== (top.folder || null)) { toast('Put both layers in the same folder to merge them'); return; }
    if (top.visible) {
      below.ctx.save();
      below.ctx.globalAlpha = top.opacity;
      below.ctx.globalCompositeOperation = top.blend === 'normal' ? 'source-over' : top.blend;
      below.ctx.drawImage(top.canvas, 0, 0);
      below.ctx.restore();
    }
    if (isVec(below)) { below.type = 'raster'; delete below.panels; delete below.texts; }   // merged pixels make it a normal layer
    top.canvas.remove(); layers.splice(i, 1);
    undoStack.length = 0; redoStack.length = 0; updateHistoryBtns();
    setActive(below);
  },
  del() {
    if (layers.length === 1) {                       // never leave the document with no layers
      activeLayer.ctx.clearRect(0, 0, main.width, main.height);
      drawThumb(activeLayer);
      return;
    }
    const i = layers.indexOf(activeLayer);
    activeLayer.canvas.remove(); layers.splice(i, 1);
    setActive(layers[Math.max(0, i - 1)]);
  },
};
document.querySelectorAll('.panel[data-icon="play"] [data-act]').forEach(b =>
  b.addEventListener('click', () => layerActions[b.dataset.act]()));

// ---- Undo / redo history (per-layer strokes) ----
const undoStack = [], redoStack = [];
const undoBtn = document.querySelector('.cmdbar button[title="Undo"]');
const redoBtn = document.querySelector('.cmdbar button[title="Redo"]');
const snap = l => l.ctx.getImageData(0, 0, l.canvas.width, l.canvas.height);
function updateHistoryBtns() {
  markDirty();
  undoBtn.disabled = !undoStack.length;
  redoBtn.disabled = !redoStack.length;
}
function pushUndo(layer, data, x, y) {
  const region = x !== undefined;              // a brush stroke already hands over just the pixels it touched
  const e = { layer, data, x: x || 0, y: y || 0 };
  undoStack.push(e);
  redoStack.length = 0;
  updateHistoryBtns();
  if (!region) idle(() => compactEntry(e));   // other tools: shrink the full-canvas copy later, while nothing is happening
}
const idle = fn => window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 60);
const vecJSON = L => JSON.stringify(L.type === 'text' ? L.texts : L.panels);
function setVec(L, json) {                     // put saved vector data back and redraw the layer
  if (L.type === 'text') L.texts = JSON.parse(json); else L.panels = JSON.parse(json);
  renderVector(L);
}
function pushVec(layer, json) {                // history entry for a vector layer (manga panels or text); json = state before the change
  undoStack.push({ layer, vec: json !== undefined ? json : vecJSON(layer) });
  redoStack.length = 0;
  updateHistoryBtns();
}
function compactEntry(e) {
  const L = e.layer;
  if (!layers.includes(L) || e.data.width !== L.canvas.width || e.data.height !== L.canvas.height) return;
  const W = L.canvas.width, H = L.canvas.height;
  const a = new Uint32Array(e.data.data.buffer), b = new Uint32Array(L.ctx.getImageData(0, 0, W, H).data.buffer);
  let x0 = W, x1 = -1, y0 = -1, y1 = -1;
  for (let y = 0; y < H; y++) {
    const row = y * W;
    let first = -1, last = -1;
    for (let x = 0; x < W; x++) if (a[row + x] !== b[row + x]) { if (first < 0) first = x; last = x; }
    if (first >= 0) { if (y0 < 0) y0 = y; y1 = y; if (first < x0) x0 = first; if (last > x1) x1 = last; }
  }
  if (x1 < 0) {                                // nothing actually changed: drop the entry
    const i = undoStack.indexOf(e);
    if (i >= 0) { undoStack.splice(i, 1); updateHistoryBtns(); }
    return;
  }
  const w = x1 - x0 + 1, h = y1 - y0 + 1, out = new ImageData(w, h), o = new Uint32Array(out.data.buffer);
  for (let y = 0; y < h; y++) o.set(a.subarray((y + y0) * W + x0, (y + y0) * W + x0 + w), y * w);
  e.data = out; e.x = x0; e.y = y0;
}
function step(from, to) {
  if (cur) return;
  let e;
  // skip entries of deleted layers, and vector entries of layers that were rasterized since
  while ((e = from.pop()) && (!layers.includes(e.layer) || (e.vec !== undefined && !isVec(e.layer))));
  if (e) {
    const L = e.layer;
    if (e.vec !== undefined) {
      to.push({ layer: L, vec: vecJSON(L) });
      setVec(L, e.vec);
      if (textUiReady) { syncTextSel(); updateTextBox(); }
      if (selTfReady) updateSelBox();
    } else {
      to.push({ layer: L, x: e.x, y: e.y, data: L.ctx.getImageData(e.x, e.y, e.data.width, e.data.height) });
      L.ctx.putImageData(e.data, e.x, e.y);
      drawThumb(L);
    }
  }
  updateHistoryBtns();
}
const undo = () => step(undoStack, redoStack);
const redo = () => step(redoStack, undoStack);
undoBtn.addEventListener('click', undo);
redoBtn.addEventListener('click', redo);
document.addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey)) return;
  const k = e.key.toLowerCase();
  if (k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
  else if (k === 'y') { e.preventDefault(); redo(); }
});
updateHistoryBtns();

// ---- Two fingers: tap = undo, pinch = zoom, twist = rotate, drag = pan ----
const touches = new Map();
let gesture = null;
function cancelStroke() {
  if (!cur) return;
  _seeded = false;
  cur.ctx.restore();                       // drop the selection clip
  if (cur.erase) {                         // put the erased layer back from the backup copy (only the part that was touched)
    const W = stroke.width, H = stroke.height, b = cur.bb;
    const x0 = Math.max(0, Math.floor(b[0])), y0 = Math.max(0, Math.floor(b[1])), x1 = Math.min(W, Math.ceil(b[2])), y1 = Math.min(H, Math.ceil(b[3]));
    if (x1 > x0 && y1 > y0) {
      const l = cur.layer.ctx; l.save(); l.globalCompositeOperation = 'source-over'; l.globalAlpha = 1;
      l.clearRect(x0, y0, x1 - x0, y1 - y0);
      l.drawImage(cur.ebuf.canvas, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0); l.restore();
    }
  }
  else sctx.clearRect(0, 0, stroke.width, stroke.height);
  cur.ctx.globalAlpha = 1;
  cur.ctx.globalCompositeOperation = 'source-over';
  cur = null;
}
function pinchState() {
  const [a, b] = [...touches.values()];
  return {
    d: Math.max(1, Math.hypot(a.cx - b.cx, a.cy - b.cy)),
    ang: Math.atan2(b.cy - a.cy, b.cx - a.cx),
    m: { x: (a.cx + b.cx) / 2, y: (a.cy + b.cy) / 2 },
  };
}
function startGesture(now) {
  cancelStroke(); pan = null; fillTap = null; hideRing(); cancelTool();
  touches.forEach(t => { t.sx = t.cx; t.sy = t.cy; t.moved = false; });
  const p = pinchState(), c = areaCenter();
  const dx = p.m.x - c.x - cv.tx, dy = p.m.y - c.y - cv.ty;
  const cs = Math.cos(-cv.rot), sn = Math.sin(-cv.rot);
  gesture = { t: now, moved: false, d0: p.d, ang0: p.ang, z0: cv.z, rot0: cv.rot,
    qx: (dx * cs - dy * sn) / cv.z, qy: (dx * sn + dy * cs) / cv.z };
}
function updatePinch() {
  const p = pinchState(), c = areaCenter(), g = gesture;
  const z = clamp(g.z0 * p.d / g.d0, Z_MIN, Z_MAX);
  let d = p.ang - g.ang0;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  const rot = g.rot0 + d, c1 = Math.cos(rot), s1 = Math.sin(rot);
  cv.z = z; cv.rot = rot;
  cv.tx = p.m.x - c.x - z * (g.qx * c1 - g.qy * s1);
  cv.ty = p.m.y - c.y - z * (g.qx * s1 + g.qy * c1);
  applyCanvasView();
}
const endTouch = e => {
  if (td && e.pointerId === td.pid) endTool(e);
  if (pan && e.pointerId === pan.pid) pan = null;
  if (rotDrag && e.pointerId === rotDrag.pid) rotDrag = null;
  if (fillTap && e.pointerId === fillTap.pid) {      // a tap with the bucket (not part of a pinch/drag)
    const t = fillTap; fillTap = null;
    if (e.type === 'pointerup' && !gesture && Math.hypot(e.clientX - t.x, e.clientY - t.y) < 12) fillAt(t.p);
  }
  if (e.pointerType !== 'touch') return;
  touches.delete(e.pointerId);
  if (gesture && touches.size === 0) {
    if (!gesture.moved && performance.now() - gesture.t < 400) undo();
    gesture = null;
  }
};
['pointerup', 'pointercancel'].forEach(t => area.addEventListener(t, endTouch));

// body.is-drawing: the pen / finger is down on the canvas (lets CSS pause decorative animation such as the marching ants)
area.addEventListener('pointerdown', () => document.body.classList.add('is-drawing'), true);
['pointerup', 'pointercancel'].forEach(t => window.addEventListener(t, () => document.body.classList.remove('is-drawing'), true));
area.addEventListener('pointerdown', e => {
  if (e.pointerType === 'touch') {
    const now = performance.now();
    touches.set(e.pointerId, { sx: e.clientX, sy: e.clientY, cx: e.clientX, cy: e.clientY, t: now, moved: false });
    if (touches.size === 2) {
      if (now - [...touches.values()][0].t < 400) startGesture(now);
      return;
    }
    if (touches.size > 2) return;
  }
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  if (tool === 'Rotate view') {            // drag around the canvas centre to turn it
    const c = areaCenter();
    rotDrag = { pid: e.pointerId, a0: Math.atan2(e.clientY - c.y, e.clientX - c.x), rot0: cv.rot };
    area.setPointerCapture(e.pointerId);
    return;
  }
  if (tool === 'Operation') {
    pan = { pid: e.pointerId, sx: e.clientX, sy: e.clientY, tx0: cv.tx, ty0: cv.ty };
    area.setPointerCapture(e.pointerId);
    return;
  }
  if (tool === 'Fill') { fillTap = { pid: e.pointerId, x: e.clientX, y: e.clientY, p: pos(e) }; return; }
  if (XT.has(tool)) { startTool(e); return; }
  const erase = tool === 'Eraser';
  if (!erase && !DRAW_TOOLS.has(tool)) return;
  if (isVec(activeLayer)) { toast('This is a vector layer (manga panel or text). Add a new layer to paint.'); return; }
  if (!activeLayer.visible || activeLayer.lock || (erase && activeLayer.alphaLock)) return;
  e.preventDefault();
  area.setPointerCapture(e.pointerId);
  showRing(e.clientX + touchOff.x, e.clientY + touchOff.y);
  const p = pos(e), def = erase ? ERASER : activeBrush, ctx = erase ? mctx : sctx;
  const col = toRGB(fgColor()), op = brush.opacity / 100 * (def.alpha || 1);
  ctx.save();
  if (sel) ctx.clip(selPath(), selRule());   // selections limit where you can paint
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.globalCompositeOperation = erase ? 'destination-out' : 'source-over';
  ctx.strokeStyle = ctx.fillStyle = erase ? '#000' : `rgb(${col})`;
  if (erase) ctx.globalAlpha = op;
  else { ctx.globalAlpha = 1; stroke.style.opacity = op * activeLayer.opacity; }
  const seed = (Math.random() * 4294967296) | 0;
  _seed = seed; _seeded = true;
  const st = newStroke(def, brush.tone / 100), w0 = dynW(def, widthFor(e, def), 0, 0);
  // PERF: the eraser paints straight onto the layer, so keep a GPU/memory copy of it for undo (a drawImage, not a full getImageData)
  let ebuf = null;
  if (erase) {
    ebuf = eraseBuf(activeLayer);
    ebuf.clearRect(0, 0, ebuf.canvas.width, ebuf.canvas.height);
    ebuf.drawImage(activeLayer.canvas, 0, 0);
  }
  const pf = 1.25 + (def.jPos || 0) + (def.style === 'image' && def._mask ? Math.max(1, def._mask.height / def._mask.width) : 0);
  cur = { ctx, erase, def, col, op, st, layer: activeLayer, pt: p, mid: p, raw: [{ x: p.x, y: p.y, d: 0 }], rawD: 0, last: p, t: e.timeStamp, v: 0, dist: 0, w: w0, dir: null, pen: e.pointerType === 'pen', pid: e.pointerId,
           ebuf, pf, bb: [p.x, p.y, p.x, p.y], seed, p0: p, w00: w0, segs: [],
           pad: def.style === 'tone' ? (def.pitch || 6) * (docDpi / 150) * 0.75 : 0 };   // a tone dot can reach past the brush edge
  grow(cur, p.x, p.y, w0);
  dot(ctx, def, col, p, w0, st);
});

area.addEventListener('pointermove', e => {
  if (e.pointerType !== 'touch' || (!gesture && touches.size < 2 && (cur || e.buttons))) showRing(e.clientX + touchOff.x, e.clientY + touchOff.y);
  const t = touches.get(e.pointerId);
  if (t) {
    t.cx = e.clientX; t.cy = e.clientY;
    if (!t.moved && Math.hypot(e.clientX - t.sx, e.clientY - t.sy) > 15) {
      t.moved = true;
      if (gesture) gesture.moved = true;
    }
  }
  if (gesture) { if (gesture.moved && touches.size === 2) updatePinch(); return; }
  if (pan && e.pointerId === pan.pid) {
    cv.tx = pan.tx0 + e.clientX - pan.sx;
    cv.ty = pan.ty0 + e.clientY - pan.sy;
    applyCanvasView();
    return;
  }
  if (rotDrag && e.pointerId === rotDrag.pid) {
    const c = areaCenter();
    rotateTo(rotDrag.rot0 + Math.atan2(e.clientY - c.y, e.clientX - c.x) - rotDrag.a0);
    return;
  }
  if (td && e.pointerId === td.pid) { moveTool(e); return; }
  if (!cur || e.pointerId !== cur.pid) return;
  const base = widthFor(e, cur.def), k = stroke.width / areaCenter().pw / cv.z;   // k = canvas px per screen px
  const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
  (evs.length ? evs : [e]).forEach(ev => {
    const c = cur, p = window.kpPersp ? kpPersp.snap(pos(ev), c) : pos(ev);
    const dt = clamp(ev.timeStamp - c.t, 1, 40), dd = Math.hypot(p.x - c.last.x, p.y - c.last.y);
    c.v += (dd / k / dt - c.v) * 0.3;                      // pen speed, screen px per ms
    c.t = ev.timeStamp; c.last = p;
    // Stabilizer (Clip Studio style): the line follows the average of the last stretch of the pen path.
    // The stretch is measured in screen distance, not time, so the lag is capped, the line never creeps on after
    // you stop, and it always ends exactly where the pen lifts.
    c.rawD += dd;
    c.raw.push({ x: p.x, y: p.y, d: c.rawD });
    const R = brush.stab * 0.5 * k;                          // smoothing length in canvas px (stabilization 100 = 50 screen px)
    while (c.raw.length > 2 && (c.rawD - c.raw[1].d >= R || c.raw.length > 160)) c.raw.shift();
    let s = { x: p.x, y: p.y };
    if (R >= 0.01) {
      let sx = 0, sy = 0, sw = 0;
      for (const q of c.raw) { const wt = Math.max(0, 1 - (c.rawD - q.d) / R); sx += q.x * wt; sy += q.y * wt; sw += wt; }
      s = { x: sx / sw, y: sy / sw };                        // newest point always has weight 1, so sw >= 1
    }
    const m = { x: (c.pt.x + s.x) / 2, y: (c.pt.y + s.y) / 2 };
    const step = Math.hypot(s.x - c.pt.x, s.y - c.pt.y);
    c.dist += step;
    if (step > 0.2) {                                      // smoothed travel direction, used for the flick tail
      const ux = (s.x - c.pt.x) / step, uy = (s.y - c.pt.y) / step;
      if (!c.dir) c.dir = { x: ux, y: uy };
      else { const dx = c.dir.x * 0.6 + ux * 0.4, dy = c.dir.y * 0.6 + uy * 0.4, dl = Math.hypot(dx, dy) || 1; c.dir = { x: dx / dl, y: dy / dl }; }
    }
    // the width has inertia: it thins quickly when you speed up and fills back out more slowly, so it never jumps
    const tgt = dynW(c.def, base, c.dist, c.pen ? 0 : c.v), w0 = c.w;
    const Lw = Math.max(4, base * (tgt < c.w ? 1.1 : 2.2) * (c.pen ? 0.35 : 1));
    c.w += (tgt - c.w) * (1 - Math.exp(-step / Lw));
    c.base = base;
    seg(c, c.mid, c.pt, s, m, c.w, w0);
    const gw = Math.max(c.w, w0); grow(c, s.x, s.y, gw); grow(c, m.x, m.y, gw);
    c.pt = s; c.mid = m;
  });
});

// ---- dirty box of the stroke being drawn (canvas px): only this part is copied, saved for undo and cleared ----
let _eb = null;
function eraseBuf(L) {
  const W = L.canvas.width, H = L.canvas.height;
  if (!_eb || _eb.canvas.width !== W || _eb.canvas.height !== H) {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    _eb = c.getContext('2d', { willReadFrequently: true });   // same kind of canvas as the layers: copy in and out stays in memory
  }
  return _eb;
}
function grow(c, x, y, w) {
  const pd = w * c.pf + 4 + (c.pad || 0), b = c.bb;
  if (x - pd < b[0]) b[0] = x - pd; if (y - pd < b[1]) b[1] = y - pd;
  if (x + pd > b[2]) b[2] = x + pd; if (y + pd > b[3]) b[3] = y + pd;
}

// draws one piece of the stroke and remembers it, so the end of the stroke can be redrawn tapered when you flick off
function seg(c, mid, pt, s, m, w, w0) {
  if (c.segs) {
    if (c.segs.length > 20000) c.segs = null;                       // absurdly long stroke: skip the taper rather than eat memory
    else c.segs.push([mid.x, mid.y, pt.x, pt.y, s.x, s.y, m.x, m.y, w, w0 == null ? w : w0]);
  }
  segment(c.ctx, c.def, c.col, mid, pt, s, m, w, c.st, w0);
}
// Flick taper: redraw the stroke with the last Lt canvas px (measured along the line you drew) easing down to a point,
// so the tip lands exactly where the finger lifted and the taper follows the curve of the stroke.
function taperEnd(c, Lt) {
  const S = c.segs, n = S.length, dEnd = new Array(n), step = new Array(n);
  let acc = 0;
  for (let i = n - 1; i >= 0; i--) { dEnd[i] = acc; step[i] = Math.hypot(S[i][4] - S[i][2], S[i][5] - S[i][3]); acc += step[i]; }
  Lt = Math.min(Lt, acc * 0.7);
  if (!(Lt > 1)) return;
  const F = d => d >= Lt ? 1 : 1 - Math.pow(1 - d / Lt, 1.6);       // 0 at the tip, 1 where the taper begins (smooth join)
  const b = c.bb;
  c.ctx.clearRect(b[0], b[1], b[2] - b[0], b[3] - b[1]);
  _seed = c.seed; _seeded = true;                                     // same random numbers as the first time: textures before the taper do not change
  const st = newStroke(c.def, c.st && c.st.toneV);
  dot(c.ctx, c.def, c.col, c.p0, c.w00, st);
  for (let i = 0; i < n; i++) {
    const q = S[i], fe = F(dEnd[i]), fs = F(dEnd[i] + step[i]);
    const we = fe < 1 ? Math.max(0.3, q[8] * fe) : q[8], ws = fs < 1 ? Math.max(0.3, q[9] * fs) : q[9];
    segment(c.ctx, c.def, c.col, { x: q[0], y: q[1] }, { x: q[2], y: q[3] }, { x: q[4], y: q[5] }, { x: q[6], y: q[7] }, we, st, ws);
  }
}

const finish = e => {
  if (!cur || e.pointerId !== cur.pid) return;
  const c = cur;
  const idle = e.timeStamp - c.t, v = c.v * Math.max(0, 1 - idle / 90);     // a finger that stopped before lifting is not a flick
  const flickEnd = !c.pen && !c.erase && c.def.press > 0 && brush.flick > 0 && e.type === 'pointerup' && c.segs && v > 0.15;
  if (flickEnd) {
    // 1) glide on to where the finger actually lifted (stabilizer lag), 2) redraw the end of the line so it narrows to a
    //    point exactly there - longer and sharper the faster the flick. Nothing is drawn past the lift point.
    const fl = brush.flick / 60;
    if (brush.stab > 0 && c.last) {
      const t = c.last, a = { x: c.pt.x, y: c.pt.y }, w0 = c.w;
      for (let i = 1; i <= 8; i++) {
        const f = i / 8, ef = 1 - (1 - f) * (1 - f);
        const s = { x: a.x + (t.x - a.x) * ef, y: a.y + (t.y - a.y) * ef };
        const m = { x: (c.pt.x + s.x) / 2, y: (c.pt.y + s.y) / 2 };
        seg(c, c.mid, c.pt, s, m, w0 * (1 - 0.08 * f), c.w);
        grow(c, s.x, s.y, w0); grow(c, m.x, m.y, w0);
        c.w = w0 * (1 - 0.08 * f); c.pt = s; c.mid = m;
      }
    }
    const k = stroke.width / areaCenter().pw / cv.z;            // canvas px per screen px
    const base = c.base || brush.size * c.def.sizeMul;
    const Lt = Math.max(base * 0.8 * Math.min(1, fl), Math.min(60, v * 14 * fl) * k);
    if (c.segs && c.dist > Math.max(6, base * 0.5) && Lt > 1) taperEnd(c, Lt);
  } else if (brush.stab > 0 && cur.last) {          // glide the rest of the way to where the pen actually lifted, tapering off
    const t = cur.last, n = 10, w0 = cur.w, press = cur.def.press, a = { x: cur.pt.x, y: cur.pt.y };
    for (let i = 1; i <= n; i++) {
      const f = i / n, e = 1 - (1 - f) * (1 - f);
      const s = { x: a.x + (t.x - a.x) * e, y: a.y + (t.y - a.y) * e };
      const m = { x: (cur.pt.x + s.x) / 2, y: (cur.pt.y + s.y) / 2 };
      segment(cur.ctx, cur.def, cur.col, cur.mid, cur.pt, s, m, Math.max(0.5, w0 * (1 - press * 0.85 * f)), cur.st);
      grow(cur, s.x, s.y, w0); grow(cur, m.x, m.y, w0);
      cur.pt = s; cur.mid = m;
    }
  }
  const L = cur.layer, W = stroke.width, H = stroke.height;
  const rx0 = Math.max(0, Math.floor(cur.bb[0])), ry0 = Math.max(0, Math.floor(cur.bb[1]));
  const rx1 = Math.min(W, Math.ceil(cur.bb[2])), ry1 = Math.min(H, Math.ceil(cur.bb[3]));
  const rw = rx1 - rx0, rh = ry1 - ry0, has = rw > 0 && rh > 0;
  // undo = only the pixels this stroke can touch (was: two full-canvas getImageData + a 2-million-pixel compare per stroke)
  if (has) pushUndo(L, (cur.erase ? cur.ebuf : L.ctx).getImageData(rx0, ry0, rw, rh), rx0, ry0);
  cur.ctx.restore();
  if (!cur.erase && has) {
    L.ctx.globalCompositeOperation = L.alphaLock ? 'source-atop' : 'source-over';
    L.ctx.globalAlpha = cur.op;
    L.ctx.drawImage(stroke, rx0, ry0, rw, rh, rx0, ry0, rw, rh);
    L.ctx.globalAlpha = 1;
    L.ctx.globalCompositeOperation = 'source-over';
  }
  if (!cur.erase) sctx.clearRect(has ? rx0 : 0, has ? ry0 : 0, has ? rw : W, has ? rh : H);
  cur.ctx.globalAlpha = 1;
  cur.ctx.globalCompositeOperation = 'source-over';
  _seeded = false;
  cur = null;
  thumbLater(L);
};
const thumbQ = new Set();
function thumbLater(L) {                                // layer thumbnails are redrawn once per frame at most, never inside the pointer event
  if (!thumbQ.size) requestAnimationFrame(() => { thumbQ.forEach(drawThumb); thumbQ.clear(); });
  thumbQ.add(L);
}
['pointerup', 'pointercancel'].forEach(t => area.addEventListener(t, finish));

// ---- Start: Paper + one empty layer ----
let paperLayer = makeLayer('Paper', true);
layers.push(paperLayer);
layers.push(makeLayer(`Layer ${++layerCount}`));
setActive(layers[1]);

// ---- Keep the app filling the screen if the page is zoomed out ----
const vv = window.visualViewport;
function fitScreen() {
  dropGeo();
  if (vv && vv.scale < 0.999) {
    Object.assign(document.body.style, { inset: 'auto', left: vv.offsetLeft + 'px', top: vv.offsetTop + 'px', width: vv.width + 'px', height: vv.height + 'px' });
  } else {
    ['inset', 'left', 'top', 'width', 'height'].forEach(p => document.body.style.removeProperty(p));
  }
}
if (vv) { vv.addEventListener('resize', fitScreen); vv.addEventListener('scroll', fitScreen); }
fitScreen();

// ---- Interface view: desktop mode + interface zoom ----
const viewMeta = document.querySelector('meta[name="viewport"]');
const desktopBtn = document.getElementById('desktopBtn');
const zoomBtn = document.querySelector('.toolscroll > .tool[title="Interface zoom"]');
const zoomLabel = document.querySelector('.chip b');
const ZOOMS = [1, 1.25, 1.5, 2];
const DEVICE_W = document.documentElement.clientWidth;   // layout width before any change
const view = { desktop: false, zi: 0 };
try { Object.assign(view, JSON.parse(localStorage.getItem('csp-view') || '{}')); } catch (e) {}

function applyView() {
  const z = ZOOMS[view.zi] || 1;
  const w = Math.round((view.desktop ? 1280 : DEVICE_W) / z);
  const sc = (DEVICE_W / w).toFixed(4);
  viewMeta.setAttribute('content',
    `width=${w}, initial-scale=${sc}, minimum-scale=${sc}, maximum-scale=${sc}, user-scalable=no, viewport-fit=cover`);
  desktopBtn.classList.toggle('on', view.desktop);
  desktopBtn.title = view.desktop ? 'Exit desktop mode' : 'Desktop mode';
  zoomLabel.textContent = Math.round(z * 100) + '%';
  try { localStorage.setItem('csp-view', JSON.stringify(view)); } catch (e) {}
}
desktopBtn.addEventListener('click', () => { view.desktop = !view.desktop; applyView(); });
zoomBtn.addEventListener('click', () => { view.zi = (view.zi + 1) % ZOOMS.length; applyView(); });
applyView();

// ---- Touch position: shift where the pen / finger draws, in screen pixels ----
function openTouchPos() {
  if (document.getElementById('saveDlg')) return;
  const dlg = document.createElement('div');
  dlg.id = 'saveDlg';
  const row = (id, label) => `<label style="display:flex;align-items:center;gap:10px;margin:10px 0;font-size:13px">` +
    `<span style="width:70px">${label}</span><input type="range" id="${id}" min="-120" max="120" step="1" style="flex:1">` +
    `<b id="${id}v" style="width:44px;text-align:right"></b></label>`;
  dlg.innerHTML = `<div class="sd-box" role="dialog" aria-label="Touch position"><div class="sd-head"><b>Touch position</b><button class="sd-x" id="tpX" aria-label="Close">&times;</button></div>` +
    `<div class="sd-body"><div class="sd-info" style="font-size:13px;color:var(--text);text-align:left">If lines land to the right of your stylus tip, drag X to the left (negative) until they meet. Same for up/down with Y. Draw a test line, then adjust.</div>` +
    row('tpX1', 'Left / right') + row('tpY1', 'Up / down') + `</div>` +
    `<div class="sd-foot"><button class="btn" id="tpReset">Reset</button><button class="btn primary" id="tpOk">Done</button></div></div>`;
  document.body.appendChild(dlg);
  const xs = dlg.querySelector('#tpX1'), ys = dlg.querySelector('#tpY1');
  const show = () => { dlg.querySelector('#tpX1v').textContent = touchOff.x + ' px'; dlg.querySelector('#tpY1v').textContent = touchOff.y + ' px'; };
  const save = () => { try { localStorage.setItem('csp-touchoff', JSON.stringify(touchOff)); } catch (e) {} };
  xs.value = touchOff.x; ys.value = touchOff.y; show();
  xs.oninput = () => { touchOff.x = +xs.value; show(); save(); };
  ys.oninput = () => { touchOff.y = +ys.value; show(); save(); };
  dlg.querySelector('#tpReset').onclick = () => { touchOff.x = touchOff.y = 0; xs.value = ys.value = 0; show(); save(); };
  const close = () => { document.removeEventListener('keydown', onKey); dlg.remove(); };
  const onKey = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  dlg.querySelector('#tpX').onclick = dlg.querySelector('#tpOk').onclick = close;
  dlg.addEventListener('pointerdown', e => { if (e.target === dlg) close(); });
}
document.querySelector('.toolscroll > .tool[title="Touch position"]').addEventListener('click', openTouchPos);

// keep floating panels on screen after the view changes
window.addEventListener('resize', () => panels.forEach(p => {
  if (!p.classList.contains('floating') || p.classList.contains('iconified')) return;
  const r = p.getBoundingClientRect();
  p.style.left = Math.max(0, Math.min(r.left, window.innerWidth - 80)) + 'px';
  p.style.top = Math.max(0, Math.min(r.top, window.innerHeight - 40)) + 'px';
}));

// ---- Start with every panel collapsed into a toolbox icon ----
panels.forEach(iconify);
updateDock();

// ================= Export dialog (Krita "Render Animation" style) =================
// Frames = layers built up from the bottom: frame 0 is the paper, the last frame is the full drawing.
const saveBtn = document.querySelector('.cmdbar button[title="Save"]');
const FORMATS = {
  png:  { mime: 'image/png',  ext: 'png',  label: 'PNG image',  alpha: true,  q: false },
  jpeg: { mime: 'image/jpeg', ext: 'jpg',  label: 'JPEG image', alpha: false, q: true },
  webp: { mime: 'image/webp', ext: 'webp', label: 'WebP image', alpha: true,  q: true },
};
if (!document.createElement('canvas').toDataURL('image/webp').startsWith('data:image/webp')) delete FORMATS.webp;
const VIDEO_MIME = window.MediaRecorder && ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m));
const wait = ms => new Promise(r => setTimeout(r, ms));
const cleanName = v => (v.replace(/[\\/:*?"<>|]+/g, '_').trim() || 'Untitled-1');

function flattenImage(w, h, transparent, upTo) {          // layers 0..upTo, opacity + blend kept
  const out = document.createElement('canvas');
  out.width = w; out.height = h;
  const c = out.getContext('2d');
  c.imageSmoothingQuality = 'high';
  if (!transparent) { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); }
  layers.slice(0, upTo + 1).forEach(l => {
    if (!layerShown(l) || (transparent && l === paperLayer)) return;
    c.globalAlpha = l.opacity;
    c.globalCompositeOperation = l.blend === 'normal' ? 'source-over' : l.blend;
    c.drawImage(l.canvas, 0, 0, w, h);
  });
  return out;
}
let toastTimer = 0;
function toast(msg) {
  clearTimeout(toastTimer);                       // an older message's timer must not remove a newer one
  document.querySelectorAll('.toast').forEach(t => t.remove());
  document.body.appendChild(Object.assign(document.createElement('div'), { className: 'toast', textContent: msg }));
  toastTimer = setTimeout(() => document.querySelectorAll('.toast').forEach(t => t.remove()), 5000);
}

function openExportDialog() {
  if (cur || document.getElementById('saveDlg')) return;
  const max = layers.length, W = stroke.width, H = stroke.height, ar = H / W;
  const dlg = document.createElement('div');
  dlg.id = 'saveDlg';
  dlg.innerHTML = `<div class="sd-box" role="dialog" aria-label="Export">
    <div class="sd-head"><b>Export</b><button class="sd-x" id="exX" aria-label="Close">${icon('close')}</button></div>
    <div class="sd-body">
      <fieldset><legend>General</legend><div class="sd-form">
        <label>First frame</label><input type="number" id="exFirst" min="0" max="${max - 1}" value="${max - 1}">
        <label>Last frame</label><input type="number" id="exLast" min="0" max="${max - 1}" value="${max - 1}">
      </div></fieldset>
      <label class="sd-chk"><input type="checkbox" id="exSeq" checked> Export as image sequence</label>
      <div class="sd-form" id="seqBox">
        <label>File format</label><select id="exFmt">${Object.entries(FORMATS).map(([k, f]) => `<option value="${k}">${f.label}</option>`).join('')}</select>
        <label class="q">Quality</label><div class="sd-q q"><input type="range" id="exQ" min="10" max="100" value="90"><b id="exQv">90</b></div>
        <label>Image location</label><div class="sd-name"><input type="text" id="exDir" readonly value="Downloads folder"><button class="sd-ic" id="exPick" title="Choose folder">${icon('open')}</button></div>
        <label>Base name</label><input type="text" id="exBase" value="Untitled-1" autocomplete="off" spellcheck="false">
        <label>Start numbering at</label><input type="number" id="exStart" min="0" value="0">
        <label class="a sd-chk"><input type="checkbox" id="exAlpha"> Transparent background (hide paper)</label>
        <label class="sd-chk"><input type="checkbox" id="exUnique"> Only unique frames</label>
      </div>
      <label class="sd-chk"><input type="checkbox" id="exVid"${VIDEO_MIME ? '' : ' disabled'}> Export as video</label>
      <div class="sd-form off" id="vidBox">
        <label>Width</label><input type="number" id="exW" min="16" max="8192" value="${W}">
        <label>Height</label><input type="number" id="exH" min="16" max="8192" value="${H}">
        <label>FPS</label><input type="number" id="exFps" min="1" max="60" value="2">
        <label>Render as</label><select id="exRender"><option>WebM video</option></select>
        <label>Video name</label><input type="text" id="exVidName" value="Untitled-1" autocomplete="off" spellcheck="false">
      </div>
      <div class="sd-info" id="exInfo"></div>
    </div>
    <div class="sd-foot"><button class="btn primary" id="exOk">OK</button><button class="btn" id="exCancel">Cancel</button><button class="btn" id="exShare">Share</button></div>
  </div>`;
  document.body.appendChild(dlg);
  const $ = id => dlg.querySelector('#' + id);
  const num = (id, lo, hi) => Math.min(hi, Math.max(lo, Math.round(+$(id).value || 0)));
  let dirHandle = null;

  const frames = () => {
    let a = num('exFirst', 0, max - 1), b = num('exLast', 0, max - 1);
    if (a > b) [a, b] = [b, a];
    const out = [];
    for (let k = a; k <= b; k++) if (!($('exUnique').checked && k > a && !layerShown(layers[k]))) out.push(k);
    return out;
  };
  const opts = () => {
    const f = FORMATS[$('exFmt').value];
    return { f, alpha: f.alpha && $('exAlpha').checked, q: $('exQ').value / 100, base: cleanName($('exBase').value), start: num('exStart', 0, 99999) };
  };
  const frameBlob = async (k, o) => embedDpi(await new Promise(r => flattenImage(W, H, o.alpha, k).toBlob(r, o.f.mime, o.q)), o.f.mime);
  const frameName = (i, n, o) => n > 1 ? `${o.base}${String(o.start + i).padStart(4, '0')}.${o.f.ext}` : `${o.base}.${o.f.ext}`;

  function sync() {
    const f = FORMATS[$('exFmt').value], seq = $('exSeq').checked, vid = $('exVid').checked;
    dlg.querySelectorAll('.q').forEach(e => { e.hidden = !f.q; });
    dlg.querySelectorAll('.a').forEach(e => { e.hidden = !f.alpha; });
    $('seqBox').classList.toggle('off', !seq);
    $('vidBox').classList.toggle('off', !vid);
    $('seqBox').querySelectorAll('input,select,button').forEach(e => { e.disabled = !seq; });
    $('vidBox').querySelectorAll('input,select').forEach(e => { e.disabled = !vid; });
    if (!window.showDirectoryPicker) { $('exPick').disabled = true; $('exPick').title = 'Folder choice is not supported here, files go to Downloads'; }
    const n = frames().length, parts = [];
    if (seq) parts.push(`${n} image${n > 1 ? 's' : ''} · ${W} × ${H} px`);
    if (vid) parts.push(`1 video · ${$('exW').value} × ${$('exH').value} px`);
    $('exInfo').textContent = parts.join('  +  ') || 'Nothing selected';
  }
  async function saveBlob(blob, name) {
    if (dirHandle) {
      const w = await (await dirHandle.getFileHandle(name, { create: true })).createWritable();
      await w.write(blob); await w.close();
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 15000);
    await wait(300);
  }
  async function exportVideo(fr) {
    const w = num('exW', 16, 8192), h = num('exH', 16, 8192), fps = num('exFps', 1, 60);
    const out = document.createElement('canvas');
    out.width = w; out.height = h;
    const ctx = out.getContext('2d');
    const rec = new MediaRecorder(out.captureStream(fps), { mimeType: VIDEO_MIME });
    const chunks = [], done = new Promise(r => { rec.onstop = r; });
    rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    rec.start();
    for (let i = 0; i < fr.length; i++) {
      $('exInfo').textContent = `Encoding video ${i + 1} / ${fr.length}…`;
      ctx.drawImage(flattenImage(w, h, false, fr[i]), 0, 0);
      await wait(1000 / fps);
    }
    await wait(1000 / fps);
    rec.stop(); await done;
    await saveBlob(new Blob(chunks, { type: 'video/webm' }), cleanName($('exVidName').value) + '.webm');
  }
  const onKey = e => { if (e.key === 'Escape') close(); };
  function close() { document.removeEventListener('keydown', onKey); dlg.remove(); }
  document.addEventListener('keydown', onKey);

  dlg.addEventListener('input', sync);
  dlg.addEventListener('change', sync);
  $('exQ').addEventListener('input', () => { $('exQv').textContent = $('exQ').value; });
  $('exW').addEventListener('input', () => { $('exH').value = Math.round($('exW').value * ar); });
  $('exH').addEventListener('input', () => { $('exW').value = Math.round($('exH').value / ar); });
  $('exX').onclick = $('exCancel').onclick = close;
  dlg.addEventListener('pointerdown', e => { if (e.target === dlg) close(); });
  $('exPick').onclick = async () => {
    try { dirHandle = await showDirectoryPicker({ mode: 'readwrite' }); $('exDir').value = dirHandle.name; } catch (e) {}
  };

  $('exOk').onclick = async () => {
    const seq = $('exSeq').checked, vid = $('exVid').checked, fr = frames();
    if (!seq && !vid) return toast('Choose image sequence or video.');
    $('exOk').disabled = true;
    try {
      if (seq) {
        const o = opts();
        for (let i = 0; i < fr.length; i++) {
          $('exInfo').textContent = `Rendering ${i + 1} / ${fr.length}…`;
          await saveBlob(await frameBlob(fr[i], o), frameName(i, fr.length, o));
        }
      }
      if (vid) await exportVideo(fr);
      close();
      toast(dirHandle ? 'Export finished.' : 'Export started. If nothing downloads, try Share.');
    } catch (e) {
      toast('Export failed: ' + (e.message || e));
      $('exOk').disabled = false; sync();
    }
  };
  if (!navigator.share) $('exShare').hidden = true;
  $('exShare').onclick = async () => {
    const o = opts(), fr = frames(), files = [];
    for (let i = 0; i < fr.length; i++) files.push(new File([await frameBlob(fr[i], o)], frameName(i, fr.length, o), { type: o.f.mime }));
    try { await navigator.share({ files, title: files[0].name }); close(); }
    catch (e) { if (e.name !== 'AbortError') toast('Sharing is not available here. Use OK instead.'); }
  };
  sync();
}
saveBtn.addEventListener('click', openExportDialog);
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); openExportDialog(); }
});

// ================= Color wheel (hue ring + saturation/value square + H S V sliders) =================
const fgEl = document.querySelector('.swatch .fg'), bgEl = document.querySelector('.swatch .bg');
const wheel = document.querySelector('.wheel'), svBox = wheel.querySelector('.sv');
const svDot = svBox.firstElementChild, hueDot = wheel.querySelector('.hm');
const hsv = { h: 0, s: 0, v: 0 };
const RANGE = { h: 360, s: 100, v: 100 };
const cSliders = {};
document.querySelectorAll('.rgb .slider[data-c]').forEach(el => {
  cSliders[el.dataset.c] = { el, fill: el.firstElementChild, out: el.nextElementSibling };
});
function hsv2rgb(h, s, v) {
  s /= 100; v /= 100;
  const f = n => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return [f(5), f(3), f(1)].map(x => Math.round(x * 255));
}
function rgb2hsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d) h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s: mx ? d / mx * 100 : 0, v: mx * 100 };
}
function paintColor() {
  fgEl.style.background = `rgb(${hsv2rgb(hsv.h, hsv.s, hsv.v)})`;
  wheel.style.setProperty('--hue', Math.round(hsv.h));
  svDot.style.left = hsv.s + '%';
  svDot.style.top = 100 - hsv.v + '%';
  hueDot.style.transform = `rotate(${hsv.h}deg) translateY(-51px)`;
  Object.entries(cSliders).forEach(([k, c]) => {
    c.fill.style.setProperty('--v', hsv[k] / RANGE[k] * 100 + '%');
    c.out.textContent = Math.round(hsv[k]);
  });
}
function loadFromFg() {
  const o = rgb2hsv(...toRGB(fgColor()));
  if (o.s > 0.5 && o.v > 0.5) hsv.h = o.h;          // keep the old hue for greys
  hsv.s = o.s; hsv.v = o.v;
  paintColor();
}
let wdrag = null;
function wheelAt(e) {
  if (wdrag === 'hue') {
    const r = wheel.getBoundingClientRect();
    hsv.h = (Math.atan2(e.clientX - r.left - r.width / 2, -(e.clientY - r.top - r.height / 2)) * 180 / Math.PI + 360) % 360;
  } else {
    const b = svBox.getBoundingClientRect();
    hsv.s = clamp((e.clientX - b.left) / b.width, 0, 1) * 100;
    hsv.v = (1 - clamp((e.clientY - b.top) / b.height, 0, 1)) * 100;
  }
  paintColor();
}
wheel.addEventListener('pointerdown', e => {
  const r = wheel.getBoundingClientRect();
  const onRing = Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2) >= r.width * 0.38;
  wdrag = e.target.closest('.sv') ? 'sv' : onRing ? 'hue' : null;
  if (!wdrag) return;
  wheel.setPointerCapture(e.pointerId);
  wheelAt(e);
});
wheel.addEventListener('pointermove', e => { if (wdrag) wheelAt(e); });
['pointerup', 'pointercancel'].forEach(t => wheel.addEventListener(t, () => { wdrag = null; }));
Object.entries(cSliders).forEach(([k, c]) => {
  let down = false;
  const at = e => {
    const r = c.el.getBoundingClientRect();
    hsv[k] = clamp((e.clientX - r.left) / r.width, 0, 1) * RANGE[k];
    paintColor();
  };
  c.el.addEventListener('pointerdown', e => { down = true; c.el.setPointerCapture(e.pointerId); at(e); });
  c.el.addEventListener('pointermove', e => { if (down) at(e); });
  ['pointerup', 'pointercancel'].forEach(t => c.el.addEventListener(t, () => { down = false; }));
});
document.querySelector('.swatch').addEventListener('click', () => {   // tap the swatch to swap colours
  const a = getComputedStyle(fgEl).backgroundColor, b = getComputedStyle(bgEl).backgroundColor;
  fgEl.style.background = b; bgEl.style.background = a;
  loadFromFg();
});
loadFromFg();

// ================= Bucket (Fill) tool =================
const fillOpt = { ref: 'layer', tol: 20, expand: 0 };
document.querySelectorAll('.tooloptions .slider[data-f]').forEach(s => {
  const key = s.dataset.f, max = key === 'expand' ? 30 : 100, fill = s.firstElementChild, out = s.nextElementSibling;
  let down = false;
  const set = v => {
    v = clamp(v, 0, 1);
    fill.style.setProperty('--v', v * 100 + '%');
    fillOpt[key] = Math.round(v * max);
    out.textContent = fillOpt[key];
  };
  const at = e => { const r = s.getBoundingClientRect(); set((e.clientX - r.left) / r.width); };
  s.addEventListener('pointerdown', e => { down = true; s.setPointerCapture(e.pointerId); at(e); });
  s.addEventListener('pointermove', e => { if (down) at(e); });
  ['pointerup', 'pointercancel'].forEach(t => s.addEventListener(t, () => { down = false; }));
  set(fillOpt[key] / max);
});
document.getElementById('fillRef').addEventListener('change', e => { fillOpt.ref = e.target.value; });

function floodFill(ref, W, H, sx, sy, tol) {          // scanline fill over the reference image
  const d = ref.data, mask = new Uint8Array(W * H);
  const si = (sy * W + sx) * 4, r0 = d[si], g0 = d[si + 1], b0 = d[si + 2], a0 = d[si + 3];
  const match = i => {
    const j = i * 4;
    return Math.abs(d[j] - r0) <= tol && Math.abs(d[j + 1] - g0) <= tol && Math.abs(d[j + 2] - b0) <= tol && Math.abs(d[j + 3] - a0) <= tol;
  };
  const stack = [sx, sy];
  let x0 = W, x1 = 0, y0 = H, y1 = 0;
  while (stack.length) {
    const y = stack.pop(), x = stack.pop(), row = y * W;
    if (mask[row + x] || !match(row + x)) continue;
    let l = x, r = x;
    while (l > 0 && !mask[row + l - 1] && match(row + l - 1)) l--;
    while (r < W - 1 && !mask[row + r + 1] && match(row + r + 1)) r++;
    for (let i = l; i <= r; i++) mask[row + i] = 1;
    if (l < x0) x0 = l; if (r > x1) x1 = r; if (y < y0) y0 = y; if (y > y1) y1 = y;
    for (const ny of [y - 1, y + 1]) {
      if (ny < 0 || ny >= H) continue;
      let run = false;
      for (let i = l; i <= r; i++) {
        const ok = !mask[ny * W + i] && match(ny * W + i);
        if (ok && !run) { stack.push(i, ny); run = true; } else if (!ok) run = false;
      }
    }
  }
  return { mask, box: [x0, y0, x1, y1] };
}
function expandMask(mask, W, H, box, n) {             // grow the filled area by n pixels
  let [x0, y0, x1, y1] = box;
  for (let k = 0; k < n; k++) {
    const prev = mask.slice(), diag = k % 2 === 0;    // alternate 8/4 neighbours for a round-ish grow
    x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1); x1 = Math.min(W - 1, x1 + 1); y1 = Math.min(H - 1, y1 + 1);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * W + x;
      if (prev[i]) continue;
      if ((x > 0 && prev[i - 1]) || (x < W - 1 && prev[i + 1]) || (y > 0 && prev[i - W]) || (y < H - 1 && prev[i + W]) ||
          (diag && ((x > 0 && y > 0 && prev[i - W - 1]) || (x < W - 1 && y > 0 && prev[i - W + 1]) ||
                    (x > 0 && y < H - 1 && prev[i + W - 1]) || (x < W - 1 && y < H - 1 && prev[i + W + 1])))) mask[i] = 1;
    }
  }
  return [x0, y0, x1, y1];
}
function fillAt(p) {
  const L = activeLayer, W = stroke.width, H = stroke.height;
  const x = Math.floor(p.x), y = Math.floor(p.y);
  if (isVec(L)) { toast('This is a vector layer (manga panel or text). Add a new layer to fill.'); return; }
  if (!L.visible || L.lock || x < 0 || y < 0 || x >= W || y >= H) return;
  const before = snap(L);
  const ref = fillOpt.ref === 'all'
    ? flattenImage(W, H, false, layers.length - 1).getContext('2d').getImageData(0, 0, W, H)
    : before;
  const { mask, box } = floodFill(ref, W, H, x, y, Math.round(fillOpt.tol * 2.55));
  const b = expandMask(mask, W, H, box, fillOpt.expand);
  const out = new ImageData(new Uint8ClampedArray(before.data), W, H), d = out.data;
  const [r, g, bl] = toRGB(fgColor());
  for (let yy = b[1]; yy <= b[3]; yy++) for (let xx = b[0]; xx <= b[2]; xx++) {
    const i = yy * W + xx;
    if (!mask[i]) continue;
    const j = i * 4;
    if (L.alphaLock && d[j + 3] === 0) continue;
    d[j] = r; d[j + 1] = g; d[j + 2] = bl; d[j + 3] = 255;
  }
  pushUndo(L, before);
  putPixels(L, out);
  drawThumb(L);
}


// ================= File menu: New canvas / Import image / Export =================
const fileBtn = document.querySelector('.cmdbar button[title="New"]');
const openBtn = document.querySelector('.cmdbar button[title="Open"]');
fileBtn.title = 'File';
openBtn.title = 'Import image';
const canvasInfoEl = [...document.querySelectorAll('.status span')].find(el => el.textContent.startsWith('Canvas'));
let docDpi = 150;                                       // resolution of the document (the starting A4 canvas is 150 dpi)
const updateCanvasInfo = () => { if (canvasInfoEl) canvasInfoEl.textContent = `Canvas: ${stroke.width} × ${stroke.height} px · ${docDpi} dpi`; };
// write the dpi into exported PNG (pHYs chunk) and JPEG (JFIF header) files so other programs print them at the right size
const crcTable = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = bytes => { let c = 0xFFFFFFFF; for (const b of bytes) c = crcTable[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
async function embedDpi(blob, mime) {
  if (!blob || (mime !== 'image/png' && mime !== 'image/jpeg')) return blob;
  try {
    const buf = new Uint8Array(await blob.arrayBuffer());
    if (mime === 'image/png') {
      if (String.fromCharCode(...buf.subarray(33, 120)).includes('pHYs')) return blob;
      const ppm = Math.round(docDpi / 0.0254), chunk = new Uint8Array(21), dv = new DataView(chunk.buffer);
      dv.setUint32(0, 9); chunk.set([0x70, 0x48, 0x59, 0x73], 4);                  // length 9, type 'pHYs'
      dv.setUint32(8, ppm); dv.setUint32(12, ppm); chunk[16] = 1;                  // pixels per metre, unit = metre
      dv.setUint32(17, crc32(chunk.subarray(4, 17)));
      const out = new Uint8Array(buf.length + 21);
      out.set(buf.subarray(0, 33)); out.set(chunk, 33); out.set(buf.subarray(33), 54);   // right after the 33-byte signature + IHDR
      return new Blob([out], { type: mime });
    }
    if (buf[2] === 0xFF && buf[3] === 0xE0 && buf[6] === 0x4A && buf[7] === 0x46) {     // JPEG with a JFIF header
      buf[13] = 1; buf[14] = docDpi >> 8; buf[15] = docDpi & 255; buf[16] = docDpi >> 8; buf[17] = docDpi & 255;
      return new Blob([buf], { type: mime });
    }
  } catch (e) {}
  return blob;
}
updateCanvasInfo();

// --- New canvas ---
const MAX_SIDE = 4096, MAX_PIXELS = 16e6;
function newCanvas(w, h, transparent, dpi) {
  if (dpi) docDpi = dpi;
  cancelStroke(); pan = null; rotDrag = null; fillTap = null;
  layers.forEach(l => l.canvas.remove());
  layers.length = 0;
  stroke.width = w; stroke.height = h;
  setSel(null); syncSelSvg();                     // also clears the live-stroke overlay
  layerCount = 0; selTextId = null; textLayerCount = 0;
  docExt.load();
  paperLayer = makeLayer('Paper', true);
  paperLayer.visible = !transparent;
  layers.push(paperLayer);
  layers.push(makeLayer(`Layer ${++layerCount}`));
  undoStack.length = 0; redoStack.length = 0;
  updateHistoryBtns();
  setActive(layers[1]);
  cv.z = 1; cv.rot = 0; cv.tx = cv.ty = 0;
  fitPaper();
  updateCanvasInfo();
}

function openNewCanvasDialog() {
  if (cur || document.getElementById('saveDlg')) return;
  // [name, width px, height px, dpi]
  const PRESETS = [['A4 · 150 dpi', 1240, 1754, 150], ['A4 · 350 dpi', 2480, 3508, 350], ['A4 landscape', 1754, 1240, 150],
                   ['Square', 1500, 1500, 150], ['HD 1080p', 1920, 1080, 72], ['Phone screen', 1080, 1920, 72]];
  const PER_IN = { in: 1, cm: 2.54, mm: 25.4 }, DEC = { px: 0, in: 4, cm: 3, mm: 2 };
  const dlg = document.createElement('div');
  dlg.id = 'saveDlg';
  dlg.innerHTML = `<div class="sd-box" role="dialog" aria-label="New canvas">
    <div class="sd-head"><b>New canvas</b><button class="sd-x" id="ncX" aria-label="Close">${icon('close')}</button></div>
    <div class="sd-body">
      <div class="sd-form">
        <label>Name</label>
        <input type="text" id="ncName" maxlength="60" placeholder="Illustration ${ymd()}" autocomplete="off">
        <label>Preset</label>
        <select id="ncPre">${PRESETS.map((p, i) => `<option value="${i}">${p[0]} (${p[1]} × ${p[2]})</option>`).join('')}<option value="c">Custom</option></select>
        <label>Unit</label>
        <select id="ncUnit"><option value="px">Pixels</option><option value="mm">Millimetres</option><option value="cm">Centimetres</option><option value="in">Inches</option></select>
        <label id="ncWL">Width (px)</label><input type="number" id="ncW" step="any">
        <label id="ncHL">Height (px)</label><input type="number" id="ncH" step="any">
        <label>Resolution (dpi)</label><input type="number" id="ncDpi" min="10" max="1200" step="1" value="${PRESETS[0][3]}">
        <label>Background</label>
        <select id="ncBg"><option value="w">White paper</option><option value="t">Transparent</option></select>
      </div>
      <div class="sd-info" id="ncInfo"></div>
    </div>
    <div class="sd-foot"><button class="btn primary" id="ncOk">Create</button><button class="btn" id="ncCancel">Cancel</button></div>
  </div>`;
  document.body.appendChild(dlg);
  const $ = id => dlg.querySelector('#' + id);
  let unit = 'px', px = { w: PRESETS[0][1], h: PRESETS[0][2] };           // pixel size is the truth; the boxes show it in the chosen unit
  const dpiVal = () => Math.round(+$('ncDpi').value) || 0;
  const fromUnit = v => unit === 'px' ? Math.round(v) : Math.round(v / PER_IN[unit] * dpiVal());
  const toUnit = n => unit === 'px' ? n : +(n / (dpiVal() || 1) * PER_IN[unit]).toFixed(DEC[unit]);
  const valid = ({ w, h }, d) => w >= 16 && h >= 16 && w <= MAX_SIDE && h <= MAX_SIDE && w * h <= MAX_PIXELS && d >= 10 && d <= 1200;
  function show() {
    $('ncW').value = toUnit(px.w); $('ncH').value = toUnit(px.h);
    $('ncWL').textContent = `Width (${unit})`; $('ncHL').textContent = `Height (${unit})`;
  }
  function sync() {
    const d = dpiVal(), ok = valid(px, d);
    $('ncOk').disabled = !ok;
    $('ncInfo').textContent = ok
      ? `${px.w} × ${px.h} px · ${(px.w / d * 25.4).toFixed(0)} × ${(px.h / d * 25.4).toFixed(0)} mm at ${d} dpi · ${(px.w * px.h / 1e6).toFixed(1)} MP · your current work is saved automatically`
      : d < 10 || d > 1200 ? 'Resolution must be 10–1200 dpi'
      : `Size must be 16–${MAX_SIDE} px per side and at most ${MAX_PIXELS / 1e6} megapixels`;
  }
  const onKey = e => { if (e.key === 'Escape') close(); };
  function close() { document.removeEventListener('keydown', onKey); dlg.remove(); }
  document.addEventListener('keydown', onKey);
  $('ncPre').addEventListener('change', () => {
    const p = PRESETS[$('ncPre').value];
    if (p) { px = { w: p[1], h: p[2] }; $('ncDpi').value = p[3]; show(); }
    sync();
  });
  $('ncUnit').addEventListener('change', () => { unit = $('ncUnit').value; show(); sync(); });
  $('ncW').addEventListener('input', () => { px.w = fromUnit(+$('ncW').value); $('ncPre').value = 'c'; sync(); });
  $('ncH').addEventListener('input', () => { px.h = fromUnit(+$('ncH').value); $('ncPre').value = 'c'; sync(); });
  $('ncDpi').addEventListener('input', () => {            // physical units keep their size (so the pixels change); in px the pixels stay
    if (unit !== 'px') { px.w = fromUnit(+$('ncW').value); px.h = fromUnit(+$('ncH').value); }
    $('ncPre').value = 'c'; sync();
  });
  $('ncX').onclick = $('ncCancel').onclick = close;
  dlg.addEventListener('pointerdown', e => { if (e.target === dlg) close(); });
  $('ncOk').onclick = () => {
    const d = dpiVal();
    if (!valid(px, d)) return;
    newWork(px.w, px.h, d, $('ncBg').value === 't', $('ncName').value.trim());
    close();
    toast(`New canvas ${px.w} × ${px.h} px · ${d} dpi`);
  };
  show(); sync();
}

// --- Import image(s) as new layers ---
const importInput = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', multiple: true });
importInput.hidden = true;
document.body.appendChild(importInput);

// Import settings: how a picture is placed on the canvas (saved on this device)
const impCfg = { mode: 'fit', pos: 'center', ask: true };
try { Object.assign(impCfg, JSON.parse(localStorage.getItem('mp-import') || '{}')); } catch (e) {}
const saveImpCfg = () => { try { localStorage.setItem('mp-import', JSON.stringify(impCfg)); } catch (e) {} };

// Read picked files into memory right away. Phone pickers hand out files that can stop being readable once the picker closes
// or the input is cleared, and the import dialog makes us wait before decoding.
function sniffType(b) {
  const u = new Uint8Array(b.slice(0, 16)), a = (o, t) => [...t].every((c, i) => u[o + i] === c.charCodeAt(0));
  if (u[0] === 0x89 && a(1, 'PNG')) return 'image/png';
  if (u[0] === 0xFF && u[1] === 0xD8) return 'image/jpeg';
  if (a(0, 'GIF8')) return 'image/gif';
  if (a(0, 'RIFF') && a(8, 'WEBP')) return 'image/webp';
  if (a(0, 'BM')) return 'image/bmp';
  if (a(4, 'ftypavif')) return 'image/avif';
  return '';
}
function snapshotFiles(list) {
  return Promise.all([...list].map(async f => {
    try {
      const buf = await f.arrayBuffer();
      return new File([buf], f.name || 'image', { type: f.type || sniffType(buf), lastModified: f.lastModified });
    } catch (e) { return f; }
  }));
}
// Decode a picture file, trying several ways (some devices / formats fail with one of them); huge photos are decoded smaller
async function decodeImage(file) {
  let last = null;
  const tryIt = async fn => { try { return await fn(); } catch (e) { last = e; return null; } };
  const viaImg = src => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('the browser could not decode it')); im.src = src; });
  let img = null;
  if (window.createImageBitmap) {
    img = await tryIt(() => createImageBitmap(file, { imageOrientation: 'from-image' }))
       || await tryIt(() => createImageBitmap(file));
    if (img) return img;
  }
  const url = URL.createObjectURL(file);
  try {
    img = await tryIt(() => viaImg(url));
    if (img) return img;
    img = await tryIt(async () => {
      const data = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => rej(new Error('the file could not be read')); fr.readAsDataURL(file); });
      return await viaImg(data);
    });
    if (img) return img;
  } finally { setTimeout(() => URL.revokeObjectURL(url), 10000); }
  if (window.createImageBitmap) {                           // very large photo: ask the decoder for a smaller copy
    for (const rw of [4096, 2560, 1600]) {
      img = await tryIt(() => createImageBitmap(file, { resizeWidth: rw, resizeQuality: 'medium' }));
      if (img) return img;
    }
  }
  throw last || new Error('unknown picture format');
}
function addImageLayer(img, fileName, cfg = impCfg) {
  const W = stroke.width, H = stroke.height;
  const iw = img.width || img.naturalWidth, ih = img.height || img.naturalHeight;
  if (!iw || !ih) throw new Error('empty image');
  let w, h;
  if (cfg.mode === 'stretch') { w = W; h = H; }
  else if (cfg.mode === 'fill') { const k = Math.max(W / iw, H / ih); w = iw * k; h = ih * k; }
  else if (cfg.mode === 'shrink') { const k = Math.min(W / iw, H / ih, 1); w = iw * k; h = ih * k; }
  else if (cfg.mode === 'original') { w = iw; h = ih; }
  else { const k = Math.min(W / iw, H / ih); w = iw * k; h = ih * k; }        // fit: shrink or enlarge
  const x = cfg.pos === 'topleft' ? 0 : (W - w) / 2, y = cfg.pos === 'topleft' ? 0 : (H - h) / 2;
  const l = makeLayer(fileName.replace(/\.[^.]+$/, '') || 'Image');
  l.ctx.imageSmoothingEnabled = true;
  l.ctx.imageSmoothingQuality = 'high';
  l.ctx.drawImage(img, x, y, w, h);
  if (img.close) img.close();
  insertLayerAbove(l);
  setActive(l);
}

// dialog: choose how to place the picture. withFiles=false -> only edit the saved settings
function importDialog(count, withFiles) {
  return new Promise(res => {
    const dlg = document.createElement('div');
    dlg.id = 'saveDlg';
    const t = withFiles ? `Import ${count} image${count > 1 ? 's' : ''}` : 'Import settings';
    dlg.innerHTML = `<div class="sd-box" role="dialog" aria-label="${t}"><div class="sd-head"><b>${t}</b><button class="sd-x" id="ipX" aria-label="Close">&times;</button></div>` +
      `<div class="sd-body" style="display:flex;flex-direction:column;gap:12px;font-size:13px;padding:12px 14px">` +
      `<label style="display:flex;flex-direction:column;gap:4px">Size<select id="ipMode">` +
      `<option value="fit">Fit to canvas (enlarge or shrink)</option><option value="shrink">Fit, only shrink big pictures</option>` +
      `<option value="fill">Fill canvas (crop the edges)</option><option value="stretch">Stretch to canvas</option>` +
      `<option value="original">Original size (1 : 1)</option></select></label>` +
      `<label style="display:flex;flex-direction:column;gap:4px">Position<select id="ipPos"><option value="center">Centered</option><option value="topleft">Top left</option></select></label>` +
      `<label style="display:flex;align-items:center;gap:8px"><input type="checkbox" id="ipAsk"> Ask me every time I import</label>` +
      `<div style="color:var(--muted);font-size:12px">Each picture becomes a new layer. Use Move layer or the selection handles to adjust it afterwards.</div></div>` +
      `<div class="sd-foot"><button class="btn primary" id="ipOk">${withFiles ? 'Import' : 'Done'}</button><button class="btn" id="ipNo">Cancel</button></div></div>`;
    document.body.appendChild(dlg);
    const $ = id => dlg.querySelector('#' + id);
    $('ipMode').value = impCfg.mode; $('ipPos').value = impCfg.pos; $('ipAsk').checked = impCfg.ask;
    const onKey = e => { if (e.key === 'Escape') done(false); };
    const done = ok => {
      document.removeEventListener('keydown', onKey);
      if (ok) { impCfg.mode = $('ipMode').value; impCfg.pos = $('ipPos').value; impCfg.ask = $('ipAsk').checked; saveImpCfg(); }
      dlg.remove(); res(ok);
    };
    document.addEventListener('keydown', onKey);
    $('ipX').onclick = $('ipNo').onclick = () => done(false);
    $('ipOk').onclick = () => done(true);
    dlg.addEventListener('pointerdown', e => { if (e.target === dlg) done(false); });
  });
}

// import a list of picture files as new layers (from the file picker, drag & drop or paste)
let importing = false;
async function importFiles(list, askFirst = true) {
  const all = [...list];
  const files = all.filter(f => (f.type || '').startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp|avif|svg|heic|heif|tiff?)$/i.test(f.name || ''));
  if (!files.length) { if (all.length) toast('That is not a picture file.'); return; }
  if (importing) return;
  if (askFirst && impCfg.ask && !(await importDialog(files.length, true))) return;
  importing = true;
  let n = 0, why = ''; const bad = [];
  try {
    for (const f of files) {
      try { addImageLayer(await decodeImage(f), f.name || 'Image'); n++; }
      catch (e) { bad.push(f.name || 'image'); why = (e && e.message) || ''; }
    }
  } finally { importing = false; }
  const heic = bad.some(x => /\.(heic|heif)$/i.test(x));
  toast((n ? `Imported ${n} image${n > 1 ? 's' : ''} as new layer${n > 1 ? 's' : ''}` : 'Could not read that image' + (why ? ` (${why})` : '')) +
        (bad.length && n ? ` · ${bad.length} failed` : '') + (heic ? ' · HEIC photos are not supported here, save them as JPG or PNG first' : ''));
}
importInput.addEventListener('change', async () => { const raw = [...importInput.files]; const f = await snapshotFiles(raw); importInput.value = ''; importFiles(f); });
// drag & drop and paste
document.addEventListener('dragover', e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
document.addEventListener('drop', e => { if (e.dataTransfer && e.dataTransfer.files.length) { e.preventDefault(); snapshotFiles(e.dataTransfer.files).then(f => importFiles(f)); } });
document.addEventListener('paste', e => {
  if (/input|textarea|select/i.test((e.target.tagName || '')) || e.target.isContentEditable) return;
  const f = [...((e.clipboardData && e.clipboardData.files) || [])];
  if (f.length) { e.preventDefault(); snapshotFiles(f).then(g => importFiles(g)); }
});
openBtn.addEventListener('click', () => importInput.click());

// --- The menu itself ---
let fileMenu = null;
function closeFileMenu() {
  if (!fileMenu) return;
  fileMenu.remove(); fileMenu = null;
  fileBtn.classList.remove('on');
}
function openFileMenu() {
  if (fileMenu) { closeFileMenu(); return; }
  const r = fileBtn.getBoundingClientRect();
  fileMenu = document.createElement('div');
  fileMenu.className = 'filemenu';
  fileMenu.style.left = Math.max(4, r.left) + 'px';
  fileMenu.style.top = r.bottom + 4 + 'px';
  [['home', 'Works menu', showLauncher],
   ['new', 'New canvas…', openNewCanvasDialog],
   ['import', 'Import image…', () => importInput.click()],
   ['import', 'Import settings…', () => importDialog(0, false)],
   ['export', 'Export…', openExportDialog]].forEach(([ic, label, fn]) => {
    const b = document.createElement('button');
    b.className = 'fm-item';
    b.innerHTML = `${icon(ic)}<span>${label}</span>`;
    b.addEventListener('click', () => { closeFileMenu(); fn(); });
    fileMenu.appendChild(b);
  });
  document.body.appendChild(fileMenu);
  fileBtn.classList.add('on');
}
fileBtn.addEventListener('click', openFileMenu);
document.addEventListener('pointerdown', e => {
  if (fileMenu && !fileMenu.contains(e.target) && !fileBtn.contains(e.target)) closeFileMenu();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeFileMenu(); });


// ================= More tools: Eyedropper, Gradient, Figure, Text, Balloon, Frame, Selection, Move layer =================
var xReady;
const XT = new Set(['Eyedropper', 'Gradient', 'Figure', 'Text', 'Balloon', 'Manga panel', 'Selection', 'Move layer']);
const optBox = document.querySelector('.tooloptions');
const bgColor = () => getComputedStyle(bgEl).backgroundColor;
const $v = id => document.getElementById(id).value;
const FONTS = { sans: 'system-ui, "Segoe UI", sans-serif', serif: 'Georgia, "Times New Roman", serif',
                mono: 'ui-monospace, Menlo, Consolas, monospace', hand: '"Comic Sans MS", "Segoe Print", cursive' };
let td = null, mangaCount = 0, mangaIdx = -1;

// --- option rows (shown only for the matching tool) ---
const optSel = (id, opts) => `<select id="${id}">${opts.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select>`;
function addXOpt(tools, html) {
  const d = document.createElement('div');
  d.className = 'opt xopt'; d.dataset.tools = tools; d.innerHTML = html;
  optBox.appendChild(d);
}
addXOpt('Eyedropper', '<label>Sample</label>' + optSel('eSrc', [['all', 'All layers'], ['layer', 'Current layer']]));
addXOpt('Gradient', '<label>Type</label>' + optSel('gType', [['linear', 'Linear'], ['radial', 'Radial']]));
addXOpt('Gradient', '<label>Colors</label>' + optSel('gCol', [['bg', 'Front → Back'], ['trans', 'Front → Clear']]));
addXOpt('Figure', '<label>Shape</label>' + optSel('fShape', [['line', 'Line'], ['rect', 'Rectangle'], ['ellipse', 'Ellipse'], ['tri', 'Triangle']]));
addXOpt('Figure', '<label>Style</label>' + optSel('fStyle', [['outline', 'Outline'], ['filled', 'Filled'], ['both', 'Fill + outline']]));
addXOpt('Selection', '<label>Shape</label>' + optSel('sShape', [['rect', 'Rectangle'], ['ellipse', 'Ellipse'], ['lasso', 'Lasso']]));
addXOpt('Selection', '<button class="xbtn" data-sa="fill">Fill</button><button class="xbtn" data-sa="del">Delete</button><button class="xbtn" data-sa="inv">Invert</button><button class="xbtn" data-sa="none">Deselect</button>');
addXOpt('Selection', '<label>Lasso an area · drag inside to move · round handle rotates · corner squares zoom</label>');
addXOpt('Balloon', '<label>Shape</label>' + optSel('bShape', [['oval', 'Oval'], ['round', 'Rounded'], ['burst', 'Burst']]));
addXOpt('Balloon', '<label>Tail</label>' + optSel('bTail', [['l', 'Bottom left'], ['r', 'Bottom right'], ['n', 'None']]));
addXOpt('Manga panel', '<label>Horizontal gutter</label><input type="number" id="mGutH" min="0" max="300" value="24">');
addXOpt('Manga panel', '<label>Vertical gutter</label><input type="number" id="mGutV" min="0" max="300" value="16">');
addXOpt('Manga panel', '<label>Diagonal gutter</label><input type="number" id="mGutD" min="0" max="300" value="24">');
addXOpt('Manga panel', '<label>Border</label><input type="number" id="mBor" min="1" max="60" value="6">');
addXOpt('Manga panel', '<label><input type="checkbox" id="mFill"> White fill</label>');
addXOpt('Manga panel', '<button class="xbtn" data-ma="del">Delete panel</button><button class="xbtn" data-ma="new">New page</button><button class="xbtn" data-ma="reset">Reset</button><button class="xbtn" data-ma="ras">Rasterize</button>');
addXOpt('Manga panel', '<label>Drag across a panel to slice · tap to select</label>');
addXOpt('Text', '<button class="xbtn" id="tFontBtn" data-ta="font">Font · Comic Neue</button>');
addXOpt('Text', '<label>Style</label>' + optSel('tStyle', [['', 'Regular'], ['bold', 'Bold'], ['italic', 'Italic'], ['italic bold', 'Bold italic']]));
addXOpt('Text', '<label>Align</label>' + optSel('tAlign', [['center', 'Center'], ['left', 'Left'], ['right', 'Right']]));
addXOpt('Text', '<label>Size</label><input type="number" id="tSize" min="8" max="800" value="64"><input type="range" id="tSizeR" min="8" max="400" value="64">');
addXOpt('Text', '<label>Rotate °</label><input type="number" id="tRot" min="-180" max="180" value="0"><input type="range" id="tRotR" min="-180" max="180" value="0">');
addXOpt('Text', '<button class="xbtn" data-ta="edit">Edit text</button><button class="xbtn" data-ta="ch">Center H</button><button class="xbtn" data-ta="cv">Center V</button><button class="xbtn" data-ta="color">Color</button><button class="xbtn" data-ta="del">Delete</button><button class="xbtn" data-ta="ras">Rasterize</button><button class="xbtn" data-ta="load">Add font / .zip</button>');
addXOpt('Text', '<label>Tap to add · tap text to select · drag to move · round handle rotates · square handle resizes</label>');

function applyXOpts(name) {
  if (name === 'Manga panel') ensureMangaLayer();      // tapping the tool gives you a big panel to slice
  let shown = 0;
  document.querySelectorAll('.xopt').forEach(el => {
    const on = el.dataset.tools.split(',').includes(name);
    el.classList.toggle('show', on);
    if (on) shown++;
  });
  optBox.classList.toggle('xmode', shown > 0);
  if (name === 'Text') area.style.cursor = 'text';
  else if (name === 'Move layer') area.style.cursor = 'move';
  else if (XT.has(name)) area.style.cursor = 'crosshair';
  if (textUiReady) { syncTextInputs(); updateTextBox(); }
  if (selTfReady) updateSelBox();
}

// --- selection state + marching-ants overlay ---
const SVGNS = 'http://www.w3.org/2000/svg';
const selSvg = document.createElementNS(SVGNS, 'svg');
selSvg.setAttribute('class', 'selsvg');
selSvg.setAttribute('preserveAspectRatio', 'none');
const selFill = document.createElementNS(SVGNS, 'path'), selAnts = document.createElementNS(SVGNS, 'path');
selFill.setAttribute('class', 'sel-w'); selAnts.setAttribute('class', 'sel-b');
selSvg.append(selFill, selAnts);
paper.appendChild(selSvg);
let sel = null;                                   // { pts: [{x,y}...], inv: bool }
const ptsD = pts => pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('') + 'Z';
const selD = () => sel ? (sel.inv ? `M0 0H${stroke.width}V${stroke.height}H0Z` : '') + ptsD(sel.pts) : '';
const selRule = () => sel && sel.inv ? 'evenodd' : 'nonzero';
const selPath = () => new Path2D(selD());
function syncSelSvg() { selSvg.setAttribute('viewBox', `0 0 ${stroke.width} ${stroke.height}`); }
function showSelPath(d, rule) {
  selFill.setAttribute('d', d); selAnts.setAttribute('d', d);
  selFill.setAttribute('fill-rule', rule || 'nonzero');
  selSvg.style.display = d ? '' : 'none';
}
function setSel(s) { sel = s; showSelPath(selD(), selRule()); if (selTfReady) updateSelBox(); }
syncSelSvg(); setSel(null);

const rectPts = (a, b) => {
  const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
  return [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
};
const ellPts = (a, b) => {
  const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2, rx = Math.abs(b.x - a.x) / 2, ry = Math.abs(b.y - a.y) / 2;
  return Array.from({ length: 96 }, (_, i) => ({ x: cx + rx * Math.cos(i / 96 * 6.2832), y: cy + ry * Math.sin(i / 96 * 6.2832) }));
};
const selectAll = () => setSel({ pts: rectPts({ x: 0, y: 0 }, { x: stroke.width, y: stroke.height }), inv: false });

// --- editing helpers ---
function canPaint() {
  const L = activeLayer;
  if (!L.visible || L.lock) { toast(L.lock ? 'This layer is locked' : 'This layer is hidden'); return false; }
  if (isVec(L)) { toast('This is a vector layer (manga panel or text). Add a new layer to paint.'); return false; }
  return true;
}
// run a drawing function on the active layer (undoable, honours selection, alpha lock and opacity)
function commitDraw(fn) {
  const L = activeLayer;
  pushUndo(L, snap(L));
  L.ctx.save();
  if (sel) L.ctx.clip(selPath(), selRule());
  if (L.alphaLock) L.ctx.globalCompositeOperation = 'source-atop';
  L.ctx.globalAlpha = brush.opacity / 100;
  fn(L.ctx);
  L.ctx.restore();
  drawThumb(L);
}
function putPixels(L, out) {                       // used by Fill: only change pixels inside the selection
  if (!sel) { L.ctx.putImageData(out, 0, 0); return; }
  const t = document.createElement('canvas');
  t.width = out.width; t.height = out.height;
  t.getContext('2d').putImageData(out, 0, 0);
  L.ctx.save();
  L.ctx.clip(selPath(), selRule());
  L.ctx.globalCompositeOperation = 'copy';
  L.ctx.drawImage(t, 0, 0);
  L.ctx.restore();
}
function deleteSel() {
  if (!sel) return toast('Make a selection first');
  if (!canPaint()) return;
  const L = activeLayer;
  pushUndo(L, snap(L));
  L.ctx.save(); L.ctx.clip(selPath(), selRule());
  L.ctx.clearRect(0, 0, stroke.width, stroke.height);
  L.ctx.restore(); drawThumb(L);
}
function fillSel() {
  if (!sel) return toast('Make a selection first');
  if (!canPaint()) return;
  const L = activeLayer;
  pushUndo(L, snap(L));
  L.ctx.save(); L.ctx.clip(selPath(), selRule());
  if (L.alphaLock) L.ctx.globalCompositeOperation = 'source-atop';
  L.ctx.fillStyle = fgColor();
  L.ctx.fillRect(0, 0, stroke.width, stroke.height);
  L.ctx.restore(); drawThumb(L);
}
optBox.addEventListener('click', e => {
  const b = e.target.closest('[data-sa]');
  if (!b) return;
  ({ fill: fillSel, del: deleteSel, inv: () => { if (sel) { sel.inv = !sel.inv; setSel(sel); } else toast('Make a selection first'); }, none: () => setSel(null) })[b.dataset.sa]();
});
// --- transform the lassoed pixels, like the text box: drag inside = move · round handle = rotate · corner squares = zoom ---
var selTfReady;                                         // set to true at the very end of the script
let sTx = null;                                         // live session: { L, lifted, base, pts, c0, hw0, hh0, T:{tx,ty,s,a}, selObj, undoLen, redoLen }
const SB_PAD = 8, SB_ROT = 44;                          // box padding and rotate-handle distance, in screen px
const selSvg2 = document.createElementNS(SVGNS, 'svg');
selSvg2.setAttribute('class', 'selsvg');
selSvg2.setAttribute('preserveAspectRatio', 'none');
paper.appendChild(selSvg2);
const selK = () => stroke.width / paper.offsetWidth / cv.z;           // canvas px per screen px
const sTxLive = () => !!sTx && sTx.L === activeLayer && sel === sTx.selObj && undoStack.length === sTx.undoLen && redoStack.length === sTx.redoLen;
function selBoxGeom() {                                 // centre, half size and rotation of the transform box (canvas px)
  if (tool !== 'Selection' || !sel || sel.inv || sel.pts.length < 3) return null;
  const L = activeLayer;
  if (isVec(L) || L.lock || !L.visible) return null;
  if (sTxLive()) { const T = sTx.T; return { cx: sTx.c0.x + T.tx, cy: sTx.c0.y + T.ty, hw: sTx.hw0 * T.s, hh: sTx.hh0 * T.s, rot: T.a }; }
  const xs = sel.pts.map(q => q.x), ys = sel.pts.map(q => q.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, hw: Math.max(1, (x1 - x0) / 2), hh: Math.max(1, (y1 - y0) / 2), rot: 0 };
}
function selBoxHit(g, p) {
  const k = selK(), pad = SB_PAD * k, r = 26 * k, c = Math.cos(-g.rot), s = Math.sin(-g.rot), dx = p.x - g.cx, dy = p.y - g.cy;
  const x = dx * c - dy * s, y = dx * s + dy * c, hw = g.hw + pad, hh = g.hh + pad;
  if (Math.hypot(x, y - (-hh - SB_ROT * k)) <= r) return 'rot';
  for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) if (Math.hypot(x - sx * hw, y - sy * hh) <= r) return 'size';
  return Math.abs(x) <= hw && Math.abs(y) <= hh ? 'move' : null;
}
function updateSelBox() {
  if (!selTfReady) return;
  const g = selBoxGeom();
  if (!g) { selSvg2.style.display = 'none'; return; }
  const k = selK(), pad = SB_PAD * k, hw = g.hw + pad, hh = g.hh + pad, ry = -hh - SB_ROT * k, hs = 11 * k;
  const corners = [[hw, hh], [-hw, hh], [hw, -hh], [-hw, -hh]].map(([x, y]) => `<rect class="tb-h" x="${x - hs}" y="${y - hs}" width="${2 * hs}" height="${2 * hs}"/>`).join('');
  selSvg2.setAttribute('viewBox', `0 0 ${stroke.width} ${stroke.height}`);
  selSvg2.innerHTML = `<g transform="translate(${g.cx} ${g.cy}) rotate(${g.rot * 180 / Math.PI})">
    <rect class="tb-w" x="${-hw}" y="${-hh}" width="${2 * hw}" height="${2 * hh}"/>
    <rect class="tb-b" x="${-hw}" y="${-hh}" width="${2 * hw}" height="${2 * hh}"/>
    <line class="tb-l" x1="0" y1="${-hh}" x2="0" y2="${ry}"/>
    <circle class="tb-h" cx="0" cy="${ry}" r="${13 * k}"/>${corners}</g>`;
  selSvg2.style.display = '';
}
function startSelXform() {                              // lift the selected pixels (each drag later becomes one undo step)
  const L = activeLayer, W = stroke.width, H = stroke.height;
  const lifted = document.createElement('canvas'); lifted.width = W; lifted.height = H;
  const lc = lifted.getContext('2d');
  lc.save(); lc.clip(selPath()); lc.drawImage(L.canvas, 0, 0); lc.restore();
  const base = document.createElement('canvas'); base.width = W; base.height = H;
  const bc = base.getContext('2d');
  bc.drawImage(L.canvas, 0, 0); bc.save(); bc.clip(selPath()); bc.clearRect(0, 0, W, H); bc.restore();
  const g = selBoxGeom();
  sTx = { L, lifted, base, pts: sel.pts.map(q => ({ x: q.x, y: q.y })), c0: { x: g.cx, y: g.cy }, hw0: g.hw, hh0: g.hh,
    T: { tx: 0, ty: 0, s: 1, a: 0 }, selObj: sel, undoLen: undoStack.length, redoLen: redoStack.length };
}
function applySelXform() {
  const { L, lifted, base, pts, c0, T } = sTx, co = Math.cos(T.a), si = Math.sin(T.a), cx = c0.x + T.tx, cy = c0.y + T.ty;
  L.ctx.save(); L.ctx.globalCompositeOperation = 'copy'; L.ctx.drawImage(base, 0, 0); L.ctx.restore();
  L.ctx.save(); L.ctx.imageSmoothingQuality = 'high';
  L.ctx.translate(cx, cy); L.ctx.rotate(T.a); L.ctx.scale(T.s, T.s); L.ctx.translate(-c0.x, -c0.y);
  L.ctx.drawImage(lifted, 0, 0); L.ctx.restore();
  setSel({ pts: pts.map(q => { const dx = (q.x - c0.x) * T.s, dy = (q.y - c0.y) * T.s; return { x: cx + dx * co - dy * si, y: cy + dx * si + dy * co }; }), inv: false });
  sTx.selObj = sel;
  drawThumb(L); updateSelBox();
}
function stxDrag(t, p) {
  if (!t.moved) return;
  if (!t.before) t.before = snap(activeLayer);          // pixels as they were before this drag
  if (!sTxLive()) startSelXform();
  const T = sTx.T, T0 = t.T0, g = t.g0;
  if (t.mode === 'move') { T.tx = T0.tx + p.x - t.p0.x; T.ty = T0.ty + p.y - t.p0.y; }
  else if (t.mode === 'rot') {
    const r = T0.a + Math.atan2(p.y - g.cy, p.x - g.cx) - t.a0;
    T.a = Math.atan2(Math.sin(r), Math.cos(r));
    const d = T.a * 180 / Math.PI, near = Math.round(d / 15) * 15;          // click into 15° steps when close
    if (Math.abs(d - near) < 2.5) T.a = near * Math.PI / 180;
  } else T.s = clamp(T0.s * Math.hypot(p.x - g.cx, p.y - g.cy) / Math.max(1, t.d0), 0.05, 20);
  applySelXform();
}
document.querySelector('.cmdbar button[title="Select all"]').addEventListener('click', selectAll);
document.querySelector('.cmdbar button[title="Deselect"]').addEventListener('click', () => setSel(null));
document.addEventListener('keydown', e => {
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement && document.activeElement.tagName)) return;
  if ((e.key === 'Delete' || e.key === 'Backspace') && sel) { e.preventDefault(); deleteSel(); }
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') { e.preventDefault(); setSel(null); }
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { e.preventDefault(); selectAll(); }
});

// --- Eyedropper ---
const sampler = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
function samplePixel(x, y, all) {
  sampler.clearRect(0, 0, 1, 1);
  (all ? layers : [activeLayer]).forEach(l => {
    if (!l.visible) return;
    sampler.globalAlpha = l.opacity;
    sampler.globalCompositeOperation = l.blend === 'normal' ? 'source-over' : l.blend;
    sampler.drawImage(l.canvas, x, y, 1, 1, 0, 0, 1, 1);
  });
  sampler.globalAlpha = 1; sampler.globalCompositeOperation = 'source-over';
  return sampler.getImageData(0, 0, 1, 1).data;
}
const loupe = document.createElement('div');
loupe.className = 'loupe';
document.body.appendChild(loupe);
function pickColor(e) {
  const p = pos(e), x = Math.floor(p.x), y = Math.floor(p.y);
  if (x < 0 || y < 0 || x >= stroke.width || y >= stroke.height) return;
  const d = samplePixel(x, y, $v('eSrc') === 'all');
  if (!d[3]) return;                                   // nothing there to pick
  const c = `rgb(${d[0]},${d[1]},${d[2]})`;
  fgEl.style.background = c;
  loadFromFg();
  Object.assign(loupe.style, { display: 'block', left: e.clientX + 'px', top: e.clientY - 60 + 'px', background: c });
}

// --- shape-style drawing (shared by live preview and final commit) ---
function drawGradient(ctx, t) {
  const a = t.p0, b = t.p1, fg = toRGB(fgColor()), bg = toRGB(bgColor());
  const g = $v('gType') === 'radial'
    ? ctx.createRadialGradient(a.x, a.y, 0, a.x, a.y, Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)))
    : ctx.createLinearGradient(a.x, a.y, b.x, b.y);
  g.addColorStop(0, `rgb(${fg})`);
  g.addColorStop(1, $v('gCol') === 'trans' ? `rgba(${fg},0)` : `rgb(${bg})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, stroke.width, stroke.height);
}
function drawFigure(ctx, t) {
  const shape = $v('fShape'), style = $v('fStyle'), a = t.p0, b = t.p1;
  const fg = `rgb(${toRGB(fgColor())})`, bg = `rgb(${toRGB(bgColor())})`;
  const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
  ctx.lineWidth = Math.max(1, brush.size); ctx.lineJoin = ctx.lineCap = 'round'; ctx.strokeStyle = fg;
  ctx.beginPath();
  if (shape === 'line') { ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); return; }
  if (shape === 'rect') ctx.rect(x0, y0, x1 - x0, y1 - y0);
  else if (shape === 'ellipse') ctx.ellipse((x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2, 0, 0, Math.PI * 2);
  else { ctx.moveTo((x0 + x1) / 2, y0); ctx.lineTo(x1, y1); ctx.lineTo(x0, y1); ctx.closePath(); }
  if (style !== 'outline') { ctx.fillStyle = style === 'both' ? bg : fg; ctx.fill(); }
  if (style !== 'filled') ctx.stroke();
}
function wrapLines(ctx, text, maxW) {
  const out = [];
  text.split('\n').forEach(par => {
    let line = '';
    par.split(' ').forEach(w => {
      const test = line ? line + ' ' + w : w;
      if (line && ctx.measureText(test).width > maxW) { out.push(line); line = w; } else line = test;
    });
    out.push(line);
  });
  return out;
}
function drawBalloon(ctx, t, text) {
  const a = t.p0, b = t.p1, shape = $v('bShape'), tail = $v('bTail');
  const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
  const w = x1 - x0, h = y1 - y0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rw = w / 2, rh = h / 2;
  const lw = Math.max(2, brush.size * 0.5), fg = `rgb(${toRGB(fgColor())})`;
  const body = () => {
    ctx.beginPath();
    if (shape === 'oval') ctx.ellipse(cx, cy, rw, rh, 0, 0, Math.PI * 2);
    else if (shape === 'round') {
      const r = Math.min(w, h) * 0.22;
      ctx.moveTo(x0 + r, y0); ctx.arcTo(x1, y0, x1, y1, r); ctx.arcTo(x1, y1, x0, y1, r);
      ctx.arcTo(x0, y1, x0, y0, r); ctx.arcTo(x0, y0, x1, y0, r); ctx.closePath();
    } else {
      for (let i = 0; i < 36; i++) {
        const f = i % 2 ? 0.78 : 1, ang = i / 36 * Math.PI * 2;
        const px = cx + rw * f * Math.cos(ang), py = cy + rh * f * Math.sin(ang);
        i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      }
      ctx.closePath();
    }
  };
  const sgn = tail === 'r' ? 1 : -1;
  const tailPath = () => {
    ctx.beginPath();
    ctx.moveTo(cx + sgn * 0.45 * rw, cy + 0.8 * rh);
    ctx.lineTo(cx + sgn * 0.75 * rw, cy + 1.55 * rh);
    ctx.lineTo(cx + sgn * 0.05 * rw, cy + 0.95 * rh);
    ctx.closePath();
  };
  ctx.lineJoin = 'round'; ctx.lineWidth = lw * 2; ctx.strokeStyle = fg;     // doubled: the fill hides the inner half
  body(); ctx.stroke();
  if (tail !== 'n') { tailPath(); ctx.stroke(); }
  ctx.fillStyle = '#fff';
  body(); ctx.fill();
  if (tail !== 'n') { tailPath(); ctx.fill(); }
  if (text && text.trim()) {
    const fac = shape === 'oval' ? [0.7, 0.6] : shape === 'round' ? [0.88, 0.78] : [0.6, 0.55];
    const iw = w * fac[0], ih = h * fac[1];
    let size = Math.min(ih, 90), lines = [];
    for (; size >= 10; size -= 2) {
      ctx.font = `${size}px ${FONTS.sans}`;
      lines = wrapLines(ctx, text.trim(), iw);
      if (lines.length * size * 1.2 <= ih && Math.max(...lines.map(l => ctx.measureText(l).width)) <= iw) break;
    }
    ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const lh = size * 1.2;
    lines.forEach((l, i) => ctx.fillText(l, cx, cy - (lines.length - 1) * lh / 2 + i * lh));
  }
}
function askText(title, okLabel, placeholder, initial = '') {
  return new Promise(res => {
    if (document.getElementById('saveDlg')) return res(null);
    const dlg = document.createElement('div');
    dlg.id = 'saveDlg';
    dlg.innerHTML = `<div class="sd-box" role="dialog" aria-label="${title}">
      <div class="sd-head"><b>${title}</b><button class="sd-x" id="txX" aria-label="Close">${icon('close')}</button></div>
      <div class="sd-body"><textarea id="txIn" rows="4" placeholder="${placeholder}"></textarea></div>
      <div class="sd-foot"><button class="btn primary" id="txOk">${okLabel}</button><button class="btn" id="txCancel">Cancel</button></div></div>`;
    document.body.appendChild(dlg);
    const $ = id => dlg.querySelector('#' + id), ta = $('txIn');
    ta.value = initial;
    const onKey = e => { if (e.key === 'Escape') done(null); };
    const done = v => { document.removeEventListener('keydown', onKey); dlg.remove(); res(v); };
    document.addEventListener('keydown', onKey);
    $('txX').onclick = $('txCancel').onclick = () => done(null);
    $('txOk').onclick = () => done(ta.value);
    dlg.addEventListener('pointerdown', e => { if (e.target === dlg) done(null); });
    setTimeout(() => ta.focus(), 50);
  });
}

// --- live preview on the overlay canvas ---
function previewShape(t) {
  sctx.save();
  sctx.clearRect(0, 0, stroke.width, stroke.height);
  stroke.style.opacity = brush.opacity / 100 * activeLayer.opacity;
  if (sel) sctx.clip(selPath(), selRule());
  sctx.globalCompositeOperation = 'source-over'; sctx.globalAlpha = 1;
  if (t.tool === 'Gradient') drawGradient(sctx, t);
  else if (t.tool === 'Figure') drawFigure(sctx, t);
  else drawBalloon(sctx, t, '');
  sctx.restore();
}
const clearPreview = () => sctx.clearRect(0, 0, stroke.width, stroke.height);
const scrDeltaToCanvas = (dx, dy) => {
  const cs = Math.cos(-cv.rot), sn = Math.sin(-cv.rot), k = stroke.width / paper.offsetWidth;
  return { x: (dx * cs - dy * sn) / cv.z * k, y: (dx * sn + dy * cs) / cv.z * k };
};

// --- pointer flow for the tools ---
function startTool(e) {
  const p = pos(e);
  const begin = extra => { td = { pid: e.pointerId, sx: e.clientX, sy: e.clientY, moved: false, tool, p0: p, p1: p, ...extra }; area.setPointerCapture(e.pointerId); };
  switch (tool) {
    case 'Eyedropper': begin({ type: 'eye' }); pickColor(e); break;
    case 'Gradient': case 'Figure': case 'Balloon':
      if (!canPaint()) return;
      begin({ type: 'shape' }); break;
    case 'Manga panel': ensureMangaLayer(); begin({ type: 'manga' }); break;
    case 'Text': {                                    // vector text: grab a handle, grab a text, or tap empty space to add one
      const L = activeLayer;
      let mode = 'new', o = null, wasSel = false;
      if (L.type === 'text') {
        if (L.lock || !L.visible) { toast(L.lock ? 'This layer is locked' : 'This layer is hidden'); return; }
        const cur = selText(), h = cur && textHandleHit(cur, p);
        if (h) { mode = h; o = cur; }
        else if ((o = textBodyHit(L, p))) { mode = 'move'; wasSel = !!cur && cur.id === o.id; selectText(o); }
      }
      begin({ type: 'txt', mode, o, L, wasSel, snap: o ? vecJSON(L) : null, pushed: false,
        orig: o && { x: o.x, y: o.y, size: o.size, rot: o.rot },
        a0: o ? Math.atan2(p.y - o.y, p.x - o.x) : 0, d0: o ? Math.hypot(p.x - o.x, p.y - o.y) : 1 });
      break;
    }
    case 'Selection': {
      const g = selBoxGeom(), hit = g && selBoxHit(g, p);       // grab the transform box, or start a new selection
      if (hit) begin({ type: 'stx', mode: hit, g0: g, T0: sTxLive() ? { ...sTx.T } : { tx: 0, ty: 0, s: 1, a: 0 },
        a0: Math.atan2(p.y - g.cy, p.x - g.cx), d0: Math.hypot(p.x - g.cx, p.y - g.cy) });
      else begin({ type: 'sel', pts: [p] });
      break;
    }
    case 'Move layer': {
      if (activeLayer.lock || !activeLayer.visible) { toast(activeLayer.lock ? 'This layer is locked' : 'This layer is hidden'); return; }
      const L = activeLayer, W = stroke.width, H = stroke.height, vec = isVec(L), useSel = !vec && !!sel && !sel.inv;
      const t = { type: 'move', L, vec, useSel, before: vec ? null : snap(L), el: L.canvas, dx: 0, dy: 0 };
      if (useSel) {                                   // lift the selected pixels onto a floating canvas
        const f = document.createElement('canvas');
        f.width = W; f.height = H;
        const fc = f.getContext('2d');
        fc.save(); fc.clip(selPath()); fc.drawImage(L.canvas, 0, 0); fc.restore();
        L.ctx.save(); L.ctx.clip(selPath()); L.ctx.clearRect(0, 0, W, H); L.ctx.restore();
        f.style.opacity = L.opacity; f.style.mixBlendMode = L.blend;
        L.canvas.after(f);
        t.el = f; t.float = f;
      }
      begin(t); break;
    }
  }
}
function moveTool(e) {
  const t = td, p = pos(e);
  if (!t.moved && Math.hypot(e.clientX - t.sx, e.clientY - t.sy) > 6) t.moved = true;
  if (t.type === 'eye') pickColor(e);
  else if (t.type === 'shape') { t.p1 = p; previewShape(t); }
  else if (t.type === 'manga') { t.p1 = p; mangaPreview(t); }
  else if (t.type === 'sel') {
    const mode = $v('sShape');
    if (mode === 'lasso') { const l = t.pts[t.pts.length - 1]; if (Math.hypot(p.x - l.x, p.y - l.y) > 2) t.pts.push(p); t.cur = t.pts; }
    else t.cur = mode === 'ellipse' ? ellPts(t.p0, p) : rectPts(t.p0, p);
    if (t.moved) showSelPath(ptsD(t.cur), 'nonzero');
  } else if (t.type === 'move') {
    const d = scrDeltaToCanvas(e.clientX - t.sx, e.clientY - t.sy);
    t.dx = d.x; t.dy = d.y;
    const k = paper.offsetWidth / stroke.width;
    t.el.style.transform = `translate(${d.x * k}px, ${d.y * k}px)`;
  } else if (t.type === 'stx') stxDrag(t, p);
  else if (t.type === 'txt') textDrag(t, p);
}
function cancelTool() {
  if (!td) return;
  const t = td; td = null;
  if (t.type === 'txt') {                                         // abandon a half-done move / rotate / resize
    if (t.pushed) { undoStack.pop(); setVec(t.L, t.snap); syncTextSel(); syncTextInputs(); updateTextBox(); updateHistoryBtns(); }
  }
  else if (t.type === 'shape' || t.type === 'manga') clearPreview();
  else if (t.type === 'sel') setSel(sel);
  else if (t.type === 'stx') { if (sTxLive()) { Object.assign(sTx.T, t.T0); applySelXform(); } }
  else if (t.type === 'eye') loupe.style.display = 'none';
  else if (t.type === 'move') {
    t.el.style.transform = '';
    if (t.float) { t.float.remove(); t.L.ctx.putImageData(t.before, 0, 0); }
  }
}
function endTool(e) {
  const t = td;
  if (e.type === 'pointercancel') { cancelTool(); return; }
  td = null;
  const W = stroke.width, H = stroke.height;
  if (t.type === 'eye') loupe.style.display = 'none';
  else if (t.type === 'manga') mangaEnd(t);
  else if (t.type === 'sel') {
    if (!t.moved) setSel(null);                                   // a plain tap clears the selection
    else if (t.cur && t.cur.length > 2) setSel({ pts: t.cur, inv: false });
    else setSel(sel);
  } else if (t.type === 'stx') {
    if (t.before && sTxLive()) { pushUndo(sTx.L, t.before); sTx.undoLen = undoStack.length; sTx.redoLen = redoStack.length; }   // one undo step per drag
    updateSelBox();
  } else if (t.type === 'txt') {
    if (t.mode === 'new') { if (!t.moved) newTextAt(t.p0); }       // tap on empty space adds a text
    else if (!t.moved && t.wasSel && t.mode === 'move') editSelectedText();   // tap a selected text again to edit it
    updateTextBox();
  } else if (t.type === 'shape') {
    const dx = t.p1.x - t.p0.x, dy = t.p1.y - t.p0.y, big = Math.hypot(dx, dy) >= 6;
    if (t.tool === 'Gradient') { clearPreview(); if (big) commitDraw(ctx => drawGradient(ctx, t)); }
    else if (t.tool === 'Figure') { clearPreview(); if (big) commitDraw(ctx => drawFigure(ctx, t)); }
    else if (t.tool === 'Balloon') {
      if (Math.abs(dx) < 20 || Math.abs(dy) < 20) { clearPreview(); return; }
      askText('Balloon text', 'Add', 'Text inside the balloon (optional)').then(txt => {
        clearPreview();
        if (txt !== null && canPaint()) commitDraw(ctx => drawBalloon(ctx, t, txt));
      });
    }
  } else if (t.type === 'move') {
    t.el.style.transform = '';
    const dx = Math.round(t.dx), dy = Math.round(t.dy), L = t.L;
    if (t.float) t.float.remove();
    if (t.vec) {
      if (dx || dy) {
        pushVec(L);
        if (L.type === 'text') L.texts.forEach(o => { o.x += dx; o.y += dy; });
        else L.panels = L.panels.map(poly => poly.map(q => ({ x: q.x + dx, y: q.y + dy })));
        renderVector(L);
        if (textUiReady) updateTextBox();
      }
      return;
    }
    if (!dx && !dy) { if (t.float) L.ctx.putImageData(t.before, 0, 0); return; }
    if (t.useSel) {
      L.ctx.drawImage(t.float, dx, dy);
      sel.pts = sel.pts.map(q => ({ x: q.x + dx, y: q.y + dy }));
      setSel(sel);
    } else {
      const copy = document.createElement('canvas');
      copy.width = W; copy.height = H;
      copy.getContext('2d').drawImage(L.canvas, 0, 0);
      L.ctx.clearRect(0, 0, W, H);
      L.ctx.drawImage(copy, dx, dy);
    }
    pushUndo(L, t.before);
    drawThumb(L);
  }
}

xReady = true;
applyXOpts(tool);


// ================= Manga panel: vector panel layers sliced with gutters =================
const SNAP_DEG = 12;                                   // slices this close to horizontal / vertical snap exactly
function renderVector(L) {
  if (L.type === 'text') { renderTexts(L); return; }
  const c = L.ctx, W = L.canvas.width, H = L.canvas.height;
  c.clearRect(0, 0, W, H);
  c.save();
  c.lineJoin = 'miter'; c.lineWidth = L.border || 6; c.strokeStyle = '#000'; c.fillStyle = '#fff';
  L.panels.forEach(poly => {
    c.beginPath();
    poly.forEach((q, i) => i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y));
    c.closePath();
    if (L.fill) c.fill();
    c.stroke();
  });
  c.restore();
  drawThumb(L);
}
function defaultPanel() {
  const W = stroke.width, H = stroke.height, mx = Math.round(W * 0.05), my = Math.round(H * 0.04);
  return [{ x: mx, y: my }, { x: W - mx, y: my }, { x: W - mx, y: H - my }, { x: mx, y: H - my }];
}
function ensureMangaLayer(forceNew) {
  if (!forceNew && activeLayer.type === 'vector') return activeLayer;
  const l = makeLayer(`Manga panel ${++mangaCount}`);
  l.type = 'vector';
  l.border = clamp(Math.round(+$v('mBor')) || 6, 1, 60);
  l.fill = document.getElementById('mFill').checked;
  l.panels = [defaultPanel()];
  insertLayerAbove(l);
  mangaIdx = -1;
  setActive(l);
  renderVector(l);
  return l;
}

// --- geometry helpers (panels are always convex polygons) ---
const polyArea = p => Math.abs(p.reduce((s, q, i) => { const r = p[(i + 1) % p.length]; return s + q.x * r.y - r.x * q.y; }, 0)) / 2;
function pointInPoly(pt, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > pt.y) !== (b.y > pt.y) && pt.x < (b.x - a.x) * (pt.y - a.y) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}
function segsCross(a, b, c, d) {
  const o = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
}
const hitPanels = (L, a, b) => L.panels.filter(poly =>
  pointInPoly(a, poly) || pointInPoly(b, poly) || poly.some((q, i) => segsCross(a, b, q, poly[(i + 1) % poly.length])));
// gutter size depends on the cut: 'h' = horizontal line, 'v' = vertical line, null = diagonal
const gutterFor = kind => {
  const id = kind === 'h' ? 'mGutH' : kind === 'v' ? 'mGutV' : 'mGutD';
  return Math.round(clamp(+$v(id) || 0, 0, 300) / 2) * 2;   // even, so edges land on whole pixels
};

// the cut line: snaps to exactly horizontal / vertical when the drag is close, otherwise follows the drag (diagonal)
function cutGeometry(a, b) {
  const ang = Math.atan2(b.y - a.y, b.x - a.x), deg = ((ang * 180 / Math.PI) % 180 + 180) % 180;
  if (deg < SNAP_DEG || deg > 180 - SNAP_DEG) return { p0: { x: a.x, y: Math.round((a.y + b.y) / 2) }, dir: { x: 1, y: 0 }, snapped: 'h' };
  if (Math.abs(deg - 90) < SNAP_DEG) return { p0: { x: Math.round((a.x + b.x) / 2), y: a.y }, dir: { x: 0, y: 1 }, snapped: 'v' };
  return { p0: a, dir: { x: Math.cos(ang), y: Math.sin(ang) }, snapped: null };
}
function sliceLayer(L, a, b) {
  if (L.lock || !L.visible) { toast(L.lock ? 'This layer is locked' : 'This layer is hidden'); return; }
  const cg = cutGeometry(a, b), g = gutterFor(cg.snapped), n = { x: -cg.dir.y, y: cg.dir.x };
  const d = p => n.x * (p.x - cg.p0.x) + n.y * (p.y - cg.p0.y);
  const clip = (poly, sgn) => {                       // keep the side at least half a gutter away from the line
    const out = [];
    poly.forEach((p, i) => {
      const q = poly[(i + 1) % poly.length], dp = sgn * d(p) - g / 2, dq = sgn * d(q) - g / 2;
      if (dp >= 0) out.push(p);
      if ((dp >= 0) !== (dq >= 0)) { const t = dp / (dp - dq); out.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t }); }
    });
    return out;
  };
  const hits = new Set(hitPanels(L, a, b)), next = [];
  let changed = false;
  L.panels.forEach(poly => {
    if (!hits.has(poly)) { next.push(poly); return; }
    const ds = poly.map(d);
    if (Math.min(...ds) >= -1e-6 || Math.max(...ds) <= 1e-6) { next.push(poly); return; }   // line doesn't pass through it
    const A = clip(poly, -1), B = clip(poly, 1);
    if (A.length < 3 || B.length < 3 || polyArea(A) < 50 || polyArea(B) < 50) { next.push(poly); return; }
    next.push(A, B); changed = true;
  });
  if (!changed) { toast('Drag a line across a panel to slice it'); return; }
  pushVec(L);
  L.panels = next; mangaIdx = -1; setSel(null);
  renderVector(L);
}
function mangaPreview(t) {
  const L = activeLayer;
  sctx.save();
  sctx.clearRect(0, 0, stroke.width, stroke.height);
  stroke.style.opacity = 1;
  if (L.type === 'vector' && Math.hypot(t.p1.x - t.p0.x, t.p1.y - t.p0.y) >= 12) {
    const cg = cutGeometry(t.p0, t.p1), big = Math.hypot(stroke.width, stroke.height), g = gutterFor(cg.snapped);
    sctx.beginPath();
    hitPanels(L, t.p0, t.p1).forEach(poly => { poly.forEach((q, i) => i ? sctx.lineTo(q.x, q.y) : sctx.moveTo(q.x, q.y)); sctx.closePath(); });
    sctx.clip();                                         // only show the cut inside the panels it will slice
    const line = (w, col) => {
      sctx.beginPath();
      sctx.moveTo(cg.p0.x - cg.dir.x * big, cg.p0.y - cg.dir.y * big);
      sctx.lineTo(cg.p0.x + cg.dir.x * big, cg.p0.y + cg.dir.y * big);
      sctx.lineWidth = w; sctx.strokeStyle = col; sctx.stroke();
    };
    const col = cg.snapped ? '255,90,90' : '77,155,255';  // red = snapped straight, blue = diagonal
    if (g > 0) line(g, `rgba(${col},.35)`);
    line(3, `rgb(${col})`);
  }
  sctx.restore();
}
function mangaEnd(t) {
  clearPreview();
  const L = activeLayer;
  if (L.type !== 'vector') return;
  if (!t.moved || Math.hypot(t.p1.x - t.p0.x, t.p1.y - t.p0.y) < 12) {      // tap: pick a panel
    mangaIdx = L.panels.findIndex(poly => pointInPoly(t.p0, poly));
    setSel(mangaIdx >= 0 ? { pts: L.panels[mangaIdx].map(q => ({ x: q.x, y: q.y })), inv: false } : null);
    return;
  }
  sliceLayer(L, t.p0, t.p1);
}
optBox.addEventListener('input', e => {
  if (e.target.id !== 'mBor' && e.target.id !== 'mFill') return;
  const L = activeLayer;
  if (L.type !== 'vector') return;
  L.border = clamp(Math.round(+$v('mBor')) || 6, 1, 60);
  L.fill = document.getElementById('mFill').checked;
  renderVector(L);
});
optBox.addEventListener('click', e => {
  const b = e.target.closest('[data-ma]');
  if (!b) return;
  const act = b.dataset.ma;
  if (act === 'new') { ensureMangaLayer(true); return; }
  const L = activeLayer;
  if (L.type !== 'vector') { toast('Select a manga panel layer first'); return; }
  if (act === 'ras') { L.type = 'raster'; delete L.panels; renderLayerList(); toast('Now a normal layer you can paint on'); return; }
  if (L.lock) { toast('This layer is locked'); return; }
  if (act === 'del') {
    if (mangaIdx < 0) { toast('Tap a panel first'); return; }
    pushVec(L); L.panels.splice(mangaIdx, 1); mangaIdx = -1; setSel(null); renderVector(L);
  } else if (act === 'reset') {
    pushVec(L); L.panels = [defaultPanel()]; mangaIdx = -1; setSel(null); renderVector(L);
  }
});


// ================= Text: vector text layers with 50 free fonts =================
// Every text is data { id, text, x, y, size, rot, font, style, align, color } and is redrawn from that data,
// so it can be moved, rotated, resized and edited at any time. x,y is the centre of the text block.
// Fonts are free Google Fonts (open licences). Each one is fetched the first time it is shown or used.
var textUiReady, selTextId = null;
const TEXT_FONTS = [
  // [family, fallback, japanese sample?, uploaded by the user?]
  ['Bangers', 'cursive'], ['Comic Neue', 'sans-serif'], ['Permanent Marker', 'cursive'], ['Luckiest Guy', 'cursive'],
  ['Boogaloo', 'cursive'], ['Chewy', 'cursive'], ['Fredoka', 'sans-serif'], ['Bubblegum Sans', 'cursive'],
  ['Sniglet', 'cursive'], ['Londrina Solid', 'cursive'], ['Londrina Sketch', 'cursive'], ['Patrick Hand', 'cursive'],
  ['Kalam', 'cursive'], ['Caveat', 'cursive'], ['Shadows Into Light', 'cursive'], ['Indie Flower', 'cursive'],
  ['Gochi Hand', 'cursive'], ['Schoolbell', 'cursive'], ['Rock Salt', 'cursive'], ['Amatic SC', 'cursive'],
  ['Creepster', 'cursive'], ['Nosifer', 'cursive'], ['Pangolin', 'cursive'], ['Architects Daughter', 'cursive'],
  ['Covered By Your Grace', 'cursive'], ['Gloria Hallelujah', 'cursive'], ['Reenie Beanie', 'cursive'],
  ['Walter Turncoat', 'cursive'], ['Just Another Hand', 'cursive'], ['Rancho', 'cursive'], ['Knewave', 'cursive'],
  ['Sedgwick Ave Display', 'cursive'], ['Neucha', 'cursive'], ['Short Stack', 'cursive'], ['Mansalva', 'cursive'],
  ['Cabin Sketch', 'cursive'], ['Henny Penny', 'cursive'], ['Special Elite', 'cursive'], ['Bungee', 'cursive'],
  ['Black Ops One', 'cursive'], ['Righteous', 'cursive'], ['Lilita One', 'cursive'], ['Titan One', 'cursive'],
  ['Fugaz One', 'cursive'], ['Dela Gothic One', 'sans-serif', true], ['Reggae One', 'cursive', true],
  ['RocknRoll One', 'sans-serif', true], ['Yomogi', 'cursive', true], ['Potta One', 'cursive', true],
  ['Hachi Maru Pop', 'cursive', true],
];
let curFont = 'Comic Neue', textSeq = 0, textLayerCount = 0, editOpen = false;
const fontState = {};                                  // family -> 'loading' | 'ready' | 'failed'
const tEl = id => document.getElementById(id);
const canvasPerScreen = () => stroke.width / paper.offsetWidth / cv.z;     // canvas px per screen px
const fontStack = name => { const f = TEXT_FONTS.find(x => x[0] === name); return `"${name}", ${f ? f[1] : 'sans-serif'}`; };
const textFontCss = o => `${o.style ? o.style + ' ' : ''}${o.size}px ${fontStack(o.font)}`;

// --- fonts: one stylesheet per family, so a single bad name can never break the others ---
function ensureFont(name) {
  if (fontState[name]) return;
  const f = TEXT_FONTS.find(x => x[0] === name);
  if (!f || f[3]) { fontState[name] = 'ready'; return; }                   // uploaded fonts are already in document.fonts
  fontState[name] = 'loading';
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = 'https://fonts.googleapis.com/css2?family=' + encodeURIComponent(name).replace(/%20/g, '+') + '&display=swap';
  link.onload = () => {
    const jobs = [document.fonts.load(`40px "${name}"`)];
    layers.forEach(L => L.type === 'text' && L.texts.forEach(o => { if (o.font === name) jobs.push(document.fonts.load(textFontCss(o), o.text)); }));
    Promise.all(jobs).then(() => { fontState[name] = 'ready'; renderAllTexts(); }, () => { fontState[name] = 'failed'; });
  };
  link.onerror = () => { fontState[name] = 'failed'; };                    // offline or unknown family: the fallback font is used
  document.head.appendChild(link);
}
function prepareText(o) {                                                  // make sure the glyphs this text needs are loaded, then redraw
  ensureFont(o.font);
  if (fontState[o.font] === 'ready') document.fonts.load(textFontCss(o), o.text).then(renderAllTexts, () => {});
}
function setFont(name) {
  curFont = name; editOpen = false; ensureFont(name);
  tEl('tFontBtn').textContent = 'Font · ' + name;
  const o = selText();
  if (o && !activeLayer.lock) {
    pushVec(activeLayer); o.font = name;
    renderTexts(activeLayer); prepareText(o); updateTextBox();
  }
}

// --- drawing ---
function textMetrics(o) {
  tmpCtx.font = textFontCss(o);
  const lines = o.text.split('\n'), lh = o.size * 1.2;
  return { lines, lh, w: Math.max(1, ...lines.map(l => tmpCtx.measureText(l).width)), h: lines.length * lh };
}
function paintText(ctx, o) {
  const m = textMetrics(o);
  ctx.save();
  ctx.translate(o.x, o.y); ctx.rotate(o.rot);
  ctx.font = textFontCss(o); ctx.fillStyle = o.color; ctx.textBaseline = 'middle';
  ctx.textAlign = o.align === 'left' ? 'left' : o.align === 'right' ? 'right' : 'center';
  const ax = o.align === 'left' ? -m.w / 2 : o.align === 'right' ? m.w / 2 : 0;
  m.lines.forEach((l, i) => ctx.fillText(l, ax, (i - (m.lines.length - 1) / 2) * m.lh));
  ctx.restore();
}
function renderTexts(L) {
  L.ctx.clearRect(0, 0, L.canvas.width, L.canvas.height);
  L.texts.forEach(o => paintText(L.ctx, o));
  drawThumb(L);
}
function renderAllTexts() { layers.forEach(L => { if (L.type === 'text') renderTexts(L); }); updateTextBox(); }

// --- selection + hit testing (all in canvas pixels, rotated into the text's own frame) ---
function selText() { return activeLayer.type === 'text' ? activeLayer.texts.find(o => o.id === selTextId) || null : null; }
function syncTextSel() { if (!selText()) selTextId = null; }
function selectText(o) { selTextId = o ? o.id : null; editOpen = false; syncTextInputs(); updateTextBox(); }
function toLocal(o, p) {
  const c = Math.cos(-o.rot), s = Math.sin(-o.rot), dx = p.x - o.x, dy = p.y - o.y;
  return { x: dx * c - dy * s, y: dx * s + dy * c };
}
const TB_PAD = 8, TB_ROT = 44;                          // box padding and rotate-handle distance, in screen px
function textHandleHit(o, p) {
  const k = canvasPerScreen(), m = textMetrics(o), pad = TB_PAD * k, q = toLocal(o, p), r = 26 * k;
  if (Math.hypot(q.x, q.y - (-m.h / 2 - pad - TB_ROT * k)) <= r) return 'rot';
  if (Math.hypot(q.x - (m.w / 2 + pad), q.y - (m.h / 2 + pad)) <= r) return 'size';
  return null;
}
function textBodyHit(L, p) {                            // topmost text under the finger
  const k = canvasPerScreen();
  for (let i = L.texts.length - 1; i >= 0; i--) {
    const o = L.texts[i], m = textMetrics(o), q = toLocal(o, p), pad = 10 * k;
    if (Math.abs(q.x) <= m.w / 2 + pad && Math.abs(q.y) <= m.h / 2 + pad) return o;
  }
  return null;
}
function ensureTextLayer() {
  if (activeLayer.type === 'text') return activeLayer;
  const l = makeLayer(`Text ${++textLayerCount}`);
  l.type = 'text'; l.texts = [];
  insertLayerAbove(l);
  setActive(l);
  return l;
}
function textDefaults() {
  return {
    font: curFont, size: clamp(Math.round(+tEl('tSize').value) || 64, 8, 800),
    rot: (+tEl('tRot').value || 0) * Math.PI / 180, style: tEl('tStyle').value, align: tEl('tAlign').value, color: fgColor(),
  };
}
async function newTextAt(p) {
  selectText(null);
  const txt = await askText('Add text', 'Add', 'Type your text…');
  if (!txt || !txt.trim()) return;
  const L = ensureTextLayer();
  pushVec(L);
  const o = { id: ++textSeq, text: txt, x: p.x, y: p.y, ...textDefaults() };
  L.texts.push(o);
  renderTexts(L); selectText(o); prepareText(o);
}
async function editSelectedText() {
  const o = selText(), L = activeLayer;
  if (!o) { toast('Tap a text first'); return; }
  if (L.lock) { toast('This layer is locked'); return; }
  const txt = await askText('Edit text', 'Save', 'Type your text…', o.text);
  if (txt == null || !txt.trim() || txt === o.text) return;
  pushVec(L); o.text = txt;
  renderTexts(L); prepareText(o); updateTextBox();
}

// --- drag on the canvas: move / rotate (round handle) / resize (square handle) ---
function textDrag(t, p) {
  if (!t.o || !t.moved) return;
  const o = t.o;
  if (!t.pushed) { pushVec(t.L, t.snap); t.pushed = true; }
  if (t.mode === 'move') { o.x = t.orig.x + p.x - t.p0.x; o.y = t.orig.y + p.y - t.p0.y; }
  else if (t.mode === 'rot') {
    const r = t.orig.rot + Math.atan2(p.y - o.y, p.x - o.x) - t.a0;
    o.rot = Math.atan2(Math.sin(r), Math.cos(r));
    const d = o.rot * 180 / Math.PI, near = Math.round(d / 15) * 15;      // click into 15° steps when close
    if (Math.abs(d - near) < 2.5) o.rot = near * Math.PI / 180;
  } else if (t.mode === 'size') o.size = clamp(t.orig.size * Math.hypot(p.x - o.x, p.y - o.y) / Math.max(1, t.d0), 8, 800);
  renderTexts(t.L); syncTextInputs(); updateTextBox();
}

// --- box + handles overlay ---
const textSvg = document.createElementNS(SVGNS, 'svg');
textSvg.setAttribute('class', 'selsvg textsvg');
textSvg.setAttribute('preserveAspectRatio', 'none');
paper.appendChild(textSvg);
function updateTextBox() {
  if (!textUiReady) return;
  const o = tool === 'Text' ? selText() : null;
  if (!o) { textSvg.style.display = 'none'; return; }
  const k = canvasPerScreen(), m = textMetrics(o), pad = TB_PAD * k, hw = m.w / 2 + pad, hh = m.h / 2 + pad, ry = -hh - TB_ROT * k;
  textSvg.setAttribute('viewBox', `0 0 ${stroke.width} ${stroke.height}`);
  textSvg.innerHTML = `<g transform="translate(${o.x} ${o.y}) rotate(${o.rot * 180 / Math.PI})">
    <rect class="tb-w" x="${-hw}" y="${-hh}" width="${2 * hw}" height="${2 * hh}"/>
    <rect class="tb-b" x="${-hw}" y="${-hh}" width="${2 * hw}" height="${2 * hh}"/>
    <line class="tb-l" x1="0" y1="${-hh}" x2="0" y2="${ry}"/>
    <circle class="tb-h" cx="0" cy="${ry}" r="${13 * k}"/>
    <rect class="tb-h" x="${hw - 11 * k}" y="${hh - 11 * k}" width="${22 * k}" height="${22 * k}"/></g>`;
  textSvg.style.display = '';
}

// --- option bar controls ---
function syncTextInputs() {
  const o = selText();
  if (o) {
    curFont = o.font;
    tEl('tSize').value = tEl('tSizeR').value = Math.round(o.size);
    tEl('tRot').value = tEl('tRotR').value = Math.round(((o.rot * 180 / Math.PI) % 360 + 540) % 360 - 180);
    tEl('tAlign').value = o.align; tEl('tStyle').value = o.style || '';
  }
  tEl('tFontBtn').textContent = 'Font · ' + curFont;
}
const TEXT_IDS = ['tSize', 'tSizeR', 'tRot', 'tRotR', 'tAlign', 'tStyle'];
optBox.addEventListener('input', e => {
  const id = e.target.id;
  if (!TEXT_IDS.includes(id)) return;
  if (id === 'tSize') tEl('tSizeR').value = e.target.value;
  if (id === 'tSizeR') tEl('tSize').value = e.target.value;
  if (id === 'tRot') tEl('tRotR').value = e.target.value;
  if (id === 'tRotR') tEl('tRot').value = e.target.value;
  const o = selText(), L = activeLayer;
  if (!o) return;                                       // nothing selected: these are the settings for the next text
  if (L.lock) { toast('This layer is locked'); return; }
  if (!editOpen) { pushVec(L); editOpen = true; }       // one undo step per slider drag / typing burst
  o.size = clamp(+tEl('tSize').value || o.size, 8, 800);
  o.rot = (+tEl('tRot').value || 0) * Math.PI / 180;
  o.align = tEl('tAlign').value; o.style = tEl('tStyle').value;
  renderTexts(L); updateTextBox();
  if (id === 'tStyle') prepareText(o);
});
optBox.addEventListener('change', e => { if (TEXT_IDS.includes(e.target.id)) editOpen = false; });
optBox.addEventListener('click', e => {
  const b = e.target.closest('[data-ta]');
  if (!b) return;
  const act = b.dataset.ta, L = activeLayer, o = selText();
  if (act === 'font') { openFontDialog(); return; }
  if (act === 'load') { fontInput.click(); return; }
  if (act === 'ras') {
    if (L.type !== 'text') { toast('Select a text layer first'); return; }
    L.type = 'raster'; delete L.texts; selTextId = null;
    renderLayerList(); updateTextBox(); toast('Now a normal layer you can paint on');
    return;
  }
  if (!o) { toast('Tap a text first'); return; }
  if (L.lock) { toast('This layer is locked'); return; }
  if (act === 'edit') { editSelectedText(); return; }
  pushVec(L); editOpen = false;
  if (act === 'ch') o.x = stroke.width / 2;
  else if (act === 'cv') o.y = stroke.height / 2;
  else if (act === 'color') o.color = fgColor();
  else if (act === 'del') { L.texts.splice(L.texts.indexOf(o), 1); selTextId = null; }
  renderTexts(L); syncTextInputs(); updateTextBox();
});

// --- font picker + loading your own font file ---
// Fonts you add (a .ttf / .otf / .woff / .woff2 file, or a .zip from a site like DaFont) are kept on this device for next time.
const fontInput = Object.assign(document.createElement('input'), { type: 'file', multiple: true });   // no 'accept': phones grey out zips and fonts otherwise
fontInput.hidden = true;
document.body.appendChild(fontInput);
const userFaces = {};                                   // family -> FontFace
const FONT_RE = /\.(ttf|otf|woff2?)$/i;
const fontDB = (mode, fn) => new Promise((res, rej) => {
  const r = indexedDB.open('csp-fonts', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('fonts', { keyPath: 'name' });
  r.onerror = () => rej(r.error);
  r.onsuccess = () => { const tx = r.result.transaction('fonts', mode), q = fn(tx.objectStore('fonts')); tx.oncomplete = () => res(q && q.result); tx.onerror = () => rej(tx.error); };
});
async function unzipFonts(buf) {                        // every font file inside a .zip, as [{ name, data }]
  const u = new Uint8Array(buf), dv = new DataView(buf);
  let e = -1;
  for (let i = u.length - 22; i >= Math.max(0, u.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('not a zip');
  const count = dv.getUint16(e + 10, true);
  let p = dv.getUint32(e + 16, true);
  const out = [];
  for (let k = 0; k < count; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nlen = dv.getUint16(p + 28, true);
    const elen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    const path = new TextDecoder().decode(u.subarray(p + 46, p + 46 + nlen));
    p += 46 + nlen + elen + clen;
    const file = path.split('/').pop();
    if (!FONT_RE.test(file) || file.startsWith('._') || path.startsWith('__MACOSX')) continue;
    const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true), raw = u.subarray(start, start + csize);
    let data;
    if (method === 0) data = raw.slice().buffer;
    else if (method === 8) data = await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
    else continue;
    out.push({ name: file, data });
  }
  return out;
}
async function addUserFont(fileName, data, exactName) {
  let name = exactName || fileName.replace(/\.[^.]+$/, '').replace(/[^\p{L}\p{N} _-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 40) || 'My font';
  if (!exactName) { const ex = TEXT_FONTS.find(x => x[0] === name); if (ex && !ex[3]) name += ' (file)'; }   // never replace a built-in font
  const face = new FontFace(name, data);
  await face.load();
  if (userFaces[name]) document.fonts.delete(userFaces[name]);
  document.fonts.add(face); userFaces[name] = face;
  if (!TEXT_FONTS.some(x => x[0] === name)) TEXT_FONTS.push([name, 'sans-serif', false, true]);
  fontState[name] = 'ready';
  let saved = false;
  if (!exactName) { try { await fontDB('readwrite', s => s.put({ name, data })); saved = true; } catch (e) {} }
  return { name, saved };
}
async function removeUserFont(name) {
  const i = TEXT_FONTS.findIndex(x => x[0] === name && x[3]);
  if (i < 0) return;
  TEXT_FONTS.splice(i, 1);
  if (userFaces[name]) { document.fonts.delete(userFaces[name]); delete userFaces[name]; }
  try { await fontDB('readwrite', s => s.delete(name)); } catch (e) {}
  if (curFont === name) curFont = 'Comic Neue';
  syncTextInputs(); renderAllTexts();
  toast(`Removed font: ${name}`);
}
fontInput.addEventListener('change', async () => {
  const files = [...fontInput.files];
  fontInput.value = '';
  const added = []; let saved = true, sawFont = false;
  for (const f of files) {
    try {
      const buf = await f.arrayBuffer();
      const items = /\.zip$/i.test(f.name) ? await unzipFonts(buf) : FONT_RE.test(f.name) ? [{ name: f.name, data: buf }] : [];
      for (const it of items) {
        sawFont = true;
        try { const r = await addUserFont(it.name, it.data); added.push(r.name); saved = saved && r.saved; } catch (err) {}
      }
    } catch (err) {}
  }
  if (added.length) {
    setFont(added[added.length - 1]); renderAllTexts();
    toast(`Added ${added.length > 1 ? added.length + ' fonts' : 'font: ' + added[0]}${saved ? ' · saved on this device' : ' · kept until you reload'}`);
  } else toast(sawFont ? 'Could not read that font' : files.some(f => /\.zip$/i.test(f.name)) ? 'No font files (.ttf .otf .woff) found in that zip' : 'Pick a font file (.ttf .otf .woff .woff2) or a .zip');
});
(async () => {                                          // bring back the fonts added in earlier sessions
  try {
    const rows = await fontDB('readonly', s => s.getAll());
    for (const r of rows || []) { try { await addUserFont(r.name, r.data, r.name); } catch (e) {} }
    if (rows && rows.length) { syncTextInputs(); renderAllTexts(); }
  } catch (e) {}
})();
function openFontDialog() {
  if (document.getElementById('saveDlg')) return;
  const dlg = document.createElement('div');
  dlg.id = 'saveDlg';
  dlg.innerHTML = `<div class="sd-box" role="dialog" aria-label="Choose a font">
    <div class="sd-head"><b>Fonts · ${TEXT_FONTS.length}</b><button class="sd-x" id="fdX" aria-label="Close">${icon('close')}</button></div>
    <div class="sd-body fontlist" id="fdList"></div>
    <div class="sd-foot"><button class="btn" id="fdLoad">Add font or .zip…</button><button class="btn" id="fdClose">Close</button></div></div>`;
  document.body.appendChild(dlg);
  const list = dlg.querySelector('#fdList');
  const io = window.IntersectionObserver
    ? new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) { ensureFont(en.target.dataset.f); io.unobserve(en.target); } }), { root: list, rootMargin: '400px' })
    : null;
  const active = (selText() || { font: curFont }).font;
  const onKey = e => { if (e.key === 'Escape') close(); };
  function close() { document.removeEventListener('keydown', onKey); if (io) io.disconnect(); dlg.remove(); }
  document.addEventListener('keydown', onKey);
  TEXT_FONTS.forEach(f => {
    const b = document.createElement('button');
    b.className = 'fontitem' + (f[0] === active ? ' active' : '');
    b.dataset.f = f[0];
    const n = document.createElement('span'); n.className = 'fi-n'; n.textContent = f[0];
    const s = document.createElement('span'); s.className = 'fi-s';
    s.textContent = f[2] ? 'BOOM! あいう 漫画' : 'BOOM! Aa Bb 123';
    s.style.fontFamily = fontStack(f[0]);
    b.append(n, s);
    if (f[3]) {                                          // fonts you added can be removed again
      const x = document.createElement('span'); x.className = 'fi-x'; x.textContent = '✕'; x.title = 'Remove this font';
      x.addEventListener('click', ev => { ev.stopPropagation(); removeUserFont(f[0]); b.remove(); });
      b.appendChild(x);
    }
    b.addEventListener('click', () => { setFont(f[0]); close(); });
    list.appendChild(b);
    if (io) io.observe(b); else ensureFont(f[0]);
  });
  const cur = list.querySelector('.active');
  if (cur) setTimeout(() => cur.scrollIntoView({ block: 'center' }), 0);
  dlg.querySelector('#fdX').onclick = dlg.querySelector('#fdClose').onclick = close;
  dlg.querySelector('#fdLoad').onclick = () => { close(); fontInput.click(); };
  dlg.addEventListener('pointerdown', e => { if (e.target === dlg) close(); });
}

textUiReady = true;
syncTextInputs(); updateTextBox();

selTfReady = true; updateSelBox();


// ================= Works menu: opens first, lists your previous works, saves automatically =================
// Every work is kept on this device (IndexedDB): its layers as PNGs plus manga-panel / text data, and a thumbnail.
var currentId = null, curMeta = null, dirty = false, saveTimer = 0, loadingDoc = false, savingP = Promise.resolve();   // var: updateHistoryBtns() runs before this point
const launcher = document.getElementById('launcher'), saveStateEl = document.getElementById('saveState');
const L$ = id => document.getElementById(id);
let works = [], storeWarned = false, thumbUrls = [];
const picked = new Set();
const ui = { tab: 'manage', fav: false, q: '', sort: 'modified' };
try { ui.sort = localStorage.getItem('mp-sort') || 'modified'; } catch (e) {}

// ---- storage ----
let dbP = null;
const wdb = () => dbP || (dbP = new Promise((res, rej) => {
  if (!window.indexedDB) return rej(new Error('no indexedDB'));
  const r = indexedDB.open('mainpaint-works', 2);
  r.onupgradeneeded = () => { const d = r.result; ['meta', 'data', 'studio'].forEach(n => { if (!d.objectStoreNames.contains(n)) d.createObjectStore(n, { keyPath: 'id' }); }); };
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
}));
const idb = (stores, mode, fn) => wdb().then(db => new Promise((res, rej) => {
  const t = db.transaction(stores, mode);
  let req;
  try { req = fn(t); } catch (e) { return rej(e); }
  t.oncomplete = () => res(req ? req.result : undefined);
  t.onerror = t.onabort = () => rej(t.error);
}));
function storeWarn() {
  if (storeWarned) return;
  storeWarned = true;
  toast('This browser cannot keep your works (storage is blocked). Export your picture to keep it.');
}
async function listWorks() {
  try { works = (await idb('meta', 'readonly', t => t.objectStore('meta').getAll())) || []; }
  catch (e) { works = works.filter(w => w.id === currentId); storeWarn(); }
  const c = works.find(w => w.id === currentId);
  if (c) curMeta = c;
}
const putMeta = m => idb('meta', 'readwrite', t => t.objectStore('meta').put(m));

// ---- saving ----
const setSaveState = t => { saveStateEl.textContent = t; };
function markDirty() {
  if (loadingDoc || !currentId) return;
  dirty = true; setSaveState('Unsaved changes');
  clearTimeout(saveTimer); saveTimer = setTimeout(autoSave, 2500);
}
let lastInput = 0;
['pointerdown', 'pointermove', 'pointerup'].forEach(t => document.addEventListener(t, () => { lastInput = performance.now(); }, { capture: true, passive: true }));
function autoSave() {
  if (cur || performance.now() - lastInput < 1800) { saveTimer = setTimeout(autoSave, 900); return; }   // encoding every layer as PNG must never land in the middle of a flick
  idle(saveWork);
}
const toBlob = (c, type, q) => new Promise(r => c.toBlob(r, type, q));
function saveWork() {
  clearTimeout(saveTimer);
  savingP = savingP.then(async () => {
    if (!dirty || !currentId || loadingDoc) return;
    dirty = false; setSaveState('Saving…');
    try {
      const id = currentId, meta = curMeta, W = stroke.width, H = stroke.height, ls = [];
      for (const l of layers) {
        const o = { name: l.name, visible: l.visible, opacity: l.opacity, blend: l.blend, lock: l.lock, alphaLock: l.alphaLock, type: l.type || 'raster', pinned: !!l.pinned, hold: l.hold || 1, folder: l.folder || null };
        if (l.type === 'vector') Object.assign(o, JSON.parse(JSON.stringify({ panels: l.panels, border: l.border, fill: l.fill })));
        if (l.type === 'text') o.texts = JSON.parse(JSON.stringify(l.texts));
        o.png = await toBlob(l.canvas, 'image/png');
        ls.push(o);
      }
      const k = Math.min(1, 360 / Math.max(W, H));
      const thumb = await toBlob(flattenImage(Math.max(1, Math.round(W * k)), Math.max(1, Math.round(H * k)), false, layers.length - 1), 'image/jpeg', 0.82);
      Object.assign(meta, { modified: Date.now(), w: W, h: H, dpi: docDpi, n: layers.length, thumb, fps: window.mpAnim ? mpAnim.getFps() : undefined });
      const data = { id, layers: ls, active: Math.max(0, layers.indexOf(activeLayer)), paper: layers.indexOf(paperLayer),
                     counts: { layer: layerCount, manga: mangaCount, text: textLayerCount }, extra: docExt.save() };
      await idb(['meta', 'data'], 'readwrite', t => { t.objectStore('data').put(data); return t.objectStore('meta').put(meta); });
      setSaveState(dirty ? 'Unsaved changes' : 'Saved');
    } catch (e) { dirty = true; setSaveState('Not saved'); storeWarn(); }
  });
  return savingP;
}
const flushSave = () => (dirty && currentId ? saveWork() : savingP);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && !cur) flushSave(); });
window.addEventListener('pagehide', () => { if (!cur) flushSave(); });

// ---- creating, opening ----
const ymd = () => { const d = new Date(); return d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0'); };
async function createRecord(name) {
  await listWorks();
  const base = name || `Illustration ${ymd()}`;
  let nm = base, i = 2;
  while (works.some(w => w.name === nm)) nm = `${base} (${i++})`;
  const now = Date.now();
  curMeta = { id: now.toString(36) + Math.random().toString(36).slice(2, 6), name: nm, created: now, modified: now, fav: false,
              w: stroke.width, h: stroke.height, dpi: docDpi, n: layers.length, thumb: null };
  currentId = curMeta.id;
  works.unshift(curMeta);
}
async function newWork(w, h, dpi, transparent, name, drawFn) {
  await flushSave();
  clearTimeout(saveTimer); dirty = false;
  loadingDoc = true; currentId = null; curMeta = null;
  try { newCanvas(w, h, transparent, dpi); if (drawFn) await drawFn(); }
  finally { loadingDoc = false; }
  await createRecord(name);
  dirty = true;
  await saveWork();
  showEditor();
}
async function loadDoc(meta, data) {
  cancelStroke(); pan = null; rotDrag = null; fillTap = null;
  layers.forEach(l => l.canvas.remove());
  layers.length = 0;
  docExt.load(data.extra);
  stroke.width = meta.w; stroke.height = meta.h; docDpi = meta.dpi || 150;
  if (meta.fps && window.mpAnim) mpAnim.setFps(meta.fps);
  setSel(null); syncSelSvg();
  selTextId = null;
  const c = data.counts || {};
  layerCount = c.layer || 0; mangaCount = c.manga || 0; textLayerCount = c.text || 0;
  for (const o of data.layers) {
    const l = makeLayer(o.name);
    Object.assign(l, { visible: o.visible, opacity: o.opacity, blend: o.blend, lock: o.lock, alphaLock: o.alphaLock, pinned: !!o.pinned, hold: o.hold || 1, folder: o.folder || null });
    if (o.type === 'vector') Object.assign(l, { type: 'vector', panels: o.panels, border: o.border, fill: o.fill });
    else if (o.type === 'text') Object.assign(l, { type: 'text', texts: o.texts });
    if (o.png) { try { const img = await decodeImage(o.png); l.ctx.drawImage(img, 0, 0); if (img.close) img.close(); } catch (e) {} }
    layers.push(l);
  }
  if (!layers.length) layers.push(makeLayer('Paper', true));
  paperLayer = layers[data.paper >= 0 && data.paper < layers.length ? data.paper : 0];
  undoStack.length = 0; redoStack.length = 0; updateHistoryBtns();
  normalizeFolders();
  setActive(layers[Math.min(data.active || 0, layers.length - 1)]);
  cv.z = 1; cv.rot = 0; cv.tx = cv.ty = 0;
  fitPaper(); updateCanvasInfo();
  layers.forEach(l => { if (l.type === 'text') l.texts.forEach(prepareText); });   // re-draw text with its font once loaded
}
async function openWork(id) {
  if (id === currentId) { showEditor(); return; }
  await flushSave();
  let meta, data;
  try {
    [meta, data] = await Promise.all([idb('meta', 'readonly', t => t.objectStore('meta').get(id)), idb('data', 'readonly', t => t.objectStore('data').get(id))]);
  } catch (e) { storeWarn(); return; }
  if (!meta || !data) { toast('That work could not be opened'); return; }
  clearTimeout(saveTimer); dirty = false;
  loadingDoc = true;
  try { await loadDoc(meta, data); } finally { loadingDoc = false; }
  currentId = id; curMeta = meta;
  setSaveState('Saved');
  showEditor();
}
const openPicInput = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*' });
openPicInput.hidden = true;
document.body.appendChild(openPicInput);
openPicInput.addEventListener('change', async () => {
  const raw = openPicInput.files[0];
  if (!raw) return;
  const f = (await snapshotFiles([raw]))[0];
  openPicInput.value = '';
  try {
    const img = await decodeImage(f);
    const k = Math.min(1, MAX_SIDE / Math.max(img.width, img.height), Math.sqrt(MAX_PIXELS / (img.width * img.height)));
    const w = Math.max(16, Math.round(img.width * k)), h = Math.max(16, Math.round(img.height * k));
    await newWork(w, h, 150, false, f.name.replace(/\.[^.]+$/, ''), () => { layers[1].ctx.imageSmoothingQuality = 'high'; layers[1].ctx.drawImage(img, 0, 0, w, h); drawThumb(layers[1]); });
  } catch (e) { toast('Could not read that image' + (e && e.message ? ` (${e.message})` : '')); }
});

// ---- show / hide ----
function showEditor() {
  launcher.hidden = true;
  fitPaper();
  try { history.pushState({ editor: 1 }, ''); } catch (e) {}
}
function showLauncher() {
  if (cur) return;
  flushSave();
  launcher.hidden = false;
  renderLauncher();
}
window.addEventListener('popstate', () => { if (launcher.hidden) showLauncher(); });
L$('logoBtn').addEventListener('click', showLauncher);
L$('lTheme').addEventListener('click', () => toggle.click());
L$('lDraw').addEventListener('click', () => { if (currentId) showEditor(); else openNewCanvasDialog(); });

// ---- the grid ----
const fmtDate = ms => new Date(ms).toLocaleString([], { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
function sortedWorks() {
  const q = ui.q.trim().toLowerCase();
  const list = works.filter(w => (!ui.fav || w.fav) && (!q || w.name.toLowerCase().includes(q)));
  const by = { modified: (a, b) => b.modified - a.modified, oldest: (a, b) => a.modified - b.modified,
               created: (a, b) => b.created - a.created, name: (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }) }[ui.sort];
  return list.sort(by);
}
function card(w) {
  const el = document.createElement('div');
  el.className = 'wcard' + (picked.has(w.id) ? ' sel' : '');
  const url = w.thumb ? URL.createObjectURL(w.thumb) : '';
  if (url) thumbUrls.push(url);
  el.innerHTML = `<label class="wchk" title="Select">${icon('check')}<input type="checkbox"${picked.has(w.id) ? ' checked' : ''}></label>` +
    `<div class="wthumb">${url ? `<img alt="" src="${url}">` : ''}</div><div class="wname" title="Tap to rename"></div><div class="wmeta"></div>` +
    `<div class="wacts"><button class="wfav${w.fav ? ' on' : ''}" title="Favorite">${icon('heart')}</button><button class="wdel" title="Delete work" aria-label="Delete work">${icon('trash')}</button><button class="wopen" title="Open">${icon('chev')}</button></div>`;
  el.querySelector('.wname').textContent = w.name;
  el.querySelector('.wmeta').textContent = `${w.w} × ${w.h} px · ${w.n} layer${w.n === 1 ? '' : 's'} · ${fmtDate(w.modified)}`;
  el.querySelector('.wthumb').addEventListener('click', () => openWork(w.id));
  el.querySelector('.wopen').addEventListener('click', () => openWork(w.id));
  el.querySelector('.wdel').addEventListener('click', () => deleteWorks([w.id], w.name));
  el.querySelector('input').addEventListener('change', e => { e.target.checked ? picked.add(w.id) : picked.delete(w.id); el.classList.toggle('sel', e.target.checked); updateSelBar(); });
  el.querySelector('.wfav').addEventListener('click', async e => {
    w.fav = !w.fav; e.currentTarget.classList.toggle('on', w.fav);
    try { await putMeta(w); } catch (err) { storeWarn(); }
    if (ui.fav) renderLauncher();
  });
  el.querySelector('.wname').addEventListener('click', async () => {
    const v = await askText('Rename work', 'Rename', 'Work name', w.name);
    const nm = v && v.replace(/\s+/g, ' ').trim().slice(0, 60);
    if (!nm || nm === w.name) return;
    w.name = nm;
    try { await putMeta(w); } catch (err) { storeWarn(); }
    renderLauncher();
  });
  return el;
}
function updateSelBar() {
  L$('selBar').hidden = !picked.size;
  L$('selCount').textContent = `${picked.size} selected`;
}
function renderLauncher() {
  listWorks().then(() => {
    thumbUrls.forEach(u => URL.revokeObjectURL(u)); thumbUrls = [];
    [...picked].forEach(id => { if (!works.some(w => w.id === id)) picked.delete(id); });
    const home = ui.tab === 'home';
    L$('viewHome').hidden = !home; L$('viewManage').hidden = home;
    launcher.querySelectorAll('.lh-nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === ui.tab));
    L$('lDrawTxt').textContent = currentId ? 'Draw' : 'New canvas';
    if (home) {
      const recent = works.slice().sort((a, b) => b.modified - a.modified).slice(0, 8);
      const g = L$('gridRecent'); g.replaceChildren(...recent.map(card));
      L$('recentEmpty').hidden = recent.length > 0;
      L$('hCont').hidden = !currentId;
      L$('hContName').textContent = curMeta ? curMeta.name : '';
    } else {
      const list = sortedWorks();
      L$('gridAll').replaceChildren(...list.map(card));
      const e = L$('lEmpty');
      e.hidden = list.length > 0;
      e.textContent = works.length ? (ui.fav && !ui.q ? 'No favorites yet. Tap the heart on a work.' : 'No works match your search.')
                                   : 'No works yet. Tap “New work” to start drawing.';
      updateSelBar();
    }
  });
}
launcher.querySelectorAll('.lh-nav button').forEach(b => b.addEventListener('click', () => { ui.tab = b.dataset.tab; renderLauncher(); }));
launcher.querySelectorAll('.seg button').forEach(b => b.addEventListener('click', () => {
  ui.fav = b.dataset.fav === '1';
  launcher.querySelectorAll('.seg button').forEach(x => x.classList.toggle('on', x === b));
  renderLauncher();
}));
L$('lSearch').addEventListener('input', e => { ui.q = e.target.value; renderLauncher(); });
L$('lSort').value = ui.sort;
L$('lSort').addEventListener('change', e => { ui.sort = e.target.value; try { localStorage.setItem('mp-sort', ui.sort); } catch (err) {} renderLauncher(); });
const setCard = v => { launcher.style.setProperty('--card', v + 'px'); L$('lSize').value = v; try { localStorage.setItem('mp-card', v); } catch (e) {} };
try { setCard(+localStorage.getItem('mp-card') || 170); } catch (e) { setCard(170); }
L$('lSize').addEventListener('input', e => setCard(+e.target.value));
['mNew', 'hNew'].forEach(id => L$(id).addEventListener('click', openNewCanvasDialog));
['mOpen', 'hOpen'].forEach(id => L$(id).addEventListener('click', () => openPicInput.click()));
L$('hCont').addEventListener('click', showEditor);

// ---- selection actions ----
function askConfirm(title, msg, okLabel) {
  return new Promise(res => {
    if (document.getElementById('saveDlg')) return res(false);
    const dlg = document.createElement('div');
    dlg.id = 'saveDlg';
    dlg.innerHTML = `<div class="sd-box" role="dialog" aria-label="${title}"><div class="sd-head"><b>${title}</b><button class="sd-x" id="cfX" aria-label="Close">${icon('close')}</button></div>` +
      `<div class="sd-body"><div class="sd-info" id="cfMsg" style="font-size:13px;color:var(--text);text-align:left"></div></div>` +
      `<div class="sd-foot"><button class="btn primary" id="cfOk">${okLabel}</button><button class="btn" id="cfNo">Cancel</button></div></div>`;
    document.body.appendChild(dlg);
    dlg.querySelector('#cfMsg').textContent = msg;
    const done = v => { document.removeEventListener('keydown', onKey); dlg.remove(); res(v); };
    const onKey = e => { if (e.key === 'Escape') done(false); };
    document.addEventListener('keydown', onKey);
    dlg.querySelector('#cfX').onclick = dlg.querySelector('#cfNo').onclick = () => done(false);
    dlg.querySelector('#cfOk').onclick = () => done(true);
    dlg.addEventListener('pointerdown', e => { if (e.target === dlg) done(false); });
  });
}
L$('selAll').addEventListener('click', () => { sortedWorks().forEach(w => picked.add(w.id)); renderLauncher(); });
L$('selNone').addEventListener('click', () => { picked.clear(); renderLauncher(); });
L$('selDel').addEventListener('click', () => deleteWorks([...picked]));
async function deleteWorks(ids, name) {                 // shared by the card's trash button and the "Delete" button of the selection bar
  const one = ids.length === 1;
  if (!ids.length || !(await askConfirm(one ? 'Delete work' : 'Delete works', one && name ? `Delete “${name}”? This cannot be undone.` : `Delete ${ids.length} work${one ? '' : 's'}? This cannot be undone.`, 'Delete'))) return;
  try {
    await idb(['meta', 'data'], 'readwrite', t => { ids.forEach(id => { t.objectStore('meta').delete(id); t.objectStore('data').delete(id); }); });
  } catch (e) { storeWarn(); return; }
  if (ids.includes(currentId)) { currentId = null; curMeta = null; dirty = false; clearTimeout(saveTimer); setSaveState(''); }
  ids.forEach(id => picked.delete(id));
  renderLauncher();
  updateSelBar();
}
L$('selDup').addEventListener('click', async () => {
  const ids = [...picked];
  try {
    for (const id of ids) {
      const [m, d] = await Promise.all([idb('meta', 'readonly', t => t.objectStore('meta').get(id)), idb('data', 'readonly', t => t.objectStore('data').get(id))]);
      if (!m || !d) continue;
      const nid = Date.now().toString(36) + Math.random().toString(36).slice(2, 6), now = Date.now();
      await idb(['meta', 'data'], 'readwrite', t => {
        t.objectStore('data').put({ ...d, id: nid });
        return t.objectStore('meta').put({ ...m, id: nid, name: m.name + ' copy', created: now, modified: now, fav: false });
      });
    }
  } catch (e) { storeWarn(); }
  picked.clear();
  renderLauncher();
});

// ================= Menu bar: File / Edit / Animation / Layer / Select / View / Filter / Window / Help =================
(function () {
  const nav = document.querySelector('.menubar nav');
  let menuEl = null, menuAnchor = null, subs = [];          // menuEl = the open menu, subs = its open flyouts
  const narrowMenu = () => window.innerWidth < 640 || document.body.classList.contains('mobile-ui');   // phones: submenus unfold inline
  const closeSubsAfter = depth => {
    subs = subs.filter(s => { if (s._depth > depth) { if (s._owner) s._owner.classList.remove('exp'); s.remove(); return false; } return true; });
  };
  function closeMenu() {
    subs.forEach(s => s.remove()); subs = [];
    if (menuEl) { menuEl.remove(); menuEl = null; }
    if (menuAnchor) { menuAnchor.classList.remove('open'); menuAnchor = null; }
  }
  // items: { t: label, f: action, k: shortcut text, i: icon name, s: () => [submenu items], dis: () => bool, chk: () => bool }  or null for a divider
  function buildMenu(items, depth) {
    const m = document.createElement('div');
    m.className = 'appmenu' + (depth ? ' am-sub' : '');
    m.setAttribute('role', 'menu'); m._depth = depth;
    items.forEach(it => {
      if (!it) { const hr = document.createElement('i'); hr.className = 'fm-sep'; m.appendChild(hr); return; }
      const b = document.createElement('button');
      b.className = 'fm-item' + (it.s ? ' has-sub' : '');
      b.setAttribute('role', 'menuitem');
      b.innerHTML = '<span class="am-chk"></span><span class="am-t"></span><span class="am-k"></span>';
      const on = it.chk && it.chk();
      b.children[0].innerHTML = on ? icon('check') : it.i ? icon(it.i) : '';
      if (on) b.classList.add('checked');
      b.children[1].textContent = it.t;
      if (it.s) b.children[2].innerHTML = icon('chev'); else b.children[2].textContent = it.k || '';
      b.disabled = !!(it.dis && it.dis());
      if (it.s) {
        b.setAttribute('aria-haspopup', 'true');
        b.addEventListener('click', e => { e.stopPropagation(); openSub(b, it, m); });
        b.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && !narrowMenu() && !b.disabled) openSub(b, it, m, true); });
      } else {
        b.addEventListener('click', () => { closeMenu(); it.f(); });
        b.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') closeSubsAfter(m._depth); });
      }
      m.appendChild(b);
    });
    return m;
  }
  function openSub(b, it, parent, hover) {
    if (narrowMenu()) {                                      // inline accordion
      const nxt = b.nextElementSibling;
      if (nxt && nxt.classList.contains('am-inline')) { nxt.remove(); b.classList.remove('exp'); return; }
      const sm = buildMenu(it.s(), parent._depth + 1), box = document.createElement('div');
      box.className = 'am-inline'; box._depth = parent._depth + 1;
      while (sm.firstChild) box.appendChild(sm.firstChild);
      b.after(box); b.classList.add('exp');
      return;
    }
    if (b._sub && b._sub.isConnected) return;
    closeSubsAfter(parent._depth);
    const sm = buildMenu(it.s(), parent._depth + 1);
    document.body.appendChild(sm);
    subs.push(sm); sm._owner = b; b._sub = sm; b.classList.add('exp');
    const r = b.getBoundingClientRect(), pr = parent.getBoundingClientRect();
    let left = pr.right - 3;
    if (left + sm.offsetWidth > window.innerWidth - 4) left = Math.max(4, pr.left - sm.offsetWidth + 3);
    const top = Math.max(4, Math.min(r.top - 5, window.innerHeight - sm.offsetHeight - 4));
    sm.style.left = left + 'px'; sm.style.top = top + 'px';
    sm.style.maxHeight = Math.max(140, window.innerHeight - top - 8) + 'px';
  }
  function openMenu(anchor, items, kbd) {
    const same = menuAnchor === anchor;
    closeMenu();
    if (typeof closeFileMenu === 'function') closeFileMenu();
    if (same) return;
    const m = buildMenu(items, 0);
    document.body.appendChild(m);
    const r = anchor.getBoundingClientRect();
    m.style.left = Math.max(4, Math.min(r.left, window.innerWidth - m.offsetWidth - 4)) + 'px';
    if (r.bottom > window.innerHeight * 0.6) {               // anchor is near the bottom: open upwards
      m.style.bottom = window.innerHeight - r.top + 4 + 'px';
      m.style.maxHeight = Math.max(140, r.top - 10) + 'px';
    } else {
      m.style.top = r.bottom + 1 + 'px';
      m.style.maxHeight = Math.max(140, window.innerHeight - r.bottom - 10) + 'px';
    }
    menuEl = m; menuAnchor = anchor; anchor.classList.add('open');
    if (kbd) { const f = m.querySelector('.fm-item:not(:disabled)'); if (f) f.focus(); }
  }
  const I = (t, f, k, o) => Object.assign({ t, f, k }, o);
  const noUndo = () => !undoStack.length, noRedo = () => !redoStack.length, noSel = () => !sel;

  // ---------- clipboard ----------
  let clip = null;
  function copyPx(cut) {
    if (cut && !canPaint()) return;
    const t = document.createElement('canvas');
    t.width = stroke.width; t.height = stroke.height;
    const c = t.getContext('2d');
    if (sel) { c.save(); c.clip(selPath(), selRule()); c.drawImage(activeLayer.canvas, 0, 0); c.restore(); }
    else c.drawImage(activeLayer.canvas, 0, 0);
    clip = t;
    if (cut) { if (sel) deleteSel(); else clearLayer(); toast('Cut'); }
    else toast(sel ? 'Copied selection' : 'Copied layer');
  }
  function pastePx() {
    if (!clip) return toast('Nothing to paste yet. Copy or cut something first.');
    const l = makeLayer(`Layer ${++layerCount}`);
    l.ctx.drawImage(clip, 0, 0);
    insertLayerAbove(l);
    setActive(l);
    toast('Pasted as a new layer');
  }
  function clearLayer() {
    if (!canPaint()) return;
    const L = activeLayer;
    pushUndo(L, snap(L));
    L.ctx.clearRect(0, 0, stroke.width, stroke.height);
    drawThumb(L);
  }
  function fillLayer() {
    if (sel) return fillSel();
    if (!canPaint()) return;
    const L = activeLayer;
    pushUndo(L, snap(L));
    L.ctx.save();
    if (L.alphaLock) L.ctx.globalCompositeOperation = 'source-atop';
    L.ctx.fillStyle = fgColor();
    L.ctx.fillRect(0, 0, stroke.width, stroke.height);
    L.ctx.restore();
    drawThumb(L);
  }
  const clearOrDelete = () => sel ? deleteSel() : clearLayer();

  // ---------- filters (act on the active layer, only inside the selection if there is one, always undoable) ----------
  function filterPx(name, fn) {
    if (!canPaint()) return;
    const L = activeLayer, w = stroke.width, h = stroke.height;
    pushUndo(L, snap(L));
    const img = L.ctx.getImageData(0, 0, w, h);
    fn(img.data, w, h);
    putPixels(L, img);
    drawThumb(L);
    toast(name);
  }
  const perPx = f => (d) => { for (let i = 0; i < d.length; i += 4) f(d, i); };
  const lum = (d, i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  const FX = {
    invert: perPx((d, i) => { d[i] = 255 - d[i]; d[i + 1] = 255 - d[i + 1]; d[i + 2] = 255 - d[i + 2]; }),
    gray: perPx((d, i) => { const y = lum(d, i); d[i] = d[i + 1] = d[i + 2] = y; }),
    sepia: perPx((d, i) => {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      d[i] = r * .393 + g * .769 + b * .189; d[i + 1] = r * .349 + g * .686 + b * .168; d[i + 2] = r * .272 + g * .534 + b * .131;
    }),
    bright: k => perPx((d, i) => { d[i] += k * 255; d[i + 1] += k * 255; d[i + 2] += k * 255; }),
    contrast: k => perPx((d, i) => { for (let c = 0; c < 3; c++) d[i + c] = (d[i + c] - 128) * (1 + k) + 128; }),
    sat: k => perPx((d, i) => { const y = lum(d, i); for (let c = 0; c < 3; c++) d[i + c] = y + (d[i + c] - y) * (1 + k); }),
    hue: deg => {
      const a = deg * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a);
      const m = [.213 + cs * .787 - sn * .213, .715 - cs * .715 - sn * .715, .072 - cs * .072 + sn * .928,
                 .213 - cs * .213 + sn * .143, .715 + cs * .285 + sn * .140, .072 - cs * .072 - sn * .283,
                 .213 - cs * .213 - sn * .787, .715 - cs * .715 + sn * .715, .072 + cs * .928 + sn * .072];
      return perPx((d, i) => {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        d[i] = r * m[0] + g * m[1] + b * m[2]; d[i + 1] = r * m[3] + g * m[4] + b * m[5]; d[i + 2] = r * m[6] + g * m[7] + b * m[8];
      });
    },
    poster: n => perPx((d, i) => { for (let c = 0; c < 3; c++) d[i + c] = Math.round(d[i + c] / 255 * (n - 1)) * 255 / (n - 1); }),
    thresh: perPx((d, i) => { const v = lum(d, i) > 128 ? 255 : 0; d[i] = d[i + 1] = d[i + 2] = v; }),
    noise: amt => perPx((d, i) => { const n = (Math.random() - 0.5) * amt; d[i] += n; d[i + 1] += n; d[i + 2] += n; }),
    sharpen: (d, w, h) => {
      const s = new Uint8ClampedArray(d);
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
        const i = (y * w + x) * 4;
        for (let c = 0; c < 3; c++) d[i + c] = 5 * s[i + c] - s[i + c - 4] - s[i + c + 4] - s[i + c - w * 4] - s[i + c + w * 4];
      }
    },
    pixel: n => (d, w, h) => {
      for (let by = 0; by < h; by += n) for (let bx = 0; bx < w; bx += n) {
        let r = 0, g = 0, b = 0, a = 0, cnt = 0;
        const ye = Math.min(h, by + n), xe = Math.min(w, bx + n);
        for (let y = by; y < ye; y++) for (let x = bx; x < xe; x++) { const i = (y * w + x) * 4; r += d[i]; g += d[i + 1]; b += d[i + 2]; a += d[i + 3]; cnt++; }
        r /= cnt; g /= cnt; b /= cnt; a /= cnt;
        for (let y = by; y < ye; y++) for (let x = bx; x < xe; x++) { const i = (y * w + x) * 4; d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = a; }
      }
    },
  };
  function blurLayer(r) {
    if (!canPaint()) return;
    const L = activeLayer, w = stroke.width, h = stroke.height;
    pushUndo(L, snap(L));
    const t = document.createElement('canvas'); t.width = w; t.height = h;
    const c = t.getContext('2d');
    if ('filter' in c) { c.filter = `blur(${r}px)`; c.drawImage(L.canvas, 0, 0); c.filter = 'none'; }
    else {                                                   // browsers without canvas filters: shrink and enlarge
      const s = document.createElement('canvas'); const k = 1 + r;
      s.width = Math.max(1, Math.round(w / k)); s.height = Math.max(1, Math.round(h / k));
      s.getContext('2d').drawImage(L.canvas, 0, 0, s.width, s.height);
      c.imageSmoothingQuality = 'high'; c.drawImage(s, 0, 0, w, h);
    }
    L.ctx.save();
    if (sel) L.ctx.clip(selPath(), selRule());
    L.ctx.globalCompositeOperation = 'copy';
    L.ctx.drawImage(t, 0, 0);
    L.ctx.restore();
    drawThumb(L);
    toast('Blur applied');
  }
  function flipLayer(horizontal) {
    if (!canPaint()) return;
    const L = activeLayer, w = stroke.width, h = stroke.height;
    pushUndo(L, snap(L));
    const t = document.createElement('canvas'); t.width = w; t.height = h;
    t.getContext('2d').drawImage(L.canvas, 0, 0);
    L.ctx.save();
    L.ctx.globalCompositeOperation = 'copy';
    if (horizontal) { L.ctx.translate(w, 0); L.ctx.scale(-1, 1); } else { L.ctx.translate(0, h); L.ctx.scale(1, -1); }
    L.ctx.drawImage(t, 0, 0);
    L.ctx.restore();
    drawThumb(L);
  }

  // ---------- animation preview: every layer is a frame, built up from the bottom (same as Export) ----------
  let anim = null, animMs = 400;
  function stopAnim() {
    if (!anim) return;
    clearInterval(anim.t);
    anim.vis.forEach(([l, v]) => { l.visible = v; applyLayerStyle(l); });
    anim.bar.remove(); anim = null;
  }
  function playAnim() {
    if (anim) return stopAnim();
    if (layers.length < 2) return toast('Add more layers first: each layer is one frame');
    const vis = layers.map(l => [l, l.visible]);
    const bar = document.createElement('div');
    bar.className = 'animbar';
    bar.innerHTML = '<span>Previewing layers as frames</span><button class="btn">Stop</button>';
    bar.querySelector('button').addEventListener('click', stopAnim);
    document.body.appendChild(bar);
    let k = 0;
    const show = () => { layers.forEach((l, j) => { l.visible = vis[j][1] && j <= k; applyLayerStyle(l); }); k = (k + 1) % layers.length; };
    anim = { vis, bar, t: setInterval(show, animMs) };
    show();
  }

  // ---------- help ----------
  function info(title, html) {
    if (document.getElementById('saveDlg')) return;
    const dlg = document.createElement('div');
    dlg.id = 'saveDlg';
    dlg.innerHTML = `<div class="sd-box" role="dialog" aria-label="${title}"><div class="sd-head"><b>${title}</b><button class="sd-x" aria-label="Close">${icon('close')}</button></div>` +
      `<div class="sd-body sd-help">${html}</div><div class="sd-foot"><button class="btn primary">Close</button></div></div>`;
    document.body.appendChild(dlg);
    const done = () => { document.removeEventListener('keydown', onKey); dlg.remove(); };
    const onKey = e => { if (e.key === 'Escape') done(); };
    document.addEventListener('keydown', onKey);
    dlg.querySelector('.sd-x').onclick = dlg.querySelector('.btn').onclick = done;
    dlg.addEventListener('pointerdown', e => { if (e.target === dlg) done(); });
  }
  const ABOUT = `<div class="about"><img class="about-logo" src="Icons/icon.svg" width="96" height="96" alt="KomaPaint! app icon" draggable="false">` +
    `<h2 class="about-name">KomaPaint!</h2>` +
    `<p class="about-by">Made by <b>Kuro</b>, <span class="by-old">Christian</span>, and <b>Claude</b> <em class="by-ai">(AI Assisted)</em></p>` +
    `<i class="about-dot">•</i>` +
    `<p class="about-text">A free drawing app for mangaka and artists. No license, account or purchase needed: open it and draw.</p>` +
    `<p class="about-lic">Released under the perpetual MIT License</p>` +
    `<p class="about-lic-sub">Free to use, copy, modify and share, forever.</p>` +
    `<p class="about-ver">v1.9.0</p></div>`;
  const GUIDE = '<h4>Drawing</h4><p>Pick a tool on the left (pen, pencil, marker, brush, airbrush, screentone, eraser, fill, gradient, shapes, text, balloon, manga panel). Brush size, opacity and stabilization are in the bar under the menu.</p>' +
    '<h4>Brushes</h4><p>The <b>Sub Tool</b> panel lists the brushes of the current tool; tap the star to keep a favorite. <b>Brush Catalog</b> (Window menu, or the button in Sub Tool) shows all 28 brushes with a try-it pad, and <b>Import</b> adds your own brush .json files or any picture as a brush tip.</p>' +
    '<h4>Screentone</h4><p>The <b>Screentone</b> tool paints a halftone dot pattern that is locked to the canvas, so strokes that overlap line up perfectly instead of piling into blobs. Pick a level in Sub Tool (<b>L1</b> fine and light, <b>L2</b> medium, <b>L3</b> heavy shadow, <b>L4</b> coarse and stylized) and use <b>Tone darkness</b> to make the tone lighter or darker.</p>' +
    '<h4>Moving around the canvas</h4><p>Two fingers: <b>pinch</b> to zoom, <b>twist</b> to rotate, <b>drag</b> to pan, <b>tap</b> to undo. On a computer use the mouse wheel to zoom and Alt + wheel to rotate.</p>' +
    '<h4>Panels</h4><p>Navigator, Sub Tool, Color Wheel and Layer are the small icons at the bottom of the left toolbar. Open them from <b>Window</b> too. Drag a panel by its title to move it.</p>' +
    '<h4>Layers</h4><p>Every layer can be hidden, locked, set to a blend mode and faded. Use the <b>Layer</b> menu to add, copy, merge, flip or delete them.</p>' +
    '<h4>Saving</h4><p>Your work is saved automatically on this device. Use <b>File &gt; Export</b> to get a PNG / JPEG / WebP file or a layer-by-layer video.</p>';
  const KEYS = '<table class="sd-keys"><tr><td>Ctrl + Z</td><td>Undo</td></tr><tr><td>Ctrl + Shift + Z / Ctrl + Y</td><td>Redo</td></tr>' +
    '<tr><td>Ctrl + X / C / V</td><td>Cut / Copy / Paste</td></tr><tr><td>Ctrl + A</td><td>Select all</td></tr><tr><td>Ctrl + D</td><td>Deselect</td></tr>' +
    '<tr><td>Delete</td><td>Erase the selection</td></tr><tr><td>Ctrl + S</td><td>Save now</td></tr><tr><td>Esc</td><td>Close a menu</td></tr></table>';

  // ---------- window / view helpers ----------
  const togglePanel = p => p.classList.contains('iconified') ? toggleFromIcon(p) : iconify(p);
  const panelOpen = p => !p.classList.contains('iconified');
  const toggleShow = (sel_, cls) => () => { const el = document.querySelector(sel_); el.style.display = el.style.display === 'none' ? '' : 'none'; };
  const isShown = s => () => document.querySelector(s).style.display !== 'none';
  const fullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => toast('Full screen is not available here'));
    else toast('Full screen is not available here');
  };
  const saveNow = () => { Promise.resolve(flushSave()).then(() => toast('Saved on this device')); };
  const layerExists = () => !!activeLayer;
  const renameLayer = async () => {
    const n = await askText('Rename layer', 'OK', 'Layer name', activeLayer.name);
    if (n && n.trim()) { activeLayer.name = n.trim().replace(/\n/g, ' '); renderLayerList(); }
  };

  // ---------- the menus ----------
  const S = (t, s, i, o) => Object.assign({ t, s, i }, o);                       // submenu entry
  const filterSub = () => [
    I('Brighter', () => filterPx('Brighter', FX.bright(0.1))), I('Darker', () => filterPx('Darker', FX.bright(-0.1))), null,
    I('More contrast', () => filterPx('More contrast', FX.contrast(0.25))), I('Less contrast', () => filterPx('Less contrast', FX.contrast(-0.25))), null,
    I('More saturation', () => filterPx('More saturation', FX.sat(0.3))), I('Less saturation', () => filterPx('Less saturation', FX.sat(-0.3))),
    I('Shift hue +30°', () => filterPx('Hue shifted', FX.hue(30))), null,
    I('Invert colors', () => filterPx('Invert applied', FX.invert)), I('Grayscale', () => filterPx('Grayscale applied', FX.gray)),
    I('Sepia', () => filterPx('Sepia applied', FX.sepia)), I('Posterize', () => filterPx('Posterize applied', FX.poster(4))),
    I('Black and white (threshold)', () => filterPx('Threshold applied', FX.thresh)),
  ];
  const layerItems = () => [
    S('New', () => [I('Raster layer', layerActions.new, '', { i: 'newlayer' }), I('Manga panel layer', () => ensureMangaLayer(true), '', { i: 'manga' })], 'newlayer'),
    S('Folder', () => [I('New folder', layerActions.folder, '', { i: 'newfolder' }), I('Move layer to folder…', layerActions.tofolder, '', { i: 'folder' }),
      I('Rename folder…', () => renameFolder(activeFolder), '', { i: 'pencil', dis: () => !activeFolder }),
      I('Ungroup / delete folder', () => removeFolder(activeFolder), '', { i: 'trash', dis: () => !activeFolder }), null,
      I('Expand all folders', () => { folders.forEach(f => f.open = true); renderLayerList(); }), I('Collapse all folders', () => { folders.forEach(f => f.open = false); renderLayerList(); })], 'newfolder'),
    I('Duplicate layer', layerActions.dup, '', { i: 'copy' }), I('Merge down', layerActions.merge, '', { i: 'merge', dis: () => layers.indexOf(activeLayer) < 1 }),
    I('Delete layer', layerActions.del, '', { i: 'trash' }), null,
    S('Arrange', () => [
      I('Move up', layerActions.up, '', { i: 'up', dis: () => layers.indexOf(activeLayer) >= layers.length - 1 }),
      I('Move down', layerActions.down, '', { i: 'down', dis: () => layers.indexOf(activeLayer) < 1 })]),
    S('Transform', () => [I('Flip horizontally', () => flipLayer(true)), I('Flip vertically', () => flipLayer(false))]), null,
    I('Show layer', () => { activeLayer.visible = !activeLayer.visible; applyLayerStyle(activeLayer); renderLayerList(); }, '', { chk: () => activeLayer.visible, i: 'eye' }),
    I('Lock layer', layerActions.lock, '', { chk: () => activeLayer.lock, i: 'lock' }),
    I('Lock transparent pixels', layerActions.alphalock, '', { chk: () => activeLayer.alphaLock, i: 'select' }), null,
    I('Rename layer…', renameLayer), I('Clear layer', clearLayer),
  ];
  const viewItems = () => [
    I('Zoom in', () => zoomCenter(1.25), '', { i: 'zoom' }), I('Zoom out', () => zoomCenter(1 / 1.25), '', { i: 'minus' }),
    I('Fit to window', () => document.querySelector('.cmdbar button[title="Fit to window"]').click(), '', { i: 'fit' }), null,
    S('Rotate canvas', () => [I('Rotate left 15°', () => rotateCenter(-15), '', { i: 'rotl' }), I('Rotate right 15°', () => rotateCenter(15), '', { i: 'rotr' }), I('Reset rotation', () => rotateTo(0))]),
    I('Brush cursor', () => setCursorOn(!cursorOn), '', { chk: () => cursorOn }),
    I('Rulers', () => document.body.classList.toggle('no-rulers'), '', { chk: () => !document.body.classList.contains('no-rulers') }), null,
    S('Interface', () => [
      I('Mobile layout', () => window.setUIMode && window.setUIMode(document.body.classList.contains('mobile-ui') ? 'desktop' : 'mobile'), '', { chk: () => document.body.classList.contains('mobile-ui') }),
      I('Wide screen scaling', () => desktopBtn.click(), '', { chk: () => view.desktop }),
      I('Interface zoom (cycle)', () => zoomBtn.click()),
      I('Touch position…', openTouchPos),
      I('Dark mode', () => toggle.click(), '', { chk: () => root.dataset.theme === 'dark' })]),
    I('Full screen', fullscreen, '', { chk: () => !!document.fullscreenElement }),
  ];
  const openCatalog = () => window.mpBrushUI && window.mpBrushUI.openCatalog();
  const MENUS = {
    File: () => [
      I('New canvas…', openNewCanvasDialog, '', { i: 'new' }),
      S('Import', () => [I('Photos…', () => importInput.click(), '', { i: 'import' }), I('Import settings…', () => importDialog(0, false)), null, I('Brushes…', () => window.mpBrushUI && window.mpBrushUI.pickFiles(), '', { i: 'brush' })], 'import'), null,
      I('Save now', saveNow, 'Ctrl+S', { i: 'save' }), I('Export…', openExportDialog, '', { i: 'export' }), null,
      I('Back to works menu', showLauncher, '', { i: 'home' }),
    ],
    Edit: () => [
      I('Undo', undo, 'Ctrl+Z', { dis: noUndo, i: 'undo' }), I('Redo', redo, 'Ctrl+Y', { dis: noRedo, i: 'redo' }), null,
      I('Cut', () => copyPx(true), 'Ctrl+X', { i: 'cut' }), I('Copy', () => copyPx(false), 'Ctrl+C', { i: 'copy' }), I('Paste as new layer', pastePx, 'Ctrl+V', { dis: () => !clip, i: 'paste' }), null,
      I('Fill with foreground color', fillLayer, '', { i: 'fill' }), I('Clear', clearOrDelete, 'Del', { i: 'trash' }), null,
      S('Color', () => [
        I('Swap colors', () => document.querySelector('.swatch').click(), '', { i: 'swap' }),
        I('Black and white colors', () => { fgEl.style.background = '#000'; bgEl.style.background = '#fff'; loadFromFg(); })]),
    ],
    Animation: () => {
      const A = window.mpAnim, on = () => A.isOn();
      return [
        I('Animation mode', () => A.toggle(), '', { chk: on }), null,
        I(A.isPlaying() ? 'Pause' : 'Play', () => A.togglePlay(), 'Space', { i: 'play' }),
        I('Onion skin', () => A.onion(), '', { chk: () => A.onionOn(), dis: () => !on() }), null,
        I('Add frame', () => A.add(), '', { i: 'plus' }), I('Duplicate frame', () => A.dup(), '', { dis: () => !on(), i: 'copy' }), I('Delete frame', () => A.del(), '', { dis: () => !on(), i: 'trash' }),
        I('Pin layer to all frames', () => { A.toggle && !on() && A.toggle(); A.pin(); }, '', { dis: () => !on() }), null,
        I('Export animation (GIF / video)…', () => A.exportDlg(), '', { i: 'export' }), null,
        I(anim ? 'Stop build-up preview' : 'Preview layers building up', playAnim),
        I('Export layers build-up…', openExportDialog),
      ];
    },
    Layer: layerItems,
    Select: () => [
      I('Select all', selectAll, 'Ctrl+A', { i: 'select' }), I('Deselect', () => setSel(null), 'Ctrl+D', { dis: noSel, i: 'deselect' }),
      I('Invert selection', () => { sel.inv = !sel.inv; setSel(sel); }, '', { dis: noSel }), null,
      I('Fill selection', fillSel, '', { dis: noSel, i: 'fill' }), I('Delete selection contents', deleteSel, 'Del', { dis: noSel, i: 'trash' }), null,
      I('Lasso selection tool', () => setTool('Selection')),
    ],
    View: viewItems,
    Filter: () => [
      S('Color adjustment', filterSub),
      S('Blur', () => [I('Small', () => blurLayer(2)), I('Medium', () => blurLayer(6)), I('Large', () => blurLayer(14))]),
      S('Effect', () => [I('Sharpen', () => filterPx('Sharpen applied', FX.sharpen)), I('Add noise', () => filterPx('Noise added', FX.noise(40))), null,
        I('Pixelate (small)', () => filterPx('Pixelate applied', FX.pixel(8))), I('Pixelate (large)', () => filterPx('Pixelate applied', FX.pixel(24)))]),
    ],
    Window: () => [
      ...panels.map(p => I(p.dataset.title, () => togglePanel(p), '', { chk: () => panelOpen(p) })), null,
      I('Brush Catalog…', openCatalog, '', { i: 'catalog' }),
      I('Studio mode…', () => window.kpStudio && kpStudio.open(), '', { i: 'manga' }),
      I('Perspective ruler', () => window.kpPersp && kpPersp.toggle(), '', { i: 'persp', chk: () => window.kpPersp && kpPersp.isOn() }),
      I('Reference window…', () => window.kpRef && kpRef.add(), '', { i: 'mountain' }), null,
      S('Workspace', () => [
        I('Show all panels', () => panels.forEach(p => { if (!panelOpen(p)) toggleFromIcon(p); })),
        I('Collapse all panels', () => panels.forEach(p => { if (panelOpen(p)) iconify(p); }))]),
      S('Toolbars', () => [
        I('Command bar', toggleShow('.cmdbar'), '', { chk: isShown('.cmdbar') }),
        I('Tool options bar', toggleShow('.tooloptions'), '', { chk: isShown('.tooloptions') }),
        I('Toolbox', toggleShow('.toolbox'), '', { chk: isShown('.toolbox') })]),
    ],
    Help: () => [
      I('Quick guide', () => info('Quick guide', GUIDE)), I('Keyboard shortcuts', () => info('Keyboard shortcuts', KEYS)),
      I('About KomaPaint', () => info('About', ABOUT)),
    ],
  };

  [...nav.children].forEach(sp => {
    const name = sp.textContent.trim();
    if (!MENUS[name]) return;
    sp.setAttribute('role', 'button'); sp.setAttribute('tabindex', '0');
    sp.addEventListener('click', () => openMenu(sp, MENUS[name]()));
    sp.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') { e.preventDefault(); if (menuAnchor !== sp) openMenu(sp, MENUS[name](), true); else if (menuEl) menuEl.querySelector('.fm-item:not(:disabled)')?.focus(); }
      else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { const o = e.key === 'ArrowRight' ? sp.nextElementSibling : sp.previousElementSibling; if (o && MENUS[o.textContent.trim()]) { e.preventDefault(); o.focus(); if (menuEl) openMenu(o, MENUS[o.textContent.trim()](), true); } }
    });
    sp.addEventListener('pointerenter', e => { if (menuEl && menuAnchor !== sp && e.pointerType === 'mouse') openMenu(sp, MENUS[name]()); });
  });

  // little ≡ icon in each panel's title bar
  const PANEL_MENUS = {
    play: layerItems, pnav: viewItems,
    psub: () => [...BRUSH_GROUPS, 'Eraser'].map(n => I(n, () => setTool(n), '', { chk: () => tool === n })).concat([null,
      I('Brush Catalog…', openCatalog, '', { i: 'catalog' }), I('Import brushes…', () => window.mpBrushUI && window.mpBrushUI.pickFiles(), '', { i: 'import' })]),
    pcol: () => MENUS.Edit().filter(it => it && /colors$/.test(it.t)),
  };
  panels.forEach(p => {
    const em = p.querySelector('header em');
    const mk = PANEL_MENUS[p.dataset.icon];
    if (!em || !mk) return;
    em.style.cursor = 'pointer';
    em.addEventListener('pointerdown', e => e.stopPropagation());
    em.addEventListener('click', e => { e.stopPropagation(); openMenu(em, mk()); });
  });

  // toolbar buttons that had no action
  const tb = t => document.querySelector(`.cmdbar button[title="${t}"]`);
  tb('Cut').addEventListener('click', () => copyPx(true));
  tb('Copy').addEventListener('click', () => copyPx(false));
  tb('Paste').addEventListener('click', pastePx);

  document.addEventListener('pointerdown', e => {
    if (menuEl && ![menuEl, ...subs].some(m => m.contains(e.target)) && !(menuAnchor && menuAnchor.contains(e.target))) closeMenu();
  });
  document.addEventListener('keydown', e => {
    if (menuEl && /^Arrow(Up|Down|Left|Right)$/.test(e.key) && !e.defaultPrevented) {
      const act = document.activeElement, all = [menuEl, ...subs];
      const cur = all.slice().reverse().find(m => m.contains(act)) || subs[subs.length - 1] || menuEl;
      const its = [...cur.querySelectorAll('.fm-item:not(:disabled)')], i = its.indexOf(act);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (its.length) its[i < 0 ? (e.key === 'ArrowDown' ? 0 : its.length - 1) : (i + (e.key === 'ArrowDown' ? 1 : -1) + its.length) % its.length].focus();
      } else if (e.key === 'ArrowRight' && act && act.classList.contains('has-sub')) {
        e.preventDefault(); act.click();
        const sm = act._sub || act.nextElementSibling; sm && sm.querySelector('.fm-item:not(:disabled)')?.focus();
      } else if (e.key === 'ArrowLeft' && cur._depth > 0 && cur._owner) {
        e.preventDefault(); const o = cur._owner; closeSubsAfter(cur._depth - 1); o.focus();
      }
      return;
    }
    if (e.key === 'Escape') { closeMenu(); stopAnim(); return; }
    if (!(e.ctrlKey || e.metaKey)) return;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement && document.activeElement.tagName)) return;
    const k = e.key.toLowerCase();
    if (k === 'c') { e.preventDefault(); copyPx(false); }
    else if (k === 'x') { e.preventDefault(); copyPx(true); }
    else if (k === 'v') { e.preventDefault(); pastePx(); }
    else if (k === 's') { e.preventDefault(); saveNow(); }
  });
  window.addEventListener('resize', closeMenu);
  window.addEventListener('popstate', () => { closeMenu(); stopAnim(); });
  window.mpMenu = { open: openMenu, close: closeMenu, MENUS, playAnim, saveNow };
})();

// ================= Mobile layout (phone UI) + Desktop / Mobile switch =================
(function () {
  const body = document.body;
  const mk = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const ic = n => `<svg class="ic"><use href="#i-${n}"/></svg>`;

  // a few extra icons
  document.querySelector('svg[aria-hidden="true"]').insertAdjacentHTML('beforeend',
    '<symbol id="i-back" viewBox="0 0 24 24"><path d="M15 4l-8 8 8 8"/></symbol>' +
    '<symbol id="i-dots" viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.9" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.9" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.9" fill="currentColor" stroke="none"/></symbol>' +
    '<symbol id="i-swap" viewBox="0 0 24 24"><path d="M4 9h13l-3.5-3.5 M20 15H7l3.5 3.5"/></symbol>' +
    '<symbol id="i-phone" viewBox="0 0 24 24"><path d="M7 3h10v18H7z M11 18h2"/></symbol>' +
    '<symbol id="i-filters" viewBox="0 0 24 24"><circle cx="9" cy="9" r="5.5"/><circle cx="15" cy="9" r="5.5"/><circle cx="12" cy="15" r="5.5"/></symbol>' +
    '<symbol id="i-menus" viewBox="0 0 24 24"><path d="M4 6h16 M4 12h16 M4 18h16"/></symbol>');

  // one unit = 1/720 of the screen width, so the sliders and buttons keep the proportions of the reference screenshot
  document.documentElement.style.setProperty('--u', Math.min(DEVICE_W, 520) / 720 + 'px');

  const dockPanels = {};
  panels.forEach(p => { dockPanels[p.dataset.icon] = p; });
  const P = { brush: dockPanels.psub, color: dockPanels.pcol, layers: dockPanels.play };
  let open = null, lastDraw = 'Pen';

  // ---------- top bar ----------
  const mTop = mk('div', 'm-top m-ui');
  const backBtn = mk('button', 'm-circle', ic('back'));
  backBtn.title = 'Back to the works menu';
  const pill = mk('div', 'm-pill');
  const mUndo = mk('button', '', ic('undo')), mRedo = mk('button', '', ic('redo'));
  mUndo.title = 'Undo'; mRedo.title = 'Redo';
  pill.append(mUndo, mRedo);
  const imgBtn = mk('button', 'm-circle', ic('mountain'));
  imgBtn.title = 'Import a photo';
  const moreBtn = mk('button', 'm-circle m-more', ic('dots'));
  moreBtn.title = 'Menu';
  const grp = mk('div', 'm-topgrp');
  grp.append(pill, imgBtn, moreBtn);
  mTop.append(backBtn, grp);
  document.querySelector('main.workspace').before(mTop);

  backBtn.addEventListener('click', () => showLauncher());
  mUndo.addEventListener('click', () => undo());
  mRedo.addEventListener('click', () => redo());
  imgBtn.addEventListener('click', () => importInput.click());
  const syncHist = () => { mUndo.disabled = undoBtn.disabled; mRedo.disabled = redoBtn.disabled; };
  new MutationObserver(syncHist).observe(undoBtn, { attributes: true, attributeFilter: ['disabled'] });
  new MutationObserver(syncHist).observe(redoBtn, { attributes: true, attributeFilter: ['disabled'] });
  syncHist();

  // the ⋯ menu: the same menus as the desktop menu bar, plus the layout switch
  const M = () => window.mpMenu;
  const sub = name => ({ t: name, s: () => M().MENUS[name]() });   // unfolds inline (accordion) so the main menu stays put
  moreBtn.addEventListener('click', () => {
    if (window.mpModernMenu) { window.mpModernMenu.toggle(); return; }          // the new Menu (menu2.js); the list below is the fallback
    M().open(moreBtn, [
      { t: 'Export image…', f: openExportDialog },
      { t: 'Save now', f: () => M().saveNow() },
      { t: 'Import photos…', f: () => importInput.click() },
      { t: 'Import settings…', f: () => importDialog(0, false) },
      { t: 'New canvas…', f: openNewCanvasDialog }, null,
      sub('Edit'), sub('Layer'), sub('Select'), sub('Filter'), sub('Animation'), sub('View'), sub('Help'), null,
      { t: 'Brush cursor', f: () => { setCursorOn(!cursorOn); toast('Brush cursor ' + (cursorOn ? 'on' : 'off')); }, chk: () => cursorOn },
      { t: 'Flick taper', s: () => [['Off', 0], ['Light', 30], ['Normal', 60], ['Strong', 90]].map(([t, v]) =>
        ({ t, f: () => { document.querySelector('.tooloptions .slider[data-key="flick"]')._set(v / 100); toast('Flick taper: ' + t); }, chk: () => Math.abs(brush.flick - v) < 15 })) },
      { t: 'Dark mode', f: () => toggle.click(), chk: () => document.documentElement.dataset.theme === 'dark' },
      { t: 'Switch to desktop mode', f: () => setUIMode('desktop') },
      { t: 'Back to works menu', f: () => showLauncher() },
    ]);
  });

  // ---------- size / opacity sliders ----------
  const sliders = mk('div', 'm-sliders m-ui');
  const srcOf = key => document.querySelector(`.tooloptions .slider[data-key="${key}"]`);
  const sl = {};
  [['size', 'Brush size'], ['opacity', 'Opacity'], ['tone', 'Tone darkness']].forEach(([key, label]) => {
    const row = mk('div', 'm-srow');
    const track = mk('div', 'm-track' + (key === 'opacity' ? ' chk' : ''));
    track.setAttribute('aria-label', label); track.setAttribute('role', 'slider');
    const fill = mk('i'), knob = mk('s'), pop = mk('em', 'm-pop');       // pop = value bubble next to the thumb (vertical layout, while dragging)
    track.append(fill, knob, pop);
    const val = mk('b');
    row.append(track, val);
    sliders.appendChild(row);
    sl[key] = { track, fill, knob, val, pop, row };
    let down = false;
    const at = e => {
      const r = track.getBoundingClientRect(), kr = knob.offsetWidth / 2;     // the thumb travels between its own radius and the far end
      if (body.classList.contains('m-vslid')) srcOf(key)._set(1 - (e.clientY - r.top - kr) / Math.max(1, r.height - 2 * kr));   // vertical: up = more
      else srcOf(key)._set((e.clientX - r.left - kr) / Math.max(1, r.width - 2 * kr));
      if (key === 'size') { const c = areaCenter(); showRing(c.x, c.y); }
      syncSliders();
    };
    track.addEventListener('pointerdown', e => { down = true; track.classList.add('drag'); track.setPointerCapture(e.pointerId); at(e); });
    track.addEventListener('pointermove', e => { if (down) at(e); });
    ['pointerup', 'pointercancel'].forEach(t => track.addEventListener(t, () => { down = false; track.classList.remove('drag'); if (key === 'size') hideRing(); }));
  });
  window.addEventListener('kp-brushprefs', () => syncSliders());
  function syncSliders() {
    const vs = Math.min(1, Math.max(0, Math.log(Math.max(1, brush.size)) / Math.log(200)));
    const vo = Math.min(1, Math.max(0, brush.opacity / 100));
    [['size', vs, brush.size.toFixed(1)], ['opacity', vo, Math.round(brush.opacity)], ['tone', Math.min(1, Math.max(0, brush.tone / 100)), Math.round(brush.tone)]].forEach(([k, v, t]) => {
      sl[k].track.style.setProperty('--v', v);
      sl[k].val.textContent = t;
      sl[k].pop.textContent = k === 'size' ? 'Size ' + t : k === 'tone' ? 'Tone ' + t + '%' : 'Opacity ' + t + '%';
    });
    sl.tone.row.classList.toggle('m-hide', tool !== 'Screentone');          // the tone slider only shows for the Screentone tool
  }

  // slider layout: 'h' = along the bottom (default), 'vl' / 'vr' = two upright sliders on the left / right screen edge (like Ibis Paint)
  function setSliderMode(m, quiet) {
    if (!['h', 'vl', 'vr'].includes(m)) m = 'h';
    body.classList.toggle('m-vslid', m !== 'h');
    body.classList.toggle('m-vleft', m === 'vl');
    body.classList.toggle('m-vright', m === 'vr');
    try { localStorage.setItem('mp-sliders', m); } catch (e) {}
    window.sliderMode = m;
    syncSliders(); requestAnimationFrame(() => { fitPaper(); applyCanvasView(); });
    if (!quiet) toast(m === 'h' ? 'Sliders along the bottom' : m === 'vl' ? 'Sliders on the left edge' : 'Sliders on the right edge');
  }
  window.setSliderMode = setSliderMode;
  { let sm = 'h'; try { sm = localStorage.getItem('mp-sliders') || 'h'; } catch (e) {} setSliderMode(sm, true); }

  // ---------- bottom dock ----------
  const mDock = mk('div', 'm-dock m-ui');
  const bSwap = mk('button', '', ic('swap')); bSwap.title = 'Switch between pen and eraser';
  const bTool = mk('button', '', ic('pen')); bTool.title = 'Tools';
  const bBrush = mk('button', '', ic('psub')); bBrush.title = 'Brushes';
  const bColor = mk('button', '', '<span class="m-col"></span>'); bColor.title = 'Color';
  const bLayer = mk('button', '', ic('play')); bLayer.title = 'Layers';
  mDock.append(bSwap, bTool, bBrush, bColor, bLayer);
  const keyBtn = { tools: bTool, brush: bBrush, color: bColor, layers: bLayer };

  // tool grid sheet
  const toolSheet = mk('div', 'm-tools m-ui');
  const LABELS = { Operation: 'Hand', 'Rotate view': 'Rotate', 'Move layer': 'Move', Selection: 'Select', 'Manga panel': 'Panels' };
  const cells = {};
  toolBtns.forEach(b => {
    const name = b.title;
    const c = mk('button', 'm-cell', b.innerHTML + `<span>${LABELS[name] || name}</span>`);
    c.addEventListener('click', () => { setTool(name); closeAll(); });
    toolSheet.appendChild(c); cells[name] = c;
  });
  const cFilters = mk('button', 'm-cell', ic('filters') + '<span>Filters</span>');
  cFilters.addEventListener('click', () => M().open(cFilters, M().MENUS.Filter()));
  const cMenus = mk('button', 'm-cell', ic('menus') + '<span>Menus</span>');
  cMenus.addEventListener('click', () => { closeAll(); moreBtn.click(); });
  toolSheet.append(cFilters, cMenus);

  // brush sheet: category chips on top of the real brush list
  const cats = mk('div', 'm-cats');
  [['Pen', 'Pen'], ['Pencil', 'Pencil'], ['Marker', 'Marker'], ['Brush', 'Brush'], ['Airbrush', 'Spray'], ['Screentone', 'Tone'], ['Eraser', 'Eraser']].forEach(([t, label]) => {
    const b = mk('button', 'm-cat', label); b.dataset.t = t;
    b.addEventListener('click', () => { setTool(t); refresh(); });
    cats.appendChild(b);
  });
  P.brush.insertBefore(cats, P.brush.querySelector('.body'));

  // color sheet: the swatches + a palette on top of the real colour wheel
  const colBody = P.color.querySelector('.body.color');
  const colRow = mk('div', 'm-colrow', '<button class="m-cfg" title="Foreground"></button><button class="m-cbg" title="Background"></button><button class="m-cswap" title="Swap colors">' + ic('swap') + '</button>');
  colBody.before(colRow);
  colRow.querySelector('.m-cswap').addEventListener('click', () => document.querySelector('.swatch').click());
  colRow.querySelector('.m-cbg').addEventListener('click', () => document.querySelector('.swatch').click());
  const PAL = ['#000000', '#ffffff', '#ff2d5f', '#ff5a4f', '#ff8a4c', '#c27a20', '#ffc23d', '#fff7c6',
    '#fff830', '#d1ff7a', '#86e068', '#2b9e25', '#1c6b3c', '#35a98a', '#25e2d8', '#8ff6ff',
    '#c4ecff', '#7fc8ff', '#3399ee', '#2f6fdc', '#1a44db', '#5a5aff', '#5c42d6', '#b784ff',
    '#8f2bd0', '#ee8cff', '#ffc3f8', '#ff5cbf', '#b0406a', '#b07d78', '#745040', '#4a3524'];
  const pal = mk('div', 'm-pal');
  PAL.forEach(c => {
    const b = mk('button'); b.style.background = c; b.title = c;
    b.addEventListener('click', () => { fgEl.style.background = c; loadFromFg(); });
    pal.appendChild(b);
  });
  colBody.after(pal);
  const syncColors = () => {
    const fg = fgColor(), bg = getComputedStyle(bgEl).backgroundColor;
    bColor.querySelector('.m-col').style.background = fg;
    colRow.querySelector('.m-cfg').style.background = fg;
    colRow.querySelector('.m-cbg').style.background = bg;
  };
  new MutationObserver(syncColors).observe(fgEl, { attributes: true, attributeFilter: ['style'] });
  new MutationObserver(syncColors).observe(bgEl, { attributes: true, attributeFilter: ['style'] });

  document.body.append(mDock, toolSheet, sliders);

  // ---------- opening / closing sheets ----------
  function closeAll() {
    open = null;
    body.classList.remove('m-sheet');
    toolSheet.classList.remove('show');
    Object.values(P).forEach(p => { if (p.classList.contains('m-open')) { p.classList.remove('m-open'); iconify(p); } });
    Object.values(keyBtn).forEach(b => b.classList.remove('on'));
    if (window.mpMenu) window.mpMenu.close();
  }
  function openSheet(key) {
    if (open === key) return closeAll();
    closeAll();
    open = key;
    body.classList.add('m-sheet');
    keyBtn[key].classList.add('on');
    if (key === 'tools') toolSheet.classList.add('show');
    else {
      const p = P[key];
      if (!p.classList.contains('floating')) { p.classList.add('floating'); document.body.appendChild(p); updateDock(); }
      p.classList.remove('iconified', 'min');
      p.classList.add('m-open');
      p.style.zIndex = ++topZ;
    }
    refresh();
  }
  bTool.addEventListener('click', () => openSheet('tools'));
  bBrush.addEventListener('click', () => openSheet('brush'));
  bColor.addEventListener('click', () => openSheet('color'));
  bLayer.addEventListener('click', () => openSheet('layers'));
  bSwap.addEventListener('click', () => {
    if (tool === 'Eraser') setTool(lastDraw); else { if (!DRAW_TOOLS.has(tool)) lastDraw = 'Pen'; setTool('Eraser'); }
    refresh();
  });
  area.addEventListener('pointerdown', () => { if (body.classList.contains('mobile-ui') && open) closeAll(); }, true);

  // ---------- keep everything in step with the real tool state ----------
  function refresh() {
    if (DRAW_TOOLS.has(tool)) lastDraw = tool;
    const active = toolBtns.find(b => b.classList.contains('active'));
    if (active) bTool.innerHTML = active.innerHTML;
    Object.entries(cells).forEach(([n, c]) => c.classList.toggle('on', n === tool));
    cats.querySelectorAll('.m-cat').forEach(c => c.classList.toggle('on', c.dataset.t === tool));
    body.classList.toggle('m-noslid', !(DRAW_TOOLS.has(tool) || tool === 'Eraser'));
    syncSliders(); syncColors();
  }
  new MutationObserver(refresh).observe(document.querySelector('.toolscroll'), { attributes: true, subtree: true, attributeFilter: ['class'] });
  refresh();

  // ---------- hide the controls while a finger is on the canvas, so nothing covers the drawing ----------
  const touching = new Set();
  let showT = 0;
  const hideLater = () => { clearTimeout(showT); showT = setTimeout(() => body.classList.remove('m-drawing'), 200); };
  area.addEventListener('pointerdown', e => { touching.add(e.pointerId); clearTimeout(showT); body.classList.add('m-drawing'); }, true);
  const lift = e => { if (touching.delete(e.pointerId) && !touching.size) hideLater(); };
  window.addEventListener('pointerup', lift, true);
  window.addEventListener('pointercancel', lift, true);
  ['touchend', 'touchcancel'].forEach(t => window.addEventListener(t, e => { if (!e.touches.length) { touching.clear(); hideLater(); } }, true));
  document.addEventListener('visibilitychange', () => { touching.clear(); body.classList.remove('m-drawing'); });

  // ---------- Desktop / Mobile switch ----------
  const touchy = matchMedia('(pointer: coarse)').matches || DEVICE_W < 900;
  const swBtn = mk('button', 'ui-switch', ic('phone') + '<span>Mobile</span>');
  swBtn.id = 'uiSwitch';
  document.getElementById('themeToggle').before(swBtn);
  function setUIMode(m, init) {
    closeAll();
    body.classList.toggle('mobile-ui', m === 'mobile');
    swBtn.title = 'Switch to mobile layout';
    if (touchy) { view.desktop = m === 'desktop'; applyView(); }     // on a phone, desktop mode also widens the page
    try { localStorage.setItem('mp-ui', m); } catch (e) {}
    refresh();
    requestAnimationFrame(() => { fitPaper(); applyCanvasView(); });
    if (!init) toast(m === 'mobile' ? 'Mobile layout' : 'Desktop layout');
  }
  window.setUIMode = setUIMode;
  swBtn.addEventListener('click', () => setUIMode('mobile'));
  let saved = null;
  try { saved = localStorage.getItem('mp-ui'); } catch (e) {}
  setUIMode(saved === 'mobile' || saved === 'desktop' ? saved : (matchMedia('(pointer: coarse)').matches && DEVICE_W < 900 ? 'mobile' : 'desktop'), true);
})();

// ---- start on the works menu ----
renderLauncher();