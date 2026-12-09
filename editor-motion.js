// Editor motion helpers (see editor-motion.css)
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const body = document.body, L = $('#launcher');
  const later = (fn, ms) => setTimeout(fn, ms);

  // ---- 1. when a work is opened from the Works Menu, replay the editor's entrance (the app-start animation ran behind the menu) ----
  let edT = 0;
  if (L) new MutationObserver(() => {
    if (!L.hidden) return;
    body.classList.remove('ed-in'); void body.offsetWidth; body.classList.add('ed-in');
    clearTimeout(edT); edT = later(() => body.classList.remove('ed-in'), 1100);
  }).observe(L, { attributes: true, attributeFilter: ['hidden'] });

  // ---- 2. the Menu panel: rows/tiles stagger in on first open (page changes already carry .in-fwd / .in-back) ----
  new MutationObserver(list => list.forEach(m => m.addedNodes.forEach(n => {
    if (n.nodeType === 1 && n.classList.contains('mm-root')) { n.classList.add('mm-fresh'); later(() => n.classList.remove('mm-fresh'), 700); }
  }))).observe(body, { childList: true });

  // ---- 3. tool options bar: re-enter its contents when the tool / brush title changes ----
  const opts = $('.tooloptions'), title = $('.opt-title');
  if (opts && title) {
    let swT = 0, last = title.textContent;
    new MutationObserver(() => {
      if (title.textContent === last) return;
      last = title.textContent;
      opts.classList.remove('ed-swap'); void opts.offsetWidth; opts.classList.add('ed-swap');
      clearTimeout(swT); swT = later(() => opts.classList.remove('ed-swap'), 500);
    }).observe(title, { childList: true, characterData: true, subtree: true });
  }

  // ---- 4. zoom / fit / rotate buttons glide the canvas; finger gestures stay instant ----
  const paper = $('#paper');
  if (paper) {
    let ceT = 0;
    const ease = () => { paper.classList.add('cv-ease'); clearTimeout(ceT); ceT = later(() => paper.classList.remove('cv-ease'), 380); };
    document.addEventListener('click', e => {
      const b = e.target.closest && e.target.closest('#mbZoomOut,#mbZoom,#mbZoomIn,.mb-zoom,.mb-btn[id^="mbZoom"],.mb-btn[id^="mbRot"],.navbar .ic,.rotbar [data-rot],[title="Fit to window"],[title="Rotate left"],[title="Rotate right"]');
      if (b) ease();
    }, true);
    const z = $('#mbZoom');
    if (z) new MutationObserver(() => { z.classList.remove('tick'); void z.offsetWidth; z.classList.add('tick'); }).observe(z, { childList: true, characterData: true, subtree: true });
  }

  // ---- 5. a freshly added layer drops into the list ----
  const lays = $('.layers');
  if (lays) {
    let n = lays.querySelectorAll('.layer').length;
    new MutationObserver(() => {
      const rows = lays.querySelectorAll('.layer'), c = rows.length;
      if (c > n) { const a = lays.querySelector('.layer.active'); if (a) { a.classList.add('lay-new'); later(() => a.classList.remove('lay-new'), 450); } }
      n = c;
    }).observe(lays, { childList: true });
  }

  // ---- 6. exit animation for phone sheets and floating palettes: a ghost copy fades out where the panel was ----
  const lastRect = new WeakMap();
  const remember = el => { if (el.isConnected && el.offsetParent !== null || getComputedStyle(el).display !== 'none') { const r = el.getBoundingClientRect(); if (r.width > 40) lastRect.set(el, r); } };
  const track = () => document.querySelectorAll('.panel.floating, .m-tools').forEach(remember);
  ['pointerup', 'transitionend', 'animationend'].forEach(t => document.addEventListener(t, () => requestAnimationFrame(track), true));
  const ghost = el => {
    const r = lastRect.get(el);
    if (!r || !el.isConnected) return;
    const g = el.cloneNode(true);
    g.querySelectorAll('[id]').forEach(x => x.removeAttribute('id')); g.removeAttribute('id');
    const src = el.querySelectorAll('canvas'), dst = g.querySelectorAll('canvas');
    src.forEach((c, i) => { try { dst[i].getContext('2d').drawImage(c, 0, 0); } catch (e) {} });
    g.classList.add('mm-ghost');
    g.classList.remove('show');
    if (el.classList.contains('m-tools')) g.classList.add('show');
    if (el.classList.contains('panel')) g.classList.add(body.classList.contains('mobile-ui') ? 'm-open' : 'floating');
    // !important: the phone sheets are placed with `left:50%!important` + translateX(-50%), which plain inline styles cannot beat
    const st = { position: 'fixed', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', right: 'auto', bottom: 'auto', margin: '0',
      transform: 'none', 'max-height': 'none', 'max-width': 'none', 'z-index': '9400', display: el.classList.contains('m-tools') ? 'grid' : 'flex' };
    for (const k in st) g.style.setProperty(k, st[k], 'important');
    body.appendChild(g);
    later(() => g.remove(), 260);
  };
  const watch = el => {
    new MutationObserver(recs => {
      for (const m of recs) {
        const was = (m.oldValue || '').split(/\s+/), now = el.classList;
        const wasOpen = was.includes('m-open') || was.includes('show'), isOpen = now.contains('m-open') || now.contains('show');
        const wasFloat = was.includes('floating') && !was.includes('iconified'), isFloat = now.contains('floating') && !now.contains('iconified');
        if ((wasOpen && !isOpen) || (wasFloat && !isFloat && !body.classList.contains('mobile-ui'))) { ghost(el); break; }
      }
    }).observe(el, { attributes: true, attributeFilter: ['class'], attributeOldValue: true });
  };
  document.querySelectorAll('.panel, .m-tools').forEach(watch);
  new MutationObserver(l => l.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1 && n.classList.contains('m-tools')) watch(n); }))).observe(body, { childList: true });
  requestAnimationFrame(track);
})();
