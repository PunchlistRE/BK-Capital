/* KEY-FIGURE BAR MOTION AND ALIGNMENT. The bar sits under the main page only (it starts where the side menu ends, and follows the menu when it is collapsed or hidden), and while the page scrolls it slips
   down out of the way, then slides back up once scrolling stops. Presentation only. */
(function () {
  'use strict';
  function bar() {
    return document.getElementById('bk-kpibar');
  }
  function place() {
    var r = document.querySelector('.rail'),
      left = 0;
    if (r && window.innerWidth > 900) {
      var b = r.getBoundingClientRect();
      if (b.width > 0 && getComputedStyle(r).display !== 'none') left = Math.max(0, Math.round(b.right));
    }
    document.documentElement.style.setProperty('--bk-kpi-left', left + 'px');
  }
  /* WHERE THE BAR SHOWS. It is in view at the top of a page and at the bottom (where the page ends and nothing is left under it), and out of the way in
   between, so it never sits over the middle of a table. Bringing the pointer to the bottom edge of the window, or onto the small "Key figures" tab
   the hidden bar leaves behind, slides it back up; so does moving keyboard focus into it. */
  var HOT = 90,
    lastSc = null,
    nearBottom = false,
    overBar = false;
  /* the key figures are hidden unless the user opens them with the "Key figures" tab; they close again on a new page and on a reload */
  var KOPEN = false,
    KSHEET = '';
  function curSheet() {
    try {
      return currentSheet;
    } catch (e) {
      return '';
    }
  }
  function isOpen() {
    if (KOPEN && curSheet() !== KSHEET) KOPEN = false;
    return KOPEN;
  }
  function setOpen(v) {
    KOPEN = !!v;
    KSHEET = curSheet();
  }
  function tab() {
    var t = document.getElementById('bk-kpitab');
    if (!t) {
      t = document.createElement('button');
      t.type = 'button';
      t.id = 'bk-kpitab';
      t.textContent = 'Key figures';
      t.addEventListener('mouseenter', function () {
        overBar = true;
        update();
      });
      t.addEventListener('mouseleave', function () {
        overBar = false;
        update();
      });
      t.addEventListener('click', function () {
        setOpen(!isOpen());
        update();
      });
      document.body.appendChild(t);
    }
    return t;
  }
  function update() {
    var b = bar();
    if (!b) return;
    var t = tab();
    if (b.hidden) {
      t.hidden = true;
      return;
    }
    if (!b.__bkHov) {
      b.__bkHov = true;
      b.addEventListener('mouseenter', function () {
        overBar = true;
        update();
      });
      b.addEventListener('mouseleave', function () {
        overBar = false;
        update();
      });
      b.addEventListener('focusin', function () {
        overBar = true;
        update();
      });
      b.addEventListener('focusout', function () {
        overBar = false;
        update();
      });
    }
    /* the key figures are opened and closed by the user, and the choice is remembered: open, the page keeps room for the bar under its last line; closed, only the small tab is left */
    var open = isOpen();
    b.classList.toggle('bk-away', !open);
    document.body.classList.toggle('bk-kpi-closed', !open);
    t.hidden = window.innerWidth <= 900;
    t.textContent = 'Key figures';
    t.setAttribute('aria-expanded', open ? 'true' : 'false');
    t.setAttribute('aria-label', open ? 'Hide the key figures' : 'Show the key figures');
    t.style.bottom = open ? (b.offsetHeight || 68) + 'px' : '0px';
  }
  var raf = 0;
  function later() {
    if (raf) return;
    raf = (window.requestAnimationFrame || setTimeout)(function () {
      raf = 0;
      update();
    });
  }
  function onScroll(e) {
    var x = e && e.target;
    if (
      x &&
      x.nodeType === 1 &&
      x.scrollHeight > x.clientHeight + 4 &&
      x.closest &&
      !x.closest('table, .tbl-wrap, select, .rail, #pl-modal')
    )
      lastSc = x;
    else if (x === document) lastSc = null;
    later();
  }
  window.addEventListener('scroll', onScroll, { passive: true, capture: true });
  document.addEventListener(
    'mousemove',
    function (e) {
      var n =
        window.innerHeight - e.clientY <= HOT &&
        e.clientX >= (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bk-kpi-left')) || 0);
      if (n !== nearBottom) {
        nearBottom = n;
        later();
      }
    },
    { passive: true }
  );
  document.addEventListener('mouseleave', function () {
    if (nearBottom) {
      nearBottom = false;
      later();
    }
  });
  try {
    new MutationObserver(later).observe(document.body, { childList: true });
  } catch (e) {}
  setInterval(update, 1000);
  window.addEventListener('resize', place);
  try {
    new MutationObserver(function () {
      place();
      setTimeout(place, 260);
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  } catch (e) {}
  document.addEventListener('click', function () {
    setTimeout(place, 280);
  });
  setInterval(place, 1500);
  place();
  /* ALIGNMENT PASS: a figure in a table cell is right-aligned wherever it is (the label column excepted), after every page */
  var NUM = /^[\s$(\-\u2013]*[\d][\d.,]*\s*[%x)]?\s*$|^\(?\$[\d,.]+\)?[MK]?$|^[\u2013\u2014-]$/;
  function alignPass() {
    var v = document.getElementById('viewport');
    if (!v) return;
    /* every section runs the full width of the page: a block capped at 900 to 1300 px (a leftover max-width) is released */
    [].forEach.call(
      v.querySelectorAll('.main-col, .main-col > *, .main-col > * > *, .main-col > * > * > *'),
      function (e) {
        if (
          e.tagName === 'svg' ||
          e.closest('svg') ||
          (e.classList.contains('bk-pt-pane') === false &&
            /^(IMG|CANVAS|SPAN|A|BUTTON|INPUT|SELECT|TEXTAREA|P|H\d)$/.test(e.tagName))
        )
          return;
        var mw = getComputedStyle(e).maxWidth;
        if (/px$/.test(mw)) {
          var n = parseFloat(mw);
          if (n >= 900 && n <= 1300) e.style.setProperty('max-width', 'none', 'important');
        }
      }
    );
    [].forEach.call(v.querySelectorAll('table.fin tbody tr'), function (r) {
      [].forEach.call(r.cells, function (c, i) {
        if (i === 0 || c.colSpan > 1 || c.querySelector('input,select,button,a,.status-chip')) return;
        var t = c.textContent.trim();
        if (!t || !NUM.test(t)) return;
        if (c.getAttribute('data-bk-align') === 'text' || c.hasAttribute('data-bk-col')) return;
        var ta = getComputedStyle(c).textAlign;
        if (ta !== 'right' && ta !== 'end') c.style.textAlign = 'right';
      });
    });
  }
  var qa = false;
  function laterAlign() {
    if (qa) return;
    qa = true;
    (window.requestAnimationFrame || setTimeout)(function () {
      qa = false;
      try {
        alignPass();
      } catch (e) {}
    });
  }
  document.addEventListener('DOMContentLoaded', function () {
    var vp = document.getElementById('viewport');
    if (vp) new MutationObserver(laterAlign).observe(vp, { childList: true, subtree: true });
    laterAlign();
  });
  /* a clear way to start a deal from the landing dashboards */
  /* no second "Start new deal" button on the Portfolio Dashboard: the ribbon's New analysis is the one way to start */
  var css = document.createElement('style');
  css.id = 'bk-kpibar-motion-css';
  var tabCss = document.createElement('style');
  tabCss.id = 'bk-kpitab-css';
  tabCss.textContent =
    '#bk-kpitab{position:fixed;bottom:0;left:calc(var(--bk-kpi-left,0px) + (100vw - var(--bk-kpi-left,0px)) / 2);transform:translateX(-50%);z-index:41;height:24px;padding:0 14px;border:0;border-radius:4px 4px 0 0;background:var(--bk-navy,#0E2A4A);color:#E3ECF7;font:600 10px/24px Inter,system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase;cursor:pointer;box-shadow:0 -2px 8px rgba(14,42,74,.18);opacity:.92}#bk-kpitab:hover,#bk-kpitab:focus-visible{opacity:1}#bk-kpitab[hidden]{display:none}#bk-kpitab::after{content:"\\25B2";margin-left:6px;font-size:10px}#bk-kpitab[aria-expanded="true"]::after{content:"\\25BC"}@media (max-width:900px),print{#bk-kpitab{display:none !important}}';
  (document.head || document.documentElement).appendChild(tabCss);
  css.textContent =
    '@media (min-width:761px){html body #viewport .gd-f{grid-template-columns:minmax(0,1fr) 240px}}html body #viewport .gd .gd-f.gd-f > select,html body .gd .gd-f.gd-f select{width:190px !important;max-width:none !important;min-width:0 !important;margin-left:22px;box-sizing:border-box;justify-self:start}@media (max-width:760px){html body #viewport .gd .gd-f.gd-f > select,html body .gd .gd-f.gd-f select{width:calc(100% - 44px) !important}html body #viewport .gd .gd-iw:not(.pre):not(.suf){grid-template-columns:minmax(0,1fr) !important}html body #viewport .gd .gd-iw:not(.pre):not(.suf) > input{grid-column:1 !important;width:100% !important}}html body #viewport table#rp-aud,html body #viewport table#rp-chg{table-layout:fixed;width:100% !important;min-width:0 !important}html body #viewport table#rp-aud td,html body #viewport table#rp-aud th,html body #viewport table#rp-chg td,html body #viewport table#rp-chg th{white-space:normal !important;overflow-wrap:anywhere;word-break:normal;vertical-align:top}html body #viewport table#rp-aud th:nth-child(1),html body #viewport table#rp-aud td:nth-child(1){width:24%}html body #viewport table#rp-aud th:nth-child(2),html body #viewport table#rp-aud td:nth-child(2){width:16%}html body #viewport table#rp-aud th:nth-child(3),html body #viewport table#rp-aud td:nth-child(3){width:16%}html body #viewport table#rp-aud th:nth-child(4),html body #viewport table#rp-aud td:nth-child(4){width:44%}@media (max-width:760px){html body #viewport table#rp-aud th:nth-child(1),html body #viewport table#rp-aud td:nth-child(1){width:34%}html body #viewport table#rp-aud th:nth-child(2),html body #viewport table#rp-aud td:nth-child(2){width:32%}html body #viewport table#rp-aud th:nth-child(3),html body #viewport table#rp-aud td:nth-child(3){width:17%}html body #viewport table#rp-aud th:nth-child(4),html body #viewport table#rp-aud td:nth-child(4){width:17%}html body #viewport table#rp-aud th{overflow-wrap:normal !important;word-break:keep-all;font-size:11px}html body #viewport table#rp-aud td:nth-child(2){overflow-wrap:break-word;word-break:normal}}html body #bk-kpibar{background:color-mix(in srgb, var(--bk-navy) 88%, transparent) !important;color:#EAF0F7 !important;-webkit-backdrop-filter:none;backdrop-filter:none}html body #bk-kpibar .kb-c{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;flex:1 1 0 !important;min-width:0;min-height:58px}html body #bk-kpibar .kb-k,html body #bk-kpibar .kb-v,html body #bk-kpibar .kb-s{text-align:center;width:100%}html body #bk-kpibar .kb-v{font-size:clamp(13px,1.45vw,21px)}html body #bk-kpibar .kb-k{font-size:clamp(9px,.78vw,10.5px);line-height:1.2}@media (max-width:1180px){html body #bk-kpibar .kb-c{padding-left:5px;padding-right:5px}}@media (max-width:1060px){body.bk-has-kpibar{padding-bottom:84px}}@media (min-width:761px){html body #viewport .pl-hero:has(>img){display:grid;grid-template-columns:200px minmax(0,1fr);column-gap:22px;align-items:end;grid-template-rows:1fr auto auto auto;margin-bottom:18px}html body #viewport .pl-hero:has(>img)>img{grid-column:1;grid-row:1 / span 4;margin:0 !important}html body #viewport .pl-hero:has(>img)>:not(img){grid-column:2;margin-top:0;margin-bottom:6px}html body #viewport .pl-hero:has(>img)>h2{grid-row:2}html body #viewport .pl-hero:has(>img)>p{grid-row:3}html body #viewport .pl-hero:has(>img)>div{grid-row:4}}html[data-theme=dark] .gd div[style*="#12609f"]{color:#8fc0ff !important}html[data-theme=dark] #viewport span[style*="#3F6B52"]{color:#7fd1a0 !important}html[data-theme=dark] #viewport span[style*="#8C3B34"]{color:#ff9b92 !important}html[data-theme=dark] .gd-btn.link{color:#8fc0ff !important}html body #viewport .ae-sum table.ae-grid{table-layout:fixed}html body #viewport .ae-sum table.ae-grid td:nth-child(1){width:34%}html body #viewport .ae-sum table.ae-grid td:nth-child(2){width:18%}#bk-kpibar{left:var(--bk-kpi-left,0px) !important;transition:transform .28s cubic-bezier(.2,.8,.2,1),opacity .2s}#bk-kpibar.bk-away{transform:translateY(105%);opacity:.0}@media (min-width:901px){html body.bk-has-kpibar .rail{max-height:100vh !important;height:100vh !important;top:0 !important}}#bk-kpibar{overflow:hidden}#bk-kpibar .kb-c,#bk-kpibar .kb-c.kb-long{flex:1 1 0 !important;width:auto;min-width:0;box-sizing:border-box;padding-left:10px;padding-right:8px}#bk-tie-hdr{display:inline-flex;align-items:center;flex:0 0 auto;margin:0 0 0 4px;white-space:nowrap;align-self:center}#bk-tie-hdr .status-chip{font-size:10px !important;letter-spacing:0 !important;padding:3px 6px !important}#pl-user .who{display:none !important}#viewport table.fin tbody tr td{height:28px;vertical-align:middle}#viewport table.fin tbody tr.grandtotal td,#viewport table.fin tbody tr.subtotal td{height:28px}/* ONE MARGIN: the tabs, sub-tabs, titles, content and side column all start and end 22 px in from the page edges, so the data lines up with the header tabs */:root{--bk-gutter:22px}@media print{:root{--bk-gutter:0px}}/* on paper the page margin is the gutter: content starts where the page header and deal strip start */html body #viewport .pl-home{max-width:none !important;width:100%}html body #viewport .main-col{padding-left:var(--bk-gutter) !important;padding-right:var(--bk-gutter) !important}html body #viewport .side-col{padding-right:var(--bk-gutter) !important}html body #viewport .title-block,html body #viewport .bk-flow{padding-left:var(--bk-gutter) !important;padding-right:var(--bk-gutter) !important}html body .tabnav-primary{padding-left:var(--bk-gutter) !important}html body #viewport .bk-ribbon{padding-left:calc(var(--bk-gutter) + 0px) !important;padding-right:var(--bk-gutter) !important}@media (max-width:760px){html body #viewport table.fin tr:has(input.rf-in) td.v,html body #viewport table.fin tr:has(input.rf-in) td.u{display:inline-block !important;vertical-align:middle;width:auto !important;padding:4px 6px !important;border:0 !important}html body #viewport table.fin tr:has(input.rf-in) td.v input{width:150px !important;max-width:55vw !important}html body #viewport table.fin tr:has(input.rf-in) td.u{font-size:11px;color:#566a80;white-space:normal;max-width:48vw}}#bk-tie-hdr .status-chip{font-size:10px !important;padding:3px 4px !important}/* the Deal Underwrite group tabs (Setup, Income & costs, ...) look like the sub-tabs of the other pages: boxed, the open one raised with a top accent */html body #viewport .bk-dui.bk-tabs{background:var(--ae-bg) !important;border-bottom:1px solid var(--ae-line) !important;padding:6px 4px 0 !important;gap:1px !important}html body #viewport .pf{max-width:none !important}html body #viewport .pf-card{max-width:none}.pg-body table[style*="font-size"] td,.pg-body table[style*="font-size"] th{font-size:inherit !important}@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) #viewport [style*="color:#1a7f37"]{color:#5fd08a !important}:root:not([data-theme="light"]) #viewport [style*="color:#b42318"]{color:#ff8a7a !important}:root:not([data-theme="light"]) #viewport .gd .gd-btn.link,:root:not([data-theme="light"]) #viewport .gd a{color:#8fc4f2 !important}}:root[data-theme="dark"] #viewport [style*="color:#1a7f37"]{color:#5fd08a !important}:root[data-theme="dark"] #viewport [style*="color:#b42318"]{color:#ff8a7a !important}:root[data-theme="dark"] #viewport .gd .gd-btn.link,:root[data-theme="dark"] #viewport .gd a{color:#8fc4f2 !important}html body #viewport .main-col{min-width:0;overflow-x:clip}.bk-ask{border:1px solid var(--ae-line,#c9d1dc) !important;border-left:1px solid var(--ae-line,#c9d1dc) !important;border-top:3px solid #3E9AE6 !important;border-radius:10px !important;padding:14px 16px 12px !important;background:var(--surface,#fff) !important;box-shadow:0 1px 3px rgba(14,42,74,.08)}.bk-ask-h{display:flex;align-items:center;gap:10px;margin-bottom:10px}.bk-ask-ic{flex:0 0 28px;width:28px;height:28px;border-radius:50%;background:#163a62;color:#fff;font:700 12px/28px Inter,system-ui,sans-serif;text-align:center}.bk-ask-l{font:700 12px/1.2 Inter,system-ui,sans-serif !important;margin:0 !important}.bk-ask-sub{display:block;font:400 11px/1.3 Inter,system-ui,sans-serif;color:var(--ae-dim,#566a80);margin-top:2px}.bk-ask-r{display:flex !important;flex-direction:row !important;flex-wrap:nowrap !important;gap:8px;align-items:stretch}.bk-ask-q{background:var(--ae-cell,#fff) !important;width:auto !important}.bk-ask-q{flex:1;min-width:0;height:40px !important;border-radius:20px !important;padding:0 16px !important;font-size:12px !important;border:1px solid var(--ae-line,#b9c3ce) !important}.bk-ask-b{flex:0 0 auto;width:auto !important;height:40px !important;border-radius:20px !important;padding:0 22px !important;font-weight:700 !important;background:#163a62 !important;color:#fff !important;border:0 !important;cursor:pointer}.bk-ask-ex{align-items:center;gap:6px !important;margin-top:10px !important}.bk-ask-try{font:700 10px Inter,system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:var(--ae-dim,#566a80);margin-right:2px}.bk-ask-ex a{text-decoration:none !important;border:1px solid var(--ae-line,#c9d1dc);border-radius:999px;padding:4px 11px;font-size:11px;color:var(--ae-ink,#163a62) !important;background:var(--ae-head2,#f3f6fa)}.bk-ask-ex a:hover{border-color:#3E9AE6}html.bk-guide #viewport .bk-ask{max-width:744px;margin-left:auto !important;margin-right:auto !important;box-sizing:border-box}@media (max-width:760px){html.bk-guide #viewport .bk-ask{margin-left:18px !important;margin-right:18px !important;max-width:none}}html body #viewport .ae-form span.ae-ro{justify-content:flex-end !important;text-align:right}html body #viewport table.ae-grid:not([data-bk-fit]){width:100% !important;min-width:0}html body #viewport .ae-panel,html body #viewport .ae-body{max-width:none !important}@media (prefers-reduced-motion:reduce){#bk-kpibar{transition:none}}';
  document.head.appendChild(css);
})();
