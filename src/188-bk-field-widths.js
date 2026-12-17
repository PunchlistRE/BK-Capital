/* FIELD WIDTHS. One width per kind of value box, on every page: every percent box is as wide as every other percent box, every dollar amount as wide as every other dollar amount (inputs, choices and calculated read-only values alike), text as text. A page that draws its own boxes gets the same treatment because the kind is read from the box itself: the handler that saves it, the unit written beside it, the heading above it, the value in it.
   Display only. This sets one attribute (data-bk-w: s, m, l or c) that src/189 sizes. No value, handler or figure is touched. A box that is meant to be long (a question, a note, a task name) is left alone, and a page can opt a box out with data-bk-w="free". */
(function () {
  'use strict';
  if (typeof window.bkDisplayPass !== 'function') return;
  var SEL =
    'input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=file]):not([type=range]):not([type=color]):not([type=button]):not([type=submit]):not([type=image]):not([type=password]),select,span.ae-ro';
  var SKIP =
    '.bk-flow,.bk-ribbon,.tabnav,.brand-bar,#pl-palette,.pl-search,.bk-ask,#bk-kpibar,[data-bk-w="free"],.bk-nofield,table.fin'; /* table.fin: its input cells are the boxes and are sized by the cell authority (src/110) */
  var HANDLER = /bkEdSet\('[^']*','(pct|int|num|text|month)'/,
    KIND = { pct: 's', int: 's', num: 'm', month: 'm', text: 'l' };
  var H_DATE = /\b(date|start|expir\w*|ending|begin|closing)\b/i,
    H_PCT =
      /%|growth|vacanc|bump|share|yield|ltv|dscr|probab|escalat|inflation|concession|occupan|haircut|spread|margin|loss to lease|credit loss|bad debt/i,
    H_TXT =
      /\b(name|tenant|suite|description|label|notes?|memo|comment|address|source|title|item|line|property|city)\b/i,
    H_USD =
      /\$|rent|amount|cost|price|total|fee|income|expense|balance|payment|proceeds|equity|loan|value|noi|cash|budget|reserve|tax|insurance|capex|charge/i;
  var U_AREA = /^(g?sf\b|gsf|sq|acres?|ft\b)/i,
    U_COUNT = /^(units?|suites?|spaces?|years?|yrs?|months?|mos?\b|rows?|stories|floors|beds|tenants|leases)/i,
    DATEPAT = /^(\d{1,2}\/\d{1,2}\/\d{2,4}|\d{4}-\d{2}-\d{2}|[A-Za-z]{3,9}\.?,? \d{4})$/;
  function txt(n) {
    return n
      ? String(n.textContent || '')
          .replace(/\s+/g, ' ')
          .trim()
      : '';
  }
  function unitText(el) {
    var n = el.nextElementSibling;
    return n && /\bae-unit\b/.test(n.className || '') ? txt(n) : '';
  }
  function labelText(el) {
    var d = el.parentElement,
      l = d && d.previousElementSibling;
    return l && l.tagName === 'LABEL' ? txt(l) : '';
  }
  function headText(el) {
    var td = el.closest('td');
    if (!td) return '';
    var tb = td.closest('table'),
      rows = tb ? tb.querySelectorAll('thead tr') : [],
      last = rows.length ? rows[rows.length - 1] : null;
    if (!last) return '';
    var idx = Array.prototype.indexOf.call(td.parentNode.children, td),
      cells = last.children;
    return cells.length === td.parentNode.children.length ? txt(cells[idx]) : '';
  }
  function hint(h, text) {
    if (!h) return null;
    if (H_DATE.test(h)) return 'm';
    if (H_PCT.test(h)) return 's';
    if (text && H_TXT.test(h)) return 'l';
    if (H_USD.test(h)) return 'm';
    return null;
  }
  function kindOf(el) {
    var tag = el.tagName;
    if (tag === 'SELECT') {
      if (el.closest('.ae-form')) return 'c';
      var m = 0;
      for (var i = 0; i < el.options.length; i++) m = Math.max(m, (el.options[i].text || '').length);
      return m <= 14 ? 'm' : 'c';
    }
    var t = String(el.getAttribute('type') || 'text').toLowerCase();
    if (t === 'date' || t === 'month') return 'm';
    var v = tag === 'INPUT' ? el.value : txt(el),
      s = String(v || el.getAttribute('placeholder') || '').trim(),
      u = unitText(el);
    if (DATEPAT.test(s) || /^m\/d\/y/i.test(s)) return 'm';
    var h = HANDLER.exec(String(el.getAttribute('onchange') || '') + String(el.getAttribute('oninput') || ''));
    if (h) return KIND[h[1]];
    if (/%\s*$/.test(s) || /^%/.test(u)) return 's';
    if (/^\(?-?\s*\$/.test(s) || /^\$/.test(u)) return 'm';
    if (U_AREA.test(u)) return 'm';
    if (U_COUNT.test(u)) return 's';
    var k =
      hint(headText(el), true) ||
      hint(u, false) ||
      (s === '' || s === '-' || s === '–' ? hint(labelText(el), false) : null);
    if (k) return k;
    if (DATEPAT.test(s)) return 'm';
    if (/^[\s\d,.\-+/−()x]*$/.test(s)) return /^\d{1,3}$/.test(s) ? 's' : 'm';
    return 'l';
  }
  function put(el, a, v) {
    if (el.getAttribute(a) !== v) el.setAttribute(a, v);
  }
  function mark(el, k) {
    put(el, 'data-bk-w', k);
    var td = el.parentElement;
    if (td && td.tagName === 'TD' && td.children.length === 1) {
      put(td, 'data-bk-wc', k);
      var tb = td.closest('table');
      if (tb && /\bae-grid\b/.test(tb.className || '')) put(tb, 'data-bk-fit', '1');
    }
  }
  /* A drop-down in a table or grid keeps its kind's width unless that is too narrow for the words it shows. Then it grows just enough (never past its box) so no value is cut off ("Suspended until income or sale (passive"),
   and goes back to the kind's width if a shorter choice is picked. The words are measured in a plain select placed off screen with the same font, padding and chevron, so the page's own width rules do not distort the measure. */
  var NEED = {};
  function needOf(el, text) {
    var cs = getComputedStyle(el),
      key = [
        cs.font,
        cs.letterSpacing,
        cs.paddingLeft,
        cs.paddingRight,
        cs.borderLeftWidth,
        cs.borderRightWidth,
        cs.appearance,
        cs.backgroundSize,
        text
      ].join('|');
    if (NEED[key] !== undefined) return NEED[key];
    var t = document.createElement('select');
    t.setAttribute('aria-hidden', 'true');
    t.tabIndex = -1;
    t.style.cssText =
      'position:absolute;left:-9999px;top:0;visibility:hidden;width:auto;min-width:0;max-width:none;box-sizing:' +
      cs.boxSizing +
      ';font:' +
      cs.font +
      ';letter-spacing:' +
      cs.letterSpacing +
      ';padding:' +
      cs.padding +
      ';border:' +
      cs.border +
      ';text-transform:' +
      cs.textTransform +
      ';appearance:' +
      cs.appearance +
      ';-webkit-appearance:' +
      cs.webkitAppearance +
      ';background-image:' +
      cs.backgroundImage +
      ';background-repeat:no-repeat;background-position:' +
      cs.backgroundPosition +
      ';background-size:' +
      cs.backgroundSize;
    var o = document.createElement('option');
    o.textContent = text;
    t.appendChild(o);
    document.body.appendChild(t);
    var w = t.getBoundingClientRect().width;
    document.body.removeChild(t);
    return (NEED[key] = w);
  }
  function fitSelects(vp) {
    vp.querySelectorAll('select').forEach(function (el) {
      if (el.closest('.bk-flow,.bk-ribbon,.tabnav,.brand-bar,.pl-search')) return;
      if (el.closest('.ae-form')) return; /* a drop-down in a form keeps the one standard width (src/189) */
      if (el.closest('table.fin') && !document.documentElement.classList.contains('bk-printing')) {
        if (el.hasAttribute('data-bk-fit')) {
          el.style.removeProperty('width');
          el.style.removeProperty('min-width');
          el.style.removeProperty('max-width');
          el.removeAttribute('data-bk-fit');
        }
        return;
      } /* in a financial table the column is sized from the drop-down's longest choice (the table standard, src/111 + src/209) */
      if (el.hasAttribute('data-bk-fit')) {
        el.style.removeProperty('width');
        el.style.removeProperty('min-width');
        el.style.removeProperty('max-width');
        el.removeAttribute('data-bk-fit');
      }
      var o = el.options[el.selectedIndex],
        text = o ? o.text : '';
      if (!text) return;
      var r = el.getBoundingClientRect();
      if (r.width < 2) return;
      var need = needOf(el, text);
      if (need > r.width + 1.5) {
        var w = Math.ceil(need) + 2;
        el.style.setProperty('width', w + 'px', 'important');
        el.style.setProperty('min-width', w + 'px', 'important');
        el.style.setProperty('max-width', '100%', 'important');
        el.setAttribute('data-bk-fit', '1');
      }
    });
  }
  /* ALIGNMENT in a form (display only): a number reads from the right edge (percent, dollars, counts, with or without a unit such as "years"); words, dates and choices read from the left. One rule for every box, input, choice or calculated value. */
  var NUMTXT = /^[\s\d,.\-+/−()x%$]*(\s*(years?|yrs?|months?|mos?|units?|sf|gsf|x))?\s*$/i;
  function alignOf(el) {
    var tag = el.tagName;
    if (tag === 'SELECT') return 'l';
    var t = String(el.getAttribute('type') || 'text').toLowerCase();
    if (t === 'date' || t === 'month') return 'l';
    var s = String(tag === 'INPUT' ? el.value || el.getAttribute('placeholder') || '' : txt(el)).trim();
    if (DATEPAT.test(s) || /^m\/d\/y/i.test(s)) return 'l';
    var h = HANDLER.exec(String(el.getAttribute('onchange') || '') + String(el.getAttribute('oninput') || ''));
    if (h) return h[1] === 'text' ? 'l' : 'r';
    if (s === '' || s === '-' || s === '–') return tag === 'INPUT' && el.classList.contains('num') ? 'r' : 'l';
    return NUMTXT.test(s) ? 'r' : 'l';
  }
  function alignForms(vp) {
    vp.querySelectorAll('.ae-form :is(' + SEL + ')').forEach(function (el) {
      if (el.getAttribute('data-bk-w') === 'free') return;
      var a;
      try {
        a = alignOf(el);
      } catch (e) {
        a = null;
      }
      if (a) put(el, 'data-bk-al', a);
    });
  }
  function run() {
    var vp = document.getElementById('viewport');
    if (!vp) return;
    vp.querySelectorAll(SEL).forEach(function (el) {
      if (el.hasAttribute('data-bk-w') && el.getAttribute('data-bk-w') !== 'free') {
        mark(el, el.getAttribute('data-bk-w'));
        return;
      } /* a page that names the kind itself keeps it */
      if (el.closest(SKIP)) return;
      var r = el.getBoundingClientRect();
      if (r.width < 2) return; /* not shown yet: classified when it is */
      if (r.width > 340 && el.tagName === 'INPUT' && !el.closest('.ae-form,.ae-grid'))
        return; /* a long box on purpose (a question, a note, a task name) */
      var k;
      try {
        k = kindOf(el);
      } catch (e) {
        k = null;
      }
      if (k) mark(el, k);
    });
    try {
      fitSelects(vp);
    } catch (e) {}
    try {
      alignForms(vp);
    } catch (e) {}
  }
  var q = false;
  function schedule() {
    if (q) return;
    q = true;
    requestAnimationFrame(function () {
      q = false;
      try {
        run();
      } catch (e) {}
    });
  }
  window.bkDisplayPass(schedule);
  window.bkFieldWidths = run;
  document.addEventListener('focusin', function (e) {
    var el = e.target;
    if (el && el.matches && el.matches(SEL) && !el.hasAttribute('data-bk-w')) schedule();
  });
})();
