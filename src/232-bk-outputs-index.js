/* OUTPUT DIRECTORY. One page listing the model's outputs by what they answer: operating performance, valuation, financing, returns, tax, development and investor reporting. It is an index, not a new set of pages:
   every entry opens the page or report where it already lives (showSheet), nothing is moved, and only the outputs this deal's analysis produces are listed (the same rules the menus use: bkNavVisible and the tab and
   group conditions in src/194). The words people ask with are kept with each entry, so the search box and Ask the guide can send a question to the output that answers it. Nothing is calculated or written here. */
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
  /* purpose -> [sheet, what it answers, the phrases people ask with (comma-separated)] */
  var OUT = [
    {
      id: 'operating',
      label: 'Operating performance',
      q: 'What does the property earn?',
      items: [
        [
          'Property CF',
          'Year-by-year income, expenses, NOI and cash flow before debt.',
          'noi, net operating income, cash flow, operating statement, pro forma, income and expenses'
        ],
        [
          'Operating Underwrite',
          'Year-one operating underwrite: income, vacancy, expenses and NOI line by line.',
          'year one underwrite, t-12, operating budget, expense ratio'
        ],
        [
          'Cash Flow Report',
          'The annual cash flow report to send: property cash flow through debt to cash to equity.',
          'cash flow report, annual cash flow, levered cash flow, unlevered cash flow'
        ],
        [
          'Budget vs Actual',
          'Actual results against the budget, by month, with variances.',
          'actuals, variance, budget vs actual, reforecast'
        ],
        [
          'Rent Roll Report',
          'The rent roll as a report: units, tenants, rents and lease dates.',
          'rent roll, unit mix, rent roll report'
        ],
        [
          'Lease Schedule',
          'Tenant-by-tenant rent over the hold for commercial leases.',
          'lease schedule, tenant schedule, rent by tenant'
        ],
        [
          'Lease Audit Report',
          "Each commercial lease's terms, rollover assumptions, rent and recoveries.",
          'lease audit, lease terms, rollover terms, recoveries'
        ]
      ]
    },
    {
      id: 'valuation',
      label: 'Valuation',
      q: 'What is it worth?',
      items: [
        [
          'Property Valuation',
          'Value by direct capitalization, discounted cash flow and comparables.',
          'value, valuation, appraisal, direct cap, dcf, comparables, what is it worth'
        ],
        [
          'Valuation Report',
          'Return summary: value, returns and the exit, on one page.',
          'return summary, valuation summary, exit value'
        ],
        ['Property Valuation Report', 'The property value report to send.', 'property value report, appraisal report'],
        [
          'Present Value Report',
          'Present value of the cash flows at the discount rate, year by year.',
          'present value, npv, discount rate'
        ],
        [
          'Hold vs Sell',
          'Whether to keep the asset or sell it, year by year.',
          'hold or sell, keep or sell, when to sell, exit timing'
        ],
        ['Business Valuation', 'Value of the operating business.', 'business value, ebitda multiple']
      ]
    },
    {
      id: 'financing',
      label: 'Financing',
      q: 'Can we finance it, and is the loan safe?',
      items: [
        [
          'Sources & Uses',
          'Where the money comes from and where it goes at closing.',
          'sources and uses, capital stack, equity required, closing funds'
        ],
        ['Sources and Uses Report', 'The sources and uses report to send.', 'sources and uses report'],
        [
          'Debt',
          'Loan size, rate, payment, Lender DSCR, LTV and debt yield.',
          'loan, dscr, ltv, debt yield, debt service coverage, loan payment, interest rate'
        ],
        [
          'Debt Schedule',
          'The loan balance, interest and principal, period by period, and the payoff.',
          'amortization schedule, loan balance, payoff, principal and interest'
        ],
        [
          'Covenant Monitor',
          'Lender DSCR and debt-yield covenants tested over the hold.',
          'covenants, covenant test, cash sweep'
        ],
        [
          'Refinancing',
          'A refinance at maturity: proceeds, new loan and what it does to returns.',
          'refinance, refi, cash out refinance, loan maturity'
        ],
        ['Refinance Report', 'The refinance report to send.', 'refinance report, refi report'],
        ['Financing Compare', 'Loan options side by side.', 'compare loans, loan options, financing options'],
        [
          'Debt Capacity',
          'The largest loan the deal supports under house policy.',
          'debt capacity, max loan, loan sizing'
        ]
      ]
    },
    {
      id: 'returns',
      label: 'Returns',
      q: 'What do the investors earn?',
      items: [
        [
          'Returns',
          'Levered IRR, multiple, cash-on-cash and returns by exit year.',
          'irr, levered irr, equity multiple, moic, cash on cash, returns'
        ],
        [
          'Sensitivity',
          'How the returns move with rent growth, vacancy, exit cap and the other key assumptions.',
          'sensitivity, what if, scenarios, stress test'
        ],
        [
          'Deal Optimizer',
          'The price, leverage and hold that best meet the targets.',
          'optimize, optimizer, best price, target return'
        ],
        [
          'Reverse Solve',
          'The price or assumption that hits a target return.',
          'reverse solve, max price, break even, target irr'
        ],
        [
          'Probability-Weighted',
          'Returns weighted across Base, Upside and Downside.',
          'probability weighted, downside case, upside case'
        ]
      ]
    },
    {
      id: 'tax',
      label: 'Tax',
      q: 'What is left after tax?',
      items: [
        [
          'After-Tax',
          'After-tax cash flow, the tax at sale and after-tax returns.',
          'after tax, after-tax return, tax on sale, depreciation recapture, capital gains'
        ],
        ['After-Tax Report', 'The after-tax report to send.', 'after tax report, tax report'],
        [
          'Depreciation',
          'The depreciation schedule, land allocation and cost segregation.',
          'depreciation, land allocation, cost segregation, depreciable basis, macrs'
        ]
      ]
    },
    {
      id: 'development',
      label: 'Development',
      q: 'What does it cost to build, and when?',
      items: [
        [
          'Development',
          'The development budget: land, hard and soft costs, contingency and financing.',
          'development budget, construction cost, hard costs, soft costs'
        ],
        ['Dev Schedule', 'The construction and lease-up schedule.', 'construction schedule, timeline, gantt'],
        ['Dev Lease-Up', 'Lease-up to stabilization.', 'lease up, absorption, stabilization'],
        [
          'Dev Draws',
          'Monthly draws on equity and the construction loan.',
          'draws, draw schedule, construction loan funding'
        ],
        ['Residual Land', 'What the land is worth given the project.', 'residual land value, land price']
      ]
    },
    {
      id: 'investor',
      label: 'Investor reporting',
      q: 'What do we send to investors and the committee?',
      items: [
        [
          'Equity Waterfall',
          'How cash is split between LP and GP: preferred return, catch-up and promote.',
          'waterfall, promote, preferred return, lp gp split, catch up'
        ],
        ['Waterfall Report', 'The waterfall report to send.', 'waterfall report, distribution report'],
        [
          'Investors',
          "Each investor's commitments, contributions, distributions and returns.",
          'investors, investor returns, capital account, contributions, distributions'
        ],
        ['IC Memo', 'The investment committee memo.', 'ic memo, investment memo, committee memo'],
        [
          'Deal Review',
          'Send the deal for approval; comments and the approval history.',
          'approval, committee review, sign off'
        ],
        ['Business Report', 'The operating-business report to send.', 'business report']
      ]
    },
    {
      id: 'portfolio',
      label: 'Portfolio',
      q: 'How do the deals add up?',
      items: [
        [
          'Portfolio Analysis',
          'Every saved deal together: combined cash flow, IRR on the combined flows, and exposure.',
          'portfolio, all deals, combined irr, portfolio returns'
        ],
        ['Portfolio Report', 'The portfolio report to send.', 'portfolio report']
      ]
    }
  ];
  window.BK_OUTPUTS = OUT;
  var HOSTS =
    typeof window.bkNavHostOf === 'function'
      ? window.bkNavHostOf
      : function (n) {
          return n;
        };
  /* is this output part of this deal's analysis: drawn here, and shown by the menus' own rules */
  var LEASE_ONLY = {
    'Lease Schedule': 1,
    'Lease Audit Report': 1
  }; /* tenant-by-tenant commercial lease reports: empty without commercial leases, so not listed then */
  function hasLeases(s) {
    return (
      safe(function () {
        return window.bkLeaseOn(s);
      }, false) ||
      (Array.isArray(s.rentRoll) &&
        s.rentRoll.some(function (u) {
          return u && u.tenantType === 'Commercial';
        }))
    );
  }
  function shown(sheet) {
    if (!RENDERERS[sheet]) return false;
    var host = safe(function () {
        return window.bkNavHostOf(sheet);
      }, sheet),
      s = bkLoad() || {};
    if (LEASE_ONLY[sheet] && !hasLeases(s)) return false;
    /* the menus' own rule, exactly: a page they would rename for this analysis (Valuation Report becomes the property value report when there are no returns) is not listed under its old name, so nothing appears twice */
    if (typeof window.bkNavVisible === 'function') {
      var v = safe(
        function () {
          return window.bkNavVisible({ sheets: [host] });
        },
        [host]
      );
      if (!v.length) return false;
      if (sheet === host && v[0] !== host) return false;
    } /* the renamed page itself is dropped; the page it is renamed to, and its views, stay */
    var nav = window.BK_NAV || [],
      tab = null,
      grp = null;
    nav.forEach(function (t) {
      t.groups.forEach(function (g) {
        if (g.sheets.indexOf(host) > -1) {
          tab = t;
          grp = g;
        }
      });
    });
    if (tab && tab.cond) {
      if (/^eng:/.test(tab.cond) && typeof window.bkNavEngineShown === 'function' && !window.bkNavEngineShown(tab.cond))
        return false;
      if (
        tab.cond === 'business' &&
        !safe(function () {
          return (
            (!!window.bkBizInputs && !!window.bkBizInputs()) ||
            (typeof window.bkNavEngineShown === 'function' && window.bkNavEngineShown('eng:business'))
          );
        }, false)
      )
        return false;
    } /* as the menus: a business analysis shows its tab before a model is loaded */
    if (grp && grp.cond === 'development' && !/develop/i.test(String((bkLoad() || {}).dealType || ''))) return false;
    return true;
  }
  window.bkOutputShown = shown; /* the directory's rule, shared with the full property report (src/195) so the two never disagree */
  function label(sheet) {
    return (
      safe(function () {
        return window.bkNavLabel(sheet);
      }, sheet) || sheet
    );
  }
  /* the directory for the open deal: purposes with the outputs that apply */
  window.bkOutputsIndex = function () {
    return OUT.map(function (g) {
      return {
        id: g.id,
        label: g.label,
        q: g.q,
        items: g.items
          .filter(function (it) {
            return shown(it[0]);
          })
          .map(function (it) {
            return { sheet: it[0], label: label(it[0]), answers: it[1], words: it[2], purpose: g.label };
          })
      };
    }).filter(function (g) {
      return g.items.length;
    });
  };
  /* the words for one output (for the search box and Ask the guide) */
  window.bkOutputWords = function (sheet) {
    var w = '';
    OUT.forEach(function (g) {
      g.items.forEach(function (it) {
        if (it[0] === sheet) w = it[2];
      });
    });
    return w;
  };
  window.bkOutputAnswers = function (sheet) {
    var a = '';
    OUT.forEach(function (g) {
      g.items.forEach(function (it) {
        if (it[0] === sheet) a = it[1];
      });
    });
    return a;
  };
  window.bkOutputGo = function (sheet) {
    if (typeof showSheet === 'function') showSheet(sheet);
    try {
      window.scrollTo(0, 0);
    } catch (e) {}
  };

  /* PACKAGES: the directory opens on the job, not the catalogue. Each package is the set of reports one audience is sent, in the order they are sent, drawn from the same entries below (nothing is a separate copy);
   "Compile this package" builds exactly that set with the report pack (src/195, scope pkg:<id>). A report that does not apply to this deal is left out of its package, as it is left out of the list. Internal review is for
   working, not sending, so it has no compile button. */
  var PKG = [
    {
      id: 'investor',
      label: 'Investor',
      q: 'What an investor is sent: how the property performs, what it returns and how the cash is split.',
      compile: true,
      sheets: [
        'Cash Flow Report',
        'Sources and Uses Report',
        'Valuation Report',
        'After-Tax Report',
        'Waterfall Report',
        'Investors'
      ]
    },
    {
      id: 'lender',
      label: 'Lender',
      q: 'What a lender asks for: the loan, how safely it is covered, and what secures it.',
      compile: true,
      sheets: [
        'Cash Flow Report',
        'Debt',
        'Debt Schedule',
        'Covenant Monitor',
        'Sources and Uses Report',
        'Property Valuation Report',
        'Rent Roll Report'
      ]
    },
    {
      id: 'committee',
      label: 'Investment committee',
      q: 'What the committee reads: the case for the deal, its value and returns, and how it holds up.',
      compile: true,
      sheets: [
        'IC Memo',
        'Valuation Report',
        'Returns',
        'Sensitivity',
        'Probability-Weighted',
        'Sources and Uses Report'
      ]
    },
    {
      id: 'internal',
      label: 'Internal review',
      q: 'For working the deal: the operating statements and the tools that test the price.',
      compile: false,
      sheets: [
        'Property CF',
        'Operating Underwrite',
        'Budget vs Actual',
        'Rent Roll Report',
        'Debt Capacity',
        'Reverse Solve',
        'Deal Optimizer'
      ]
    }
  ];
  window.BK_OUTPUT_PACKAGES = PKG;
  function pkgItems(p) {
    return p.sheets.filter(shown).map(function (sh) {
      return { sheet: sh, label: label(sh), answers: window.bkOutputAnswers(sh) };
    });
  }
  window.bkOutputPackages = function () {
    return PKG.map(function (p) {
      return { id: p.id, label: p.label, q: p.q, compile: p.compile, items: pkgItems(p) };
    }).filter(function (p) {
      return p.items.length > 1;
    });
  };
  window.bkOutputPackage = function (id) {
    var p = window.bkOutputPackages().filter(function (x) {
      return x.id === id;
    })[0];
    return p
      ? {
          id: p.id,
          label: p.label,
          sheets: p.items.map(function (i) {
            return i.sheet;
          })
        }
      : null;
  };
  var tab = null; /* the open tab: a package id, or 'all'; the first package the first time */
  window.bkOxPick = function (id) {
    tab = id;
    if (typeof showSheet === 'function') showSheet('Outputs Index');
  };
  window.bkOutputRowKey = function (e, sheet) {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      window.bkOutputGo(sheet);
    }
  };
  function row(it, n) {
    var q = esc(it.sheet).replace(/'/g, "\\'");
    return (
      '<div class="bk-ox-i" data-bk-out="' +
      esc(it.sheet) +
      '" role="link" tabindex="0" aria-label="Open ' +
      esc(it.label) +
      '" onclick="bkOutputGo(\'' +
      q +
      '\')" onkeydown="bkOutputRowKey(event,\'' +
      q +
      '\')">' +
      (n ? '<span class="bk-ox-n">' + n + '</span>' : '') +
      '<div><b>' +
      esc(it.label) +
      '</b><small>' +
      esc(it.answers) +
      '</small></div><span class="bk-ox-go" aria-hidden="true">&#8250;</span></div>'
    );
  }
  function page() {
    var ix = window.bkOutputsIndex(),
      n = ix.reduce(function (t, g) {
        return t + g.items.length;
      }, 0),
      pk = window.bkOutputPackages();
    if (
      tab !== 'all' &&
      !pk.some(function (p) {
        return p.id === tab;
      })
    )
      tab = pk.length ? pk[0].id : 'all';
    var s = bkLoad() || {},
      an = safe(function () {
        return window.BKReg.of(s);
      }, null),
      dev = /develop/i.test(String(s.dealType || '')),
      kind = an && an.name ? an.name : dev ? 'Development' : 'Acquisition';
    var scope = dev
      ? 'This is a development deal: its construction and lease-up outputs are listed under Development.'
      : 'Development outputs (budget, schedule, lease-up, draws, residual land) apply to development deals and are not listed for this one.';
    var tabs = pk
      .map(function (p) {
        return { id: p.id, label: p.label };
      })
      .concat([{ id: 'all', label: 'All reports' }]);
    var h =
      '<div class="bk-ox"><div class="bk-ox-tabs" role="tablist">' +
      tabs
        .map(function (t) {
          return (
            '<a href="#" role="tab" aria-selected="' +
            (t.id === tab) +
            '" class="' +
            (t.id === tab ? 'on' : '') +
            '" onclick="bkOxPick(\'' +
            t.id +
            '\');return false">' +
            esc(t.label) +
            '</a>'
          );
        })
        .join('') +
      '</div>';
    var P = pk.filter(function (p) {
      return p.id === tab;
    })[0];
    if (P) {
      h +=
        '<div class="bk-ox-hd"><p class="bk-ox-lead">' +
        esc(P.q) +
        '</p>' +
        (P.compile
          ? '<button type="button" class="bk-btn pri bk-ox-compile" onclick="bkPackOpen(\'pkg:' +
            P.id +
            '\')">Compile this package &middot; ' +
            P.items.length +
            ' reports</button>'
          : '') +
        '</div>';
      h +=
        P.items
          .map(function (it, i) {
            return row(it, i + 1);
          })
          .join('') +
        '<p class="bk-ox-ft">A row opens that report. Every other output this deal produces is under All reports.</p>';
    } else {
      h +=
        '<div class="bk-ox-hd"><p class="bk-ox-lead">Every output this deal produces, by the question it answers. Each opens where it already lives; nothing here is a separate copy. <b>' +
        esc(kind) +
        '</b>: ' +
        n +
        ' outputs apply. ' +
        esc(scope) +
        '</p><button type="button" class="bk-btn pri bk-ox-compile" onclick="bkPackOpen(\'full\')">Compile full property report</button></div>';
      h +=
        '<div class="bk-ox-jump">' +
        ix
          .map(function (g) {
            return (
              '<a href="#ox-' +
              g.id +
              '" onclick="document.getElementById(\'ox-' +
              g.id +
              '\').scrollIntoView();return false">' +
              esc(g.label) +
              '</a>'
            );
          })
          .join('') +
        '</div>';
      ix.forEach(function (g) {
        h +=
          '<section class="bk-ox-g" id="ox-' +
          g.id +
          '"><h3>' +
          esc(g.label) +
          ' <small>' +
          esc(g.q) +
          '</small></h3>' +
          g.items
            .map(function (it) {
              return row(it, 0);
            })
            .join('') +
          '</section>';
      });
    }
    return {
      title: 'Output directory',
      crumbs: 'Reports',
      desc: 'Choose the job and get the reports for it, or see every output this deal produces.',
      meta: {},
      sidebar: '',
      main: h + '</div>'
    };
  }
  if (typeof window.bkRegisterRenderer === 'function') window.bkRegisterRenderer('Outputs Index', page);
  else RENDERERS['Outputs Index'] = page;
})();
