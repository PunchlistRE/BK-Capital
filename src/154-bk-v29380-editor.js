/* PROPERTY EDITOR. An ARGUS-style editor over the existing engine: seven tabs, each with one job, with sub-tabs inside. Every control writes the same deal fields the other sheets use,
   so nothing here is a second copy of the model. Amounts keep being stored as annual totals; "How Input" and "Frequency" only change how you enter and read a line. */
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
  function has(v) {
    return v !== null && v !== undefined && v !== '' && isFinite(Number(v));
  }
  function money(n, d) {
    n = Number(n);
    if (!isFinite(n)) return '-';
    var a = Math.abs(n),
      b = a.toLocaleString('en-US', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
    return n < 0 ? '($' + b + ')' : '$' + b;
  }
  function pct(n, d) {
    n = Number(n);
    return isFinite(n) ? (n * 100).toFixed(d == null ? 2 : d) + '%' : '-';
  }
  function x2(n) {
    n = Number(n);
    return isFinite(n) ? n.toFixed(2) + 'x' : '-';
  }
  function fmtIn(v, kind) {
    if (v === null || v === undefined || v === '') return '';
    if (kind === 'text' || kind === 'month') return String(v);
    var n = Number(v);
    if (!isFinite(n)) return '';
    if (kind === 'pct') {
      var q = +(n * 100).toFixed(4),
        dp = (String(q).split('.')[1] || '').length;
      return q.toFixed(Math.max(2, dp));
    }
    /* a percentage always shows two decimals (more only where the stored value has them) */ return n.toLocaleString(
      'en-US',
      { maximumFractionDigits: 4 }
    );
  }
  function getPath(o, p) {
    var a = String(p).split('.');
    for (var i = 0; i < a.length && o != null; i++) o = o[a[i]];
    return o;
  }
  function setPath(o, p, v) {
    var a = String(p).split('.');
    for (var i = 0; i < a.length - 1; i++) {
      var k = a[i],
        nx = a[i + 1];
      if (o[k] == null || typeof o[k] !== 'object') o[k] = /^\d+$/.test(nx) ? [] : {};
      o = o[k];
    }
    o[a[a.length - 1]] = v;
  }
  /* 'unset' blank: clearing the box removes the saved value so the field falls back to its default, instead of saving 0 */
  var UNSET = { unset: true };
  function delPath(o, p) {
    var a = String(p).split('.');
    for (var i = 0; i < a.length - 1 && o != null; i++) o = o[a[i]];
    if (o != null && typeof o === 'object') delete o[a[a.length - 1]];
  }
  /* fields where 0 or a negative number is not a meaningful entry: rejected, the box shows the value it had */
  var MIN_ONE = /^leaseMkt\.term(New|Renew)$/;
  function parse(kind, raw, blank) {
    var t = String(raw == null ? '' : raw).trim();
    if (kind === 'text' || kind === 'month') return t;
    if (t === '') {
      return blank === 'unset' ? UNSET : blank === 'null' ? null : 0;
    }
    var n = Number(t.replace(/[$,%\s]/g, ''));
    if (!isFinite(n)) return undefined;
    return kind === 'pct' ? n / 100 : kind === 'int' ? Math.round(n) : n;
  }
  var cur = function () {
    return typeof currentSheet !== 'undefined' ? currentSheet : 'Property';
  };
  window.bkEdSet = function (path, kind, raw, blank) {
    var v = parse(kind, raw, blank);
    if (v === undefined || (MIN_ONE.test(path) && v !== UNSET && !(v >= 1))) {
      showSheet(cur());
      return;
    }
    var s = bkLoad();
    if (v === UNSET) {
      delPath(s, path);
      bkSave(s);
      showSheet(cur());
      return;
    }
    setPath(s, path, v);
    if (path === 'vacancy') s.occupancy = 1 - v;
    if (path === 'acqFeePct') s.acquisitionFeePct = v;
    if (path === 'acquisitionFeePct') s.acqFeePct = v;
    bkSave(s);
    showSheet(cur());
  };
  /* ---------- tabs and sub-tabs ---------- */
  var TABS = [
    {
      id: 'Property',
      ic: 'i',
      subs: [
        ['desc', 'Description'],
        ['loc', 'Location'],
        ['area', 'Area Measures'],
        ['analysis', 'Analysis'],
        ['tpl', 'Templates']
      ]
    },
    {
      id: 'Market',
      ic: 'M',
      subs: [
        ['infl', 'Inflation'],
        ['vac', 'General Vacancy'],
        ['credit', 'Credit Loss'],
        ['lease', 'Market Leasing'],
        ['rent', 'Market Rent']
      ]
    },
    {
      id: 'Revenues',
      ic: 'R',
      subs: [
        ['res', 'Residential Rent'],
        ['com', 'Commercial'],
        ['oth', 'Other Income'],
        ['misc', 'Miscellaneous']
      ]
    },
    {
      id: 'Expenses',
      ic: 'E',
      subs: [
        ['op', 'Operating'],
        ['nonop', 'Non-Operating'],
        ['cap', 'Capital'],
        ['grp', 'Expense Groups']
      ]
    },
    {
      id: 'Tenants',
      ic: 'T',
      subs: [
        ['roll', 'Rent Roll'],
        ['lease', 'Commercial Leases'],
        ['abs', 'Space Absorption'],
        ['coh', 'Lease Cohort']
      ]
    },
    {
      id: 'Investment',
      ic: '$',
      subs: [
        ['acq', 'Acquisition'],
        ['fin', 'Financing'],
        ['dev', 'Development'],
        ['bud', 'Budget'],
        ['cont', 'Contingency'],
        ['res', 'Reserves'],
        ['reno', 'Renovation'],
        ['jv', 'Partnership'],
        ['fees', 'Fees']
      ]
    },
    {
      id: 'Valuation',
      ic: 'V',
      subs: [
        ['exit', 'Exit'],
        ['sum', 'Value and Returns']
      ]
    }
  ];
  var SUBKEY = 'bkcapital.ed.sub.v1',
    subs = (function () {
      try {
        return JSON.parse(localStorage.getItem(SUBKEY) || '{}') || {};
      } catch (e) {
        return {};
      }
    })();
  function subOf(tab) {
    var t = TABS.filter(function (x) {
      return x.id === tab;
    })[0];
    var want = subs[tab];
    /* a commercial deal (the lease model on, or leases entered and no unit rent roll) opens Tenants on its leases, not on the empty residential rent roll; a page the user chose before still wins */
    if (tab === 'Tenants' && !want) {
      try {
        var d = bkLoad();
        if (
          (d.commLeaseModel || (Array.isArray(d.leases) && d.leases.length)) &&
          !(Array.isArray(d.rentRoll) && d.rentRoll.length)
        )
          want = 'lease';
      } catch (e) {}
    }
    return t.subs.some(function (a) {
      return a[0] === want;
    })
      ? want
      : t.subs[0][0];
  }
  window.bkEdSub = function (tab, id) {
    subs[tab] = id;
    try {
      localStorage.setItem(SUBKEY, JSON.stringify(subs));
    } catch (e) {}
    showSheet(tab);
  };
  window.bkEdGo = function (sheet, tab, id) {
    if (tab) {
      subs[tab] = id;
      try {
        localStorage.setItem(SUBKEY, JSON.stringify(subs));
      } catch (e) {}
    }
    showSheet(sheet);
  };
  /* ---------- building blocks ---------- */
  /* a phone shows a number pad for whole numbers and dollar amounts (percent fields are left alone: the iPhone decimal pad has no minus key and a growth rate can be negative) */
  function inp(path, kind, o) {
    o = o || {};
    var s = o.s || bkLoad(),
      v = getPath(s, path);
    if ((v === undefined || v === null || v === '') && o.def !== undefined) v = o.def;
    var id = 'ae-' + String(path).replace(/[^A-Za-z0-9]+/g, '-');
    return (
      '<input type="text" id="' +
      id +
      '" class="ae-in' +
      (kind === 'text' ? '' : ' num') +
      '"' +
      (kind === 'int' ? ' inputmode="numeric"' : kind === 'num' ? ' inputmode="decimal"' : '') +
      ' value="' +
      esc(fmtIn(v, kind)) +
      '"' +
      (o.ph ? ' placeholder="' + esc(o.ph) + '"' : '') +
      ' autocomplete="off" onchange="bkEdSet(\'' +
      path +
      "','" +
      kind +
      "',this.value" +
      (o.blank ? ",'" + o.blank + "'" : '') +
      ')">'
    );
  }
  function sel(path, options, o) {
    o = o || {};
    var s = o.s || bkLoad(),
      v = getPath(s, path);
    if (v == null || v === '') v = o.def == null ? '' : o.def;
    return (
      '<select class="ae-sel" onchange="bkEdSet(\'' +
      path +
      "','text',this.value)\">" +
      options
        .map(function (op) {
          var val = Array.isArray(op) ? op[0] : op,
            lab = Array.isArray(op) ? op[1] : op;
          return (
            '<option value="' +
            esc(val) +
            '"' +
            (String(v) === String(val) ? ' selected' : '') +
            '>' +
            esc(lab) +
            '</option>'
          );
        })
        .join('') +
      '</select>'
    );
  }
  function ro(t) {
    return '<span class="ae-ro">' + t + '</span>';
  }
  function form(title, ic, rows) {
    return (
      '<div class="ae-panel"><div class="ae-ph"><i>' +
      (ic || 'i') +
      '</i>' +
      esc(title) +
      '</div><div class="ae-form">' +
      rows
        .filter(Boolean)
        .map(function (r) {
          if ('note' in r) return r.note ? '<div class="note">' + r.note + '</div>' : '';
          return (
            '<label>' +
            esc(r.l) +
            '</label><div>' +
            r.h +
            (r.u ? '<span class="ae-unit">' + esc(r.u) + '</span>' : '') +
            '</div>'
          );
        })
        .join('') +
      '</div></div>'
    );
  }
  function R(l, h, u) {
    return { l: l, h: h, u: u };
  }
  function NOTE(t) {
    return { note: t };
  }
  function hint(t) {
    return '<div class="ae-hint">' + t + '</div>';
  }
  function btn(label, onclick, pri) {
    return (
      '<button type="button" class="ae-btn' +
      (pri ? ' pri' : '') +
      '" onclick="' +
      onclick +
      '">' +
      esc(label) +
      '</button>'
    );
  }
  function isDev(s) {
    return /develop/i.test(String(s.dealType || ''));
  }
  /* link = the figures are shown here but come from another sheet (the returns engine), so they read as linked (green), not calculated on this page */
  function summaryTable(title, rows, link) {
    return (
      '<div class="ae-panel ae-sum"><div class="ae-ph"><i>=</i>' +
      esc(title) +
      '</div><table class="ae-grid"><tbody>' +
      rows
        .map(function (r) {
          return (
            '<tr class="' +
            (r[3] || '') +
            '"><td class="c">' +
            esc(r[0]) +
            '</td><td class="c r' +
            (link ? ' bk-link' : '') +
            '"' +
            (link ? ' title="Linked: this figure comes from the returns engine (Returns)"' : '') +
            '>' +
            r[1] +
            '</td><td class="c r ro">' +
            (r[2] || '') +
            '</td></tr>'
          );
        })
        .join('') +
      '</tbody></table></div>'
    );
  }
  /* a line grid for operating-style amounts: How Input, Amount, Frequency, Annual Total and the shares of income and per unit */
  /* Basis and amount use the app's existing input-basis system (the same one Deal Underwrite uses), so a basis picked here is the basis shown there. Frequency (annual or monthly) is an extra display layer kept in _ed. */
  var BLAB = {
    DOLLARS_YR: '$ / Year (Total)',
    DOLLARS_UNIT_YR: '$ / Unit / Year',
    DOLLARS_GSF_YR: '$ / GSF / Year',
    PCT_EGI: '% of EGI'
  };
  function freqOf(s, key) {
    return ((s._ed || {}).freq || {})[key] === 'M' ? 12 : 1;
  }
  window.bkEdLine = function (key, what, raw) {
    if (what === 'basis') {
      window.bkBasisSet(key, raw);
      return;
    }
    var s = bkLoad();
    if (what === 'freq') {
      s._ed = s._ed || {};
      s._ed.freq = s._ed.freq || {};
      s._ed.freq[key] = raw === 'Monthly' ? 'M' : 'A';
      bkSave(s);
      showSheet(cur());
      return;
    }
    var v = parse('num', raw);
    if (v === undefined) {
      showSheet(cur());
      return;
    }
    window.bkBasisSetValue(key, String(v * (window.bkBasisGet(key) === 'PCT_EGI' ? 1 : freqOf(s, key))));
  };
  function lineRows(s, items, egi) {
    var u = Math.max(1, num(s.units)),
      g = Math.max(1, num(s.gsf)),
      defs = window.bkBasisDefs().FIELDS;
    return items
      .map(function (it) {
        var key = it[0],
          total =
            num(s[key]) *
            (defs[key] && defs[key].canonical === 'DOLLARS_UNIT_YR'
              ? u
              : defs[key] && defs[key].canonical === 'DOLLARS_GSF_YR'
                ? g
                : 1),
          info = window.bkBasisInfo(key, s),
          id = 'ae-line-' + key;
        total = info && info.annual != null ? info.annual : total;
        var basis = info.basis,
          pctBasis = basis === 'PCT_EGI',
          m = pctBasis ? 1 : freqOf(s, key),
          amount = info.shown == null ? 0 : info.shown / m,
          f = m === 12 ? 'M' : 'A';
        var opts = defs[key].bases.filter(function (b) {
          return info.available.indexOf(b) >= 0;
        });
        return (
          '<tr><td class="c">' +
          esc(it[1]) +
          '</td><td><select onchange="bkEdLine(\'' +
          key +
          "','basis',this.value)\">" +
          opts
            .map(function (b) {
              return '<option value="' + b + '"' + (b === basis ? ' selected' : '') + '>' + BLAB[b] + '</option>';
            })
            .join('') +
          '</select></td>' +
          '<td><input type="text" id="' +
          id +
          '" class="num" value="' +
          esc(fmtIn(+(pctBasis ? amount * 100 : amount).toFixed(4), 'num')) +
          '" autocomplete="off" onchange="bkEdLine(\'' +
          key +
          "','amount',this.value)\"></td>" +
          '<td>' +
          (pctBasis
            ? '<span class="ae-unit" style="padding:4px 8px;display:block">-</span>'
            : '<select onchange="bkEdLine(\'' +
              key +
              "','freq',this.value)\"><option" +
              (f === 'A' ? ' selected' : '') +
              '>Annually</option><option' +
              (f === 'M' ? ' selected' : '') +
              '>Monthly</option></select>') +
          '</td>' +
          '<td class="c r ro">' +
          money(total) +
          '</td><td class="c r ro">' +
          money(total / u) +
          '</td><td class="c r ro">' +
          money(total / g, 2) +
          '</td><td class="c r ro">' +
          (egi > 0 ? pct(total / egi, 1) : '-') +
          '</td><td class="c ro">' +
          esc(it[2] || '') +
          '</td></tr>'
        );
      })
      .join('');
  }
  function lineGrid(s, items, egi) {
    return (
      '<div class="ae-panel"><table class="ae-grid"><thead><tr><th class="grp" colspan="1">General</th><th class="grp" colspan="3">Amount</th><th class="grp" colspan="4">Year 1</th><th class="grp">Inflation</th></tr><tr><th>Name</th><th class="r">How Input</th><th class="r">Amount</th><th class="r">Frequency</th><th class="r">Annual Total</th><th class="r">$ / Unit</th><th class="r">$ / GSF</th><th class="r">% of EGI</th><th>Rate</th></tr></thead><tbody>' +
      lineRows(s, items, egi) +
      '</tbody></table></div>'
    );
  }
  /* ---------- PROPERTY ---------- */
  var TYPES = ['Multifamily', 'Mixed-Use', 'Industrial', 'Retail', 'Office', 'Hospitality', 'Land', 'Other'],
    STATUS = ['Pipeline', 'Under Contract', 'Owned', 'Sold', 'Dead'];
  var TPLKEY = 'bkcapital.templates.v1';
  function tpls() {
    try {
      return JSON.parse(localStorage.getItem(TPLKEY) || '[]') || [];
    } catch (e) {
      return [];
    }
  }
  var TPL_KEYS = [
    'vacancy',
    'commercialVacancy',
    'badDebtPct',
    'concessionPct',
    'concessionLeaseUpPct',
    'lossToLeasePct',
    'rentGrowth',
    'rentGrowthY1',
    'otherGrowth',
    'opexGrowth',
    'taxGrowth',
    'commercialRentGrowth',
    'growthCurves',
    'closingCostsPct',
    'saleCostPct',
    'holdYears',
    'exitCap',
    'exitNoiBasis',
    'lenderNoiBasis',
    'mgmtPct',
    'miscPerGSF',
    'scenarioCase',
    'acqLTV',
    'acqLTC',
    'acqDSCR',
    'acqRate',
    'acqAmort',
    'acqIO',
    'acqOrigFee',
    'acqDebtYield',
    'acqFeePct',
    'acquisitionFeePct',
    'assetMgmtPct',
    'dispositionFeePct',
    'devFeePct',
    'cmFeePct',
    'guarantyFeePct',
    'gpShare',
    'pref',
    'hurdle2',
    'hurdle3',
    'hurdleBoth',
    't2LP',
    't3LP',
    't4LP',
    'gpCatchup',
    'gpCatchupTarget',
    'hurdleBasis',
    'em1',
    'em2',
    'em3',
    'cvRentGrowthStart',
    'cvOpexVariablePct',
    'cvLtvBasis',
    'cvHurdleBasis',
    'cvBadDebtBasis',
    'conLTC',
    'conLTV',
    'conOrigFee',
    'conCapCost',
    'conUtil',
    'conRate',
    'permLTV',
    'permDSCR',
    'permRate',
    'permAmort',
    'permIO',
    'permOrigFee',
    'permDebtYield',
    'refiAtStab',
    'refiCapRate',
    'lenderLegal',
    'predevMonths',
    'constructionMonths',
    'leaseupMonths',
    'closingPct',
    'debtIndexRate',
    'debtSpread'
  ];
  var PERUNIT = [
    'taxes',
    'insurance',
    'utilities',
    'rm',
    'payroll',
    'turnover',
    'contract',
    'marketing',
    'ga',
    'reserves',
    'otherIncomePerUnit'
  ];
  window.bkEdTplSave = function () {
    var el = document.getElementById('ae-tpl-name'),
      name = el ? el.value.trim() : '';
    if (!name) {
      if (el) el.focus();
      return;
    }
    var s = bkLoad(),
      t = { name: name, at: new Date().toISOString().slice(0, 10), values: {}, perUnit: {} },
      u = Math.max(1, num(s.units));
    TPL_KEYS.forEach(function (k) {
      if (s[k] !== undefined && s[k] !== null) t.values[k] = JSON.parse(JSON.stringify(s[k]));
    });
    PERUNIT.forEach(function (k) {
      if (k === 'otherIncomePerUnit') t.values[k] = num(s[k]);
      else t.perUnit[k] = num(s[k]) / u;
    });
    var a = tpls().filter(function (x) {
      return x.name !== name;
    });
    a.push(t);
    try {
      localStorage.setItem(TPLKEY, JSON.stringify(a));
    } catch (e) {}
    showSheet(cur());
  };
  window.bkEdTplApply = function (i) {
    var t = tpls()[i];
    if (!t) return;
    if (
      !window.confirm(
        'Apply "' +
          t.name +
          '" to this deal? Its assumptions replace the matching inputs here. Identity, price, units and the rent roll are not touched.'
      )
    )
      return;
    if (typeof window.bkHistorySaveVersion === 'function')
      window.bkHistorySaveVersion('Before applying template ' + t.name, true);
    var s = bkLoad(),
      u = Math.max(1, num(s.units));
    Object.keys(t.values).forEach(function (k) {
      s[k] = JSON.parse(JSON.stringify(t.values[k]));
    });
    Object.keys(t.perUnit || {}).forEach(function (k) {
      s[k] = Math.round(t.perUnit[k] * u * 100) / 100;
    });
    if (t.values.vacancy != null) s.occupancy = 1 - num(t.values.vacancy);
    bkSave(s);
    showSheet(cur());
  };
  window.bkEdTplDel = function (i) {
    var a = tpls();
    if (!a[i] || !window.confirm('Delete the template "' + a[i].name + '"?')) return;
    a.splice(i, 1);
    try {
      localStorage.setItem(TPLKEY, JSON.stringify(a));
    } catch (e) {}
    showSheet(cur());
  };
  function pDesc(s) {
    var pu = safe(function () {
      return window.bkDealPhotoURL();
    }, '');
    return (
      form('General Information', 'i', [
        R('Property Name', inp('name', 'text', { s: s })),
        R('Deal ID', ro(esc(s.dealId || '-'))),
        NOTE("The Deal ID names this deal's files and saved versions, so it is fixed once the deal exists."),
        R('Property Type', sel('propertyType', TYPES, { s: s, def: 'Multifamily' })),
        R('Deal Type', sel('dealType', ['Acquisition', 'Development'], { s: s, def: 'Acquisition' })),
        R('Status', sel('status', STATUS, { s: s, def: 'Pipeline' }))
      ]) +
      '<div class="ae-panel"><div class="ae-ph"><i>P</i>Photo</div><div class="ae-row">' +
      (pu
        ? '<img alt="Property photo" src="' +
          pu +
          '" style="width:160px;height:110px;object-fit:cover;border:1px solid var(--ae-line)">'
        : '<span class="ae-unit">No photo yet.</span>') +
      btn('Photo and documents...', "showSheet('Deal Documents')") +
      '</div></div>'
    );
  }
  function pLoc(s) {
    return form('Location', 'L', [
      R('City, State', inp('location', 'text', { s: s, ph: 'e.g. Hartford, CT' })),
      R('Site Area', inp('siteArea', 'num', { s: s }), 'acres'),
      R('Parking', inp('parking', 'int', { s: s }), 'spaces')
    ]);
  }
  /* the rent roll statistics with the row count (bkRentRollStats returns none, so a test of st.n was never true and the pages said there was no roll when there was one) */
  function rollStats(s) {
    var rr = Array.isArray(s.rentRoll) ? s.rentRoll : [],
      st = rr.length
        ? safe(function () {
            return bkRentRollStats(rr);
          }, null)
        : null;
    return st ? Object.assign({ n: rr.length }, st) : null;
  }
  function pArea(s) {
    var u = num(s.units),
      cu = num(s.commercialUnits),
      gsf = num(s.gsf),
      ca = num(s.commercialArea),
      res = Math.max(0, gsf - ca),
      n0 = function (v) {
        return v ? Math.round(v).toLocaleString('en-US') : '-';
      },
      rr = rollStats(s),
      has = !!rr && (rr.resUnits > 0 || rr.commSuites > 0),
      tot = u + cu;
    var roll = has
      ? [
          R(
            'Rent Roll Says',
            ro(rr.resUnits + ' + ' + rr.commSuites),
            'residential units + commercial suites (' + (rr.resUnits + rr.commSuites) + ' rows)'
          )
        ]
      : [];
    var note =
      has && rr.resUnits !== u
        ? 'The rent roll has ' +
          rr.resUnits +
          ' residential units; Residential Units above is ' +
          u +
          '. Per-unit figures use the figure above.'
        : '';
    var useBtn =
      has && rr.commSuites > 0 && rr.commSuites !== cu
        ? '<div class="ae-row">' +
          btn("Use the rent roll's " + rr.commSuites + ' commercial suites', 'bkEdUseRollSuites()') +
          '<span class="ae-unit">Sets Commercial Units only; nothing else changes.</span></div>'
        : '';
    return (
      form(
        'Area Measures',
        'A',
        [
          R('Residential Units', inp('units', 'int', { s: s }), 'apartments; per-unit figures divide by this'),
          R('Commercial Units', inp('commercialUnits', 'int', { s: s }), 'retail or office suites (blank if none)'),
          R('Total Units', ro(n0(tot)), tot ? u + ' residential + ' + cu + ' commercial' : ''),
          R('Gross Building Area (GBA)', inp('gsf', 'num', { s: s }), 'GSF, everything inside the envelope'),
          R(
            'Leasable Area (GLA / NRA)',
            inp('gla', 'num', { s: s }),
            num(s.gla) > 0 && gsf > 0
              ? 'SF rented to tenants; ' + ((num(s.gla) / gsf) * 100).toFixed(1) + '% of gross'
              : 'SF rented to tenants; at most the gross area'
          ),
          R(
            'Commercial Area (Retail / Office)',
            inp('commercialArea', 'num', { s: s }),
            ca > 0 && gsf > 0
              ? 'SF; ' + ((ca / gsf) * 100).toFixed(1) + '% of gross'
              : 'SF, ground-floor retail or commercial'
          ),
          R('Residential Area', ro(n0(res)), 'GSF (building area less commercial)'),
          R('Average Residential Unit', ro(u > 0 && res ? n0(res / u) : '-'), 'GSF per residential unit'),
          R('Average Commercial Suite', ro(cu > 0 && ca ? n0(ca / cu) : '-'), 'SF per commercial unit')
        ]
          .concat(roll)
          .concat([
            NOTE(
              note ||
                'Dollar amounts are in US dollars and areas in square feet throughout. Amounts you enter "per unit" or "per GSF" use these figures.'
            )
          ])
      ) + useBtn
    );
  }
  window.bkEdUseRollSuites = function () {
    var s = bkLoad(),
      st = safe(function () {
        return bkRentRollStats(s.rentRoll || []);
      }, null);
    if (!st || !(st.commSuites > 0)) return;
    s.commercialUnits = st.commSuites;
    bkSave(s);
    showSheet(cur());
  };
  function pAnalysis(s) {
    var c = safe(function () {
        return bkParseDealDate(s.closing, '2027-01-01');
      }, null),
      end = c ? new Date(c.getFullYear() + Math.round(num(s.holdYears)), c.getMonth(), 0) : null,
      fmt = function (d) {
        return d ? d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) : '-';
      };
    return form('Analysis', 'A', [
      R('Analysis Begin (Purchase Date)', inp('closing', 'text', { s: s, ph: 'M/D/YYYY' })),
      R('Length of Analysis', inp('holdYears', 'int', { s: s }), 'years'),
      R('Analysis End', ro(fmt(end))),
      R('Valuation (PV / IRR) Date', ro('Analysis Begin')),
      R('Case', sel('scenarioCase', ['Base', 'Upside', 'Downside'], { s: s, def: 'Base' })),
      NOTE(
        'Returns are dated from the analysis begin date. The case switches the upside and downside adjustments set on the Market tab and in Scenario settings.'
      )
    ]);
  }
  function pTpl(s) {
    var a = tpls();
    return (
      '<div class="ae-panel"><div class="ae-ph"><i>T</i>Start from a template</div>' +
      (a.length
        ? '<table class="ae-grid"><thead><tr><th>Template</th><th>Saved</th><th></th></tr></thead><tbody>' +
          a
            .map(function (t, i) {
              return (
                '<tr><td class="c">' +
                esc(t.name) +
                '</td><td class="c ro">' +
                esc(t.at) +
                '</td><td class="c r">' +
                btn('Apply to this deal', 'bkEdTplApply(' + i + ')') +
                ' ' +
                btn('Delete', 'bkEdTplDel(' + i + ')') +
                '</td></tr>'
              );
            })
            .join('') +
          '</tbody></table>'
        : '<div class="ae-row"><span class="ae-unit">No templates yet.</span></div>') +
      '</div>' +
      '<div class="ae-panel"><div class="ae-ph"><i>S</i>Save this deal\'s assumptions as a template</div><div class="ae-row"><input type="text" id="ae-tpl-name" class="ae-in" placeholder="Template name, e.g. Garden multifamily" autocomplete="off">' +
      btn('Save template', 'bkEdTplSave()', true) +
      '</div><div class="ae-form"><div class="note">A template keeps rates and structure: vacancy, growth, fees, debt terms, the waterfall, exit assumptions, and expenses per unit. It never keeps the name, price, units or rent roll. Templates are kept in this browser.</div></div></div>'
    );
  }
  /* ---------- MARKET ---------- */
  var STREAMS = [
    ['rent', 'Market Rent Growth', 'rentGrowth'],
    ['other', 'Other Income Growth', 'otherGrowth'],
    ['opex', 'Expense Inflation', 'opexGrowth'],
    ['tax', 'Real Estate Tax Growth', 'taxGrowth'],
    ['commercial', 'Retail Rent Growth', 'commercialRentGrowth']
  ];
  window.bkEdCurve = function (stream, i, raw) {
    var s = bkLoad();
    s.growthCurves = s.growthCurves || {};
    var a = (s.growthCurves[stream] = s.growthCurves[stream] || []),
      v = parse('pct', raw, 'null');
    if (v === undefined) {
      showSheet(cur());
      return;
    }
    while (a.length <= i) a.push(null);
    a[i] = v;
    while (a.length && a[a.length - 1] === null) a.pop();
    if (!a.length) delete s.growthCurves[stream];
    if (!Object.keys(s.growthCurves).length) delete s.growthCurves;
    bkSave(s);
    showSheet(cur());
  };
  window.bkEdClearCurves = function () {
    var s = bkLoad();
    delete s.growthCurves;
    s.rentGrowthY1 = 0;
    bkSave(s);
    showSheet(cur());
  };
  function pInfl(s) {
    var n = Math.max(3, Math.min(15, Math.round(num(s.holdYears)) || 10)),
      cont = safe(function () {
        return bkConventions(s).cvRentGrowthStart === 'month1';
      }, false),
      gc = s.growthCurves || {},
      dev = isDev(s),
      leaseOn = safe(function () {
        return bkLeaseOn(s);
      }, false),
      head = '',
      rows = '';
    var defIn = function (st) {
      return (
        '<input type="text" class="num" data-bk-w="s" id="ae-def-' +
        st[0] +
        '" value="' +
        esc(fmtIn(s[st[2]], 'pct')) +
        '" autocomplete="off" onchange="bkEdSet(\'' +
        st[2] +
        "','pct',this.value)\">"
      );
    };
    /* a development deal grows its stabilized NOI at one rate (Market Rent Growth, or an NOI growth rate if one is set) and its reserves at Expense Inflation; a tenant schedule grows by the retail rate. Nothing else is read, so nothing else is offered. */
    if (dev) {
      var USE = {
        rent: 'Grows the stabilized NOI: the cash flow, the takeout sizing and the sale value',
        opex: 'Grows the replacement reserves',
        commercial: leaseOn ? 'Grows market rent for the tenant schedule (Tenants > Commercial Leases)' : ''
      };
      STREAMS.forEach(function (st) {
        var used = !!USE[st[0]];
        rows += used
          ? '<tr><td class="c">' +
            st[1] +
            '</td><td>' +
            defIn(st) +
            '</td><td class="c ro">' +
            USE[st[0]] +
            '</td></tr>'
          : '<tr class="na"><td class="c ro">' +
            st[1] +
            '</td><td class="dim" title="Not used by a development deal">n/a</td><td class="c ro">Not used by a development deal</td></tr>';
      });
      var ng = num(s.noiGrowth);
      return (
        '<div class="ae-panel"><div class="ae-ph"><i>%</i>Inflation Rates (% a year)</div><div style="overflow-x:auto"><table class="ae-grid ae-curves"><thead><tr><th>Name</th><th class="grp">Rate</th><th>What it does on a development deal</th></tr></thead><tbody>' +
        rows +
        '</tbody></table></div>' +
        '<div class="ae-row"><span class="ae-unit">A development deal grows its stabilized NOI as a whole, so other income, taxes and year-by-year rates are not used here; they apply to an acquisition.' +
        (ng > 0
          ? ' An NOI growth rate of ' + pct(ng) + ' is also set on this deal and is used instead of Market Rent Growth.'
          : '') +
        '</span></div></div>'
      );
    }
    for (var y = 1; y <= n; y++) head += '<th class="grp">Year ' + y + '</th>';
    var y1 = num(s.rentGrowthY1) > 0 && cont ? num(s.rentGrowthY1) : 0,
      ok = function (v) {
        return v !== null && v !== undefined && v !== '' && isFinite(Number(v));
      };
    STREAMS.forEach(function (st) {
      var a = gc[st[0]] || [],
        tax = st[0] === 'tax',
        def = num(s[st[2]]),
        prod = 1,
        m = 0,
        row = '<tr><td class="c">' + st[1] + '</td><td>' + defIn(st) + '</td>';
      for (var y = 1; y <= n; y++) {
        var v = a[y - 1],
          off = (y === 1 && !cont) || (y === 1 && tax),
          has1 = ok(v);
        if (!off) {
          var r = has1
            ? Number(v) + (st[0] === 'rent' ? num(s.curveShiftRent) : 0)
            : y === 1 && st[0] === 'rent' && y1 > 0
              ? y1
              : def;
          prod *= 1 + r;
          m++;
        }
        row += off
          ? '<td class="dim" title="' +
            (tax
              ? 'Taxes step once a year, from year 2'
              : 'Annual steps: year 1 is at the entered figures, growth starts in year 2') +
            '">-</td>'
          : '<td class="' +
            (has1 ? 'ent' : 'inh') +
            '"><input type="text" class="num" data-bk-w="s" id="ae-cv-' +
            st[0] +
            '-' +
            y +
            '" placeholder="' +
            esc(fmtIn(s[st[2]], 'pct')) +
            '"' +
            (has1 ? '' : ' title="Inherited from the Default. Type a rate to replace it for this year."') +
            ' value="' +
            (has1 ? esc(fmtIn(v, 'pct')) : '') +
            '" autocomplete="off" onchange="bkEdCurve(\'' +
            st[0] +
            "'," +
            (y - 1) +
            ',this.value)"></td>';
      }
      row +=
        '<td class="c r ro" title="The compound average of the rates the model uses over the hold">' +
        (m ? pct(Math.pow(prod, 1 / m) - 1, 2) : '-') +
        '</td>';
      rows += row + '</tr>';
    });
    var has = Object.keys(gc).length || num(s.rentGrowthY1) > 0;
    return (
      '<div class="ae-panel"><div class="ae-ph"><i>%</i>Inflation Rates by Year (% a year)</div><div style="overflow-x:auto"><table class="ae-grid ae-curves"><thead><tr><th>Name</th><th class="grp">Default</th>' +
      head +
      '<th class="grp">Average</th></tr></thead><tbody>' +
      rows +
      '</tbody></table></div>' +
      '<div class="ae-row">' +
      btn('Clear year-by-year rates', 'bkEdClearCurves()') +
      '<span class="ae-unit">Yellow and bold: you entered it. Gray and italic: inherited from the Default (a blank year uses the Default, not zero). Average: the compound average of the rates the model uses over the hold. Upside and downside cases shift the Default and the years you enter for market rent.</span></div></div>' +
      form('Inflation Timing', 'T', [
        R(
          'Growth Applies',
          sel(
            'cvRentGrowthStart',
            [
              ['year2', 'In annual steps from year 2'],
              ['month1', 'Continuously, month by month']
            ],
            {
              s: s,
              def: safe(function () {
                return bkConventions(s).cvRentGrowthStart;
              }, 'year2')
            }
          )
        ),
        NOTE(
          has && num(s.rentGrowthY1) > 0
            ? 'A year-1 rent trend of ' +
                pct(s.rentGrowthY1) +
                ' is also set (Model Parity Options on Operating Underwrite); a year-1 entry above takes its place.'
            : 'With continuous growth, year 1 grows too (an "operating year 1 trend"). With annual steps, year 1 sits at the entered figures.'
        )
      ])
    );
  }
  /* the going-in cap rate beside the exit cap: year-1 NOI over the purchase price, and how far apart they are */
  function goingInNote(s) {
    try {
      var c = bkCalc(),
        p = Number(s.purchasePrice) || 0,
        e = Number(s.exitCap) || 0;
      if (!(c && c.noi && p)) return '%';
      var g = c.noi / p,
        d = e ? Math.round((e - g) * 10000) : null;
      return (
        '% (going-in cap ' +
        (g * 100).toFixed(2) +
        '%, year-1 NOI / price' +
        (d == null ? '' : '; exit is ' + (d >= 0 ? '+' : '-') + Math.abs(d) + ' bps ' + (d >= 0 ? 'above' : 'below')) +
        ')'
      );
    } catch (x) {
      return '%';
    }
  }
  function pVac(s) {
    return form('General Vacancy', 'V', [
      R('Residential Vacancy (stabilized)', inp('vacancy', 'pct', { s: s }), '% of potential rent'),
      R('Commercial / Retail Vacancy', inp('commercialVacancy', 'pct', { s: s }), '% of retail rent'),
      NOTE(
        'Residential occupancy is one minus the vacancy above. For a development, lease-up is set on Tenants > Space Absorption.'
      )
    ]);
  }
  function pCredit(s) {
    return form('Credit Loss', 'C', [
      R('Bad Debt / Credit Loss', inp('badDebtPct', 'pct', { s: s }), '% of rent'),
      R(
        'Charged On',
        sel(
          'cvBadDebtBasis',
          [
            ['afterVacancy', 'Rent after vacancy'],
            ['gross', 'Gross potential rent'],
            ['legacy', 'Original split (statement gross, monthly)']
          ],
          {
            s: s,
            def: safe(function () {
              return bkConventions(s).cvBadDebtBasis;
            }, 'afterVacancy')
          }
        )
      )
    ]);
  }
  function pRent(s) {
    var st = rollStats(s),
      hasRes = !!st && st.resUnits > 0,
      hasCom = !!st && st.commSuites > 0;
    var res = form('Residential Market Rent', 'R', [
      R('Average Rent Used in the Model', ro(money(s.avgRent)), '$ / unit / month (set on Revenues)'),
      R(
        'In-Place Rent (rent roll)',
        ro(hasRes ? money(st.resInPlace / st.resUnits) : '-'),
        'average per residential unit'
      ),
      R(
        'Market Rent (rent roll)',
        ro(hasRes ? money(st.resMarket / st.resUnits) : '-'),
        'average per residential unit'
      ),
      R(
        'Loss to Lease Implied by the Roll',
        ro(hasRes && st.resMarket ? pct(1 - st.resInPlace / st.resMarket, 1) : '-'),
        '% of market rent'
      ),
      NOTE(
        hasRes
          ? ''
          : 'There is no residential unit rent roll. Import one under Tenants to see in-place against market rent.'
      )
    ]);
    /* commercial: the base rent the model uses is the one the revenue engine uses (the tenant schedule when it is on, else the rent roll's commercial rows, else area times the flat retail rent); the other figures sit beside it */
    var ca = num(s.commercialArea),
      on = safe(function () {
        return bkLeaseOn(s);
      }, false),
      useRR = Array.isArray(s.rentRoll) && s.rentRoll.length > 0,
      mkBasis = s.rentAppliedBasis === 'Market',
      ls = on
        ? leaseList(s).filter(function (L) {
            return num(L.sf) > 0;
          })
        : [],
      sfT = ls.reduce(function (t, L) {
        return t + num(L.sf);
      }, 0),
      occ = ls.filter(function (L) {
        return String(L.status) !== 'Vacant';
      }),
      sfO = occ.reduce(function (t, L) {
        return t + num(L.sf);
      }, 0),
      mktS =
        on && sfT > 0
          ? ls.reduce(function (t, L) {
              return t + num(L.mkt) * num(L.sf);
            }, 0) / sfT
          : 0,
      inS =
        on && sfO > 0
          ? occ.reduce(function (t, L) {
              return t + num(L.rent) * num(L.sf);
            }, 0) / sfO
          : 0,
      src = on
        ? 'the tenant schedule'
        : useRR && hasCom
          ? 'the rent roll' + (mkBasis ? ' at market rent' : '')
          : 'the flat retail inputs',
      area = on ? sfT : useRR && hasCom ? st.commSF : ca,
      yr1 = num(calc().commercial),
      mktR = on ? mktS : hasCom && st.commSF > 0 ? (st.commMarket * 12) / st.commSF : 0,
      inR = on ? inS : hasCom && st.commSF > 0 ? (st.commInPlace * 12) / st.commSF : useRR ? 0 : num(s.commercialRent),
      any = ca > 0 || num(s.commercialUnits) > 0 || num(s.commercialRent) > 0 || on || hasCom,
      d = function (v) {
        return v > 0 ? v.toFixed(2) : '-';
      }; /* per-SF rents are shown to the cent, as the retail rent inputs are */
    var com = !any
      ? '<div class="ae-panel"><div class="ae-ph"><i>C</i>Commercial / Retail Market Rent</div><div class="ae-row"><span class="ae-unit">This property has no commercial space entered. Add its area under Property > Area Measures.</span></div></div>'
      : form('Commercial / Retail Market Rent', 'C', [
          R(
            'Commercial Area',
            ro(ca ? Math.round(ca).toLocaleString('en-US') : '-'),
            'SF' +
              (num(s.commercialUnits) > 0 ? ', ' + num(s.commercialUnits) + ' suites' : '') +
              ' (set on Property > Area Measures)'
          ),
          R('Base Rent Used in the Model', ro(yr1 > 0 ? money(yr1) : '-'), '$ in year 1, from ' + src),
          R('Base Rent per Square Foot', ro(yr1 > 0 && area > 0 ? d(yr1 / area) : '-'), '$ / SF / year'),
          R(
            'Market Rent',
            ro(d(mktR)),
            '$ / SF / year' +
              (on
                ? ', tenant schedule (area weighted)'
                : hasCom
                  ? ', rent roll'
                  : '; enter market rent per tenant on Tenants > Commercial Leases')
          ),
          R(
            'In-Place Rent',
            ro(d(inR)),
            '$ / SF / year' +
              (on
                ? ', occupied suites of the tenant schedule'
                : hasCom
                  ? ', commercial rows of the rent roll'
                  : ', the flat retail input')
          ),
          R('Loss to Lease Implied', ro(mktR > 0 && inR > 0 ? pct(1 - inR / mktR, 1) : '-'), '% of market rent'),
          R('Rent Growth', ro(pct(num(s.commercialRentGrowth), 2)), '% a year (set on Market > Inflation)'),
          R(
            'Vacancy and Credit Loss',
            ro(pct(num(s.commercialVacancy), 2)),
            '% of retail rent (set on Market > General Vacancy)'
          ),
          NOTE(
            'The model takes retail income from ' +
              src +
              '. ' +
              (on
                ? 'Change it on Tenants > Commercial Leases.'
                : hasCom && useRR
                  ? 'Change it on Tenants > Rent Roll.'
                  : 'Change it on Revenues > Commercial.')
          )
        ]);
    return (
      res +
      com +
      '<div class="ae-row">' +
      btn('Market benchmarks...', "showSheet('Market Benchmarks')") +
      btn('Rent roll...', "bkEdGo('Tenants','Tenants','roll')") +
      btn('Commercial leases...', "bkEdGo('Tenants','Tenants','lease')") +
      '</div>'
    );
  }
  /* ---------- REVENUES ---------- */
  function calc() {
    return (
      safe(function () {
        return bkCalc();
      }, null) || {}
    );
  }
  function revSummary(s) {
    var c = calc();
    return summaryTable('Year 1 Revenue Build', [
      ['Gross Potential Rent', money(c.gpr), ''],
      ['Vacancy', money(c.vacancy), ''],
      ['Credit Loss', money(c.bad), ''],
      ['Loss to Lease', money(c.ltl), ''],
      ['Concessions', money(c.concess), ''],
      ['Net Residential Income', money(c.netRes), '', 'tot'],
      [
        'Retail Net of Vacancy and Credit',
        money(num(c.netComm)),
        c.commercial ? 'base rent ' + money(c.commercial) + ', recoveries ' + money(c.recovery) : ''
      ],
      [
        'Other Income',
        money(c.other),
        'includes miscellaneous ' +
          money(
            safe(function () {
              return bkMiscIncomeAnnual(s);
            }, 0)
          )
      ],
      ['Effective Gross Income', money(c.egi), '', 'tot']
    ]);
  }
  function pRes(s) {
    var gpr = num(s.units) * num(s.avgRent) * 12,
      rr = Array.isArray(s.rentRoll) && s.rentRoll.length > 0;
    return form('Residential Rent', 'R', [
      R('Average Rent', inp('avgRent', 'num', { s: s }), '$ / unit / month'),
      R('Residential Units', ro(num(s.units) || '-'), 'set on Property > Area Measures'),
      R('Gross Potential Rent', ro(money(gpr)), 'units x rent x 12'),
      R('Revenue Source', ro(rr ? 'Unit rent roll (' + s.rentRoll.length + ' rows)' : 'Average rent x units')),
      NOTE(
        rr
          ? 'A unit rent roll is loaded, so revenue comes from the roll. Edit it under Tenants > Rent Roll.'
          : 'With no unit rent roll, revenue is the average rent times units. Import a roll under Tenants for unit-level income.'
      )
    ]);
  }
  function pCom(s) {
    var a = num(s.commercialArea),
      base = a * num(s.commercialRent),
      rec = a * num(s.recovery);
    return form('Commercial / Retail', 'C', [
      R('Retail Area', ro(a ? Math.round(a).toLocaleString('en-US') : '-'), 'SF (set on Property > Area Measures)'),
      R('Base Rent', inp('commercialRent', 'num', { s: s }), '$ / SF / year'),
      R('Expense Recoveries', inp('recovery', 'num', { s: s }), '$ / SF / year (NNN)'),
      R('Retail Vacancy and Credit Loss', inp('commercialVacancy', 'pct', { s: s }), '%'),
      R('Annual Base Rent', ro(money(base))),
      R('Annual Recoveries', ro(money(rec))),
      NOTE(
        safe(function () {
          return bkLeaseOn(s);
        }, false)
          ? 'Retail income now comes from the tenant schedule (Tenants > Commercial Leases), so the inputs above are not used.'
          : 'Retail growth is set on Market > Inflation. Retail operating costs you do not recover go in Expenses > Operating as "Other operating expense".'
      )
    ]);
  }
  function pOth(s) {
    var u = num(s.units),
      rows = [R('Other Income (all other)', inp('otherIncomePerUnit', 'num', { s: s }), '$ / unit / year')];
    BK_OI_LINES.forEach(function (l) {
      rows.push(R(l[1], inp(l[0], 'num', { s: s }), '$ / unit / year'));
    });
    rows.push(
      R(
        'RUBS (utility bill-back)',
        inp('oiRubsPct', 'pct', { s: s }),
        '% of the utilities expense billed back to residents'
      ),
      R(
        'Annual Total',
        ro(money(num(s.otherIncomePerUnit) * u + bkOtherLinesAnnual(s))),
        'units x amounts, plus the bill-back'
      ),
      NOTE(
        'Each line is per unit per year; "all other" keeps what you entered before the lines existed. Flat income that is not per unit (a roof antenna, a billboard) goes on the Miscellaneous tab.'
      )
    );
    return form('Other Income', 'O', rows);
  }
  function pReno(s) {
    var ra = bkRenoAdj(s, Math.max(12, Math.round(num(s.holdYears) || 10) * 12), 0),
      n = ra ? ra.units : 0;
    return form('Unit Renovation Program', 'R', [
      R('Units renovated per year', inp('renoUnitsPerYear', 'num', { s: s }), 'units'),
      R('First year of the program', inp('renoStartYear', 'num', { s: s, def: 1 }), 'operating year'),
      R('Years the program runs', inp('renoYears', 'num', { s: s, def: 1 }), 'years'),
      R('Months a unit is down', inp('renoDownMonths', 'num', { s: s }), 'months (no rent while down)'),
      R('Rent premium afterwards', inp('renoPremium', 'num', { s: s }), '$ / unit / month'),
      R('Capex per unit', inp('renoCapexPerUnit', 'num', { s: s }), '$ / unit'),
      R('Units renovated over the hold', ro(String(Math.round(n))), 'never more than the residential units'),
      NOTE(
        'Units are renovated evenly through each year of the program. The rent lost while a unit is down and the premium afterwards move the residential rent line; the capex per unit is capital below NOI, in the month the unit goes down. Leave the units blank for no program.'
      )
    ]);
  }
  window.bkEdMisc = function (i, field, raw) {
    var s = bkLoad();
    s.miscIncome = Array.isArray(s.miscIncome) ? s.miscIncome : [];
    var l = s.miscIncome[i];
    if (!l) return;
    if (field === 'amount') {
      var v = parse('num', raw);
      if (v === undefined) {
        showSheet(cur());
        return;
      }
      l.amount = v;
    } else l[field] = raw;
    bkSave(s);
    showSheet(cur());
  };
  window.bkEdMiscAdd = function () {
    var s = bkLoad();
    s.miscIncome = Array.isArray(s.miscIncome) ? s.miscIncome : [];
    s.miscIncome.push({ name: '', amount: 0, freq: 'Annually' });
    bkSave(s);
    showSheet(cur());
  };
  window.bkEdMiscDel = function (i) {
    var s = bkLoad();
    if (!Array.isArray(s.miscIncome)) return;
    s.miscIncome.splice(i, 1);
    if (!s.miscIncome.length) delete s.miscIncome;
    bkSave(s);
    showSheet(cur());
  };
  function pMisc(s) {
    var a = Array.isArray(s.miscIncome) ? s.miscIncome : [],
      tot = 0;
    var rows = a
      .map(function (l, i) {
        var yr = num(l.amount) * (l.freq === 'Monthly' ? 12 : 1);
        tot += yr;
        return (
          '<tr><td><input type="text" id="ae-misc-name-' +
          i +
          '" value="' +
          esc(l.name) +
          '" placeholder="e.g. Roof antenna" autocomplete="off" onchange="bkEdMisc(' +
          i +
          ',\'name\',this.value)"></td><td><input type="text" class="num" id="ae-misc-amt-' +
          i +
          '" value="' +
          esc(fmtIn(l.amount, 'num')) +
          '" autocomplete="off" onchange="bkEdMisc(' +
          i +
          ',\'amount\',this.value)"></td><td><select onchange="bkEdMisc(' +
          i +
          ",'freq',this.value)\"><option" +
          (l.freq === 'Monthly' ? '' : ' selected') +
          '>Annually</option><option' +
          (l.freq === 'Monthly' ? ' selected' : '') +
          '>Monthly</option></select></td><td class="c r ro">' +
          money(yr) +
          '</td><td class="c r">' +
          btn('Remove', 'bkEdMiscDel(' + i + ')') +
          '</td></tr>'
        );
      })
      .join('');
    return (
      '<div class="ae-panel"><table class="ae-grid"><thead><tr><th class="grp">General</th><th class="grp" colspan="2">Amount</th><th class="grp">Year 1</th><th></th></tr><tr><th>Name</th><th>Amount</th><th>Frequency</th><th>Annual Total</th><th></th></tr></thead><tbody>' +
      (rows || '<tr><td class="c ro" colspan="5">No miscellaneous income lines.</td></tr>') +
      (a.length
        ? '<tr class="tot"><td class="c" colspan="3">Total</td><td class="c r">' + money(tot) + '</td><td></td></tr>'
        : '') +
      '</tbody></table><div class="ae-row">' +
      btn('Add a line', 'bkEdMiscAdd()', true) +
      '<span class="ae-unit">Grows with other-income growth and bears the management fee.</span></div></div>'
    );
  }
  /* ---------- EXPENSES ---------- */
  function expSummary(s) {
    var c = calc(),
      tot = num(c.total),
      egi = num(c.egi);
    return summaryTable('Year 1 Expense Summary', [
      ['Total Operating Expenses', money(tot), egi > 0 ? pct(tot / egi, 1) + ' of income' : ''],
      ['Net Operating Income (before reserves)', money(c.noi), '', 'tot'],
      ['Replacement Reserves', money(num(c.noi) - num(c.after)), ''],
      ['Net Operating Income (after reserves)', money(c.after), '', 'tot'],
      [
        'Capital Items in the Hold',
        money(
          safe(function () {
            return (Array.isArray(s.capex) ? s.capex : []).reduce(function (t, l) {
              return t + num(l.amount);
            }, 0);
          }, 0)
        ),
        'below NOI'
      ]
    ]);
  }
  var OPLINES = [
    ['taxes', 'Real Estate Taxes', 'Tax growth'],
    ['insurance', 'Insurance', 'Expense inflation'],
    ['utilities', 'Utilities', 'Expense inflation'],
    ['rm', 'Repairs & Maintenance', 'Expense inflation'],
    ['payroll', 'Payroll & Benefits', 'Expense inflation'],
    ['turnover', 'Turnover / Make-Ready', 'Expense inflation'],
    ['contract', 'Contract Services', 'Expense inflation'],
    ['marketing', 'Marketing & Advertising', 'Expense inflation'],
    ['ga', 'General & Administrative', 'Expense inflation']
  ];
  function pOp(s) {
    var egi = num(calc().egi);
    return (
      lineGrid(s, OPLINES.concat([['mgmtPct', 'Management Fee', 'Expense inflation']]), egi) +
      form('Other Operating Cost', 'F', [
        R(
          'Other Operating Expense',
          inp('miscPerGSF', 'num', { s: s }),
          '$ / GSF / year (for example retail operating costs you do not recover)'
        )
      ])
    );
  }
  function pNonop(s) {
    var egi = num(calc().egi);
    return (
      lineGrid(s, [['reserves', 'Replacement Reserves', 'Expense inflation']], egi) +
      form('Asset Management', 'A', [
        R('Asset Management Fee', inp('assetMgmtPct', 'pct', { s: s }), '% of effective gross income, below NOI'),
        NOTE(
          'Reserves sit inside NOI before lender tests when the lender basis is set to after reserves (Investment > Financing). The asset management fee is a cost to equity, not an operating expense.'
        )
      ])
    );
  }
  window.bkEdCap = function (i, field, raw) {
    var s = bkLoad();
    s.capex = Array.isArray(s.capex) ? s.capex : [];
    var l = s.capex[i];
    if (!l) return;
    if (field === 'amount') {
      var v = parse('num', raw);
      if (v === undefined) {
        showSheet(cur());
        return;
      }
      l.amount = v;
    } else l[field] = raw;
    bkSave(s);
    showSheet(cur());
  };
  window.bkEdCapAdd = function () {
    var s = bkLoad();
    s.capex = Array.isArray(s.capex) ? s.capex : [];
    var c = safe(function () {
        return bkParseDealDate(s.closing, '2027-01-01');
      }, new Date()),
      ym = c.getFullYear() + '-' + String(c.getMonth() + 1).padStart(2, '0');
    s.capex.push({ name: '', month: ym, amount: 0 });
    bkSave(s);
    showSheet(cur());
  };
  window.bkEdCapDel = function (i) {
    var s = bkLoad();
    if (!Array.isArray(s.capex)) return;
    s.capex.splice(i, 1);
    if (!s.capex.length) delete s.capex;
    bkSave(s);
    showSheet(cur());
  };
  function pCap(s) {
    var a = Array.isArray(s.capex) ? s.capex : [],
      hold = Math.round(num(s.holdYears) * 12),
      c = safe(function () {
        return bkParseDealDate(s.closing, '2027-01-01');
      }, new Date()),
      tot = 0;
    var rows = a
      .map(function (l, i) {
        var m = /^(\d{4})-(\d{1,2})/.exec(String(l.month || '')),
          k = m ? (Number(m[1]) - c.getFullYear()) * 12 + (Number(m[2]) - (c.getMonth() + 1)) + 1 : 0,
          inHold = k >= 1 && k <= hold;
        if (inHold) tot += num(l.amount);
        return (
          '<tr><td><input type="text" id="ae-cap-name-' +
          i +
          '" value="' +
          esc(l.name) +
          '" placeholder="e.g. Roof repair" autocomplete="off" onchange="bkEdCap(' +
          i +
          ',\'name\',this.value)"></td><td><input type="month" id="ae-cap-month-' +
          i +
          '" value="' +
          esc(l.month) +
          '" onchange="bkEdCap(' +
          i +
          ',\'month\',this.value)"></td><td><input type="text" class="num" id="ae-cap-amt-' +
          i +
          '" value="' +
          esc(fmtIn(l.amount, 'num')) +
          '" autocomplete="off" onchange="bkEdCap(' +
          i +
          ',\'amount\',this.value)"></td><td class="c r ro">' +
          (inHold ? 'month ' + k : '<span class="ae-warn">outside the hold</span>') +
          '</td><td class="c r">' +
          btn('Remove', 'bkEdCapDel(' + i + ')') +
          '</td></tr>'
        );
      })
      .join('');
    return (
      '<div class="ae-panel"><table class="ae-grid"><thead><tr><th>Name</th><th>Date</th><th class="r">Amount</th><th class="r">Operating Month</th><th></th></tr></thead><tbody>' +
      (rows || '<tr><td class="c ro" colspan="5">No capital items.</td></tr>') +
      (a.length
        ? '<tr class="tot"><td class="c" colspan="2">Total in the hold</td><td class="c r">' +
          money(tot) +
          '</td><td colspan="2"></td></tr>'
        : '') +
      '</tbody></table><div class="ae-row">' +
      btn('Add a capital item', 'bkEdCapAdd()', true) +
      '<span class="ae-unit">One-off items below NOI: they reduce cash flow and returns, not NOI or the sale price.</span></div></div>'
    );
  }
  function pGrp(s) {
    var c = calc(),
      egi = num(c.egi),
      u = Math.max(1, num(s.units)),
      ctrl =
        ['payroll', 'rm', 'turnover', 'utilities', 'contract', 'marketing', 'ga'].reduce(function (t, k) {
          return t + num(s[k]);
        }, 0) + num(c.misc),
      rows = [
        ['Controllable Operating Expenses', ctrl],
        ['Insurance', num(s.insurance)],
        ['Real Estate Taxes', num(s.taxes)],
        ['Management Fee', num(c.mgmt)]
      ],
      tot = rows.reduce(function (t, r) {
        return t + r[1];
      }, 0);
    return (
      '<div class="ae-panel"><table class="ae-grid"><thead><tr><th>Group</th><th class="r">Year 1</th><th class="r">$ / Unit</th><th class="r">% of EGI</th><th>Lines</th></tr></thead><tbody>' +
      rows
        .map(function (r, i) {
          return (
            '<tr><td class="c">' +
            r[0] +
            '</td><td class="c r">' +
            money(r[1]) +
            '</td><td class="c r ro">' +
            money(r[1] / u) +
            '</td><td class="c r ro">' +
            (egi > 0 ? pct(r[1] / egi, 1) : '-') +
            '</td><td class="c ro">' +
            [
              'payroll, repairs, turnover, utilities, contract, marketing, G&amp;A and other operating',
              'insurance',
              'real estate taxes',
              'management fee on income'
            ][i] +
            '</td></tr>'
          );
        })
        .join('') +
      '<tr class="tot"><td class="c">Total Operating Expenses</td><td class="c r">' +
      money(tot) +
      '</td><td class="c r">' +
      money(tot / u) +
      '</td><td class="c r">' +
      (egi > 0 ? pct(tot / egi, 1) : '-') +
      '</td><td></td></tr></tbody></table></div>' +
      '<div class="ae-form"><div class="note">Groups add the lines on Operating. Replacement reserves and capital items are below NOI and are shown on their own tabs.</div></div>'
    );
  }
  /* ---------- TENANTS ---------- */
  function pRoll(s) {
    var rr = Array.isArray(s.rentRoll) ? s.rentRoll : [],
      st =
        safe(function () {
          return bkRentRollStats(rr);
        }, null) || {};
    var head =
      '<div class="ae-panel"><div class="ae-ph"><i>R</i>Rent Roll</div><div class="ae-row">' +
      btn('Open the rent roll editor', "showSheet('Rent Roll')", true) +
      btn('Import a rent roll', "showSheet('Import Rent Roll')") +
      btn('Import an OM', "showSheet('Import OM')") +
      '</div>';
    if (!rr.length)
      return (
        head +
        '<div class="ae-form"><div class="note">No unit rent roll is loaded. Revenue uses the average rent times units (Revenues &gt; Residential Rent).</div></div></div>'
      );
    var rows = rr
      .slice(0, 60)
      .map(function (u) {
        return (
          '<tr><td class="c">' +
          esc(u.unitId) +
          '</td><td class="c ro">' +
          esc(u.tenantType) +
          '</td><td class="c r">' +
          num(u.sf).toLocaleString('en-US') +
          '</td><td class="c ro">' +
          esc(u.status) +
          '</td><td class="c r">' +
          money(u.inPlaceRent) +
          '</td><td class="c r">' +
          money(u.marketRent) +
          '</td><td class="c ro">' +
          esc(u.leaseStart || '') +
          '</td><td class="c ro">' +
          esc(u.leaseEnd || '') +
          '</td></tr>'
        );
      })
      .join('');
    return (
      head +
      '<div class="ae-form"><label>Units / Suites</label><div>' +
      ro(rr.length) +
      '</div><label>Occupied</label><div>' +
      ro(
        rr.filter(function (u) {
          return u && u.status === 'Occupied';
        }).length +
          ' of ' +
          rr.length
      ) +
      '</div></div>' +
      '<div style="overflow-x:auto"><table class="ae-grid ae-fill"><thead><tr><th>Unit</th><th>Type</th><th>Area (SF)</th><th>Status</th><th>In-Place Rent</th><th>Market Rent</th><th>Lease Start</th><th>Lease End</th></tr></thead><tbody>' +
      rows +
      '</tbody></table></div>' +
      (rr.length > 60
        ? '<div class="ae-row"><span class="ae-unit">Showing 60 of ' + rr.length + ' rows.</span></div>'
        : '') +
      '</div>'
    );
  }
  function pAbs(s) {
    var u = num(s.units),
      lm = num(s.leaseupMonths);
    return form('Space Absorption (lease-up)', 'A', [
      R(
        'Lease-Up Period',
        safe(function () {
          return window.bkDevUnitOn(s);
        }, false)
          ? ro(String(lm))
          : inp('leaseupMonths', 'int', { s: s }),
        safe(function () {
          return window.bkDevUnitOn(s);
        }, false)
          ? 'months after completion (from the unit schedule)'
          : 'months after completion'
      ),
      R('Absorption', ro(lm > 0 && u > 0 ? (u / lm).toFixed(1) : '-'), 'units leased per month (units / months)'),
      R('Pre-Leased at Completion', inp('preleasedPct', 'pct', { s: s }), '% of units'),
      R('Concessions During Lease-Up', inp('concessionLeaseUpPct', 'pct', { s: s }), '% of potential rent'),
      /develop/i.test(String(s.dealType || ''))
        ? R(
            'Lease-Up Method',
            ro(
              safe(function () {
                return window.bkDevUnitOn(s);
              }, false)
                ? 'By unit type'
                : 'Simple ramp'
            ),
            btn('Open Dev Lease-Up', "showSheet('Dev Lease-Up')", true)
          )
        : '',
      NOTE(
        'These drive development lease-up and, for an acquisition, the lease-up concession window. Cumulative lease-up cash shortfall is on Development > Dev Schedule.'
      )
    ]);
  }
  function pCoh(s) {
    return (
      '<div class="ae-panel"><div class="ae-ph"><i>C</i>Lease Cohort</div><div class="ae-row">' +
      btn('Lease cohort cash flow', "showSheet('Lease Cohort CF')", true) +
      btn('Rent roll', "bkEdGo('Tenants','Tenants','roll')") +
      '</div><div class="ae-form"><div class="note">Groups leases by the year they expire so you can see rollover risk. It reads the unit rent roll.</div></div></div>'
    );
  }
  /* ---------- COMMERCIAL LEASES ---------- */
  var pickT = 0;
  var REC_OPTS = [
    ['NNN', 'NNN (pro rata)'],
    ['Gross', 'Gross'],
    ['BaseYear', 'Base year'],
    ['Stop', 'Expense stop'],
    ['Fixed', 'Fixed $ / SF']
  ];
  function leaseList(s) {
    return Array.isArray(s.leases) ? s.leases : [];
  }
  window.bkLeaseOnSet = function (raw) {
    var s = bkLoad();
    s.commLeaseModel = raw === 'true';
    bkSave(s);
    showSheet(cur());
  };
  window.bkLeaseAdd = function () {
    var s = bkLoad();
    s.leases = leaseList(s).slice();
    s.leases.push({
      tenant: '',
      suite: '',
      sf: 0,
      status: 'Occupied',
      start: '',
      end: '',
      rent: 0,
      bump: 0.03,
      mkt: 0,
      recType: 'NNN',
      recFixed: 0
    });
    pickT = s.leases.length - 1;
    bkSave(s);
    showSheet(cur());
  };
  window.bkLeaseDel = function (i) {
    var s = bkLoad();
    if (!Array.isArray(s.leases)) return;
    s.leases.splice(i, 1);
    if (!s.leases.length) {
      delete s.leases;
      s.commLeaseModel = false;
    }
    pickT = 0;
    bkSave(s);
    showSheet(cur());
  };
  window.bkLeasePick = function (i) {
    pickT = i;
    showSheet(cur());
  };
  window.bkLeaseSeed = function () {
    var s = bkLoad(),
      a = bkLeaseFromRentRoll(s);
    if (!a.length) {
      showSheet(cur());
      return;
    }
    s.leases = a;
    s.commLeaseModel = true;
    pickT = 0;
    bkSave(s);
    showSheet(cur());
  };
  window.bkLeaseSet = function (i, field, raw) {
    var s = bkLoad(),
      L = leaseList(s)[i];
    if (!L) return;
    if (['sf', 'rent', 'mkt', 'recFixed', 'recStop'].indexOf(field) >= 0) {
      var v = parse('num', raw);
      if (v === undefined) {
        showSheet(cur());
        return;
      }
      L[field] = v;
    } else if (['recCap', 'cpiCap', 'cpiLag'].indexOf(field) >= 0) {
      var c = parse(field === 'cpiLag' ? 'int' : 'pct', raw, 'unset');
      if (c === undefined || (c !== UNSET && c < 0)) {
        showSheet(cur());
        return;
      }
      if (c === UNSET) delete L[field];
      else L[field] = c;
    } else if (field === 'esc') {
      if (raw === 'cpi') L.esc = 'cpi';
      else delete L.esc;
    } else if (field === 'bump') {
      var b = parse('pct', raw);
      if (b === undefined) {
        showSheet(cur());
        return;
      }
      L.bump = b;
    } else if (field === 'baseYear') {
      var y = parse('int', raw);
      if (!y) delete L.baseYear;
      else L.baseYear = y;
    } else if (field === 'status') {
      L.status = raw;
    } else L[field] = raw;
    bkSave(s);
    showSheet(cur());
  };
  window.bkLeaseOver = function (i, field, raw, kind) {
    var s = bkLoad(),
      L = leaseList(s)[i];
    if (!L) return;
    var t = String(raw).trim();
    if (t === '') {
      if (L.over) {
        delete L.over[field];
        if (!Object.keys(L.over).length) delete L.over;
      }
    } else {
      var v = parse(kind, t);
      if (v === undefined || (/^term(New|Renew)$/.test(field) && !(v >= 1))) {
        showSheet(cur());
        return;
      }
      L.over = L.over || {};
      L.over[field] = v;
    }
    bkSave(s);
    showSheet(cur());
  };
  window.bkLeaseStep = function (i, j, field, raw) {
    var s = bkLoad(),
      L = leaseList(s)[i];
    if (!L || !L.steps || !L.steps[j]) return;
    if (field === 'rent') {
      var v = parse('num', raw);
      if (v === undefined) {
        showSheet(cur());
        return;
      }
      L.steps[j].rent = v;
    } else L.steps[j].month = raw;
    bkSave(s);
    showSheet(cur());
  };
  window.bkLeaseStepAdd = function (i) {
    var s = bkLoad(),
      L = leaseList(s)[i];
    if (!L) return;
    L.steps = Array.isArray(L.steps) ? L.steps : [];
    var c = safe(function () {
      return bkParseDealDate(s.closing, '2027-01-01');
    }, new Date());
    L.steps.push({ month: c.getFullYear() + 1 + '-' + String(c.getMonth() + 1).padStart(2, '0'), rent: num(L.rent) });
    bkSave(s);
    showSheet(cur());
  };
  window.bkLeaseStepDel = function (i, j) {
    var s = bkLoad(),
      L = leaseList(s)[i];
    if (!L || !L.steps) return;
    L.steps.splice(j, 1);
    if (!L.steps.length) delete L.steps;
    bkSave(s);
    showSheet(cur());
  };
  /* a tenant's stated share of one expense line; blank removes it, and a tenant with no stated shares pays its area share of the market pool */
  window.bkLeaseShare = function (i, key, raw) {
    var s = bkLoad(),
      L = leaseList(s)[i];
    if (!L) return;
    var v = parse('pct', raw, 'unset');
    if (v === undefined || (v !== UNSET && (v < 0 || v > 1))) {
      showSheet(cur());
      return;
    }
    L.recShares = Object.assign({}, L.recShares || {});
    if (v === UNSET || v === 0) delete L.recShares[key];
    else L.recShares[key] = v;
    if (!Object.keys(L.recShares).length) delete L.recShares;
    bkSave(s);
    showSheet(cur());
  };
  window.bkLeaseCpi = function (j, field, raw) {
    var s = bkLoad(),
      M = (s.leaseMkt = Object.assign({}, s.leaseMkt || {})),
      a = (M.cpiIndex = (Array.isArray(M.cpiIndex) ? M.cpiIndex : []).slice());
    if (!a[j]) return;
    if (field === 'value') {
      var v = parse('num', raw);
      if (v === undefined || !(v > 0)) {
        showSheet(cur());
        return;
      }
      a[j] = Object.assign({}, a[j], { value: v });
    } else a[j] = Object.assign({}, a[j], { month: raw });
    bkSave(s);
    showSheet(cur());
  };
  window.bkLeaseCpiAdd = function () {
    var s = bkLoad(),
      M = (s.leaseMkt = Object.assign({}, s.leaseMkt || {})),
      a = (M.cpiIndex = (Array.isArray(M.cpiIndex) ? M.cpiIndex : []).slice()),
      c = safe(function () {
        return bkParseDealDate(s.closing, '2027-01-01');
      }, new Date());
    /* a new row is dated 12 months after the last one (the first, 12 months before closing) and left blank: a value copied from the row above would read as a published figure and as no inflation at all */
    var lm = a.length ? /^(\d{4})-(\d{1,2})/.exec(String(a[a.length - 1].month || '')) : null,
      ym = lm
        ? Number(lm[1]) + 1 + '-' + String(Number(lm[2])).padStart(2, '0')
        : c.getFullYear() - 1 + '-' + String(c.getMonth() + 1).padStart(2, '0');
    a.push({ month: ym, value: '' });
    bkSave(s);
    showSheet(cur());
  };
  window.bkLeaseCpiDel = function (j) {
    var s = bkLoad(),
      M = (s.leaseMkt = Object.assign({}, s.leaseMkt || {})),
      a = (Array.isArray(M.cpiIndex) ? M.cpiIndex : []).slice();
    a.splice(j, 1);
    if (a.length) M.cpiIndex = a;
    else delete M.cpiIndex;
    bkSave(s);
    showSheet(cur());
  };
  window.bkLeasePool = function (key, on) {
    var s = bkLoad(),
      M = bkLeaseMarket(s).M,
      a = M.recoverable.slice(),
      k = a.indexOf(key);
    if (on && k < 0) a.push(key);
    if (!on && k >= 0) a.splice(k, 1);
    s.leaseMkt = Object.assign({}, s.leaseMkt || {}, { recoverable: a });
    bkSave(s);
    showSheet(cur());
  };
  function cellIn(i, field, v, kind, cls, ph) {
    return (
      '<input type="text" id="ae-ls-' +
      field +
      '-' +
      i +
      '" class="' +
      (cls || 'num') +
      '" value="' +
      esc(fmtIn(v, kind)) +
      '"' +
      (ph ? ' placeholder="' + esc(ph) + '"' : '') +
      ' autocomplete="off" onchange="bkLeaseSet(' +
      i +
      ",'" +
      field +
      '\',this.value)">'
    );
  }
  function pLease(s) {
    safe(function () {
      bkEnsureV16();
    }, 0);
    s = bkLoad();
    var a = leaseList(s),
      on = s.commLeaseModel === true && a.length > 0,
      dev = isDev(s),
      M = bkLeaseMarket(s),
      RA = M.RA;
    M = M.M;
    var head =
      '<div class="ae-panel"><div class="ae-ph"><i>L</i>Commercial Lease Model</div><div class="ae-form"><label>Retail Income Comes From</label><div><select class="ae-sel" onchange="bkLeaseOnSet(this.value)"><option value="false"' +
      (on ? '' : ' selected') +
      '>Flat retail inputs (Revenues &gt; Commercial)</option><option value="true"' +
      (on ? ' selected' : '') +
      '>This tenant schedule</option></select></div>' +
      (dev
        ? '<div class="note">For a development, month 1 of the tenant schedule is the month after completion: lease start and end dates are calendar dates, and a vacant suite leases up after its downtime counted from completion. From stabilization the retail in the cash flow is what these tenants pay; before it, the lease-up ramp carries it.</div>'
        : '') +
      '</div><div class="ae-row">' +
      btn('Add a tenant', 'bkLeaseAdd()', true) +
      btn('Build tenants from the commercial rent roll', 'bkLeaseSeed()') +
      '</div></div>';
    var rows = a
      .map(function (L, i) {
        var occ = String(L.status) !== 'Vacant';
        return (
          '<tr' +
          (i === pickT ? ' class="sel"' : '') +
          '><td>' +
          cellIn(i, 'tenant', L.tenant, 'text', 'w', 'Tenant') +
          '</td><td>' +
          cellIn(i, 'suite', L.suite, 'text', 'w', 'Suite') +
          '</td><td>' +
          cellIn(i, 'sf', L.sf, 'num') +
          '</td>' +
          '<td><select onchange="bkLeaseSet(' +
          i +
          ",'status',this.value)\"><option" +
          (occ ? ' selected' : '') +
          '>Occupied</option><option' +
          (occ ? '' : ' selected') +
          '>Vacant</option></select></td>' +
          '<td class="gs"><input type="date" id="ae-ls-start-' +
          i +
          '"' +
          (L.start ? '' : ' class="unset" title="No start date: the lease is treated as in place at closing"') +
          ' value="' +
          esc(L.start || '') +
          '" onchange="bkLeaseSet(' +
          i +
          ',\'start\',this.value)"></td><td><input type="date" id="ae-ls-end-' +
          i +
          '"' +
          (L.end ? '' : ' class="unset" title="No expiry date entered"') +
          ' value="' +
          esc(L.end || '') +
          '" onchange="bkLeaseSet(' +
          i +
          ",'end',this.value)\"></td>" +
          '<td class="gs">' +
          cellIn(i, 'rent', L.rent, 'num') +
          '</td><td>' +
          cellIn(i, 'bump', L.bump, 'pct') +
          '</td><td>' +
          cellIn(i, 'mkt', L.mkt, 'num') +
          '</td>' +
          '<td class="gs"><select onchange="bkLeaseSet(' +
          i +
          ",'recType',this.value)\">" +
          REC_OPTS.map(function (o) {
            return (
              '<option value="' +
              o[0] +
              '"' +
              ((L.recType || 'NNN') === o[0] ? ' selected' : '') +
              '>' +
              o[1] +
              '</option>'
            );
          }).join('') +
          '</select></td>' +
          '<td>' +
          (L.recType === 'Fixed'
            ? cellIn(i, 'recFixed', L.recFixed, 'num')
            : L.recType === 'BaseYear'
              ? cellIn(i, 'baseYear', L.baseYear, 'int', 'num', 'year')
              : L.recType === 'Stop'
                ? cellIn(i, 'recStop', L.recStop, 'num', 'num', 'stop $ / SF')
                : '<span class="ae-unit">-</span>') +
          '</td>' +
          '<td class="c"><button type="button" class="ae-btn" onclick="bkLeasePick(' +
          i +
          ')">' +
          (i === pickT ? 'Terms below' : 'Terms') +
          '</button> <button type="button" class="ae-x" title="Remove" onclick="bkLeaseDel(' +
          i +
          ')">&times;</button></td></tr>'
        );
      })
      .join('');
    var grid =
      '<div class="ae-panel"><div style="overflow-x:auto"><table class="ae-grid ae-fill"><thead><tr><th class="grp" colspan="4">Tenant</th><th class="grp gs" colspan="2">Lease Term</th><th class="grp gs" colspan="3">Rent ($ / SF / year)</th><th class="grp gs" colspan="2">Recoveries</th><th></th></tr><tr><th>Tenant</th><th>Suite</th><th class="r">Area (SF)</th><th>Status</th><th class="gs">Start</th><th>Expires</th><th class="r gs">In Place</th><th class="r">Annual Bump (CPI Floor)</th><th class="r">Market</th><th class="gs">Type</th><th class="r">$ / SF or Year</th><th></th></tr></thead><tbody>' +
      (rows ||
        '<tr><td class="c ro" colspan="12">No tenants. Add one, or build the schedule from the commercial rows of the unit rent roll.</td></tr>') +
      '</tbody></table></div></div>';
    /* the lease timeline: each tenant's term as a bar across the analysis period, start and expiry labelled, so where every lease begins and ends reads at a glance. Presentation only: the dates are the grid's own. */
    var tl = '';
    if (a.length) {
      var c0 = safe(function () {
          return bkParseDealDate(s.closing, '2027-01-01');
        }, null),
        yrs = Math.max(1, Math.round(num(s.holdYears)) || 5);
      if (c0) {
        var t0 = c0.getTime(),
          t1 = new Date(c0.getFullYear() + yrs, c0.getMonth(), c0.getDate()).getTime(),
          span = t1 - t0,
          MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        var tlDt = function (v) {
            var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v || ''));
            return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
          },
          tlMd = function (d) {
            return MO[d.getMonth()] + ' ' + d.getFullYear();
          },
          tlPc = function (t) {
            return Math.max(0, Math.min(100, ((t - t0) / span) * 100));
          };
        var ticks = '';
        for (var y = 0; y <= yrs; y++) {
          var tx = new Date(c0.getFullYear() + y, c0.getMonth(), c0.getDate()).getTime();
          ticks +=
            '<i class="ae-tl-tick" style="left:' +
            tlPc(tx).toFixed(2) +
            '%"><b>' +
            (y === 0 ? 'Close' : 'Yr ' + y) +
            '</b></i>';
        }
        var bars = a
          .map(function (L) {
            var st = tlDt(L.start),
              en = tlDt(L.end),
              vac = String(L.status) === 'Vacant',
              nm = esc(L.tenant || L.suite || 'Tenant'),
              body;
            if (vac) body = '<span class="ae-tl-note">Vacant: leases up after its downtime</span>';
            else if (!st && !en)
              body =
                '<span class="ae-tl-note warn">No start or expiry date entered: treated as in place for the whole analysis</span><i class="ae-tl-bar open" style="left:0;width:100%"></i>';
            else {
              var a0 = st ? st.getTime() : t0,
                a1 = en ? en.getTime() : t1,
                l = tlPc(a0),
                r = tlPc(a1),
                out = en && a1 < t0;
              body = out
                ? '<span class="ae-tl-note warn">Expired ' + tlMd(en) + ', before closing</span>'
                : '<i class="ae-tl-bar' +
                  (en ? '' : ' open') +
                  '" style="left:' +
                  l.toFixed(2) +
                  '%;width:' +
                  Math.max(0.8, r - l).toFixed(2) +
                  '%"><em class="s">' +
                  (st ? tlMd(st) : 'In place') +
                  '</em><em class="e">' +
                  (en ? (a1 > t1 ? 'to ' + tlMd(en) + ' ›' : tlMd(en)) : 'no expiry') +
                  '</em></i>' +
                  (en && a1 <= t1
                    ? '<i class="ae-tl-exp" style="left:' + r.toFixed(2) + '%" title="Expires ' + tlMd(en) + '"></i>'
                    : '');
            }
            return (
              '<div class="ae-tl-row"><span class="ae-tl-nm" title="' +
              nm +
              '">' +
              nm +
              '</span><div class="ae-tl-trk">' +
              body +
              '</div></div>'
            );
          })
          .join('');
        tl =
          '<div class="ae-panel ae-tl"><div class="ae-ph"><i>T</i>Lease Timeline</div><p class="ae-tl-cap">Each lease from start to expiry across the ' +
          yrs +
          '-year analysis. A diamond marks an expiry inside the hold; an arrow, a lease running past it.</p><div class="ae-tl-row ae-tl-axis"><span class="ae-tl-nm"></span><div class="ae-tl-trk">' +
          ticks +
          '</div></div>' +
          bars +
          '</div>';
      }
    }
    var detail = '';
    if (a[pickT]) {
      var L = a[pickT],
        i = pickT,
        ov = L.over || {},
        ph = function (v) {
          return 'default ' + v;
        };
      var ovIn = function (field, kind, def, label, unit) {
        var v = ov[field];
        return R(
          label,
          '<input type="text" class="ae-in num" id="ae-lo-' +
            field +
            '-' +
            i +
            '" value="' +
            esc(has(v) ? fmtIn(v, kind) : '') +
            '" placeholder="' +
            esc(ph(kind === 'pct' ? +(def * 100).toFixed(2) + '%' : def)) +
            '" autocomplete="off" onchange="bkLeaseOver(' +
            i +
            ",'" +
            field +
            "',this.value,'" +
            kind +
            '\')">',
          unit
        );
      };
      var steps = (Array.isArray(L.steps) ? L.steps : [])
        .map(function (x, j) {
          return (
            '<tr><td><input type="month" value="' +
            esc(x.month) +
            '" onchange="bkLeaseStep(' +
            i +
            ',' +
            j +
            ',\'month\',this.value)"></td><td><input type="text" class="num" id="ae-lst-' +
            i +
            '-' +
            j +
            '" value="' +
            esc(fmtIn(x.rent, 'num')) +
            '" autocomplete="off" onchange="bkLeaseStep(' +
            i +
            ',' +
            j +
            ',\'rent\',this.value)"></td><td class="c"><button type="button" class="ae-x" onclick="bkLeaseStepDel(' +
            i +
            ',' +
            j +
            ')">&times;</button></td></tr>'
          );
        })
        .join('');
      detail =
        form('Terms for ' + (L.tenant || L.suite || 'Tenant ' + (i + 1)), 'T', [
          NOTE(
            'Blank fields use the market leasing assumptions below. A tenant with dated rent steps ignores the annual bump.'
          ),
          R(
            'Rent Increases',
            '<select class="ae-sel" id="ae-ls-esc-' +
              i +
              '" onchange="bkLeaseSet(' +
              i +
              ',\'esc\',this.value)"><option value="">Fixed annual bump</option><option value="cpi"' +
              (L.esc === 'cpi' ? ' selected' : '') +
              '>Greater of the bump and CPI</option></select>',
            L.esc === 'cpi' ? 'the bump column is the floor (0% for straight CPI)' : 'on each lease anniversary'
          ),
          L.esc === 'cpi'
            ? R(
                'CPI Ceiling',
                cellIn(i, 'cpiCap', L.cpiCap, 'pct', 'ae-in num', 'none'),
                '% most in one year (blank: no ceiling)'
              )
            : null,
          L.esc === 'cpi'
            ? R(
                'CPI Measured to',
                cellIn(i, 'cpiLag', L.cpiLag, 'int', 'ae-in num', '1'),
                'months before the anniversary (1: the 12 months to the month before the lease year starts)'
              )
            : null,
          R(
            'Recovery Cap',
            cellIn(i, 'recCap', L.recCap, 'pct', 'ae-in num', 'none'),
            '% a year, cumulative, on controllable expenses (not taxes, insurance or utilities)'
          ),
          ovIn(
            'renewalProbability',
            'pct',
            num(RA.renewalProbability),
            'Renewal Probability',
            '% chance the tenant renews at expiry'
          ),
          ovIn('downtimeMonths', 'int', num(RA.downtimeMonths), 'Downtime if the Tenant Leaves', 'months'),
          ovIn(
            'vacantMonths',
            'int',
            num(RA.downtimeMonths),
            'Months to Lease a Vacant Suite',
            'months from closing (vacant suites only)'
          ),
          ovIn('termRenew', 'int', M.termRenew, 'Renewal Lease Term', 'months'),
          ovIn('termNew', 'int', M.termNew, 'New Lease Term', 'months'),
          ovIn('freeRenew', 'int', M.freeRenew, 'Free Rent on Renewal', 'months'),
          ovIn('freeNew', 'int', M.freeNew, 'Free Rent on a New Lease', 'months'),
          ovIn('tiRenewalPerSF', 'num', num(RA.tiRenewalPerSF), 'Tenant Improvements, Renewal', '$ / SF'),
          ovIn('tiNewPerSF', 'num', num(RA.tiNewPerSF), 'Tenant Improvements, New', '$ / SF'),
          ovIn('lcRenewalPct', 'pct', num(RA.lcRenewalPct), 'Commission, Renewal', '% of rent over the term'),
          ovIn('lcNewPct', 'pct', num(RA.lcNewPct), 'Commission, New', '% of rent over the term'),
          R(
            'Recoveries After the Lease Rolls',
            '<select class="ae-sel" onchange="bkLeaseSet(' +
              i +
              ',\'recRoll\',this.value)"><option value="">Same as today</option>' +
              REC_OPTS.map(function (o) {
                return (
                  '<option value="' + o[0] + '"' + (L.recRoll === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'
                );
              }).join('') +
              '</select>'
          )
        ]) +
        (function () {
          var sh = L.recShares || {},
            anyS = Object.keys(sh).length > 0,
            bsf = Math.max(
              num(s.gsf),
              a.reduce(function (t, x) {
                return t + num(x && x.sf);
              }, 0)
            ),
            area = bsf > 0 ? num(L.sf) / bsf : 0;
          var rowsS = window.BK_LEASE_POOL_KEYS.map(function (k) {
            var v = sh[k[0]],
              inPool = M.recoverable.indexOf(k[0]) >= 0;
            return (
              '<tr><td>' +
              esc(k[1]) +
              '</td><td class="num">' +
              money(num(s[k[0]])) +
              '</td><td><input type="text" class="num" id="ae-lsh-' +
              k[0] +
              '-' +
              i +
              '" value="' +
              esc(has(v) ? fmtIn(v, 'pct') : '') +
              '" placeholder="' +
              esc(anyS ? '0' : inPool ? +(area * 100).toFixed(2) + '' : '0') +
              '" autocomplete="off" onchange="bkLeaseShare(' +
              i +
              ",'" +
              k[0] +
              '\',this.value)"></td></tr>'
            );
          }).join('');
          return (
            '<div class="ae-panel"><div class="ae-ph"><i>R</i>Recovery Shares (optional)</div><table class="ae-grid"><thead><tr><th>Expense</th><th>Year 1</th><th>Tenant Pays (%)</th></tr></thead><tbody>' +
            rowsS +
            '</tbody></table><div class="ae-form"><div class="note">' +
            (anyS
              ? 'This tenant pays only the shares entered here; blank lines are not recovered from it.'
              : 'Blank: the tenant pays its area share (' +
                pct(area, 2) +
                ') of the recoverable expenses ticked under Market Leasing. Enter the shares stated in the lease to override, line by line.') +
            ' Water and sewer are in Utilities: a tenant paying only water takes a Utilities share sized to the water bill.</div></div></div>'
          );
        })() +
        '<div class="ae-panel"><div class="ae-ph"><i>S</i>Rent Steps (optional)</div><table class="ae-grid"><thead><tr><th>From</th><th>Rent ($ / SF / year)</th><th></th></tr></thead><tbody>' +
        (steps ||
          '<tr><td class="c ro" colspan="3">No steps. The in-place rent grows by the annual bump on each lease anniversary.</td></tr>') +
        '</tbody></table><div class="ae-row">' +
        btn('Add a rent step', 'bkLeaseStepAdd(' + i + ')') +
        '</div></div>';
    }
    /* Market Leasing inputs show the value the engine is actually using. When nothing is saved that is the default, labelled
     as such; clearing a box goes back to the default rather than saving 0. */
    function md(path, kind, label, unit) {
      var k = path.split('.')[1],
        src = path.indexOf('leaseMkt.') === 0 ? M : RA,
        saved = getPath(s, path),
        isDef = saved === undefined || saved === null || saved === '';
      var blankDeal = !!(
        M && M._blank
      ); /* a blank or cleared deal assumes nothing: the box stays empty until a value is typed */
      return R(
        label,
        inp(path, kind, { s: s, blank: 'unset', def: blankDeal ? undefined : src[k] }),
        unit + (isDef ? (blankDeal ? ' (blank: none assumed)' : ' (default)') : '')
      );
    }
    var pool =
      '<div class="ae-row" style="flex-wrap:wrap">' +
      window.BK_LEASE_POOL_KEYS.map(function (k) {
        return (
          '<label style="margin-right:14px"><input type="checkbox"' +
          (M.recoverable.indexOf(k[0]) >= 0 ? ' checked' : '') +
          ' onchange="bkLeasePool(\'' +
          k[0] +
          '\',this.checked)"> ' +
          k[1] +
          '</label>'
        );
      }).join('') +
      '</div>';
    var mkt = form('Market Leasing Assumptions', 'M', [
      NOTE(
        'Used when a lease expires and for vacant suites. Rolled leases start at market rent grown at the rate below.'
      ),
      R(
        'Market Rent Growth',
        inp('leaseMkt.growth', 'pct', { s: s, blank: 'null', ph: fmtIn(s.commercialRentGrowth, 'pct') }),
        '% a year (blank uses the commercial rent growth: ' + pct(num(s.commercialRentGrowth), 2) + ')'
      ),
      md('leaseMkt.bump', 'pct', 'Annual Bump on New Leases', '% on each anniversary'),
      md('leaseMkt.renewPct', 'pct', 'Renewal Rent as % of Market', '%'),
      md('leaseMkt.termNew', 'int', 'New Lease Term', 'months'),
      md('leaseMkt.termRenew', 'int', 'Renewal Lease Term', 'months'),
      md('leaseMkt.freeNew', 'int', 'Free Rent, New Lease', 'months'),
      md('leaseMkt.freeRenew', 'int', 'Free Rent, Renewal', 'months'),
      md('rolloverAssumptions.renewalProbability', 'pct', 'Renewal Probability', '%'),
      md('rolloverAssumptions.downtimeMonths', 'int', 'Downtime if the Tenant Leaves', 'months'),
      md('rolloverAssumptions.tiNewPerSF', 'num', 'Tenant Improvements, New', '$ / SF'),
      md('rolloverAssumptions.tiRenewalPerSF', 'num', 'Tenant Improvements, Renewal', '$ / SF'),
      md('rolloverAssumptions.lcNewPct', 'pct', 'Commission, New', '% of rent over the term'),
      md('rolloverAssumptions.lcRenewalPct', 'pct', 'Commission, Renewal', '% of rent over the term'),
      md('leaseMkt.creditLoss', 'pct', 'Credit Loss on Retail Income', '% of rent and recoveries'),
      R('Recoverable Expenses', pool, 'a tenant pays its share of these'),
      md(
        'leaseMkt.grossUp',
        'pct',
        'Gross-Up Occupancy',
        '% (variable expenses are billed as if at least this occupied; 100% bills full-occupancy costs)'
      ),
      R(
        'Variable Share of Expenses',
        inp('leaseMkt.grossVar', 'pct', {
          s: s,
          blank: 'unset',
          def: safe(function () {
            return bkConventions(s).cvOpexVariablePct;
          }, 0)
        }),
        '% of every line but taxes and insurance that moves with occupancy' +
          (has(M.grossVar) ? '' : " (default: the deal's convention)")
      ),
      md('leaseMkt.cpiForecast', 'pct', 'CPI Forecast', '% a year, after the last CPI value entered below')
    ]);
    var CPI = Array.isArray(M.cpiIndex) ? M.cpiIndex : [],
      cpiAt = function (m) {
        var r = CPI.filter(function (y) {
          return y && y.month === m && num(y.value) > 0;
        })[0];
        return r ? num(r.value) : 0;
      },
      cpiN = CPI.filter(function (y) {
        return y && num(y.value) > 0;
      }).length;
    /* the 12-month change each published value implies, the figure a CPI lease actually rises by; blank until the same month a year earlier is entered */
    var yoy = function (x) {
      var q = /^(\d{4})-(\d{2})/.exec(String((x && x.month) || '')),
        v = num(x && x.value),
        b = q ? cpiAt(Number(q[1]) - 1 + '-' + q[2]) : 0;
      return v > 0 && b > 0 ? ((v / b - 1) * 100).toFixed(2) + '%' : '<span class="ae-unit">-</span>';
    };
    var cpiRows = CPI.map(function (x, j) {
      return (
        '<tr><td><input type="month" value="' +
        esc(x.month) +
        '" onchange="bkLeaseCpi(' +
        j +
        ',\'month\',this.value)"></td><td><input type="text" class="num" id="ae-cpi-' +
        j +
        '" value="' +
        esc(x.value === '' || x.value == null ? '' : fmtIn(x.value, 'num')) +
        '" placeholder="index value" autocomplete="off" onchange="bkLeaseCpi(' +
        j +
        ',\'value\',this.value)"></td><td class="r c">' +
        yoy(x) +
        '</td><td class="c"><button type="button" class="ae-x" onclick="bkLeaseCpiDel(' +
        j +
        ')">&times;</button></td></tr>'
      );
    }).join('');
    mkt +=
      '<div class="ae-panel"><div class="ae-ph"><i>C</i>CPI Index (optional)</div><table class="ae-grid"><thead><tr><th>Month</th><th class="r">Index Value</th><th class="r">12-Month Change</th><th></th></tr></thead><tbody>' +
      (cpiRows || '<tr><td class="c ro" colspan="4">No values: every CPI increase is the forecast above.</td></tr>') +
      '</tbody></table><div class="ae-form"><div class="note">' +
      (cpiN === 1
        ? '<b>One value only sets the base.</b> Every CPI increase still uses the forecast above until the same month a year later (or earlier) is entered. '
        : '') +
      'Enter the published index the leases name (for example CPI-U less food and energy) for the months you know; the forecast carries it forward. Each CPI lease rises by the 12-month change to the month it is measured to.</div></div><div class="ae-row">' +
      btn('Add a CPI value', 'bkLeaseCpiAdd()') +
      '</div></div>';
    var sum = '';
    if (a.length) {
      var S = safe(function () {
          return bkLeaseSummary(s);
        }, null),
        c = calc(),
        cost = safe(function () {
          var k = bkLeaseCosts(s, Math.round(num(s.holdYears) * 12));
          return (
            k.ti.reduce(function (t, v) {
              return t + v;
            }, 0) +
            k.lc.reduce(function (t, v) {
              return t + v;
            }, 0)
          );
        }, 0),
        E = safe(function () {
          return bkLeaseEval(s, 12, null, false);
        }, null);
      var exp = S
        ? Object.keys(S.byYear)
            .sort(function (x, y) {
              return x - y;
            })
            .map(function (y) {
              return (
                '<tr><td class="c">Year ' +
                y +
                '</td><td class="c r">' +
                Math.round(S.byYear[y]).toLocaleString('en-US') +
                '</td><td class="c r">' +
                (S.occSF ? pct(S.byYear[y] / S.occSF, 1) : '-') +
                '</td></tr>'
              );
            })
            .join('')
        : '';
      sum =
        (on ? '' : hint('The schedule is built but not switched on: income still comes from the flat retail inputs.')) +
        summaryTable('Schedule Summary', [
          ['Suite Area on the Schedule', S ? Math.round(S.sf).toLocaleString('en-US') + ' SF' : '-', ''],
          [
            'Occupied at Closing',
            S ? pct(S.occPct, 1) : '-',
            S ? Math.round(S.occSF).toLocaleString('en-US') + ' SF' : ''
          ],
          [
            'Weighted Average Lease Term Remaining',
            S ? S.walt.toFixed(1) + ' years' : '-',
            'by area, occupied suites' +
              (S && S.openEnded ? '; ' + S.openEnded + ' with no end date counted to the end of the hold' : '')
          ],
          [
            'In-Place Rent',
            S ? money(S.inPlacePsf, 2) + ' / SF' : '-',
            S ? 'market ' + money(S.marketPsf, 2) + ' / SF' : ''
          ],
          [
            'Year 1 Base Rent',
            on
              ? money(c.commercial)
              : money(
                  E
                    ? E.rent.reduce(function (t, v) {
                        return t + v;
                      }, 0)
                    : 0
                ),
            on ? 'after free rent' : 'if switched on'
          ],
          [
            'Year 1 Recoveries',
            on
              ? money(c.recovery)
              : money(
                  E
                    ? E.rec.reduce(function (t, v) {
                        return t + v;
                      }, 0)
                    : 0
                ),
            ''
          ],
          ['Leasing Costs in the Hold (TI and commissions)', money(cost), 'below NOI, in cash flow', 'tot']
        ]) +
        (exp
          ? '<div class="ae-panel"><div class="ae-ph"><i>E</i>Expirations by Year</div><table class="ae-grid"><thead><tr><th>Expires In</th><th>Area (SF)</th><th>% of Occupied</th></tr></thead><tbody>' +
            exp +
            '</tbody></table></div>'
          : '');
    }
    var issues = safe(function () {
      return a.length ? bkLeaseEval(s, 1, null, false).issues : [];
    }, []).filter(function (x) {
      return x.level !== 'info';
    });
    var warn = issues.length
      ? '<div class="ae-panel"><div class="ae-ph"><i>!</i>Check These</div><div class="ae-form">' +
        issues
          .map(function (x) {
            return (
              '<div class="note">' +
              esc(((a[x.t] && (a[x.t].tenant || a[x.t].suite)) || 'Tenant ' + (x.t + 1)) + ': ' + x.msg) +
              '</div>'
            );
          })
          .join('') +
        '</div></div>'
      : '';
    return head + grid + tl + warn + detail + mkt + sum;
  }
  /* ---------- INVESTMENT ---------- */
  function pAcq(s) {
    var p = num(s.purchasePrice),
      cl = p * num(s.closingCostsPct),
      af = p * num(s.acqFeePct),
      pre = isDev(s) ? num(s.predevCarry) : 0;
    return (
      form(isDev(s) ? 'Land and Acquisition' : 'Acquisition', '$', [
        R(isDev(s) ? 'Land Price' : 'Purchase Price', inp('purchasePrice', 'num', { s: s }), '$'),
        R('Closing / Diligence Costs', inp('closingCostsPct', 'pct', { s: s }), '% of price'),
        R('Acquisition Fee to Sponsor', inp('acqFeePct', 'pct', { s: s }), '% of price'),
        isDev(s)
          ? R(
              'Predevelopment Carry',
              inp('predevCarry', 'num', { s: s }),
              '$ (taxes, insurance, security to start of construction)'
            )
          : NOTE(''),
        R('Closing / Diligence', ro(money(cl))),
        R('Acquisition Fee', ro(money(af))),
        R(
          'Total Acquisition Basis',
          ro(money(p + cl + af + pre)),
          isDev(s) ? 'land + costs + carry, before construction' : 'price + costs + fee'
        ),
        isDev(s)
          ? null
          : R(
              'Asking Price',
              inp('askingPrice', 'num', { s: s, def: (s._omFacts && s._omFacts.askingPrice) || undefined }),
              "$ (the listing; the OM's when imported)"
            ),
        isDev(s)
          ? null
          : R(
              'Listing Cap Rate',
              inp('listingCap', 'pct', {
                s: s,
                def: (s._omFacts && s._omFacts.capPrinted && s._omFacts.capPrinted.cur) || undefined
              }),
              '% as the broker prints it'
            )
      ]) +
      (isDev(s) || typeof window.bkPriceCaps !== 'function'
        ? ''
        : summaryTable(
            'Price and Cap Rates',
            window.bkPriceCapRows(window.bkPriceCaps(s), {
              money: function (v) {
                return money(v);
              },
              pct: function (v) {
                return pct(v, 2);
              }
            })
          ))
    );
  }
  window.bkEdBool = function (path, raw) {
    var s = bkLoad();
    setPath(s, path, raw === 'true');
    bkSave(s);
    showSheet(cur());
  };
  function pFin(s) {
    var d = isDev(s),
      out = '';
    if (!d) {
      var db =
          safe(function () {
            return bkDebt();
          }, null) || {},
        off = s.debtEnabled === false;
      out +=
        form('Acquisition Loan', 'D', [
          R(
            'Debt',
            '<select class="ae-sel" onchange="bkEdBool(\'debtEnabled\',this.value)"><option value="true"' +
              (off ? '' : ' selected') +
              '>On</option><option value="false"' +
              (off ? ' selected' : '') +
              '>Off (unlevered)</option></select>'
          ),
          R('Maximum Loan to Value', inp('acqLTV', 'pct', { s: s }), '%'),
          R(
            'Value for the LTV Test',
            sel(
              'cvLtvBasis',
              [
                ['price', 'Purchase price'],
                ['value', 'Year-1 NOI / exit cap'],
                ['lesser', 'The lesser of the two']
              ],
              {
                s: s,
                def: safe(function () {
                  return bkConventions(s).cvLtvBasis;
                }, 'price')
              }
            )
          ),
          R('Maximum Loan to Cost', inp('acqLTC', 'pct', { s: s }), '%'),
          R('Lender Minimum DSCR', inp('acqDSCR', 'num', { s: s }), 'x'),
          R('Minimum Debt Yield', inp('acqDebtYield', 'pct', { s: s }), '% (0 = not tested)'),
          R('Interest Rate', inp('acqRate', 'pct', { s: s }), '% fixed'),
          R('Amortization', inp('acqAmort', 'int', { s: s }), 'years'),
          R('Interest-Only Period', inp('acqIO', 'int', { s: s }), 'years'),
          R('Origination Fee', inp('acqOrigFee', 'pct', { s: s }), '% of loan'),
          R(
            'Lender Tests Use',
            sel(
              'lenderNoiBasis',
              [
                ['', 'Before reserves'],
                ['after', 'After reserves']
              ],
              { s: s, def: '' }
            ),
            'lender DSCR, and LTV on value'
          )
        ]) +
        summaryTable('Loan Result', [
          ['Loan', off ? 'none' : money(db.loan), off ? '' : 'binding: ' + esc(bkBindingName(db.binding) || '-')],
          ['Loan to Value', off ? '-' : pct(db.ltv, 1), ''],
          ['Loan to Cost', off ? '-' : pct(db.ltc, 1), ''],
          ['Lender DSCR, Going-In', off ? '-' : x2(db.dscr), bkDscrBasis('lender', s)],
          ['Equity Required', money(db.equity), '', 'tot']
        ]);
    } else {
      var f =
        safe(function () {
          return bkDevFundingV10();
        }, null) || {};
      out +=
        form('Construction Loan', 'C', [
          R('Maximum Loan to Cost', inp('conLTC', 'pct', { s: s }), '%'),
          R('Maximum Loan to Stabilized Value', inp('conLTV', 'pct', { s: s }), '%'),
          R('Interest Rate', inp('conRate', 'pct', { s: s }), '% (index plus spread)'),
          R('Origination Fee', inp('conOrigFee', 'pct', { s: s }), '% of commitment'),
          R('Rate Cap Cost', inp('conCapCost', 'pct', { s: s }), '% of commitment'),
          R('Average Utilization (sizing estimate)', inp('conUtil', 'pct', { s: s }), '%'),
          R('Lender Legal and Reports', inp('lenderLegal', 'num', { s: s }), '$'),
          NOTE(
            'Fixed facility terms. Leave all four blank to size the loan from loan to cost and value, as above. With a fixed amount, that amount is the loan principal (and the origination fee is charged on it); the ceiling caps the balance including capitalized interest; interest above the ceiling is paid by equity.'
          ),
          R(
            'Fixed Facility Amount',
            inp('conFixedAmt', 'num', { s: s, blank: 'null' }),
            '$ loan principal (blank = sized by loan to cost)'
          ),
          R(
            'Balance Ceiling',
            inp('conCeiling', 'num', { s: s, blank: 'null' }),
            '$ principal plus capitalized interest (blank = the facility amount)'
          ),
          R(
            'Equity Funds First',
            inp('conEquityFirst', 'num', { s: s, blank: 'null' }),
            '$ spent before the first loan draw (blank = the equity the sizing implies)'
          ),
          R(
            'Unused Commitment Fee',
            inp('conUnusedFeePct', 'pct', { s: s, blank: 'null' }),
            '% a year on the undrawn principal, until stabilization'
          )
        ]) +
        form('Permanent Loan and Refinance', 'P', [
          R(
            'At Stabilization',
            sel(
              'refiAtStab',
              [
                ['1', 'Refinance into a permanent loan'],
                ['0', 'Hold the construction loan to sale']
              ],
              { s: s, def: String(num(s.refiAtStab)) }
            )
          ),
          R('Maximum Loan to Value', inp('permLTV', 'pct', { s: s }), '%'),
          R('Lender Minimum DSCR', inp('permDSCR', 'num', { s: s }), 'x'),
          R('Minimum Debt Yield', inp('permDebtYield', 'pct', { s: s }), '%'),
          R('Interest Rate', inp('permRate', 'pct', { s: s }), '%'),
          R('Amortization', inp('permAmort', 'int', { s: s }), 'years'),
          R('Interest-Only Period', inp('permIO', 'int', { s: s }), 'years'),
          R('Financing Fee', inp('permOrigFee', 'pct', { s: s }), '%'),
          R('Valuation Cap Rate', inp('refiCapRate', 'pct', { s: s }), '% on forward NOI at refinance')
        ]) +
        summaryTable('Construction Loan Result', [
          ['Commitment', money(f.commit), ''],
          ['Total Project Cost (levered)', money(f.levered), ''],
          [bkCapName('closingEquity', true), money(f.equityTotal), 'equity in Sources & Uses', 'tot']
        ]);
    }
    return out;
  }
  function pDev(s) {
    if (!isDev(s))
      return '<div class="ae-panel"><div class="ae-ph"><i>D</i>Development</div><div class="ae-form"><div class="note">This is an acquisition. Change the Deal Type on Property &gt; Description to Development to model a budget, schedule and construction financing.</div></div></div>';
    return (
      form('Budget and Schedule', 'D', [
        R(
          'Budget Mode',
          sel(
            'devBudgetMode',
            [
              ['SOURCE', 'Calibrate to the source construction total'],
              ['PARAMETRIC', 'Build up from the cost ladder'],
              ['PSF', '$ per SF by category (Investment > Budget)'],
              ['LINES', 'Line items in dollars (Investment > Budget)']
            ],
            { s: s, def: 'SOURCE' }
          )
        ),
        R('Source Construction Budget', inp('sourceConstruction', 'num', { s: s }), '$ hard and soft'),
        R(
          'Pre-Development Period',
          safe(function () {
            return window.bkDevGanttOn(s);
          }, false)
            ? ro(String(num(s.predevMonths)))
            : inp('predevMonths', 'int', { s: s }),
          safe(function () {
            return window.bkDevGanttOn(s);
          }, false)
            ? 'months (from the task schedule on Dev Schedule)'
            : 'months'
        ),
        R(
          'Construction Period',
          safe(function () {
            return window.bkDevGanttOn(s);
          }, false)
            ? ro(String(num(s.constructionMonths)))
            : inp('constructionMonths', 'int', { s: s }),
          safe(function () {
            return window.bkDevGanttOn(s);
          }, false)
            ? 'months (from the task schedule on Dev Schedule)'
            : 'months'
        ),
        R(
          'Lease-Up Period',
          safe(function () {
            return window.bkDevUnitOn(s);
          }, false)
            ? ro(String(num(s.leaseupMonths)))
            : inp('leaseupMonths', 'int', { s: s }),
          safe(function () {
            return window.bkDevUnitOn(s);
          }, false)
            ? 'months (from the unit schedule on Dev Lease-Up)'
            : 'months'
        ),
        R('Pre-Leased at Completion', inp('preleasedPct', 'pct', { s: s }), '%'),
        R('Hard Cost Contingency', inp('hardContPct', 'pct', { s: s }), '%'),
        R('Soft Cost Contingency', inp('softContPct', 'pct', { s: s }), '%')
      ]) +
      '<div class="ae-row">' +
      btn('Cost ladder and budget', "showSheet('Development')", true) +
      btn('Schedule', "showSheet('Dev Schedule')") +
      btn('Draws', "showSheet('Dev Draws')") +
      '</div>'
    );
  }
  /* ---------- DEVELOPMENT BUDGET: $ per SF by category, or line items in dollars ---------- */
  var BMODES = [
    ['SOURCE', 'One construction total (hard and soft together)'],
    ['PARAMETRIC', 'Trade cost ladder ($ per GSF by trade)'],
    ['PSF', '$ per SF by category'],
    ['LINES', 'Line items in dollars']
  ];
  function bcls() {
    return (
      window.BK_BUDGET_CLASSES || [
        ['hard', 'Hard cost'],
        ['cont', 'Contingency'],
        ['soft', 'Soft cost'],
        ['ffe', 'FF&E']
      ]
    );
  }
  function brates() {
    return window.BK_RATE_PRESETS || [['Moderately Steep (7)', 7]];
  }
  window.bkEdBud = function (i, field, raw) {
    var s = bkLoad(),
      a = Array.isArray(s.budgetLines) ? s.budgetLines.slice() : [],
      l = a[i];
    if (!l) return;
    l = a[i] = Object.assign({}, l);
    if (field === 'amount' || field === 'start' || field === 'len' || field === 'rate') {
      var tx = String(raw == null ? '' : raw)
        .trim()
        .replace(/[$,\s]/g, '');
      if (tx === '') l[field] = field === 'amount' ? 0 : '';
      else {
        var v = Number(tx);
        if (
          !isFinite(v) ||
          v < 0 ||
          ((field === 'start' || field === 'len') && v < 1) ||
          (field === 'rate' && (v < 1 || v > 20))
        ) {
          showSheet(cur());
          return;
        }
        l[field] = field === 'start' || field === 'len' ? Math.round(v) : v;
      }
    } else l[field] = raw;
    s.budgetLines = a;
    bkSave(s);
    showSheet(cur());
  };
  window.bkEdBudAdd = function (n, cls) {
    var s = bkLoad(),
      a = Array.isArray(s.budgetLines) ? s.budgetLines.slice() : [],
      k = Math.floor(Number(n));
    if (!(k >= 1)) k = 1;
    if (k > 200) k = 200;
    for (var i = 0; i < k; i++)
      a.push({
        id: 'b' + Date.now().toString(36) + (a.length + 1),
        cls: cls || 'hard',
        name: '',
        amount: 0,
        start: '',
        len: '',
        method: '',
        rate: ''
      });
    s.budgetLines = a;
    bkSave(s);
    showSheet(cur());
  };
  window.bkEdBudDel = function (i) {
    var s = bkLoad();
    if (!Array.isArray(s.budgetLines)) return;
    s.budgetLines = s.budgetLines.slice();
    s.budgetLines.splice(i, 1);
    bkSave(s);
    showSheet(cur());
  };
  /* one-time conversion: the dollars the budget has today (the cost ladder or the one total), line by line, so nothing is retyped and the totals do not move */
  window.bkEdBudCopy = function () {
    var s = bkLoad(),
      had =
        Array.isArray(s.budgetLines) &&
        s.budgetLines.some(function (l) {
          return num(l && l.amount) > 0;
        });
    if (had && !window.confirm('Replace the line items already entered with the current budget, line by line?')) return;
    var x = bkDevV09(),
      out = [],
      add = function (c, nm, amt) {
        if (num(amt) > 0.5)
          out.push({
            id: 'c' + (out.length + 1),
            cls: c,
            name: nm,
            amount: num(amt),
            start: '',
            len: '',
            method: '',
            rate: ''
          });
      },
      hl = x.hardLadder,
      sl = x.softLadder;
    if (!hl || !sl || String(s.devBudgetMode || '').toUpperCase() === 'LINES') return;
    hl.lines.forEach(function (l) {
      add('hard', l.name, l.total);
    });
    add('hard', 'General conditions', hl.gc);
    add('hard', 'Contractor fee', hl.contractorFee);
    add('hard', 'Payment and performance bonds', hl.riskBonds);
    add('cont', 'Hard cost contingency', hl.contingency);
    sl.lines.forEach(function (l) {
      add(/FF&E/i.test(l.name) ? 'ffe' : 'soft', l.name, l.total);
    });
    add('soft', 'Development fee', sl.devFee);
    add('soft', 'Soft cost contingency', sl.contingency);
    s.budgetLines = out;
    s.devBudgetMode = 'LINES';
    bkSave(s);
    showSheet(cur());
  };
  /* cash by month as stacked bars (one color per cost class); also drawn on the Dev Schedule page */
  var BCOL = window.BK_CLASS_COLORS || { hard: '#2f6db5', cont: '#e08a2c', soft: '#2a9d8f', ffe: '#7b5ea7' };
  window.bkBudgetSpendSvg = function (plan, o) {
    o = o || {};
    if (!plan || !plan.rows || !plan.rows.length) return '';
    var byCls = { hard: {}, cont: {}, soft: {}, ffe: {} },
      last = 0;
    plan.rows.forEach(function (r) {
      Object.keys(r.monthly).forEach(function (m) {
        byCls[r.cls][m] = (byCls[r.cls][m] || 0) + r.monthly[m];
        last = Math.max(last, Number(m));
      });
    });
    var N = Math.max(last, o.months || 0, 6),
      mx = 0,
      tot = {};
    for (var m = 1; m <= N; m++) {
      var v = 0;
      ['hard', 'cont', 'soft', 'ffe'].forEach(function (c) {
        v += byCls[c][m] || 0;
      });
      tot[m] = v;
      mx = Math.max(mx, v);
    }
    if (!(mx > 0)) return '';
    var W = o.W || 760,
      H = 150,
      L = 8,
      R = 8,
      T = 16,
      B = 22,
      pw = (W - L - R) / N,
      bw = Math.max(2, pw * 0.72),
      all = 0;
    for (var q = 1; q <= N; q++) all += tot[q];
    var g =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' +
      W +
      ' ' +
      H +
      '" width="100%" role="img" aria-label="Development cash spent by month" style="display:block;max-width:100%;height:auto;font-family:inherit">';
    g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + (H - B) + '" y2="' + (H - B) + '" stroke="#b9bfca"/>';
    for (var k = 1; k <= N; k++) {
      var x0 = L + (k - 1) * pw + (pw - bw) / 2,
        y = H - B,
        tip = 'Month ' + k + ': ' + money(tot[k]);
      ['hard', 'cont', 'soft', 'ffe'].forEach(function (c) {
        var v2 = byCls[c][k] || 0;
        if (!(v2 > 0)) return;
        var h = (v2 / mx) * (H - B - T);
        y -= h;
        g +=
          '<rect x="' +
          x0.toFixed(1) +
          '" y="' +
          y.toFixed(1) +
          '" width="' +
          bw.toFixed(1) +
          '" height="' +
          h.toFixed(1) +
          '" fill="' +
          BCOL[c] +
          '"><title>' +
          esc(tip + ' (' + c + ' ' + money(v2) + ')') +
          '</title></rect>';
      });
      if (N <= 36 || k % 6 === 1 || k === N)
        g +=
          '<text x="' +
          (x0 + bw / 2).toFixed(1) +
          '" y="' +
          (H - 8) +
          '" text-anchor="middle" font-size="10" fill="#6b7a89">' +
          k +
          '</text>';
    }
    g +=
      '<text x="' +
      L +
      '" y="11" font-size="10" fill="#6b7a89">Peak month ' +
      esc(money(mx)) +
      ' · total ' +
      esc(money(all)) +
      '</text></svg>';
    return g;
  };
  function pBudget(s) {
    if (!isDev(s))
      return '<div class="ae-panel"><div class="ae-ph"><i>B</i>Budget</div><div class="ae-form"><div class="note">This is an acquisition. Change the Deal Type on Property &gt; Description to Development to model a budget.</div></div></div>';
    var mode = String(s.devBudgetMode || 'SOURCE').toUpperCase(),
      x = safe(function () {
        return bkDevV09();
      }, null),
      gsf = num(s.gsf),
      units = num(s.units),
      out = '';
    var modeNote = {
      SOURCE: 'One hard-plus-soft number, spread over the standard cost split. Enter it on Investment > Development.',
      PARAMETRIC: 'The trade-by-trade $ per GSF ladder. Enter the rates on the Development sheet.',
      PSF: 'A rate per square foot for hard and soft cost, a percentage for contingency and a rate per unit for FF&E. Nothing is assumed: leave a box empty and it is zero.',
      LINES:
        'Every cost line in dollars, each with its own start month, length and curve. A line with no start or length follows the schedule: hard cost and contingency the construction window (so they move with the Gantt), soft cost from month 1 to completion, FF&E the last three construction months.'
    };
    out += form('Budget Method', 'B', [
      R('How the budget is entered', sel('devBudgetMode', BMODES, { s: s, def: 'SOURCE' })),
      NOTE(modeNote[mode] || '')
    ]);
    if (mode === 'PSF')
      out += form('Cost per SF by Category', '$', [
        R(
          'Hard cost',
          inp('hardPsf', 'num', { s: s }),
          '$ per GSF' +
            (gsf ? ' (' + money(gsf * num(s.hardPsf)) + ' on ' + Math.round(gsf).toLocaleString('en-US') + ' GSF)' : '')
        ),
        R('Hard cost contingency', inp('hardContPct', 'pct', { s: s }), '% of hard cost'),
        R(
          'Soft cost',
          inp('softPsf', 'num', { s: s }),
          '$ per GSF' + (gsf ? ' (' + money(gsf * num(s.softPsf)) + ')' : '')
        ),
        R(
          'FF&E',
          inp('ffePerUnit', 'num', { s: s }),
          '$ per unit' + (units ? ' (' + money(units * num(s.ffePerUnit)) + ' on ' + units + ' units)' : '')
        ),
        !gsf
          ? NOTE('Enter the gross building area on Property > Area Measures: the $ per GSF rates multiply it.')
          : null
      ]);
    var plan =
      x && x.budgetRows && x.budgetRows.length
        ? safe(function () {
            return window.bkDevBudgetPlan(x, s);
          }, null)
        : null;
    if (mode === 'LINES') {
      var a = Array.isArray(s.budgetLines) ? s.budgetLines : [],
        byIdx = {};
      if (plan)
        plan.rows.forEach(function (r) {
          byIdx[r.idx] = r;
        });
      var gOn = safe(function () {
          return window.bkDevGanttOn(s);
        }, false),
        gTasks =
          gOn && x
            ? safe(function () {
                return window.bkDevGanttSchedule(s, x).tasks;
              }, [])
            : [],
        tiedN = plan
          ? plan.rows.filter(function (r) {
              return r.fromTask;
            }).length
          : 0,
        freeN = plan ? plan.rows.length - tiedN : 0;
      var clsOpts = function (v) {
        return bcls()
          .map(function (c) {
            return '<option value="' + c[0] + '"' + (v === c[0] ? ' selected' : '') + '>' + esc(c[1]) + '</option>';
          })
          .join('');
      };
      var rows = a
        .map(function (l, i) {
          var r = byIdx[i],
            amt = num(l.amount),
            tied = !!(r && r.fromTask),
            cell = function (f, v, ph, w, dis) {
              return (
                '<input type="text" class="ae-in num"' +
                (dis ? ' disabled title="From the Gantt task: change the task on Dev Schedule"' : '') +
                ' style="width:' +
                (w || 70) +
                'px' +
                (dis ? ';opacity:.6' : '') +
                '" value="' +
                esc(
                  v === '' || v == null
                    ? ''
                    : f === 'amount'
                      ? num(v)
                        ? (Math.round(num(v) * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })
                        : ''
                      : v
                ) +
                '" placeholder="' +
                esc(ph || '') +
                '" autocomplete="off" onchange="bkEdBud(' +
                i +
                ",'" +
                f +
                '\',this.value)">'
              );
            };
          return (
            '<tr><td class="c ro">' +
            (i + 1) +
            '</td><td><select class="ae-sel bud-l" onchange="bkEdBud(' +
            i +
            ",'cls',this.value)\">" +
            clsOpts(l.cls || 'hard') +
            '</select></td><td><input type="text" class="ae-in bud-l" style="width:100%;min-width:150px" value="' +
            esc(l.name || '') +
            '" placeholder="e.g. Site work and foundations" autocomplete="off" onchange="bkEdBud(' +
            i +
            ",'name',this.value)\"></td><td>" +
            cell('amount', l.amount, '0', 100) +
            '</td><td class="c r ro">' +
            (gsf && amt ? money(amt / gsf, 2) : '') +
            '</td>' +
            '<td><select class="ae-sel bud-l" style="min-width:150px" title="A line tied to a Gantt task sits where the task sits, so moving the task moves the cash" onchange="bkEdBud(' +
            i +
            ',\'task\',this.value)"><option value="">' +
            (gOn ? 'Follows the phase' : 'Follows the phase (task schedule off)') +
            '</option>' +
            gTasks
              .map(function (k, j) {
                return k.summary
                  ? ''
                  : '<option value="' +
                      esc(k.id) +
                      '"' +
                      (l.task === k.id ? ' selected' : '') +
                      '>' +
                      (j + 1) +
                      '. ' +
                      esc(k.name) +
                      '</option>';
              })
              .join('') +
            (l.task &&
            !gTasks.some(function (k) {
              return !k.summary && k.id === l.task;
            })
              ? '<option value="' + esc(l.task) + '" selected>(task not on the schedule)</option>'
              : '') +
            '</select></td>' +
            '<td>' +
            cell('start', l.start, r ? String(r.start) : 'auto', 56, tied) +
            '</td><td>' +
            cell('len', l.len, r ? String(r.len) : 'auto', 56, tied) +
            '</td>' +
            '<td><select title="Grey = follows the deal\'s hard or soft cost curve" class="ae-sel bud-l" style="' +
            (l.method ? '' : 'color:#8a97a6;') +
            '" onchange="bkEdBud(' +
            i +
            ',\'method\',this.value)"><option value="">' +
            (r ? esc(r.method) : 'Default') +
            '</option><option' +
            (l.method === 'S-Curve' ? ' selected' : '') +
            '>S-Curve</option><option' +
            (l.method === 'Straight-Line' ? ' selected' : '') +
            '>Straight-Line</option></select></td>' +
            '<td><select title="Grey = the deal\'s steepness (Development sheet)" class="ae-sel bud-l" style="' +
            (l.rate !== '' && l.rate != null ? '' : 'color:#8a97a6;') +
            '" onchange="bkEdBud(' +
            i +
            ',\'rate\',this.value)"><option value="">' +
            (r ? 'Deal (' + r.rate + ')' : 'Deal') +
            '</option>' +
            brates()
              .map(function (p) {
                return (
                  '<option value="' +
                  p[1] +
                  '"' +
                  (num(l.rate) === p[1] ? ' selected' : '') +
                  '>' +
                  esc(p[0]) +
                  '</option>'
                );
              })
              .join('') +
            '</select></td>' +
            '<td class="c r ro">' +
            (r ? r.end : '') +
            '</td><td class="c r">' +
            btn('Remove', 'bkEdBudDel(' + i + ')') +
            '</td></tr>'
          );
        })
        .join('');
      out +=
        '<div class="ae-panel"><div class="ae-ph"><i>L</i>Line Items</div><table class="ae-grid"><thead><tr><th class="grp" colspan="5">Cost</th><th class="grp" colspan="6">Timing (months from the start of the project)</th><th></th></tr><tr><th>#</th><th>Class</th><th>Item</th><th>Amount ($)</th><th>$ / GSF</th><th>Gantt task</th><th>Start</th><th>Months</th><th>Curve</th><th>Steepness</th><th>Ends</th><th></th></tr></thead><tbody>' +
        (rows ||
          '<tr><td class="c ro" colspan="12">No line items yet. Add them below, or copy the current budget into lines.</td></tr>') +
        '</tbody></table>' +
        (plan
          ? '<div class="ae-row" style="flex-wrap:wrap;gap:8px;align-items:center"><span style="font-size:11px"><b>' +
            tiedN +
            ' of ' +
            plan.rows.length +
            ' lines follow a Gantt task.</b>' +
            (freeN
              ? ' A tied line sits where its task sits, so changing the task (start, duration, what it follows) on Dev Schedule moves the cash.'
              : ' Change a task on Dev Schedule and its cash moves with it.') +
            '</span>' +
            (freeN
              ? btn('Make every line a Gantt task', 'bkDevBudgetToTasks({wbs:true});showSheet(cur())', true)
              : '') +
            (tiedN ? btn('Untie all', 'bkDevBudgetUntie()') : '') +
            btn('Open the Gantt', "showSheet('Dev Schedule')") +
            '</div>'
          : '') +
        '<div class="ae-row" style="flex-wrap:wrap;gap:8px;align-items:center"><label style="font-size:11px">Add <input type="number" id="ae-bud-n" min="1" max="200" step="1" value="1" style="width:64px;text-align:right"> <select class="ae-sel" id="ae-bud-c" style="width:auto">' +
        clsOpts('hard') +
        '</select> line(s)</label>' +
        btn(
          'Add',
          "bkEdBudAdd(document.getElementById('ae-bud-n').value,document.getElementById('ae-bud-c').value)",
          true
        ) +
        '</div></div>';
    }
    if (mode === 'SOURCE' || mode === 'PARAMETRIC')
      out +=
        '<div class="ae-row">' +
        btn('Copy the current budget into line items', 'bkEdBudCopy()', true) +
        '<span class="ae-unit">Every dollar is kept, line by line; the cash timing then follows each line\'s window, so interest can differ slightly.</span></div>';
    /* totals, and the tie to the figures the rest of the app reads */
    if (x && x.budgetRows && x.budgetRows.length) {
      var sum = function (c) {
          return x.budgetRows
            .filter(function (r) {
              return r.cls === c;
            })
            .reduce(function (t, r) {
              return t + r.amount;
            }, 0);
        },
        tot = sum('hard') + sum('cont') + sum('soft') + sum('ffe'),
        engine = num(x.hard) + num(x.soft),
        ok = Math.abs(tot - engine) < 1;
      out += summaryTable('Budget Totals', [
        ['Hard cost', money(sum('hard')), gsf ? money(sum('hard') / gsf, 2) + ' / GSF' : ''],
        [
          'Contingency',
          money(sum('cont')),
          sum('hard') ? ((sum('cont') / sum('hard')) * 100).toFixed(1) + '% of hard cost' : ''
        ],
        ['Soft cost', money(sum('soft')), gsf ? money(sum('soft') / gsf, 2) + ' / GSF' : ''],
        ['FF&E', money(sum('ffe')), units ? money(sum('ffe') / units) + ' / unit' : ''],
        [
          'Total hard and soft cost',
          money(tot),
          (gsf ? money(tot / gsf, 2) + ' / GSF' : '') +
            (ok ? ' · ties to the funding engine' : ' · DOES NOT TIE to the engine (' + money(engine) + ')'),
          'tot'
        ]
      ]);
      if (plan) {
        var svg = window.bkBudgetSpendSvg(plan, { months: num(x.co) });
        var warn = [];
        plan.rows.forEach(function (r) {
          if (r.end > num(x.hold))
            warn.push(
              r.name +
                ' runs to month ' +
                r.end +
                ', after the sale (month ' +
                x.hold +
                '): the rest is charged in the sale month.'
            );
          else if (r.end > num(x.co) && (r.cls === 'hard' || r.cls === 'cont'))
            warn.push(
              r.name + ' ends in month ' + r.end + ', after the certificate of occupancy (month ' + x.co + ').'
            );
        });
        out +=
          '<div class="ae-panel"><div class="ae-ph"><i>$</i>Cash Spent by Month</div><div style="padding:10px 14px">' +
          svg +
          '<div style="font-size:11px;margin-top:6px;opacity:.85"><span style="color:' +
          BCOL.hard +
          '">&#9632;</span> Hard cost &nbsp; <span style="color:' +
          BCOL.cont +
          '">&#9632;</span> Contingency &nbsp; <span style="color:' +
          BCOL.soft +
          '">&#9632;</span> Soft cost &nbsp; <span style="color:' +
          BCOL.ffe +
          '">&#9632;</span> FF&amp;E &nbsp;&middot;&nbsp; the same monthly cash the draw schedule funds</div>' +
          (warn.length
            ? '<div class="note" style="margin-top:8px">' + warn.slice(0, 5).map(esc).join('<br>') + '</div>'
            : '') +
          '</div></div>';
      }
    }
    out +=
      '<div class="ae-row">' +
      btn('Schedule (Gantt)', "showSheet('Dev Schedule')", true) +
      btn('Draws', "showSheet('Dev Draws')") +
      btn('Sources & Uses', "showSheet('Sources & Uses')") +
      '</div>';
    return out;
  }
  /* ---------- CONTINGENCY AND INITIAL RESERVES (development) ---------- */
  function listSet(key, i, field, raw, numeric) {
    var s = bkLoad(),
      a = s.contingency && s.contingency[key];
    if (key === 'initReserves') a = s.initReserves;
    if (!a || !a[i]) return;
    if (numeric) {
      var v = parse('num', raw);
      if (v === undefined) {
        showSheet(cur());
        return;
      }
      a[i][field] = v;
    } else a[i][field] = raw;
    bkSave(s);
    showSheet(cur());
  }
  window.bkEdCont = function (key, i, field, raw) {
    listSet(key, i, field, raw, field === 'amount');
  };
  window.bkEdContAdd = function (key) {
    var s = bkLoad();
    s.contingency = s.contingency || {};
    s.contingency[key] = Array.isArray(s.contingency[key]) ? s.contingency[key] : [];
    var c = safe(function () {
      return bkParseDealDate(s.closing, '2027-01-01');
    }, new Date());
    s.contingency[key].push(
      key === 'changeOrders'
        ? { name: '', month: c.getFullYear() + '-' + String(c.getMonth() + 1).padStart(2, '0'), amount: 0 }
        : { name: '', amount: 0 }
    );
    bkSave(s);
    showSheet(cur());
  };
  window.bkEdContDel = function (key, i) {
    var s = bkLoad();
    if (!s.contingency || !Array.isArray(s.contingency[key])) return;
    s.contingency[key].splice(i, 1);
    bkSave(s);
    showSheet(cur());
  };
  window.bkEdContSet = function (field, raw) {
    var s = bkLoad();
    s.contingency = s.contingency || {};
    if (field === 'forecastMore') {
      var v = parse('num', raw);
      if (v === undefined) {
        showSheet(cur());
        return;
      }
      s.contingency.forecastMore = v;
    } else s.contingency[field] = raw;
    bkSave(s);
    showSheet(cur());
  };
  window.bkEdRes = function (i, field, raw) {
    listSet('initReserves', i, field, raw, field === 'amount');
  };
  window.bkEdResAdd = function () {
    var s = bkLoad();
    s.initReserves = Array.isArray(s.initReserves) ? s.initReserves : [];
    s.initReserves.push({ name: '', amount: 0, at: 'close', use: 'held' });
    bkSave(s);
    showSheet(cur());
  };
  window.bkEdResDel = function (i) {
    var s = bkLoad();
    if (!Array.isArray(s.initReserves)) return;
    s.initReserves.splice(i, 1);
    if (!s.initReserves.length) delete s.initReserves;
    bkSave(s);
    showSheet(cur());
  };
  function listTable(title, ic, key, cols, rows, addLabel, note) {
    return (
      '<div class="ae-panel"><div class="ae-ph"><i>' +
      ic +
      '</i>' +
      esc(title) +
      '</div><table class="ae-grid"><thead><tr>' +
      cols
        .map(function (c) {
          return '<th>' + esc(c) + '</th>';
        })
        .join('') +
      '<th></th></tr></thead><tbody>' +
      (rows || '<tr><td class="c ro" colspan="' + (cols.length + 1) + '">None.</td></tr>') +
      '</tbody></table><div class="ae-row">' +
      btn(addLabel, key === 'initReserves' ? 'bkEdResAdd()' : "bkEdContAdd('" + key + "')") +
      '</div>' +
      (note ? '<div class="ae-form"><div class="note">' + note + '</div></div>' : '') +
      '</div>'
    );
  }
  function pContingency(s) {
    if (!isDev(s)) return pDev(s);
    var x =
        safe(function () {
          return bkDevV09();
        }, null) || {},
      st = x.contReg,
      base = x.hardLadder ? (st ? st.original : x.hardLadder.contingency) : 0,
      c = s.contingency || {},
      al = Array.isArray(c.allocations) ? c.allocations : [],
      co = Array.isArray(c.changeOrders) ? c.changeOrders : [];
    var tin = function (key, i, f, v, ph, cls) {
      return (
        '<input type="text" class="' +
        (cls || '') +
        '" id="ae-ct-' +
        key +
        '-' +
        f +
        '-' +
        i +
        '" value="' +
        esc(cls ? fmtIn(v, 'num') : v || '') +
        '"' +
        (ph ? ' placeholder="' + esc(ph) + '"' : '') +
        ' autocomplete="off" onchange="bkEdCont(\'' +
        key +
        "'," +
        i +
        ",'" +
        f +
        '\',this.value)">'
      );
    };
    var dl = function (key, i) {
      return (
        '<td class="c"><button type="button" class="ae-x" onclick="bkEdContDel(\'' +
        key +
        "'," +
        i +
        ')">&times;</button></td>'
      );
    };
    var sum = summaryTable('Contingency', [
      [
        'Original Hard-Cost Contingency',
        money(base),
        st ? '' : 'in the budget; spent in full unless a register is kept'
      ],
      ['Allocated to Trades', st ? money(st.allocated) : '-', ''],
      ['Unallocated', st ? money(st.unallocated) : '-', ''],
      ['Change Orders (used)', st ? money(st.used) : '-', ''],
      ['Remaining', st ? money(st.remaining) : '-', ''],
      ['Further Use Expected', st ? money(st.more) : '-', ''],
      ['Forecast at Completion', st ? money(st.forecast) : '-', 'used + expected', 'tot'],
      ['Forecast Remaining', st ? money(st.forecastRemaining) : '-', st && st.forecastRemaining < 0 ? 'overrun' : ''],
      ['Added to Hard Cost (overrun)', st ? money(st.overrun) : '-', 'follows the hard-cost draw curve'],
      [
        'Taken out of Cost (saved)',
        st ? money(st.saved) : '-',
        st && st.release === 'saved' ? '' : 'only when unused contingency is released'
      ]
    ]);
    var ctl = form('Contingency Treatment', 'K', [
      R(
        'Further Use Expected',
        '<input type="text" class="ae-in num" id="ae-ct-more" value="' +
          esc(fmtIn(c.forecastMore, 'num')) +
          '" autocomplete="off" onchange="bkEdContSet(\'forecastMore\',this.value)">',
        '$ not yet a change order'
      ),
      R(
        'Unused Contingency',
        '<select class="ae-sel" onchange="bkEdContSet(\'release\',this.value)"><option value="spent"' +
          (c.release === 'saved' ? '' : ' selected') +
          '>Is spent (stays in cost)</option><option value="saved"' +
          (c.release === 'saved' ? ' selected' : '') +
          '>Is saved (comes out of cost)</option></select>'
      ),
      NOTE(
        'Change orders draw the contingency down; use beyond the original is added to hard cost. The original contingency is set on Cost Ladder (hard contingency %).'
      )
    ]);
    var t1 = listTable(
      'Allocation of Contingency to Trades',
      'A',
      'allocations',
      ['Trade or purpose', 'Amount'],
      al
        .map(function (r, i) {
          return (
            '<tr><td>' +
            tin('allocations', i, 'name', r.name, 'e.g. Podium') +
            '</td><td>' +
            tin('allocations', i, 'amount', r.amount, '', 'num') +
            '</td>' +
            dl('allocations', i) +
            '</tr>'
          );
        })
        .join(''),
      'Add an allocation'
    );
    var t2 = listTable(
      'Change Orders',
      'C',
      'changeOrders',
      ['Description', 'Month', 'Amount'],
      co
        .map(function (r, i) {
          return (
            '<tr><td>' +
            tin('changeOrders', i, 'name', r.name, 'e.g. Added waterproofing') +
            '</td><td><input type="month" value="' +
            esc(r.month || '') +
            '" onchange="bkEdCont(\'changeOrders\',' +
            i +
            ",'month',this.value)\"></td><td>" +
            tin('changeOrders', i, 'amount', r.amount, '', 'num') +
            '</td>' +
            dl('changeOrders', i) +
            '</tr>'
          );
        })
        .join(''),
      'Add a change order'
    );
    return ctl + sum + t1 + t2;
  }
  function pReserves(s) {
    if (!isDev(s)) return pDev(s);
    var a = Array.isArray(s.initReserves) ? s.initReserves : [],
      f =
        safe(function () {
          return bkDevFundingV10();
        }, null) || {},
      m =
        safe(function () {
          return bkMonthlyReturns();
        }, null) || {},
      op = (m.rows || []).reduce(function (t, r) {
        return t + num(r.resOp);
      }, 0),
      rel = (m.rows || []).reduce(function (t, r) {
        return t + num(r.resRelease);
      }, 0);
    var rows = a
      .map(function (r, i) {
        var at = r.at === 'co' || r.at === 'stab' || r.at === 'close' ? r.at : has(r.at) ? 'm' : 'close';
        return (
          '<tr><td><input type="text" id="ae-rs-name-' +
          i +
          '" value="' +
          esc(r.name || '') +
          '" placeholder="e.g. Operating / lease-up" autocomplete="off" onchange="bkEdRes(' +
          i +
          ',\'name\',this.value)"></td><td><input type="text" class="num" id="ae-rs-amount-' +
          i +
          '" value="' +
          esc(fmtIn(r.amount, 'num')) +
          '" autocomplete="off" onchange="bkEdRes(' +
          i +
          ",'amount',this.value)\"></td>" +
          '<td><select onchange="bkEdRes(' +
          i +
          ",'at',this.value=='m'?'1':this.value)\">" +
          [
            ['close', 'Closing'],
            ['co', 'Completion'],
            ['stab', 'Stabilization'],
            ['m', 'Month number']
          ]
            .map(function (o) {
              return '<option value="' + o[0] + '"' + (at === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
            })
            .join('') +
          '</select>' +
          (at === 'm'
            ? ' <input type="text" class="num" style="width:56px" value="' +
              esc(r.at) +
              '" onchange="bkEdRes(' +
              i +
              ",'at',this.value)\">"
            : '') +
          '</td>' +
          '<td><select onchange="bkEdRes(' +
          i +
          ",'use',this.value)\">" +
          [
            ['operating', 'Pays the lease-up shortfall'],
            ['interest', 'Pays interest beyond the facility'],
            ['held', 'Held as cash']
          ]
            .map(function (o) {
              return (
                '<option value="' +
                o[0] +
                '"' +
                ((r.use || 'held') === o[0] ? ' selected' : '') +
                '>' +
                o[1] +
                '</option>'
              );
            })
            .join('') +
          '</select></td><td class="c"><button type="button" class="ae-x" onclick="bkEdResDel(' +
          i +
          ')">&times;</button></td></tr>'
        );
      })
      .join('');
    var tbl =
      '<div class="ae-panel"><div class="ae-ph"><i>R</i>Initial Reserves</div><table class="ae-grid"><thead><tr><th>Reserve</th><th>Amount</th><th>Funded At</th><th>Used For</th><th></th></tr></thead><tbody>' +
      (rows || '<tr><td class="c ro" colspan="5">No initial reserves.</td></tr>') +
      '</tbody></table><div class="ae-row">' +
      btn('Add a reserve', 'bkEdResAdd()') +
      '</div><div class="ae-form"><div class="note">A reserve is cash funded into the project (a use of funds, paid for by equity and the loan). Whatever it has not paid by the sale is released to equity with the sale proceeds. Interest paid from a reserve is not charged to equity.</div></div></div>';
    var sum = a.length
      ? summaryTable('Reserves in the Hold', [
          ['Funded', money(f.resFunded), ''],
          ['Paid Lease-Up Shortfall and Interest', money(num(f.resDrawn) + op), ''],
          ['Released with the Sale', money(rel), '', 'tot']
        ])
      : '';
    return tbl + sum;
  }
  function pJv(s) {
    return (
      form('Equity Waterfall', 'W', [
        R(
          'GP Equity Contribution (% of total equity)',
          inp('gpShare', 'pct', { s: s }),
          '% put in by the GP; profit sharing is the hurdles below'
        ),
        R(
          'Hurdle Basis',
          sel(
            'hurdleBasis',
            [
              ['1', 'IRR hurdles'],
              ['2', 'Equity multiple hurdles'],
              ['3', 'IRR and equity multiple hurdles']
            ],
            { s: s, def: String(num(s.hurdleBasis) || 1) }
          )
        ),
        R(
          'IRR and Multiple Combine',
          sel(
            'hurdleBoth',
            [
              ['all', 'Both must be met'],
              ['either', 'Either is enough']
            ],
            { s: s, def: String(s.hurdleBoth || 'all') }
          )
        ),
        R(
          'Tested On',
          sel(
            'cvHurdleBasis',
            [
              ['lp', 'LP contributions and distributions'],
              ['deal', 'Total deal equity cash flows']
            ],
            {
              s: s,
              def: safe(function () {
                return bkConventions(s).cvHurdleBasis;
              }, 'lp')
            }
          )
        ),
        R('Tier 1 Preferred Return', inp('pref', 'pct', { s: s }), '% IRR'),
        R('Second Hurdle', inp('hurdle2', 'pct', { s: s }), '% IRR'),
        R('Third Hurdle', inp('hurdle3', 'pct', { s: s }), '% IRR'),
        R('Tier 2 Split to LP', inp('t2LP', 'pct', { s: s }), '%'),
        R('Tier 3 Split to LP', inp('t3LP', 'pct', { s: s }), '%'),
        R('Tier 4 Split to LP (residual)', inp('t4LP', 'pct', { s: s }), '%'),
        R(
          'GP Catch-Up',
          sel(
            'gpCatchup',
            [
              ['0', 'No'],
              ['1', 'Yes']
            ],
            { s: s, def: String(num(s.gpCatchup)) }
          )
        ),
        R(
          'Separate Promote For Sale Proceeds',
          sel(
            'promoteSplit',
            [
              ['0', 'No: one set of tier splits'],
              ['1', 'Yes: operating cash and sale / refinance proceeds']
            ],
            { s: s, def: String(num(s.promoteSplit) || 0) }
          )
        ),
        R(
          'Sale Proceeds: LP Share, Tiers 2 / 3 / 4',
          inp('t2LPs', 'pct', { s: s }) + inp('t3LPs', 'pct', { s: s }) + inp('t4LPs', 'pct', { s: s }),
          '% to the LP on sale / refinance proceeds (blank = same as operating); used when the separate promote is on'
        ),
        R('Catch-Up Target', inp('gpCatchupTarget', 'pct', { s: s }), '% of total profit'),
        R(
          'Catch-Up Rate to the GP',
          inp('gpCatchupRate', 'pct', { s: s, blank: 'null' }),
          '% of each catch-up dollar the GP takes (blank = 100%)'
        ),
        R(
          'Preferred Return Earned By',
          sel(
            'prefLPOnly',
            [
              ['0', 'LP and GP pari passu'],
              ['1', 'LP only']
            ],
            { s: s, def: String(num(s.prefLPOnly)) }
          ),
          "LP only: Tier 1 cash is the LP's preferred return and the GP takes none of it"
        ),
        R(
          'Equity Multiple Hurdles',
          inp('em1', 'num', { s: s }) + inp('em2', 'num', { s: s }) + inp('em3', 'num', { s: s }),
          'x (used when the basis is equity multiple, or IRR and equity multiple)'
        )
      ]) +
      '<div class="ae-row">' +
      btn('Equity waterfall results', "showSheet('Equity Waterfall')", true) +
      btn('Investors', "showSheet('Investors')") +
      '</div>'
    );
  }
  function pFees(s) {
    return form('Sponsor Fees', 'F', [
      R('Acquisition Fee', inp('acqFeePct', 'pct', { s: s }), '% of price, at closing'),
      R('Asset Management Fee', inp('assetMgmtPct', 'pct', { s: s }), '% of effective gross income'),
      R('Disposition Fee', inp('dispositionFeePct', 'pct', { s: s }), '% of sale price'),
      isDev(s) ? R('Development Fee', inp('devFeePct', 'pct', { s: s }), '% of hard + soft') : NOTE(''),
      isDev(s) ? R('Construction Management Fee', inp('cmFeePct', 'pct', { s: s }), '% of hard cost') : NOTE(''),
      isDev(s)
        ? R('Guaranty Fee', inp('guarantyFeePct', 'pct', { s: s }), '% of the construction commitment')
        : NOTE('Development and guaranty fees apply to development deals.')
    ]);
  }
  /* ---------- VALUATION ---------- */
  function pExit(s) {
    var ac = !isDev(s)
      ? safe(function () {
          return bkAnnualCF();
        }, null)
      : null;
    return form('Exit', 'X', [
      R('Exit Capitalization Rate', inp('exitCap', 'pct', { s: s }), goingInNote(s)),
      R('Cost of Sale', inp('saleCostPct', 'pct', { s: s }), '% of sale price'),
      R(
        'Sale Price Based On',
        sel(
          'exitNoiBasis',
          [
            ['', 'Forward 12 months NOI after reserves'],
            ['before', 'Forward 12 months NOI before reserves']
          ],
          { s: s, def: '' }
        )
      ),
      R('Length of Analysis', ro(num(s.holdYears) + ' years'), 'set on Property > Analysis'),
      ac ? R('Forward NOI at Exit', ro(money(ac.terminalNOI))) : NOTE(''),
      ac ? R('Gross Sale Price', ro(money(ac.grossSale)), 'forward NOI / exit cap') : NOTE(''),
      ac ? R('Net Sale Proceeds', ro(money(ac.netSale)), 'after the cost of sale') : NOTE('')
    ]);
  }
  function pSum(s) {
    var dev = isDev(s),
      c = calc(),
      m =
        safe(function () {
          return bkMonthlyReturns();
        }, null) || {},
      ac = !dev
        ? safe(function () {
            return bkAnnualCF();
          }, null)
        : null,
      d = !dev
        ? safe(function () {
            return bkDebt();
          }, null)
        : null,
      price = num(s.purchasePrice),
      rows = [];
    rows.push(['Year-1 Net Operating Income', money(c.after), 'after reserves']);
    if (!dev) {
      rows.push(['Going-In Cap Rate', price > 0 ? pct(num(c.noi) / price, 2) : '-', 'NOI before reserves / price']);
      rows.push([
        'Direct Capitalization Value',
        num(s.exitCap) > 0 ? money(num(c.noi) / num(s.exitCap)) : '-',
        'year-1 NOI / exit cap'
      ]);
      if (ac) rows.push(['Gross Sale Price', money(ac.grossSale), 'at exit', 'tot']);
      rows.push(['Unlevered IRR', ac ? pct(ac.irr, 2) : '-', ac ? 'multiple ' + x2(ac.moic) : '']);
    }
    rows.push(['Levered IRR', pct(m.irr, 2), 'multiple ' + x2(m.moic)]);
    rows.push(
      dev
        ? ['Total contributed equity', money(m.contrib), 'initial funding equity plus post-closing capital calls']
        : ['Closing equity', money(d && d.equity), 'paid at closing']
    );
    rows.push(['Profit to Equity', money(num(m.dist) - num(m.contrib)), 'distributions less contributions', 'tot']);
    return (
      summaryTable('Value and Returns', rows, true) +
      '<div class="ae-row">' +
      btn('Returns', "showSheet('Returns')", true) +
      btn('Sensitivity', "showSheet('Sensitivity')") +
      btn('Equity waterfall', "showSheet('Equity Waterfall')") +
      btn('Cash flow', "showSheet('Property CF')") +
      '</div>'
    );
  }
  /* ---------- assembly ---------- */
  var PANELS = {
    Property: { desc: pDesc, loc: pLoc, area: pArea, analysis: pAnalysis, tpl: pTpl },
    Market: { infl: pInfl, vac: pVac, credit: pCredit, lease: pLease, rent: pRent },
    Revenues: { res: pRes, com: pCom, oth: pOth, misc: pMisc },
    Expenses: { op: pOp, nonop: pNonop, cap: pCap, grp: pGrp },
    Tenants: { roll: pRoll, lease: pLease, abs: pAbs, coh: pCoh },
    Investment: {
      acq: pAcq,
      fin: pFin,
      dev: pDev,
      bud: pBudget,
      cont: pContingency,
      res: pReserves,
      reno: pReno,
      jv: pJv,
      fees: pFees
    },
    Valuation: { exit: pExit, sum: pSum }
  };
  var EXTRA = { Revenues: revSummary, Expenses: expSummary };
  var HINTS = {
    bud: 'The development budget: a rate per SF by category, or every cost line in dollars with its own timing. One budget feeds the hard and soft cost totals, the Gantt, the monthly draws, Sources & Uses and the returns.',
    desc: 'Who the deal is. The Deal ID is fixed once the deal exists.',
    loc: 'Where it is and how large the site is.',
    area: 'Areas drive every amount you enter per unit or per GSF.',
    analysis: 'When the analysis starts, how long it runs, and which case you are looking at.',
    tpl: "Save a deal's rates and structure and start the next one from it.",
    infl: 'Rates by year. A blank year uses the Default; upside and downside cases shift the Default.',
    vac: 'Vacancy and credit loss reduce income before expenses.',
    credit: 'Credit loss is charged on rent; choose what it is charged on.',
    rent: 'Market rent against what the rent roll says is in place.',
    com: 'Retail base rent and NNN recoveries per square foot.',
    oth: 'Income per unit per year.',
    misc: 'Flat income lines such as a roof antenna, parking or storage.',
    op: 'Each line has its own basis and frequency; amounts are stored as annual totals. Inflation comes from the Market tab.',
    nonop: 'Below NOI: replacement reserves and the asset management fee.',
    cap: 'Dated one-off capital items below NOI. They reduce cash flow and returns, not NOI.',
    grp: 'Operating expenses grouped as lenders and investors read them.',
    roll: 'Unit-level income. A loaded rent roll replaces the average-rent calculation.',
    lease: 'Each commercial tenant on its own lease: rent, bumps, expiry, recoveries, and what happens when it rolls.',
    abs: 'How fast space leases up after completion.',
    coh: 'Lease expirations by year.',
    acq: 'What it costs to get into the deal.',
    fin: 'The loan, how it is sized, and what that leaves for equity.',
    dev: 'Budget, schedule and cost ladder for a development.',
    cont: 'The contingency in the budget: what is allocated, what change orders have used, and the forecast at completion.',
    res: 'Cash set aside at closing or completion that pays the lease-up shortfall or interest and is released at the sale.',
    reno: 'Units renovated each year, the rent lost while down, the premium afterwards and the capex per unit.',
    jv: 'How profit splits between the sponsor and its investors.',
    fees: 'Fees paid to the sponsor.',
    exit: 'How the deal is sold and at what price.',
    sum: 'What the deal is worth and what it returns, from the same engine as every other sheet.'
  };
  function render(tab) {
    var s = bkLoad(),
      sub = subOf(tab),
      t = TABS.filter(function (x) {
        return x.id === tab;
      })[0];
    var strip =
      '<div class="ae-tabs" role="tablist">' +
      TABS.map(function (x) {
        return (
          '<div class="ae-tab' +
          (x.id === tab ? ' on' : '') +
          '" role="tab" tabindex="0" onclick="showSheet(\'' +
          x.id +
          "')\" onkeydown=\"if(event.key==='Enter')showSheet('" +
          x.id +
          '\')"><i>' +
          x.ic +
          '</i>' +
          x.id +
          '</div>'
        );
      }).join('') +
      '</div>';
    var subStrip =
      '<div class="ae-subs" role="tablist">' +
      t.subs
        .map(function (a) {
          return (
            '<div class="ae-sub' +
            (a[0] === sub ? ' on' : '') +
            '" role="tab" tabindex="0" onclick="bkEdSub(\'' +
            tab +
            "','" +
            a[0] +
            "')\" onkeydown=\"if(event.key==='Enter')bkEdSub('" +
            tab +
            "','" +
            a[0] +
            '\')">' +
            a[1] +
            '</div>'
          );
        })
        .join('') +
      '</div>';
    var body =
      PANELS[tab][sub](s) +
      (EXTRA[tab] ? EXTRA[tab](s) : '') +
      hint(
        tab === 'Market' && sub === 'infl' && isDev(s)
          ? 'A development deal grows its stabilized NOI at Market Rent Growth and its reserves at Expense Inflation.'
          : HINTS[sub] || ''
      );
    return {
      title: tab,
      crumbs: 'Property Editor',
      desc: '',
      sidebar: '',
      meta: {
        Property: esc(s.name || 'Untitled'),
        Type: esc(s.dealType || 'Acquisition'),
        Case: esc(s.scenarioCase || 'Base')
      },
      main: '<div class="ae">' + strip + subStrip + '<div class="ae-body">' + body + '</div></div>'
    };
  }
  TABS.forEach(function (t) {
    var fn = function () {
      if (
        typeof window.bkHasActiveDeal === 'function' &&
        !window.bkHasActiveDeal() &&
        typeof window.bkEmptyState === 'function'
      )
        return window.bkEmptyState(t.id);
      return render(t.id);
    };
    if (typeof window.bkRegisterRenderer === 'function') window.bkRegisterRenderer(t.id, fn);
    else RENDERERS[t.id] = fn;
  });
  if (
    !GROUPS.some(function (g) {
      return g.id === 'editor';
    })
  ) {
    var at = Math.max(
      0,
      GROUPS.findIndex(function (g) {
        return g.id === 'overview';
      }) + 1
    );
    GROUPS.splice(at, 0, {
      id: 'editor',
      label: 'Property Editor',
      color: '#2f5f9e',
      sheets: TABS.map(function (t) {
        return t.id;
      })
    });
    var ni =
      NAV_TABS.findIndex(function (t) {
        return t.id === 'overview';
      }) + 1;
    NAV_TABS.splice(ni, 0, { id: 'editor', label: 'Property', groups: ['editor'] });
  }
  if (typeof bkBuildRail === 'function') bkBuildRail();
  window.bkEditorTabs = TABS;
  /* where each input is drawn: input id -> { tab, sub, subLabel }, read from the panels' own markup for the open deal (no page is shown, nothing is changed). Search and Ask the guide use it to open the sub-tab that really holds a field. Kept until the deal's kind changes. */
  var FIELD_IX = null,
    FIELD_IX_KEY = '';
  window.bkEdFieldIndex = function () {
    var s = bkLoad(),
      key =
        String(s.dealType || '') + '|' + String(s.propertyType || '') + '|' + (Number(s.commercialArea) > 0 ? 'c' : '');
    if (FIELD_IX && key === FIELD_IX_KEY) return FIELD_IX;
    var ix = {};
    TABS.forEach(function (tb) {
      (tb.subs || []).forEach(function (sb) {
        var f = PANELS[tb.id] && PANELS[tb.id][sb[0]];
        if (typeof f !== 'function') return;
        var h = '';
        try {
          h = String(f(s));
        } catch (e) {
          return;
        }
        var re = /\bid="(ae-[A-Za-z0-9_]+)"/g,
          m;
        while ((m = re.exec(h))) {
          if (!ix[m[1]]) ix[m[1]] = { tab: tb.id, sub: sb[0], subLabel: sb[1] };
        }
      });
    });
    FIELD_IX = ix;
    FIELD_IX_KEY = key;
    return ix;
  };
})();
