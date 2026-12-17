/* PAGE POLISH (owner, November 2026): one look for every analysis page. A survey of every page found the analysis tables that are not the house table (table.fin) drawn at their own sizes (13px on Financing
   Compare, Pre-Offer Bid and the Equity Waterfall; 10.5px upper-case headers on the Financing Lab; 11.5px on Sensitivity; 12.5px on Investment Target) and figures left-aligned in the waterfall. This part brings them
   to the house table's type (12px cells, 12px semibold headers, no capitals) and right-aligns figures, after each page is drawn. Presentation only: no number, label or page changes. Report documents (the
   pages that print as documents) keep their own print typography. */
(function () {
  'use strict';
  if (typeof window.showSheet !== 'function') return;
  var NUM = /^[\s(−\-+]*[$€£]?\s*[\d][\d,]*(\.\d+)?\s*(%|x|bps|mo|yrs?|k|m|mm|b)?\)?\s*$/i;
  function isDoc(sheet) {
    return /Report$/.test(String(sheet || '')) || /^(Lease Schedule|IC Memo)$/.test(String(sheet || ''));
  }
  function polish() {
    var v = document.getElementById('viewport');
    if (!v) return;
    var sheet = typeof currentSheet !== 'undefined' ? currentSheet : '';
    if (isDoc(sheet)) return;
    [].forEach.call(v.querySelectorAll('table'), function (t) {
      if (t.classList.contains('fin') || t.closest('.page, .rp-doc, .bk-ox, .gd, #bk-kpibar')) return;
      t.classList.add('bk-pt');
      [].forEach.call(t.rows, function (tr) {
        [].forEach.call(tr.cells, function (c, i) {
          if (
            i === 0 ||
            c.tagName !== 'TD' ||
            c.classList.contains('bk-col-chip') ||
            c.querySelector('input,select,button,textarea')
          )
            return;
          /* a chip column stays centred */ var tx = c.textContent.trim();
          if (tx && NUM.test(tx)) c.classList.add('bk-pt-n');
        });
      });
    });
  }
  /* every page says what it is under its title, as most already do: the ones that did not get one line here (the editor's sections and the report documents) */
  var DESC = {
    Property: 'Who and what the deal is: description, location, area measures, the analysis it runs and templates.',
    Market:
      'The market the property competes in: inflation, general vacancy, credit loss, market leasing and market rent.',
    Revenues: 'Where the income comes from: residential rent, commercial rent, other income and miscellaneous items.',
    Expenses: 'What it costs to run: operating and non-operating expenses, capital items and expense groups.',
    Tenants: 'Who pays rent: the rent roll, commercial leases, space absorption and lease cohorts.',
    Investment:
      'What it takes to buy and fund it: acquisition, financing, development budget, contingency, reserves, renovation, partnership and fees.',
    Valuation: 'How the deal ends: the exit, and the value and returns that follow.',
    'Cash Flow Report': 'The annual cash flow report to send: property income through debt to cash to equity.',
    'Sources and Uses Report': 'The sources and uses report to send: where the money comes from and where it goes.',
    'Valuation Report': 'One-page return summary: value, returns and the exit.',
    'Present Value Report': 'Present value of the cash flows at the discount rate, year by year.',
    'Tenant Report': 'The tenant reports: rent roll, lease schedule and lease audit.',
    'Lease Schedule': 'Tenant-by-tenant rent over the hold for commercial leases.',
    'Lease Audit Report': "Each commercial lease's terms, rollover assumptions, rent and recoveries.",
    'Audit Report': 'Every input on the deal, with where it came from, for review.'
  };
  /* the save notice's full sentence is in its tooltip (on a phone only its status shows: src/124, src/235) */
  function saveTip() {
    var e = document.querySelector('.bk-flow .bk-save');
    if (!e) return;
    var w = e.getAttribute('data-bk-txt') || e.textContent.trim(),
      t = e.getAttribute('title') || '';
    if (w && t.indexOf(w) !== 0) e.setAttribute('title', w + (t ? '. ' + t : ''));
  }
  function describe() {
    var sheet = typeof currentSheet !== 'undefined' ? currentSheet : '',
      d = DESC[sheet];
    if (!d) return;
    var tb = document.querySelector('#viewport .title-block, .title-block');
    if (!tb) return;
    var p = tb.querySelector('.desc');
    if (p && p.textContent.trim()) return;
    if (!p) {
      p = document.createElement('p');
      p.className = 'desc';
      var h = tb.querySelector('h2');
      if (h && h.nextSibling) tb.insertBefore(p, h.nextSibling);
      else tb.appendChild(p);
    }
    p.textContent = d;
  }
  window.BK_PAGE_DESC = DESC;
  var prev = window.showSheet;
  window.showSheet = function () {
    var r = prev.apply(this, arguments);
    try {
      polish();
      describe();
      saveTip();
      setTimeout(function () {
        polish();
        describe();
        saveTip();
      }, 0);
    } catch (e) {}
    return r;
  };
  try {
    showSheet = window.showSheet;
  } catch (e) {}
  window.bkPagePolish = polish;
})();
