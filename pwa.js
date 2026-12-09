// PWA: registers the service worker (offline + installable) and adds an "Install" button to the Works Menu when the browser offers it.
(() => {
  const toast = m => { try { typeof window.toast === 'function' ? window.toast(m) : 0; } catch (e) {} };
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').then(reg => {
        reg.addEventListener('updatefound', () => {
          const w = reg.installing;
          if (w) w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) toast('Update ready. It will apply next time you open KomaPaint.'); });
        });
      }).catch(() => {});
    });
  }
  let deferred = null;
  const hdr = document.querySelector('#launcher .lh');
  const btn = document.createElement('button');
  btn.className = 'lh-ic lh-install'; btn.id = 'lInstall'; btn.hidden = true;
  btn.title = 'Install KomaPaint as an app'; btn.setAttribute('aria-label', 'Install app');
  btn.innerHTML = '<svg class="ic"><use href="#i-import"/></svg>';
  const theme = document.getElementById('lTheme');
  if (hdr && theme) theme.before(btn);
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; btn.hidden = false; });
  btn.addEventListener('click', async () => {
    if (!deferred) return;
    deferred.prompt();
    try { await deferred.userChoice; } catch (e) {}
    deferred = null; btn.hidden = true;
  });
  window.addEventListener('appinstalled', () => { deferred = null; btn.hidden = true; });
})();
