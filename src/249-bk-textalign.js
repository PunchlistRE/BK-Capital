/* EVERY INPUT READS RIGHT (owner decision, 17 December 2026). On screen, every value a user types or picks is right-aligned, on every page and at every width:
   input boxes, drop-downs, read-only value boxes (.ae-ro), editable table cells (td tagged input-text / input-num by src/111, contenteditable) and text areas.
   Earlier rules set words, dates and choices left (src/110, src/189 data-bk-al, src/250 stacked phone tables); the late rules below win over them. Printing is untouched.
   This still marks word inputs (data-bk-txt) for any rule that needs to tell them apart. Presentation only: nothing is read from or written to the project. */
(function () {
  'use strict';
  function kindOf(el) {
    var oc = el.getAttribute('onchange') || el.getAttribute('oninput') || '',
      m = /'([A-Za-z_][\w]*)'/.exec(oc) || /Set([A-Z]\w*)\(/.exec(oc),
      k = m ? m[1].charAt(0).toLowerCase() + m[1].slice(1) : (el.id || '').replace(/^ae-/, '');
    try {
      var f = window.BKReg && (window.BKReg.field(k) || window.BKReg.field(m ? m[1] : ''));
      return f ? f.kind : '';
    } catch (e) {
      return '';
    }
  }
  function tag(root) {
    var list = (root || document).querySelectorAll(
      '#viewport input[type="text"]:not([data-bk-txt]), #viewport input:not([type]):not([data-bk-txt])'
    );
    Array.prototype.forEach.call(list, function (el) {
      if (el.classList.contains('w') || el.classList.contains('text') || kindOf(el) === 'text')
        el.setAttribute('data-bk-txt', '');
    });
  }
  var q = false;
  function later() {
    if (q) return;
    q = true;
    (window.requestAnimationFrame || setTimeout)(function () {
      q = false;
      tag();
    });
  }
  function start() {
    var v = document.getElementById('viewport');
    if (!v) return setTimeout(start, 300);
    new MutationObserver(later).observe(v, { childList: true, subtree: true });
    later();
  }
  start();
  var css =
    'html:not(.bk-printing) body #viewport#viewport#viewport input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]):not([type=hidden]):not([type=button]):not([type=submit]):not([type=color]), html:not(.bk-printing) body #viewport#viewport#viewport select{ text-align:right !important; text-align-last:right !important; }' +
    /* every editable cell (the yellow input cells: a contenteditable td tagged input-text / input-num by src/111), on every page and at every width, reads right like a typed control */
    'html:not(.bk-printing) body #viewport#viewport#viewport td[data-bk-kind^="input"], html:not(.bk-printing) body #viewport#viewport#viewport tr.input > td.v, html:not(.bk-printing) body #viewport#viewport#viewport [contenteditable="true"], html:not(.bk-printing) body #viewport#viewport#viewport textarea{ text-align:right !important; text-align-last:right !important; justify-content:flex-end !important; }' +
    'html:not(.bk-printing) body #viewport#viewport#viewport span.ae-ro{ text-align:right !important; text-align-last:right !important; justify-content:flex-end !important; }' +
    /* in the rent roll and the commercial lease grid (class ae-fill) every input fills its cell, whatever width the form-width system (data-bk-w) gives the same input on a form.
     Other grids keep one width per kind of box (the Field widths audit, an owner decision), so the rule stays off them. */
    'html body #viewport table.ae-grid.ae-fill td input[data-bk-w], html body #viewport table.ae-grid.ae-fill td select[data-bk-w]{ width:100% !important; min-width:0 !important; max-width:none !important; }' +
    'html body #viewport table.ae-grid td:not(:has(input,select,button)){ padding:5px 10px; }';
  var st = document.createElement('style');
  st.id = 'bk-textalign-css';
  st.textContent = css;
  document.head.appendChild(st);
})();
