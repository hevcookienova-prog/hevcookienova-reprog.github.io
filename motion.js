// UI motion helpers (see motion.css): smooth theme switch, and exit animations for dialogs and menus.
(() => {
  const root = document.documentElement;
  // theme: fade colours instead of snapping
  const tg = document.getElementById('themeToggle');
  if (tg) tg.addEventListener('click', () => {
    root.classList.add('mm-theme');
    clearTimeout(tg._mm); tg._mm = setTimeout(() => root.classList.remove('mm-theme'), 450);
  }, true);

  // when a dialog or menu is removed, show it fading out on top of the page, then drop it
  const still = n => n.nodeType === 1 && (n.id === 'saveDlg' || n.classList.contains('appmenu'));
  new MutationObserver(list => {
    for (const m of list) m.removedNodes.forEach(n => {
      if (!still(n) || n.classList.contains('mm-out')) return;
      n.removeAttribute('id');                    // so the app does not think it is still open
      n.classList.add('mm-out');
      document.body.appendChild(n);
      const kill = () => n.remove();
      n.addEventListener('animationend', kill, { once: true });
      setTimeout(kill, 400);
    });
  }).observe(document.body, { childList: true });
})();
