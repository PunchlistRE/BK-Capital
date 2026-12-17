// Punchlist Capital CRE App V0.4 - workbook-grounded acquisition debt sizing + amortization.
// Claude visual master remains untouched.
Object.assign(BK_BASE, {
  acqFeePct: 0.01,
  acqLTV: 0.65,
  acqLTC: 0.6,
  acqDSCR: 1.25,
  acqRate: 0.0675,
  acqAmort: 30,
  acqIO: 0,
  acqOrigFee: 0.01
});
function bkEnsureV04() {
  const s = bkLoad();
  let d = false;
  if (s.acqDebtYield === undefined) {
    s.acqDebtYield = 0;
    d = true;
  }
  if (s.debtEnabled === undefined) {
    s.debtEnabled = true;
    d = true;
  }
  ['acqFeePct', 'acqLTV', 'acqLTC', 'acqDSCR', 'acqRate', 'acqAmort', 'acqIO', 'acqOrigFee'].forEach(k => {
    if (s[k] === undefined) {
      s[k] = BK_BASE[k];
      d = true;
    }
  });
  if (d) bkSave(s);
  return s;
}
function bkPmt(rate, nper, pv) {
  if (!nper) return 0;
  if (!rate) return pv / nper;
  return (pv * rate) / (1 - Math.pow(1 + rate, -nper));
}
/* V29.11.1: this is the BOOT-TIME debt implementation and must NOT be removed.
   bk-functional-v04 calls showSheet() at module scope immediately below, which
   renders Debt and therefore calls bkDebt() before any later layer exists. The
   live post-boot implementation is bk-v2992-floating-rate-curve; this one is
   superseded only AFTER boot, which is not the same thing as dead code. */
