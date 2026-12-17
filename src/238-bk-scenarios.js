/* SCENARIOS: save the deal's inputs as a named scenario, and compare any two (the current inputs, the Upside or Downside case, a saved scenario, a saved version) on the nine measures that decide a deal,
   with what changed, what each change did, and how the changes interact.
   One engine. Every figure here is the existing deterministic underwriting engine run on a scratch copy of a scenario's inputs (the same in-memory swap the sensitivity grid uses), read through
   the same functions the pages read (bkHeadline, bkDebt, bkMonthlyReturns). Nothing is recalculated here, and nothing touches the saved deal: a comparison saves nothing, and saving a scenario
   stores a copy of the inputs beside them (_scenarios), never over them.
   Attribution (owner decision, November 2026): each changed input is applied ALONE to scenario A and the engine is run; that is the input's own effect. The interaction line is the combined result
   less the sum of the separate effects, so the pieces add exactly to the total change, in any order. An input that cannot be applied alone (it needs a companion input to be a valid structure) is
   attributed together with its companions as a group, with the reason; it is never approximated. */
(function () {
  'use strict';
  if (typeof bkLoad !== 'function' || typeof bkSave !== 'function' || typeof RENDERERS === 'undefined') return;
  var MAXS = 20,
    SKIP = {
      _history: 1,
      _scenarios: 1,
      _defaultsConfirmed: 1,
      _rolloverConfirmed: 1,
      _scenarioGroups: 1,
      scenarioCase: 1,
      dealId: 1,
      name: 1,
      status: 1,
      location: 1,
      _fixture: 1
    };
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function num(v) {
    var n = Number(v);
    return isFinite(n) ? n : NaN;
  }
  function eq(a, b) {
    return a === b || JSON.stringify(a) === JSON.stringify(b);
  }
  function active() {
    return typeof window.bkHasActiveDeal !== 'function' || window.bkHasActiveDeal();
  }
  function isDev(s) {
    return /develop|redevelop/i.test(String((s || {}).dealType || ''));
  }
  /* curveShiftRent is the case drivers' shift to rent growth, in percentage points; unset means no shift. The shared history formatter would print it as a bare decimal and an unset one as "(blank)". */
  var NAMES = { curveShiftRent: 'Rent growth shift (points)' };
  function pretty(k) {
    return NAMES[k] || (typeof window.bkHistoryPretty === 'function' ? window.bkHistoryPretty(k) : String(k));
  }
  function fmt(k, v) {
    if (k === 'curveShiftRent') {
      var n = Number(v) || 0;
      return (n > 0 ? '+' : '') + (n * 100).toFixed(2).replace(/\.?0+$/, '') + '%';
    }
    return typeof window.bkHistoryFmt === 'function' ? window.bkHistoryFmt(k, v) : String(v);
  }

  /* ------------------------------------------------------------------ the nine measures (and the detail) */
  var M = [
    /* id, label, kind (money | pct | x), where it comes from */
    {
      id: 'value',
      label: 'Property value',
      kind: 'money',
      note: 'the value the loan is sized on (price or appraised value, per the deal)'
    },
    { id: 'noi', label: 'NOI', kind: 'money', note: 'year-1 net operating income' },
    {
      id: 'cf',
      label: 'Cash flow',
      kind: 'money',
      note: 'year-1 cash flow after debt service and the preferred equity and mezzanine payments'
    },
    { id: 'equity', label: 'Equity', kind: 'money', note: 'total contributed equity' },
    { id: 'ltv', label: 'LTV', kind: 'pct', note: 'loan to the value the loan is sized on' },
    { id: 'dscr', label: 'Lender DSCR', kind: 'x', note: 'going-in lender coverage (stabilized for a development)' },
    { id: 'dy', label: 'Debt yield', kind: 'pct', note: 'lender NOI to the loan, as Financing Compare reads it' },
    { id: 'irr', label: 'IRR', kind: 'pct', note: 'levered IRR' },
    { id: 'moic', label: 'Equity multiple', kind: 'x', note: 'levered multiple' }
  ];
  var X = [
    { id: 'profit', label: 'Profit', kind: 'money', note: 'distributions less contributions' },
    { id: 'uirr', label: 'Unlevered IRR', kind: 'pct', note: '' },
    { id: 'exitv', label: 'Exit value', kind: 'money', note: 'gross sale price' },
    { id: 'debtsale', label: 'Debt at sale', kind: 'money', note: 'balance repaid at the sale' },
    { id: 'exitltv', label: 'Debt at sale / exit value', kind: 'pct', note: 'the exposure left at exit' },
    { id: 'req', label: 'Capital required (peak equity)', kind: 'money', note: 'the most equity the deal needs' },
    {
      id: 'rel',
      label: 'Capital released (refinancing)',
      kind: 'money',
      note: 'refinancing proceeds returned before the sale'
    }
  ];
  window.BK_SCENARIO_MEASURES = M;
  window.BK_SCENARIO_DETAIL = X;

  /* run fn on a scratch copy of the inputs: bkLoad and bkSave are swapped for the call, so nothing reaches the saved deal (the memo keys on what bkLoad returns, so it cannot hand back another scenario's answer) */
  window.bkScenarioRun = function (inputs, fn) {
    var scratch = Object.assign({}, inputs);
    delete scratch._history;
    delete scratch._scenarios;
    scratch.scenarioCase = 'Base';
    var oL = window.bkLoad,
      oS = window.bkSave;
    window.bkLoad = function () {
      return scratch;
    };
    window.bkSave = function (d) {
      Object.assign(scratch, d);
      return d;
    };
    try {
      return fn(scratch);
    } finally {
      window.bkLoad = oL;
      window.bkSave = oS;
    }
  };
  /* the measures of one scenario, from the engine's own functions */
  window.bkScenarioMetrics = function (inputs) {
    var out = { ok: false, v: {}, d: {} };
    M.concat(X).forEach(function (m) {
      (m.id in { value: 1, noi: 1, cf: 1, equity: 1, ltv: 1, dscr: 1, dy: 1, irr: 1, moic: 1 } ? out.v : out.d)[m.id] =
        NaN;
    });
    try {
      window.bkScenarioRun(inputs, function (s) {
        var h = window.bkHeadline(),
          dev = isDev(s),
          d = dev ? null : bkDebt(),
          x = bkMonthlyReturns(),
          u = null,
          y1 = 0,
          rel = 0,
          i;
        try {
          u = bkAnnualCF();
        } catch (e) {}
        for (i = 0; i < (x.rows || []).length; i++) {
          var r = x.rows[i];
          if (r.y === 1) y1 += (r.cf || 0) + (r.eqDraw || 0);
          rel += Math.max(0, r.refi || 0);
        }
        out.v.value = d ? num(d.ltvValue) : NaN;
        out.v.noi = num(h.noi);
        out.v.cf = y1;
        out.v.equity = num(h.tce);
        out.v.ltv = d ? num(d.ltv) : NaN;
        out.v.dscr = num(h.dscr);
        out.v.dy = d && Number(d.loan) > 0 ? num(d.dscrNoi) / Number(d.loan) : NaN;
        out.v.irr = num(h.levIRR);
        out.v.moic = num(h.levMOIC);
        out.d.profit = num(h.profit);
        out.d.uirr = num(h.unlevIRR);
        out.d.exitv = u ? num(u.grossSale) : NaN;
        out.d.debtsale = d ? num(d.debtAtSale) : NaN;
        out.d.exitltv = out.d.exitv > 0 && isFinite(out.d.debtsale) ? out.d.debtsale / out.d.exitv : NaN;
        out.d.req = num(h.peak);
        out.d.rel = rel;
        out.ok = true;
      });
    } catch (e) {
      out.error = String((e && e.message) || e);
    }
    return out;
  };

  /* ------------------------------------------------------------------ the scenarios in the deal */
  function snapshot(s) {
    var o = {},
      k;
    for (k in s) {
      if (k !== '_history' && k !== '_scenarios') o[k] = s[k];
    }
    return o;
  }
  function list(s) {
    return (s && s._scenarios) || [];
  }
  window.bkScenarioList = function () {
    return list(bkLoad()).map(function (x) {
      return { id: x.id, t: x.t, name: x.name, note: x.note || '', irr: x.irr, moic: x.moic };
    });
  };
  window.bkScenarioSave = function (name, note, auto) {
    if (!active()) return null;
    var s = bkLoad(),
      L = list(s).slice(),
      snap = snapshot(s),
      m = window.bkScenarioMetrics(snap),
      nm =
        String(name || '')
          .trim()
          .slice(0, 80) || 'Scenario ' + (L.length + 1);
    var v = {
      id: 'sc' + Date.now().toString(36) + Math.floor(Math.random() * 1e3).toString(36),
      t: Date.now(),
      name: nm,
      note: String(note || '').slice(0, 200),
      auto: !!auto,
      irr: m.v.irr,
      moic: m.v.moic,
      j: JSON.stringify(snap)
    };
    L.push(v);
    while (L.length > MAXS) {
      var i = L.findIndex(function (x) {
        return x.auto;
      });
      L.splice(i >= 0 ? i : 0, 1);
    }
    s._scenarios = L;
    bkSave(s);
    return v.id;
  };
  window.bkScenarioRename = function (id, name) {
    var s = bkLoad(),
      L = list(s).slice(),
      c = false;
    L = L.map(function (x) {
      if (x.id === id) {
        c = true;
        return Object.assign({}, x, {
          name:
            String(name || x.name)
              .trim()
              .slice(0, 80) || x.name
        });
      }
      return x;
    });
    if (c) {
      s._scenarios = L;
      bkSave(s);
    }
    return c;
  };
  window.bkScenarioDelete = function (id) {
    var s = bkLoad(),
      L = list(s).filter(function (x) {
        return x.id !== id;
      });
    if (L.length === list(s).length) return false;
    s._scenarios = L;
    bkSave(s);
    return true;
  };
  /* make a scenario the deal's working inputs: the present inputs are saved as a scenario first, so nothing is lost */
  window.bkScenarioMakeCurrent = function (id) {
    var s = bkLoad(),
      v = list(s).filter(function (x) {
        return x.id === id;
      })[0];
    if (!v) return false;
    window.bkScenarioSave('Before switching to "' + v.name + '"', '', true);
    var s2 = bkLoad(),
      snap = JSON.parse(v.j);
    snap._history = s2._history;
    snap._scenarios = s2._scenarios;
    bkSave(snap);
    if (typeof showSheet === 'function') showSheet('Scenarios');
    return true;
  };
  window.bkScenarioMakeCurrentAsk = function (id) {
    var v = list(bkLoad()).filter(function (x) {
      return x.id === id;
    })[0];
    if (
      v &&
      window.confirm(
        'Make "' +
          v.name +
          '" the deal\'s working inputs? Your present inputs are saved as a scenario first, so you can come back.'
      )
    )
      window.bkScenarioMakeCurrent(id);
  };

  /* the inputs behind a choice in the comparison: { type:'current' } | { type:'case', name } | { type:'scenario', id } | { type:'version', id } */
  window.bkScenarioSources = function () {
    var s = bkLoad(),
      out = [{ key: 'current', label: 'Current inputs (Base case)' }];
    ['Upside', 'Downside'].forEach(function (c) {
      out.push({ key: 'case:' + c, label: c + " case (the deal's case drivers)" });
    });
    list(s).forEach(function (x) {
      out.push({ key: 'scenario:' + x.id, label: 'Scenario: ' + x.name });
    });
    ((s._history && s._history.versions) || []).forEach(function (v) {
      out.push({ key: 'version:' + v.id, label: 'Version: ' + v.note });
    });
    return out;
  };
  window.bkScenarioInputs = function (key) {
    var s = bkLoad(),
      p = String(key || 'current').split(':'),
      t = p[0],
      id = p.slice(1).join(':');
    if (t === 'current') return snapshot(s);
    if (t === 'case') {
      var ov = typeof window.bkScenarioOverrides === 'function' ? window.bkScenarioOverrides(s, id) : {};
      return Object.assign(snapshot(s), ov);
    }
    if (t === 'scenario') {
      var v = list(s).filter(function (x) {
        return x.id === id;
      })[0];
      return v ? JSON.parse(v.j) : null;
    }
    if (t === 'version') {
      var w = ((s._history && s._history.versions) || []).filter(function (x) {
        return x.id === id;
      })[0];
      return w ? JSON.parse(w.j) : null;
    }
    return null;
  };

  /* ------------------------------------------------------------------ attribution */
  /* inputs that are one structure and cannot be applied alone (each needs its companions to be a valid deal): attributed together, with the reason */
  var DEP = [
    {
      id: 'rate',
      label: 'Floating or fixed rate terms',
      keys: ['debtRateType', 'debtIndexName', 'debtIndexRate', 'debtSpread', 'debtFloor', 'debtCap'],
      why: 'The rate type decides which of the index, spread, floor, cap and fixed coupon the loan uses, so changing one without the others is not a loan the lender could write.'
    },
    {
      id: 'io',
      label: 'Repayment structure',
      keys: ['repayType', 'acqIO', 'ioBasis'],
      why: 'The repayment type and its interest-only period and basis define one payment schedule.'
    },
    {
      id: 'prepay',
      label: 'Prepayment terms',
      keys: ['prepayType', 'prepayLockoutMonths', 'prepayTreasury', 'prepayPct', 'prepayStepdown'],
      why: 'A prepayment type needs its own lockout and index terms to price an early payoff.'
    },
    {
      id: 'pref',
      label: 'Preferred equity terms',
      keys: [
        'prefAmount',
        'prefPct',
        'prefCurrentRate',
        'prefAccrualRate',
        'prefMinMultiple',
        'prefShortfall',
        'prefRedemption'
      ],
      why: 'Preferred equity is one instrument: its size, return, minimum multiple and how a shortfall is treated only mean something together.'
    },
    {
      id: 'mezz',
      label: 'Mezzanine loan terms',
      keys: ['mezzAmount', 'mezzCLTV', 'mezzRate', 'mezzPikRate', 'mezzOrigFee', 'mezzTerm'],
      why: 'A mezzanine loan is one instrument: its size, rates, fee and term only mean something together.'
    },
    {
      id: 'growth',
      label: 'Market rent growth (residential and commercial)',
      keys: ['rentGrowth', 'commercialRentGrowth'],
      why: 'The scenario drivers move both rent growth rates together as one assumption.'
    }
  ];
  function diff(A, B) {
    var keys = {},
      k,
      out = [];
    for (k in A) keys[k] = 1;
    for (k in B) keys[k] = 1;
    Object.keys(keys)
      .sort()
      .forEach(function (k) {
        if (SKIP[k]) return;
        var a = A[k],
          b = B[k];
        if ((a === undefined || a === null || a === '') && (b === undefined || b === null || b === '')) return;
        if (!eq(a, b)) out.push({ k: k, from: a, to: b });
      });
    return out;
  }
  function withKeys(A, B, keys) {
    var o = Object.assign({}, A);
    keys.forEach(function (k) {
      if (B[k] === undefined) delete o[k];
      else o[k] = B[k];
    });
    return o;
  }
  function vec(m) {
    var o = {};
    M.forEach(function (x) {
      o[x.id] = m.v[x.id];
    });
    X.forEach(function (x) {
      o[x.id] = m.d[x.id];
    });
    return o;
  }
  function sub(a, b) {
    var o = {};
    Object.keys(a).forEach(function (k) {
      o[k] = isFinite(a[k]) && isFinite(b[k]) ? a[k] - b[k] : null;
    });
    return o;
  }
  /* compare(A inputs, B inputs, opts): the measures of each, the inputs that differ, each driver's own effect, the groups, the interaction and the reconciliation */
  window.bkScenarioCompare = function (A, B, opts) {
    opts = opts || {};
    var mA = window.bkScenarioMetrics(A),
      mB = window.bkScenarioMetrics(B),
      vA = vec(mA),
      vB = vec(mB),
      total = sub(vB, vA),
      ch = diff(A, B),
      used = {},
      drivers = [],
      groups = [];
    var res = {
      a: vA,
      b: vB,
      total: total,
      changes: ch,
      drivers: drivers,
      groups: groups,
      ok: mA.ok && mB.ok,
      errors: [mA.error, mB.error].filter(Boolean)
    };
    if (!res.ok) return res;
    /* the declared groups (two or more of a group's inputs changed) */
    DEP.forEach(function (g) {
      var present = g.keys.filter(function (k) {
        return ch.some(function (c) {
          return c.k === k;
        });
      });
      if (present.length < 2) return;
      present.forEach(function (k) {
        used[k] = 1;
      });
      var m = window.bkScenarioMetrics(withKeys(A, B, present));
      groups.push({ id: g.id, label: g.label, keys: present, why: g.why, impact: sub(vec(m), vA), ok: m.ok });
    });
    /* each remaining input alone; one the engine cannot run alone is attributed with the others that cannot */
    var stuck = [];
    (opts.order ? opts.order(ch.slice()) : ch).forEach(function (c) {
      if (used[c.k]) return;
      var m = window.bkScenarioMetrics(withKeys(A, B, [c.k]));
      if (!m.ok || (isFinite(vA.irr) && !isFinite(m.v.irr) && isFinite(vB.irr))) {
        stuck.push(c.k);
        return;
      }
      drivers.push({ k: c.k, label: pretty(c.k), from: c.from, to: c.to, impact: sub(vec(m), vA) });
    });
    if (stuck.length) {
      var m2 = window.bkScenarioMetrics(withKeys(A, B, stuck));
      groups.push({
        id: 'stuck',
        label: 'Inputs that need each other',
        keys: stuck,
        why: 'Applied on their own, each of these gives a deal the model cannot run (a missing or inconsistent companion input), so their effect is shown together, as one change.',
        impact: sub(vec(m2), vA),
        ok: m2.ok
      });
    }
    drivers.sort(function (a, b) {
      return a.k < b.k ? -1 : 1;
    });
    /* the interaction: the combined result less the sum of the separate effects. It is arithmetic on engine results, not a model run. */
    var inter = {},
      rec = {};
    Object.keys(total).forEach(function (k) {
      var s = 0,
        bad = total[k] === null;
      drivers.concat(groups).forEach(function (x) {
        if (x.impact[k] === null) bad = true;
        else s += x.impact[k];
      });
      inter[k] = bad ? null : total[k] - s;
      rec[k] = bad ? null : s + inter[k] - total[k];
    });
    res.interaction = inter;
    res.reconcile = rec;
    res.runs = 2 + drivers.length + groups.length;
    return res;
  };

  /* ------------------------------------------------------------------ the page */
  var selA = 'current',
    selB = 'case:Downside',
    selM = 'irr',
    result = null,
    busy = false;
  function fv(m, v) {
    if (v === null || v === undefined || !isFinite(v)) return 'n/a';
    if (m.kind === 'money') {
      var a = Math.abs(v),
        t = '$' + Math.round(a).toLocaleString('en-US');
      return v < 0 ? '(' + t + ')' : t;
    }
    if (m.kind === 'pct') return (v * 100).toFixed(2) + '%';
    return v.toFixed(2) + 'x';
  }
  function fd(m, v) {
    if (v === null || v === undefined || !isFinite(v)) return 'n/a';
    var s = v > 0 ? '+' : v < 0 ? '−' : '';
    var a = Math.abs(v);
    if (Math.abs(v) < (m.kind === 'money' ? 0.5 : 5e-7)) return '–';
    if (m.kind === 'money') return s + '$' + Math.round(a).toLocaleString('en-US');
    if (m.kind === 'pct') return s + (a * 100).toFixed(2) + ' pts';
    return s + a.toFixed(2) + 'x';
  }
  /* the two drop-downs sit inside a sentence ("Compare A with B"); a screen reader needs each one named */
  var SEL_NAME = {
    'bk-sc-a': 'Scenario A, the first state to compare',
    'bk-sc-b': 'Scenario B, the second state to compare'
  };
  function sel(id, cur) {
    var S = window.bkScenarioSources();
    return (
      '<select id="' +
      id +
      '" aria-label="' +
      (SEL_NAME[id] || 'Scenario') +
      '" onchange="bkScenarioPick(\'' +
      id +
      '\',this.value)">' +
      S.map(function (o) {
        return (
          '<option value="' + esc(o.key) + '"' + (o.key === cur ? ' selected' : '') + '>' + esc(o.label) + '</option>'
        );
      }).join('') +
      '</select>'
    );
  }
  window.bkScenarioPick = function (id, v) {
    if (id === 'bk-sc-a') selA = v;
    else if (id === 'bk-sc-b') selB = v;
    else if (id === 'bk-sc-m') selM = v;
    if (id !== 'bk-sc-m') result = null;
    if (typeof showSheet === 'function') showSheet('Scenarios');
  };
  window.bkScenarioRunCompare = function () {
    if (busy) return;
    busy = true;
    try {
      var A = window.bkScenarioInputs(selA),
        B = window.bkScenarioInputs(selB);
      result =
        A && B ? window.bkScenarioCompare(A, B) : { ok: false, errors: ['One of the scenarios could not be found.'] };
      result.labels = [selA, selB];
    } finally {
      busy = false;
    }
    if (typeof showSheet === 'function') showSheet('Scenarios');
  };
  window.bkScenarioSaveFromPage = function () {
    var n = document.getElementById('bk-sc-name'),
      nt = document.getElementById('bk-sc-note');
    var id = window.bkScenarioSave(n && n.value, nt && nt.value);
    if (id && typeof showSheet === 'function') showSheet('Scenarios');
  };
  window.bkScenarioRenameAsk = function (id) {
    var v = list(bkLoad()).filter(function (x) {
      return x.id === id;
    })[0];
    if (!v) return;
    var n = window.prompt('Scenario name', v.name);
    if (n !== null && n.trim()) {
      window.bkScenarioRename(id, n);
      if (typeof showSheet === 'function') showSheet('Scenarios');
    }
  };
  window.bkScenarioDeleteAsk = function (id) {
    var v = list(bkLoad()).filter(function (x) {
      return x.id === id;
    })[0];
    if (v && window.confirm('Delete the scenario "' + v.name + '"? The deal\'s own inputs are not touched.')) {
      window.bkScenarioDelete(id);
      if (result && result.labels && result.labels.indexOf('scenario:' + id) > -1) result = null;
      if (typeof showSheet === 'function') showSheet('Scenarios');
    }
  };
  window.bkScenarioGroupConfirm = function (id) {
    var s = bkLoad();
    s._scenarioGroups = Object.assign({}, s._scenarioGroups || {});
    s._scenarioGroups[id] = true;
    bkSave(s);
    if (typeof showSheet === 'function') showSheet('Scenarios');
  };
  function tbl(head, body, cls) {
    return (
      '<div class="tbl-wrap" style="margin-top:12px"><table class="fin ' +
      (cls || '') +
      '"><thead>' +
      head +
      '</thead><tbody>' +
      body +
      '</tbody></table></div>'
    );
  }
  function manage(s) {
    var L = list(s),
      rows = L.map(function (x) {
        return (
          '<tr><td class="rowlabel">' +
          esc(x.name) +
          (x.auto ? ' <span style="opacity:.6;font-size:.85em">(saved automatically)</span>' : '') +
          '</td><td>' +
          esc(new Date(x.t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })) +
          '</td><td>' +
          (isFinite(x.irr) ? (x.irr * 100).toFixed(2) + '%' : 'n/a') +
          '</td><td>' +
          (isFinite(x.moic) ? x.moic.toFixed(2) + 'x' : 'n/a') +
          '</td><td style="text-align:left"><button type="button" class="bk-btn" onclick="bkScenarioMakeCurrentAsk(\'' +
          x.id +
          '\')">Make current</button> <button type="button" class="bk-btn" onclick="bkScenarioRenameAsk(\'' +
          x.id +
          '\')">Rename</button> <button type="button" class="bk-btn" onclick="bkScenarioDeleteAsk(\'' +
          x.id +
          '\')">Delete</button></td></tr>'
        );
      }).join('');
    return (
      '<div class="tbl-wrap"><table class="fin"><caption>Save the current inputs as a scenario</caption><tbody><tr><td class="rowlabel">Name</td><td style="text-align:left"><input id="bk-sc-name" type="text" maxlength="80" placeholder="e.g. 7-year hold, sell 2033" style="width:280px"></td></tr><tr><td class="rowlabel">Note</td><td style="text-align:left"><input id="bk-sc-note" type="text" maxlength="200" placeholder="what this scenario assumes (optional)" style="width:420px"> <button type="button" class="bk-btn" onclick="bkScenarioSaveFromPage()">Save as scenario</button></td></tr></tbody></table></div>' +
      '<div class="bk-ds-note">A scenario is a copy of every input as it is now. Saving never changes the deal\'s inputs, and a comparison never saves anything. To explore an alternative, save the current inputs, change them, and save again; the deal\'s original underwriting stays as a scenario to come back to.</div>' +
      (L.length
        ? tbl(
            '<tr><th class="rowlabel-h">Saved scenario</th><th>Saved</th><th>IRR</th><th>Multiple</th><th style="text-align:left">Actions</th></tr>',
            rows
          )
        : '<div class="bk-ds-note">No scenarios saved yet.</div>')
    );
  }
  function results(s) {
    if (!result)
      return '<div class="bk-ds-note">Choose two to compare and press Compare. The comparison runs the same underwriting engine on each scenario\'s inputs; nothing is saved.</div>';
    if (!result.ok)
      return (
        '<div class="note-flag"><span>&#9888;</span><div><b>This comparison could not be run.</b> ' +
        esc((result.errors || []).join(' ') || 'The model could not calculate one of the two scenarios.') +
        '</div></div>'
      );
    var R = result,
      nm = function (k) {
        var S = window.bkScenarioSources().filter(function (o) {
          return o.key === k;
        })[0];
        return S ? S.label : k;
      },
      la = nm(R.labels[0]),
      lb = nm(R.labels[1]);
    var changed = R.changes.length
      ? tbl(
          '<tr><th class="rowlabel-h">Input</th><th>' + esc(la) + '</th><th>' + esc(lb) + '</th></tr>',
          R.changes
            .map(function (c) {
              return (
                '<tr><td class="rowlabel">' +
                esc(pretty(c.k)) +
                '</td><td>' +
                esc(fmt(c.k, c.from)) +
                '</td><td>' +
                esc(fmt(c.k, c.to)) +
                '</td></tr>'
              );
            })
            .join('')
        )
      : '<div class="bk-ds-note">The two scenarios have identical inputs.</div>';
    var nine =
      tbl(
        '<tr><th class="rowlabel-h">Measure</th><th>' + esc(la) + '</th><th>' + esc(lb) + '</th><th>Change</th></tr>',
        M.map(function (m) {
          return (
            '<tr><td class="rowlabel" title="' +
            esc(m.note) +
            '">' +
            esc(m.label) +
            '</td><td>' +
            fv(m, R.a[m.id]) +
            '</td><td>' +
            fv(m, R.b[m.id]) +
            '</td><td>' +
            fd(m, R.total[m.id]) +
            '</td></tr>'
          );
        }).join('')
      ) +
      '<details style="margin-top:8px"><summary>More detail: profit, exit, capital required and released</summary>' +
      tbl(
        '<tr><th class="rowlabel-h">Measure</th><th>' + esc(la) + '</th><th>' + esc(lb) + '</th><th>Change</th></tr>',
        X.map(function (m) {
          return (
            '<tr><td class="rowlabel" title="' +
            esc(m.note) +
            '">' +
            esc(m.label) +
            '</td><td>' +
            fv(m, R.a[m.id]) +
            '</td><td>' +
            fv(m, R.b[m.id]) +
            '</td><td>' +
            fd(m, R.total[m.id]) +
            '</td></tr>'
          );
        }).join('')
      ) +
      '</details>';
    var mm =
        M.concat(X).filter(function (m) {
          return m.id === selM;
        })[0] || M[7],
      rows = '',
      n = 0;
    R.drivers.forEach(function (d) {
      n++;
      rows +=
        '<tr><td class="rowlabel">' +
        esc(d.label) +
        '</td><td>' +
        esc(fmt(d.k, d.from)) +
        ' → ' +
        esc(fmt(d.k, d.to)) +
        '</td><td>' +
        fd(mm, d.impact[mm.id]) +
        '</td></tr>';
    });
    var conf = s._scenarioGroups || {},
      gnotes = '';
    R.groups.forEach(function (g) {
      rows +=
        '<tr><td class="rowlabel">' +
        esc(g.label) +
        ' <span class="status-chip">together</span></td><td>' +
        g.keys
          .map(function (k) {
            return esc(pretty(k));
          })
          .join(', ') +
        '</td><td>' +
        fd(mm, g.impact[mm.id]) +
        '</td></tr>';
      gnotes +=
        '<div class="note-flag"><span>&#9432;</span><div><b>' +
        esc(g.label) +
        ' is attributed as a group.</b> ' +
        esc(g.why) +
        ' Its effect is a real model run of the whole group, not a split. ' +
        (conf[g.id]
          ? '<span class="status-chip ok">Method confirmed</span>'
          : '<button type="button" class="bk-btn" onclick="bkScenarioGroupConfirm(\'' +
            g.id +
            '\')">Confirm this method</button>') +
        '</div></div>';
    });
    rows +=
      '<tr><td class="rowlabel">Interaction <span class="status-chip">remainder</span></td><td>the combined result less the sum of the separate effects</td><td>' +
      fd(mm, R.interaction[mm.id]) +
      '</td></tr>';
    rows +=
      '<tr class="grandtotal"><td class="rowlabel">Total change</td><td>' +
      esc(lb) +
      ' less ' +
      esc(la) +
      '</td><td>' +
      fd(mm, R.total[mm.id]) +
      '</td></tr>';
    var okRec = Math.abs(R.reconcile[mm.id] || 0) < 1e-9;
    var attr =
      '<div class="ae-row" style="margin-top:14px">What moved the result: show the effect on <select id="bk-sc-m" onchange="bkScenarioPick(\'bk-sc-m\',this.value)">' +
      M.concat(X)
        .map(function (m) {
          return (
            '<option value="' + m.id + '"' + (m.id === mm.id ? ' selected' : '') + '>' + esc(m.label) + '</option>'
          );
        })
        .join('') +
      '</select></div>' +
      tbl(
        '<tr><th class="rowlabel-h">Change</th><th style="text-align:left">From → to</th><th>Effect on ' +
          esc(mm.label) +
          '</th></tr>',
        rows
      ) +
      '<div class="bk-ds-note">Each changed input is applied alone to <b>' +
      esc(la) +
      '</b> and the model is run: that is its own effect, and it does not depend on the order. The interaction line is what the changes do together beyond their separate effects. ' +
      (okRec ? 'The effects and the interaction add exactly to the total change.' : '') +
      ' ' +
      R.runs +
      ' model runs.</div>' +
      gnotes;
    return (
      '<div class="rp-sec" style="margin-top:16px">1. What changed: the inputs that differ</div>' +
      changed +
      '<div class="rp-sec" style="margin-top:16px">2. What it did: the results</div>' +
      nine +
      '<div class="rp-sec" style="margin-top:16px">3. Why: what moved the result</div>' +
      attr
    );
  }
  function page() {
    if (!active() && typeof window.bkEmptyState === 'function') return window.bkEmptyState('Scenarios');
    var s = bkLoad();
    var cmp =
      '<div class="ae-row" style="margin:12px 0">Compare <b>A</b> ' +
      sel('bk-sc-a', selA) +
      ' with <b>B</b> ' +
      sel('bk-sc-b', selB) +
      ' <button type="button" class="pri bk-btn" onclick="bkScenarioRunCompare()">Compare</button></div>';
    return {
      title: 'Scenarios',
      crumbs: 'Analysis',
      desc: "Save the deal's inputs as scenarios, and compare any two: what changed, what it did, and why.",
      meta: { Scenarios: String(list(s).length), Deal: s.name || '' },
      sidebar: '',
      main:
        '<div class="ae rp">' +
        cmp +
        results(s) +
        '<div class="rp-sec" style="margin-top:22px">Your scenarios</div>' +
        manage(s) +
        '</div>'
    };
  }
  if (typeof window.bkRegisterRenderer === 'function') window.bkRegisterRenderer('Scenarios', page);
  else RENDERERS['Scenarios'] = page;
})();
