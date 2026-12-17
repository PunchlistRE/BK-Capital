/* READ MORE (presentation only). A long plain-text note shows its first two lines and a "Read more" control; the rest is shown on click and hidden again on click, so blocks, banners and table rows keep a
   consistent height. It applies to the notes the pages already draw (.note-flag, .bk-ds-note) when they are long and hold only text; a note that holds buttons, lists, tables or links to act on
   (the model-defaults table, a note with "Enter it" / "Use 1.25x") is left whole, because hiding an action would hide the thing to do. Nothing is removed or rewritten: the text stays in the page
   (and in print and PDF it is always shown in full). Model Checks uses a real drop-down for its explanation (.bk-more).
   The drop-down style for .bk-more is here too. */
(function () {
  'use strict';
  var LIMIT = 190,
    DONE = 'data-rm';
  function plainOnly(el) {
    return !el.querySelector('button, ul, ol, table, input, select, textarea, details, .bk-md-list, .status-chip');
  }
  function bodyOf(n) {
    return n.matches('.note-flag') ? n.querySelector(':scope > div') || null : n;
  }
  function wrap(n) {
    if (n.getAttribute(DONE)) return;
    var b = bodyOf(n);
    if (!b) return;
    n.setAttribute(DONE, '1');
    if (!plainOnly(b)) return;
    if ((b.textContent || '').trim().length <= LIMIT) return;
    b.classList.add('bk-rm');
    var t = document.createElement('button');
    t.type = 'button';
    t.className = 'bk-rm-t';
    t.textContent = 'Read more';
    t.setAttribute('aria-expanded', 'false');
    t.addEventListener('click', function (e) {
      e.preventDefault();
      var open = b.classList.toggle('bk-rm-open');
      t.textContent = open ? 'Show less' : 'Read more';
      t.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    b.appendChild(t);
  }
  function scan(root) {
    Array.prototype.forEach.call(
      (root || document).querySelectorAll('#viewport .note-flag, #viewport .bk-ds-note'),
      wrap
    );
  }
  var q = false;
  function later() {
    if (!q) {
      q = true;
      (window.requestAnimationFrame || setTimeout)(function () {
        q = false;
        scan();
      });
    }
  }
  function start() {
    var vp = document.getElementById('viewport');
    if (vp) new MutationObserver(later).observe(vp, { childList: true, subtree: true });
    later();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
  window.bkReadMoreScan = scan;
  /* print and PDF always show the full text: every drop-down is opened for the print and put back afterwards */
  var reopened = [];
  window.addEventListener('beforeprint', function () {
    reopened = [];
    Array.prototype.forEach.call(document.querySelectorAll('details.bk-more'), function (d) {
      if (!d.open) {
        d.open = true;
        reopened.push(d);
      }
    });
  });
  window.addEventListener('afterprint', function () {
    reopened.forEach(function (d) {
      d.open = false;
    });
    reopened = [];
  });
  var css = [
    '#viewport .bk-rm:not(.bk-rm-open){display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}',
    '#viewport .bk-rm .bk-rm-t{display:block;margin-top:var(--ds-s1);padding:0;border:0;background:none;color:var(--ds-accent);font:inherit;font-size:var(--ds-t-s);font-weight:600;cursor:pointer;text-decoration:underline}',
    '#viewport .bk-rm:not(.bk-rm-open) .bk-rm-t{display:none}',
    '#viewport .bk-rm-wrap-t{margin-top:var(--ds-s1)}',
    '.bk-ttl{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}',
    'details.bk-more{margin-top:var(--ds-s1)}details.bk-more > summary{cursor:pointer;font-size:var(--ds-t-s);font-weight:600;color:var(--ds-accent);list-style:none}details.bk-more > summary::-webkit-details-marker{display:none}',
    '.bk-more-b{margin-top:var(--ds-s2);font-size:var(--ds-t-s);line-height:1.5;color:var(--ink-500);max-width:70ch}',
    /* one standard row height for every table body row, whatever it holds: a dropdown, a button or a chip no longer makes its row taller than a plain value row. A row whose text wraps still grows to fit it. */
    '#viewport table.fin tbody > tr > td{height:32px}',
    '#viewport table.fin tbody > tr > td select,#viewport table.fin tbody > tr > td input:not([type=checkbox]):not([type=radio]){height:24px;box-sizing:border-box;padding-top:0;padding-bottom:0}',
    '#viewport table.fin tbody > tr > td .bk-btn,#viewport table.fin tbody > tr > td button.status-chip{height:24px;box-sizing:border-box;padding-top:0;padding-bottom:0;line-height:22px}',
    '#viewport table.fin tbody > tr > td .status-chip{line-height:1}',
    '@media print{.bk-md-list .bk-btn{display:none !important}.bk-md-list li{grid-template-columns:minmax(120px,1fr) 80px 104px minmax(0,3fr) !important;height:auto !important;min-height:34px;padding:4px 0}.bk-md-u{white-space:normal !important;overflow:visible !important;text-overflow:clip !important}.bk-rb{display:none !important}#viewport .bk-rm:not(.bk-rm-open){display:block;overflow:visible;-webkit-line-clamp:unset}#viewport .bk-rm .bk-rm-t{display:none !important}details.bk-more > summary{display:none}details.bk-more .bk-more-b{display:block}}'
  ].join('');
  var st = document.createElement('style');
  st.id = 'bk-readmore-css';
  st.textContent = css;
  document.head.appendChild(st);
})();
