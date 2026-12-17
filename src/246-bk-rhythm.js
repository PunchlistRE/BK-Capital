/* PAGE RHYTHM AND TIDY-UPS (presentation only; no figure, rule or handler changes).
   - the "Print / save as PDF" button of the pro-forma pages sits in the title row beside "Color key" (the same button and handler; it only changes place);
   - with no project open, the page says so: html.bk-nodeal (the sidebar shows only its group headings and the step strip is hidden until there is a project to step through). */
(function () {
  'use strict';
  var root = document.documentElement;
  function active() {
    try {
      return typeof window.bkHasActiveDeal === 'function' ? !!window.bkHasActiveDeal() : true;
    } catch (e) {
      return true;
    }
  }
  function sync() {
    root.classList.toggle('bk-nodeal', !active());
  }
  function moveBar() {
    var v = document.getElementById('viewport');
    if (!v) return;
    var btn = v.querySelector('.pf > .pf-bar .pf-print'),
      wrap = v.querySelector('.title-block .bk-key-wrap');
    if (!btn || !wrap) return;
    var bar = btn.parentElement;
    wrap.insertBefore(btn, wrap.firstChild);
    if (bar && !bar.children.length) bar.remove();
  }
  var queued = false;
  function later() {
    if (queued) return;
    queued = true;
    (window.requestAnimationFrame || setTimeout)(function () {
      queued = false;
      moveBar();
    });
  }
  function start() {
    var vp = document.getElementById('viewport');
    if (vp) new MutationObserver(later).observe(vp, { childList: true, subtree: true });
    later();
    sync();
    if (typeof window.bkOnDealChange === 'function') window.bkOnDealChange(sync);
    setInterval(sync, 700);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
