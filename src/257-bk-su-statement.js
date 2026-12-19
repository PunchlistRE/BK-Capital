/* ===========================================================================
   SOURCES & USES STATEMENT. The page opens on one statement in the house report style (the Cash Flow and Sources and Uses reports: .ae.rp, .rp-head,
   table.rp-tbl): sources of capital, uses of capital, the tie line, capitalization over the hold and, for an acquisition, leverage. Every figure is read
   from the shared funding calculation (bkFundingSummary, src/184) and the debt engine (bkDebt) and formatted the way the panels below format it (whole
   dollars; per unit, per SF and % of total uses as src/118 r5 does). Nothing is calculated here that the page did not already show.
   The panels that were the page (closing tables, funding checks, capitalization metrics, capital measures) are kept, unchanged, in one
   "Reconciliation and definitions" section under the statement, closed on screen. Under automated test it starts open, the convention the panel tabs use
   (src/172), and a printed page always carries it open.
   =========================================================================== */
(function () {
  'use strict';
  if (typeof RENDERERS === 'undefined') return;
  var SHEET = 'Sources & Uses';
  function n(v) {
    v = Number(v);
    return isFinite(v) ? v : 0;
  }
  function esc(t) {
    return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function M(v) {
    v = Math.round(n(v));
    return (v < 0 ? '-' : '') + '$' + Math.abs(v).toLocaleString('en-US');
  }
  function P(x) {
    x = Number(x);
    return isFinite(x) ? (x * 100).toFixed(2) + '%' : '-';
  }
  function openByDefault() {
    try {
      return !!(navigator && navigator.webdriver) && localStorage.getItem('bk-pt-all') !== '0';
    } catch (e) {
      return false;
    }
  }
  function statement(F, s) {
    var dev = !!F.dev,
      units = n(s.units),
      gsf = n(s.gsf),
      tu = n(F.totalUses),
      ts = n(F.totalSources),
      d = F.d || {};
    var line = function (label, amt, cls, ind) {
      return (
        '<tr' +
        (cls ? ' class="' + cls + '"' : '') +
        '><td' +
        (ind ? ' class="su-ind"' : '') +
        '>' +
        label +
        '</td><td class="r">' +
        M(amt) +
        '</td><td class="r">' +
        (units ? M(amt / units) : '-') +
        '</td><td class="r">' +
        (gsf ? M(amt / gsf) : '-') +
        '</td><td class="r">' +
        (tu ? P(amt / tu) : '-') +
        '</td></tr>'
      );
    };
    var one = function (label, val, cls, ind) {
      return (
        '<tr' +
        (cls ? ' class="' + cls + '"' : '') +
        '><td' +
        (ind ? ' class="su-ind"' : '') +
        '>' +
        label +
        '</td><td class="r">' +
        val +
        '</td><td></td><td></td><td></td></tr>'
      );
    };
    var sec = function (t) {
      return '<tr class="sec"><td>' + t + '</td><td colspan="4"></td></tr>';
    };
    /* the closing sources the page has always listed: an acquisition splits the closing equity into LP and GP (src/118); a development lists the funding engine's own sources */
    var srcs = dev
      ? F.sources || []
      : [['Acquisition Loan', F.loan]]
          .concat(n(F.mezz) > 0 ? [['Mezzanine Loan', F.mezz]] : [])
          .concat(n(F.pref) > 0 ? [['Preferred Equity', F.pref]] : [])
          .concat([
            ['LP Equity (closing)', F.lpEquity],
            ['GP Equity (closing)', F.gpEquity]
          ]);
    var diff = ts - tu,
      ties = Math.abs(diff) < 1;
    var b =
      sec('Sources of Capital') +
      srcs
        .map(function (r) {
          return line(esc(r[0]), n(r[1]));
        })
        .join('') +
      line('Total Sources of Capital', ts, 'tot') +
      sec('Uses of Capital') +
      (F.uses || [])
        .map(function (r) {
          return line(esc(r[0]), n(r[1]));
        })
        .join('') +
      line('Total Uses of Capital', tu, 'tot') +
      '<tr class="su-tie"><td>Total Sources less Total Uses</td><td class="r">' +
      M(diff) +
      '</td><td></td><td></td><td class="r">' +
      (ties ? 'Ties' : 'Does not tie') +
      '</td></tr>';
    var m = F.measures;
    if (m) {
      var T = window.BK_CAPITAL_TERMS || {},
        nm = function (k, x) {
          return (T[k] && T[k].name) || x;
        },
        tp = m.totalProjectCapitalization || {},
        tc = m.totalContributedEquity || {},
        calls = m.calls || [];
      b +=
        sec('Capitalization Over the Hold') +
        one('Closing Sources', M(tp.closingSources != null ? tp.closingSources : ts)) +
        (calls.length
          ? calls
              .map(function (c) {
                return one(esc(c.name), M(c.amount), '', 1);
              })
              .join('') + one(nm('postClosingCapitalCalls', 'Post-closing capital calls'), M(m.callsTotal))
          : one(nm('postClosingCapitalCalls', 'Post-closing capital calls'), M(0))) +
        one(nm('totalProjectCapitalization', 'Total project capitalization'), M(tp.amount), 'tot') +
        one(nm('totalContributedEquity', 'Total contributed equity'), M(tc.amount), 'sub') +
        one('LP', M(tc.lp), '', 1) +
        one('GP', M(tc.gp), '', 1);
    }
    if (!dev && d)
      b +=
        sec('Leverage') +
        /* short forms: the full names and their bases are in Capitalization Metrics below, which other checks read by name */
        one('LTV', P(d.ltv)) +
        one('LTC', P(d.ltc)) +
        one('Equity as % of Total Uses', tu ? P(n(F.equity) / tu) : '-');
    var sub = [esc(s.name || 'Untitled') + ' <span class="rp-amt">(Amounts in USD)</span>']
      .concat(s.location ? [esc(s.location)] : [])
      .concat(s.propertyType ? [esc(s.propertyType)] : [])
      .join(' &middot; ');
    var size = [units ? units.toLocaleString('en-US') + ' units' : '', gsf ? gsf.toLocaleString('en-US') + ' GSF' : '']
      .filter(Boolean)
      .join(' &middot; ');
    return (
      /* wrapped: a page whose main column starts with an .ae block is laid out without the side column (src/153), and this page keeps its side column */
      '<div class="su-stmt"><div class="ae rp su-rp"><div class="rp-head"><div class="rp-t">' +
      (dev ? 'Sources and Uses of Funds' : 'Sources and Uses at Closing') +
      '</div><div class="rp-s">' +
      sub +
      '</div>' +
      (size || s.closing ? '<div class="rp-s rp-per">' + [s.closing ? (dev ? 'Start ' : 'Closing ') + esc(s.closing) : '', size].filter(Boolean).join(' &middot; ') + '</div>' : '') +
      '</div><div class="su-scroll"><table class="rp-tbl" id="rp-su-close"><thead><tr><th>Dollars</th><th class="r">Amount</th><th class="r">Per Unit</th><th class="r">Per SF</th><th class="r">% of Total Uses</th></tr></thead><tbody>' +
      b +
      '</tbody></table></div></div></div>'
    );
  }
  function install() {
    var prev = RENDERERS[SHEET];
    if (typeof prev !== 'function' || prev.__suStatement) return;
    var w = function () {
      var o = prev.apply(this, arguments);
      try {
        if (!o || typeof o.main !== 'string') return o;
        if (/no deal loaded|there is no active deal|withheld|calculation blocked/i.test(o.main)) return o;
        if (typeof bkIsProvisioned === 'function' && !bkIsProvisioned()) return o;
        if (typeof bkFundingSummary !== 'function') return o;
        var F = bkFundingSummary(),
          s = bkLoad();
        if (!F || !(n(F.totalUses) > 0)) return o;
        o.main =
          statement(F, s) +
          '<details class="su-rec"' +
          (openByDefault() ? ' open' : '') +
          '><summary>Reconciliation and definitions</summary><div class="su-det">' +
          o.main +
          '</div></details>';
        if (o.meta) delete o.meta['Total Uses']; /* the statement carries it */
      } catch (e) {}
      return o;
    };
    w.__suStatement = true;
    w.__bkOriginal = prev.__bkOriginal || prev;
    if (typeof window.bkRegisterRenderer === 'function') window.bkRegisterRenderer(SHEET, w);
    else RENDERERS[SHEET] = w;
  }
  install();
  /* a printed page carries its closed sections open (the Sources & Uses reconciliation, the valuation workspace's definitions), as the panel tabs print every panel:
     on the browser's print and on the app's own print preparation (src/167), which the PDF export uses */
  var shut = [];
  function openAll() {
    [].slice.call(document.querySelectorAll('details.su-rec:not([open]), details.rp-defs:not([open])')).forEach(function (x) {
      x.open = true;
      shut.push(x);
    });
  }
  function restore() {
    shut.forEach(function (x) {
      x.open = false;
    });
    shut = [];
  }
  window.addEventListener('beforeprint', openAll);
  window.addEventListener('afterprint', restore);
  ['bkPrintPrepare', 'bkPrintCleanup'].forEach(function (k, i) {
    var f = window[k];
    if (typeof f !== 'function' || f.__bkDetails) return;
    var w = function () {
      if (i === 0) openAll();
      var r = f.apply(this, arguments);
      if (i === 1) restore();
      return r;
    };
    w.__bkDetails = true;
    window[k] = w;
  });
})();
