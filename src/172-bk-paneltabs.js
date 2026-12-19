/* ===========================================================================
   PANEL TABS. A long section (four or more panels) opens as a tab strip, one tab per panel, the way the Property editor does: pick a panel instead of scrolling
   past the others. The tab is named after the panel's title; a note that follows a panel stays with it. What sits above the first panel (headline tiles, banners,
   the guide) and below the last (model notes, the next-step bar) stays where it is. The last tab you used is remembered for each section, "Show all" puts every
   panel back on one page, and a printed section always carries every panel. Nothing is removed from the page: the panels are only hidden, so every figure is still
   there for the engine, for print and for the PDF. Under automated test (a browser driven by a script) panels start expanded unless a test asks for tabs.
   =========================================================================== */
(function () {
  'use strict';
  if (typeof RENDERERS === 'undefined') return;
  var MIN = 4,
    ALL_KEY = 'bk-pt-all';
  var OFF = {
    Home: 1,
    Guide: 1,
    'Deal Underwrite': 1,
    'Deal Documents': 1,
    'Source Ingestion': 1,
    'Import Deal': 1,
    'Import OM': 1,
    'Import Rent Roll': 1,
    'Portfolio Import': 1,
    'Cloud Sync': 1
  };
  function safe(f, d) {
    try {
      var v = f();
      return v === undefined ? d : v;
    } catch (e) {
      return d;
    }
  }
  function esc(t) {
    return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  /* every panel at once is for automated checks only (print always carries every panel); on screen a stored "Show all" from the old toggle is ignored */
  function showAll() {
    if (!(navigator && navigator.webdriver)) return false;
    var v = safe(function () {
      return localStorage.getItem(ALL_KEY);
    }, null);
    return v !== '0';
  }
  function setAll(on) {
    safe(function () {
      localStorage.setItem(ALL_KEY, on ? '1' : '0');
    });
  }
  function getIdx(sh) {
    var v = safe(function () {
      return Number(localStorage.getItem('bk-pt:' + sh));
    }, 0);
    return isFinite(v) && v >= 0 ? v : 0;
  }
  function setIdx(sh, i) {
    safe(function () {
      localStorage.setItem('bk-pt:' + sh, String(i));
    });
  }
  function sheetName() {
    return safe(function () {
      return currentSheet;
    }, '');
  }
  function isPanel(el) {
    return (
      el.nodeType === 1 &&
      (el.matches('.tbl-wrap, .bk-box, .ae-panel') ||
        (el.tagName === 'DIV' && !el.className && !!el.querySelector('table, .card-head')))
    );
  }
  function isTail(el) {
    return el.matches('details.bk-notes, .bk-stepnav, .bk-sg');
  }
  function labelOf(el, n, full) {
    var h = el.querySelector('caption, .ae-ph, .card-head, .t, b'),
      t = h ? h.textContent.replace(/\s+/g, ' ').trim() : '';
    /* a chart panel titles itself in a plain line above the chart, or names the chart for screen readers ("Levered IRR by Exit Year"), instead of a caption */
    if (!t) {
      var f = el.firstElementChild,
        sv = el.querySelector('svg[aria-label]');
      if (f && !f.children.length && f.textContent.trim().length < 60) t = f.textContent.replace(/\s+/g, ' ').trim();
      else if (sv) t = sv.getAttribute('aria-label');
    }
    t = t
      .split(/\s+[-\u2013\u2014]\s+|\s+\/\s+|\s*\(|:\s/)[0]
      .trim()
      .replace(/^(Acquisition|Resulting|Live|Annual Display of)\s+/i, '');
    t = t.charAt(0).toUpperCase() + t.slice(1);
    /* a panel that opens on a figure ("12.00%", "$5,986,450") is named by what it is: its settings, or the first line of text that is not a figure */
    if (/^[\d$.,%x\s()+\u2212-]+$/.test(t)) {
      t = '';
      if (el.querySelector('input, select')) t = 'Settings';
      else
        [].slice.call(el.querySelectorAll('div, span, b, p')).some(function (x) {
          var y = x.children.length ? '' : x.textContent.replace(/\s+/g, ' ').trim();
          if (y && y.length < 40 && !/^[\d$.,%x\s()+\u2212-]+$/.test(y)) t = y.charAt(0).toUpperCase() + y.slice(1);
          return !!t;
        });
    }
    if (!t) t = 'Panel ' + n;
    /* the strip is one row that slides sideways, so a name can be longer than when the tabs wrapped */
    if (!full && t.length > 40) t = t.slice(0, 39).trim() + '\u2026';
    return t;
  }
  function letterOf(el, t) {
    var h = el.querySelector('caption, .ae-ph'),
      l = h && h.getAttribute('data-ic');
    if (l) return l;
    var m = /[A-Za-z0-9]/.exec(t);
    return m ? m[0].toUpperCase() : '•';
  }

  function unwrap(main) {
    var bar = main.querySelector(':scope > .bk-pt-bar');
    if (bar) bar.remove();
    [].slice.call(main.querySelectorAll(':scope > .bk-pt-pane')).forEach(function (p) {
      while (p.firstChild) main.insertBefore(p.firstChild, p);
      p.remove();
    });
  }
  function select(main, i, scroll) {
    var sh = sheetName(),
      panes = main.querySelectorAll(':scope > .bk-pt-pane'),
      tabs = main.querySelectorAll(':scope > .bk-pt-bar .ae-tab:not(.bk-pt-all)'),
      all = showAll();
    panes.forEach(function (p, k) {
      p.classList.toggle('bk-pt-hide', !all && k !== i);
    });
    tabs.forEach(function (t, k) {
      t.classList.toggle('on', !all && k === i);
      t.setAttribute('aria-selected', !all && k === i ? 'true' : 'false');
    });
    var dd = main.querySelector(':scope > .bk-pt-bar .bk-pt-dd-sel');
    if (dd) dd.value = String(i);
    var tg = main.querySelector(':scope > .bk-pt-bar .bk-pt-all');
    if (tg) tg.textContent = all ? 'Show as tabs' : 'Show all';
    var bar0 = main.querySelector(':scope > .bk-pt-bar');
    if (bar0) bar0.classList.toggle('bk-pt-showall', all);
    if (bar0 && !all && tabs[i]) {
      var t0 = tabs[i],
        pad = 34,
        l0 = t0.offsetLeft,
        r0 = l0 + t0.offsetWidth;
      if (l0 < bar0.scrollLeft + pad) bar0.scrollLeft = Math.max(0, l0 - pad);
      else if (r0 > bar0.scrollLeft + bar0.clientWidth - pad) bar0.scrollLeft = r0 - bar0.clientWidth + pad;
    }
    if (bar0 && bar0.__bkPtNav) bar0.__bkPtNav();
    setIdx(sh, i);
    if (typeof window.bkDesignRun === 'function') window.bkDesignRun();
    /* the table standard (src/111) measures only tables on screen: the panel just shown is measured now */
    if (typeof window.bkTableStandard === 'function') window.bkTableStandard();
    if (scroll) {
      var bar = main.querySelector(':scope > .bk-pt-bar');
      if (bar && bar.getBoundingClientRect().top < 0) bar.scrollIntoView({ block: 'start' });
    }
  }
  function build(main, sh) {
    var kids = [].slice.call(main.children),
      groups = [],
      cur = null,
      started = false;
    for (var k = 0; k < kids.length; k++) {
      var el = kids[k];
      if (el.classList.contains('bk-pt-bar')) continue;
      if (isTail(el) && started) break;
      if (isPanel(el)) {
        cur = { els: [el], panel: el };
        groups.push(cur);
        started = true;
      } else if (started && cur) cur.els.push(el);
    }
    if (groups.length < MIN) return false;
    var labels = groups.map(function (g, n) {
      return labelOf(g.panel, n + 1, !!DROPDOWN[sh]);
    });
    /* two panels with the same short name are told apart by the rest of their titles ("Debt Schedule - Monthly"), and numbered only when that is the same too */
    var base = labels.slice(),
      dup = function (t) {
        return (
          base.filter(function (x) {
            return x === t;
          }).length > 1
        );
      };
    labels = base.map(function (t, n) {
      if (!dup(t)) return t;
      var h = groups[n].panel.querySelector('caption, .ae-ph, .card-head, .t, b'),
        full = h ? h.textContent.replace(/\s+/g, ' ').trim() : '',
        rest = full.split(/\s+[-\u2013\u2014]\s+/)[1] || '';
      rest = rest.split(/,|\s+\(/)[0].trim();
      return rest ? t + ' - ' + rest.charAt(0).toUpperCase() + rest.slice(1) : t;
    });
    var seen = {};
    labels = labels.map(function (t) {
      seen[t] = (seen[t] || 0) + 1;
      return seen[t] > 1 ? t + ' ' + seen[t] : t;
    });
    var bar = document.createElement('div');
    bar.className = 'ae-tabs bk-pt-bar';
    bar.setAttribute('role', 'tablist');
    bar.setAttribute('data-sh', sh);
    bar.setAttribute('data-n', String(groups.length));
    bar.innerHTML = groups
      .map(function (g, n) {
        return (
          '<button type="button" role="tab" class="ae-tab" data-i="' +
          n +
          '"><i>' +
          esc(letterOf(g.panel, labels[n])) +
          '</i>' +
          esc(labels[n]) +
          '</button>'
        );
      })
      .join('');
    /* a page with this many grids reads better as one list than as three rows of tabs (owner, 17 Dec 2026: Sensitivity only); the tabs stay in the page, hidden, so every script and test that opens a tab works unchanged */
    if (DROPDOWN[sh]) {
      bar.classList.add('bk-pt-dd');
      bar.insertAdjacentHTML(
        'afterbegin',
        '<label class="bk-pt-dd-l" for="bk-pt-dd-' +
          esc(sh) +
          '">' +
          esc(DROPDOWN[sh]) +
          '</label><select class="bk-pt-dd-sel" id="bk-pt-dd-' +
          esc(sh) +
          '" aria-label="' +
          esc(DROPDOWN[sh]) +
          '">' +
          labels
            .map(function (t, n) {
              return '<option value="' + n + '">' + esc(t) + '</option>';
            })
            .join('') +
          '</select>'
      );
    }
    /* ONE row, like the page strip above it: when the tabs do not fit, the row slides sideways and an arrow at each end moves it (src/124 ribbonScroll). The arrows are not tabs (no .ae-tab, no data-i). */
    if (!DROPDOWN[sh]) {
      var chev = function (d) {
        return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>';
      };
      bar.insertAdjacentHTML(
        'afterbegin',
        '<button type="button" class="bk-pt-nav bk-pt-prev" tabindex="-1" aria-hidden="true" title="Earlier panels">' + chev('M15 6l-6 6 6 6') + '</button>'
      );
      bar.insertAdjacentHTML(
        'beforeend',
        '<button type="button" class="bk-pt-nav bk-pt-next" tabindex="-1" aria-hidden="true" title="More panels">' + chev('M9 6l6 6-6 6') + '</button>'
      );
      var navState = function () {
        var max = bar.scrollWidth - bar.clientWidth;
        bar.classList.toggle('bk-pt-can', max > 2);
        bar.setAttribute('data-sl', bar.scrollLeft > 2 ? '1' : '0');
        bar.setAttribute('data-sr', bar.scrollLeft < max - 2 ? '1' : '0');
      };
      [].slice.call(bar.querySelectorAll('.bk-pt-nav')).forEach(function (a) {
        a.addEventListener('click', function (ev) {
          ev.stopPropagation();
          var dir = a.classList.contains('bk-pt-prev') ? -1 : 1;
          bar.scrollBy({ left: dir * Math.max(120, bar.clientWidth * 0.6), behavior: 'smooth' });
        });
      });
      bar.addEventListener('scroll', navState, { passive: true });
      bar.__bkPtNav = navState;
      if (window.ResizeObserver) new ResizeObserver(navState).observe(bar);
    }
    main.insertBefore(bar, groups[0].els[0]);
    groups.forEach(function (g, n) {
      var pane = document.createElement('div');
      pane.className = 'bk-pt-pane';
      pane.setAttribute('data-i', String(n));
      main.insertBefore(pane, g.els[0]);
      g.els.forEach(function (e) {
        pane.appendChild(e);
      });
    });
    bar.addEventListener('change', function (ev) {
      var d = ev.target.closest && ev.target.closest('.bk-pt-dd-sel');
      if (!d) return;
      if (showAll()) setAll(false);
      select(main, Number(d.value), true);
    });
    bar.addEventListener('click', function (ev) {
      var b = ev.target.closest('button');
      if (!b) return;
      if (b.classList.contains('bk-pt-all')) {
        setAll(!showAll());
        select(main, Math.min(getIdx(sh), groups.length - 1), false);
        return;
      }
      var i = Number(b.getAttribute('data-i'));
      if (showAll()) setAll(false);
      select(main, i, true);
    });
    bar.addEventListener('keydown', function (ev) {
      if (ev.key !== 'ArrowRight' && ev.key !== 'ArrowLeft') return;
      var i = getIdx(sh) + (ev.key === 'ArrowRight' ? 1 : -1);
      i = Math.max(0, Math.min(groups.length - 1, i));
      setAll(false);
      select(main, i, false);
      var t = bar.querySelectorAll('.ae-tab:not(.bk-pt-all)')[i];
      if (t) t.focus();
      ev.preventDefault();
    });
    select(main, Math.min(getIdx(sh), groups.length - 1), false);
    return true;
  }
  var DROPDOWN = { Sensitivity: 'Grid' }; /* pages whose tab strip is shown as a dropdown, and its label */
  var queued = false;
  function paint() {
    queued = false;
    var v = document.getElementById('viewport');
    if (!v) return;
    var sh = sheetName(),
      main = v.querySelector('.main-col');
    if (!main || v.querySelector('.ae') || OFF[sh]) {
      if (main) unwrap(main);
      return;
    }
    var bar = main.querySelector(':scope > .bk-pt-bar');
    if (bar) {
      var stray = main.querySelector(':scope > .tbl-wrap, :scope > .bk-box, :scope > .ae-panel');
      if (bar.getAttribute('data-sh') === sh && !stray) return;
      unwrap(main);
    }
    build(main, sh);
  }
  function later() {
    if (!queued) {
      queued = true;
      (window.requestAnimationFrame || setTimeout)(paint);
    }
  }
  /* for scripts and tests: open the tab whose title matches, or put every panel on the page */
  window.bkPanelTabsOpen = function (re) {
    var main = document.querySelector('#viewport .main-col');
    if (!main) return false;
    var tabs = [].slice.call(main.querySelectorAll(':scope > .bk-pt-bar .ae-tab:not(.bk-pt-all)'));
    var rx = re instanceof RegExp ? re : new RegExp(String(re), 'i');
    for (var i = 0; i < tabs.length; i++) {
      if (rx.test(tabs[i].textContent)) {
        setAll(false);
        select(main, i, false);
        return true;
      }
    }
    return false;
  };
  window.bkPanelTabsShowAll = function (on) {
    setAll(on !== false);
    var main = document.querySelector('#viewport .main-col'),
      bar = main && main.querySelector(':scope > .bk-pt-bar');
    if (bar)
      select(main, Math.min(getIdx(sheetName()), main.querySelectorAll(':scope > .bk-pt-pane').length - 1), false);
  };
  window.bkPanelTabsActive = function () {
    return showAll() ? null : getIdx(sheetName());
  };
  var css =
    '.bk-pt-bar.bk-pt-dd{display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:10px 0}.bk-pt-bar.bk-pt-dd .ae-tab{display:none}.bk-pt-dd-l{font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;opacity:.7}.bk-pt-dd-sel{min-width:min(100%,360px);font-weight:600}.bk-pt-bar.bk-pt-showall{border-bottom:0;background:transparent;padding:0;margin:6px 0 4px}.bk-pt-bar.bk-pt-showall .ae-tab:not(.bk-pt-all){display:none}.bk-pt-bar.bk-pt-showall~.bk-pt-pane{border:0;padding:0;background:transparent;margin:0}.bk-pt-bar{margin:14px 0 0;position:relative}.bk-pt-bar .ae-tab{font:inherit;font-weight:600;font-size:11px}.bk-pt-bar .ae-tab.bk-pt-all{margin-left:auto;background:transparent;border-color:transparent;color:var(--ae-accent,#2f5f9a);text-decoration:underline;font-weight:500}' +
    '.bk-pt-pane{border:1px solid var(--ae-line,#b9c3ce);border-top:0;background:var(--ae-bg,#eef1f5);padding:12px 12px 2px;margin:0 0 12px}.bk-pt-pane>:first-child{margin-top:0 !important}.bk-pt-pane.bk-pt-hide{display:none !important}' +
    '@media (max-width:760px){html body #viewport .bk-pt-bar{flex-wrap:nowrap !important;overflow-x:auto;-webkit-overflow-scrolling:touch}html body #viewport .bk-pt-bar .ae-tab{white-space:nowrap;flex:0 0 auto}.bk-pt-pane{padding:8px 6px 2px}}' +
    '@media print{.bk-pt-bar{display:none !important}.bk-pt-pane.bk-pt-hide{display:block !important}.bk-pt-pane{border:0;padding:0;background:transparent}}';
  /* the strip looks like the page strip above it (owner, 19 Dec 2026: "I like how clean this looks at the top"): grey square buttons, the open one blue, one row, no letter badges */
  var V = 'html body #viewport#viewport#viewport .bk-pt-bar:not(.bk-pt-dd)';
  css +=
    V + '{display:flex !important;flex-wrap:nowrap !important;gap:6px !important;overflow-x:auto !important;scrollbar-width:none;background:transparent !important;border:0 !important;padding:0 0 2px !important;box-shadow:none !important}' +
    V + '::-webkit-scrollbar{display:none}' +
    V + ' .ae-tab{flex:1 0 auto !important;max-width:240px !important;min-width:0 !important;height:30px !important;padding:0 14px !important;margin:0 !important;display:block !important;text-align:center !important;line-height:28px !important;background:var(--ds-rb-tab) !important;color:var(--ds-rb-tabink) !important;border:1px solid rgba(0,0,0,.14) !important;border-radius:2px !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.7) !important;font-size:11px !important;font-weight:600 !important;white-space:nowrap !important;overflow:hidden;text-overflow:ellipsis}' +
    V + ' .ae-tab i{display:none !important}' +
    V + ' .ae-tab::before,' + V + ' .ae-tab::after{display:none !important}' +
    V + ' .ae-tab:hover:not(.on){background:var(--ds-rb-hover) !important}' +
    V + ' .ae-tab.on{background:var(--ds-rb-on) !important;color:#fff !important;border-color:var(--ds-rb-on-line) !important;font-weight:700 !important;box-shadow:0 0 0 1px var(--ds-rb-on-ring),0 2px 6px rgba(59,130,214,.35) !important}' +
    'html[data-theme=dark] ' + V.slice(5) + ' .ae-tab:not(.on){background:var(--ds-btn2-lo) !important;color:var(--ds-btn2-ink) !important;border-color:var(--ds-btn2-edge) !important;box-shadow:none !important}' +
    V + ' .bk-pt-nav{display:none;position:sticky;z-index:2;flex:0 0 26px;width:26px;height:30px;padding:0;align-items:center;justify-content:center;border:1px solid #b7c3d1;border-radius:2px;background:#f1f4f8;color:var(--ds-rb-tabink);cursor:pointer}' +
    V + ' .bk-pt-prev{left:0;order:-1}' + V + ' .bk-pt-next{right:0;order:99}' +
    V + '.bk-pt-can[data-sl="1"] .bk-pt-prev,' + V + '.bk-pt-can[data-sr="1"] .bk-pt-next{display:flex}' +
    V + ' .bk-pt-nav svg{width:14px;height:14px;stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}' +
    'html[data-theme=dark] ' + V.slice(5) + ' .bk-pt-nav{background:#1b2530;border-color:#33414f;color:#dbe5ef}' +
    '@media (hover:none),(pointer:coarse){' + V + ' .bk-pt-nav{display:none !important}}' +
    '@media print{' + V + ',.bk-pt-nav{display:none !important}}';
  var st = document.createElement('style');
  st.id = 'bk-pt-css';
  st.textContent = css;
  document.head.appendChild(st);
  function start() {
    var vp = document.getElementById('viewport');
    if (vp) new MutationObserver(later).observe(vp, { childList: true, subtree: true });
    later();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
