// V29.9.3 - debt maturity/refinance risk + rate-cap cost + scenario manager + expanded sensitivity.
(function () {
  Object.assign(BK_BASE, {
    debtTerm: 10,
    rateCapCost: 0,
    refiAtMaturity: 0,
    refiRate: 0.065,
    refiAmort: 30,
    refiLTV: 0.65,
    refiDSCR: 1.25,
    refiOrigFee: 0.01,
    scenarioCase: 'Base',
    upRentGrowthDelta: 0.005,
    upExitCapDelta: -0.005,
    upDebtRateDelta: -0.005,
    downRentGrowthDelta: -0.01,
    downExitCapDelta: 0.01,
    downDebtRateDelta: 0.01
  });
  const _ensure = bkEnsureV04;
  window.bkEnsureV04 = function () {
    const s = _ensure();
    let dirty = false;
    const defs = {
      debtTerm: 10,
      rateCapCost: 0,
      refiAtMaturity: 0,
      refiRate: 0.065,
      refiAmort: 30,
      refiLTV: 0.65,
      refiDSCR: 1.25,
      refiOrigFee: 0.01,
      scenarioCase: 'Base',
      upRentGrowthDelta: 0.005,
      upExitCapDelta: -0.005,
      upDebtRateDelta: -0.005,
      downRentGrowthDelta: -0.01,
      downExitCapDelta: 0.01,
      downDebtRateDelta: 0.01
    };
    Object.keys(defs).forEach(k => {
      if (s[k] === undefined) {
        s[k] = defs[k];
        dirty = true;
      }
    });
    if (dirty) bkSave(s);
    return s;
  };

  function scenarioOverrides(s, which) {
    which = which || s.scenarioCase || 'Base';
    if (which === 'Upside')
      return {
        exitCap: Math.max(0.0001, Number(s.exitCap || 0) + Number(s.upExitCapDelta || 0)),
        commercialRentGrowth: Number(s.commercialRentGrowth || 0) + Number(s.upRentGrowthDelta || 0),
        rentGrowth: Number(s.rentGrowth || s.commercialRentGrowth || 0) + Number(s.upRentGrowthDelta || 0),
        curveShiftRent: Number(s.upRentGrowthDelta || 0),
        acqRate: Math.max(0, Number(s.acqRate || 0) + Number(s.upDebtRateDelta || 0)),
        debtIndexRate: Math.max(0, Number(s.debtIndexRate || 0) + Number(s.upDebtRateDelta || 0))
      };
    if (which === 'Downside')
      return {
        exitCap: Math.max(0.0001, Number(s.exitCap || 0) + Number(s.downExitCapDelta || 0)),
        commercialRentGrowth: Number(s.commercialRentGrowth || 0) + Number(s.downRentGrowthDelta || 0),
        rentGrowth: Number(s.rentGrowth || s.commercialRentGrowth || 0) + Number(s.downRentGrowthDelta || 0),
        curveShiftRent: Number(s.downRentGrowthDelta || 0),
        acqRate: Math.max(0, Number(s.acqRate || 0) + Number(s.downDebtRateDelta || 0)),
        debtIndexRate: Math.max(0, Number(s.debtIndexRate || 0) + Number(s.downDebtRateDelta || 0))
      };
    return {};
  }
  window.bkScenarioOverrides = scenarioOverrides;

  // Extend Deal Underwrite with debt-risk inputs and scenario controls.
  const _du = sheetDealUnderwrite;
  window.sheetDealUnderwrite = function () {
    const o = _du(),
      s = bkEnsureV04();
    const debtRisk = `<div class="tbl-wrap" style="margin-top:16px"><table class="fin"><caption>Debt Maturity / Refinance Risk</caption><thead><tr><th class="rowlabel-h">Field</th><th>Value</th><th style="text-align:left">Units</th><th>Status</th></tr></thead><tbody>${bkInput('Loan Term / Maturity', 'debtTerm', 'years')}${String(s.debtRateType || 'Fixed') === 'Floating' ? bkInput('Rate Cap Premium / Cost', 'rateCapCost', '$', 'money') : ''}${bkYesNo('Refinance at Maturity', 'refiAtMaturity')}${Number(s.refiAtMaturity) ? bkInput('Refinance Rate', 'refiRate', '%', 'pct') + bkInput('Refinance Amortization', 'refiAmort', 'years') + bkInput('Refinance Max LTV', 'refiLTV', '%', 'pct') + bkInput('Refinance Lender Min DSCR', 'refiDSCR', 'x') + bkInput('Refinance Origination Fee', 'refiOrigFee', '%', 'pct') : ''}</tbody></table></div>`;
    const scen = `<div class="tbl-wrap" style="margin-top:16px"><table class="fin"><caption>Underwriting Cases - Saved Scenario Definitions</caption><thead><tr><th class="rowlabel-h">Field</th><th>Value</th><th style="text-align:left">Units</th><th>Status</th></tr></thead><tbody>${bkSelect(
      'Displayed / Analysis Case',
      'scenarioCase',
      [
        ['Base', 'Base'],
        ['Upside', 'Upside'],
        ['Downside', 'Downside']
      ],
      '-'
    )}${bkInput('Upside Rent Growth Delta', 'upRentGrowthDelta', '%', 'pct')}${bkInput('Upside Exit Cap Delta', 'upExitCapDelta', '%', 'pct')}${
      (function () {
        var x = bkLoad();
        return Number(x.acqLTV) > 0 || Number(x.acqLTC) > 0 || Number(x.acqRate) > 0 || Number(x.conLTC) > 0;
      })()
        ? bkInput('Upside Debt Rate Delta', 'upDebtRateDelta', '%', 'pct')
        : ''
    }${bkInput('Downside Rent Growth Delta', 'downRentGrowthDelta', '%', 'pct')}${bkInput('Downside Exit Cap Delta', 'downExitCapDelta', '%', 'pct')}${
      (function () {
        var x = bkLoad();
        return Number(x.acqLTV) > 0 || Number(x.acqLTC) > 0 || Number(x.acqRate) > 0 || Number(x.conLTC) > 0;
      })()
        ? bkInput('Downside Debt Rate Delta', 'downDebtRateDelta', '%', 'pct')
        : ''
    }</tbody></table></div>`;
    o.main += debtRisk + scen;
    return o;
  };

  // Rebuild monthly acquisition returns so variable-rate debt service is truly monthly,
  // cap premium is funded at close, and an optional maturity refinance is economic.
  window.bkMonthlyReturns = function () {
    const s = bkEnsureV04();
    if (String(s.dealType || '').toLowerCase() === 'development' && typeof bkDevMonthlyReturnsV12 === 'function')
      return bkDevMonthlyReturnsV12();
    const u = bkAnnualCF(),
      d = bkDebt(),
      months = Math.max(1, Math.round(Number(s.holdYears) * 12)),
      start = bkParseDealDate(s.closing, '2027-01-01'),
      values = [],
      dates = [],
      rows = [];
    const maturity = Math.max(1, Math.round(Number(s.debtTerm || s.holdYears) * 12));
    let refi = null;
    if (Number(s.refiAtMaturity || 0) && maturity < months) {
      const y = Math.min(u.arr.length - 1, Math.max(0, Math.ceil(maturity / 12) - 1)),
        noi = Number(u.arr[y]?.noi || 0),
        val = Number(s.exitCap) > 0 ? noi / Number(s.exitCap) : 0;
      const unit = bkPmt(Number(s.refiRate || 0) / 12, Math.max(1, Number(s.refiAmort || 30) * 12), 1),
        byLTV = val * Number(s.refiLTV || 0),
        byDSCR = Number(s.refiDSCR) > 0 && unit > 0 ? noi / Number(s.refiDSCR) / (unit * 12) : Infinity,
        loan = Math.max(0, Math.floor(Math.min(byLTV, byDSCR) / 1000) * 1000),
        fee = loan * Number(s.refiOrigFee || 0);
      refi = {
        month: maturity,
        loan,
        fee,
        rate: Number(s.refiRate || 0),
        amort: Number(s.refiAmort || 30),
        balance: loan,
        pmt: bkPmt(Number(s.refiRate || 0) / 12, Math.max(1, Number(s.refiAmort || 30) * 12), loan)
      };
    }
    let refiBal = refi ? refi.loan : 0;
    for (let m = 1; m <= months; m++) {
      const y = Math.ceil(m / 12),
        a = u.arr[Math.min(y - 1, u.arr.length - 1)],
        egi = a.egi / 12,
        noi = a.noi / 12,
        reserve = (a.noi - a.after) / 12,
        assetFee = egi * Number(s.assetMgmtPct || 0),
        sale = m === months ? u.netSale : 0;
      let ds = 0,
        payoff = 0,
        refiProceeds = 0,
        refiShortfall = 0;
      if (refi && m > maturity) {
        const interest = refiBal * (refi.rate / 12),
          principal = Math.max(0, Math.min(refiBal, refi.pmt - interest));
        ds = refi.pmt;
        refiBal = Math.max(0, refiBal - principal);
      } else if (m <= maturity) {
        const dm = d.months[Math.min(m - 1, d.months.length - 1)];
        ds = dm ? dm.payment : 0;
      }
      if (refi && m === maturity) {
        const oldBal = d.months[Math.min(m - 1, d.months.length - 1)]?.balance || d.debtAtSale;
        refiProceeds = Math.max(0, refi.loan - oldBal - refi.fee);
        refiShortfall = Math.max(0, oldBal + refi.fee - refi.loan);
      }
      if (m === months)
        payoff =
          refi && months > maturity ? refiBal : d.months[Math.min(m - 1, d.months.length - 1)]?.balance || d.debtAtSale;
      let cf = noi - reserve - ds - assetFee + sale - payoff + refiProceeds - refiShortfall;
      if (m === 1) cf -= d.equity + Number(s.rateCapCost || 0);
      const dt = new Date(start);
      dt.setMonth(dt.getMonth() + m - 1);
      values.push(cf);
      dates.push(dt);
      rows.push({
        m,
        y,
        dt,
        egi,
        noi,
        reserve,
        ds,
        assetFee,
        sale,
        payoff,
        refi: refiProceeds,
        refiEq: refiShortfall,
        cf
      });
    }
    const irr = bkXirr(values, dates),
      dist = values.reduce((z, v) => z + Math.max(0, v), 0),
      contrib = values.reduce((z, v) => z + Math.max(0, -v), 0),
      moic = contrib ? dist / contrib : 0;
    return { s, u, d, rows, values, dates, irr, moic, dist, contrib, refi };
  };

  // Debt page: add maturity/balloon risk diagnostics.
  const _debtRenderer = sheetDebt;
  window.sheetDebt = function () {
    const o = _debtRenderer(),
      s = bkEnsureV04(),
      d = bkDebt(),
      termMo = Math.max(1, Math.round(Number(s.debtTerm || s.holdYears) * 12)),
      holdMo = Math.round(Number(s.holdYears) * 12),
      balloon = d.lifecycle ? d.lifecycle.balloon : d.debtAtSale;
    const needsRefi = termMo < holdMo;
    o.main += `<div class="tbl-wrap" style="margin-top:16px"><table class="fin"><caption>Maturity / Balloon Risk Analysis</caption><thead><tr><th class="rowlabel-h">Metric</th><th>Value</th><th>Units / Status</th></tr></thead><tbody><tr><td class="rowlabel">Loan Term</td><td>${Number(s.debtTerm || 0).toFixed(1)}</td><td>years</td></tr><tr><td class="rowlabel">Hold Period</td><td>${Number(s.holdYears || 0).toFixed(1)}</td><td>years</td></tr><tr><td class="rowlabel">Balloon at Contractual Maturity</td><td>${bkFmt(balloon)}</td><td>$</td></tr><tr><td class="rowlabel">Refinance Required Before Exit</td><td>${needsRefi ? 'YES' : 'NO'}</td><td>${needsRefi ? (Number(s.refiAtMaturity) ? 'Modeled' : 'UNMODELED RISK') : 'Matures at/after exit'}</td></tr><tr><td class="rowlabel">Rate Cap Cost</td><td>${bkFmt(Number(s.rateCapCost || 0))}</td><td>$</td></tr></tbody></table></div>`;
    return o;
  };

  function safeRun(ov) {
    try {
      return bkRunScenario(ov);
    } catch (e) {
      return { irr: NaN, moic: NaN };
    }
  }
  RENDERERS['Sensitivity'] = function () {
    const s = bkLoad(),
      baseCap = Number(s.exitCap) || 0.07,
      baseGrowth = (function () {
        /* residential deals grow on rentGrowth, all-commercial deals on commercialRentGrowth; a genuine 0% is a value, not a blank */ let c =
          {};
        try {
          c = bkCalc();
        } catch (e) {}
        const k =
          Number(c.gpr) > 0 || !(Number(c.commercial) + Number(c.recovery) > 0) ? 'rentGrowth' : 'commercialRentGrowth';
        const v = Number(s[k]);
        return isFinite(v) ? v : 0.025;
      })(),
      baseRate =
        String(s.debtRateType || 'Fixed') === 'Floating' ? Number(s.debtIndexRate || 0) : Number(s.acqRate || 0);
    const cases = ['Downside', 'Base', 'Upside'].map(n => {
      const ov = scenarioOverrides(s, n),
        r = safeRun(ov);
      return { name: n, ov, r };
    });
    const caseRows = cases
      .map(
        c =>
          `<tr class="${c.name === String(s.scenarioCase || 'Base') ? 'grandtotal' : ''}"><td class="rowlabel">${c.name}</td><td>${bkPct(c.ov.exitCap === undefined ? baseCap : c.ov.exitCap)}</td><td>${bkPct(baseGrowth + (c.name === 'Upside' ? Number(s.upRentGrowthDelta || 0) : c.name === 'Downside' ? Number(s.downRentGrowthDelta || 0) : 0))}</td><td>${bkPct(c.ov.acqRate === undefined && c.ov.debtIndexRate === undefined ? baseRate : String(s.debtRateType || 'Fixed') === 'Floating' ? c.ov.debtIndexRate : c.ov.acqRate)}</td><td>${isFinite(c.r.irr) ? bkPct(c.r.irr) : 'n/a'}</td><td>${isFinite(c.r.moic) ? c.r.moic.toFixed(2) + 'x' : 'n/a'}</td></tr>`
      )
      .join('');
    const caps = [-0.01, -0.005, 0, 0.005, 0.01].map(x => baseCap + x),
      growths = [-0.01, -0.005, 0, 0.005, 0.01].map(x => baseGrowth + x);
    const grid = caps.map(cap => growths.map(g => safeRun({ exitCap: cap, commercialRentGrowth: g, rentGrowth: g })));
    const gridHead = `<tr><th class="rowlabel-h">Exit Cap \\ Rent Growth</th>${growths.map(g => `<th>${bkPct(g)}</th>`).join('')}</tr>`,
      gridRows = caps
        .map(
          (cap, i) =>
            `<tr><td class="rowlabel">${bkPct(cap)}</td>${grid[i].map(r => `<td>${isFinite(r.irr) ? bkPct(r.irr) : 'n/a'}<br><span style="opacity:.65;font-size:.85em">${isFinite(r.moic) ? r.moic.toFixed(2) + 'x' : ''}</span></td>`).join('')}</tr>`
        )
        .join('');
    const oneWay = (label, key, base, steps, extra = {}) =>
      `<div class="tbl-wrap" style="margin-top:16px"><table class="fin"><caption>${label} - One-Way Sensitivity</caption><thead><tr><th class="rowlabel-h">Assumption</th>${steps.map(x => `<th>${key === 'purchasePrice' ? '$' + bkFmt(x) : bkPct(x)}</th>`).join('')}</tr></thead><tbody><tr><td class="rowlabel">Levered XIRR</td>${steps
        .map(x => {
          const ov = Object.assign({}, extra, { [key]: x });
          if (key === 'commercialRentGrowth') ov.rentGrowth = x;
          const r = safeRun(ov);
          return `<td>${isFinite(r.irr) ? bkPct(r.irr) : 'n/a'}</td>`;
        })
        .join('')}</tr><tr><td class="rowlabel">Levered MOIC</td>${steps
        .map(x => {
          const ov = Object.assign({}, extra, { [key]: x });
          if (key === 'commercialRentGrowth') ov.rentGrowth = x;
          const r = safeRun(ov);
          return `<td>${isFinite(r.moic) ? r.moic.toFixed(2) + 'x' : 'n/a'}</td>`;
        })
        .join('')}</tr></tbody></table></div>`;
    const prices = [0.9, 0.95, 1, 1.05, 1.1].map(x => Number(s.purchasePrice || 0) * x),
      rates = [-0.01, -0.005, 0, 0.005, 0.01].map(x => Math.max(0, baseRate + x)),
      rateKey = String(s.debtRateType || 'Fixed') === 'Floating' ? 'debtIndexRate' : 'acqRate';
    const main = `<div class="tbl-wrap"><table class="fin"><caption>Base / Upside / Downside Case Comparison</caption><thead><tr><th class="rowlabel-h">Case</th><th>Exit Cap</th><th>Rent Growth</th><th>Debt Rate / Index</th><th>Levered XIRR</th><th>Levered MOIC</th></tr></thead><tbody>${caseRows}</tbody></table></div><div class="tbl-wrap" style="margin-top:16px"><table class="fin"><caption>Exit Cap × Rent Growth - Levered XIRR / MOIC</caption><thead>${gridHead}</thead><tbody>${gridRows}</tbody></table></div>${oneWay('Purchase Price', 'purchasePrice', Number(s.purchasePrice || 0), prices)}${oneWay('Exit Cap Rate', 'exitCap', baseCap, caps)}${oneWay('Market Rent Growth', 'commercialRentGrowth', baseGrowth, growths)}${oneWay(String(s.debtRateType || 'Fixed') === 'Floating' ? 'Floating Index Rate' : 'Debt Coupon', rateKey, baseRate, rates)}`;
    const sidebar = sidebarShell(
      `<div class="card"><div class="card-head">Scenario Manager</div><div class="metric-list"><div class="metric-row"><span class="k">Selected Case</span><span class="v">${bkEsc(String(s.scenarioCase || 'Base'))}</span></div><div class="metric-row"><span class="k">Base Exit Cap</span><span class="v">${bkPct(baseCap)}</span></div><div class="metric-row"><span class="k">Base Rent Growth</span><span class="v">${bkPct(baseGrowth)}</span></div><div class="metric-row"><span class="k">Debt Structure</span><span class="v">${bkEsc(String(s.debtRateType || 'Fixed'))}</span></div></div></div>${colorKeyCard()}`
    );
    return {
      title: 'Sensitivity',
      crumbs: 'Tools',
      desc: 'Case comparison plus multi-factor live sensitivity using the real underwriting engine.',
      meta: { Property: s.name, 'Selected Case': s.scenarioCase || 'Base', Currency: 'USD', Status: 'Live' },
      main,
      sidebar
    };
  };

  RENDERERS['Deal Underwrite'] = sheetDealUnderwrite;
  RENDERERS['Debt'] = sheetDebt;
})();
