/* REPORTS. ARGUS-style property reports: a cash flow with the years across, a valuation with present values and returns, a tenant report with lease expirations, and an audit report of every input and what changed. Every number is read from the same engine the other sheets use; nothing is recalculated here except sums, per-unit and per-GSF views and present values. */
(function () {
  'use strict';
  if (typeof RENDERERS === 'undefined' || typeof GROUPS === 'undefined' || typeof bkLoad !== 'function') return;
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
  function num(v) {
    var n = Number(v);
    return isFinite(n) ? n : 0;
  }
  function fmt(n, d) {
    n = Number(n);
    if (!isFinite(n)) return '-';
    if (Math.abs(n) < 0.5 && !d) return '0';
    var a = Math.abs(n),
      b = a.toLocaleString('en-US', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
    return n < 0 ? '(' + b + ')' : b;
  }
  function pct(n, d) {
    n = Number(n);
    return isFinite(n) ? (n * 100).toFixed(d == null ? 2 : d) + '%' : '-';
  }
  function money(n, d) {
    n = Number(n);
    if (!isFinite(n)) return '-';
    if (Math.abs(n) < (d ? 0.5 * Math.pow(10, -d) : 0.5)) return '$0' + (d ? '.' + '0'.repeat(d) : '');
    var a = Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
    return n < 0 ? '($' + a + ')' : '$' + a;
  }
  /* Argus marks every projected period: a grey band reading "Forecast" over each year column (Actual periods arrive with the actuals store). One cell per column, so the print splitter (src/167) keeps its column positions. */
  function fcRow(nYears, nAfter) {
    var h = '<tr class="rp-fc"><th></th>';
    for (var i = 0; i < nYears; i++) h += '<th class="r">Forecast</th>';
    for (var k = 0; k < (nAfter || 0); k++) h += '<th></th>';
    return h + '</tr>';
  }
  /* Argus "Detailed Lines": a detail line that is zero in every year is left out of the table (Loss to Lease, Free Rent, retail lines on a residential deal, and so on); subtotals and totals always print. */
  function zeroLine(r, ys) {
    if (r.sec || r.cls) return false;
    for (var i = 0; i < ys.length; i++) if (Math.abs(num(r.f(ys[i]))) >= 0.5) return false;
    return true;
  }
  var OPT = (function () {
    try {
      return JSON.parse(localStorage.getItem('bkcapital.rp.opt.v1') || '{}') || {};
    } catch (e) {
      return {};
    }
  })();
  function saveOpt() {
    try {
      localStorage.setItem('bkcapital.rp.opt.v1', JSON.stringify(OPT));
    } catch (e) {}
  }
  window.bkRpOptGet = function (k) {
    return OPT[k];
  };
  window.bkRpOpt = function (k, v) {
    OPT[k] = v;
    saveOpt();
    showSheet(typeof currentSheet !== 'undefined' ? currentSheet : 'Cash Flow Report');
  };
  function isDev(s) {
    return /develop/i.test(String(s.dealType || ''));
  }
  function bar(id, extra) {
    return (
      '<div class="rp-bar">' +
      (extra || '') +
      '<span class="rp-sp"></span><button type="button" class="ae-btn" onclick="bkRpCsv(\'' +
      id +
      '\')">Download CSV</button><button type="button" class="ae-btn" onclick="window.print()">Print</button></div>'
    );
  }
  /* THE UNIT TOGGLE (Totals ($), Dollars per unit, Dollars per GSF): one setting (OPT.cfMode) shared by the Cash Flow Report and both Sources and Uses reports. It only divides what is shown (the per-unit divisor is the unit count, the per-GSF divisor the gross square feet, as the Cash Flow Report has always done); percentages, the IRR rows and the tie row's check stay on the engine's own values. */
  function unitMode(s) {
    var m = OPT.cfMode === 'unit' || OPT.cfMode === 'gsf' ? OPT.cfMode : 'total';
    return {
      mode: m,
      per: m === 'unit' ? Math.max(1, num(s.units)) : m === 'gsf' ? Math.max(1, num(s.gsf)) : 1,
      d: m === 'gsf' ? 2 : 0,
      lab: m === 'total' ? 'Dollars' : m === 'unit' ? 'Dollars per unit' : 'Dollars per GSF'
    };
  }
  function unitCtl(m) {
    return (
      '<span class="cf-ctl"><label class="ae-unit">Show </label><select class="ae-sel" style="max-width:160px" onchange="bkRpOpt(\'cfMode\',this.value)"><option value="total"' +
      (m.mode === 'total' ? ' selected' : '') +
      '>Totals ($)</option><option value="unit"' +
      (m.mode === 'unit' ? ' selected' : '') +
      '>Dollars per unit</option><option value="gsf"' +
      (m.mode === 'gsf' ? ' selected' : '') +
      '>Dollars per GSF</option></select></span>'
    );
  }
  /* the period a statement covers, as Argus heads it ("Jan, 2027 through Dec, 2031"), and a year column's period ending ("Dec-2027") */
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function startOf(s) {
    return safe(function () {
      var d = typeof bkParseDealDate === 'function' ? bkParseDealDate(s.closing, '') : new Date(s.closing);
      return d && isFinite(new Date(d).getTime()) ? new Date(d) : null;
    }, null);
  }
  function periodEnd(s, y) {
    var d = startOf(s);
    if (!d) return '';
    var e =
      typeof bkMonthEnd === 'function' ? bkMonthEnd(d, 12 * y) : new Date(d.getFullYear(), d.getMonth() + 12 * y, 0);
    return MON[e.getMonth()] + '-' + e.getFullYear();
  }
  function periodText(s) {
    var d = startOf(s),
      n = num(s.holdYears);
    if (!d || !(n > 0)) return '';
    var e =
      typeof bkMonthEnd === 'function' ? bkMonthEnd(d, 12 * n) : new Date(d.getFullYear(), d.getMonth() + 12 * n, 0);
    return MON[d.getMonth()] + ', ' + d.getFullYear() + ' through ' + MON[e.getMonth()] + ', ' + e.getFullYear();
  }
  function head(s, title) {
    var per = periodText(s);
    return (
      '<div class="rp-head"><div class="rp-t">' +
      esc(title) +
      '</div><div class="rp-s">' +
      esc(s.name || 'Untitled') +
      ' <span class="rp-amt">(Amounts in USD)</span> &middot; ' +
      esc([s.location, s.propertyType].filter(Boolean).join(' \u00b7 ')) +
      '</div>' +
      (per ? '<div class="rp-s rp-per">' + esc(per) + '</div>' : '') +
      '<div class="rp-s">' +
      esc(
        (s.scenarioCase || 'Base') +
          ' case \u00b7 analysis from ' +
          (s.closing || '-') +
          ' for ' +
          num(s.holdYears) +
          ' years'
      ) +
      '</div></div>'
    );
  }
  /* one table, or several ("rp-a,rp-b") in the order the page shows them, one blank line between tables; the file is named after the last */
  window.bkRpCsv = function (id) {
    var ids = String(id).split(','),
      parts = ids
        .map(function (x) {
          var t = document.getElementById(x);
          return t
            ? [].slice
                .call(t.querySelectorAll('tr'))
                .map(function (r) {
                  return [].slice
                    .call(r.children)
                    .map(function (c) {
                      return '"' + c.textContent.replace(/"/g, '""').trim() + '"';
                    })
                    .join(',');
                })
                .join('\n')
            : null;
        })
        .filter(function (x) {
          return x != null;
        });
    if (!parts.length) return;
    var rows = parts.join('\n\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([rows], { type: 'text/csv' }));
    a.download = ids[ids.length - 1].replace(/^rp-/, '') + '.csv';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 500);
  };
  /* ---------- CASH FLOW ---------- */
  function cashFlow(s, detail) {
    var ac = bkAnnualCF(),
      arr = ac.arr,
      n = arr.length,
      debt = safe(function () {
        return bkDebt();
      }, null),
      mode = OPT.cfMode || 'total',
      per = mode === 'unit' ? Math.max(1, num(s.units)) : mode === 'gsf' ? Math.max(1, num(s.gsf)) : 1;
    var L = function (y, k) {
        return num(((arr[y - 1] || {}).lines || {})[k]);
      },
      capex = function (y) {
        return (ac.capex || []).slice((y - 1) * 12, y * 12).reduce(function (t, v) {
          return t + v;
        }, 0);
      };
    var ds = function (y) {
      return debt && debt.debtEnabled !== false && debt.annual && debt.annual[y - 1]
        ? -num(debt.annual[y - 1].payment)
        : 0;
    };
    /* the asset-management and disposition fees are the engine's own (bkMonthlyReturns rows), not recomputed here: equal bit for bit to the old recomputation, now one source */
    var mr = bkMonthlyReturns(),
      mrY = function (y, k) {
        return (mr.rows || []).slice((y - 1) * 12, y * 12).reduce(function (t, r) {
          return t + num(r[k]);
        }, 0);
      };
    var fee = function (y) {
      return -mrY(y, 'assetFee');
    };
    var sale = function (y) {
        return y === n ? num(ac.grossSale) : 0;
      },
      cost = function (y) {
        return y === n ? -num(ac.saleCost) : 0;
      },
      payoff = function (y) {
        return y === n && debt && debt.debtEnabled !== false ? -num(debt.debtAtSale) : 0;
      },
      dispo = function (y) {
        return -mrY(y, 'dispoFee');
      };
    var nsp = function (y) {
      return y === n ? num(ac.netSale) : 0;
    }; /* Net Sales Price: the engine's sale price after selling costs, before the disposition fee and the loan */
    var lk = ac.lease ? { ti: ac.lease.ti, lc: ac.lease.lc } : null,
      /* the cash flow's own leasing costs: no second pass over the schedule */ leasing = function (y) {
        if (!lk) return 0;
        var t = 0;
        for (var i = (y - 1) * 12; i < y * 12 && i < lk.ti.length; i++) t += lk.ti[i] + lk.lc[i];
        return -t;
      };
    var part = function (a) {
        return function (y) {
          if (!lk) return 0;
          var t = 0;
          for (var i = (y - 1) * 12; i < y * 12 && i < a.length; i++) t += a[i];
          return -t;
        };
      },
      tiF = part(lk ? lk.ti : []),
      lcF = part(lk ? lk.lc : []);
    var hasDebt = !!(debt && debt.debtEnabled !== false && debt.annual && debt.annual.length),
      dsK = function (k) {
        return function (y) {
          return hasDebt && debt.annual[y - 1] ? -num(debt.annual[y - 1][k]) : 0;
        };
      },
      intr = dsK('interest'),
      prin = dsK('principal');
    var rows = [];
    var R = function (label, f, cls) {
        rows.push({ label: label, f: f, cls: cls || '' });
      },
      SEC = function (label) {
        rows.push({ sec: label });
      };
    var sum = function (fs) {
      return function (y) {
        return fs.reduce(function (t, f) {
          return t + f(y);
        }, 0);
      };
    };
    var gpr = function (y) {
        return L(y, 'gprGross');
      },
      gprc = function (y) {
        return L(y, 'commGross');
      },
      vac = function (y) {
        return L(y, 'resVac') + L(y, 'commVac') - L(y, 'commFree') - L(y, 'commCredit');
      },
      ltl = function (y) {
        return L(y, 'ltl');
      },
      con = function (y) {
        return L(y, 'concess') + L(y, 'commFree');
      },
      bad = function (y) {
        return L(y, 'bad') + L(y, 'commCredit');
      },
      oth = function (y) {
        return L(y, 'other');
      };
    var net = sum([gpr, gprc, vac, ltl, con, bad]),
      egr = sum([net, oth]),
      ctl = function (y) {
        return L(y, 'ctrlOpex');
      },
      ins = function (y) {
        return L(y, 'insurance');
      },
      tax = function (y) {
        return L(y, 'taxes');
      },
      mg = function (y) {
        return L(y, 'mgmt');
      },
      opx = sum([ctl, ins, tax, mg]),
      noib = sum([egr, opx]),
      res = function (y) {
        return L(y, 'reserves');
      },
      noi = sum([noib, res]),
      cx = function (y) {
        return -capex(y);
      },
      cfb = sum([noi, cx]),
      cfa = sum([cfb, ds]),
      eq = sum([cfa, fee]);
    /* Argus layout (Cash Flow, Detailed Lines). Net Operating Income is before capital reserves, as in Argus; reserves sit with leasing costs and capital expenditures below it.
     Every figure is the engine's line or a sum of them: Effective Gross Revenue, NOI before reserves, Cash Flow Before and After Debt Service are the same sums as before. */
    var sched = sum([gpr, gprc, ltl, con]),
      pgr = sum([sched, oth]),
      capItems = function (y) {
        return cx(y) - leasing(y);
      },
      totCap = sum([capItems, res]),
      totLC = sum([leasing, capItems, res]);
    SEC('Rental Revenue');
    R('Potential Base Rent - Residential', gpr);
    R('Potential Base Rent and Recoveries - Retail', gprc);
    R('Loss to Lease', ltl);
    R('Free Rent', con);
    R('Scheduled Base Rent', sched, 'sub');
    SEC('Other Revenue');
    R('Other Income', oth);
    R('Potential Gross Revenue', pgr, 'sub');
    R('General Vacancy', vac);
    R('Credit Loss', bad);
    R('Effective Gross Revenue', egr, 'tot');
    SEC('Operating Expenses');
    R('Real Estate Taxes', tax);
    R('Insurance', ins);
    R('Controllable Operating Expenses', ctl);
    R('Management Fee', mg);
    R('Total Operating Expenses', opx, 'sub');
    R('Net Operating Income', noib, 'tot key');
    if (lk) {
      SEC('Leasing Costs');
      R('Tenant Improvements', tiF);
      R('Leasing Commissions', lcF);
      R('Total Leasing Costs', leasing, 'sub');
    }
    SEC('Capital Expenditures');
    R('Capital Expenditures', capItems);
    R('Capital Reserves', res);
    R('Total Capital Expenditures', totCap, 'sub');
    if (lk) R('Total Leasing & Capital Costs', totLC, 'sub');
    R('Cash Flow Before Debt Service', cfb, 'tot');
    if (hasDebt) {
      SEC('Debt Service');
      R('Interest Payments', intr);
      R('Principal Payments', prin);
      R('Total Debt Service', ds, 'sub');
    }
    R('Cash Flow After Debt Service', cfa, 'tot');
    R('Asset Management Fee', fee);
    R('Cash Flow Available for Distribution', eq, 'tot key');
    SEC('Sale (final year)');
    R('Gross Sale Price', sale);
    R('Selling Costs', cost);
    R('Net Sales Price', nsp, 'sub');
    R('Disposition Fee', dispo);
    R('Loan Payoff', payoff);
    R('Proceeds from Sale', sum([sale, cost, dispo, payoff]), 'tot key');
    var head =
      fcRow(arr.length, 2) +
      '<tr><th>' +
      (mode === 'total' ? 'Dollars' : mode === 'unit' ? 'Dollars per unit' : 'Dollars per GSF') +
      '</th>' +
      arr
        .map(function (a) {
          return '<th class="r">Year ' + a.y + '</th>';
        })
        .join('') +
      '<th class="r">Total</th><th class="r">Y1 % of EGR</th></tr>' +
      '<tr class="rp-pe"><th>For the years ending</th>' +
      arr
        .map(function (a) {
          return '<th class="r">' + esc(periodEnd(s, a.y)) + '</th>';
        })
        .join('') +
      '<th></th><th></th></tr>';
    /* LEVEL OF DETAIL. By category is the report as it has always been. Summary keeps the totals (and the lines that add up to them). By tenant puts each tenant under the lines it feeds, from the lease schedule; the table's own lines and totals are the same at every level. */
    var lvl = detail === 'sum' || detail === 'ten' ? detail : 'cat',
      det =
        lvl === 'ten' && ac.lease && ac.lease.byT && (ac.lease.tenants || []).length
          ? tenantDetail(s, ac, rows, L)
          : null;
    if (lvl === 'ten' && !det) lvl = 'cat';
    var ys = arr.map(function (a) {
        return a.y;
      }),
      d = mode === 'gsf' ? 2 : 0,
      shown = rows.filter(function (r) {
        return !zeroLine(r, ys);
      });
    if (lvl === 'sum') {
      var KEEP = { 'Other Income': 1, 'General Vacancy': 1, 'Credit Loss': 1 },
        keep = function (q) {
          return !q.sec && (/\b(sub|tot)\b/.test(q.cls) || KEEP[q.label]);
        };
      shown = shown.filter(function (r, i) {
        if (!r.sec) return keep(r);
        for (var j = i + 1; j < shown.length && !shown[j].sec; j++) if (keep(shown[j])) return true;
        return false;
      });
    }
    var e1 = egr(1),
      vals = function (r) {
        return arr.map(function (a) {
          return r.f(a.y) / per;
        });
      },
      cells = function (r) {
        var v = vals(r),
          tot = v.reduce(function (t, x) {
            return t + x;
          }, 0);
        return (
          v
            .map(function (x) {
              return '<td class="r">' + money(x, d) + '</td>';
            })
            .join('') +
          '<td class="r">' +
          money(tot, d) +
          '</td><td class="r dim">' +
          (e1 ? pct(r.f(1) / e1, 1) : '-') +
          '</td>'
        );
      };
    var body = shown
      .map(function (r) {
        if (r.sec)
          return (
            '<tr class="sec"><td>' + esc(r.sec) + '</td><td colspan="' + (n + 2) + '"></td></tr>'
          ); /* label in its own cell so the rule between labels and figures runs unbroken */
        var kd = det && det.kids[r.label],
          out = kd
            ? '<tr class="' +
              r.cls +
              ' cf-par" data-pid="' +
              kd.pid +
              '"><td class="cf-tg" onclick="bkCfToggle(this)"><span class="cf-btn" role="button" tabindex="0" aria-expanded="true" onkeydown="bkCfKey(event,this)">' +
              esc(r.label) +
              '</span></td>' +
              cells(r) +
              '</tr>'
            : '<tr class="' + r.cls + '"><td>' + esc(r.label) + '</td>' + cells(r) + '</tr>';
        if (kd)
          out += kd.rows
            .filter(function (k) {
              return k.cls === 'cf-h' || !zeroLine({ f: k.f }, ys);
            })
            .map(function (k) {
              var hd = k.cls === 'cf-h';
              return (
                '<tr class="' +
                k.cls +
                '" data-p="' +
                k.p +
                '"' +
                (k.inn ? ' data-in="' + k.inn + '"' : '') +
                (hd ? ' data-sg="' + k.sg + '"' : '') +
                '><td' +
                (hd ? ' class="cf-tg" onclick="bkCfToggle(this)"' : '') +
                '>' +
                (hd
                  ? '<span class="cf-btn" role="button" tabindex="0" aria-expanded="true" onkeydown="bkCfKey(event,this)">' +
                    esc(k.label) +
                    '</span>'
                  : esc(k.label)) +
                (k.src ? '<span class="cf-src">' + esc(k.src) + '</span>' : '') +
                '</td>' +
                cells(k) +
                '</tr>'
              );
            })
            .join('');
        return out;
      })
      .join('');
    return {
      html:
        '<table class="rp-tbl" id="rp-cashflow"' +
        (lvl === 'cat' ? '' : ' data-level="' + lvl + '"') +
        '><thead>' +
        head +
        '</thead><tbody>' +
        body +
        '</tbody></table>',
      ties: det ? det.ties : null,
      level: lvl,
      rows: rows,
      arr: arr,
      f: {
        egr: egr,
        noi: noi,
        cfb: cfb,
        cfa: cfa,
        eq: eq,
        opx: opx,
        noib: noib,
        net: net,
        saleNet: sum([sale, cost, dispo, payoff]),
        sched: sched,
        pgr: pgr,
        vac: vac,
        bad: bad,
        oth: oth,
        res: res,
        capItems: capItems,
        totCap: totCap,
        totLC: totLC,
        leasing: leasing,
        ti: tiF,
        lc: lcF,
        intr: intr,
        prin: prin,
        ds: ds,
        fee: fee,
        nsp: nsp,
        dispo: dispo,
        payoff: payoff
      }
    };
  }
  /* LEVEL OF DETAIL, By tenant: each tenant under the report lines it feeds, from the same lease-schedule series the Lease Audit Report reads (ac.lease.byT, the tenant list, and its bridge: Absorption and Turnover
   Vacancy is the retail vacancy less the general vacancy allowance). Nothing is recomputed here. A group is shown only when its rows add up to the report's own line in every year, to the dollar; a line whose rows do not
   add up stays one line and the ties note says so. Vacancy is not shared out among tenants (the engine grosses occupied space up to full occupancy), so it is one row inside its line. */
  function tenantDetail(s, ac, rows, L) {
    var LM = ac.lease,
      ten = LM.tenants,
      hm = ac.holdMonths,
      ys = ac.arr.map(function (a) {
        return a.y;
      }),
      yr = function (a, y) {
        return sumYear(a, y, hm);
      };
    var gv = function (y) {
        return -yr(LM.genVac || [], y);
      },
      vacTot = function (y) {
        return L(y, 'commVac') - L(y, 'commFree') - L(y, 'commCredit');
      },
      at = function (y) {
        return vacTot(y) - gv(y);
      };
    var nz = function (f) {
      return ys.some(function (y) {
        return Math.abs(f(y)) >= 0.5;
      });
    };
    var chip = function (t) {
      var z = (s.leases || [])[t.i] || {};
      return z.suite && String(t.name).indexOf(String(z.suite)) < 0 ? 'Ste ' + z.suite : '';
    };
    var rentBF = function (B, y) {
        return yr(B.rent, y) + yr(B.free, y);
      },
      rec = function (B, y) {
        return yr(B.rec, y);
      },
      free = function (B, y) {
        return -yr(B.free, y);
      },
      ti = function (B, y) {
        return -yr(B.ti, y);
      },
      lc = function (B, y) {
        return -yr(B.lc, y);
      };
    var sumOf = function (g) {
      return function (y) {
        return ten.reduce(function (t, x, i) {
          return t + g(LM.byT[i], y);
        }, 0);
      };
    };
    var each = function (pid, inn, g) {
      return ten
        .map(function (t, i) {
          var f = function (y) {
            return g(LM.byT[i], y);
          };
          return nz(f) ? { label: t.name, f: f, cls: 'cf-t', p: pid, inn: inn, src: chip(t) } : null;
        })
        .filter(Boolean);
    };
    var row = function (label, f, pid) {
      return { label: label, f: f, cls: 'cf-t', p: pid };
    };
    var kids = {},
      ties = { ok: true, bad: [], pbr: null },
      pi = 0;
    var parentF = function (label) {
      for (var i = 0; i < rows.length; i++) if (rows[i].label === label) return rows[i].f;
      return null;
    };
    var add = function (label, parts, build) {
      var pf = parentF(label);
      if (!pf) return;
      var pid = 'cf' + pi++,
        worst = 0,
        wy = 0;
      ys.forEach(function (y) {
        var df = Math.abs(
          pf(y) -
            parts.reduce(function (t, f) {
              return t + f(y);
            }, 0)
        );
        if (df > worst) {
          worst = df;
          wy = y;
        }
      });
      if (worst > 1.5) {
        ties.ok = false;
        ties.bad.push({ label: label, year: wy, diff: worst });
        return;
      }
      var rs = build(pid);
      if (rs.length) kids[label] = { pid: pid, rows: rs };
      return pf;
    };
    var negAt = function (y) {
        return -at(y);
      },
      conc = function (y) {
        return L(y, 'concess');
      },
      resVac = function (y) {
        return L(y, 'resVac');
      };
    var pf = add('Potential Base Rent and Recoveries - Retail', [sumOf(rentBF), sumOf(rec), negAt], function (pid) {
      return [
        { label: 'Base rent before free rent, by tenant', f: sumOf(rentBF), cls: 'cf-h', p: pid, sg: pid + 'a' }
      ].concat(
        each(pid, pid + 'a', rentBF),
        [{ label: 'Expense recoveries, by tenant', f: sumOf(rec), cls: 'cf-h', p: pid, sg: pid + 'b' }],
        each(pid, pid + 'b', rec),
        [row('Absorption and turnover vacancy (grossed up)', negAt, pid)]
      );
    });
    if (pf) ties.pbr = { rent: sumOf(rentBF)(1), rec: sumOf(rec)(1), vac: negAt(1), pot: pf(1) };
    add('Free Rent', [sumOf(free), conc], function (pid) {
      return each(pid, null, free).concat(nz(conc) ? [row('Residential concessions', conc, pid)] : []);
    });
    add('General Vacancy', [resVac, at, gv], function (pid) {
      return (nz(resVac) ? [row('Residential vacancy', resVac, pid)] : []).concat([
        row('Absorption and turnover vacancy', at, pid),
        row('General vacancy allowance', gv, pid)
      ]);
    });
    add('Tenant Improvements', [sumOf(ti)], function (pid) {
      return each(pid, null, ti);
    });
    add('Leasing Commissions', [sumOf(lc)], function (pid) {
      return each(pid, null, lc);
    });
    return { kids: kids, ties: ties };
  }
  /* one tenant on its own: the Lease Audit Report's lines for that tenant, laid out as the Cash Flow Report (years across, ending dates). Probability weighted at expiry, as the Lease Audit Report says. */
  function tenantCF(s, ac, i) {
    var LM = ac.lease,
      B = LM.byT[i],
      n = ac.arr.length,
      hm = ac.holdMonths,
      yr = function (a, y) {
        return sumYear(a, y, hm);
      };
    var line = function (label, f, cls) {
      var vals = ac.arr.map(function (a) {
          return f(a.y);
        }),
        tot = vals.reduce(function (t, v) {
          return t + v;
        }, 0);
      return (
        '<tr class="' +
        (cls || '') +
        '"><td>' +
        esc(label) +
        '</td>' +
        vals
          .map(function (v) {
            return '<td class="r">' + money(v) + '</td>';
          })
          .join('') +
        '<td class="r">' +
        money(tot) +
        '</td></tr>'
      );
    };
    var sec = function (label) {
      return '<tr class="sec"><td>' + esc(label) + '</td><td colspan="' + (n + 1) + '"></td></tr>';
    };
    var rent = function (y) {
        return yr(B.rent, y);
      },
      rc = function (y) {
        return yr(B.rec, y);
      },
      tI = function (y) {
        return -yr(B.ti, y);
      },
      lC = function (y) {
        return -yr(B.lc, y);
      };
    var heads =
      fcRow(n, 1) +
      '<tr><th>Dollars</th>' +
      ac.arr
        .map(function (a) {
          return '<th class="r">Year ' + a.y + '</th>';
        })
        .join('') +
      '<th class="r">Total</th></tr><tr class="rp-pe"><th>For the years ending</th>' +
      ac.arr
        .map(function (a) {
          return '<th class="r">' + esc(periodEnd(s, a.y)) + '</th>';
        })
        .join('') +
      '<th></th></tr>';
    return (
      '<table class="rp-tbl" id="rp-cashflow-tenant"><thead>' +
      heads +
      '</thead><tbody>' +
      sec('Rent') +
      line('Base Rent Before Free Rent', function (y) {
        return yr(B.rent, y) + yr(B.free, y);
      }) +
      line('Free Rent', function (y) {
        return -yr(B.free, y);
      }) +
      line('Base Rent Collected', rent, 'sub') +
      line('Expense Recoveries', rc) +
      line(
        'Total Rent Revenue',
        function (y) {
          return rent(y) + rc(y);
        },
        'sub'
      ) +
      sec('Leasing Costs') +
      line('Tenant Improvements', tI) +
      line('Leasing Commissions', lC) +
      line(
        'Total Leasing Costs',
        function (y) {
          return tI(y) + lC(y);
        },
        'sub'
      ) +
      line(
        'Net from this Lease',
        function (y) {
          return rent(y) + rc(y) + tI(y) + lC(y);
        },
        'tot'
      ) +
      '</tbody></table>'
    );
  }
  /* the ties note: the Year 1 sum written out, every year checked. A group that does not tie is named, with the amount. */
  function cfTieNote(t) {
    if (!t) return '';
    var bad = t.bad.length
      ? t.bad
          .map(function (b) {
            return esc(b.label) + ' (Year ' + b.year + ', ' + money(b.diff) + ')';
          })
          .join('; ')
      : '';
    var ln = function (a, v, cls) {
      return (
        '<div class="cf-sl' + (cls ? ' ' + cls : '') + '"><span>' + a + '</span><span>' + money(v) + '</span></div>'
      );
    };
    var sum = t.pbr
      ? '<div class="cf-sum">' +
        ln('Base rent before free rent, all tenants', t.pbr.rent) +
        ln('Expense recoveries, all tenants', t.pbr.rec) +
        ln('Absorption and turnover vacancy, grossed up to full occupancy', t.pbr.vac) +
        ln('Potential Base Rent and Recoveries - Retail (the report line)', t.pbr.pot, 'cf-sl-t') +
        '</div>'
      : '';
    return (
      '<details class="cf-tie' +
      (t.ok ? '' : ' cf-tie-bad') +
      '"><summary><span class="cf-pill">' +
      (t.ok ? 'Ties' : 'Check') +
      '</span><span class="cf-tie-t">' +
      (t.ok
        ? "Tenant detail adds up to the report's own lines in every year. Vacancy is one line, not split by tenant."
        : 'Tenant detail is not shown where it does not add up to the report line: ' +
          bad +
          '. The report itself is unchanged.') +
      '</span><span class="cf-more">How this ties</span></summary>' +
      '<div class="cf-tie-b">' +
      sum +
      '<p>Shown for Year 1; every year is checked, to the dollar. The engine prices occupied space and grosses it up to the whole schedule at full occupancy, so vacancy is one line here rather than under each tenant. The same vacancy comes off again under General Vacancy, together with any general vacancy allowance. The Lease Audit Report shows the same bridge in full.</p></div></details>'
    );
  }
  function sheetCF() {
    var s = bkLoad();
    if (isDev(s)) return sheetDevCF(s);
    var ac0 = safe(function () {
        return bkAnnualCF();
      }, null),
      tens = ac0 && ac0.lease && ac0.lease.byT && (ac0.lease.tenants || []).length ? ac0.lease.tenants : [],
      mode = OPT.cfMode || 'total';
    var lv = OPT.cfDetail === 'sum' || (OPT.cfDetail === 'ten' && tens.length) ? OPT.cfDetail : 'cat',
      one =
        tens.length &&
        OPT.cfFor != null &&
        OPT.cfFor !== '' &&
        tens.some(function (x) {
          return String(x.i) === String(OPT.cfFor);
        })
          ? String(OPT.cfFor)
          : '';
    var cf = cashFlow(s, lv),
      oneIdx =
        one === ''
          ? -1
          : tens.findIndex(function (x) {
              return String(x.i) === one;
            });
    var seg = [
      ['sum', 'Summary'],
      ['cat', 'By category']
    ]
      .concat(tens.length ? [['ten', 'By tenant']] : [])
      .map(function (o) {
        return (
          '<button type="button" class="' +
          (lv === o[0] ? 'on' : '') +
          '" aria-pressed="' +
          (lv === o[0]) +
          "\" onclick=\"bkRpOpt('cfDetail','" +
          o[0] +
          '\')">' +
          o[1] +
          '</button>'
        );
      })
      .join('');
    var lvlBar =
      '<div class="rp-bar cf-lvl">' +
      (oneIdx < 0
        ? '<span class="cf-lab">Level of detail</span><span class="bk-seg cf-seg" role="group" aria-label="Level of detail">' +
          seg +
          '</span>'
        : '') +
      (tens.length
        ? '<span class="cf-ctl"><label class="ae-unit">Report for </label><select class="ae-sel" onchange="bkRpOpt(\'cfFor\',this.value)"><option value="">Whole property</option>' +
          tens
            .map(function (x) {
              return (
                '<option value="' +
                esc(x.i) +
                '"' +
                (String(x.i) === one ? ' selected' : '') +
                '>' +
                esc(x.name) +
                '</option>'
              );
            })
            .join('') +
          '</select></span>'
        : '') +
      '</div>';
    var ctl =
      oneIdx < 0
        ? '<span class="cf-ctl"><label class="ae-unit">Show </label><select class="ae-sel" style="max-width:160px" onchange="bkRpOpt(\'cfMode\',this.value)"><option value="total"' +
          (mode === 'total' ? ' selected' : '') +
          '>Totals ($)</option><option value="unit"' +
          (mode === 'unit' ? ' selected' : '') +
          '>Dollars per unit</option><option value="gsf"' +
          (mode === 'gsf' ? ' selected' : '') +
          '>Dollars per GSF</option></select></span>'
        : '';
    var tbl = oneIdx >= 0 ? tenantCF(s, ac0, oneIdx) : cf.html,
      tie = oneIdx >= 0 ? '' : cfTieNote(cf.ties);
    return {
      title: 'Cash Flow Report',
      crumbs: 'Reports',
      desc: '',
      sidebar: '',
      meta: { Property: esc(s.name || 'Untitled'), Case: esc(s.scenarioCase || 'Base'), Years: cf.arr.length },
      main:
        '<div class="ae rp">' +
        lvlBar +
        bar(oneIdx >= 0 ? 'rp-cashflow-tenant' : 'rp-cashflow', ctl) +
        head(s, oneIdx >= 0 ? 'Cash Flow: ' + tens[oneIdx].name : 'Property Cash Flow') +
        tie +
        '<div style="overflow-x:auto">' +
        tbl +
        '</div><div class="ae-hint">Years run from the analysis begin date. Net operating income is before capital reserves, as in Argus; leasing costs, capital expenditures, capital reserves and debt service are below it. General vacancy is the model\'s vacancy and lease-up loss on rent (with a commercial lease schedule, retail downtime too). The sale appears in the final year.' +
        (oneIdx >= 0 ? " A tenant's figures are probability weighted at expiry, as in the Lease Audit Report." : '') +
        '</div></div>'
    };
  }
  window.bkCfToggle = function (el) {
    var tr = el.closest('tr'),
      tbl = tr.parentNode,
      pid = tr.getAttribute('data-pid'),
      sg = tr.getAttribute('data-sg'),
      shut = !tr.classList.contains('cf-shut'),
      btn = tr.querySelector('.cf-btn');
    tr.classList.toggle('cf-shut', shut);
    if (btn) btn.setAttribute('aria-expanded', shut ? 'false' : 'true');
    [].slice
      .call(tbl.querySelectorAll(pid ? 'tr[data-p="' + pid + '"]' : 'tr[data-in="' + sg + '"]'))
      .forEach(function (r) {
        var inner = r.getAttribute('data-in'),
          hide = shut;
        if (!shut && inner) {
          var h = tbl.querySelector('tr[data-sg="' + inner + '"]');
          if (h && h.classList.contains('cf-shut')) hide = true;
        }
        r.classList.toggle('cf-hide', hide);
      });
  };
  window.bkCfKey = function (e, el) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      window.bkCfToggle(el);
    }
  };
  window.bkRpCashFlow = function () {
    return cashFlow(bkLoad());
  };
  /* ---------- DEVELOPMENT CASH FLOW ---------- */
  /* A development's cash flow, years across, from the two series the development engine already keeps: the monthly funding ledger (bkDevFundingV10: costs, loan draws, capitalized interest, equity) and the monthly returns
   (bkMonthlyReturns: operations, takeout, sale, equity cash flow). Each line is one engine field summed over the model year, so the funding side ties to the cost side every year and the last line is the engine's cash flow to equity. */
  function devCF(s) {
    var f = bkDevFundingV10(),
      mr = bkMonthlyReturns(),
      rows = mr.rows || [],
      n = Math.max(1, Math.ceil(rows.length / 12)),
      yrs = [];
    for (var i = 1; i <= n; i++) yrs.push(i);
    var Fm = function (y, k) {
        var t = 0;
        (f.months || []).forEach(function (m) {
          if (Math.ceil(m.mo / 12) === y) t += num(m[k]);
        });
        return t;
      },
      Rm = function (y, k) {
        var t = 0;
        rows.forEach(function (r) {
          if (r.y === y) t += num(r[k]);
        });
        return t;
      };
    var lines = [],
      R = function (label, g, cls) {
        lines.push({ label: label, f: g, cls: cls || '' });
      },
      SEC = function (label) {
        lines.push({ sec: label });
      },
      sum = function (fs) {
        return function (y) {
          return fs.reduce(function (t, g) {
            return t + g(y);
          }, 0);
        };
      };
    var land = function (y) {
        return Fm(y, 'land');
      },
      hard = function (y) {
        return Fm(y, 'hard');
      },
      soft = function (y) {
        return Fm(y, 'soft');
      },
      lease = function (y) {
        return Fm(y, 'lease');
      },
      fees = function (y) {
        return Fm(y, 'fees') + Fm(y, 'unused');
      },
      resF = function (y) {
        return Fm(y, 'resFund');
      },
      capI = function (y) {
        return Fm(y, 'capInt');
      },
      cashI = function (y) {
        return Fm(y, 'excess');
      };
    var costs = sum([land, hard, soft, lease, fees, resF, capI, cashI]),
      eqD = function (y) {
        return Rm(y, 'equityDraw');
      },
      draw = function (y) {
        return Fm(y, 'loanDraw');
      },
      resA = function (y) {
        return Fm(y, 'resLease') + Fm(y, 'resInt');
      },
      funds = sum([eqD, draw, capI, resA]);
    var noi = function (y) {
        return Rm(y, 'noi');
      },
      fee = function (y) {
        return -Rm(y, 'assetFee');
      },
      lcap = function (y) {
        return -Rm(y, 'leaseCap');
      },
      ds = function (y) {
        return -Rm(y, 'ds');
      },
      cfa = sum([noi, fee, lcap, ds]);
    var gross = function (y) {
        return Rm(y, 'grossSale');
      },
      selling = function (y) {
        return -(Rm(y, 'grossSale') - Rm(y, 'sale'));
      },
      nsp = sum([gross, selling]),
      dispo = function (y) {
        return -Rm(y, 'dispoFee');
      },
      payoff = function (y) {
        return -Rm(y, 'payoff');
      },
      saleNet = sum([nsp, dispo, payoff]);
    var take = function (y) {
        return Rm(y, 'refi');
      },
      takeEq = function (y) {
        return -Rm(y, 'refiEq');
      },
      resO = function (y) {
        return Rm(y, 'resOp') + Rm(y, 'resRelease');
      },
      eqOut = function (y) {
        return -Rm(y, 'equityDraw');
      };
    var net = sum([eqOut, takeEq, cfa, take, saleNet, resO]);
    SEC('Development Costs');
    R('Land and Acquisition', land);
    R('Hard Costs', hard);
    R('Soft Costs', soft);
    R('Lease-Up Operating Deficit', lease);
    R('Financing Fees', fees);
    R('Reserves Funded', resF);
    R('Construction Interest Capitalized', capI);
    R('Construction Interest Paid in Cash', cashI);
    R('Total Development Costs', costs, 'tot');
    SEC('Funding of Development Costs');
    R('Equity Contributions', eqD);
    R('Construction Loan Draws', draw);
    R('Interest Capitalized into the Loan', capI);
    R('Operating Reserve Applied', resA);
    R('Total Funding', funds, 'tot');
    R(
      'Total Funding less Total Development Costs',
      function (y) {
        return funds(y) - costs(y);
      },
      'dim'
    );
    SEC('Operations');
    R('Net Operating Income', noi);
    R('Asset Management Fee', fee);
    R('Leasing Capital', lcap);
    R('Debt Service', ds);
    R('Cash Flow After Debt Service', cfa, 'sub');
    SEC('Takeout and Sale');
    R('Permanent Loan Proceeds after Construction Payoff', take);
    R('Gross Sale Price', gross);
    R('Selling Costs', selling);
    R('Net Sales Price', nsp, 'sub');
    R('Disposition Fee', dispo);
    R('Loan Payoff', payoff);
    R('Proceeds from Sale', saleNet, 'sub');
    SEC('Cash Flow to Equity');
    R('Equity Contributions - Development', eqOut);
    R('Equity Contributions - Takeout', takeEq);
    R('Cash Flow After Debt Service', cfa);
    R('Permanent Loan Proceeds after Construction Payoff', take);
    R('Proceeds from Sale', saleNet);
    R('Operating Reserve Applied and Released', resO);
    R('Net Cash Flow to Equity', net, 'tot key');
    SEC('Contributions and Distributions');
    R('Total Contributions', function (y) {
      return -Rm(y, 'wfContrib');
    });
    R('Total Distributions', function (y) {
      return Rm(y, 'wfDist');
    });
    R(
      'Net Cash Flow to Equity',
      function (y) {
        return Rm(y, 'wfDist') - Rm(y, 'wfContrib');
      },
      'sub'
    );
    var endOf = function (y) {
      var last = null;
      rows.forEach(function (r) {
        if (r.y === y) last = r;
      });
      var d = last && last.dt ? new Date(last.dt) : null;
      return d && isFinite(d.getTime()) ? MON[d.getMonth()] + '-' + d.getFullYear() : '';
    };
    var body = lines
      .filter(function (r) {
        return !zeroLine(r, yrs);
      })
      .map(function (r) {
        if (r.sec) return '<tr class="sec"><td>' + esc(r.sec) + '</td><td colspan="' + (n + 1) + '"></td></tr>';
        var vals = yrs.map(function (y) {
            return r.f(y);
          }),
          tot = vals.reduce(function (t, v) {
            return t + v;
          }, 0),
          bad =
            r.cls === 'dim' &&
            vals.some(function (v) {
              return Math.abs(v) > 1;
            });
        return (
          '<tr class="' +
          (r.cls + (bad ? ' rp-bad' : '')).trim() +
          '"><td>' +
          esc(r.label) +
          '</td>' +
          vals
            .map(function (v) {
              return '<td class="r">' + money(v) + '</td>';
            })
            .join('') +
          '<td class="r">' +
          money(tot) +
          '</td></tr>'
        );
      })
      .join('');
    var head =
      fcRow(yrs.length, 1) +
      '<tr><th>Dollars</th>' +
      yrs
        .map(function (y) {
          return '<th class="r">Year ' + y + '</th>';
        })
        .join('') +
      '<th class="r">Total</th></tr><tr class="rp-pe"><th>For the years ending</th>' +
      yrs
        .map(function (y) {
          return '<th class="r">' + esc(endOf(y)) + '</th>';
        })
        .join('') +
      '<th></th></tr>';
    return {
      html: '<table class="rp-tbl" id="rp-devcf"><thead>' + head + '</thead><tbody>' + body + '</tbody></table>',
      lines: lines,
      years: yrs,
      endOf: endOf,
      Rm: Rm,
      Fm: Fm,
      mr: mr,
      fund: f,
      f: {
        costs: costs,
        funds: funds,
        net: net,
        cfa: cfa,
        saleNet: saleNet,
        eqD: eqD,
        draw: draw,
        capI: capI,
        land: land,
        hard: hard,
        soft: soft,
        lease: lease,
        fees: fees,
        resF: resF,
        cashI: cashI,
        resA: resA,
        noi: noi,
        fee: fee,
        lcap: lcap,
        ds: ds,
        gross: gross,
        selling: selling,
        nsp: nsp,
        dispo: dispo,
        payoff: payoff,
        take: take,
        takeEq: takeEq,
        resO: resO
      }
    };
  }
  function sheetDevCF(s) {
    var d = devCF(s),
      mr = d.mr,
      u = mr.u || {},
      x = d.fund;
    var sum = [
      ['IRR (Unleveraged)', pct(u.irr), 'project cost, operations and sale, with no loan'],
      ['IRR (Leveraged)', pct(mr.irr), 'multiple ' + num(mr.moic).toFixed(2) + 'x on the equity called'],
      ['Total Development Cost', money(x.levered), 'budget, fees and capitalized interest'],
      ['Construction Loan', money(x.commit), pct(num(s.conLTC), 0) + ' of cost, ' + pct(num(s.conRate), 2)],
      ['Profit to Equity', money(num(mr.dist) - num(mr.contrib)), 'distributions less contributions']
    ];
    return {
      title: 'Cash Flow Report',
      crumbs: 'Reports',
      desc: '',
      sidebar: '',
      meta: { Property: esc(s.name || 'Untitled'), Case: esc(s.scenarioCase || 'Base'), Years: d.years.length },
      main:
        '<div class="ae rp">' +
        bar('rp-devcf') +
        head(s, 'Development Cash Flow') +
        '<div style="overflow-x:auto">' +
        d.html +
        '</div>' +
        '<div class="rp-sec">Return Summary</div><table class="rp-tbl" id="rp-devsum"><tbody>' +
        sum
          .map(function (r) {
            return (
              '<tr><td>' + esc(r[0]) + '</td><td class="r">' + r[1] + '</td><td class="dim">' + esc(r[2]) + '</td></tr>'
            );
          })
          .join('') +
        '</tbody></table>' +
        '<div class="ae-hint">Years run from the analysis begin date. The costs are the development budget as it falls month by month, with the construction loan\'s financing fees and the interest the loan capitalizes; the funding lines (equity, loan draws, capitalized interest, the operating reserve) add to the same total every year. Operations begin at stabilization, the permanent loan pays off the construction loan (equity makes up any shortfall), and the sale is in the final year. Contributions and distributions are counted month by month, never netted across months: a lease-up shortfall the partners fund is a contribution, and the net row at the foot equals Net Cash Flow to Equity above.</div>' +
        '<div class="ae-row"><button class="ae-btn" onclick="showSheet(\'Dev Schedule\')">Dev Schedule</button><button class="ae-btn" onclick="showSheet(\'Dev Draws\')">Dev Draws</button><button class="ae-btn" onclick="showSheet(\'Property CF\')">Property CF</button></div></div>'
    };
  }
  window.bkRpDevCashFlow = function () {
    return devCF(bkLoad());
  };

  /* ---------- SOURCES AND USES ---------- */
  /* A development's Sources and Uses by year, in Argus's layout. Every line is a line the development cash flow already carries (devCF: the funding months of bkDevFundingV10 and the monthly returns rows)
   or the takeout's own figures (bkDevTakeoutV11: the permanent loan, its fee and the construction loan it retires, in the takeout year). Total Sources and Total Uses are summed separately, never
   balanced against each other, and the last row is their difference. */
  function devSU(s) {
    var d = devCF(s),
      F = d.f,
      Rm = d.Rm,
      yrs = d.years,
      mr = d.mr,
      tk =
        safe(function () {
          return bkDevTakeoutV11();
        }, null) || {};
    var ty = tk.takeoutInHold && num(tk.permLoan) > 0 ? Math.ceil(num(tk.stab) / 12) : 0,
      T = function (v) {
        return function (y) {
          return y === ty ? num(v) : 0;
        };
      },
      neg = function (g) {
        return function (y) {
          return -g(y);
        };
      };
    var rows = [],
      R = function (label, f, cls) {
        rows.push({ label: label, f: f, cls: cls || '' });
      },
      SEC = function (label) {
        rows.push({ sec: label });
      },
      sum = function (fs) {
        return function (y) {
          return fs.reduce(function (t, g) {
            return t + g(y);
          }, 0);
        };
      };
    var perm = T(tk.permLoan),
      conRet = T(tk.conPayoff),
      permFee = T(tk.permFee),
      eq0 = F.eqD,
      req = function (y) {
        return Rm(y, 'wfContrib') - Rm(y, 'equityDraw');
      },
      dist = function (y) {
        return Rm(y, 'wfDist');
      };
    var defSrc = sum([F.noi, F.draw, F.capI, perm, F.resA, F.resO, F.nsp]),
      totSrc = sum([defSrc, eq0, req]);
    var defUse = sum([
        F.land,
        F.hard,
        F.soft,
        F.lease,
        F.fees,
        F.resF,
        F.capI,
        F.cashI,
        conRet,
        permFee,
        neg(F.ds),
        neg(F.lcap),
        neg(F.fee),
        neg(F.dispo),
        neg(F.payoff)
      ]),
      totUse = sum([defUse, dist]);
    SEC('Sources of Capital');
    R('Net Operating Income', F.noi);
    R('Construction Loan Draws', F.draw);
    R('Interest Capitalized into the Loan', F.capI);
    R('Permanent Loan Proceeds', perm);
    R('Reserve Draws during Development', F.resA);
    R('Operating Reserve Applied and Released', F.resO);
    R('Net Proceeds From Sale', F.nsp);
    R('Defined Sources of Capital', defSrc, 'sub');
    R('Initial Equity Contribution', eq0);
    R('Required Equity Contributions', req);
    R('Total Sources of Capital', totSrc, 'tot');
    SEC('Uses of Capital');
    R('Land and Acquisition', F.land);
    R('Hard Costs', F.hard);
    R('Soft Costs', F.soft);
    R('Lease-Up Operating Deficit', F.lease);
    R('Financing Fees', F.fees);
    R('Reserves Funded', F.resF);
    R('Construction Interest Capitalized', F.capI);
    R('Construction Interest Paid in Cash', F.cashI);
    R('Construction Loan Retired at Takeout', conRet);
    R('Permanent Loan Fees', permFee);
    R('Total Debt Service', neg(F.ds));
    R('Leasing Capital', neg(F.lcap));
    R('Asset Management Fee', neg(F.fee));
    R('Disposition Fee', neg(F.dispo));
    R('Debt Retirement at Sale', neg(F.payoff));
    R('Defined Uses of Capital', defUse, 'sub');
    R('Cash Flow Distributions', dist);
    R('Total Uses of Capital', totUse, 'tot');
    R(
      'Total Sources less Total Uses',
      function (y) {
        return totSrc(y) - totUse(y);
      },
      'dim'
    );
    return {
      d: d,
      rows: rows,
      years: yrs,
      mr: mr,
      tk: tk,
      takeYear: ty,
      totSrc: totSrc,
      totUse: totUse,
      eq0: eq0,
      req: req
    };
  }
  window.bkRpDevSU = function () {
    return devSU(bkLoad());
  };
  function sheetDevSU(s) {
    var c = devSU(s),
      yrs = c.years,
      n = yrs.length,
      u = c.mr.u || {},
      um = unitMode(s);
    var head2 =
      fcRow(n, 1) +
      '<tr><th>' +
      um.lab +
      '</th>' +
      yrs
        .map(function (y) {
          return '<th class="r">Year ' + y + '</th>';
        })
        .join('') +
      '<th class="r">Total</th></tr><tr class="rp-pe"><th>For the years ending</th>' +
      yrs
        .map(function (y) {
          return '<th class="r">' + esc(c.d.endOf(y)) + '</th>';
        })
        .join('') +
      '<th></th></tr>';
    var body = c.rows
      .filter(function (r) {
        return !zeroLine(r, yrs);
      })
      .map(function (r) {
        if (r.sec) return '<tr class="sec"><td>' + esc(r.sec) + '</td><td colspan="' + (n + 1) + '"></td></tr>';
        var vals = yrs.map(function (y) {
            return r.f(y);
          }),
          tot = vals.reduce(function (t, v) {
            return t + v;
          }, 0),
          tie = r.cls === 'dim',
          bad =
            tie &&
            vals.some(function (v) {
              return Math.abs(v) > 1;
            });
        return (
          '<tr class="' +
          r.cls +
          (bad ? ' rp-bad' : '') +
          '"><td>' +
          esc(r.label) +
          '</td>' +
          vals
            .map(function (v) {
              return (
                '<td class="r">' +
                (tie ? money(Math.abs(v) < 0.5 ? 0 : v / um.per, um.d) : money(v / um.per, um.d)) +
                '</td>'
              );
            })
            .join('') +
          '<td class="r">' +
          money(tie && Math.abs(tot) < 0.5 ? 0 : tot / um.per, um.d) +
          '</td></tr>'
        );
      })
      .join('');
    var irr =
      '<tr class="sec"><td>Annual IRR</td><td colspan="' +
      (n + 1) +
      '"></td></tr><tr class="tot key"><td>IRR (Unleveraged)</td>' +
      yrs
        .map(function (y, i) {
          return '<td class="r">' + (i === n - 1 ? pct(u.irr) : '') + '</td>';
        })
        .join('') +
      '<td></td></tr><tr class="tot key"><td>IRR (Leveraged)</td>' +
      yrs
        .map(function (y, i) {
          return '<td class="r">' + (i === n - 1 ? pct(c.mr.irr) : '') + '</td>';
        })
        .join('') +
      '<td></td></tr>';
    return {
      title: 'Sources and Uses Report',
      crumbs: 'Reports',
      desc: '',
      sidebar: '',
      meta: { Property: esc(s.name || 'Untitled'), Case: esc(s.scenarioCase || 'Base'), Years: n },
      main:
        '<div class="ae rp">' +
        bar('rp-su', unitCtl(um)) +
        head(s, 'Development Sources and Uses') +
        '<div style="overflow-x:auto"><table class="rp-tbl" id="rp-su"><thead>' +
        head2 +
        '</thead><tbody>' +
        body +
        irr +
        '</tbody></table></div>' +
        '<div class="ae-hint">Every line is a line of the Development Cash Flow or of the takeout. Sources are net operating income, the construction loan as it is drawn (and the interest it capitalizes), the permanent loan at the takeout, the reserves as they are drawn and released, the net sales price, and the equity: the initial equity contribution is ' +
        esc(bkCapNameSafe('closingEquity', true)) +
        ', and the required contributions are the capital called after it (a takeout shortfall, a lease-up shortfall), so the two together are ' +
        esc(bkCapNameSafe('totalContributedEquity', true)) +
        ". Uses are the development budget as it falls, the construction loan the permanent loan retires, debt service, leasing capital, fees, the loan retired at the sale and what is distributed. The two totals are summed separately and the last row of the table is their difference. Lines that are zero in every year are left out. Results are the model's projected cash flows only.</div>" +
        '<div class="ae-row"><button class="ae-btn" onclick="showSheet(\'Sources & Uses\')">Funding plan (Sources &amp; Uses)</button><button class="ae-btn" onclick="showSheet(\'Dev Draws\')">Dev Draws</button><button class="ae-btn" onclick="showSheet(\'Cash Flow Report\')">Development Cash Flow</button></div></div>'
    };
  }
  function bkCapNameSafe(k, dev) {
    return typeof window.bkCapName === 'function'
      ? window.bkCapName(k, dev)
      : {
          closingEquity: dev ? 'Initial funding equity' : 'Closing equity',
          totalContributedEquity: 'Total contributed equity'
        }[k] || k;
  }
  /* Argus's Sources and Uses by year. Every line is the engine's own: the cash flow report's lines (cashFlow), the monthly returns rows (bkMonthlyReturns), the debt schedule (bkDebt) and the closing funding plan (bkFundingSummary). Nothing is a plug: Total Sources and Total Uses are summed separately and a last row shows their difference. */
  function suCalc(s) {
    var ac = bkAnnualCF(),
      n = ac.arr.length,
      d = safe(function () {
        return bkDebt();
      }, null),
      mr = bkMonthlyReturns(),
      fs = safe(function () {
        return bkFundingSummary();
      }, null),
      cf = cashFlow(s),
      F = cf.f;
    var hasDebt = !!(d && d.debtEnabled !== false),
      an = function (y, k) {
        return hasDebt && d.annual && d.annual[y - 1] ? num(d.annual[y - 1][k]) : 0;
      };
    var rowsY = function (y) {
        return (mr.rows || []).filter(function (r) {
          return r.y === y;
        });
      },
      sm = function (y, k) {
        return rowsY(y).reduce(function (t, r) {
          return t + num(r[k]);
        }, 0);
      };
    var closingUses = (fs && fs.uses) || [],
      loan = hasDebt ? num(d.loan) : 0,
      equity0 = fs ? num(fs.equity) : 0,
      price = num(s.purchasePrice),
      basis = -num(ac.initial);
    var refi = mr.refi || null,
      refiYear = refi && refi.month ? Math.ceil(num(refi.month) / 12) : 0,
      refiFee = refi ? num(refi.fee) : 0;
    var use = function (name) {
      var u = closingUses.filter(function (x) {
        return x[0] === name;
      })[0];
      return u ? num(u[1]) : 0;
    };
    var rows = [],
      R = function (label, f, cls) {
        rows.push({ label: label, f: f, cls: cls || '' });
      },
      SEC = function (label) {
        rows.push({ sec: label });
      },
      sum = function (fs_) {
        return function (y) {
          return fs_.reduce(function (t, f) {
            return t + f(y);
          }, 0);
        };
      };
    var noiS = function (y) {
        return F.noib(y);
      },
      debtIn = function (y) {
        return (y === 1 ? loan : 0) + an(y, 'draw');
      },
      eq0 = function (y) {
        return y === 1 ? equity0 : 0;
      },
      nsp = function (y) {
        return F.nsp(y);
      };
    var defSrc = sum([noiS, debtIn, eq0, nsp]),
      reqEq = function (y) {
        return sm(y, 'wfContrib') - eq0(y);
      },
      totSrc = sum([defSrc, reqEq]);
    var cl = function (name) {
        return function (y) {
          return y === 1 ? use(name) : 0;
        };
      },
      fees = function (y) {
        return (y === 1 ? use('Loan Origination Fee') : 0) + (y === refiYear ? refiFee : 0);
      };
    var ds = function (y) {
        return -F.ds(y);
      },
      ti = function (y) {
        return -F.ti(y);
      },
      lc = function (y) {
        return -F.lc(y);
      },
      cx = function (y) {
        return -F.capItems(y);
      },
      rs = function (y) {
        return -F.res(y);
      },
      am = function (y) {
        return -F.fee(y);
      },
      dp = function (y) {
        return -F.dispo(y);
      };
    var retire = function (y) {
        return an(y, 'payoff') + sm(y, 'payoff');
      },
      dist = function (y) {
        return sm(y, 'wfDist');
      };
    var other = [];
    closingUses.forEach(function (u) {
      if (['Purchase Price', 'Closing Costs', 'Acquisition Fee', 'Loan Origination Fee'].indexOf(u[0]) < 0)
        other.push(u[0]);
    });
    var defUse = sum(
        [cl('Purchase Price'), cl('Closing Costs'), cl('Acquisition Fee'), fees].concat(
          other.map(function (nm) {
            return cl(nm);
          }),
          [ds, ti, lc, cx, rs, am, dp, retire]
        )
      ),
      totUse = sum([defUse, dist]);
    SEC('Sources of Capital');
    R('Net Operating Income', noiS);
    R('Debt Funding Proceeds', debtIn);
    R('Initial Equity Contribution', eq0);
    R('Net Proceeds From Sale', nsp);
    R('Defined Sources of Capital', defSrc, 'sub');
    R('Required Equity Contributions', reqEq);
    R('Total Sources of Capital', totSrc, 'tot');
    SEC('Uses of Capital');
    R('Property Purchase Price', cl('Purchase Price'));
    R('Closing Costs', cl('Closing Costs'));
    R('Acquisition Fee', cl('Acquisition Fee'));
    R('Loan Fees', fees);
    other.forEach(function (nm) {
      R(nm.replace(/\s*\(.*\)\s*$/, ''), cl(nm));
    }); /* the funding plan's own line, without its parenthetical */
    R('Total Debt Service', ds);
    R('Tenant Improvements', ti);
    R('Leasing Commissions', lc);
    R('Capital Expenditures', cx);
    R('Capital Reserves', rs);
    R('Asset Management Fee', am);
    R('Disposition Fee', dp);
    R('Debt Retirement', retire);
    R('Defined Uses of Capital', defUse, 'sub');
    R('Cash Flow Distributions', dist);
    R('Total Uses of Capital', totUse, 'tot');
    R(
      'Total Sources less Total Uses',
      function (y) {
        return totSrc(y) - totUse(y);
      },
      'dim'
    );
    /* returns on the capital: Argus's cash-on-cash rows. Book value is the acquisition basis plus the leasing and capital costs paid to date (reserves are not capital cost here). */
    var cum = function (f, y) {
        var t = 0;
        for (var k = 1; k <= y; k++) t += f(k);
        return t;
      },
      book = function (y) {
        return (
          basis +
          cum(function (k) {
            return ti(k) + lc(k) + cx(k);
          }, y)
        );
      },
      run = function (y) {
        return equity0 + cum(reqEq, y);
      };
    var ret = [
      ['Unleveraged Cash on Cash Return', null],
      [
        'Cash to Purchase Price',
        function (y) {
          return price > 0 ? F.cfb(y) / price : null;
        },
        'p'
      ],
      [
        'NOI to Book Value',
        function (y) {
          return book(y) > 0 ? noiS(y) / book(y) : null;
        },
        'p'
      ],
      ['Leveraged Cash on Cash Return', null],
      [
        'Cash to Initial Equity',
        function (y) {
          return equity0 > 0 ? F.eq(y) / equity0 : null;
        },
        'p'
      ],
      ['Running Equity Balance', run, 'm'],
      [
        'Cash to Equity Balance',
        function (y) {
          return run(y) > 0 ? F.eq(y) / run(y) : null;
        },
        'p'
      ],
      [
        'Cumulative Total Purchase Price',
        function () {
          return price;
        },
        'm'
      ],
      ['Cumulative Total Book Value', book, 'm']
    ];
    return {
      ac: ac,
      n: n,
      mr: mr,
      F: F,
      rows: rows,
      ret: ret,
      equity0: equity0,
      loan: loan,
      price: price,
      basis: basis,
      book: book,
      run: run,
      sm: sm,
      an: an,
      refiYear: refiYear,
      totSrc: totSrc,
      totUse: totUse
    };
  }
  function sheetSU() {
    var s = bkLoad();
    var an = safe(function () {
      return window.BKReg ? window.BKReg.of(s) : null;
    }, null);
    if (isDev(s)) return sheetDevSU(s);
    if (an && an.id === 'refinance')
      return {
        title: 'Sources and Uses Report',
        crumbs: 'Reports',
        desc: '',
        sidebar: '',
        meta: { Property: esc(s.name) },
        main: '<div class="ae"><div class="ae-panel"><div class="ae-ph"><i>!</i>Refinancing</div><div class="ae-row"><span>A refinancing analysis has its own report: what the new loan pays off and what it leaves.</span><button class="ae-btn pri" onclick="showSheet(\'Refinance Report\')">Refinance Report</button></div></div></div>'
      };
    var c = suCalc(s),
      arr = c.ac.arr,
      n = c.n,
      um = unitMode(s);
    var head2 =
      fcRow(arr.length, 1) +
      '<tr><th>' +
      um.lab +
      '</th>' +
      arr
        .map(function (a) {
          return '<th class="r">Year ' + a.y + '</th>';
        })
        .join('') +
      '<th class="r">Total</th></tr><tr class="rp-pe"><th>For the years ending</th>' +
      arr
        .map(function (a) {
          return '<th class="r">' + esc(periodEnd(s, a.y)) + '</th>';
        })
        .join('') +
      '<th></th></tr>';
    var body = c.rows
      .map(function (r) {
        if (r.sec) return '<tr class="sec"><td>' + esc(r.sec) + '</td><td colspan="' + (n + 1) + '"></td></tr>';
        var vals = arr.map(function (a) {
            return r.f(a.y);
          }),
          tot = vals.reduce(function (t, v) {
            return t + v;
          }, 0),
          tie = r.cls === 'dim',
          bad =
            tie &&
            vals.some(function (v) {
              return Math.abs(v) > 1;
            });
        return (
          '<tr class="' +
          r.cls +
          (bad ? ' rp-bad' : '') +
          '"><td>' +
          esc(r.label) +
          '</td>' +
          vals
            .map(function (v) {
              return (
                '<td class="r">' +
                (tie ? money(Math.abs(v) < 0.5 ? 0 : v / um.per, um.d) : money(v / um.per, um.d)) +
                '</td>'
              );
            })
            .join('') +
          '<td class="r">' +
          money(tot / um.per, um.d) +
          '</td></tr>'
        );
      })
      .join('');
    var rb = c.ret
      .map(function (r) {
        if (!r[1]) return '<tr class="sec"><td>' + esc(r[0]) + '</td><td colspan="' + (n + 1) + '"></td></tr>';
        return (
          '<tr><td>' +
          esc(r[0]) +
          '</td>' +
          arr
            .map(function (a) {
              var v = r[1](a.y);
              return '<td class="r">' + (v == null ? '-' : r[2] === 'p' ? pct(v) : money(v / um.per, um.d)) + '</td>';
            })
            .join('') +
          '<td></td></tr>'
        );
      })
      .join('');
    var irr =
      '<tr class="sec"><td>Annual IRR</td><td colspan="' +
      (n + 1) +
      '"></td></tr><tr class="tot key"><td>IRR (Unleveraged)</td>' +
      arr
        .map(function (a, i) {
          return '<td class="r">' + (i === n - 1 ? pct(c.ac.irr) : '') + '</td>';
        })
        .join('') +
      '<td></td></tr><tr class="tot key"><td>IRR (Leveraged)</td>' +
      arr
        .map(function (a, i) {
          return '<td class="r">' + (i === n - 1 ? pct(c.mr.irr) : '') + '</td>';
        })
        .join('') +
      '<td></td></tr>';
    return {
      title: 'Sources and Uses Report',
      crumbs: 'Reports',
      desc: '',
      sidebar: '',
      meta: { Property: esc(s.name || 'Untitled'), Case: esc(s.scenarioCase || 'Base'), Years: n },
      main:
        '<div class="ae rp">' +
        bar('rp-su', unitCtl(um)) +
        head(s, 'Property Sources and Uses') +
        '<div style="overflow-x:auto"><table class="rp-tbl" id="rp-su"><thead>' +
        head2 +
        '</thead><tbody>' +
        body +
        rb +
        irr +
        '</tbody></table></div>' +
        '<div class="ae-hint">Every line is read from the model. Sources are net operating income (before capital reserves), the loan, the equity paid in at closing, the net sales price and the equity called after closing; uses are the closing costs, debt service, leasing and capital costs, reserves, fees, the loan retired and what is distributed. The two totals are summed separately, never balanced against each other, and the last row of the table is their difference. Closing equity and the capital called after it are the first two of the four capital measures (see Sources &amp; Uses). Cash to Purchase Price is cash flow before debt service over the purchase price; NOI to Book Value is net operating income over the acquisition basis plus the leasing and capital costs paid to date; Cash to Initial Equity and Cash to Equity Balance are cash flow available for distribution over closing equity and over closing equity plus the equity called to date. Results are the model\'s projected cash flows only.</div></div>'
    };
  }
  /* ---------- PRESENT VALUE ---------- */
  /* Argus's Present Value reports, unleveraged and leveraged, and a value matrix. The discounting is the engine's own XNPV (dated month-end cash flows, days / 365), split by year so the years add to the total: the totals equal the Valuation Report's present values at the same rate. The discount rate is a report option (it is not stored in the deal):
   the deal's reverse-solve target IRR when one is set, otherwise the unleveraged IRR to the nearest quarter point, so that at the middle rate the property is worth what was paid. */
  function pvCalc(s, base) {
    var ac = bkAnnualCF(),
      n = ac.arr.length,
      mr = bkMonthlyReturns(),
      d = safe(function () {
        return bkDebt();
      }, null),
      su = suCalc(s),
      hm = ac.holdMonths,
      last = hm - 1,
      rl = mr.rows[last] || {};
    var d0 = new Date(ac.acqDate),
      tt = function (j) {
        return bkDays(d0, bkMonthEnd(d0, j + 1)) / 365;
      },
      saleL = num(rl.sale) - num(rl.dispoFee) - num(rl.payoff),
      opsU = [],
      opsL = [];
    for (var j = 0; j < hm; j++) {
      opsU.push(num((ac.monthly[j] || {}).noi) - num((ac.capex || [])[j]));
      var r = mr.rows[j] || {};
      opsL.push(num(r.cf) + num(r.eqDraw) - (j === last ? saleL : 0));
    }
    var tEnd = tt(last),
      by = function (ops, rate) {
        var out = new Array(n).fill(0);
        for (var k = 0; k < hm; k++) out[Math.floor(k / 12)] += ops[k] / Math.pow(1 + rate, tt(k));
        return out;
      },
      disc = function (v, rate) {
        return v / Math.pow(1 + rate, tEnd);
      };
    var tgt = num(s.reverseSolveTargetIRR),
      b =
        base != null && base !== '' && isFinite(Number(base))
          ? Number(base)
          : tgt > 0
            ? tgt
            : isFinite(ac.irr)
              ? Math.round(ac.irr / 0.0025) * 0.0025
              : 0.1;
    b = Math.max(0.02, b);
    var rates = [-0.01, -0.005, 0, 0.005, 0.01].map(function (x) {
        return Math.max(0.005, b + x);
      }),
      hasDebt = !!(d && d.debtEnabled !== false);
    var netU = num(ac.netSale),
      debt0 = hasDebt ? num(d.loan) : 0,
      F = su.F,
      eq0 = d && isFinite(Number(d.equity)) ? Number(d.equity) : -num(ac.initial);
    var colsU = rates.map(function (r) {
        return { y: by(opsU, r), sale: disc(netU, r) };
      }),
      colsL = rates.map(function (r) {
        return { y: by(opsL, r), sale: disc(saleL, r) };
      });
    var cfU = ac.arr.map(function (a, i) {
        var t = 0;
        for (var k = i * 12; k < (i + 1) * 12 && k < hm; k++) t += opsU[k];
        return t;
      }),
      cfL = ac.arr.map(function (a, i) {
        var t = 0;
        for (var k = i * 12; k < (i + 1) * 12 && k < hm; k++) t += opsL[k];
        return t;
      });
    var caps = [-0.01, -0.005, 0, 0.005, 0.01].map(function (x) {
        return Math.max(0.01, num(s.exitCap) + x);
      }),
      saleAt = function (c) {
        return (num(ac.terminalNOI) / c) * (1 - num(s.saleCostPct));
      };
    var matrix = caps.map(function (c) {
      return {
        cap: c,
        v: rates.map(function (r, i) {
          return (
            colsU[i].y.reduce(function (t, v) {
              return t + v;
            }, 0) + disc(saleAt(c), r)
          );
        })
      };
    });
    return {
      eq0: eq0,
      ac: ac,
      n: n,
      mr: mr,
      su: su,
      F: F,
      rates: rates,
      base: b,
      colsU: colsU,
      colsL: colsL,
      cfU: cfU,
      cfL: cfL,
      netU: netU,
      saleL: saleL,
      debt0: debt0,
      d0: d0,
      caps: caps,
      matrix: matrix,
      tEnd: tEnd,
      saleAt: saleAt,
      disc: disc,
      by: by,
      opsU: opsU,
      opsL: opsL
    };
  }
  window.bkPvCalc = pvCalc;
  function sheetPV() {
    var s = bkLoad();
    var an = safe(function () {
      return window.BKReg ? window.BKReg.of(s) : null;
    }, null);
    if (isDev(s))
      return {
        title: 'Present Value Report',
        crumbs: 'Reports',
        desc: '',
        sidebar: '',
        meta: { Property: esc(s.name) },
        main: '<div class="ae"><div class="ae-panel"><div class="ae-ph"><i>!</i>Development</div><div class="ae-row"><span>A development is valued from its stabilized NOI, takeout and sale.</span><button class="ae-btn pri" onclick="showSheet(\'Returns\')">Returns</button><button class="ae-btn" onclick="showSheet(\'Refi / Recap\')">Refi / Recap</button></div></div></div>'
      };
    if (an && an.id === 'refinance')
      return {
        title: 'Present Value Report',
        crumbs: 'Reports',
        desc: '',
        sidebar: '',
        meta: { Property: esc(s.name) },
        main: '<div class="ae"><div class="ae-panel"><div class="ae-ph"><i>!</i>Refinancing</div><div class="ae-row"><span>A refinancing analysis has its own report.</span><button class="ae-btn pri" onclick="showSheet(\'Refinance Report\')">Refinance Report</button></div></div></div>'
      };
    var c = pvCalc(s, OPT.pvRate),
      n = c.n,
      R = c.rates,
      ac = c.ac,
      F = c.F,
      sum = function (a) {
        return a.reduce(function (t, v) {
          return t + v;
        }, 0);
      },
      nb = function (i) {
        var bv = c.su.book(i + 1);
        return bv > 0 ? F.noib(i + 1) / bv : null;
      };
    var capTxt = pct(num(s.exitCap)),
      startTxt = MON[c.d0.getMonth()] + '-' + c.d0.getFullYear(),
      rh = function (r) {
        return '<th class="r">P.V. of Cash Flow<br>@ ' + pct(r) + '</th>';
      };
    var opts =
      '<option value=""' +
      (OPT.pvRate == null || OPT.pvRate === '' ? ' selected' : '') +
      '>Auto (' +
      pct(c.base) +
      ')</option>';
    for (var q = 0.05; q <= 0.1501; q += 0.0025) {
      var qv = Math.round(q * 10000) / 10000;
      opts +=
        '<option value="' +
        qv +
        '"' +
        (OPT.pvRate != null && OPT.pvRate !== '' && Math.abs(Number(OPT.pvRate) - qv) < 1e-9 ? ' selected' : '') +
        '>' +
        pct(qv) +
        '</option>';
    }
    var ctl =
      '<label class="ae-unit">Middle discount rate </label><select class="ae-sel" style="max-width:150px" onchange="bkRpOpt(\'pvRate\',this.value)">' +
      opts +
      '</select>';
    var yrs = ac.arr.map(function (a, i) {
      return { y: a.y, pe: periodEnd(s, a.y), i: i };
    });
    var table = function (id, cfLabel, cols, cf, resale, resaleLabel, debtRow, totLabel, npvLabel, npvBasis) {
      var head =
        '<thead><tr><th>Analysis Period</th><th>Period Ending</th><th class="r">' +
        cfLabel +
        '</th>' +
        R.map(rh).join('') +
        '<th class="r">NOI to Book Value</th></tr></thead>';
      var body = yrs
        .map(function (r) {
          var v = nb(r.i);
          return (
            '<tr><td>Year ' +
            r.y +
            '</td><td>' +
            esc(r.pe) +
            '</td><td class="r">' +
            money(cf[r.i]) +
            '</td>' +
            cols
              .map(function (k) {
                return '<td class="r">' + money(k.y[r.i]) + '</td>';
              })
              .join('') +
            '<td class="r">' +
            (v == null ? '-' : pct(v)) +
            '</td></tr>'
          );
        })
        .join('');
      var ops = cols.map(function (k) {
          return sum(k.y);
        }),
        tot =
          '<tr class="sub"><td>Totals</td><td></td><td class="r">' +
          money(sum(cf)) +
          '</td>' +
          ops
            .map(function (v) {
              return '<td class="r">' + money(v) + '</td>';
            })
            .join('') +
          '<td></td></tr>';
      var rs =
        '<tr><td>' +
        resaleLabel +
        '</td><td></td><td class="r">' +
        money(resale) +
        '</td>' +
        cols
          .map(function (k) {
            return '<td class="r">' + money(k.sale) + '</td>';
          })
          .join('') +
        '<td></td></tr>';
      /* the opening loan is financing, not value to equity (the sale line is already net of the payoff), so it is shown as a memo below the NPV and is in no total */
      var db = debtRow
        ? '<tr class="dim"><td>Memo: Debt Balance as of ' +
          startTxt +
          ' (financing, not part of the equity present value)</td><td></td><td class="r">' +
          money(c.debt0) +
          '</td>' +
          cols
            .map(function () {
              return '<td class="r">' + money(c.debt0) + '</td>';
            })
            .join('') +
          '<td></td></tr>'
        : '';
      var tv = cols.map(function (k, i) {
          return ops[i] + k.sale;
        }),
        total =
          '<tr class="tot key"><td>' +
          totLabel +
          '</td><td></td><td></td>' +
          tv
            .map(function (v) {
              return '<td class="r">' + money(v) + '</td>';
            })
            .join('') +
          '<td></td></tr>';
      var npvRow =
        '<tr class="sub"><td>' +
        npvLabel +
        ' ' +
        money(npvBasis) +
        ')</td><td></td><td class="r">' +
        money(-npvBasis) +
        '</td>' +
        tv
          .map(function (v) {
            return '<td class="r">' + money(v - npvBasis) + '</td>';
          })
          .join('') +
        '<td></td></tr>';
      var dist =
        '<tr class="sec"><td>Percentage Value Distribution</td><td colspan="' +
        (R.length + 3) +
        '"></td></tr><tr><td>Income</td><td></td><td></td>' +
        cols
          .map(function (k, i) {
            var g = ops[i] + k.sale;
            return '<td class="r">' + (g ? pct(ops[i] / g) : '-') + '</td>';
          })
          .join('') +
        '<td></td></tr><tr><td>Net Sale Price</td><td></td><td></td>' +
        cols
          .map(function (k, i) {
            var g = ops[i] + k.sale;
            return '<td class="r">' + (g ? pct(k.sale / g) : '-') + '</td>';
          })
          .join('') +
        '<td></td></tr><tr class="sub"><td>Total</td><td></td><td></td>' +
        cols
          .map(function () {
            return '<td class="r">100.00%</td>';
          })
          .join('') +
        '<td></td></tr>';
      return (
        '<table class="rp-tbl rp-pv" id="' +
        id +
        '">' +
        head +
        '<tbody>' +
        body +
        tot +
        rs +
        total +
        npvRow +
        db +
        dist +
        '</tbody></table>'
      );
    };
    var tU = table(
      'rp-pvu',
      'Cash Flow Before Debt Service',
      c.colsU,
      c.cfU,
      c.netU,
      'Property Resale @ ' + capTxt + ' Cap Rate',
      false,
      'Total Unleveraged Present Value',
      'Property NPV (less the basis',
      -c.ac.initial
    );
    var tL = table(
      'rp-pvl',
      'Cash Flow Available for Distribution',
      c.colsL,
      c.cfL,
      c.saleL,
      'Property Resale @ ' + capTxt + ' Cap Rate, less Disposition Fee and Loan Payoff',
      true,
      'Total Leveraged Present Value',
      'Equity NPV (less the closing equity',
      c.eq0
    );
    var mh =
        '<thead><tr><th>Resale cap rate</th>' +
        R.map(function (r) {
          return '<th class="r">' + pct(r) + '</th>';
        }).join('') +
        '</tr></thead>',
      mb = c.matrix
        .map(function (m, ri) {
          return (
            '<tr><td>' +
            pct(m.cap) +
            (ri === 2 ? " (the deal's exit cap rate)" : '') +
            '</td>' +
            m.v
              .map(function (v, ci) {
                return '<td class="r' + (ri === 2 && ci === 2 ? ' rp-base' : '') + '">' + money(v) + '</td>';
              })
              .join('') +
            '</tr>'
          );
        })
        .join('');
    var vm = '<table class="rp-tbl" id="rp-pvm">' + mh + '<tbody>' + mb + '</tbody></table>';
    return {
      title: 'Present Value Report',
      crumbs: 'Reports',
      desc: '',
      sidebar: '',
      meta: { Property: esc(s.name || 'Untitled'), Case: esc(s.scenarioCase || 'Base'), Rate: pct(c.base) },
      main:
        '<div class="ae rp">' +
        bar('rp-pvu', ctl) +
        head(s, 'Present Value') +
        '<div class="rp-s">Valuation date: ' +
        esc(startTxt) +
        ' &middot; Discounting: month-end cash flows, days / 365 (the XNPV the Valuation Report uses), shown by year</div>' +
        '<div class="rp-sec">Unleveraged Present Value</div><div style="overflow-x:auto">' +
        tU +
        '</div><div class="rp-sec">Leveraged Present Value</div><div style="overflow-x:auto">' +
        tL +
        '</div><div class="rp-sec">Value Matrix: Total Unleveraged Present Value by Discount Rate and Resale Cap Rate</div><div style="overflow-x:auto">' +
        vm +
        '</div>' +
        '<div class="ae-hint">Cash flows are the same ones that give the unleveraged and the leveraged IRR, so at the unleveraged IRR the total unleveraged present value equals what was paid. The resale is the net sales price (after selling costs); the leveraged resale is also net of the disposition fee and the loan paid at the sale. Total Leveraged Present Value is the present value of the equity cash flows only (the opening loan is financing and the payoff is already in the sale line, so it is not added; it is shown as a memo). Property NPV is the unleveraged present value less the acquisition basis; Equity NPV is the leveraged present value less the closing equity. A present value alone is not an NPV. NOI to Book Value is net operating income over the acquisition basis plus the leasing and capital costs paid to date. The matrix recomputes the sale at each cap rate from the same terminal NOI and selling cost. The middle discount rate is a report option, not part of the deal: the reverse-solve target IRR when one is set, otherwise the unleveraged IRR to the nearest quarter point.</div></div>'
    };
  }
  /* ---------- VALUATION ---------- */
  function pvTable(ac, s) {
    var vals = [ac.initial].concat(
        (ac.monthly || []).map(function (m, i) {
          return num(m.noi) - num((ac.capex || [])[i]) + (i === ac.holdMonths - 1 ? num(ac.netSale) : 0);
        })
      ),
      dates = [new Date(ac.acqDate)].concat(
        (ac.monthly || []).map(function (m, i) {
          return bkMonthEnd(new Date(ac.acqDate), i + 1);
        })
      );
    var rates = [0.06, 0.065, 0.07, 0.075, 0.08, 0.085, 0.09, 0.1, 0.12];
    return rates.map(function (r) {
      var v = safe(function () {
        return bkXnpv(r, vals, dates);
      }, null);
      return { r: r, pv: v };
    });
  }
  window.bkRpNpv = function (rate) {
    var ac = bkAnnualCF(),
      t = pvTable(ac, bkLoad()).length;
    var vals = [ac.initial].concat(
        (ac.monthly || []).map(function (m, i) {
          return num(m.noi) - num((ac.capex || [])[i]) + (i === ac.holdMonths - 1 ? num(ac.netSale) : 0);
        })
      ),
      dates = [new Date(ac.acqDate)].concat(
        (ac.monthly || []).map(function (m, i) {
          return bkMonthEnd(new Date(ac.acqDate), i + 1);
        })
      );
    return bkXnpv(rate, vals, dates);
  };
  function sheetVal() {
    var s = bkLoad();
    var dev = isDev(s);
    if (dev) return sheetDevVal(s);
    var ac = bkAnnualCF(),
      c = bkCalc(),
      m = bkMonthlyReturns(),
      d = bkDebt(),
      price = num(s.purchasePrice),
      u = Math.max(1, num(s.units)),
      g = Math.max(1, num(s.gsf)),
      pv = pvTable(ac, s);
    var rowsA = [
      ['Purchase Price', money(price), money(price / u) + ' per unit, ' + money(price / g, 2) + ' per GSF'],
      ['Total Acquisition Basis', money(-ac.initial), 'price, closing costs and acquisition fee'],
      [
        'Year-1 Net Operating Income',
        money(c.noi),
        'before capital reserves, as in Argus; ' + money(num(c.noi) / g, 2) + ' per GSF'
      ],
      ['Year-1 NOI after Capital Reserves', money(c.after), 'the basis of the yield below'],
      ['Going-In Cap Rate', price > 0 ? pct(num(c.noi) / price) : '-', 'year-1 NOI / price'],
      [
        'Direct Capitalization Value',
        num(s.exitCap) > 0 ? money(num(c.noi) / num(s.exitCap)) : '-',
        'year-1 NOI / exit cap'
      ],
      [
        'Yield on Total Basis',
        pct(num(c.after) / Math.max(1, -ac.initial)),
        'year-1 NOI after capital reserves / basis'
      ]
    ];
    var cf = cashFlow(s),
      nY = cf.arr.length,
      F =
        cf.f; /* the distribution of the sale is the cash flow report's own final-year lines, so the two reports cannot disagree */
    var rowsB = [
      [
        'NOI To Capitalize',
        money(ac.terminalNOI),
        'next 12 months, ' + (s.exitNoiBasis === 'before' ? 'before' : 'after') + ' capital reserves'
      ],
      ['Divided by Cap Rate', pct(num(s.exitCap)), ''],
      ['Gross Sale Price', money(ac.grossSale), money(num(ac.grossSale) / u) + ' per unit'],
      ['Selling Costs', money(-ac.saleCost), pct(num(s.saleCostPct)) + ' of price'],
      ['Net Sales Price', money(ac.netSale), 'after selling costs, before the loan']
    ];
    var rowsD = [
      ['Net Sales Price', money(F.nsp(nY)), ''],
      ['Less: Disposition Fee', money(F.dispo(nY)), pct(num(s.dispositionFeePct)) + ' of the gross sale price'],
      ['Less: Loan Payoff', money(F.payoff(nY)), 'loan balance at the sale'],
      ['Proceeds from Sale', money(F.saleNet(nY)), 'to equity']
    ];
    var rowsC = [
      ['IRR (Unleveraged)', pct(ac.irr), 'multiple ' + num(ac.moic).toFixed(2) + 'x'],
      ['IRR (Leveraged)', pct(m.irr), 'multiple ' + num(m.moic).toFixed(2) + 'x'],
      [
        'Loan',
        d.debtEnabled === false ? 'none' : money(d.loan),
        d.debtEnabled === false
          ? ''
          : pct(d.ltv, 1) + ' of ' + (d.ltvBasis || 'value') + ', lender DSCR ' + num(d.dscr).toFixed(2) + 'x'
      ],
      ['Closing equity', money(d.equity), 'paid at closing'],
      ['Profit to Equity', money(num(m.dist) - num(m.contrib)), 'distributions less contributions']
    ];
    var tbl = function (id, t, rows) {
      return (
        '<div class="rp-sec">' +
        esc(t) +
        '</div><table class="rp-tbl" id="' +
        id +
        '"><tbody>' +
        rows
          .map(function (r) {
            return (
              '<tr><td>' + esc(r[0]) + '</td><td class="r">' + r[1] + '</td><td class="dim">' + esc(r[2]) + '</td></tr>'
            );
          })
          .join('') +
        '</tbody></table>'
      );
    };
    /* Valuation Assumptions: the inputs the value rests on, as entered, and the middle discount rate the Present Value Report uses (the same report option) */
    var pc = pvCalc(s, OPT.pvRate),
      mid = 2,
      sumA = function (a) {
        return a.reduce(function (t, v) {
          return t + v;
        }, 0);
      };
    var rowsV = [
      ['Analysis Period', esc(periodText(s)) || '-', num(s.holdYears) + ' year hold from the analysis begin date'],
      ['Resale (Exit) Cap Rate', pct(num(s.exitCap)), 'applied to the NOI below'],
      [
        'NOI to Capitalize',
        s.exitNoiBasis === 'before' ? 'Before capital reserves' : 'After capital reserves',
        'the next 12 months after the sale'
      ],
      ['Selling Costs', pct(num(s.saleCostPct)), 'of the gross sale price'],
      ['Disposition Fee', pct(num(s.dispositionFeePct)), 'of the gross sale price'],
      [
        'Discount Rate',
        pct(pc.base),
        "the Present Value Report's middle rate (" +
          (OPT.pvRate == null || OPT.pvRate === ''
            ? num(s.reverseSolveTargetIRR) > 0
              ? 'the reverse-solve target IRR'
              : 'the unleveraged IRR to the nearest quarter point'
            : 'chosen on that report') +
          ')'
      ]
    ];
    /* Investment & Cash Flow Summary: the Present Value Report's own totals at its middle rate, side by side, unleveraged and leveraged */
    var U = pc.colsU[mid],
      L = pc.colsL[mid],
      pvU = sumA(U.y) + U.sale,
      pvL = sumA(L.y) + L.sale; /* equity present value: the loan is financing, never added */
    var ics = [
      ['Initial Investment', money(-ac.initial), money(d.equity)],
      ['Cash Flow from Operations', money(sumA(pc.cfU)), money(sumA(pc.cfL))],
      ['Net Resale Proceeds', money(pc.netU), money(pc.saleL)],
      ['Present Value @ ' + pct(pc.base), money(pvU), money(pvL)],
      [
        'Net Present Value @ ' + pct(pc.base) + ' (property / equity)',
        money(pvU + num(ac.initial)),
        money(pvL - num(d.equity))
      ],
      ['IRR', pct(ac.irr), pct(m.irr)],
      ['Equity Multiple', num(ac.moic).toFixed(2) + 'x', num(m.moic).toFixed(2) + 'x']
    ];
    var icsT =
      '<div class="rp-sec">Investment &amp; Cash Flow Summary</div><table class="rp-tbl" id="rp-val5"><thead><tr><th></th><th class="r">Unleveraged</th><th class="r">Leveraged</th></tr></thead><tbody>' +
      ics
        .map(function (r) {
          return (
            '<tr' +
            (/^Present Value|^Net Present|^IRR/.test(r[0]) ? ' class="sub"' : '') +
            '><td>' +
            esc(r[0]) +
            '</td><td class="r">' +
            r[1] +
            '</td><td class="r">' +
            r[2] +
            '</td></tr>'
          );
        })
        .join('') +
      '</tbody></table>' +
      '<div class="ae-hint">Leveraged initial investment is closing equity. Cash flow from operations and the resale proceeds are the Present Value Report\'s own totals, and its present value is that report\'s total at the middle rate (the leveraged figure is the equity cash flows only: the loan is financing and the payoff is already in the resale). Net present value is the present value less the initial investment: the property NPV on the unleveraged side, the equity NPV on the leveraged side.</div>';
    var basis = -ac.initial,
      pvt =
        '<div class="rp-sec">Present Value of the Unleveraged Cash Flow</div><table class="rp-tbl" id="rp-pv"><thead><tr><th>Discount rate</th><th class="r">Present value</th><th class="r">Per unit</th><th class="r">Net of acquisition basis</th></tr></thead><tbody>' +
        pv
          .map(function (r) {
            return (
              '<tr><td>' +
              pct(r.r, 1) +
              '</td><td class="r">' +
              (r.pv == null ? '-' : money(r.pv + basis)) +
              '</td><td class="r">' +
              (r.pv == null ? '-' : money((r.pv + basis) / u)) +
              '</td><td class="r">' +
              (r.pv == null ? '-' : money(r.pv)) +
              '</td></tr>'
            );
          })
          .join('') +
        '</tbody></table>';
    return {
      title: 'Valuation Report',
      crumbs: 'Reports',
      desc: '',
      sidebar: '',
      meta: { Property: esc(s.name || 'Untitled'), Case: esc(s.scenarioCase || 'Base') },
      main:
        '<div class="ae rp">' +
        bar('rp-val1') +
        head(s, 'Valuation Summary') +
        tbl('rp-val0', 'Valuation Assumptions', rowsV) +
        tbl('rp-val1', 'Pricing', rowsA) +
        tbl('rp-val2', 'Sales Proceeds Calculation', rowsB) +
        tbl('rp-val4', 'Distributions of Net Proceeds', rowsD) +
        tbl('rp-val3', 'Return Summary', rowsC) +
        icsT +
        pvt +
        '<div class="ae-hint">The present values discount the same unleveraged cash flow that produces the unleveraged IRR: at the IRR, the present value equals zero (net of the purchase).</div></div>'
    };
  }
  /* A development's Valuation & Return Summary. The assumptions are the inputs; the development yield is the analysis registry's own metrics (src/139e, the figures the Overview and the Snapshot show);
   the sale and its distribution are the Development Cash Flow's own lines summed over the hold; the returns and the four capital measures are the returns engine's and the shared funding summary's. */
  function sheetDevVal(s) {
    var d = devCF(s),
      F = d.f,
      yrs = d.years,
      mr = d.mr,
      u = mr.u || {},
      x = d.fund,
      tk =
        safe(function () {
          return bkDevTakeoutV11();
        }, null) || {},
      fs = safe(function () {
        return bkFundingSummary();
      }, null);
    var all = function (g) {
        return yrs.reduce(function (t, y) {
          return t + g(y);
        }, 0);
      },
      sm = safe(function () {
        return window.BKReg.summarize(s);
      }, null),
      met = function (id) {
        var q = sm
          ? sm.metrics.concat([sm.primary]).filter(function (z) {
              return z && z.id === id;
            })[0]
          : null;
        return q ? q.value : null;
      };
    var mo = function (v) {
        return isFinite(Number(v)) && v != null ? fmt(v) + ' mo' : '-';
      },
      tkIn = !!tk.takeoutInHold && num(tk.permLoan) > 0;
    var rowsV = [
      ['Analysis Period', esc(periodText(s)) || '-', num(s.holdYears) + ' year hold from the analysis begin date'],
      ['Construction', mo(tk.conMo), 'after ' + mo(tk.preMo) + ' of pre-development'],
      ['Months to Stabilization', mo(tk.stab), 'lease-up of ' + mo(tk.luMo) + ' after completion'],
      [
        'Permanent Loan (Takeout)',
        tkIn ? money(tk.permLoan) : 'None in the hold',
        tkIn
          ? 'at stabilization, month ' +
            fmt(tk.stab) +
            '; sized by ' +
            esc(bkBindingName(tk.bindingTest) || 'the loan tests')
          : 'the construction loan is repaid at the sale'
      ],
      ['Resale (Exit) Cap Rate', pct(num(s.exitCap)), ''],
      ['Selling Costs', pct(num(s.saleCostPct)), 'of the gross sale price'],
      ['Disposition Fee', pct(num(s.dispositionFeePct)), 'of the gross sale price']
    ];
    var sp = met('devSpread'),
      rowsY = [
        ['Total Development Cost (before financing)', money(met('devCost')), 'land, hard and soft costs'],
        [
          'Total Capitalization (incl. financing)',
          money(met('capitalization')),
          'with fees, reserves and capitalized interest'
        ],
        ['Stabilized NOI', money(met('stabNOI')), ''],
        ['Yield on Cost', pct(met('yieldOnCost')), 'stabilized NOI / total development cost'],
        ['Development Spread', sp == null ? '-' : fmt(sp) + ' bps', 'yield on cost less the exit cap rate'],
        ['Stabilized Value', money(met('stabValue')), 'at stabilization']
      ];
    var rowsB = [
      ['Gross Sale Price', money(all(F.gross)), ''],
      ['Selling Costs', money(all(F.selling)), pct(num(s.saleCostPct)) + ' of price'],
      ['Net Sales Price', money(all(F.nsp)), 'after selling costs, before the loan']
    ];
    var rowsD = [
      ['Net Sales Price', money(all(F.nsp)), ''],
      ['Less: Disposition Fee', money(all(F.dispo)), pct(num(s.dispositionFeePct)) + ' of the gross sale price'],
      ['Less: Loan Payoff', money(all(F.payoff)), 'loan balance at the sale'],
      ['Proceeds from Sale', money(all(F.saleNet)), 'to equity']
    ];
    var ms =
      fs && fs.measures
        ? ['closingEquity', 'totalContributedEquity', 'operatingCashRequirement', 'totalProjectCapitalization'].map(
            function (k) {
              var q = fs.measures[k] || {};
              var t = (window.BK_CAPITAL_TERMS || {})[k] || {};
              return [q.name || bkCapNameSafe(k, true), money(q.amount), t.devShort || t.short || ''];
            }
          )
        : [];
    var rowsC = [
      [
        'IRR (Unleveraged)',
        pct(u.irr),
        isFinite(Number(u.moic))
          ? 'multiple ' + num(u.moic).toFixed(2) + 'x'
          : 'project cost, operations and sale, with no loan'
      ],
      ['IRR (Leveraged)', pct(mr.irr), 'multiple ' + num(mr.moic).toFixed(2) + 'x'],
      ['Construction Facility', money(x.commit), pct(num(s.conLTC), 0) + ' of cost'],
      ['Profit to Equity', money(num(mr.dist) - num(mr.contrib)), 'distributions less contributions']
    ].concat(ms);
    var tbl = function (id, t, rows) {
      return (
        '<div class="rp-sec">' +
        esc(t) +
        '</div><table class="rp-tbl" id="' +
        id +
        '"><tbody>' +
        rows
          .map(function (r) {
            return (
              '<tr><td>' + esc(r[0]) + '</td><td class="r">' + r[1] + '</td><td class="dim">' + esc(r[2]) + '</td></tr>'
            );
          })
          .join('') +
        '</tbody></table>'
      );
    };
    return {
      title: 'Valuation Report',
      crumbs: 'Reports',
      desc: '',
      sidebar: '',
      meta: { Property: esc(s.name || 'Untitled'), Case: esc(s.scenarioCase || 'Base') },
      main:
        '<div class="ae rp">' +
        bar('rp-val1') +
        head(s, 'Development Valuation and Return Summary') +
        tbl('rp-val0', 'Valuation Assumptions', rowsV) +
        tbl('rp-val1', 'Development Yield', rowsY) +
        tbl('rp-val2', 'Sales Proceeds Calculation', rowsB) +
        tbl('rp-val4', 'Distributions of Net Proceeds', rowsD) +
        tbl('rp-val3', 'Return Summary', rowsC) +
        '<div class="ae-hint">The development yield figures are the ones the Overview and the Deal Snapshot show. The sale and its distribution are the Development Cash Flow\'s own lines, so the two reports cannot disagree. The four capital measures answer four different questions; Sources &amp; Uses shows how they reconcile.</div>' +
        '<div class="ae-row"><button class="ae-btn" onclick="showSheet(\'Cash Flow Report\')">Development Cash Flow</button><button class="ae-btn" onclick="showSheet(\'Sources and Uses Report\')">Sources and Uses Report</button><button class="ae-btn" onclick="showSheet(\'Returns\')">Returns</button></div></div>'
    };
  }
  /* ---------- TENANT ---------- */
  function ymd(v) {
    var d = v ? new Date(v) : null;
    return d && isFinite(d.getTime()) ? d : null;
  }
  function sheetTen() {
    var s = bkLoad(),
      rr = Array.isArray(s.rentRoll) ? s.rentRoll : [];
    var nLeases = safe(function () {
      return bkLeaseOn(s) && Array.isArray(s.leases)
        ? s.leases.filter(function (l) {
            return l && l.status !== 'Vacant';
          }).length
        : 0;
    }, 0);
    if (!rr.length)
      return {
        title: 'Tenant Report',
        crumbs: 'Reports',
        desc: '',
        sidebar: '',
        meta: { Property: esc(s.name) },
        main:
          '<div class="ae"><div class="ae-panel"><div class="ae-ph"><i>T</i>Tenant Report</div><div class="ae-row"><span>' +
          (nLeases
            ? "This deal's tenants are on its commercial lease schedule (" +
              nLeases +
              ' ' +
              (nLeases === 1 ? 'tenant' : 'tenants') +
              '), not a unit rent roll. The Lease schedule and Lease audit views report them.'
            : 'There is no unit rent roll for this deal, so there are no tenants to report on.') +
          '</span>' +
          (nLeases
            ? '<button class="ae-btn pri" onclick="showSheet(\'Lease Schedule\')">Lease schedule</button><button class="ae-btn" onclick="showSheet(\'Lease Audit Report\')">Lease audit</button>'
            : '<button class="ae-btn pri" onclick="showSheet(\'Import Rent Roll\')">Import a rent roll</button><button class="ae-btn" onclick="showSheet(\'Rent Roll\')">Rent roll editor</button>') +
          '</div></div></div>'
      };
    var asOf = safe(function () {
        return bkParseDealDate(s.closing, '2027-01-01');
      }, new Date()),
      list = rr.map(function (u) {
        return { u: u, end: ymd(u.leaseEnd), start: ymd(u.leaseStart), occ: u.status === 'Occupied' };
      });
    var occ = list.filter(function (x) {
        return x.occ;
      }),
      area = rr.reduce(function (t, u) {
        return t + num(u.sf);
      }, 0),
      occArea = occ.reduce(function (t, x) {
        return t + num(x.u.sf);
      }, 0),
      inPlace = occ.reduce(function (t, x) {
        return t + num(x.u.inPlaceRent);
      }, 0),
      market = rr.reduce(function (t, u) {
        return t + num(u.marketRent);
      }, 0);
    var sum = [
      ['Units / Suites', fmt(rr.length), ''],
      [
        'Occupied',
        fmt(occ.length),
        pct(occ.length / rr.length, 1) + ' by count, ' + (area ? pct(occArea / area, 1) : '-') + ' by area'
      ],
      ['Rentable Area', fmt(area) + ' SF', ''],
      ['In-Place Rent', money(inPlace) + ' a month', money(inPlace * 12) + ' a year'],
      [
        'Market Rent (all units)',
        money(market) + ' a month',
        market
          ? 'loss to lease ' +
            pct(
              1 -
                (inPlace +
                  rr
                    .filter(function (u) {
                      return u.status !== 'Occupied';
                    })
                    .reduce(function (t, u) {
                      return t + num(u.marketRent);
                    }, 0)) /
                  market,
              1
            )
          : ''
      ]
    ];
    var byYear = {};
    occ.forEach(function (x) {
      var y = x.end ? x.end.getFullYear() : 'No end date';
      byYear[y] = byYear[y] || { n: 0, sf: 0, rent: 0 };
      byYear[y].n++;
      byYear[y].sf += num(x.u.sf);
      byYear[y].rent += num(x.u.inPlaceRent) * 12;
    });
    var years = Object.keys(byYear).sort(function (a, b) {
      return (a === 'No end date' ? 9999 : a) - (b === 'No end date' ? 9999 : b);
    });
    var exp =
      '<div class="rp-sec">Lease Expirations</div><table class="rp-tbl" id="rp-exp"><thead><tr><th>Year</th><th class="r">Leases</th><th class="r">Area (SF)</th><th class="r">% of area</th><th class="r">Annual rent expiring</th></tr></thead><tbody>' +
      years
        .map(function (y) {
          var r = byYear[y];
          return (
            '<tr><td>' +
            y +
            '</td><td class="r">' +
            fmt(r.n) +
            '</td><td class="r">' +
            fmt(r.sf) +
            ' SF</td><td class="r">' +
            (area ? pct(r.sf / area, 1) : '-') +
            '</td><td class="r">' +
            money(r.rent) +
            '</td></tr>'
          );
        })
        .join('') +
      '</tbody></table>';
    var rows = list
      .slice()
      .sort(function (a, b) {
        return (a.end ? a.end.getTime() : 9e15) - (b.end ? b.end.getTime() : 9e15);
      })
      .slice(0, 200);
    var tbl =
      '<div class="rp-sec">Tenants by Expiry' +
      (list.length > 200 ? ' (first 200 of ' + list.length + ')' : '') +
      '</div><table class="rp-tbl" id="rp-ten"><thead><tr><th>Unit / Suite</th><th>Type</th><th class="r">Area (SF)</th><th>Status</th><th>Lease Start</th><th>Lease End</th><th class="r">Months Left</th><th class="r">Rent a Month</th><th class="r">Rent / SF / Year</th><th class="r">Market a Month</th></tr></thead><tbody>' +
      rows
        .map(function (x) {
          var u = x.u,
            left = x.end && x.occ ? Math.max(0, Math.round((x.end - asOf) / 2629800000)) : null;
          return (
            '<tr><td>' +
            esc(u.unitId) +
            '</td><td>' +
            esc(u.tenantType) +
            '</td><td class="r">' +
            fmt(u.sf) +
            ' SF</td><td>' +
            esc(u.status) +
            '</td><td>' +
            esc(u.leaseStart || '') +
            '</td><td>' +
            esc(u.leaseEnd || '') +
            '</td><td class="r">' +
            (left == null ? '-' : left) +
            '</td><td class="r">' +
            money(u.inPlaceRent) +
            '</td><td class="r">' +
            (num(u.sf) ? money((num(u.inPlaceRent) * 12) / num(u.sf), 2) : '-') +
            '</td><td class="r">' +
            money(u.marketRent) +
            '</td></tr>'
          );
        })
        .join('') +
      '</tbody></table>';
    return {
      title: 'Tenant Report',
      crumbs: 'Reports',
      desc: '',
      sidebar: '',
      meta: { Property: esc(s.name || 'Untitled'), Units: rr.length },
      main:
        '<div class="ae rp">' +
        bar('rp-ten') +
        head(s, 'Tenant Report') +
        '<div class="rp-sec">Summary</div><table class="rp-tbl" id="rp-tsum"><tbody>' +
        sum
          .map(function (r) {
            return (
              '<tr><td>' + esc(r[0]) + '</td><td class="r">' + r[1] + '</td><td class="dim">' + esc(r[2]) + '</td></tr>'
            );
          })
          .join('') +
        '</tbody></table>' +
        exp +
        tbl +
        '</div>'
    };
  }
  /* ---------- AUDIT ---------- */
  var AUDIT = [
    [
      'Property',
      [
        ['name', 'Property name'],
        ['propertyType', 'Property type'],
        ['dealType', 'Deal type'],
        ['location', 'Location'],
        ['units', 'Residential units'],
        ['commercialUnits', 'Commercial units'],
        ['gsf', 'Gross building area'],
        ['commercialArea', 'Retail area'],
        ['closing', 'Analysis begin'],
        ['holdYears', 'Years of analysis'],
        ['scenarioCase', 'Case']
      ]
    ],
    [
      'Market',
      [
        ['rentGrowth', 'Rent growth', 'p'],
        ['otherGrowth', 'Other income growth', 'p'],
        ['opexGrowth', 'Expense inflation', 'p'],
        ['taxGrowth', 'Tax growth', 'p'],
        ['vacancy', 'Vacancy', 'p'],
        ['commercialVacancy', 'Retail vacancy', 'p'],
        ['badDebtPct', 'Credit loss', 'p'],
        ['concessionPct', 'Concessions', 'p'],
        ['lossToLeasePct', 'Loss to lease', 'p']
      ]
    ],
    [
      'Revenues',
      [
        ['avgRent', 'Average rent'],
        ['commercialRent', 'Retail base rent'],
        ['recovery', 'Retail recoveries'],
        ['otherIncomePerUnit', 'Other income per unit']
      ]
    ],
    [
      'Expenses',
      [
        ['taxes', 'Real estate taxes'],
        ['insurance', 'Insurance'],
        ['utilities', 'Utilities'],
        ['rm', 'Repairs and maintenance'],
        ['payroll', 'Payroll'],
        ['turnover', 'Turnover'],
        ['contract', 'Contract services'],
        ['marketing', 'Marketing'],
        ['ga', 'General and admin'],
        ['mgmtPct', 'Management fee', 'p'],
        ['reserves', 'Replacement reserves'],
        ['miscPerGSF', 'Other operating per GSF']
      ]
    ],
    [
      'Investment',
      [
        ['purchasePrice', 'Purchase price'],
        ['closingCostsPct', 'Closing costs', 'p'],
        ['acqFeePct', 'Acquisition fee', 'p'],
        ['acqLTV', 'Loan to value', 'p'],
        ['acqLTC', 'Loan to cost', 'p'],
        ['acqDSCR', 'Lender minimum DSCR'],
        ['acqRate', 'Interest rate', 'p'],
        ['acqAmort', 'Amortization'],
        ['assetMgmtPct', 'Asset management fee', 'p'],
        ['dispositionFeePct', 'Disposition fee', 'p'],
        ['gpShare', 'GP share', 'p'],
        ['pref', 'Preferred return', 'p']
      ]
    ],
    [
      'Valuation',
      [
        ['exitCap', 'Exit cap rate', 'p'],
        ['saleCostPct', 'Cost of sale', 'p'],
        ['exitNoiBasis', 'Exit NOI basis']
      ]
    ]
  ];
  function unitOf(k) {
    var f = safe(function () {
      return window.BKReg && window.BKReg.field ? window.BKReg.field(k) : null;
    }, null);
    if (!f) return null;
    var m = /,\s*(SF|years|months)\s*$/i.exec(String(f.label || ''));
    return { kind: f.kind, unit: m ? { sf: 'SF', years: 'yrs', months: 'mo' }[m[1].toLowerCase()] : '' };
  }
  function showVal(v, kind, k) {
    if (v === undefined || v === null || v === '') return '-';
    var u = k ? unitOf(k) : null; /* every value carries its unit: $, %, SF, yrs, mo */
    if (kind === 'p' || (u && u.kind === 'pct')) return pct(v);
    var n = Number(v);
    if (typeof v === 'number' || (u && /^(money|int|num)$/.test(u.kind) && v !== '' && isFinite(n))) {
      var d = Math.abs(n) < 100 && n % 1 ? 2 : 0;
      if (u && u.kind === 'money') return money(n, d);
      return fmt(n, d) + (u && u.unit ? ' ' + u.unit : '');
    }
    return esc(v);
  }
  function sheetAud() {
    var s = bkLoad(),
      src = s._src || {},
      imp = (s._imp && s._imp.fields) || {},
      log = (s._history && s._history.log) || [];
    var body = AUDIT.map(function (g) {
      return (
        '<tr class="sec"><td colspan="4">' +
        esc(g[0]) +
        '</td></tr>' +
        g[1]
          .map(function (f) {
            var tag = src[f[0]],
              im = imp[f[0]];
            return (
              '<tr><td>' +
              esc(f[1]) +
              '</td><td class="r">' +
              showVal(s[f[0]], f[2], f[0]) +
              '</td><td>' +
              esc(tag && typeof tag === 'object' ? tag.basis || tag.source || '' : tag || '') +
              '</td><td>' +
              (im
                ? '<span class="' +
                  (im.l === 'low' ? 'ae-warn' : '') +
                  '">' +
                  esc(im.l) +
                  ': ' +
                  esc(im.why) +
                  '</span>'
                : '') +
              '</td></tr>'
            );
          })
          .join('')
      );
    }).join('');
    var extra = [];
    if (
      safe(function () {
        return bkLeaseOn(s);
      }, false)
    )
      extra.push(
        'Retail income comes from a commercial lease schedule of ' +
          s.leases.length +
          ' tenants, not from the flat retail inputs.'
      );
    if (s.growthCurves)
      extra.push('Year-by-year growth rates are set for: ' + Object.keys(s.growthCurves).join(', ') + '.');
    if (Array.isArray(s.miscIncome) && s.miscIncome.length)
      extra.push(s.miscIncome.length + ' miscellaneous income line(s).');
    if (Array.isArray(s.capex) && s.capex.length) extra.push(s.capex.length + ' capital item(s).');
    if (Array.isArray(s.rentRoll) && s.rentRoll.length)
      extra.push('A unit rent roll of ' + s.rentRoll.length + ' rows drives revenue.');
    if (num(s.rentGrowthY1) > 0) extra.push('Year-1 rent growth is set to ' + pct(s.rentGrowthY1) + '.');
    if (s.exitNoiBasis === 'before') extra.push('The sale price uses NOI before reserves.');
    if (s.lenderNoiBasis === 'after') extra.push('Lender tests use NOI after reserves.');
    var recent = log
      .slice(-25)
      .reverse()
      .map(function (e) {
        return (
          '<tr><td>' +
          esc(
            new Date(e.t).toLocaleString('en-US', {
              month: 'short',
              day: 'numeric',
              hour: 'numeric',
              minute: '2-digit'
            })
          ) +
          '</td><td>' +
          esc(e.k === '*' ? e.note || 'Bulk update' : e.k) +
          '</td><td class="r">' +
          (e.k === '*' ? '' : showVal(e.from, null, e.k)) +
          '</td><td class="r">' +
          (e.k === '*' ? '' : showVal(e.to, null, e.k)) +
          '</td></tr>'
        );
      })
      .join('');
    return {
      title: 'Audit Report',
      crumbs: 'Reports',
      desc: '',
      sidebar: '',
      meta: { Property: esc(s.name || 'Untitled'), Changes: log.length },
      main:
        '<div class="ae rp">' +
        bar('rp-aud') +
        head(s, 'Input Audit') +
        '<div class="rp-sec">Every Input as Entered</div><table class="rp-tbl" id="rp-aud"><thead><tr><th>Input</th><th class="r">Value</th><th>Source</th><th>Import flag</th></tr></thead><tbody>' +
        body +
        '</tbody></table>' +
        (extra.length
          ? '<div class="rp-sec">Also Set</div><ul class="rp-ul">' +
            extra
              .map(function (x) {
                return '<li>' + esc(x) + '</li>';
              })
              .join('') +
            '</ul>'
          : '') +
        '<div class="rp-sec">Recent Changes</div>' +
        (recent
          ? '<table class="rp-tbl" id="rp-chg"><thead><tr><th>When</th><th>Input</th><th class="r">From</th><th class="r">To</th></tr></thead><tbody>' +
            recent +
            '</tbody></table>'
          : '<div class="ae-row"><span class="ae-unit">No changes recorded yet.</span></div>') +
        '<div class="ae-row"><button class="ae-btn" onclick="showSheet(\'Version History\')">Version history</button><button class="ae-btn" onclick="showSheet(\'Model Checks\')">Model checks</button></div></div>'
    };
  }
  /* a monthly series summed (or averaged) over model year y, inside the hold */
  function sumYear(a, y, hm) {
    var t = 0;
    for (var i = (y - 1) * 12; i < y * 12 && i < hm; i++) t += num(a[i]);
    return t;
  }
  function avgYear(a, y, hm) {
    var t = 0,
      c = 0;
    for (var i = (y - 1) * 12; i < y * 12 && i < hm; i++) {
      t += num(a[i]);
      c++;
    }
    return c ? t / c : 0;
  }
  /* ---------- LEASE SCHEDULE ---------- */
  function sheetLease(s) {
    s = bkLoad();
    if (
      !safe(function () {
        return bkLeaseOn(s);
      }, false)
    )
      return {
        title: 'Lease Schedule',
        crumbs: 'Reports',
        desc: '',
        sidebar: '',
        meta: { Property: esc(s.name) },
        main: '<div class="ae"><div class="ae-panel"><div class="ae-ph"><i>L</i>Lease Schedule</div><div class="ae-row"><span>The commercial lease model is off. Build a tenant schedule to see rent, recoveries and leasing costs tenant by tenant.</span><button class="ae-btn pri" onclick="bkEdGo(\'Tenants\',\'Tenants\',\'lease\')">Open Commercial Leases</button></div></div></div>'
      };
    var ac = bkAnnualCF(),
      LM = ac.lease,
      n = ac.arr.length,
      ten = LM.tenants,
      yr = function (a, y) {
        return sumYear(a, y, ac.holdMonths);
      },
      avg = function (a, y) {
        return avgYear(a, y, ac.holdMonths);
      };
    var heads =
        fcRow(ac.arr.length, 1) +
        '<tr><th>Dollars</th>' +
        ac.arr
          .map(function (a) {
            return '<th class="r">Year ' + a.y + '</th>';
          })
          .join('') +
        '<th class="r">Total</th></tr>',
      cols = n + 2;
    var sec = function (title, key, sign) {
      var tot = new Array(n).fill(0),
        body = ten
          .map(function (t, i) {
            var vals = ac.arr.map(function (a) {
              return sign * yr(LM.byT[i][key], a.y);
            });
            vals.forEach(function (v, k) {
              tot[k] += v;
            });
            return (
              '<tr><td>' +
              esc(t.name) +
              '</td>' +
              vals
                .map(function (v) {
                  return '<td class="r">' + money(v) + '</td>';
                })
                .join('') +
              '<td class="r">' +
              money(
                vals.reduce(function (a, b) {
                  return a + b;
                }, 0)
              ) +
              '</td></tr>'
            );
          })
          .join('');
      return {
        html:
          '<tr class="sec"><td colspan="' +
          cols +
          '">' +
          title +
          '</td></tr>' +
          body +
          '<tr class="sub"><td>Total</td>' +
          tot
            .map(function (v) {
              return '<td class="r">' + money(v) + '</td>';
            })
            .join('') +
          '<td class="r">' +
          money(
            tot.reduce(function (a, b) {
              return a + b;
            }, 0)
          ) +
          '</td></tr>',
        tot: tot
      };
    };
    var A = sec('Base Rent (collected, after free rent)', 'rent', 1),
      B = sec('Free Rent (abated, not collected)', 'free', -1),
      C = sec('Expense Recoveries', 'rec', 1),
      D = sec('Leasing Costs (tenant improvements and commissions, below NOI)', 'cost', -1);
    var cl = 1 - LM.creditLoss,
      gvY = ac.arr.map(function (a) {
        return yr(LM.genVac || [], a.y);
      }),
      net = A.tot.map(function (v, k) {
        return (v + C.tot[k] - gvY[k]) * cl;
      });
    var occRow =
      '<tr class="sec"><td colspan="' +
      cols +
      '">Occupancy (area weighted, average of the year)</td></tr>' +
      ten
        .map(function (t, i) {
          return (
            '<tr><td>' +
            esc(t.name) +
            '</td>' +
            ac.arr
              .map(function (a) {
                return '<td class="r">' + pct(avg(LM.byT[i].occ, a.y), 0) + '</td>';
              })
              .join('') +
            '<td></td></tr>'
          );
        })
        .join('') +
      '<tr class="sub"><td>Total schedule</td>' +
      ac.arr
        .map(function (a) {
          return '<td class="r">' + pct(avg(LM.occ, a.y), 1) + '</td>';
        })
        .join('') +
      '<td></td></tr>';
    var recon =
      '<tr class="tot"><td>Retail income in the cash flow (rent and recoveries' +
      (gvY.some(function (v) {
        return v > 0.5;
      })
        ? ', less general vacancy above the schedule'
        : '') +
      (LM.creditLoss ? ', less credit loss' : '') +
      ')</td>' +
      net
        .map(function (v) {
          return '<td class="r">' + money(v) + '</td>';
        })
        .join('') +
      '<td class="r">' +
      money(
        net.reduce(function (a, b) {
          return a + b;
        }, 0)
      ) +
      '</td></tr>';
    var sm = bkLeaseSummary(s),
      st = [
        'Occupied at closing ' + pct(sm.occPct, 1),
        'weighted average term remaining ' +
          sm.walt.toFixed(1) +
          ' years' +
          (sm.openEnded
            ? ' (' +
              sm.openEnded +
              ' lease' +
              (sm.openEnded > 1 ? 's' : '') +
              ' with no end date counted to the end of the hold)'
            : ''),
        'in place $' + sm.inPlacePsf.toFixed(2) + ' / SF against market $' + sm.marketPsf.toFixed(2) + ' / SF'
      ].join(' &middot; ');
    var notes = (LM.issues || [])
      .filter(function (x) {
        return x.level !== 'info';
      })
      .map(function (x) {
        var tn = ten.filter(function (q) {
          return q.i === x.t;
        })[0];
        return '<li>' + esc((tn ? tn.name : 'Tenant') + ': ' + x.msg) + '</li>';
      })
      .join('');
    return {
      title: 'Lease Schedule',
      crumbs: 'Reports',
      desc: '',
      sidebar: '',
      meta: { Property: esc(s.name || 'Untitled'), Tenants: ten.length, Years: n },
      main:
        '<div class="ae rp">' +
        bar('rp-lease') +
        head(s, 'Commercial Lease Schedule') +
        '<div class="rp-s">' +
        st +
        '</div><table class="rp-tbl" id="rp-lease"><thead>' +
        heads +
        '</thead><tbody>' +
        A.html +
        B.html +
        C.html +
        D.html +
        occRow +
        recon +
        '</tbody></table>' +
        '<div class="rp-sec">How to Read This</div><ul class="rp-ul"><li>Rolled leases are probability weighted: a tenant at a 65% renewal chance shows 65% of the renewal rent and 35% of the rent after downtime and free rent.</li><li>Free rent is shown separately so the rent you collect and the rent you wrote is both visible.</li><li>Leasing costs are capital below NOI and appear in the cash flow report.</li></ul>' +
        (notes ? '<div class="rp-sec">Check These</div><ul class="rp-ul">' + notes + '</ul>' : '') +
        '</div>'
    };
  }
  /* ---------- LEASE AUDIT ---------- */
  /* Argus's Lease Audit and Supplemental, tenant by tenant. Every figure is a series the lease engine already keeps (bkLeaseEval, detail on); nothing is recomputed here. Vacancy is not
   shared out among tenants: the engine grosses occupied income up to the whole schedule at full occupancy, so vacancy is shown for the schedule, bridged to the Cash Flow Report's retail lines. */
  var REC_NAMES = { NNN: 'NNN', Gross: 'Gross', BaseYear: 'Base Year', Stop: 'Expense Stop', Fixed: 'Fixed' };
  function sheetLeaseAudit() {
    var s = bkLoad();
    if (
      !safe(function () {
        return bkLeaseOn(s);
      }, false)
    )
      return {
        title: 'Lease Audit Report',
        crumbs: 'Reports',
        desc: '',
        sidebar: '',
        meta: { Property: esc(s.name) },
        main: '<div class="ae"><div class="ae-panel"><div class="ae-ph"><i>L</i>Lease Audit Report</div><div class="ae-row"><span>The commercial lease model is off. Build a tenant schedule to see terms, rent, recoveries and leasing costs tenant by tenant.</span><button class="ae-btn pri" onclick="bkEdGo(\'Tenants\',\'Tenants\',\'lease\')">Open Commercial Leases</button></div></div></div>'
      };
    var ac = bkAnnualCF(),
      LM = ac.lease,
      n = ac.arr.length,
      ten = LM.tenants,
      hm = ac.holdMonths,
      S = LM.struct,
      area =
        ten.reduce(function (t, x) {
          return t + x.sf;
        }, 0) || 1,
      cols = n + 2,
      sm = bkLeaseSummary(s);
    var yr = function (a, y) {
        return sumYear(a, y, hm);
      },
      avg = function (a, y) {
        return avgYear(a, y, hm);
      },
      Ln = function (y, k) {
        return num(((ac.arr[y - 1] || {}).lines || {})[k]);
      },
      add = function (vals) {
        return vals.reduce(function (a, b) {
          return a + b;
        }, 0);
      };
    var line = function (label, f, cls) {
      var vals = ac.arr.map(function (a) {
        return f(a.y);
      });
      return (
        '<tr class="' +
        (cls || '') +
        '"><td>' +
        esc(label) +
        '</td>' +
        vals
          .map(function (v) {
            return '<td class="r">' + money(v) + '</td>';
          })
          .join('') +
        '<td class="r">' +
        money(add(vals)) +
        '</td></tr>'
      );
    };
    var occ = function (label, a) {
      return (
        '<tr class="dim"><td>' +
        esc(label) +
        '</td>' +
        ac.arr
          .map(function (x) {
            return '<td class="r">' + pct(avg(a, x.y), 2) + '</td>';
          })
          .join('') +
        '<td></td></tr>'
      );
    };
    var secRow = function (text) {
      return '<tr class="sec"><td colspan="' + cols + '">' + text + '</td></tr>';
    };
    /* A. the supplemental: each tenant's lease as entered, and the rollover terms the engine runs it with */
    var inPlace = function (t) {
      var L = (s.leases || [])[t.i] || {},
        vac = !(String(L.status) !== 'Vacant' && (num(L.rent) > 0 || L.end)),
        e = bkParseDealDate(L.end, null),
        yrs = vac ? null : Math.max(0, (e ? S.idx(e) : S.hold) / 12);
      var inc =
        Array.isArray(L.steps) && L.steps.length
          ? 'Dated steps (' + L.steps.length + ')'
          : L.esc === 'cpi'
            ? 'CPI, floor ' + pct(num(L.bump), 1)
            : num(L.bump)
              ? pct(num(L.bump), 1) + ' a year'
              : 'None';
      return (
        '<tr><td>' +
        esc(t.name) +
        (L.suite && String(t.name).indexOf(String(L.suite)) < 0
          ? ' <span class="dim">' + esc(L.suite) + '</span>'
          : '') +
        '</td><td class="r">' +
        fmt(t.sf) +
        ' SF</td><td class="r">' +
        pct(t.sf / area, 2) +
        '</td><td>' +
        (vac ? 'Vacant' : 'Occupied') +
        '</td><td class="c rp-dt">' +
        (vac ? '' : L.start ? esc(L.start) : '<span class="dim">Not given</span>') +
        '</td><td class="c rp-dt">' +
        (vac ? '' : L.end ? esc(L.end) : '<span class="dim">Open</span>') +
        '</td><td class="r">' +
        (yrs == null ? '-' : yrs.toFixed(1) + ' yrs') +
        '</td><td class="r">' +
        (vac ? '-' : money(num(L.rent), 2)) +
        '</td><td class="r">' +
        money(num(L.mkt) > 0 ? num(L.mkt) : num(L.rent), 2) +
        '</td><td>' +
        esc(vac ? '' : inc) +
        '</td><td>' +
        esc(vac ? '' : REC_NAMES[L.recType] || 'NNN') +
        '</td></tr>'
      );
    };
    var terms =
      '<div class="rp-sec">Tenants in Place</div><table class="rp-tbl rp-auto" id="rp-lterms"><thead><tr><th>Tenant</th><th class="r">Area (SF)</th><th class="r">% of Schedule</th><th>Status</th><th class="c rp-dt">Lease Start</th><th class="c rp-dt">Lease End</th><th class="r">Years Remaining</th><th class="r">In-Place Rent ($ / SF / Year)</th><th class="r">Market Rent ($ / SF / Year)</th><th>Annual Increase</th><th>Recoveries</th></tr></thead><tbody>' +
      ten.map(inPlace).join('') +
      '<tr class="sub"><td>Total / weighted average</td><td class="r">' +
      fmt(area) +
      ' SF</td><td class="r">' +
      pct(1, 2) +
      '</td><td>' +
      pct(sm.occPct, 1) +
      ' occupied</td><td></td><td></td><td class="r">' +
      sm.walt.toFixed(1) +
      ' yrs</td><td class="r">' +
      money(sm.inPlacePsf, 2) +
      '</td><td class="r">' +
      money(sm.marketPsf, 2) +
      '</td><td></td><td></td></tr></tbody></table>';
    var rpTerm = function (m) {
      return m >= 1200
        ? '<span class="dim" title="No lease term set in the leasing assumptions: the model holds the lease in place (a ' +
            fmt(m) +
            '-month term)">Not set</span>'
        : fmt(m) + ' mo';
    };
    var roll =
      '<div class="rp-sec">Rollover Terms at Expiry</div><table class="rp-tbl rp-auto" id="rp-lroll"><thead><tr><th>Tenant</th><th class="r">Renewal Probability</th><th class="r">Downtime (Months)</th><th class="r">New Lease Term (Months)</th><th class="r">Renewal Term (Months)</th><th class="r">Free Rent, New (Months)</th><th class="r">Free Rent, Renewal (Months)</th><th class="r">TI, New ($ / SF)</th><th class="r">TI, Renewal ($ / SF)</th><th class="r">LC, New</th><th class="r">LC, Renewal</th></tr></thead><tbody>' +
      ten
        .map(function (t) {
          var r = t.roll || {};
          return (
            '<tr><td>' +
            esc(t.name) +
            '</td><td class="r">' +
            pct(r.p, 0) +
            '</td><td class="r">' +
            fmt(r.down) +
            ' mo</td><td class="r">' +
            rpTerm(r.termN) +
            '</td><td class="r">' +
            rpTerm(r.termR) +
            '</td><td class="r">' +
            fmt(r.freeN) +
            ' mo</td><td class="r">' +
            fmt(r.freeR) +
            ' mo</td><td class="r">' +
            money(r.tiN, 2) +
            '</td><td class="r">' +
            money(r.tiR, 2) +
            '</td><td class="r">' +
            pct(r.lcN, 1) +
            '</td><td class="r">' +
            pct(r.lcR, 1) +
            '</td></tr>'
          );
        })
        .join('') +
      '</tbody></table>';
    /* B. tenant by tenant, by year */
    var heads =
      fcRow(ac.arr.length, 1) +
      '<tr><th>Dollars</th>' +
      ac.arr
        .map(function (a) {
          return '<th class="r">Year ' + a.y + '</th>';
        })
        .join('') +
      '<th class="r">Total</th></tr><tr class="rp-pe"><th>For the years ending</th>' +
      ac.arr
        .map(function (a) {
          return '<th class="r">' + esc(periodEnd(s, a.y)) + '</th>';
        })
        .join('') +
      '<th></th></tr>';
    var block = function (B) {
      return (
        line('Base Rent Before Free Rent', function (y) {
          return yr(B.rent, y) + yr(B.free, y);
        }) +
        line('Free Rent', function (y) {
          return -yr(B.free, y);
        }) +
        line(
          'Base Rent Collected',
          function (y) {
            return yr(B.rent, y);
          },
          'sub'
        ) +
        line('Expense Recoveries', function (y) {
          return yr(B.rec, y);
        }) +
        line(
          'Total Rent Revenue',
          function (y) {
            return yr(B.rent, y) + yr(B.rec, y);
          },
          'sub'
        ) +
        line('Tenant Improvements', function (y) {
          return -yr(B.ti, y);
        }) +
        line('Leasing Commissions', function (y) {
          return -yr(B.lc, y);
        }) +
        line(
          'Total Leasing Costs',
          function (y) {
            return -(yr(B.ti, y) + yr(B.lc, y));
          },
          'sub'
        )
      );
    };
    var per = ten
      .map(function (t, i) {
        return (
          secRow(esc(t.name) + ' &middot; ' + fmt(t.sf) + ' SF &middot; ' + pct(t.sf / area, 2) + ' of the schedule') +
          occ('Occupancy (average of the year)', LM.byT[i].occ) +
          block(LM.byT[i])
        );
      })
      .join('');
    /* B2. Argus's orientation: each line, with every tenant under it, then the line's total. The tenant rows are the same series as the tenant blocks below, the other way round, and each total
     is the schedule's own series (LM), so the tenants under a line must add up to it. A tenant with nothing on a line in any year is left out of that line, as the Cash Flow Report leaves out zero lines. */
    var LINES = [
      [
        'Base Rent Before Free Rent',
        function (B, y) {
          return yr(B.rent, y) + yr(B.free, y);
        }
      ],
      [
        'Free Rent',
        function (B, y) {
          return -yr(B.free, y);
        }
      ],
      [
        'Base Rent Collected',
        function (B, y) {
          return yr(B.rent, y);
        }
      ],
      [
        'Expense Recoveries',
        function (B, y) {
          return yr(B.rec, y);
        }
      ],
      [
        'Total Rent Revenue',
        function (B, y) {
          return yr(B.rent, y) + yr(B.rec, y);
        },
        'tot'
      ],
      [
        'Tenant Improvements',
        function (B, y) {
          return -yr(B.ti, y);
        }
      ],
      [
        'Leasing Commissions',
        function (B, y) {
          return -yr(B.lc, y);
        }
      ],
      [
        'Total Leasing Costs',
        function (B, y) {
          return -(yr(B.ti, y) + yr(B.lc, y));
        },
        'tot'
      ]
    ];
    var nz = function (f) {
      return ac.arr.some(function (a) {
        return Math.abs(f(a.y)) >= 0.5;
      });
    };
    var byLine = LINES.map(function (L) {
      var tr = ten
        .map(function (t, i) {
          var f = function (y) {
            return L[1](LM.byT[i], y);
          };
          return nz(f) ? line(t.name, f, 'ten') : '';
        })
        .join('');
      return (
        secRow(esc(L[0])) +
        (tr || '<tr class="ten nil"><td colspan="' + cols + '">No tenant has a figure on this line.</td></tr>') +
        line(
          /^Total /.test(L[0]) ? L[0] : 'Total ' + L[0],
          function (y) {
            return L[1](LM, y);
          },
          L[2] || 'sub'
        )
      );
    }).join('');
    /* C. every tenant together, then the bridge from potential retail income to the retail revenue in Effective Gross Revenue (the Cash Flow Report's own retail lines) */
    var all = secRow('All Tenants') + occ('Occupancy (area weighted, average of the year)', LM.occ) + block(LM);
    var vacTot = function (y) {
        return Ln(y, 'commVac') - Ln(y, 'commFree') - Ln(y, 'commCredit');
      },
      gv = function (y) {
        return -yr(LM.genVac || [], y);
      };
    var bridge =
      secRow('Bridge to Retail Revenue in Effective Gross Revenue') +
      line('Potential Base Rent and Recoveries - Retail', function (y) {
        return Ln(y, 'commGross');
      }) +
      line('Free Rent', function (y) {
        return Ln(y, 'commFree');
      }) +
      line('Absorption and Turnover Vacancy', function (y) {
        return vacTot(y) - gv(y);
      }) +
      line('General Vacancy Allowance', gv) +
      line('Credit Loss', function (y) {
        return Ln(y, 'commCredit');
      }) +
      line(
        'Retail Revenue in Effective Gross Revenue',
        function (y) {
          return Ln(y, 'commGross') + Ln(y, 'commFree') + vacTot(y) + Ln(y, 'commCredit');
        },
        'tot'
      );
    var notes = (LM.issues || [])
      .filter(function (x) {
        return x.level !== 'info';
      })
      .map(function (x) {
        var tn = ten.filter(function (q) {
          return q.i === x.t;
        })[0];
        return '<li>' + esc((tn ? tn.name : 'Tenant') + ': ' + x.msg) + '</li>';
      })
      .join('');
    return {
      title: 'Lease Audit Report',
      crumbs: 'Reports',
      desc: '',
      sidebar: '',
      meta: { Property: esc(s.name || 'Untitled'), Tenants: ten.length, Years: n },
      main:
        '<div class="ae rp">' +
        bar('rp-leaseline,rp-leaseaudit') +
        head(s, 'Lease Audit and Supplemental') +
        terms +
        roll +
        '<div class="rp-sec">Line by Line</div><table class="rp-tbl" id="rp-leaseline"><thead>' +
        heads +
        '</thead><tbody>' +
        byLine +
        '</tbody></table>' +
        '<div class="rp-sec">Tenant by Tenant</div><table class="rp-tbl" id="rp-leaseaudit"><thead>' +
        heads +
        '</thead><tbody>' +
        per +
        all +
        bridge +
        '</tbody></table>' +
        '<div class="rp-sec">How to Read This</div><ul class="rp-ul"><li>Line by Line lists every tenant under each line, then the line\'s total for the whole schedule; Tenant by Tenant shows the same figures the other way round.</li><li>Each tenant is probability weighted at its expiry: a tenant at a 65% renewal chance shows 65% of the renewal rent and 35% of the rent after downtime and free rent.</li><li>Vacancy is not shared out among tenants. The engine prices occupied space and grosses it up to the whole schedule at full occupancy, so the vacancy and the allowance for general vacancy sit in the bridge at the foot, which ends on the retail revenue in the Cash Flow Report.</li><li>Tenant improvements and leasing commissions are capital below Net Operating Income, as in the Cash Flow Report.</li></ul>' +
        (notes ? '<div class="rp-sec">Check These</div><ul class="rp-ul">' + notes + '</ul>' : '') +
        '</div>'
    };
  }
  /* ---------- registration ---------- */
  var SHEETS = [
    ['Cash Flow Report', sheetCF],
    ['Sources and Uses Report', sheetSU],
    ['Valuation Report', sheetVal],
    ['Present Value Report', sheetPV],
    ['Tenant Report', sheetTen],
    ['Lease Schedule', sheetLease],
    ['Lease Audit Report', sheetLeaseAudit],
    ['Audit Report', sheetAud]
  ];
  SHEETS.forEach(function (x) {
    var name = x[0],
      fn = x[1],
      wrapped = function () {
        if (
          typeof window.bkHasActiveDeal === 'function' &&
          !window.bkHasActiveDeal() &&
          typeof window.bkEmptyState === 'function'
        )
          return window.bkEmptyState(name);
        return fn();
      };
    if (typeof window.bkRegisterRenderer === 'function') window.bkRegisterRenderer(name, wrapped);
    else RENDERERS[name] = wrapped;
  });
  if (
    !GROUPS.some(function (g) {
      return g.id === 'reports';
    })
  ) {
    var at = Math.max(
      0,
      GROUPS.findIndex(function (g) {
        return g.id === 'editor';
      }) + 1
    );
    GROUPS.splice(at, 0, {
      id: 'reports',
      label: 'Reports',
      color: '#3F6B4A',
      sheets: SHEETS.map(function (x) {
        return x[0];
      })
    });
    var ni =
      NAV_TABS.findIndex(function (t) {
        return t.id === 'editor';
      }) + 1;
    NAV_TABS.splice(ni, 0, { id: 'reports', label: 'Reports', groups: ['reports'] });
  }
  if (typeof bkBuildRail === 'function') bkBuildRail();
})();
