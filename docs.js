// KomaPaint - multi-document tabs. Every open work keeps its full live state (layers, undo history, view, folders, guides)
// in memory while you work on another one; switching never reloads from disk. Loaded after script.js.
(() => {
  'use strict';
  const MAX_LIVE = 4;                                   // live (in-memory) tabs kept besides the active one; older ones reload from storage
  const tabs = [];                                      // [{ id }] in display order
  const live = new Map();                               // id -> live state
  const lastUse = new Map();
  let bar = null, busy = false;

  const nameOf = id => { if (id === currentId && curMeta) return curMeta.name; const w = (window.works || []).find(x => x.id === id); return w ? w.name : (tabs.find(t => t.id === id) || {}).name || 'Untitled'; };
  const saveList = () => { try { localStorage.setItem('kp-tabs', JSON.stringify(tabs.map(t => ({ id: t.id, name: nameOf(t.id) })))); } catch (e) {} };
  function register(id) {
    if (!id) return;
    if (!tabs.some(t => t.id === id)) tabs.push({ id, name: nameOf(id) });
    lastUse.set(id, Date.now());
    render(); saveList();
  }

  // ---- capture / restore the whole live document ----
  function capture() {
    return { layers: layers.slice(), active: activeLayer, paper: paperLayer, w: stroke.width, h: stroke.height, dpi: docDpi,
             counts: [layerCount, mangaCount, textLayerCount], undo: undoStack.slice(), redo: redoStack.slice(),
             view: { z: cv.z, rot: cv.rot, tx: cv.tx, ty: cv.ty }, ext: JSON.parse(JSON.stringify(docExt.save())),
             meta: curMeta, fps: window.mpAnim ? mpAnim.getFps() : undefined };
  }
  async function stash() {
    if (!currentId) return;
    await flushSave();
    live.set(currentId, capture());
    lastUse.set(currentId, Date.now());
  }
  async function restore(id) {
    const s = live.get(id);
    cancelStroke(); pan = null; rotDrag = null; fillTap = null;
    loadingDoc = true;
    try {
      layers.forEach(l => l.canvas.remove());
      layers.length = 0;
      stroke.width = s.w; stroke.height = s.h; docDpi = s.dpi;
      setSel(null); syncSelSvg(); selTextId = null;
      [layerCount, mangaCount, textLayerCount] = s.counts;
      docExt.load(s.ext);
      s.layers.forEach(l => layers.push(l));
      paperLayer = s.paper;
      undoStack.length = 0; undoStack.push(...s.undo);
      redoStack.length = 0; redoStack.push(...s.redo);
      updateHistoryBtns();
      setActive(layers.includes(s.active) ? s.active : layers[layers.length - 1], true);
      Object.assign(cv, s.view);
      if (s.fps && window.mpAnim) mpAnim.setFps(s.fps);
      fitPaper(); updateCanvasInfo();
      await listWorks();
      currentId = id; curMeta = works.find(w => w.id === id) || s.meta;
    } finally { loadingDoc = false; }
    dirty = false; setSaveState('Saved');
    live.delete(id);
  }
  function trimLive() {
    const ids = [...live.keys()].sort((a, b) => (lastUse.get(b) || 0) - (lastUse.get(a) || 0));
    ids.slice(MAX_LIVE).forEach(id => live.delete(id));
  }

  // ---- switching ----
  const baseOpen = window.openWork, baseNew = window.newWork, baseDelete = window.deleteWorks;
  window.openWork = async function (id) {
    if (id === currentId) { showEditor(); render(); return; }
    if (busy) return;
    busy = true;
    try {
      await stash(); trimLive();
      if (live.has(id)) { await restore(id); showEditor(); }
      else await baseOpen(id);
      if (currentId === id) register(id);
    } finally { busy = false; render(); }
  };
  window.newWork = async function (...a) {
    if (busy) return;
    busy = true;
    try { await stash(); trimLive(); await baseNew.apply(this, a); register(currentId); }
    finally { busy = false; render(); }
  };
  window.deleteWorks = async function (ids, name) {
    await baseDelete(ids, name);
    const gone = ids.filter(id => !(window.works || []).some(w => w.id === id));
    gone.forEach(id => { live.delete(id); const i = tabs.findIndex(t => t.id === id); if (i >= 0) tabs.splice(i, 1); });
    render(); saveList();
  };
  async function closeTab(id) {
    if (busy) return;
    const i = tabs.findIndex(t => t.id === id);
    if (i < 0) return;
    if (id === currentId) {
      await flushSave();
      const next = tabs[i + 1] || tabs[i - 1];
      tabs.splice(i, 1); live.delete(id); saveList();
      if (next) { await window.openWork(next.id); }
      else { currentId = null; curMeta = null; dirty = false; setSaveState(''); showLauncher(); }
    } else { tabs.splice(i, 1); live.delete(id); saveList(); }
    render();
  }

  // ---- the tab strip ----
  function build() {
    bar = document.createElement('div');
    bar.id = 'docTabs';
    bar.setAttribute('role', 'tablist');
    const anchor = document.getElementById('mbar');
    anchor.after(bar);
  }
  function render() {
    if (!bar) build();
    bar.replaceChildren();
    tabs.forEach(t => {
      const el = document.createElement('div');
      el.className = 'dtab' + (t.id === currentId ? ' active' : '');
      el.setAttribute('role', 'tab'); el.setAttribute('aria-selected', t.id === currentId ? 'true' : 'false');
      el.innerHTML = '<span class="dt-n"></span><button class="dt-x" title="Close tab" aria-label="Close tab"><svg class="ic sm"><use href="#i-close"/></svg></button>';
      el.querySelector('.dt-n').textContent = nameOf(t.id);
      el.title = nameOf(t.id);
      el.addEventListener('click', e => { if (!e.target.closest('.dt-x')) window.openWork(t.id); });
      el.querySelector('.dt-x').addEventListener('click', e => { e.stopPropagation(); closeTab(t.id); });
      el.addEventListener('auxclick', e => { if (e.button === 1) closeTab(t.id); });
      bar.appendChild(el);
    });
    const add = document.createElement('button');
    add.className = 'dt-add'; add.title = 'New document in a new tab'; add.setAttribute('aria-label', 'New tab');
    add.innerHTML = '<svg class="ic"><use href="#i-plus"/></svg>';
    add.addEventListener('click', () => openNewCanvasDialog());
    bar.appendChild(add);
    if (window.kpStudio) kpStudio.decorate(bar);
    document.body.classList.toggle('has-dtabs', tabs.length > 0);
    document.body.classList.toggle('has-multi', tabs.length > 1);
    const on = bar.querySelector('.dtab.active');
    if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  // keep names fresh (renames in the works menu, autosave) and show only while editing
  const refresh = () => { tabs.forEach(t => { t.name = nameOf(t.id); }); render(); };
  const lau = document.getElementById('launcher');
  new MutationObserver(() => { document.body.classList.toggle('in-launcher', lau.hidden === false); if (lau.hidden) { if (currentId) register(currentId); } else refresh(); })
    .observe(lau, { attributes: true, attributeFilter: ['hidden'] });
  document.addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey) || e.shiftKey === undefined || tabs.length < 2) return;
    if (e.key === 'Tab' && !e.altKey) { e.preventDefault(); const i = tabs.findIndex(t => t.id === currentId); window.openWork(tabs[(i + (e.shiftKey ? -1 : 1) + tabs.length) % tabs.length].id); }
  });
  // tabs from the last session come back as lazy tabs (they load from storage when you click them)
  try {
    const saved = JSON.parse(localStorage.getItem('kp-tabs') || '[]');
    if (Array.isArray(saved)) saved.forEach(t => { if (t && t.id) tabs.push({ id: t.id, name: t.name }); });
  } catch (e) {}
  listWorks().then(() => { const ids = new Set(works.map(w => w.id)); for (let i = tabs.length - 1; i >= 0; i--) if (!ids.has(tabs[i].id)) tabs.splice(i, 1); render(); saveList(); });
  render();
  window.kpTabs = { list: () => tabs.slice(), close: closeTab, register, refresh };
})();
