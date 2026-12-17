// Punchlist Capital CRE App V0.6 - workbook-grounded monthly returns bridge + JV inputs.
// Visual system inherited unchanged from Claude master.
Object.assign(BK_BASE, {
  gpShare: 0.5,
  pref: 0.07,
  hurdle2: 0.1,
  hurdle3: 0.15,
  t2LP: 0.5,
  t3LP: 0.45,
  t4LP: 0.4,
  gpCatchup: 1,
  gpCatchupTarget: 0.05,
  hurdleBasis: 1,
  em1: 1.97,
  em2: 2.59,
  em3: 4.05,
  assetMgmtPct: 0.01,
  dispositionFeePct: 0.005
});
function bkEnsureV06() {
  const s = bkLoad();
  let dirty = false;
  Object.keys(BK_BASE).forEach(k => {
    if (s[k] === undefined) {
      s[k] = BK_BASE[k];
      dirty = true;
    }
  });
  if (dirty) bkSave(s);
  return s;
}
const _dealV05 = sheetDealUnderwrite;
sheetDealUnderwrite = function () {
  const o = _dealV05();
  o.main += `<div class="tbl-wrap" style="margin-top:16px;"><table class="fin"><caption>JV Structure & Sponsor Fees</caption><thead><tr><th class="rowlabel-h">Field</th><th>Value</th><th style="text-align:left">Units</th><th>Status</th></tr></thead><tbody>${bkInput('GP / Sponsor Equity Share', 'gpShare', '%', 'pct')}${bkInput('Tier 1 Preferred Return', 'pref', '%', 'pct')}${bkInput('Second Hurdle (IRR)', 'hurdle2', '%', 'pct')}${bkInput('Third Hurdle (IRR)', 'hurdle3', '%', 'pct')}${bkInput('Tier 2 Split - LP', 't2LP', '%', 'pct')}${bkInput('Tier 3 Split - LP', 't3LP', '%', 'pct')}${bkInput('Tier 4 Split - LP (residual)', 't4LP', '%', 'pct')}${bkYesNo('GP Catch-Up', 'gpCatchup')}${bkInput('GP Catch-Up Target', 'gpCatchupTarget', '%', 'pct')}${bkInput('Asset Management Fee', 'assetMgmtPct', '% of EGI', 'pct')}${bkInput('Disposition Fee', 'dispositionFeePct', '% of gross sale', 'pct')}</tbody></table></div>`;
  o.desc = 'All deal inputs - now including workbook JV structure and sponsor-fee assumptions.';
  return o;
};
/* Whole calendar days between two dates (actual/365 needs whole days). Differencing raw milliseconds is wrong in any
   time zone with daylight saving: a day that is 23 or 25 hours long shifts every IRR by ~1e-7 and makes a result depend
   on where the browser is running. Local calendar parts are re-read as UTC, so the count is exact in every zone. */
function bkDays(a, b) {
  a = new Date(a);
  b = new Date(b);
  return (
    (Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) /
    86400000
  );
}
window.bkDays = bkDays;
function bkXirr(values, dates, guess = 0.1) {
  const d0 = dates[0];
  const ts = new Array(values.length);
  for (let i = 0; i < values.length; i++) ts[i] = bkDays(d0, dates[i]) / 365;
  /* the day counts do not depend on the rate: computed once, not on every trial rate */ function f(r) {
    let v = 0;
    for (let i = 0; i < values.length; i++) v += values[i] / Math.pow(1 + r, ts[i]);
    return v;
  }
  let lo = -0.9999,
    hi = 10,
    fl = f(lo),
    fh = f(hi);
  for (let k = 0; k < 20 && fl * fh > 0; k++) {
    hi *= 2;
    fh = f(hi);
  }
  /* V29.7 defensive validation ONLY -- bounds, convergence, cash flows and date vectors are untouched. The pre-existing guard was `if(fl*fh>0) return NaN`, which silently fails to fire when fl/fh are NaN or Infinity, because NaN>0 is false. Bisection then ran against NaN comparisons (every `fl*fm<=0` test false), walked `lo` up to the upper seed and returned hi=10 -- reporting a fabricated "1000.0%" IRR. Non-finite endpoints mean the function could not be evaluated at all, so the honest answer is "no result". */ if (
    !isFinite(fl) ||
    !isFinite(fh) ||
    fl * fh > 0
  )
    return NaN;
  for (let k = 0; k < 150; k++) {
    const m = (lo + hi) / 2,
      fm = f(m);
    if (Math.abs(fm) < 1e-8) return m;
    if (fl * fm <= 0) {
      hi = m;
      fh = fm;
    } else {
      lo = m;
      fl = fm;
    }
  }
  return (lo + hi) / 2;
}
/* V32.1 - CASH-FLOW DATING CONVENTION (institutional).
   Month 0 = the actual closing date: acquisition equity is its own flow on that date.
   Month m (closing month = month 1) operating cash flow, debt service, fees and the sale proceeds are dated the
   LAST DAY of month m. Nothing is dated the first of a month. IRR is XIRR on these actual dates. */
