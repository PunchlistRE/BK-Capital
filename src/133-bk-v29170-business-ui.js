/* V29.17.0 - OPERATING BUSINESS sheets and Model Checks rules. Presentation and rules only; the numbers come from bkBizModel() / bkBizPlace(). */
(function () {
  'use strict';
  if (typeof RENDERERS === 'undefined' || typeof window.bkBizModel !== 'function') return;
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function $(v) {
    var x = Number(v);
    if (!isFinite(x)) return 'n/a';
    var b = Math.abs(x).toLocaleString('en-US', { maximumFractionDigits: 0 });
    return x < 0 ? '($' + b + ')' : '$' + b;
  }
  function P(v, d) {
    return v == null || !isFinite(v) ? 'n/a' : (v * 100).toFixed(d == null ? 1 : d) + '%';
  }
  function X(v) {
    return v == null || !isFinite(v) ? 'n/a' : v.toFixed(2) + 'x';
  }
  function N(v, d) {
    return isFinite(v) ? Number(v).toLocaleString('en-US', { maximumFractionDigits: d == null ? 1 : d }) : 'n/a';
  }
  function chip(cls, t) {
    return '<span class="status-chip ' + (cls || '') + '">' + t + '</span>';
  }
  function tbl(cap, head, body, extra) {
    return (
      '<div class="tbl-wrap" style="margin-top:16px"><table class="fin"><caption>' +
      cap +
      '</caption>' +
      (head ? '<thead><tr>' + head + '</tr></thead>' : '') +
      '<tbody>' +
      body +
      '</tbody></table></div>' +
      (extra || '')
    );
  }
  function th(a) {
    return a
      .map(function (h, i) {
        return i === 0 ? '<th class="rowlabel-h">' + h + '</th>' : '<th>' + h + '</th>';
      })
      .join('');
  }
  function note(t, warn) {
    return (
      '<div class="note-flag" style="margin-top:12px"><span>' +
      (warn ? '&#9888;' : '&#9432;') +
      '</span><div>' +
      t +
      '</div></div>'
    );
  }
  /* editable cell: fmt 'pct' (shown and entered as %), 'usd', 'num', 'text' */
  function ed(path, val, fmt, w) {
    var shown =
      fmt === 'pct'
        ? (Number(val) * 100).toFixed(2).replace(/\.?0+$/, '')
        : fmt === 'usd'
          ? Number(val || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })
          : fmt === 'text'
            ? esc(val)
            : val == null
              ? ''
              : val;
    var conv =
      fmt === 'pct'
        ? '(parseFloat(this.value)||0)/100'
        : fmt === 'text'
          ? 'this.value'
          : "parseFloat(String(this.value).replace(/[$,]/g,''))||0";
    return (
      '<input type="text" value="' +
      shown +
      '" style="width:' +
      (w || 84) +
      'px;text-align:left" onchange="bkBizSet(\'' +
      path +
      "'," +
      conv +
      ')">' +
      (fmt === 'pct' ? '<span style="font-size:11px"> %</span>' : '')
    );
  }
  function sel(path, opts, cur, num) {
    return (
      '<select onchange="bkBizSet(\'' +
      path +
      "'," +
      (num ? 'parseFloat(this.value)' : 'this.value') +
      ')">' +
      opts
        .map(function (o) {
          return (
            '<option value="' +
            o[0] +
            '"' +
            (String(o[0]) === String(cur) ? ' selected' : '') +
            '>' +
            o[1] +
            '</option>'
          );
        })
        .join('') +
      '</select>'
    );
  }
  function side(rows, name) {
    return typeof sidebarShell === 'function'
      ? sidebarShell(
          '<div class="card"><div class="card-head">' +
            name +
            '</div><div class="metric-list">' +
            rows
              .map(function (r) {
                return (
                  '<div class="metric-row"><span class="k">' + r[0] + '</span><span class="v">' + r[1] + '</span></div>'
                );
              })
              .join('') +
            '</div></div>' +
            (typeof colorKeyCard === 'function' ? colorKeyCard() : '')
        )
      : '';
  }
  function register(name, fn) {
    var g = function () {
      if (
        typeof window.bkHasActiveDeal === 'function' &&
        !window.bkHasActiveDeal() &&
        typeof window.bkEmptyState === 'function'
      )
        return window.bkEmptyState(name);
      return fn.apply(this, arguments);
    };
    if (typeof window.bkRegisterRenderer === 'function') window.bkRegisterRenderer(name, g);
    else RENDERERS[name] = g;
  }
  function intro(name, desc) {
    return {
      title: name,
      crumbs: 'Operating Business',
      desc: desc,
      meta: { Property: bkLoad().name, Business: 'not loaded' },
      sidebar: '',
      main:
        '<div class="note-flag"><span>&#9432;</span><div><b>No operating business on this deal.</b> Add the business that runs in, or alongside, this property to value it, to see what the owner’s business is worth with and without the real estate, and to compare selling the business, selling the place of business, selling both, or holding both.' +
        '<div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="status-chip pass" onclick="bkBizSeedPunchlist()">LOAD THE PUNCHLIST REAL ESTATE MODEL</button><button type="button" class="status-chip" onclick="bkBizStartBlank()">START A BLANK BUSINESS</button></div></div></div>'
    };
  }

  /* ------------------------------------------------------ Business Model */
  register('Business Model', function () {
    var b = window.bkBizInputs(),
      s = bkLoad();
    if (!b)
      return intro(
        'Business Model',
        'Driver-based operating model: pricing, revenue build, expenses, P&L and break-even.'
      );
    var M = window.bkBizModel(),
      te = M.pnl.tiers,
      Y = M.pnl.years;
    var tiers =
      b.tiers
        .map(function (t, i) {
          var r = te.rows[i];
          return (
            '<tr><td class="rowlabel">' +
            ed('tiers.' + i + '.name', t.name, 'text', 90) +
            '</td><td>' +
            ed('tiers.' + i + '.mix', t.mix, 'pct', 60) +
            '</td><td>' +
            ed('tiers.' + i + '.avgValue', t.avgValue, 'usd', 90) +
            '</td><td>' +
            ed('tiers.' + i + '.coordPct', t.coordPct, 'pct', 60) +
            '</td><td>' +
            ed('tiers.' + i + '.fee', t.fee, 'usd', 70) +
            '</td><td>' +
            $(r.coord) +
            '</td><td>' +
            $(r.revPerJob) +
            '</td><td>' +
            P(r.effFee) +
            '</td></tr>'
          );
        })
        .join('') +
      '<tr class="grandtotal"><td class="rowlabel">Weighted</td><td>' +
      P(te.mixTotal, 0) +
      ' ' +
      (Math.abs(te.mixTotal - 1) < 1e-9 ? chip('pass', 'OK') : chip('fail', 'MUST BE 100%')) +
      '</td><td>' +
      $(te.wValue) +
      '</td><td></td><td></td><td></td><td>' +
      $(te.wRevJob) +
      '</td><td>' +
      P(te.wValue ? te.wRevJob / te.wValue : 0) +
      '</td></tr>';
    var months = ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
      jobs =
        '<tr><td class="rowlabel">Jobs per month</td>' +
        b.relaunchJobs
          .map(function (j, i) {
            return '<td>' + ed('relaunchJobs.' + i, j, 'num', 50) + '</td>';
          })
          .join('') +
        '<td>' +
        N(Y[0].jobs, 0) +
        '</td></tr>';
    var yrs = [2026, 2027, 2028, 2029, 2030],
      gr = [
        ['jobs', 'Jobs growth'],
        ['value', 'Average project value growth'],
        ['opex', 'Fixed opex growth']
      ]
        .map(function (r) {
          return (
            '<tr><td class="rowlabel">' +
            r[1] +
            '</td>' +
            b.growth[r[0]]
              .map(function (v, i) {
                return '<td>' + ed('growth.' + r[0] + '.' + i, v, 'pct', 56) + '</td>';
              })
              .join('') +
            '</tr>'
          );
        })
        .join('');
    var tot = b.opex.reduce(function (a, o) {
      return a + (Number(o.annual) || 0);
    }, 0);
    var ox =
      b.opex
        .map(function (o, i) {
          return (
            '<tr><td class="rowlabel">' +
            ed('opex.' + i + '.name', o.name, 'text', 220) +
            '</td><td>' +
            ed('opex.' + i + '.annual', o.annual, 'usd', 90) +
            '</td><td>' +
            $((Number(o.annual) || 0) / 12) +
            '</td><td>' +
            sel(
              'opex.' + i + '.cls',
              [
                ['Fixed', 'Fixed'],
                ['Semi-variable', 'Semi-variable'],
                ['CapEx / cash', 'CapEx / cash (below EBITDA)'],
                ['Editable', 'Editable']
              ],
              o.cls
            ) +
            '</td></tr>'
          );
        })
        .join('') +
      '<tr class="grandtotal"><td class="rowlabel">Total</td><td>' +
      $(tot) +
      '</td><td>' +
      $(tot / 12) +
      '</td><td></td></tr>';
    var cols = Y.map(function (y) {
      return '<th>' + y.label + '</th>';
    }).join('');
    var row = function (label, f, cls) {
      return (
        '<tr' +
        (cls ? ' class="' + cls + '"' : '') +
        '><td class="rowlabel">' +
        label +
        '</td>' +
        Y.map(function (y) {
          return '<td>' + f(y) + '</td>';
        }).join('') +
        '</tr>'
      );
    };
    var pnl =
      row('Jobs', function (y) {
        return N(y.jobs, 1);
      }) +
      row('Average project value', function (y) {
        return $(y.value);
      }) +
      row('Gross project value coordinated', function (y) {
        return $(y.gpv);
      }) +
      row('Punchlist revenue per job', function (y) {
        return $(y.revJob);
      }) +
      row(
        'Total revenue',
        function (y) {
          return $(y.revenue);
        },
        'subtotal'
      ) +
      row('Operating expenses', function (y) {
        return $(-y.opex);
      }) +
      row(
        'Owner-benefit earnings (before owner pay)',
        function (y) {
          return $(y.ebitda);
        },
        'grandtotal'
      ) +
      row('Margin', function (y) {
        return P(y.margin);
      }) +
      row('FF&E / capital spend', function (y) {
        return $(-y.ffe);
      }) +
      row(
        'Cash earnings before tax',
        function (y) {
          return $(y.cashBT);
        },
        'grandtotal'
      );
    var be = M.pnl.breakEven;
    return {
      title: 'Business Model',
      crumbs: 'Operating Business',
      desc: 'Driver-based operating model: pricing, revenue build, expenses, P&L and break-even.',
      meta: {
        Property: s.name,
        Business: b.name,
        '2026 revenue': $(Y[1].revenue),
        'Break-even jobs / mo': N(be.jobsMonth, 2)
      },
      main:
        tbl(
          'Pricing and Revenue Drivers - by Project Size Tier',
          th([
            'Tier',
            'Job mix',
            'Avg project value',
            'Coordination %',
            'Engagement fee',
            'Coordination rev / job',
            'Total rev / job',
            'Effective fee %'
          ]),
          tiers
        ) +
        tbl('Relaunch Volume - Jul to Dec 2025', th(['Month'].concat(months).concat(['H2 total'])), jobs) +
        tbl('Annual Growth Assumptions', th(['Driver'].concat(yrs.map(String))), gr) +
        tbl(
          'Day-1 Operating Expense Run-Rate',
          th(['Expense', 'Annual', 'Monthly', 'Classification']),
          ox,
          '<div style="margin-top:10px;display:flex;gap:8px"><button type="button" class="status-chip" onclick="bkBizSet(\'opex.' +
            b.opex.length +
            '\',{name:\'New expense\',annual:0,cls:\'Fixed\'})">+ ADD EXPENSE</button><button type="button" class="status-chip" onclick="if(confirm(\'Remove the operating business from this deal?\'))bkBizClear()">REMOVE BUSINESS</button></div>'
        ) +
        tbl(
          'Profit and Loss',
          th(
            ['$ unless noted'].concat(
              Y.map(function (y) {
                return y.label;
              })
            )
          ),
          pnl
        ) +
        tbl(
          'Break-Even',
          null,
          '<tr><td class="rowlabel">Day-1 annual operating expense (excl. FF&E)</td><td class="v">' +
            $(M.pnl.runRate) +
            '</td></tr><tr><td class="rowlabel">Weighted revenue per job</td><td class="v">' +
            $(te.wRevJob) +
            '</td></tr><tr class="grandtotal"><td class="rowlabel">Break-even jobs per year / per month</td><td class="v">' +
            N(be.jobsYear, 1) +
            ' / ' +
            N(be.jobsMonth, 2) +
            '</td></tr><tr><td class="rowlabel">Break-even gross project value per year</td><td class="v">' +
            $(be.gpv) +
            '</td></tr>'
        ) +
        note(
          '<b>Read the margin carefully.</b> The P&amp;L earnings line is before any pay to the owner, so it is owner-benefit earnings (SDE), not EBITDA. A buyer deducts a market salary for whoever runs the business; the DCF on <b>Business Valuation</b> does that (owner compensation) to reach normalised EBITDA.'
        ),
      sidebar: side(
        [
          ['2026 revenue', $(Y[1].revenue)],
          ['2026 earnings (pre owner pay)', $(Y[1].ebitda)],
          ['Break-even jobs / month', N(be.jobsMonth, 2)],
          ['Enterprise value (DCF)', $(M.dcf.ev)]
        ],
        'Business'
      )
    };
  });

  /* ----------------------------------------------------- Business Valuation */
  register('Business Valuation', function () {
    var b = window.bkBizInputs(),
      s = bkLoad();
    if (!b)
      return intro('Business Valuation', 'Discount rate, three-case DCF, sensitivities and market-multiple valuation.');
    var M = window.bkBizModel(),
      D = M.dcf,
      d = b.dcf,
      r = b.rate,
      V = M.valuation,
      c = d.cases;
    var years = D.rows.map(function (x) {
      return x.year;
    });
    var rate = tbl(
      'Discount Rate Build-Up (cost of equity by build-up, not CAPM)',
      th(['Component', 'Rate']),
      [
        ['rf', 'Risk-free rate (10-year Treasury)'],
        ['erp', 'Equity risk premium'],
        ['size', 'Size premium (micro-cap)'],
        ['specific', 'Company-specific risk premium']
      ]
        .map(function (x) {
          return (
            '<tr><td class="rowlabel">' +
            x[1] +
            '</td><td class="v">' +
            ed('rate.' + x[0], r[x[0]], 'pct', 70) +
            '</td></tr>'
          );
        })
        .join('') +
        '<tr class="subtotal"><td class="rowlabel">Cost of equity</td><td class="v">' +
        P(M.ke) +
        '</td></tr><tr><td class="rowlabel">Debt weight of capital</td><td class="v">' +
        ed('rate.debtWeight', r.debtWeight || 0, 'pct', 70) +
        '</td></tr><tr><td class="rowlabel">Pre-tax cost of debt</td><td class="v">' +
        ed('rate.costDebt', r.costDebt || 0, 'pct', 70) +
        '</td></tr>' +
        '<tr class="grandtotal"><td class="rowlabel">Selected discount rate (WACC, pre-tax)</td><td class="v">' +
        P(M.wacc) +
        '</td></tr>',
      note(
        'Build-up rates for owner-operated micro businesses typically fall between 18% and 30%. Lower the company-specific premium as the business adds management depth, recurring revenue and operating history. A pass-through entity discounts pre-tax cash flow, so no tax shield is applied.'
      )
    );
    var settings = tbl(
      'DCF Settings',
      null,
      '<tr><td class="rowlabel">Selected case</td><td class="v">' +
        sel(
          'dcf.case',
          [
            [1, 'Bear'],
            [2, 'Base'],
            [3, 'Bull']
          ],
          d.case,
          true
        ) +
        '</td></tr>' +
        '<tr><td class="rowlabel">Terminal value method</td><td class="v">' +
        sel(
          'dcf.tvMethod',
          [
            [1, 'Perpetuity growth'],
            [2, 'Exit multiple'],
            [3, 'Average of both']
          ],
          d.tvMethod,
          true
        ) +
        '</td></tr>' +
        '<tr><td class="rowlabel">Discount convention</td><td class="v">' +
        sel(
          'dcf.convention',
          [
            ['mid', 'Mid-year'],
            ['end', 'End of year']
          ],
          d.convention || 'mid'
        ) +
        '</td></tr>' +
        '<tr><td class="rowlabel">Terminal value discounting</td><td class="v">' +
        sel(
          'dcf.tvDiscount',
          [
            ['workbook', 'Workbook: final mid-year factor for every method'],
            ['standard', 'Standard: exit multiple at end of year 5']
          ],
          d.tvDiscount || 'workbook'
        ) +
        '</td></tr>' +
        '<tr><td class="rowlabel">Net debt</td><td class="v">' +
        ed('dcf.netDebt', d.netDebt, 'usd', 90) +
        '</td></tr><tr><td class="rowlabel">Owner compensation escalation</td><td class="v">' +
        ed('dcf.ownerCompEsc', d.ownerCompEsc, 'pct', 60) +
        '</td></tr>'
    );
    var caseRows = ['bear', 'base', 'bull']
      .map(function (k, ci) {
        var x = c[k],
          yrs5 = function (key, f) {
            return x[key]
              .map(function (v, i) {
                return '<td>' + ed('dcf.cases.' + k + '.' + key + '.' + i, v, f, 52) + '</td>';
              })
              .join('');
          };
        return (
          '<tr class="subtotal"><td class="rowlabel" colspan="6">' +
          k.toUpperCase() +
          ' CASE' +
          (k === 'base' ? ' (discount rate links to the build-up above)' : '') +
          '</td></tr>' +
          '<tr><td class="rowlabel">Revenue vs. P&amp;L model</td>' +
          yrs5('rev', 'pct') +
          '</tr><tr><td class="rowlabel">CapEx (% of revenue)</td>' +
          yrs5('capex', 'pct') +
          '</tr><tr><td class="rowlabel">&Delta; NWC (% of &Delta; revenue)</td>' +
          yrs5('nwc', 'pct') +
          '</tr>' +
          '<tr><td class="rowlabel">Owner / manager comp, year 1 &middot; discount rate &middot; terminal growth &middot; exit multiple</td><td>' +
          ed('dcf.cases.' + k + '.comp', x.comp, 'usd', 80) +
          '</td><td>' +
          (k === 'base' ? P(M.wacc) : ed('dcf.cases.' + k + '.rate', x.rate, 'pct', 56)) +
          '</td><td>' +
          ed('dcf.cases.' + k + '.g', x.g, 'pct', 56) +
          '</td><td>' +
          ed('dcf.cases.' + k + '.mult', x.mult, 'num', 50) +
          '</td><td></td></tr>'
        );
      })
      .join('');
    var cases = tbl('Case Assumptions', th(['Assumption'].concat(years.map(String))), caseRows);
    var r5 = function (label, f, cls) {
      return (
        '<tr' +
        (cls ? ' class="' + cls + '"' : '') +
        '><td class="rowlabel">' +
        label +
        '</td>' +
        D.rows
          .map(function (x) {
            return '<td>' + f(x) + '</td>';
          })
          .join('') +
        '</tr>'
      );
    };
    var proj =
      r5('Revenue', function (x) {
        return $(x.revenue);
      }) +
      r5('Operating expenses', function (x) {
        return $(-x.opex);
      }) +
      r5(
        'Owner-benefit earnings (SDE)',
        function (x) {
          return $(x.sde);
        },
        'subtotal'
      ) +
      r5('Less: owner / manager compensation', function (x) {
        return $(-x.owner);
      }) +
      r5(
        'Normalized EBITDA',
        function (x) {
          return $(x.ebitda);
        },
        'grandtotal'
      ) +
      r5('Less: CapEx', function (x) {
        return $(-x.capex);
      }) +
      r5('Less: &Delta; net working capital', function (x) {
        return $(-x.nwc);
      }) +
      r5(
        'Unlevered free cash flow (pre-tax)',
        function (x) {
          return $(x.fcf);
        },
        'grandtotal'
      ) +
      r5('Discount period (years)', function (x) {
        return x.t.toFixed(1);
      }) +
      r5('Discount factor', function (x) {
        return x.df.toFixed(4);
      }) +
      r5('PV of free cash flow', function (x) {
        return $(x.pv);
      });
    var sum = tbl(
      'Terminal Value and Valuation Summary',
      null,
      '<tr><td class="rowlabel">Terminal free cash flow (2031)</td><td class="v">' +
        $(D.termFcf) +
        '</td></tr><tr><td class="rowlabel">Terminal value, perpetuity growth</td><td class="v">' +
        $(D.tvPerp) +
        '</td></tr><tr><td class="rowlabel">Terminal value, exit multiple (' +
        X(D.mult) +
        ' × 2030 EBITDA)</td><td class="v">' +
        $(D.tvMult) +
        '</td></tr>' +
        '<tr><td class="rowlabel">Terminal value, selected</td><td class="v">' +
        $(D.tvSel) +
        '</td></tr><tr><td class="rowlabel">PV of terminal value</td><td class="v">' +
        $(D.pvTV) +
        '</td></tr><tr><td class="rowlabel">Sum of PV of free cash flows</td><td class="v">' +
        $(D.sumPV) +
        '</td></tr>' +
        '<tr class="grandtotal"><td class="rowlabel">Enterprise value</td><td class="v">' +
        $(D.ev) +
        '</td></tr><tr><td class="rowlabel">Less: net debt</td><td class="v">' +
        $(-d.netDebt) +
        '</td></tr><tr class="grandtotal"><td class="rowlabel">Equity value</td><td class="v">' +
        $(D.equity) +
        '</td></tr>' +
        '<tr><td class="rowlabel">Terminal value as % of enterprise value</td><td class="v">' +
        P(D.tvShare) +
        '</td></tr><tr><td class="rowlabel">Implied EV / 2030 normalised EBITDA</td><td class="v">' +
        X(D.evEbitda2030) +
        '</td></tr><tr><td class="rowlabel">Check: terminal growth below discount rate</td><td class="v">' +
        (D.gOk ? chip('pass', 'OK') : chip('fail', 'ERROR')) +
        '</td></tr>' +
        '<tr><td class="rowlabel">Enterprise value on the standard terminal-value convention</td><td class="v">' +
        $(M.standardEV) +
        '</td></tr><tr><td class="rowlabel">Difference from the convention in force</td><td class="v">' +
        $(M.tvDiscountEffect) +
        '</td></tr>'
    );
    var allc = tbl(
      'All Three Cases',
      th(['Case', 'Discount rate', 'Terminal growth', 'Exit multiple', 'Enterprise value', 'Equity value']),
      ['bear', 'base', 'bull']
        .map(function (k) {
          var x = M.cases[k];
          return (
            '<tr' +
            (x.case === D.case ? ' class="subtotal"' : '') +
            '><td class="rowlabel">' +
            k +
            '</td><td>' +
            P(x.rate) +
            '</td><td>' +
            P(x.g) +
            '</td><td>' +
            X(x.mult) +
            '</td><td>' +
            $(x.ev) +
            '</td><td>' +
            $(x.equity) +
            '</td></tr>'
          );
        })
        .join('')
    );
    var S = M.sens,
      grid = function (cap, rowLab, colLab, rows, cols, data, rf, cf) {
        return tbl(
          cap,
          '<th class="rowlabel-h">' +
            rowLab +
            ' \\ ' +
            colLab +
            '</th>' +
            cols
              .map(function (x) {
                return '<th>' + cf(x) + '</th>';
              })
              .join(''),
          rows
            .map(function (rv, i) {
              return (
                '<tr><td class="rowlabel">' +
                rf(rv) +
                '</td>' +
                data[i]
                  .map(function (v, j) {
                    return '<td' + (i === 2 && j === 2 ? ' class="v"' : '') + '>' + $(v) + '</td>';
                  })
                  .join('') +
                '</tr>'
              );
            })
            .join('')
        );
      };
    var sensH =
      grid(
        'Sensitivity 1 - Equity Value: Discount Rate vs. Terminal Growth (perpetuity terminal value)',
        'Discount rate',
        'Terminal g',
        S.rates,
        S.gs,
        S.s1,
        function (x) {
          return P(x);
        },
        function (x) {
          return P(x);
        }
      ) +
      grid(
        'Sensitivity 2 - Equity Value: Discount Rate vs. Exit Multiple (exit-multiple terminal value)',
        'Discount rate',
        'Exit multiple',
        S.rates,
        S.mults,
        S.s2,
        function (x) {
          return P(x);
        },
        function (x) {
          return X(x);
        }
      ) +
      grid(
        'Sensitivity 3 - Equity Value: Owner Compensation vs. Discount Rate (perpetuity terminal value)',
        'Owner comp',
        'Discount rate',
        S.comps,
        S.rates,
        S.s3,
        function (x) {
          return $(x);
        },
        function (x) {
          return P(x);
        }
      );
    var cur = b.valuation.current,
      mtm = tbl(
        'Current Valuation - Mark to Market',
        th(['Metric', 'Low', 'Base', 'High']),
        '<tr><td class="rowlabel">Estimated enterprise value</td><td>' +
          ed('valuation.current.low', cur.low, 'usd', 90) +
          '</td><td>' +
          ed('valuation.current.base', cur.base, 'usd', 90) +
          '</td><td>' +
          ed('valuation.current.high', cur.high, 'usd', 90) +
          '</td></tr><tr><td class="rowlabel">DCF enterprise value (selected case)</td><td></td><td>' +
          $(D.ev) +
          '</td><td></td></tr>'
      );
    var sc = tbl(
      'Ten-Year Outcome Scenarios',
      th(['Scenario', 'Revenue', 'EBITDA margin', 'EBITDA', 'Exit multiple', 'Enterprise value']),
      b.valuation.scenarios
        .map(function (x, i) {
          var o = V.scenarios[i];
          return (
            '<tr><td class="rowlabel">' +
            ed('valuation.scenarios.' + i + '.name', x.name, 'text', 170) +
            '</td><td>' +
            ed('valuation.scenarios.' + i + '.revenue', x.revenue, 'usd', 90) +
            '</td><td>' +
            ed('valuation.scenarios.' + i + '.margin', x.margin, 'pct', 56) +
            '</td><td>' +
            $(o.ebitda) +
            '</td><td>' +
            ed('valuation.scenarios.' + i + '.mult', x.mult, 'num', 50) +
            '</td><td>' +
            $(o.ev) +
            '</td></tr>'
          );
        })
        .join('')
    );
    var yrs10 = V.rev.map(function (_, i) {
        return 2026 + i;
      }),
      ex = b.valuation.ext;
    var build = tbl(
      'Illustrative Base-Case 10-Year Valuation Build',
      th(['Metric'].concat(yrs10.map(String))),
      '<tr><td class="rowlabel">Revenue</td>' +
        V.rev
          .map(function (x) {
            return '<td>' + $(x) + '</td>';
          })
          .join('') +
        '</tr><tr><td class="rowlabel">Revenue growth (2031+)</td><td colspan="5"></td>' +
        ex.growth
          .map(function (x, i) {
            return '<td>' + ed('valuation.ext.growth.' + i, x, 'pct', 50) + '</td>';
          })
          .join('') +
        '</tr>' +
        '<tr><td class="rowlabel">EBITDA margin</td>' +
        V.margin
          .map(function (x, i) {
            return i < 5
              ? '<td>' + P(x) + '</td>'
              : '<td>' + ed('valuation.ext.margin.' + (i - 5), ex.margin[i - 5], 'pct', 50) + '</td>';
          })
          .join('') +
        '</tr>' +
        '<tr><td class="rowlabel">EBITDA</td>' +
        V.ebitda
          .map(function (x) {
            return '<td>' + $(x) + '</td>';
          })
          .join('') +
        '</tr><tr><td class="rowlabel">Valuation multiple</td>' +
        ex.mult
          .map(function (x, i) {
            return '<td>' + ed('valuation.ext.mult.' + i, x, 'num', 44) + '</td>';
          })
          .join('') +
        '</tr><tr class="grandtotal"><td class="rowlabel">Enterprise value</td>' +
        V.ev
          .map(function (x) {
            return '<td>' + $(x) + '</td>';
          })
          .join('') +
        '</tr>',
      note(
        'The first five years of this build apply the multiple to the P&amp;L earnings line, which is <b>before owner pay</b> (margins of 70-80%), while the later years use a 25-30% EBITDA margin. The two are not on the same basis, so the build overstates the early years relative to the DCF above.',
        true
      )
    );
    return {
      title: 'Business Valuation',
      crumbs: 'Operating Business',
      desc: 'Discount rate, three-case DCF, sensitivities and market-multiple valuation of the operating business.',
      meta: { Property: s.name, Case: D.case, 'Enterprise value': $(D.ev), 'Discount rate': P(D.rate) },
      main:
        rate +
        settings +
        cases +
        tbl(
          'Cash Flow Projection',
          th(
            ['$'].concat(
              years.map(function (y) {
                return y + 'E';
              })
            )
          ),
          proj
        ) +
        sum +
        allc +
        sensH +
        mtm +
        sc +
        build,
      sidebar: side(
        [
          ['Enterprise value', $(D.ev)],
          ['Equity value', $(D.equity)],
          ['Discount rate', P(D.rate)],
          ['TV % of EV', P(D.tvShare, 0)],
          ['Standard-convention EV', $(M.standardEV)]
        ],
        'DCF'
      )
    };
  });

  /* ------------------------------------------------------------ Sell vs Hold */
  register('Sell vs Hold', function () {
    var b = window.bkBizInputs(),
      s = bkLoad();
    if (!b) return intro('Sell vs Hold', 'Sell the business, the place of business, both, or hold both.');
    var R = window.bkBizPlace(),
      p = R.inputs,
      pl = b.place || {};
    var inp = function (k, v, fmt, w) {
      return ed('place.' + k, v, fmt, w);
    };
    var inputs = tbl(
      'Inputs',
      th(['Assumption', 'Value', 'Note']),
      [
        [
          'Market rent for the space the business uses (annual)',
          inp('marketRent', p.marketRent, 'usd', 100),
          'What a third-party tenant would pay. Replaces what the business pays today when valuing it stand-alone.'
        ],
        [
          'Rent the business pays today (annual)',
          inp('rentPaid', p.rentPaid, 'usd', 100),
          'Defaults to the Rent line in the expense run-rate. Informational: the business value uses market rent.'
        ],
        [
          'Rent from this business already in the property’s NOI',
          inp('rentIncludedInNOI', p.rentIncludedInNOI, 'usd', 100),
          'Zero if the business occupies the space without paying the property; the shortfall to market rent is added to property NOI.'
        ],
        [
          'Appraised property value (optional)',
          inp('propertyValue', p.propertyValue, 'usd', 110),
          'Leave 0 to use Year-1 NOI after reserves ÷ exit cap.'
        ],
        ['Business broker / transaction cost', inp('brokerPct', p.brokerPct, 'pct', 60), 'Of the business sale price.'],
        [
          'Tax on business sale',
          inp('bizTaxRate', p.bizTaxRate, 'pct', 60),
          'Effective rate on gain over basis (goodwill is mostly capital gain).'
        ],
        ['Business tax basis', inp('bizBasis', p.bizBasis, 'usd', 90), ''],
        [
          'Tax on property sale',
          inp('propTaxRate', p.propTaxRate, 'pct', 60),
          'Indicative blended rate; the After-Tax sheet has the full calculation.'
        ],
        ['Property tax basis', inp('propBasis', p.propBasis, 'usd', 110), 'Defaults to the purchase price.'],
        [
          'Bundle premium / (discount) if both are sold together',
          inp('bundlePct', p.bundlePct, 'pct', 60),
          'A single buyer of both may pay more (or less) than the sum.'
        ]
      ]
        .map(function (r) {
          return (
            '<tr><td class="rowlabel">' +
            r[0] +
            '</td><td class="v">' +
            r[1] +
            '</td><td data-bk-align="text">' +
            r[2] +
            '</td></tr>'
          );
        })
        .join('')
    );
    var base = tbl(
      'Valuation Building Blocks',
      null,
      '<tr><td class="rowlabel">Business, as it runs today (DCF)</td><td class="v">' +
        $(R.asIsEV) +
        '</td></tr><tr><td class="rowlabel">Business with market rent in its costs (what a stand-alone buyer pays)</td><td class="v">' +
        $(R.bizEV) +
        '</td></tr>' +
        '<tr class="subtotal"><td class="rowlabel">Effect of normalising rent</td><td class="v">' +
        $(R.rentNormalisation) +
        '</td></tr><tr><td class="rowlabel">Property value (Year-1 NOI + rent uplift, capitalized)</td><td class="v">' +
        $(R.propValue) +
        '</td></tr>' +
        '<tr><td class="rowlabel">Business share of combined value</td><td class="v">' +
        P(R.bizShare, 0) +
        '</td></tr><tr class="grandtotal"><td class="rowlabel">Rent coverage (earnings before rent and after owner pay ÷ market rent)</td><td class="v">' +
        (R.rentCoverage == null ? 'n/a' : X(R.rentCoverage)) +
        ' ' +
        (R.rentCoverage == null
          ? ''
          : R.rentCoverage >= 2
            ? chip('pass', 'STRONG')
            : R.rentCoverage >= 1.5
              ? chip('warn', 'ADEQUATE')
              : chip('fail', 'THIN')) +
        '</td></tr>'
    );
    var best = R.scenarios.reduce(function (a, x) {
      return x.totalAfterTax > a.totalAfterTax ? x : a;
    });
    var cmp = tbl(
      'The Four Choices',
      th([
        'Choice',
        'Cash today (pre-tax)',
        'Tax',
        'Cash today (after tax)',
        'Value you keep',
        'Total (after tax)',
        ''
      ]),
      R.scenarios
        .map(function (x) {
          return (
            '<tr' +
            (x === best ? ' class="grandtotal"' : '') +
            '><td class="rowlabel">' +
            x.name +
            '<div style="font-size:11px;color:#666;font-weight:400">' +
            x.desc +
            '</div></td><td>' +
            $(x.cashPre) +
            '</td><td>' +
            $(-x.tax) +
            '</td><td>' +
            $(x.cashAfter) +
            '</td><td>' +
            $(x.retained) +
            '</td><td>' +
            $(x.totalAfterTax) +
            '</td><td>' +
            (x === best ? chip('pass', 'HIGHEST') : '') +
            '</td></tr>'
          );
        })
        .join('')
    );
    return {
      title: 'Sell vs Hold',
      crumbs: 'Operating Business',
      desc: 'The business and its place of business: sell either, sell both, or hold both.',
      meta: { Property: s.name, Business: b.name, 'Business value': $(R.bizEV), 'Property value': $(R.propValue) },
      main:
        inputs +
        base +
        cmp +
        note(
          'Value you keep is what you still own after the sale, valued the same way (not cash). The highest total after tax ignores liquidity, risk and the owner’s own situation: selling only the property or only the business leaves you with one concentrated, illiquid asset, and a sale-leaseback ties the business to a lease. The business is valued with <b>market</b> rent in its costs in every choice, so the property and the business are never double-counted.'
        ),
      sidebar: side(
        [
          ['Business', $(R.bizEV)],
          ['Property', $(R.propValue)],
          ['Rent coverage', R.rentCoverage == null ? 'n/a' : X(R.rentCoverage)],
          ['Highest after tax', best.name]
        ],
        'Sell vs Hold'
      )
    };
  });

  /* ----------------------------------------------------------- Model Checks rules */
  if (typeof window.bkAddConflictRule === 'function') {
    var H = window.bkConflictHelpers,
      safe = H.safe;
    var on = function () {
      return window.bkBizModel ? window.bkBizModel() : null;
    };
    window.bkAddConflictRule('biz.mix-not-100', 'ERROR', 'Business', 'Business Model', function (s) {
      var M = on();
      if (M && Math.abs(M.pnl.tiers.mixTotal - 1) > 1e-9)
        return {
          msg: 'Job mix across the size tiers totals ' + P(M.pnl.tiers.mixTotal, 1) + ', not 100%.',
          why: 'Weighted revenue per job and average project value are mix-weighted sums. A mix that does not total 100% scales every revenue figure, break-even and valuation by the same wrong factor.'
        };
    });
    window.bkAddConflictRule('biz.terminal-growth-ge-rate', 'ERROR', 'Business', 'Business Valuation', function (s) {
      var M = on();
      if (M && !M.dcf.gOk)
        return {
          msg: 'Terminal growth (' + P(M.dcf.g) + ') is not below the discount rate (' + P(M.dcf.rate) + ').',
          why: 'A perpetuity grows into infinity or goes negative when growth meets or exceeds the discount rate; the Gordon formula is undefined. The perpetuity terminal value, and any average that includes it, is meaningless.'
        };
    });
    window.bkAddConflictRule('biz.tv-discount-workbook', 'WARN', 'Business', 'Business Valuation', function (s) {
      var M = on();
      if (M && M.dcf.tvDiscount === 'workbook' && M.dcf.method !== 1 && Math.abs(M.tvDiscountEffect) > 1)
        return {
          msg:
            'The exit-multiple terminal value is discounted with the final mid-year factor, which overstates enterprise value by ' +
            $(M.tvDiscountEffect) +
            ' (' +
            P(M.tvDiscountEffect / M.standardEV, 1) +
            ') versus the standard convention.',
          why: 'An exit multiple prices the business at the END of year 5, so it should be discounted five full years; only a perpetuity built on mid-year cash flows is discounted at 4.5 years. Using 4.5 years for the multiple pulls value forward by half a year of the discount rate. The source workbook does this, so it is the default (the numbers tie); switch to Standard on Business Valuation for the conventional treatment.'
        };
    });
    window.bkAddConflictRule('biz.tv-share-high', 'WARN', 'Business', 'Business Valuation', function (s) {
      var M = on();
      if (M && M.dcf.tvShare > 0.75)
        return {
          msg: 'The terminal value is ' + P(M.dcf.tvShare, 0) + ' of enterprise value.',
          why: 'When most of the value sits beyond the forecast, the answer is driven by the exit multiple or terminal growth, not by the cash flows you modelled. Small changes in those two inputs move the value a lot; see the sensitivity tables.'
        };
    });
    window.bkAddConflictRule('biz.sde-labelled-ebitda', 'WARN', 'Business', 'Business Model', function (s) {
      var M = on(),
        y = M && M.pnl.years[1];
      if (y && y.margin > 0.6 && num(M.dcf.rows[0].owner) > 0)
        return {
          msg:
            'The P&L earnings line shows a ' +
            P(y.margin, 0) +
            ' margin because it is before any pay to the owner, yet the valuation build multiplies it as if it were EBITDA.',
          why: 'Owner-benefit earnings (SDE) and EBITDA are different bases: EBITDA charges a market salary for whoever runs the business. Market multiples differ for each (SDE roughly 2-4x, EBITDA higher for larger businesses), so applying an EBITDA multiple to SDE overstates value, and the 10-year build mixes both bases. The DCF handles it correctly by deducting owner compensation.'
        };
    });
    function num(x) {
      var v = Number(x);
      return isFinite(v) ? v : 0;
    }
    window.bkAddConflictRule('biz.owner-comp-zero', 'WARN', 'Business', 'Business Valuation', function (s) {
      var M = on(),
        b = window.bkBizInputs();
      if (
        M &&
        b &&
        num(b.dcf.cases[['bear', 'base', 'bull'][(num(b.dcf.case) || 2) - 1]].comp) === 0 &&
        M.pnl.years[1].revenue > 0
      )
        return {
          msg: 'Owner compensation is zero in the selected case.',
          why: 'A buyer must hire someone to do what the owner does. With no salary deducted, normalised EBITDA equals owner-benefit earnings and enterprise value is overstated by roughly the salary times the multiple.'
        };
    });
    window.bkAddConflictRule('biz.discount-rate-low', 'WARN', 'Business', 'Business Valuation', function (s) {
      var M = on();
      if (M && M.pnl.years[1].revenue < 5e6 && M.wacc > 0 && M.wacc < 0.15)
        return {
          msg:
            'The discount rate of ' +
            P(M.wacc) +
            ' is below the 18-30% range typical for an owner-operated business of this size.',
          why: 'Small, founder-dependent businesses carry size, concentration and key-person risk that public-company rates do not. A low rate inflates every present value, and especially the terminal value.'
        };
    });
    window.bkAddConflictRule('biz.exit-multiple-range', 'WARN', 'Business', 'Business Valuation', function (s) {
      var M = on();
      if (M && (M.dcf.mult < 2 || M.dcf.mult > 8))
        return {
          msg:
            'Exit multiple of ' +
            M.dcf.mult.toFixed(1) +
            'x is outside the 2-8x range of market references for small service businesses.',
          why: 'Reference multiples run about 2-4x for owner-operated businesses and 4-8x as EBITDA grows past $1M. A multiple outside that band needs a specific reason, because it drives half or more of the value.'
        };
    });
    window.bkAddConflictRule('biz.rent-below-market', 'WARN', 'Business', 'Sell vs Hold', function (s) {
      var M = on();
      if (!M) return;
      var R = safe(function () {
        return window.bkBizPlace();
      }, null);
      if (R && R.inputs.marketRent > 0 && R.inputs.rentPaid < R.inputs.marketRent * 0.9)
        return {
          msg:
            'The business pays ' +
            $(R.inputs.rentPaid) +
            ' a year in rent against a market rent of ' +
            $(R.inputs.marketRent) +
            '.',
          why:
            'A below-market rent flatters the business’s earnings. A stand-alone buyer, or a buyer of only the property, will price the business with market rent in its costs, lowering its value by ' +
            $(-R.rentNormalisation) +
            ' versus the figure that ignores it. The Sell vs Hold analysis values the business at market rent so the property and the business are not double-counted.'
        };
    });
    window.bkAddConflictRule('biz.rent-coverage-thin', 'WARN', 'Business', 'Sell vs Hold', function (s) {
      var R =
        on() &&
        safe(function () {
          return window.bkBizPlace();
        }, null);
      if (R && R.rentCoverage != null && R.rentCoverage < 1.5)
        return {
          msg:
            'Rent coverage is ' +
            R.rentCoverage.toFixed(2) +
            'x: the business earns only that multiple of the market rent before rent, after paying its owner.',
          why: 'A buyer of the property in a sale-leaseback (or a lender) looks for roughly 2x or more. Thin coverage means the rent is a large share of what the business earns, so a downturn in the business threatens the property’s income and lowers what a buyer will pay for it.'
        };
    });
  }
})();