function bkDebt() {
  const s = bkEnsureV04(),
    op = bkCalc();
  const basis = Number(s.purchasePrice) * (1 + Number(s.closingCostsPct) + bkAcqFeePct(s));
  const stab = Number(s.exitCap) > 0 ? op.noi / Number(s.exitCap) : 0;
  const byLTV = Number(s.acqLTV) * stab,
    byLTC = Number(s.acqLTC) > 0 ? Number(s.acqLTC) * basis : Infinity;
  const unitPmt = bkPmt(Number(s.acqRate) / 12, Number(s.acqAmort) * 12, 1);
  const byDSCR = Number(s.acqDSCR) > 0 && unitPmt > 0 ? op.noi / Number(s.acqDSCR) / (unitPmt * 12) : Infinity;
  const raw = Math.max(0, Math.min(byLTV, byLTC, byDSCR));
  const loan = Math.floor(raw / 1000) * 1000;
  const fee = loan * Number(s.acqOrigFee),
    pmt = bkPmt(Number(s.acqRate) / 12, Number(s.acqAmort) * 12, loan);
  const dscr = pmt ? op.noi / (pmt * 12) : 0;
  const ltv = stab ? loan / stab : 0,
    ltc = basis ? loan / basis : 0;
  let binding = 'LTV';
  const rounded = x => Math.floor(x / 1000) * 1000;
  if (rounded(byDSCR) === loan) binding = 'DSCR';
  else if (rounded(byLTC) === loan) binding = 'LTC';
  let bal = loan,
    months = [],
    rate = Number(s.acqRate) / 12,
    io = Math.round(Number(s.acqIO) * 12),
    hold = Math.round(Number(s.holdYears) * 12);
  for (let m = 1; m <= hold; m++) {
    const interest = bal * rate;
    let principal = 0,
      payment = 0;
    if (m <= io) {
      payment = interest;
    } else {
      payment = pmt;
      principal = Math.max(0, Math.min(bal, payment - interest));
    }
    bal = Math.max(0, bal - principal);
    months.push({ m, payment, interest, principal, balance: bal });
  }
  const annual = [];
  for (let y = 1; y <= Math.ceil(hold / 12); y++) {
    const a = months.slice((y - 1) * 12, y * 12);
    annual.push({
      y,
      payment: a.reduce((z, q) => z + q.payment, 0),
      interest: a.reduce((z, q) => z + q.interest, 0),
      principal: a.reduce((z, q) => z + q.principal, 0),
      ending: a.length ? a[a.length - 1].balance : bal
    });
  }
  const equity = basis + fee - loan;
  return {
    s,
    op,
    basis,
    stab,
    byLTV,
    byLTC,
    byDSCR,
    loan,
    fee,
    pmt,
    dscr,
    ltv,
    ltc,
    binding,
    months,
    annual,
    equity,
    debtAtSale: bal
  };
}
const _dealV03 = sheetDealUnderwrite;
sheetDealUnderwrite = function () {
  const o = _dealV03();
  o.main += `<div class="tbl-wrap" style="margin-top:16px;"><table class="fin"><caption>Acquisition Debt</caption><thead><tr><th class="rowlabel-h">Field</th><th>Value</th><th style="text-align:left">Units</th><th>Status</th></tr></thead><tbody>${bkInput('Acq Loan - Max LTV', 'acqLTV', '%', 'pct')}${bkInput('Acq Loan - Max LTC', 'acqLTC', '%', 'pct')}${bkInput('Acq Loan - Lender Min DSCR', 'acqDSCR', 'x')}${bkInput('Acq Loan - Rate', 'acqRate', '%', 'pct')}${bkInput('Acq Loan - Amortization', 'acqAmort', 'years')}${bkIOToggle('Acq Loan - Interest-Only', 'acqIO', 2)}${bkInput('Acq Loan - Origination Fee', 'acqOrigFee', '%', 'pct')}${bkInput('Acquisition Fee to Sponsor', 'acqFeePct', '% of price', 'pct')}</tbody></table></div>`;
  o.desc = 'All deal inputs - workbook-grounded assumptions through acquisition debt sizing.';
  return o;
};
function sheetDebt() {
  const d = bkDebt(),
    money = n => (n < 0 ? '(' + bkFmt(-n) + ')' : bkFmt(n));
  const main = `<div class="tbl-wrap"><table class="fin"><caption>Acquisition Loan - Constraint Sizing</caption><thead><tr><th class="rowlabel-h">Sizing Constraint</th><th>Amount ($)</th><th>Result</th></tr></thead><tbody><tr><td class="rowlabel">Max LTV × Stabilized Value</td><td>${money(d.byLTV)}</td><td>${d.binding === 'LTV' ? '<span class="status-chip warn">BINDING</span>' : '-'}</td></tr><tr><td class="rowlabel">Max LTC × Acquisition Basis</td><td>${money(d.byLTC)}</td><td>${d.binding === 'LTC' ? '<span class="status-chip warn">BINDING</span>' : '-'}</td></tr><tr><td class="rowlabel">Lender Min DSCR Constraint</td><td>${money(d.byDSCR)}</td><td>${d.binding === 'DSCR' ? '<span class="status-chip warn">BINDING</span>' : '-'}</td></tr><tr class="grandtotal"><td class="rowlabel">ACQUISITION LOAN AMOUNT</td><td>${money(d.loan)}</td><td><span class="status-chip pass">LIVE</span></td></tr><tr><td class="rowlabel">Origination Fee</td><td>${money(d.fee)}</td><td>${bkPct(Number(d.s.acqOrigFee))}</td></tr><tr><td class="rowlabel">Monthly Payment</td><td>${money(d.pmt)}</td><td>Amortizing</td></tr><tr><td class="rowlabel">Lender DSCR, Going-In</td><td>${d.dscr.toFixed(2)}x</td><td>Y1 ${bkDscrBasis('lender')} / Annual DS</td></tr><tr><td class="rowlabel">Actual LTV / LTC</td><td>${bkPct(d.ltv)} / ${bkPct(d.ltc)}</td><td>LTV / LTC</td></tr></tbody></table></div><div class="note-flag"><span>&#10003;</span><div><b>Workbook debt logic -</b> acquisition debt is sized as the minimum of LTV, LTC and lender DSCR, then rounded down to the nearest $1,000 exactly as the Excel Debt sheet does. Untouched ShorePointe assumptions size to $5,296,000 with the lender DSCR binding.</div></div>`;
  const sidebar = sidebarShell(
    `<div class="card"><div class="card-head">Debt Summary</div><div class="metric-list"><div class="metric-row"><span class="k">Stabilized Value</span><span class="v">$${bkFmt(d.stab)}</span></div><div class="metric-row"><span class="k">Acquisition Basis</span><span class="v">$${bkFmt(d.basis)}</span></div><div class="metric-row"><span class="k">Loan Amount</span><span class="v pos">$${bkFmt(d.loan)}</span></div><div class="metric-row"><span class="k">Binding Constraint</span><span class="v">${bkBindingName(d.binding)}</span></div><div class="metric-row"><span class="k">Closing equity</span><span class="v">$${bkFmt(d.equity + (Number((d.s || {}).rateCapCost) || 0))}</span></div><div class="metric-row"><span class="k">Debt at Sale</span><span class="v">$${bkFmt(d.debtAtSale)}</span></div></div></div>${modelInfoCard(`<div class="metric-row"><span class="k">Tab Group</span><span class="v">Debt</span></div><div class="metric-row"><span class="k">Engine</span><span class="v"><span class="status-chip pass">Live</span></span></div>`)}${colorKeyCard()}`
  );
  return {
    title: 'Debt',
    crumbs: 'Debt',
    desc: 'Live acquisition debt sizing - LTV, LTC and lender DSCR constraints.',
    meta: {
      Property: d.s.name,
      'Debt Type': 'Acquisition Loan',
      Binding: d.binding,
      Rate: bkPct(Number(d.s.acqRate)),
      Amortization: d.s.acqAmort + ' years',
      Status: 'Live'
    },
    main,
    sidebar
  };
}
function sheetDebtSchedule() {
  const d = bkDebt(),
    shown = d.annual,
    money = n => (n < 0 ? '(' + bkFmt(-n) + ')' : bkFmt(n)),
    heads = shown.map(a => `<th>Year ${a.y}</th>`).join(''),
    cells = k => shown.map(a => `<td>${money(a[k])}</td>`).join('');
  const main = `<div class="tbl-wrap"><table class="fin"><caption>Acquisition Debt Schedule - Annual Summary</caption><thead><tr><th class="rowlabel-h">Line Item</th>${heads}</tr></thead><tbody><tr><td class="rowlabel">Beginning Balance</td>${shown.map((a, i) => `<td>${money(i ? shown[i - 1].ending : d.loan)}</td>`).join('')}</tr><tr><td class="rowlabel">Debt Service</td>${cells('payment')}</tr><tr><td class="rowlabel">Interest Expense</td>${cells('interest')}</tr><tr><td class="rowlabel">Principal Amortization</td>${cells('principal')}</tr><tr class="grandtotal"><td class="rowlabel">Ending Balance</td>${cells('ending')}</tr></tbody></table></div>`;
  const sidebar = sidebarShell(
    `<div class="card"><div class="card-head">Schedule Metrics</div><div class="metric-list"><div class="metric-row"><span class="k">Initial Balance</span><span class="v">$${bkFmt(d.loan)}</span></div><div class="metric-row"><span class="k">Monthly Payment</span><span class="v">$${bkFmt(d.pmt)}</span></div><div class="metric-row"><span class="k">Debt at Sale</span><span class="v">$${bkFmt(d.debtAtSale)}</span></div></div></div>${colorKeyCard()}`
  );
  return {
    title: 'Debt Schedule',
    crumbs: 'Debt',
    desc: 'Live amortization schedule generated from acquisition debt assumptions.',
    meta: {
      Property: d.s.name,
      Rate: bkPct(Number(d.s.acqRate)),
      Amortization: d.s.acqAmort + ' years',
      Hold: d.s.holdYears + ' years',
      Currency: 'USD',
      Status: 'Live'
    },
    main,
    sidebar
  };
}
RENDERERS['Debt'] = sheetDebt;
RENDERERS['Debt Schedule'] = sheetDebtSchedule;
bkEnsureV04();
showSheet(currentSheet || 'Debt');
