// Works Menu motion helpers (see launcher.css)
(() => {
  const L = document.getElementById('launcher');
  if (!L) return;
  document.addEventListener('touchstart', () => {}, { passive: true });          // iOS Safari only shows :active when a touch listener exists
  let t = 0;
  const fresh = () => { L.classList.remove('lv-fresh'); void L.offsetWidth; L.classList.add('lv-fresh'); clearTimeout(t); t = setTimeout(() => L.classList.remove('lv-fresh'), 1100); };
  new MutationObserver(() => { if (!L.hidden) fresh(); }).observe(L, { attributes: true, attributeFilter: ['hidden'] });
  L.querySelectorAll('.lh-nav button, .seg button').forEach(b => b.addEventListener('click', fresh));
  if (!L.hidden) fresh();
})();
