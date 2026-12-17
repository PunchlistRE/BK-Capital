// Punchlist Capital CRE App V0.3 - live unlevered annual property cash flow.
// Styling remains inherited from the locked Claude visual master.
BK_BASE.rentGrowth = 0.03;
BK_BASE.otherGrowth = 0.025;
BK_BASE.opexGrowth = 0.03;
BK_BASE.taxGrowth = 0.03;
BK_BASE.saleCostPct = 0.02;
function bkEnsureV03() {
  const s = bkLoad();
  let dirty = false;
  ['rentGrowth', 'otherGrowth', 'opexGrowth', 'taxGrowth', 'saleCostPct'].forEach(k => {
    if (s[k] === undefined) {
      s[k] = BK_BASE[k];
      dirty = true;
    }
  });
  if (dirty) bkSave(s);
  return s;
}
function bkIrr(cfs, guess = 0.1) {
  let r = guess;
  for (let j = 0; j < 80; j++) {
    let f = 0,
      df = 0;
    for (let i = 0; i < cfs.length; i++) {
      f += cfs[i] / Math.pow(1 + r, i);
      if (i) df -= (i * cfs[i]) / Math.pow(1 + r, i + 1);
    }
    if (Math.abs(df) < 1e-12) break;
    const nr = r - f / df;
    if (!isFinite(nr) || nr <= -0.9999) break;
    if (Math.abs(nr - r) < 1e-10) return nr;
    r = nr;
  }
  return r;
}
function bkAnnualCF() {
  const s = bkEnsureV03(),
    y1 = bkCalc(),
    n = Math.max(1, Math.min(15, Math.round(Number(s.holdYears) || 10))),
    arr = [];
  const fixedY1 =
    Number(s.insurance) +
    Number(s.utilities) +
    Number(s.rm) +
    Number(s.contract) +
    Number(s.payroll) +
    Number(s.turnover) +
    Number(s.marketing) +
    Number(s.ga) +
    y1.misc;
  for (let y = 1; y <= n; y++) {
    const rg = Math.pow(1 + Number(s.rentGrowth), y - 1),
      og = Math.pow(1 + Number(s.otherGrowth), y - 1),
      eg = Math.pow(1 + Number(s.opexGrowth), y - 1),
      tg = Math.pow(1 + Number(s.taxGrowth), y - 1);
    const res = y1.netRes * rg,
      comm = y1.netComm * Math.pow(1 + 0.025, y - 1),
      other = y1.other * og,
      egi = res + comm + other;
    const mgmt = egi * Number(s.mgmtPct);
    const expenses = Number(s.taxes) * tg + fixedY1 * eg + mgmt;
    const noi = egi - expenses,
      after = noi - Number(s.reserves) * eg;
    arr.push({ y, egi, expenses, noi, after });
  }
  const terminalNOI = arr[n - 1].noi * (1 + Number(s.rentGrowth));
  const grossSale = Number(s.exitCap) ? terminalNOI / Number(s.exitCap) : 0,
    saleCost = grossSale * Number(s.saleCostPct),
    netSale = grossSale - saleCost;
  const initial = -(Number(s.purchasePrice) * (1 + Number(s.closingCostsPct)));
  const cfs = [initial, ...arr.map((a, i) => a.after + (i === n - 1 ? netSale : 0))];
  const irr = bkIrr(cfs);
  const inflows = cfs.slice(1).reduce((a, b) => a + b, 0),
    moic = Math.abs(initial) ? inflows / Math.abs(initial) : 0;
  return { s, arr, terminalNOI, grossSale, saleCost, netSale, initial, cfs, irr, moic };
}
const _dealV02 = sheetDealUnderwrite;
sheetDealUnderwrite = function () {
  const o = _dealV02();
  o.main += `<div class="tbl-wrap" style="margin-top:16px;"><table class="fin"><caption>Growth & Sale Assumptions</caption><thead><tr><th class="rowlabel-h">Field</th><th>Value</th><th style="text-align:left">Units</th><th>Status</th></tr></thead><tbody>${bkInput('Market Rent Growth - Stabilized', 'rentGrowth', '%/yr', 'pct')}${bkInput('Other Income Growth', 'otherGrowth', '%/yr', 'pct')}${bkInput('Operating Expense Growth', 'opexGrowth', '%/yr', 'pct')}${bkInput('Assessed Value / Tax Growth', 'taxGrowth', '%/yr', 'pct')}${bkInput('Cost of Sale', 'saleCostPct', '% of gross', 'pct')}</tbody></table></div>`;
  o.desc = 'All deal inputs - workbook-grounded live assumptions through unlevered Property CF.';
  return o;
};
sheetPropertyCF = function () {
  const x = bkAnnualCF(),
    money = n => (n < 0 ? '(' + bkFmt(-n) + ')' : bkFmt(n)),
    shown = x.arr.slice(0, Math.min(10, x.arr.length));
  const heads = shown.map(a => `<th>Year ${a.y}</th>`).join('');
  const total = k => x.arr.reduce((z, a) => z + a[k], 0);
  const vals = k => shown.map(a => `<td>${money(a[k])}</td>`).join('');
  const main = `<div class="tbl-wrap"><table class="fin"><caption>Property Operating Cash Flow - Annual</caption><thead><tr><th class="rowlabel-h">Line Item</th><th>Total</th>${heads}</tr></thead><tbody><tr class="section"><td colspan="${shown.length + 2}">Property Operations</td></tr><tr><td class="rowlabel">Effective Gross Income</td><td>${money(total('egi'))}</td>${vals('egi')}</tr><tr><td class="rowlabel">Total Operating Expenses</td><td>${money(-total('expenses'))}</td>${shown.map(a => `<td>${money(-a.expenses)}</td>`).join('')}</tr><tr class="subtotal"><td class="rowlabel">NOI Before Reserves</td><td>${money(total('noi'))}</td>${vals('noi')}</tr><tr><td class="rowlabel">Replacement Reserves</td><td>${money(-(total('noi') - total('after')))}</td>${shown.map(a => `<td>${money(-(a.noi - a.after))}</td>`).join('')}</tr><tr class="grandtotal"><td class="rowlabel">NOI After Reserves</td><td>${money(total('after'))}</td>${vals('after')}</tr><tr class="section"><td colspan="${shown.length + 2}">Acquisition & Sale</td></tr><tr><td class="rowlabel">Initial Acquisition + Closing Costs</td><td>${money(x.initial)}</td><td>${money(x.initial)}</td>${shown
    .slice(1)
    .map(() => '<td>-</td>')
    .join(
      ''
    )}</tr><tr><td class="rowlabel">Gross Sale Price</td><td>${money(x.grossSale)}</td>${shown.map((a, i) => `<td>${i === shown.length - 1 && x.arr.length === shown.length ? money(x.grossSale) : '-'}</td>`).join('')}</tr><tr><td class="rowlabel">Cost of Sale</td><td>${money(-x.saleCost)}</td>${shown.map((a, i) => `<td>${i === shown.length - 1 && x.arr.length === shown.length ? money(-x.saleCost) : '-'}</td>`).join('')}</tr><tr class="subtotal"><td class="rowlabel">Net Sales Proceeds</td><td>${money(x.netSale)}</td>${shown.map((a, i) => `<td>${i === shown.length - 1 && x.arr.length === shown.length ? money(x.netSale) : '-'}</td>`).join('')}</tr></tbody></table></div><div class="note-flag"><span>&#10003;</span><div><b>V0.3 live Property CF -</b> this page is now driven by the editable deal assumptions. It uses the workbook's annual growth, hold, exit-cap and cost-of-sale conventions. The workbook itself remains the certification source while monthly timing/lease-cohort logic is ported next.</div></div>`;
  const sidebar = sidebarShell(
    `<div class="card"><div class="card-head">Key Metrics (Unlevered)</div><div class="metric-list"><div class="metric-row"><span class="k">Acquisition Basis</span><span class="v">$${bkFmt(-x.initial)}</span></div><div class="metric-row"><span class="k">Year 1 NOI</span><span class="v">$${bkFmt(x.arr[0].noi)}</span></div><div class="metric-row"><span class="k">Exit Cap Rate</span><span class="v">${bkPct(Number(x.s.exitCap))}</span></div><div class="metric-row"><span class="k">Gross Sale Price</span><span class="v">$${bkFmt(x.grossSale)}</span></div><div class="metric-row"><span class="k">Net Sales Proceeds</span><span class="v">$${bkFmt(x.netSale)}</span></div><div class="metric-row"><span class="k">Unlevered IRR</span><span class="v pos">${bkPct(x.irr)}</span></div><div class="metric-row"><span class="k">Unlevered MOIC</span><span class="v pos">${x.moic.toFixed(2)}x</span></div></div></div>${modelInfoCard(`<div class="metric-row"><span class="k">Tab Group</span><span class="v">Property Ops</span></div><div class="metric-row"><span class="k">Engine</span><span class="v"><span class="status-chip pass">Live</span></span></div>`)}${colorKeyCard()}`
  );
  return {
    title: 'Property CF',
    crumbs: 'Property Operations',
    desc: 'Live unlevered annual property cash flow driven by Deal Underwrite.',
    meta: {
      Property: x.s.name,
      'Asset Class': x.s.propertyType,
      Location: x.s.location,
      Hold: x.arr.length + ' years',
      Currency: 'USD',
      Status: 'Live'
    },
    main,
    sidebar
  };
};
bkEnsureV03();
showSheet(currentSheet || 'Deal Underwrite');
