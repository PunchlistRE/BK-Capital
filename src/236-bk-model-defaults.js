/* MODEL DEFAULTS IN EVERY NEW DEAL (owner, November 2026: "a populated field is not necessarily an approved assumption"). A new deal is created with loan, refinance, investor, sale and case terms already filled
   in (BK_BASE, src/013 and src/048; the debt engine re-fills any that go missing). They look entered but nobody chose them. This part labels each one the MODEL'S DEFAULT, unconfirmed until the user confirms it
   or enters a different value, says where it is used, and restores the loan-to-value Expected flag (a pre-filled 65% must not read as a confirmed assumption).
   It changes no calculation and overwrites no value: the engines run exactly as before, on the same numbers. Status of a term (bkModelDefaultStatus): CONFIRMED when the user confirmed it or its value differs
   from the default; otherwise UNCONFIRMED (the model's default, saved into the deal or not). Applies only where the term is used by this deal. */
(function () {
  'use strict';
  if (typeof bkLoad !== 'function' || !window.BKReg) return;
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function safe(f, d) {
    try {
      var v = f();
      return v === undefined ? d : v;
    } catch (e) {
      return d;
    }
  }
  function isDev(s) {
    return /develop/i.test(String(s.dealType || ''));
  }
  function debtOn(s) {
    return !isDev(s) && s.debtEnabled !== false;
  }
  function eng(s, e) {
    var a = safe(function () {
      return window.BKReg.of(s);
    }, null);
    return !a || !a.engines || a.engines.indexOf(e) > -1;
  }
  function refiUsed(s) {
    return (
      debtOn(s) &&
      (Number(s.refiAtMaturity) > 0 || s.refiAtMaturity === true || String(s.analysisType || '') === 'refinance')
    );
  }
  var P = 'pct',
    X = 'x',
    Y = 'yrs',
    D = 'pts';
  /* key: [group, label, default, kind, where it is used, applies(s)] */
  var T = {
    acqLTV: [
      'Acquisition loan',
      'Loan-to-value, max',
      0.65,
      P,
      'sizes the acquisition loan (Debt, Sources & Uses, every levered return)',
      debtOn
    ],
    acqRate: [
      'Acquisition loan',
      'Interest rate',
      0.0675,
      P,
      'the loan payment, the Lender DSCR and every levered return',
      function (s) {
        return debtOn(s) && String(s.debtRateType || 'Fixed') !== 'Floating';
      }
    ],
    acqAmort: [
      'Acquisition loan',
      'Amortization',
      30,
      Y,
      'the loan payment, the balance at sale and every levered return',
      debtOn
    ],
    acqDSCR: [
      'Acquisition loan',
      'Minimum Lender DSCR',
      1.25,
      X,
      'the Lender DSCR test that can cap the loan size',
      debtOn
    ],
    acqLTC: [
      'Acquisition loan',
      'Loan-to-cost, max',
      0.6,
      P,
      'the loan-to-cost test that can cap the loan size',
      debtOn
    ],
    acqOrigFee: [
      'Acquisition loan',
      'Origination fee',
      0.01,
      P,
      'a closing cost on the loan (Sources & Uses, equity required)',
      debtOn
    ],
    debtTerm: [
      'Acquisition loan',
      'Loan term (maturity)',
      10,
      Y,
      'when the loan matures, and whether a sale or refinance falls inside it',
      debtOn
    ],
    refiRate: ['Refinance', 'Refinance rate', 0.065, P, 'the refinance loan (Refinance Analysis, debt risk)', refiUsed],
    refiAmort: ['Refinance', 'Refinance amortization', 30, Y, 'the refinance loan payment', refiUsed],
    refiLTV: ['Refinance', 'Refinance loan-to-value', 0.65, P, 'the refinance loan size', refiUsed],
    refiDSCR: ['Refinance', 'Refinance minimum Lender DSCR', 1.25, X, 'the refinance loan size', refiUsed],
    refiOrigFee: ['Refinance', 'Refinance origination fee', 0.01, P, 'the cost of the refinance', refiUsed],
    pref: [
      'Investors',
      'Preferred return',
      0.07,
      P,
      'the LP / GP waterfall',
      function (s) {
        return eng(s, 'waterfall');
      }
    ],
    gpShare: [
      'Investors',
      'GP equity contribution',
      0.1,
      P,
      'the LP / GP split of contributions and distributions',
      function (s) {
        return eng(s, 'waterfall');
      }
    ],
    saleCostPct: [
      'Sale',
      'Cost of sale',
      0.02,
      P,
      'the net sale proceeds and every return',
      function (s) {
        return !String(s.analysisType || '').match(/^(portfolio|business)$/);
      }
    ],
    upExitCapDelta: [
      'Case adjustments',
      'Upside: exit cap change',
      -0.005,
      D,
      'the Upside case',
      function () {
        return true;
      }
    ],
    upRentGrowthDelta: [
      'Case adjustments',
      'Upside: rent growth change',
      0.005,
      D,
      'the Upside case',
      function () {
        return true;
      }
    ],
    upDebtRateDelta: [
      'Case adjustments',
      'Upside: loan rate change',
      -0.005,
      D,
      'the Upside case',
      function () {
        return true;
      }
    ],
    downExitCapDelta: [
      'Case adjustments',
      'Downside: exit cap change',
      0.01,
      D,
      'the Downside case',
      function () {
        return true;
      }
    ],
    downRentGrowthDelta: [
      'Case adjustments',
      'Downside: rent growth change',
      -0.01,
      D,
      'the Downside case',
      function () {
        return true;
      }
    ],
    downDebtRateDelta: [
      'Case adjustments',
      'Downside: loan rate change',
      0.01,
      D,
      'the Downside case',
      function () {
        return true;
      }
    ]
  };
  var KEYS = Object.keys(T);
  window.BK_MODEL_DEFAULTS = T;
  function fmt(k, v) {
    var t = T[k][3];
    v = Number(v);
    return t === Y
      ? v + ' years'
      : t === X
        ? v.toFixed(2) + 'x'
        : t === D
          ? (v >= 0 ? '+' : '') + (v * 100).toFixed(2) + ' pts'
          : (v * 100).toFixed(2) + '%';
  }
  window.bkModelDefaultFmt = fmt;

  /* where a term stands: { state:'confirmed'|'unconfirmed', source, value, def, applies } */
  window.bkModelDefaultStatus = function (k, s) {
    s = s || bkLoad();
    var R = T[k];
    if (!R) return null;
    var v = s[k],
      has = v !== undefined && v !== null && v !== '' && isFinite(Number(v)),
      conf = !!(s._defaultsConfirmed && s._defaultsConfirmed[k]);
    var state = conf ? 'confirmed' : has && Math.abs(Number(v) - R[2]) > 1e-12 ? 'confirmed' : 'unconfirmed';
    return {
      key: k,
      group: R[0],
      label: R[1],
      value: has ? Number(v) : R[2],
      def: R[2],
      where: R[4],
      applies: !!safe(function () {
        return R[5](s);
      }, false),
      state: state,
      source: conf ? 'Confirmed by you' : state === 'confirmed' ? 'Entered by you' : 'Model default, not confirmed'
    };
  };
  window.bkModelDefaultsUnconfirmed = function (s) {
    s = s || bkLoad();
    return KEYS.filter(function (k) {
      var t = window.bkModelDefaultStatus(k, s);
      return t.applies && t.state === 'unconfirmed';
    });
  };
  /* the user adopts the default as their own: the same value is saved (no figure changes) and marked confirmed */
  window.bkModelDefaultConfirm = function (keys) {
    var s = bkLoad();
    keys = keys == null ? window.bkModelDefaultsUnconfirmed(s) : [].concat(keys);
    keys = keys.filter(function (k) {
      return T[k] && window.bkModelDefaultStatus(k, s).state === 'unconfirmed';
    });
    if (!keys.length) return;
    s._defaultsConfirmed = Object.assign({}, s._defaultsConfirmed || {});
    keys.forEach(function (k) {
      if (s[k] === undefined || s[k] === null || s[k] === '') s[k] = T[k][2];
      s._defaultsConfirmed[k] = true;
    });
    bkSave(s);
    if (typeof showSheet === 'function' && typeof currentSheet !== 'undefined') showSheet(currentSheet);
  };

  /* the loan-to-value Expected flag: present only once confirmed or changed (as the tax rates) */
  var lf = window.BKReg.field('acqLTV');
  if (lf)
    lf.has = function (s) {
      return window.bkModelDefaultStatus('acqLTV', s).state === 'confirmed';
    };

  /* the Model Check: one warning listing each unconfirmed default by group; never blocking */
  if (typeof window.bkAddConflictRule === 'function')
    window.bkAddConflictRule('model.defaults-unconfirmed', 'WARN', 'Assumptions', 'Debt', function (s) {
      var u = window.bkModelDefaultsUnconfirmed(s);
      if (!u.length) return null;
      var by = {};
      u.forEach(function (k) {
        var g = T[k][0];
        (by[g] = by[g] || []).push(
          (/^[A-Z][a-z]/.test(T[k][1]) ? T[k][1].charAt(0).toLowerCase() + T[k][1].slice(1) : T[k][1]) +
            ' ' +
            fmt(k, window.bkModelDefaultStatus(k, s).value)
        );
      });
      return {
        msg:
          'Model defaults not confirmed: ' +
          Object.keys(by)
            .map(function (g) {
              return g + ' (' + by[g].join(', ') + ')';
            })
            .join('; ') +
          '.',
        short: 'Model defaults not confirmed (' + u.length + '): ' + Object.keys(by).join(', ') + '.',
        why: "These terms were filled in by the model when the deal was created; nobody chose them. A populated field is not necessarily an approved assumption. The results use them as they stand, so the loan, the returns and the investor split rest on the model's defaults until each is confirmed or replaced with the deal's own terms (the loan quote, the partnership terms, the business plan).",
        fields: u.filter(function (k) {
          return k !== 'acqLTV';
        })
      };
    });

  /* the panel on the pages that use them: each term, its value, where it is used, its status, and a Confirm button */
  function panel(s, groups) {
    var rows = KEYS.filter(function (k) {
      return groups.indexOf(T[k][0]) > -1;
    })
      .map(function (k) {
        return window.bkModelDefaultStatus(k, s);
      })
      .filter(function (r) {
        return r.applies && r.state === 'unconfirmed';
      });
    if (!rows.length) return '';
    /* a note above the page's panels (not a panel of its own: a sectioned page would make it a tab). One aligned table: the term and its value, what it is used for, and one Confirm each; the head carries Confirm all. */
    var all =
      rows.length > 1
        ? '<button type="button" class="bk-btn bk-md-all" onclick="bkModelDefaultConfirm([' +
          rows
            .map(function (r) {
              return "'" + r.key + "'";
            })
            .join(',') +
          '])">Confirm all ' +
          rows.length +
          '</button>'
        : '';
    return (
      '<div class="note-flag bk-md-panel"><span>&#9432;</span><div class="bk-md-body"><div class="bk-md-head"><b>Model defaults on this page, not confirmed (' +
      rows.length +
      ').</b> <span class="bk-md-sub">Unconfirmed: the model filled these in when the deal was created. Confirm each, or change it to the deal\'s own term.</span>' +
      all +
      '</div>' +
      '<ul class="bk-md-list">' +
      rows
        .map(function (r) {
          return (
            '<li data-bk-md="' +
            r.key +
            '"><span class="bk-md-t"><b>' +
            esc(r.label) +
            '</b></span><span class="bk-md-v">' +
            esc(fmt(r.key, r.value)) +
            '</span><span class="bk-md-s"><span class="status-chip warn">Unconfirmed</span></span><span class="bk-md-sr">. ' +
            esc(r.source) +
            '.</span><span class="bk-md-u" title="' +
            esc('Model default, not confirmed. Used for: ' + r.where) +
            '">Used for: ' +
            esc(r.where) +
            '</span><button type="button" class="bk-btn" onclick="bkModelDefaultConfirm(\'' +
            r.key +
            '\')">Confirm</button></li>'
          );
        })
        .join('') +
      '</ul></div></div>'
    );
  }
  window.bkModelDefaultsPanel = panel;
  (function () {
    var st = document.createElement('style');
    st.id = 'bk-md-css';
    st.textContent = [
      '.bk-md-panel .bk-md-body{flex:1;min-width:0}.bk-md-head{display:flex;align-items:center;flex-wrap:wrap;gap:var(--ds-s2) var(--ds-s3);margin-bottom:var(--ds-s2)}.bk-md-sub{font-size:var(--ds-t-s);opacity:.85}.bk-md-all{margin-left:auto}',
      '.bk-md-list{list-style:none;margin:0;padding:0}.bk-md-list li{display:grid;grid-template-columns:minmax(150px,1.2fr) 84px 104px minmax(0,4fr) 76px;align-items:center;gap:var(--ds-s3);height:34px;border-top:1px solid color-mix(in srgb,currentColor 12%,transparent);font-size:var(--ds-t-s)}',
      '.bk-md-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}.bk-md-list li{position:relative}.bk-md-t b{font-weight:600}.bk-md-v{text-align:right;font-variant-numeric:tabular-nums;font-weight:600}.bk-md-u{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;opacity:.85}.bk-md-list .bk-btn{justify-self:end;padding:2px 10px}',
      '@media (max-width:720px){.bk-md-s{display:none}.bk-md-list li{grid-template-columns:minmax(0,1fr) auto auto;height:auto;padding:var(--ds-s2) 0;row-gap:2px}.bk-md-u{grid-column:1 / -1;order:5;white-space:normal}}'
    ].join('');
    document.head.appendChild(st);
  })();
  /* the key-figure bar's status cell (src/124) is a word, not a figure: drawn smaller so a tenth cell fits without clipping */
  (function () {
    var st = document.createElement('style');
    st.id = 'bk-kb-status-css';
    st.textContent =
      'html body #bk-kpibar .kb-v .kb-status{ font-size:.62em; letter-spacing:.05em; font-weight:700; white-space:nowrap } html body #bk-kpibar .kb-st-s{ display:none } @container (max-width:72px){ html body #bk-kpibar .kb-st-l{ display:none } html body #bk-kpibar .kb-st-s{ display:inline; font-size:1em; line-height:1 } } @media (max-width:1000px){ html body #bk-kpibar .kb-c.kb-status-c{ flex:.6 1 0 !important } html body #bk-kpibar .kb-c.kb-status-c .kb-s{ display:none } }';
    document.head.appendChild(st);
  })();
  var PAGES = (window.bkModelDefaultsPages = {
    Debt: ['Acquisition loan'],
    Refinancing: ['Refinance'],
    'Equity Waterfall': ['Investors'],
    Returns: ['Sale'],
    Sensitivity: ['Case adjustments']
  });
  Object.keys(PAGES).forEach(function (sh) {
    var orig = typeof RENDERERS !== 'undefined' ? RENDERERS[sh] : null;
    if (typeof orig !== 'function' || orig.__bkMd) return;
    var w = function () {
      var o = orig.apply(this, arguments);
      try {
        var h = panel(bkLoad(), PAGES[sh]);
        if (h) {
          if (o && typeof o.main === 'string') o.main = h + o.main;
          else if (typeof o === 'string') o = h + o;
        }
      } catch (e) {}
      return o;
    };
    w.__bkMd = true;
    w.__bkOriginal = orig.__bkOriginal || orig;
    if (typeof window.bkRegisterRenderer === 'function') window.bkRegisterRenderer(sh, w);
    else RENDERERS[sh] = w;
  });
})();
