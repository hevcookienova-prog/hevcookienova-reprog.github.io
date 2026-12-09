// KomaPaint - modern top bar + the new Menu.
// Loaded after script.js, so it can use the app's own functions (undo, zoomCenter, openExportDialog ...) and the command list that the old
// menu bar was built from (window.mpMenu.MENUS). Nothing here changes how drawing works; the old menu bar and command bar stay in the page
// (hidden) because the rest of the app still reads and clicks them.
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const ic = n => `<svg class="ic"><use href="#i-${n}"/></svg>`;
  const mk = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const M = () => window.mpMenu;
  const isMobileUI = () => document.body.classList.contains('mobile-ui');
  const launcherOpen = () => { const l = $('#launcher'); return !!l && !l.hidden; };

  // ---------- a few more icons ----------
  $('svg[aria-hidden="true"]').insertAdjacentHTML('beforeend',
    '<symbol id="i-bolt" viewBox="0 0 24 24"><path d="M13 3L5 14h6l-1 7 8-11h-6z"/></symbol>' +
    '<symbol id="i-gear" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3 M12 18.5v3 M2.5 12h3 M18.5 12h3 M5.3 5.3l2.1 2.1 M16.6 16.6l2.1 2.1 M5.3 18.7l2.1-2.1 M16.6 7.4l2.1-2.1"/></symbol>' +
    '<symbol id="i-fliph" viewBox="0 0 24 24"><path d="M12 3v18 M8 7l-5 5 5 5z M16 7l5 5-5 5z"/></symbol>' +
    '<symbol id="i-flipv" viewBox="0 0 24 24"><path d="M3 12h18 M7 8l5-5 5 5z M7 16l5 5 5-5z"/></symbol>' +
    '<symbol id="i-invert" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 010 17z" fill="currentColor"/></symbol>' +
    '<symbol id="i-contrast" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17"/><path d="M12 3.5a8.5 8.5 0 010 17z" fill="currentColor" fill-opacity=".35" stroke="none"/></symbol>' +
    '<symbol id="i-blur" viewBox="0 0 24 24"><path d="M12 3s6 6.4 6 11a6 6 0 01-12 0c0-4.6 6-11 6-11z"/></symbol>' +
    '<symbol id="i-sparkle" viewBox="0 0 24 24"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/></symbol>' +
    '<symbol id="i-grid" viewBox="0 0 24 24"><path d="M4 4h16v16H4z M4 12h16 M12 4v16"/></symbol>' +
    '<symbol id="i-film" viewBox="0 0 24 24"><path d="M4 5h16v14H4z M8 5v14 M16 5v14 M4 9.5h4 M4 14.5h4 M16 9.5h4 M16 14.5h4"/></symbol>' +
    '<symbol id="i-ruler" viewBox="0 0 24 24"><path d="M3 8h18v8H3z M7 8v3.5 M11 8v2.5 M15 8v3.5 M19 8v2.5"/></symbol>' +
    '<symbol id="i-ring" viewBox="0 0 24 24"><circle cx="12" cy="12" r="7.5"/><path d="M12 12h.01" stroke-width="3"/></symbol>' +
    '<symbol id="i-keyboard" viewBox="0 0 24 24"><path d="M3 7h18v10H3z M7 11h.01 M11 11h.01 M15 11h.01 M19 11h.01 M8 14h8" stroke-width="1.9"/></symbol>' +
    '<symbol id="i-info" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v5 M12 8h.01" stroke-width="2"/></symbol>' +
    '<symbol id="i-book" viewBox="0 0 24 24"><path d="M5 4h9a3 3 0 013 3v13H8a3 3 0 01-3-3z M5 17a3 3 0 013-3h9"/></symbol>' +
    '<symbol id="i-help" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M9.6 9.6a2.5 2.5 0 114 2c-1.1.7-1.6 1.1-1.6 2.1 M12 17h.01" stroke-width="1.9"/></symbol>' +
    '<symbol id="i-window" viewBox="0 0 24 24"><path d="M3 5h18v14H3z M3 9h18"/></symbol>' +
    '<symbol id="i-panels" viewBox="0 0 24 24"><path d="M3 4h18v16H3z M15 4v16 M15 9h6 M15 14h6"/></symbol>' +
    '<symbol id="i-sliders" viewBox="0 0 24 24"><path d="M4 8h9 M19 8h1 M4 16h1 M11 16h9"/><circle cx="16" cy="8" r="2.5"/><circle cx="8" cy="16" r="2.5"/></symbol>' +
    '<symbol id="i-dot" viewBox="0 0 24 24"><circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none"/></symbol>');

  // ---------- icon for a menu entry (entries of the old menus mostly have none) ----------
  const ICON_RULES = [
    [/^Navigator/, 'pnav'], [/^Sub Tool/, 'psub'], [/^Color Wheel/, 'pcol'], [/^Layer$/, 'play'],
    [/^Brush cursor/, 'ring'], [/^Rulers/, 'ruler'], [/^(Interface|Toolbars|Toolbox|Top bar|Tool options)/, 'window'],
    [/^(Workspace|Show all panels|Collapse all)/, 'panels'], [/^Full screen/, 'fit'], [/^Rotate canvas/, 'rotr'], [/^Reset rotation/, 'rotl'],
    [/^Arrange/, 'up'], [/^Transform|^Flip vert/, 'flipv'], [/^Flip hor/, 'fliph'], [/^Rename/, 'pencil'], [/^Clear/, 'eraser'],
    [/^Invert/, 'invert'], [/^Lasso/, 'select'],
    [/^Brighter/, 'sun'], [/^Darker/, 'moon'],
    [/^Color adjustment|contrast|Grayscale|threshold/i, 'contrast'],
    [/saturation|^Shift hue|Sepia|^Color$|Black and white colors/i, 'pcol'],
    [/^Blur|^Small$|^Medium$|^Large$/, 'blur'], [/^Effect|Sharpen|noise/i, 'sparkle'], [/Posterize|Pixelate/, 'grid'],
    [/^Animation mode|^Export animation/, 'film'], [/Onion/, 'copy'], [/Pin layer/, 'lock'], [/build-up/i, 'play'],
    [/^Quick guide/, 'book'], [/^Keyboard/, 'keyboard'], [/^About/, 'info'],
    [/^Dark mode/, 'moon'], [/^Mobile layout/, 'phone'], [/^Wide screen/, 'desktop'], [/^Touch position/, 'hand'], [/^Interface zoom/, 'zoom'],
    [/^Flick taper/, 'pen'], [/^Rotate (left|right)/, 'rotl'], [/^Zoom/, 'zoom'], [/^Fit/, 'fit'],
  ];
  const iconFor = it => { if (it.i) return it.i; for (const [re, n] of ICON_RULES) if (re.test(it.t)) return n; return 'dot'; };

  // ---------- categories ----------
  const I = (t, f, k, o) => Object.assign({ t, f, k }, o);
  const S = (t, s, i, o) => Object.assign({ t, s, i }, o);
  const CATS = [
    { id: 'quick', t: 'Quick', i: 'bolt' }, { id: 'File', t: 'File', i: 'open' }, { id: 'Edit', t: 'Edit', i: 'pencil' },
    { id: 'Layer', t: 'Layers', i: 'play' }, { id: 'Select', t: 'Select', i: 'select' }, { id: 'View', t: 'Canvas', i: 'fit' },
    { id: 'Filter', t: 'Filters', i: 'filters' }, { id: 'Animation', t: 'Animation', i: 'film' }, { id: 'Window', t: 'Window', i: 'window' },
    { id: 'Settings', t: 'Settings', i: 'gear' }, { id: 'Help', t: 'Help', i: 'help' },
  ];
  const showFlag = sel => ({ chk: () => $(sel) && $(sel).style.display !== 'none',
    f: () => { const el = $(sel); el.style.display = el.style.display === 'none' ? '' : 'none'; requestAnimationFrame(() => { if (typeof fitPaper === 'function') fitPaper(); }); } });
  const fullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => toast('Full screen is not available here'));
    else toast('Full screen is not available here');
  };
  const settingsItems = () => [
    I('Dark mode', () => toggle.click(), '', { chk: () => document.documentElement.dataset.theme === 'dark', i: 'moon' }),
    I('Phone layout', () => window.setUIMode && setUIMode(isMobileUI() ? 'desktop' : 'mobile'), '', { chk: isMobileUI, i: 'phone' }),
    I('Brush cursor', () => setCursorOn(!cursorOn), '', { chk: () => cursorOn, i: 'ring' }),
    S('Size / opacity sliders', () => [['Horizontal (bottom)', 'h'], ['Vertical (left edge)', 'vl'], ['Vertical (right edge)', 'vr']].map(([t, v]) =>
      I(t, () => window.setSliderMode && setSliderMode(v), '', { chk: () => (window.sliderMode || 'h') === v, i: 'sliders' })), 'sliders'), null,
    S('Flick taper', () => [['Off', 0], ['Light', 30], ['Normal', 60], ['Strong', 90]].map(([t, v]) =>
      I(t, () => { document.querySelector('.tooloptions .slider[data-key="flick"]')._set(v / 100); }, '', { chk: () => Math.abs(brush.flick - v) < 15 })), 'pen'),
    I('Touch position…', openTouchPos, '', { i: 'hand' }),
    I('Interface zoom (cycle)', () => zoomBtn.click(), '', { i: 'zoom' }),
    I('Wide screen scaling', () => desktopBtn.click(), '', { chk: () => view.desktop, i: 'desktop' }),
    I('Full screen', fullscreen, '', { chk: () => !!document.fullscreenElement, i: 'fit' }),
  ];
  function itemsFor(id) {
    try {
      if (id === 'Settings') return settingsItems();
      let a = M().MENUS[id]();
      if (id === 'Window') a = a.map(it => it && it.t === 'Toolbars' ? S('Toolbars', () => [
        I('Top bar', showFlag('.mbar').f, '', { chk: showFlag('.mbar').chk }),
        I('Tool options bar', showFlag('.tooloptions').f, '', { chk: showFlag('.tooloptions').chk }),
        I('Toolbox', showFlag('.toolbox').f, '', { chk: showFlag('.toolbox').chk })]) : it);
      return a;
    } catch (e) { console.error('menu', id, e); return []; }
  }
  const panelByIcon = n => panels.find(p => p.dataset.icon === n);
  const openPanel = n => { const p = panelByIcon(n); if (p && p.classList.contains('iconified')) toggleFromIcon(p); };

  // Quick page: big one-tap tiles
  const quickTiles = () => [
    { t: 'New canvas', i: 'new', f: () => openNewCanvasDialog() },
    { t: 'Import photo', i: 'import', f: () => importInput.click() },
    { t: 'Save', i: 'save', f: () => M().saveNow() },
    { t: 'Export', i: 'export', f: () => openExportDialog() },
    { t: 'Undo', i: 'undo', f: () => undo(), dis: () => !undoStack.length },
    { t: 'Redo', i: 'redo', f: () => redo(), dis: () => !redoStack.length },
    { t: 'Select all', i: 'select', f: () => selectAll() },
    { t: 'Fit view', i: 'fit', f: () => $('.cmdbar button[title="Fit to window"]').click() },
    { t: 'Layers', i: 'play', f: () => openPanel('play') },
    { t: 'Brushes', i: 'brush', f: () => (window.mpBrushUI ? mpBrushUI.openCatalog() : openPanel('psub')) },
    { t: 'Colors', i: 'pcol', f: () => openPanel('pcol') },
    { t: 'Dark mode', i: 'moon', f: () => toggle.click(), chk: () => document.documentElement.dataset.theme === 'dark', keep: true },
  ];

  // ---------- the menu ----------
  let root = null, cat = 'quick', stack = [], query = '', closing = false, lastScroll = 0;
  const tip = () => (matchMedia('(pointer: coarse)').matches ? 'Tap a command to run it.' : 'Press Ctrl+K from anywhere to search every command.');

  function rowEl(it, crumb) {
    const b = mk('button', 'mm-row');
    const dis = !!(it.dis && it.dis()), on = !!(it.chk && it.chk());
    b.disabled = dis;
    b.setAttribute('role', it.chk ? 'menuitemcheckbox' : 'menuitem');
    if (it.chk) b.setAttribute('aria-checked', on ? 'true' : 'false');
    b.innerHTML = `<span class="mm-ic">${ic(iconFor(it))}</span><span class="mm-t"><span></span>${crumb ? '<small></small>' : ''}</span><span class="mm-end"></span>`;
    b.querySelector('.mm-t span').textContent = it.t;
    if (crumb) b.querySelector('small').textContent = crumb;
    const end = b.querySelector('.mm-end');
    if (it.s) { end.innerHTML = ic('chev'); b.classList.add('has-sub'); }
    else if (it.chk) end.innerHTML = `<i class="mm-sw${on ? ' on' : ''}"><s></s></i>`;
    else if (it.k) end.innerHTML = `<kbd></kbd>`, end.firstChild.textContent = it.k;
    b.addEventListener('click', () => run(it));
    return b;
  }
  function listEl(items) {
    const w = mk('div', 'mm-list');
    items.forEach(it => {
      if (!it) { if (w.lastChild && !w.lastChild.classList.contains('mm-sep')) w.appendChild(mk('i', 'mm-sep')); return; }
      w.appendChild(rowEl(it));
    });
    if (w.lastChild && w.lastChild.classList.contains('mm-sep')) w.lastChild.remove();
    return w;
  }
  function tilesEl() {
    const g = mk('div', 'mm-tiles');
    quickTiles().forEach(it => {
      const b = mk('button', 'mm-tile' + (it.chk && it.chk() ? ' on' : ''), `${ic(it.i)}<span></span>`);
      b.querySelector('span').textContent = it.t;
      b.disabled = !!(it.dis && it.dis());
      b.addEventListener('click', () => run(it));
      g.appendChild(b);
    });
    return g;
  }
  // every command of every menu, with the path to it (for search)
  function flatten() {
    const out = [];
    const walk = (items, path) => items.forEach(it => {
      if (!it) return;
      if (it.s) { let sub = []; try { sub = it.s(); } catch (e) {} walk(sub, [...path, it.t]); }
      else out.push({ it, path });
    });
    CATS.filter(c => c.id !== 'quick').forEach(c => walk(itemsFor(c.id), [c.t]));
    return out;
  }
  const score = (label, q) => {
    const l = label.toLowerCase();
    if (l === q) return 0; if (l.startsWith(q)) return 1;
    if (l.split(/[\s·/()…]+/).some(w => w.startsWith(q))) return 2;
    if (l.includes(q)) return 3;
    let i = 0; for (const ch of l) if (ch === q[i]) i++;
    return i === q.length ? 5 : -1;
  };
  function resultsEl(q) {
    const w = mk('div', 'mm-list'), ql = q.trim().toLowerCase();
    const hits = [];
    flatten().forEach(e => {
      let s = score(e.it.t, ql);
      if (s < 0) { const sp = score(e.path.join(' '), ql); if (sp >= 0 && sp <= 3) s = 6 + sp; }
      if (s >= 0) hits.push({ ...e, s });
    });
    hits.sort((a, b) => a.s - b.s);
    hits.slice(0, 40).forEach(h => w.appendChild(rowEl(h.it, h.path.join(' › '))));
    if (!hits.length) w.appendChild(mk('p', 'mm-none', `Nothing matches “${q.replace(/[<>&]/g, '')}”.`));
    return w;
  }

  function render(dir) {
    if (!root) return;
    const page = $('.mm-page', root), body = $('.mm-body', root), keep = body.scrollTop;
    $$('.mm-rail button', root).forEach(b => { b.classList.toggle('on', !query && b.dataset.id === cat); b.setAttribute('aria-selected', !query && b.dataset.id === cat ? 'true' : 'false'); });
    const next = mk('div', 'mm-page');
    if (query.trim()) next.appendChild(resultsEl(query));
    else if (stack.length) {
      const top = stack[stack.length - 1];
      const back = mk('button', 'mm-crumb', `${ic('back')}<span></span>`);
      back.querySelector('span').textContent = [CATS.find(c => c.id === cat).t, ...stack.map(s => s.t)].join('  ›  ');
      back.addEventListener('click', goBack);
      next.append(back, listEl(top.items()));
    } else if (cat === 'quick') {
      next.append(tilesEl(), mk('p', 'mm-tip', tip()));
    } else next.appendChild(listEl(itemsFor(cat)));
    if (dir) next.classList.add(dir > 0 ? 'in-fwd' : 'in-back');
    page.replaceWith(next);
    body.scrollTop = dir ? 0 : keep;
  }
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  function goBack() { if (stack.length) { stack.pop(); render(-1); } }
  function setCat(id) { cat = id; stack = []; query = ''; const s = $('.mm-search input', root); if (s) s.value = ''; render(1); }

  function run(it) {
    if (it.s) { stack.push({ t: it.t, items: it.s }); render(1); return; }
    if (it.dis && it.dis()) return;
    try {
      if (it.chk || it.keep) { it.f(); render(); }
      else { close(); it.f(); }
    } catch (e) { console.error(e); if (typeof toast === 'function') toast('That command did not work'); }
  }

  function open(opts = {}) {
    if (root) { if (opts.search) $('.mm-search input', root).focus(); return; }
    if (launcherOpen()) return;
    if (M() && M().close) M().close();
    closing = false; cat = opts.cat || 'quick'; stack = []; query = '';
    root = mk('div', 'mm-root');
    root.innerHTML =
      '<div class="mm-back"></div>' +
      '<section class="mm-panel" role="dialog" aria-label="Menu">' +
        '<div class="mm-grab"></div>' +
        `<header class="mm-head"><label class="mm-search">${ic('search')}<input type="search" placeholder="Search commands" aria-label="Search commands" autocomplete="off" spellcheck="false" enterkeyhint="search"><kbd>Esc</kbd></label><button class="mm-x" aria-label="Close menu">${ic('close')}</button></header>` +
        '<div class="mm-main"><nav class="mm-rail" role="tablist" aria-label="Menu sections"></nav><div class="mm-body"><div class="mm-page"></div></div></div>' +
      '</section>';
    const rail = $('.mm-rail', root);
    CATS.forEach(c => {
      const b = mk('button', '', `${ic(c.i)}<span>${c.t}</span>`);
      b.dataset.id = c.id; b.setAttribute('role', 'tab');
      b.addEventListener('click', () => setCat(c.id));
      rail.appendChild(b);
    });
    const sheet = window.innerWidth < 720 || isMobileUI();
    root.classList.toggle('sheet', sheet);
    const mb = $('#mbMenu'), bar = $('#mbar'), br = bar && bar.offsetHeight ? bar.getBoundingClientRect() : null;
    root.style.setProperty('--mm-top', (br ? br.bottom + 6 : 8) + 'px');
    root.style.setProperty('--mm-left', (mb && br ? Math.max(8, mb.getBoundingClientRect().left - 4) : 8) + 'px');
    document.body.appendChild(root);
    if (mb) mb.setAttribute('aria-expanded', 'true');
    const inp = $('.mm-search input', root);
    inp.addEventListener('input', () => { query = inp.value; render(); });
    $('.mm-x', root).addEventListener('click', close);
    $('.mm-back', root).addEventListener('pointerdown', close);
    root.addEventListener('keydown', onKey);
    render();
    if (opts.search || !matchMedia('(pointer: coarse)').matches) inp.focus({ preventScroll: true });
  }
  function close() {
    if (!root || closing) return;
    closing = true;
    const r = root, mb = $('#mbMenu');
    if (mb) mb.setAttribute('aria-expanded', 'false');
    r.classList.add('out');
    const done = () => { r.remove(); if (root === r) root = null; closing = false; };
    setTimeout(done, 170);
    root = r;                                   // keep "open" state until the exit animation ends so a second click cannot stack a new menu
  }
  const toggleMenu = opts => { if (root && !closing) close(); else open(opts); };

  function onKey(e) {
    const inp = $('.mm-search input', root);
    if (e.key === 'Escape') {
      e.preventDefault(); e.stopPropagation();
      if (query) { inp.value = ''; query = ''; render(); }
      else if (stack.length) goBack();
      else { close(); const mb = $('#mbMenu'); if (mb && !isMobileUI()) mb.focus(); }
      return;
    }
    const rows = $$('.mm-body .mm-row:not(:disabled), .mm-body .mm-tile:not(:disabled), .mm-body .mm-crumb', root);
    const i = rows.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); (rows[i + 1] || rows[0] || inp).focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); if (i <= 0) inp.focus(); else rows[i - 1].focus(); }
    else if (e.key === 'ArrowRight' && i >= 0 && document.activeElement.classList.contains('has-sub')) { e.preventDefault(); document.activeElement.click(); }
    else if (e.key === 'ArrowLeft' && i >= 0 && stack.length) { e.preventDefault(); goBack(); }
    else if (e.key === 'Enter' && document.activeElement === inp && query.trim()) { const f = $('.mm-body .mm-row:not(:disabled)', root); if (f) { e.preventDefault(); f.click(); } }
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && document.activeElement !== inp && document.activeElement.tagName !== 'INPUT') { inp.focus(); }   // just start typing to search
  }
  window.addEventListener('resize', () => { if (root) root.classList.toggle('sheet', window.innerWidth < 720 || isMobileUI()); });
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') {
      if (launcherOpen()) return;
      e.preventDefault(); if (root && !closing) $('.mm-search input', root).focus(); else open({ search: true });
    }
  });
  window.mpModernMenu = { open, close, toggle: toggleMenu, isOpen: () => !!root && !closing };

  // ---------- the top bar ----------
  const bar = $('#mbar');
  $('#mbHome').addEventListener('click', () => showLauncher());
  $('#mbMenu').addEventListener('click', () => toggleMenu());
  $('#mbUndo').addEventListener('click', () => undo());
  $('#mbRedo').addEventListener('click', () => redo());
  $('#mbZoomOut').addEventListener('click', () => zoomCenter(1 / 1.25));
  $('#mbZoomIn').addEventListener('click', () => zoomCenter(1.25));
  $('#mbZoom').addEventListener('click', () => $('.cmdbar button[title="Fit to window"]').click());
  $('#mbImport').addEventListener('click', () => importInput.click());
  $('#mbExport').addEventListener('click', () => openExportDialog());
  $('#mbTheme').addEventListener('click', () => toggle.click());
  $('#mbMobile').addEventListener('click', () => window.setUIMode && setUIMode('mobile'));

  const syncHist = () => { $('#mbUndo').disabled = undoBtn.disabled; $('#mbRedo').disabled = redoBtn.disabled; };
  new MutationObserver(syncHist).observe(undoBtn, { attributes: true, attributeFilter: ['disabled'] });
  new MutationObserver(syncHist).observe(redoBtn, { attributes: true, attributeFilter: ['disabled'] });
  syncHist();

  const zoomEl = $('#mbZoom');
  let zoomTxt = '';
  const syncZoom = () => { const t = Math.round(cv.z * 100) + '%'; if (t !== zoomTxt) { zoomTxt = t; zoomEl.textContent = t; } };
  window.addEventListener('kp-view', syncZoom);
  syncZoom();

  const nameEl = $('#mbDoc'), saveEl = $('#mbSave'), saveSrc = $('#saveState');
  const syncDoc = () => {
    const n = (typeof curMeta !== 'undefined' && curMeta && curMeta.name) || 'Untitled';
    if (nameEl.textContent !== n) nameEl.textContent = n;
    const t = saveSrc.textContent.trim();
    if (saveEl.textContent !== t) saveEl.textContent = t;
    saveEl.dataset.s = /^Saved/.test(t) ? 'ok' : /^Saving/.test(t) ? 'busy' : /^Not/.test(t) ? 'bad' : t ? 'dirty' : '';
  };
  new MutationObserver(syncDoc).observe(saveSrc, { childList: true, characterData: true, subtree: true });
  new MutationObserver(syncDoc).observe($('#launcher'), { attributes: true, attributeFilter: ['hidden'] });
  syncDoc();

  // ---------- honest status bar: live pointer position; the "Memory 38%" and the fake second tab were placeholders ----------
  const stSpans = [...document.querySelectorAll('.status > span')];
  const memo = stSpans.find(s => /^Memory/.test(s.textContent)); if (memo) memo.remove();
  const posEl = stSpans.find(s => /^X\s/.test(s.textContent));
  if (posEl) {
    let ev = null, raf = 0, last = '', lastT = 0;
    area.addEventListener('pointermove', e => {
      ev = e;
      if (document.body.classList.contains('is-drawing')) return;        // no text relayout while a stroke is going down
      if (!raf) raf = requestAnimationFrame(() => {
        raf = 0;
        if (performance.now() - lastT < 60) return;
        lastT = performance.now();
        const p = pos(ev), t = `X ${Math.round(p.x)}  Y ${Math.round(p.y)}`;
        if (t !== last) { last = t; posEl.textContent = t; }
      });
    }, { passive: true });
  }
})();
