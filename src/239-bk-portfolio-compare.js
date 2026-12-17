/* PORTFOLIO COMPARISON. Compare the portfolio under any two states and see what moved the result, holding by holding. It is the deal-level scenario comparison (src/238) one level up.
   A state is a list of saved deals: the portfolio as saved, every holding under its Upside or Downside case drivers, or the portfolio without one holding.
   Every figure is the Portfolio Analysis page's own (bkPortfolioAnalysis on a list of deals, src/219): value, debt, NOI, LTV, cap rate, the combined dated-flow IRR and multiple, the debt maturing. This part
   contains no IRR, XIRR or discounting code; it runs the existing functions on scratch copies of the saved deals and writes nothing.
   Attribution, as in src/238: each holding that differs between A and B is swapped alone into A and the portfolio is run again; that is its effect. The interaction line is the combined change less the sum
   of the separate effects (a portfolio IRR is not a sum of holding IRRs), so the holdings and the interaction add exactly to the total change. */
(function () {
  'use strict';
  if (
    typeof RENDERERS === 'undefined' ||
    typeof window.bkPortfolioAnalysis !== 'function' ||
    typeof window.bkPortfolioLoad !== 'function'
  )
    return;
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
  function fin(v) {
    return v !== null && v !== undefined && isFinite(v) ? Number(v) : null;
  }
  function eq(a, b) {
    return JSON.stringify(a) === JSON.stringify(b);
  }
  function keyOf(snap) {
    return String(typeof window.bkPortfolioKey === 'function' ? window.bkPortfolioKey(snap) : snap.dealId || snap.name);
  }
  function nameOf(snap) {
    return snap.name || snap.dealId || 'Untitled';
  }

  var M = [
    {
      id: 'value',
      label: 'Gross asset value',
      kind: 'money',
      note: "each holding's year-1 NOI over its exit cap rate, or its price (as Portfolio Analysis)",
      get: function (r) {
        return r.gav;
      }
    },
    {
      id: 'debt',
      label: 'Debt',
      kind: 'money',
      note: 'the loans at origination',
      get: function (r) {
        return r.debt;
      }
    },
    {
      id: 'eqv',
      label: 'Equity in the value',
      kind: 'money',
      note: 'value less debt',
      get: function (r) {
        return r.equity;
      }
    },
    {
      id: 'noi',
      label: 'NOI, year 1',
      kind: 'money',
      note: 'after reserves',
      get: function (r) {
        return r.noi;
      }
    },
    {
      id: 'ltv',
      label: 'Portfolio LTV',
      kind: 'pct',
      note: 'debt over value',
      get: function (r) {
        return r.ltv;
      }
    },
    {
      id: 'cap',
      label: 'Portfolio cap rate',
      kind: 'pct',
      note: 'NOI over the value of the holdings with income',
      get: function (r) {
        return r.capRate;
      }
    },
    {
      id: 'irr',
      label: 'Portfolio IRR',
      kind: 'pct',
      note: 'one combined dated equity cash flow (not an average of the deals)',
      get: function (r) {
        return r.irr;
      }
    },
    {
      id: 'moic',
      label: 'Portfolio multiple',
      kind: 'x',
      note: 'distributed over contributed',
      get: function (r) {
        return r.moic;
      }
    },
    {
      id: 'mat',
      label: 'Debt maturing within 24 months',
      kind: 'money',
      note: 'the refinancing exposure',
      get: function (r) {
        return r.maturing;
      }
    }
  ];
  var X = [
    {
      id: 'profit',
      label: 'Net profit',
      kind: 'money',
      note: 'distributions less contributions, all holdings',
      get: function (r) {
        return r.C ? r.C.profit : null;
      }
    },
    {
      id: 'contrib',
      label: 'Equity contributed',
      kind: 'money',
      note: 'the dated contributions the IRR is computed on',
      get: function (r) {
        return r.C ? r.C.contrib : null;
      }
    },
    {
      id: 'count',
      label: 'Properties',
      kind: 'int',
      note: 'holdings the engine could run',
      get: function (r) {
        return r.count;
      }
    }
  ];
  window.BK_PCOMPARE_MEASURES = M;
  window.BK_PCOMPARE_DETAIL = X;

  /* ---------------------------------------------------------------- the states */
  function saved() {
    return (
      safe(function () {
        return window.bkPortfolioLoad();
      }, []) || []
    );
  }
  window.bkPortfolioCompareSources = function () {
    var out = [
      { key: 'base', label: 'Portfolio as saved' },
      { key: 'case:Upside', label: 'Every holding, Upside case' },
      { key: 'case:Downside', label: 'Every holding, Downside case' }
    ];
    saved().forEach(function (sn) {
      out.push({ key: 'without:' + keyOf(sn), label: 'Without ' + nameOf(sn) });
    });
    return out;
  };
  /* a state is a list of { key, name, snap }; the case states apply each holding's own case drivers to its saved inputs (the same overrides the header's case control uses), then run it as Base */
  window.bkPortfolioCompareState = function (src) {
    var L = saved(),
      p = String(src || 'base').split(':'),
      t = p[0],
      id = p.slice(1).join(':');
    var row = function (sn, snap) {
      return { key: keyOf(sn), name: nameOf(sn), snap: snap };
    };
    if (t === 'base')
      return L.map(function (sn) {
        return row(sn, sn);
      });
    if (t === 'case')
      return L.map(function (sn) {
        var ov =
          typeof window.bkScenarioOverrides === 'function'
            ? safe(function () {
                return window.bkScenarioOverrides(sn, id);
              }, {})
            : {};
        return row(sn, Object.assign({}, sn, ov, { scenarioCase: 'Base' }));
      });
    if (t === 'without')
      return L.filter(function (sn) {
        return keyOf(sn) !== id;
      }).map(function (sn) {
        return row(sn, sn);
      });
    return null;
  };

  /* ---------------------------------------------------------------- measures of a state */
  function withMemo(fn) {
    /* the same deal is run many times across the swaps: remember each deal's engine answer for the length of one comparison (a pure function of its saved inputs) */
    var names = ['bkPortfolioMetricsFor', 'bkPortfolioMonthlyFor'],
      orig = {},
      cache = {};
    names.forEach(function (n) {
      var f = window[n];
      if (typeof f !== 'function') return;
      orig[n] = f;
      cache[n] = {};
      window[n] = function (snap) {
        var k = JSON.stringify(snap);
        return k in cache[n] ? cache[n][k] : (cache[n][k] = f.apply(this, arguments));
      };
    });
    try {
      return fn();
    } finally {
      names.forEach(function (n) {
        if (orig[n]) window[n] = orig[n];
      });
    }
  }
  function measure(state) {
    var r = safe(function () {
        return window.bkPortfolioAnalysis(
          state.map(function (x) {
            return x.snap;
          })
        );
      }, null),
      v = {};
    M.concat(X).forEach(function (m) {
      v[m.id] = r && r.ok ? fin(m.get(r)) : null;
    });
    return { vals: v, ok: !!(r && r.ok), irrNote: r && r.C ? r.C.reason : '' };
  }
  function sub(a, b) {
    var o = {};
    M.concat(X).forEach(function (m) {
      o[m.id] = a[m.id] === null || b[m.id] === null ? null : a[m.id] - b[m.id];
    });
    return o;
  }

  /* the inputs that differ for one holding, named */
  var SKIP = { _history: 1, _scenarios: 1, scenarioCase: 1 };
  function diffKeys(a, b) {
    var ks = {},
      out = [];
    Object.keys(Object.assign({}, a, b)).forEach(function (k) {
      if (!SKIP[k] && !eq(a && a[k], b && b[k])) ks[k] = 1;
    });
    Object.keys(ks).forEach(function (k) {
      out.push(k);
    });
    return out;
  }
  function pretty(k) {
    return k === 'curveShiftRent'
      ? 'Rent growth shift (points)'
      : typeof window.bkHistoryPretty === 'function'
        ? window.bkHistoryPretty(k)
        : k;
  }

  window.bkPortfolioCompare = function (A, B) {
    if (!A || !B) return { ok: false, errors: ['One of the two states could not be found.'] };
    return withMemo(function () {
      var mA = measure(A),
        mB = measure(B);
      if (!mA.ok || !mB.ok)
        return {
          ok: false,
          errors: [
            'The portfolio engine could not run ' +
              (!mA.ok && !mB.ok ? 'either state' : !mA.ok ? 'A' : 'B') +
              '. A state needs at least one saved deal that runs.'
          ]
        };
      var ka = A.map(function (x) {
          return x.key;
        }),
        kb = B.map(function (x) {
          return x.key;
        }),
        keys = ka.concat(
          kb.filter(function (k) {
            return ka.indexOf(k) < 0;
          })
        );
      var at = function (S, k) {
        return (
          S.filter(function (x) {
            return x.key === k;
          })[0] || null
        );
      };
      var holdings = [],
        total = sub(mB.vals, mA.vals),
        sum = {};
      M.concat(X).forEach(function (m) {
        sum[m.id] = 0;
      });
      keys.forEach(function (k) {
        var a = at(A, k),
          b = at(B, k);
        if (eq(a && a.snap, b && b.snap)) return;
        var swapped = a
          ? A.map(function (x) {
              return x.key === k ? b : x;
            }).filter(Boolean)
          : A.concat([
              b
            ]); /* B's version of this holding in A (dropped when B leaves it out, appended when only B has it) */
        var m = measure(swapped),
          eff = sub(m.vals, mA.vals);
        M.concat(X).forEach(function (mm) {
          if (eff[mm.id] !== null && sum[mm.id] !== null) sum[mm.id] += eff[mm.id];
          else sum[mm.id] = null;
        });
        holdings.push({
          key: k,
          name: (b || a).name,
          what: !b
            ? 'left out of B'
            : !a
              ? 'only in B'
              : diffKeys(a.snap, b.snap).length +
                ' input' +
                (diffKeys(a.snap, b.snap).length === 1 ? '' : 's') +
                ' differ',
          inputs: a && b ? diffKeys(a.snap, b.snap).map(pretty) : [],
          impact: eff
        });
      });
      var inter = {},
        rec = {};
      M.concat(X).forEach(function (m) {
        inter[m.id] = total[m.id] === null || sum[m.id] === null ? null : total[m.id] - sum[m.id];
        rec[m.id] = total[m.id] === null || sum[m.id] === null ? null : sum[m.id] + inter[m.id] - total[m.id];
      });
      return {
        ok: true,
        A: mA.vals,
        B: mB.vals,
        holdings: holdings,
        total: total,
        interaction: inter,
        reconcile: rec,
        runs: holdings.length + 2
      };
    });
  };

  /* ---------------------------------------------------------------- the page */
  var selA = 'base',
    selB = 'case:Downside',
    selM = 'irr',
    result = null,
    busy = false;
  function fv(m, v) {
    if (v === null || v === undefined || !isFinite(v)) return 'n/a';
    if (m.kind === 'money')
      return (v < 0 ? '($' : '$') + Math.round(Math.abs(v)).toLocaleString('en-US') + (v < 0 ? ')' : '');
    if (m.kind === 'pct') return (v * 100).toFixed(2) + '%';
    if (m.kind === 'x') return v.toFixed(2) + 'x';
    return String(Math.round(v));
  }
  function fd(m, v) {
    if (v === null || v === undefined || !isFinite(v)) return 'n/a';
    var s = v > 0 ? '+' : v < 0 ? '−' : '',
      a = Math.abs(v);
    if (a < (m.kind === 'money' ? 0.5 : m.kind === 'int' ? 0.5 : 5e-7)) return '–';
    return m.kind === 'money'
      ? s + '$' + Math.round(a).toLocaleString('en-US')
      : m.kind === 'pct'
        ? s + (a * 100).toFixed(2) + ' pts'
        : m.kind === 'x'
          ? s + a.toFixed(2) + 'x'
          : s + Math.round(a);
  }
  function tbl(head, body) {
    return (
      '<div class="tbl-wrap" style="margin-top:12px"><table class="fin"><thead>' +
      head +
      '</thead><tbody>' +
      body +
      '</tbody></table></div>'
    );
  }
  function sel(id, cur) {
    return (
      '<select id="' +
      id +
      '" onchange="bkPortfolioComparePick(\'' +
      id +
      '\',this.value)">' +
      window
        .bkPortfolioCompareSources()
        .map(function (o) {
          return (
            '<option value="' + esc(o.key) + '"' + (o.key === cur ? ' selected' : '') + '>' + esc(o.label) + '</option>'
          );
        })
        .join('') +
      '</select>'
    );
  }
  window.bkPortfolioComparePick = function (id, v) {
    if (id === 'bk-pc-a') selA = v;
    else if (id === 'bk-pc-b') selB = v;
    else if (id === 'bk-pc-m') selM = v;
    if (id !== 'bk-pc-m') result = null;
    if (typeof showSheet === 'function') showSheet('Portfolio Compare');
  };
  window.bkPortfolioCompareRun = function () {
    if (busy) return;
    busy = true;
    try {
      result = window.bkPortfolioCompare(window.bkPortfolioCompareState(selA), window.bkPortfolioCompareState(selB));
      result.labels = [selA, selB];
    } finally {
      busy = false;
    }
    if (typeof showSheet === 'function') showSheet('Portfolio Compare');
  };
  function results() {
    if (!result)
      return '<div class="bk-ds-note">Choose two states and press Compare. It runs the same portfolio engine on each; nothing is saved and no deal is changed.</div>';
    if (!result.ok)
      return (
        '<div class="note-flag"><span>&#9888;</span><div><b>This comparison could not be run.</b> ' +
        esc((result.errors || []).join(' ')) +
        '</div></div>'
      );
    var R = result,
      nm = function (k) {
        var S = window.bkPortfolioCompareSources().filter(function (o) {
          return o.key === k;
        })[0];
        return S ? S.label : k;
      },
      la = nm(R.labels[0]),
      lb = nm(R.labels[1]);
    var diff = R.holdings.length
      ? tbl(
          '<tr><th class="rowlabel-h">Holding</th><th style="text-align:left">What differs between A and B</th></tr>',
          R.holdings
            .map(function (h) {
              return (
                '<tr><td class="rowlabel">' +
                esc(h.name) +
                '</td><td style="text-align:left">' +
                esc(h.what) +
                (h.inputs.length
                  ? ': ' +
                    esc(
                      h.inputs.slice(0, 6).join(', ') +
                        (h.inputs.length > 6 ? ' and ' + (h.inputs.length - 6) + ' more' : '')
                    )
                  : '') +
                '</td></tr>'
              );
            })
            .join('')
        )
      : '<div class="bk-ds-note">No holding differs between these two states.</div>';
    var row = function (m) {
      return (
        '<tr><td class="rowlabel" title="' +
        esc(m.note) +
        '">' +
        esc(m.label) +
        '</td><td>' +
        fv(m, R.A[m.id]) +
        '</td><td>' +
        fv(m, R.B[m.id]) +
        '</td><td>' +
        fd(m, R.total[m.id]) +
        '</td></tr>'
      );
    };
    var head =
      '<tr><th class="rowlabel-h">Measure</th><th>' + esc(la) + '</th><th>' + esc(lb) + '</th><th>Change</th></tr>';
    var nine =
      tbl(head, M.map(row).join('')) +
      '<details style="margin-top:8px"><summary>More detail: profit, equity contributed, properties</summary>' +
      tbl(head, X.map(row).join('')) +
      '</details>';
    var mm =
        M.concat(X).filter(function (m) {
          return m.id === selM;
        })[0] || M[6],
      rows = R.holdings
        .map(function (h) {
          return (
            '<tr><td class="rowlabel">' +
            esc(h.name) +
            '</td><td style="text-align:left">' +
            esc(h.what) +
            '</td><td>' +
            fd(mm, h.impact[mm.id]) +
            '</td></tr>'
          );
        })
        .join('');
    rows +=
      '<tr><td class="rowlabel">Interaction <span class="status-chip">remainder</span></td><td style="text-align:left">the combined result less the sum of the separate effects</td><td>' +
      fd(mm, R.interaction[mm.id]) +
      '</td></tr>';
    rows +=
      '<tr class="grandtotal"><td class="rowlabel">Total change</td><td style="text-align:left">' +
      esc(lb) +
      ' less ' +
      esc(la) +
      '</td><td>' +
      fd(mm, R.total[mm.id]) +
      '</td></tr>';
    var okRec = R.reconcile[mm.id] === null || Math.abs(R.reconcile[mm.id]) < 1e-9;
    var attr =
      '<div class="ae-row" style="margin-top:14px">What moved the result: show the effect on <select id="bk-pc-m" onchange="bkPortfolioComparePick(\'bk-pc-m\',this.value)">' +
      M.concat(X)
        .map(function (m) {
          return (
            '<option value="' + m.id + '"' + (m.id === mm.id ? ' selected' : '') + '>' + esc(m.label) + '</option>'
          );
        })
        .join('') +
      '</select></div>' +
      tbl(
        '<tr><th class="rowlabel-h">Holding</th><th style="text-align:left">Change</th><th>Effect on ' +
          esc(mm.label) +
          '</th></tr>',
        rows
      ) +
      '<div class="bk-ds-note">Each holding that differs is swapped alone into <b>' +
      esc(la) +
      "</b> and the portfolio is run again: that is its own effect, and it does not depend on the order. The interaction line is what the holdings do together beyond their separate effects (a portfolio return is not the sum of its holdings' returns). The holdings and the interaction add exactly to the total change" +
      (okRec ? '' : ' (<b>this one does not tie</b>)') +
      '. ' +
      R.runs +
      ' portfolio runs.</div>';
    return (
      '<div class="rp-sec" style="margin-top:16px">1. What differs: the holdings that change</div>' +
      diff +
      '<div class="rp-sec" style="margin-top:16px">2. What it did: the portfolio results</div>' +
      nine +
      '<div class="rp-sec" style="margin-top:16px">3. Why: what moved the result</div>' +
      attr
    );
  }
  function page() {
    var L = saved();
    if (!L.length)
      return {
        title: 'Portfolio Compare',
        crumbs: 'Portfolio',
        desc: 'Compare the portfolio under any two states and see which holding moved the result.',
        meta: { Holdings: '0' },
        sidebar: '',
        main: '<div class="ae rp"><div class="note-flag" style="margin-top:14px"><span>&#9888;</span><div><b>No holdings yet.</b> Save each property to the portfolio from its own deal (Portfolio page, Save Active Deal). <a href="#" onclick="showSheet(\'Portfolio\');return false">Open Portfolio</a></div></div></div>'
      };
    var cmp =
      '<div class="ae-row" style="margin:12px 0">Compare <b>A</b> ' +
      sel('bk-pc-a', selA) +
      ' with <b>B</b> ' +
      sel('bk-pc-b', selB) +
      ' <button type="button" class="pri bk-btn" onclick="bkPortfolioCompareRun()">Compare</button></div>';
    return {
      title: 'Portfolio Compare',
      crumbs: 'Portfolio',
      desc: 'Compare the portfolio under any two states (as saved, every holding in its Upside or Downside case, or without one holding) and see which holding moved the result.',
      meta: { Holdings: String(L.length) },
      sidebar: '',
      main: '<div class="ae rp">' + cmp + results() + '</div>'
    };
  }
  if (typeof window.bkRegisterRenderer === 'function') window.bkRegisterRenderer('Portfolio Compare', page);
  else RENDERERS['Portfolio Compare'] = page;
})();
