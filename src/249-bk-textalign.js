/* TEXT READS LEFT, FIGURES READ RIGHT. src/123 right-aligns every editable value so a column of figures lines up on its last digit; a name, a suite, an address or a tenant read that way look broken.
   This marks the inputs that hold words (data-bk-txt): a grid's name fields (class "w"), and any input bound to a registry field of kind text. One late carve-out at the same specificity sets them left.
   Presentation only: nothing is read from or written to the project. */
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
    'html body #viewport#viewport input[data-bk-txt][data-bk-txt]{ text-align:left !important; text-align-last:left !important; }' +
    /* in the rent roll and the commercial lease grid (class ae-fill) every input fills its cell, whatever width the form-width system (data-bk-w) gives the same input on a form.
     Other grids keep one width per kind of box (the Field widths audit, an owner decision), so the rule stays off them. */
    'html body #viewport table.ae-grid.ae-fill td input[data-bk-w], html body #viewport table.ae-grid.ae-fill td select[data-bk-w]{ width:100% !important; min-width:0 !important; max-width:none !important; }' +
    'html body #viewport table.ae-grid td:not(:has(input,select,button)){ padding:5px 10px; }';
  var st = document.createElement('style');
  st.id = 'bk-textalign-css';
  st.textContent = css;
  document.head.appendChild(st);
})();