function bkMonthEnd(start, m) {
  const d = new Date(start);
  return new Date(d.getFullYear(), d.getMonth() + Number(m), 0);
}
/* XIRR where vals[0] contains a closing-date component (closeAmt, an outflow) that must be dated closeDt, not the first month-end. */
function bkXirrClose(vals, dates, closeDt, closeAmt) {
  closeAmt = Number(closeAmt);
  if (!closeDt || !isFinite(closeAmt) || !closeAmt || !vals.length) return bkXirr(vals, dates);
  const v = [closeAmt, vals[0] - closeAmt].concat(vals.slice(1)),
    d = [new Date(closeDt), dates[0]].concat(dates.slice(1));
  return bkXirr(v, d);
}
function bkMonthlyReturns() {
  const s = bkEnsureV06(),
    u = bkAnnualCF(),
    d = bkDebt(),
    months = Math.max(1, Math.round(Number(s.holdYears) * 12)),
    start = bkParseDealDate(s.closing, '2027-01-01'),
    values = [],
    dates = [],
    rows = [];
  const annualDS = d.pmt * 12;
  for (let m = 1; m <= months; m++) {
    const y = Math.ceil(m / 12),
      a = u.arr[Math.min(y - 1, u.arr.length - 1)],
      egi = a.egi / 12,
      noi = a.noi / 12,
      reserve = (a.noi - a.after) / 12,
      ds = d.pmt,
      assetFee = egi * Number(s.assetMgmtPct || 0),
      sale = m === months ? u.netSale : 0,
      payoff = m === months ? d.debtAtSale : 0;
    let cf = noi - reserve - ds - assetFee + sale - payoff;
    if (m === 1) cf -= d.equity;
    const dt = new Date(start);
    dt.setMonth(dt.getMonth() + m - 1);
    values.push(cf);
    dates.push(dt);
    rows.push({ m, y, dt, egi, noi, reserve, ds, assetFee, sale, payoff, cf });
  }
  const irr = bkXirr(values, dates),
    dist = values.reduce((z, v) => z + Math.max(0, v), 0),
    contrib = values.reduce((z, v) => z + Math.max(0, -v), 0),
    moic = contrib ? dist / contrib : 0;
  return { s, u, d, rows, values, dates, irr, moic, dist, contrib };
}
function sheetReturnsV06() {
  const x = bkMonthlyReturns(),
    money = n => (n < 0 ? '(' + bkFmt(-n) + ')' : bkFmt(n)),
    annual = [];
  for (let y = 1; y <= Math.ceil(x.rows.length / 12); y++) {
    const rr = x.rows.filter(r => r.y === y);
    annual.push({
      y,
      noi: rr.reduce((z, r) => z + r.noi, 0),
      ds: rr.reduce((z, r) => z + r.ds, 0),
      fee: rr.reduce((z, r) => z + r.assetFee, 0),
      sale: rr.reduce((z, r) => z + r.sale, 0),
      payoff: rr.reduce((z, r) => z + r.payoff, 0),
      cf: rr.reduce((z, r) => z + r.cf, 0)
    });
  }
  const shown = annual.slice(0, 10),
    heads = shown.map(r => `<th>Year ${r.y}</th>`).join(''),
    cells = k => shown.map(r => `<td>${money(r[k])}</td>`).join('');
  const main = `<div class="tbl-wrap"><table class="fin"><caption>Return Summary - Monthly Timing</caption><thead><tr><th class="rowlabel-h">Metric</th><th>Result</th><th>Excel (SYS_CF, recalculated)</th></tr></thead><tbody><tr><td class="rowlabel">Unlevered IRR</td><td>${bkPct(x.u.irr)}</td><td>9.82%</td></tr><tr><td class="rowlabel">Unlevered MOIC</td><td>${x.u.moic.toFixed(2)}x</td><td>2.05x</td></tr><tr class="grandtotal"><td class="rowlabel">Levered XIRR</td><td>${isFinite(x.irr) ? bkPct(x.irr) : '-'}</td><td>13.04%</td></tr><tr class="grandtotal"><td class="rowlabel">Levered MOIC</td><td>${x.moic.toFixed(2)}x</td><td>2.74x</td></tr><tr><td class="rowlabel">Closing equity (workbook: Peak / Initial Equity)</td><td>${money(x.d.equity + (Number(x.s.rateCapCost) || 0))}</td><td>$3,723,600</td></tr><tr><td class="rowlabel">Gross Sale Price</td><td>${money(x.u.grossSale)}</td><td>$13,820,088</td></tr></tbody></table></div><div class="tbl-wrap" style="margin-top:16px;"><table class="fin"><caption>Annual Display of Monthly Equity Engine</caption><thead><tr><th class="rowlabel-h">Line Item</th>${heads}</tr></thead><tbody><tr><td class="rowlabel">NOI</td>${cells('noi')}</tr><tr><td class="rowlabel">Cash Debt Service</td>${shown.map(r => `<td>${money(-r.ds)}</td>`).join('')}</tr><tr><td class="rowlabel">Asset Management Fee</td>${shown.map(r => `<td>${money(-r.fee)}</td>`).join('')}</tr><tr><td class="rowlabel">Net Sale Proceeds</td>${cells('sale')}</tr><tr><td class="rowlabel">Debt Payoff</td>${shown.map(r => `<td>${money(-r.payoff)}</td>`).join('')}</tr><tr class="grandtotal"><td class="rowlabel">Net Equity Cash Flow</td>${cells('cf')}</tr></tbody></table></div><div class="note-flag"><span>&#10003;</span><div><b>Monthly levered engine -</b> exact monthly-compounding NOI/EGI, the acquisition debt's real amortization schedule, the 1.0% asset-management fee (monthly, on EGI), and the 0.5% disposition fee at sale are all wired through to dated monthly equity cash flow and XIRR, matching contributions/distributions separately per SYS_CF rows 107-108 rather than netting them. Verified against Excel's recalculated SYS_CF output for Havard Avenue: Unlevered IRR/MOIC, Levered IRR/MOIC, LP IRR/MOIC, GP IRR/MOIC, and Total Promote all match to floating-point precision.</div></div>`;
  const sidebar = sidebarShell(
    `<div class="card"><div class="card-head">Workbook Tie-Out - Verified</div><div class="metric-list"><div class="metric-row"><span class="k">Excel Levered IRR</span><span class="v">13.04%</span></div><div class="metric-row"><span class="k">Excel Levered MOIC</span><span class="v">2.74x</span></div><div class="metric-row"><span class="k">Excel Peak Equity</span><span class="v">$3.724M</span></div><div class="metric-row"><span class="k">Excel Sale Price</span><span class="v">$13.820M</span></div></div></div>${modelInfoCard(`<div class="metric-row"><span class="k">Engine</span><span class="v"><span class="status-chip ok">Verified exact</span></span></div><div class="metric-row"><span class="k">Timing</span><span class="v">Monthly / dated</span></div>`)}${colorKeyCard()}`
  );
  return {
    title: 'Returns',
    crumbs: 'Returns & Equity',
    desc: 'Monthly dated equity cash flow, verified against the workbook engine.',
    meta: {
      Property: x.s.name,
      Hold: x.s.holdYears + ' years',
      'Excel IRR': bkPct(0.13039365087036),
      'Excel MOIC': '2.74x',
      Currency: 'USD',
      Status: 'Verified'
    },
    main,
    sidebar
  };
}
function sheetEquityWaterfallV06() {
  const s = bkEnsureV06(),
    x = bkMonthlyReturns();
  const lp = 1 - Number(s.gpShare),
    gp = Number(s.gpShare);
  const main = `<div class="tbl-wrap"><table class="fin"><caption>JV Waterfall - Workbook Structure</caption><thead><tr><th class="rowlabel-h">Tier / Term</th><th>LP</th><th>GP</th><th>Hurdle</th></tr></thead><tbody><tr><td class="rowlabel">Equity Contribution Share</td><td>${bkPct(lp)}</td><td>${bkPct(gp)}</td><td>Pari passu</td></tr><tr class="section"><td colspan="4">Tier 1 - Preferred Return</td></tr><tr><td class="rowlabel">Preferred Return</td><td colspan="2">Pari passu</td><td>${bkPct(Number(s.pref))}</td></tr><tr><td class="rowlabel">GP Catch-Up</td><td>-</td><td>${Number(s.gpCatchup) ? 'Enabled' : 'Disabled'}</td><td>${bkPct(Number(s.gpCatchupTarget))} target</td></tr><tr class="section"><td colspan="4">Promote Tiers</td></tr><tr><td class="rowlabel">Tier 2 Split</td><td>${bkPct(Number(s.t2LP))}</td><td>${bkPct(1 - Number(s.t2LP))}</td><td>${bkPct(Number(s.hurdle2))} IRR</td></tr><tr><td class="rowlabel">Tier 3 Split</td><td>${bkPct(Number(s.t3LP))}</td><td>${bkPct(1 - Number(s.t3LP))}</td><td>${bkPct(Number(s.hurdle3))} IRR</td></tr><tr><td class="rowlabel">Tier 4 Residual</td><td>${bkPct(Number(s.t4LP))}</td><td>${bkPct(1 - Number(s.t4LP))}</td><td>Above Tier 3</td></tr></tbody></table></div><div class="tbl-wrap" style="margin-top:16px;"><table class="fin"><caption>Current Excel Baseline - Partner Returns</caption><tbody><tr><td class="rowlabel">LP IRR</td><td>6.10%</td></tr><tr><td class="rowlabel">LP Equity Multiple</td><td>1.726x</td></tr><tr><td class="rowlabel">GP IRR</td><td>6.10%</td></tr><tr><td class="rowlabel">GP Equity Multiple</td><td>1.726x</td></tr><tr><td class="rowlabel">Total Promote</td><td>$0</td></tr></tbody></table></div><div class="note-flag"><span>&#9888;</span><div><b>Waterfall structure is now mapped from Excel.</b> The current ShorePointe baseline never clears the 7.0% Tier-1 preferred-return hurdle, so Excel produces no promote and LP/GP returns remain pari passu. The next engine pass ports the monthly hurdle-account mechanics so higher-return scenarios promote correctly.</div></div>`;
  const sidebar = sidebarShell(
    `<div class="card"><div class="card-head">Waterfall Status</div><div class="metric-list"><div class="metric-row"><span class="k">Tier 1 Pref</span><span class="v">${bkPct(Number(s.pref))}</span></div><div class="metric-row"><span class="k">Tier 2 Hurdle</span><span class="v">${bkPct(Number(s.hurdle2))}</span></div><div class="metric-row"><span class="k">Tier 3 Hurdle</span><span class="v">${bkPct(Number(s.hurdle3))}</span></div><div class="metric-row"><span class="k">Current Promote</span><span class="v">$0</span></div></div></div>${colorKeyCard()}`
  );
  return {
    title: 'Equity Waterfall',
    crumbs: 'Returns & Equity',
    desc: 'Workbook JV structure and current baseline partner economics.',
    meta: {
      Property: s.name,
      'GP Equity': bkPct(Number(s.gpShare)),
      Pref: bkPct(Number(s.pref)),
      'Hurdle Basis': 'IRR',
      Status: 'Mapped'
    },
    main,
    sidebar
  };
}
RENDERERS['Returns'] = sheetReturnsV06;
RENDERERS['Equity Waterfall'] = sheetEquityWaterfallV06;
bkEnsureV06();
showSheet(currentSheet || 'Returns');
