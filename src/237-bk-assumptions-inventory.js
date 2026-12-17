/* ASSUMPTION INVENTORY AND IN-MEMORY FALLBACKS (owner, November 2026: "a populated field is not necessarily an approved assumption").
   1. FALLBACKS: where a page or engine uses a built-in figure because a field is blank, without saving it (an interest rate of 6.75% on the Financing Lab, 30-year amortization in the stress test, and so on).
      Each is now named on the page that uses it: the model's default, not confirmed, what it is used for, with "Enter it" (the field's own box) and "Use this figure" (saves it as the user's, deliberately).
      Nothing is saved by viewing a page, and no calculation changes: the figure the page used before is the figure it uses now.
   2. THE INVENTORY (Model & Data > Assumptions Inventory): every default the model supplies, in one list, with its value, status (confirmed, entered, unconfirmed, not in use) and where it is used:
      the terms a new deal is created with (src/236), the tax rates and land share (src/226), the lease rollover assumptions (src/231), the covenant debt yield (src/026), these fallbacks, and policy defaults. */
(function () {
  'use strict';
  if (typeof bkLoad !== 'function' || typeof RENDERERS === 'undefined') return;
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
  function blank(s, k) {
    var v = s[k];
    return v === undefined || v === null || v === '' || !isFinite(Number(v));
  }
  function dev(s) {
    return /develop/i.test(String(s.dealType || ''));
  }
  function debtOn(s) {
    return !dev(s) && s.debtEnabled !== false;
  }
  function pct(v) {
    return (Number(v) * 100).toFixed(2) + '%';
  }
  function yrs(v) {
    return v + ' years';
  }
  function x(v) {
    return Number(v).toFixed(2) + 'x';
  }
  /* id: [field, label, figure used, format, pages, what it is used for, applies(s)] */
  var FB = {
    'finlab-rate': [
      'acqRate',
      'Interest rate',
      0.0675,
      pct,
      ['Financing Lab', 'Deal Optimizer'],
      'the loan rate the Financing Lab and the Deal Optimizer start from',
      function (s) {
        return debtOn(s) && String(s.debtRateType || 'Fixed') !== 'Floating' && blank(s, 'acqRate');
      }
    ],
    'stress-amort': [
      'acqAmort',
      'Amortization',
      30,
      yrs,
      ['Credit Policy', 'Debt Capacity'],
      'the stressed-rate debt service in the credit tests',
      function (s) {
        return debtOn(s) && blank(s, 'acqAmort');
      }
    ],
    'refi-amort': [
      'acqAmort',
      'Amortization',
      30,
      yrs,
      ['Refi / Recap', 'Refinancing'],
      'the acquisition loan balance at the refinance',
      function (s) {
        return debtOn(s) && blank(s, 'acqAmort');
      }
    ],
    'sizing-dscr': [
      'acqDSCR',
      'Minimum Lender DSCR',
      1.25,
      x,
      ['Home', 'Debt'],
      'the "Size the loan to policy" helper',
      function (s) {
        return debtOn(s) && blank(s, 'acqDSCR');
      }
    ],
    'refi-rate': [
      'refiRate',
      'Refinance rate',
      0.065,
      pct,
      ['Refi / Recap', 'Refinancing'],
      'the refinance loan on the refinance pages',
      function (s) {
        return debtOn(s) && blank(s, 'refiRate');
      }
    ],
    'refi-amort-new': [
      'refiAmort',
      'Refinance amortization',
      30,
      yrs,
      ['Refi / Recap', 'Refinancing', 'Debt'],
      'the refinance loan payment',
      function (s) {
        return debtOn(s) && blank(s, 'refiAmort');
      }
    ],
    'biz-salecost': [
      'saleCostPct',
      'Cost of sale',
      0.02,
      pct,
      ['Business Valuation', 'Sell vs Hold'],
      'the property sale in the business valuation',
      function (s) {
        return blank(s, 'saleCostPct');
      }
    ],
    'dev-stab-cap': [
      'exitCap',
      'Cap rate for the stabilized value',
      0.06,
      pct,
      ['Development', 'Dev Schedule'],
      'the stabilized value that sizes the permanent loan',
      function (s) {
        return dev(s) && blank(s, 'exitCap');
      }
    ],
    'dev-perm-amort': [
      'permAmort',
      'Permanent loan amortization',
      30,
      yrs,
      ['Development', 'Dev Schedule', 'Debt Schedule'],
      'the permanent loan payment after the takeout',
      function (s) {
        return dev(s) && blank(s, 'permAmort');
      }
    ],
    'dev-perm-dscr': [
      'permDSCR',
      'Permanent loan minimum Lender DSCR',
      1.25,
      x,
      ['Cash Flow Report'],
      'the note on what a lender testing Lender DSCR would lend',
      function (s) {
        return dev(s) && blank(s, 'permDSCR');
      }
    ],
    'hold-disc': [
      'holdDiscRate',
      'Discount rate',
      0.08,
      pct,
      ['Hold vs Sell'],
      'the hold-or-sell present values (the page already says "8% when none is entered")',
      function (s) {
        return blank(s, 'holdDiscRate') && blank(s, 'reverseSolveTargetIRR');
      }
    ]
  };
  window.BK_FALLBACKS = FB;
  window.bkFallbacksInUse = function (s, sheet) {
    s = s || bkLoad();
    return Object.keys(FB).filter(function (id) {
      var f = FB[id];
      return (
        (!sheet || f[4].indexOf(sheet) > -1) &&
        !!safe(function () {
          return f[6](s);
        }, false)
      );
    });
  };
  /* the user adopts the figure as theirs: saved deliberately, by a click */
  window.bkFallbackUse = function (id) {
    var f = FB[id];
    if (!f) return;
    var s = bkLoad();
    if (!blank(s, f[0])) return;
    s[f[0]] = f[2];
    s._defaultsConfirmed = Object.assign({}, s._defaultsConfirmed || {});
    s._defaultsConfirmed[f[0]] = true;
    bkSave(s);
    if (typeof showSheet === 'function') showSheet(currentSheet);
  };
  function note(s, sheet) {
    var ids = window.bkFallbacksInUse(s, sheet);
    if (!ids.length) return '';
    return (
      '<div class="note-flag bk-fb-note"><span>&#9432;</span><div><b>Model default' +
      (ids.length > 1 ? 's' : '') +
      ' in use, not confirmed.</b> ' +
      ids
        .map(function (id) {
          var f = FB[id];
          return (
            '<span class="bk-fb" data-bk-fb="' +
            id +
            '">No ' +
            esc(f[1].toLowerCase()) +
            " is entered, so this page uses the model's default of <b>" +
            esc(f[3](f[2])) +
            '</b> for ' +
            esc(f[5]) +
            '. It is not saved into the deal. ' +
            (typeof window.bkInputsGo === 'function'
              ? '<button type="button" class="bk-btn" onclick="bkInputsGo(\'' + f[0] + '\')">Enter it</button> '
              : '') +
            '<button type="button" class="bk-btn" onclick="bkFallbackUse(\'' +
            id +
            '\')">Use ' +
            esc(f[3](f[2])) +
            '</button></span>'
          );
        })
        .join(' ') +
      '</div></div>'
    );
  }
  var SHEETS = {};
  Object.keys(FB).forEach(function (id) {
    FB[id][4].forEach(function (sh) {
      SHEETS[sh] = 1;
    });
  });
  Object.keys(SHEETS).forEach(function (sh) {
    var orig = RENDERERS[sh];
    if (typeof orig !== 'function' || orig.__bkFb) return;
    var w = function () {
      var o = orig.apply(this, arguments);
      try {
        var h = note(bkLoad(), sh);
        if (h) {
          if (o && typeof o.main === 'string') o.main = h + o.main;
          else if (typeof o === 'string') o = h + o;
        }
      } catch (e) {}
      return o;
    };
    w.__bkFb = true;
    w.__bkOriginal = orig.__bkOriginal || orig;
    if (typeof window.bkRegisterRenderer === 'function') window.bkRegisterRenderer(sh, w);
    else RENDERERS[sh] = w;
  });

  /* METHOD SETTINGS FROM THE MODEL'S BASE: bkLoad (src/010) merges every BK_BASE value into a deal in memory, and bkSave drops any value equal to it, so a setting nobody chose reads as the model's. A new
   deal stores all its figures itself; what still comes from the base are these method settings. Listed with their status; nothing changes. key: [label, applies(s), what it decides] */
  var METHOD = {
    hurdleBasis: [
      'Waterfall hurdles measured on',
      function (s) {
        return true;
      },
      'whether the LP hurdles are IRR (1) or equity multiple',
      function (v) {
        return Number(v) === 1 ? 'IRR' : 'Equity multiple';
      }
    ],
    hurdleBoth: [
      'Waterfall hurdles: which must be met',
      function (s) {
        return true;
      },
      'whether IRR and multiple hurdles must both be met',
      String
    ],
    sponsorFeeIncome: [
      'Sponsor fees in sponsor income',
      function (s) {
        return true;
      },
      "whether the GP's fees count in its returns",
      String
    ],
    debtIndexName: [
      'Floating-rate index',
      function (s) {
        return String(s.debtRateType || '') === 'Floating';
      },
      'the index the floating rate is quoted over',
      String
    ],
    refiAtStab: [
      'Refinance at stabilization',
      dev,
      'whether the development takes out the construction loan at stabilization',
      function (v) {
        return Number(v) ? 'Yes' : 'No';
      }
    ],
    devBudgetMode: ['Development budget mode', dev, 'how the development budget is built', String],
    hardCurveMethod: ['Hard-cost draw curve', dev, 'when hard costs are drawn', String],
    hardCurveSteepness: ['Hard-cost curve steepness', dev, 'how front- or back-loaded the hard-cost draws are', String],
    softPreMethod: ['Soft costs before construction', dev, 'when pre-construction soft costs are drawn', String],
    softConMethod: ['Soft costs during construction', dev, 'when construction soft costs are drawn', String],
    softConSteepness: [
      'Construction soft-cost curve steepness',
      dev,
      'how front- or back-loaded those draws are',
      String
    ],
    softLeaseMethod: ['Soft costs during lease-up', dev, 'when lease-up soft costs are drawn', String],
    devHurdleBasis: [
      'Development hurdles measured on',
      dev,
      'whether the waterfall hurdles run on the whole deal',
      String
    ],
    sponsorDevFeeIncome: [
      'Developer fee in sponsor income',
      dev,
      "whether the developer fee counts in the GP's returns",
      String
    ]
  };
  window.BK_METHOD_DEFAULTS = METHOD;
  function rawRecord() {
    return safe(function () {
      return JSON.parse(localStorage.getItem(BK_STORE) || '{}') || {};
    }, {});
  }
  window.bkMethodDefaultStatus = function (k, s) {
    s = s || bkLoad();
    var M = METHOD[k];
    if (!M) return null;
    var raw = rawRecord(),
      stored = Object.prototype.hasOwnProperty.call(raw, k),
      conf = !!(s._defaultsConfirmed && s._defaultsConfirmed[k]),
      base = typeof BK_BASE !== 'undefined' ? BK_BASE[k] : undefined;
    var own = conf || (stored && raw[k] !== base);
    return {
      key: k,
      label: M[0],
      value: M[3](s[k]),
      applies: !!safe(function () {
        return M[1](s);
      }, false),
      state: own ? 'confirmed' : 'unconfirmed',
      source: conf ? 'Confirmed by you' : own ? 'Set on this deal' : "Model's base setting, not chosen",
      where: M[2]
    };
  };
  /* ---- the inventory ---- */
  function row(cat, label, value, state, source, where, act) {
    return { cat: cat, label: label, value: value, state: state, source: source, where: where, act: act || '' };
  }
  window.bkMethodDefaultConfirm = function (k) {
    var s = bkLoad();
    if (!METHOD[k]) return;
    s._defaultsConfirmed = Object.assign({}, s._defaultsConfirmed || {});
    s._defaultsConfirmed[k] = true;
    bkSave(s);
    if (typeof showSheet === 'function') showSheet(currentSheet);
  };
  window.bkAssumptionInventory = function (s) {
    s = s || bkLoad();
    var out = [];
    if (window.BK_MODEL_DEFAULTS && typeof window.bkModelDefaultStatus === 'function')
      Object.keys(window.BK_MODEL_DEFAULTS).forEach(function (k) {
        var t = window.bkModelDefaultStatus(k, s);
        out.push(
          row(
            'Terms the deal was created with',
            t.group + ': ' + t.label,
            window.bkModelDefaultFmt(k, t.value),
            t.applies ? t.state : 'not in use',
            t.source,
            t.where,
            "bkModelDefaultConfirm('" + k + "')"
          )
        );
      });
    if (window.BK_TAX_RATES && typeof window.bkTaxRateStatus === 'function')
      Object.keys(window.BK_TAX_RATES).forEach(function (k) {
        var t = window.bkTaxRateStatus(k, s);
        out.push(
          row(
            'Tax assumptions',
            t.label,
            pct(t.value),
            t.state === 'provisional' ? 'unconfirmed' : t.state,
            t.source,
            'the after-tax figures',
            "bkTaxRateConfirm('" + k + "')"
          )
        );
      });
    if (window.BK_ROLLOVER_DEFAULTS && typeof window.bkRolloverStatus === 'function') {
      var ap = safe(function () {
        return window.bkRolloverApplies(s);
      }, false);
      Object.keys(window.BK_ROLLOVER_DEFAULTS).forEach(function (k) {
        var t = window.bkRolloverStatus(k, s);
        out.push(
          row(
            'Lease rollover',
            t.label,
            String(t.value),
            ap ? (t.state === 'provisional' ? 'unconfirmed' : t.state) : 'not in use',
            t.source,
            'commercial leases on expiry',
            "bkRolloverConfirm('" + k + "')"
          )
        );
      });
    }
    if (typeof window.bkCovDY === 'function') {
      var c = window.bkCovDY(s);
      out.push(
        row(
          'Covenant',
          'Minimum debt yield',
          c.has ? pct(c.v) : 'none',
          c.savedDefault ? 'unconfirmed' : c.has ? 'confirmed' : 'none entered',
          c.savedDefault ? "Model's old default (saved earlier)" : c.has ? 'Entered by you' : 'Blank: no covenant',
          'the covenant tests',
          'bkCovDYConfirm()'
        )
      );
    }
    Object.keys(METHOD).forEach(function (k) {
      var t = window.bkMethodDefaultStatus(k, s);
      out.push(
        row(
          "Method settings from the model's base",
          t.label,
          t.value,
          t.applies ? t.state : 'not in use',
          t.source,
          t.where,
          "bkMethodDefaultConfirm('" + k + "')"
        )
      );
    });
    Object.keys(FB).forEach(function (id) {
      var f = FB[id],
        on = !!safe(function () {
          return f[6](s);
        }, false);
      out.push(
        row(
          'Fallbacks when a field is blank',
          f[1] + ' (' + f[4].join(', ') + ')',
          f[3](f[2]),
          on ? 'unconfirmed' : 'not in use',
          on ? 'Model default, not saved, not confirmed' : 'Not in use: the field has a value',
          f[5],
          "bkFallbackUse('" + id + "')"
        )
      );
    });
    out.push(
      row(
        'Policy defaults',
        'Closing costs on a new acquisition',
        pct(0.02),
        Math.abs(Number(s.closingCostsPct) - 0.02) < 1e-12 ? 'owner policy' : 'confirmed',
        Math.abs(Number(s.closingCostsPct) - 0.02) < 1e-12
          ? 'Owner decision: new acquisitions start at 2%'
          : 'Entered by you',
        'Sources & Uses and equity required'
      )
    );
    return out;
  };
  function page() {
    var s = bkLoad(),
      inv = window.bkAssumptionInventory(s),
      cats = [],
      n = function (st) {
        return inv.filter(function (r) {
          return r.state === st;
        }).length;
      };
    inv.forEach(function (r) {
      if (cats.indexOf(r.cat) < 0) cats.push(r.cat);
    });
    var chip = function (st) {
      var c = st === 'unconfirmed' ? 'warn' : st === 'not in use' || st === 'none entered' ? 'na' : 'ok';
      return '<span class="status-chip ' + c + '">' + esc(st.charAt(0).toUpperCase() + st.slice(1)) + '</span>';
    };
    var h =
      '<p>Every default the model supplies, in one list: its value, whether it is confirmed, and where it is used. A populated field is not necessarily an approved assumption. <b>' +
      n('unconfirmed') +
      ' unconfirmed</b>, ' +
      inv.filter(function (r) {
        return /confirmed|entered|owner/.test(r.state) && r.state !== 'unconfirmed';
      }).length +
      ' confirmed or entered, ' +
      (n('not in use') + n('none entered')) +
      ' not in use on this deal.</p>';
    cats.forEach(function (c) {
      h +=
        '<div class="tbl-wrap" style="margin-top:14px"><table class="fin bk-inv"><caption>' +
        esc(c) +
        '</caption><thead><tr><th class="rowlabel-h">Assumption</th><th>Value</th><th>Status</th><th>Source</th><th>Used for</th><th></th></tr></thead><tbody>' +
        inv
          .filter(function (r) {
            return r.cat === c;
          })
          .map(function (r) {
            return (
              '<tr data-bk-inv="' +
              esc(r.state) +
              '"><td class="rowlabel" data-bk-align="text">' +
              esc(r.label) +
              '</td><td class="v">' +
              esc(r.value) +
              '</td><td data-bk-align="text">' +
              chip(r.state) +
              '</td><td data-bk-align="text">' +
              esc(r.source) +
              '</td><td data-bk-align="text">' +
              esc(r.where) +
              '</td><td data-bk-align="text">' +
              (r.state === 'unconfirmed' && r.act
                ? '<button type="button" class="bk-btn" onclick="' + r.act + '">Confirm</button>'
                : '') +
              '</td></tr>'
            );
          })
          .join('') +
        '</tbody></table></div>';
    });
    return {
      title: 'Assumptions Inventory',
      crumbs: 'Model & Data',
      desc: 'Every default the model supplies: its value, whether it is confirmed, and where it is used.',
      meta: { Unconfirmed: String(n('unconfirmed')), Total: String(inv.length) },
      sidebar: '',
      main: h
    };
  }
  if (typeof window.bkRegisterRenderer === 'function') window.bkRegisterRenderer('Assumptions Inventory', page);
  else RENDERERS['Assumptions Inventory'] = page;
})();
