// Refinance at maturity, balloon equity and prepayment premiums on seeded flat-rent acquisition deals: the refinance loan's sizing at the maturity month, its fee, proceeds or shortfall, its payment schedule, the
// payoff at the sale, the prepayment premium and exit fee when the loan is repaid before maturity, and the common equity's monthly cash flow and returns through all of it.
// audit/maturity_ref.py recomputes each from the documented rules and compares.
//   node audit/maturity_run.js index.html out.json
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const A = require(path.join(__dirname, 'deal.js'));
const html = path.resolve(process.argv[2] || 'index.html'), out = process.argv[3] || 'maturity.json';
let seed = 20261230; const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const pick = a => a[Math.floor(rnd() * a.length)], between = (a, b) => a + rnd() * (b - a), r2 = x => Math.round(x * 100) / 100;
const STD = { cvRentGrowthStart: 'year2', cvOpexVariablePct: 0, cvLtvBasis: 'price', cvHurdleBasis: 'lp', cvBadDebtBasis: 'afterVacancy' };
const LEGACY = { cvRentGrowthStart: 'month1', cvOpexVariablePct: 0.4, cvLtvBasis: 'value', cvHurdleBasis: 'deal', cvBadDebtBasis: 'legacy' };
const deals = []; const named = (name, o) => deals.push({ name, o: Object.assign({}, A, o) });
const REFI = { refiAtMaturity: 1, debtTerm: 5, holdYears: 10, refiRate: 0.062, refiAmort: 30, refiLTV: 0.65, refiDSCR: 1.25, refiOrigFee: 0.01, refiCapRate: 0.06 };
named('refinance at maturity', REFI);
named('refinance, LTV binding', Object.assign({}, REFI, { refiLTV: 0.4, refiDSCR: 1.05 }));
named('refinance, DSCR binding', Object.assign({}, REFI, { refiLTV: 0.9, refiDSCR: 1.6 }));
named('refinance cap rate blank (uses the exit cap)', Object.assign({}, REFI, { refiCapRate: '' }));
named('refinance loan smaller than the balloon (equity called)', Object.assign({}, REFI, { refiLTV: 0.3, refiDSCR: 1.05 }));
named('refinance loan larger than the balloon (cash out)', Object.assign({}, REFI, { refiLTV: 0.8, refiDSCR: 1.1 }));
named('refinance, lender NOI after reserves', Object.assign({}, REFI, { lenderNoiBasis: 'after' }));
named('refinance, interest-only first loan', Object.assign({}, REFI, { repayType: 'Interest only' }));
named('refinance, balloon first loan', Object.assign({}, REFI, { repayType: 'Balloon' }));
named('refinance in the last month of the hold', Object.assign({}, REFI, { holdYears: 6, debtTerm: 5 }));
named('maturity at the end of the hold (no refinance event)', Object.assign({}, REFI, { holdYears: 5, debtTerm: 5 }));
named('maturity after the hold', Object.assign({}, REFI, { holdYears: 4, debtTerm: 5 }));
named('balloon due, no refinance (equity called)', Object.assign({}, REFI, { refiAtMaturity: 0 }));
named('balloon due, no refinance, exit fee', Object.assign({}, REFI, { refiAtMaturity: 0, debtExitFeePct: 0.01 }));
named('refinance, exit fee on the first loan', Object.assign({}, REFI, { debtExitFeePct: 0.01 }));
named('debt off with refinance requested', Object.assign({}, REFI, { debtEnabled: false }));
const PRE = { debtTerm: 10, holdYears: 5 };
named('prepayment: none (open)', Object.assign({}, PRE, { prepayType: 'Open' }));
named('prepayment: fixed 2%', Object.assign({}, PRE, { prepayType: 'Fixed prepayment penalty', prepayPct: 0.02 }));
named('prepayment: custom 1.5%', Object.assign({}, PRE, { prepayType: 'Custom', prepayPct: 0.015 }));
for (const yr of [1, 2, 3, 4, 5]) named('prepayment: step-down, sale in year ' + yr, { prepayType: 'Step-down', prepaySteps: '5, 4, 3, 2, 1', debtTerm: 10, holdYears: yr });
named('prepayment: step-down past the last step', { prepayType: 'Step-down', prepaySteps: '3, 2', debtTerm: 10, holdYears: 5 });
named('prepayment: yield maintenance', Object.assign({}, PRE, { prepayType: 'Yield maintenance', prepayTreasury: 0.04, acqRate: 0.065, prepayPct: 0.01 }));
named('prepayment: yield maintenance, floor binds', Object.assign({}, PRE, { prepayType: 'Yield maintenance', prepayTreasury: 0.0625, acqRate: 0.065, prepayPct: 0.02 }));
named('prepayment: yield maintenance, Treasury above the coupon', Object.assign({}, PRE, { prepayType: 'Yield maintenance', prepayTreasury: 0.08, acqRate: 0.065 }));
named('prepayment: yield maintenance, Treasury from the index', Object.assign({}, PRE, { prepayType: 'Yield maintenance', debtIndexRate: 0.045, acqRate: 0.065 }));
named('prepayment: defeasance', Object.assign({}, PRE, { prepayType: 'Defeasance', prepayTreasury: 0.04, acqRate: 0.065, defeaseCostPct: 0.006 }));
named('prepayment: defeasance, default cost', Object.assign({}, PRE, { prepayType: 'Defeasance', prepayTreasury: 0.04, acqRate: 0.065 }));
named('prepayment: open window before maturity', { prepayType: 'Fixed prepayment penalty', prepayPct: 0.03, prepayOpenMonths: 24, debtTerm: 6, holdYears: 5 });
named('prepayment: inside the open window', { prepayType: 'Fixed prepayment penalty', prepayPct: 0.03, prepayOpenMonths: 24, debtTerm: 6, holdYears: 4 });
named('prepayment premium and exit fee together', Object.assign({}, PRE, { prepayType: 'Fixed prepayment penalty', prepayPct: 0.02, debtExitFeePct: 0.005 }));
for (let i = 0; i < 60; i++) {
  const units = pick([60, 120, 200]), avg = r2(between(1100, 2300)), gross = units * avg * 12, term = pick([3, 4, 5, 7, 10]), hy = pick([2, 4, 5, 6, 8, 10, 12]);
  const o = Object.assign({}, A, pick([STD, LEGACY]), { name: 'Random ' + i, units, avgRent: avg, gsf: units * 850, holdYears: hy, debtTerm: term, taxes: gross * between(0.08, 0.13), insurance: gross * 0.03, utilities: gross * 0.045, rm: gross * 0.04, contract: gross * 0.02, payroll: gross * 0.04, turnover: gross * 0.01, marketing: gross * 0.005, ga: gross * 0.01, miscPerGSF: 0,
    reserves: units * 300, purchasePrice: Math.round(gross * between(8, 13)), exitCap: pick([0.055, 0.0675, 0.075]), acqRate: between(0.045, 0.07), acqAmort: pick([25, 30]), acqLTV: between(0.55, 0.75), acqDSCR: pick([1.2, 1.3]), gpShare: pick([0.05, 0.1]),
    vacancy: pick([0.04, 0.08]), rentGrowth: pick([0.02, 0.03]), saleCostPct: pick([0.01, 0.02]), assetMgmtPct: pick([0, 0.01]), dispositionFeePct: pick([0, 0.01]), closing: pick(['1/1/2027', '6/15/2027']) });
  if (rnd() < 0.55) Object.assign(o, { refiAtMaturity: 1, refiRate: between(0.05, 0.075), refiAmort: pick([25, 30]), refiLTV: between(0.4, 0.8), refiDSCR: pick([0, 1.15, 1.3]), refiOrigFee: pick([0, 0.005, 0.01]), refiCapRate: pick(['', 0.055, 0.065]) });
  if (rnd() < 0.3) { o.repayType = pick(['Interest only', 'Balloon', 'Fully amortizing', 'Partial interest only']); if (o.repayType === 'Partial interest only') o.acqIO = pick([1, 2]); }
  if (rnd() < 0.3) o.debtExitFeePct = pick([0.005, 0.01]);
  if (rnd() < 0.35 && term > hy) { o.prepayType = pick(['Fixed prepayment penalty', 'Step-down', 'Yield maintenance', 'Defeasance', 'Custom']); Object.assign(o, { prepayPct: pick([0, 0.01, 0.03]), prepaySteps: '5,4,3,2,1', prepayTreasury: pick([0.03, 0.045, 0.06]), defeaseCostPct: pick([0, 0.005]), prepayOpenMonths: pick([0, 0, 12]) }); }
  deals.push({ name: 'random deal ' + (i + 1), o });
}
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 1200 } });
  await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort());
  await p.goto('file://' + html); await p.waitForTimeout(700);
  const res = [];
  for (const d of deals) {
    const got = await p.evaluate(o => { document.documentElement.classList.add('bk-auth-ok'); bkCreateNewDeal(o); const s = Object.assign({}, bkLoad()); delete s._history;
      const dd = bkDebt(), r = bkMonthlyReturns(), L = dd.lifecycle; const rf = L.refi;
      return { s, debt: { loan: dd.loan, fee: dd.fee, basis: dd.basis, ltvValue: dd.ltvValue, dscrNoi: dd.dscrNoi, debtEnabled: dd.debtEnabled, coupon: dd.coupon, equity: dd.equity },
        L: { maturity: L.maturityMonth, hold: L.holdMonths, preExit: L.preExit, balloon: L.balloon, payoffAtSale: L.payoffAtSale, refi: rf ? { month: rf.month, loan: rf.loan, fee: rf.fee, rate: rf.rate, amort: rf.amort, pmt: rf.pmt, value: rf.value, cap: rf.cap, byLTV: rf.byLTV, byDSCR: rf.byDSCR, noi: rf.noi, binding: rf.binding } : null,
          flows: { ds: L.flows.ds, refiProceeds: L.flows.refiProceeds, refiShortfall: L.flows.refiShortfall, balloonEquity: L.flows.balloonEquity, loanCosts: L.flows.loanCosts }, notes: L.costNotes, refiMonths: (L.refiMonths || []).map(x => ({ m: x.m, payment: x.payment, interest: x.interest, principal: x.principal, balance: x.balance })), fundedBy: L.fundedBy },
        rows: r.rows.map(x => ({ m: x.m, noi: x.noi, reserve: x.reserve, assetFee: x.assetFee, sale: x.sale, dispoFee: x.dispoFee, capex: x.capex, ds: x.ds, payoff: x.payoff, refi: x.refi, refiEq: x.refiEq, balloonEq: x.balloonEq, loanCost: x.loanCost, cf: x.cf, eqDraw: x.eqDraw, wfContrib: x.wfContrib, wfDist: x.wfDist })),
        irr: r.irr, moic: r.moic, contrib: r.contrib, dist: r.dist, xv: r.xirrValues, xd: r.xirrDates.map(x => new Date(x).toISOString().slice(0, 10)) }; }, d.o);
    res.push(Object.assign({ name: d.name }, got));
  }
  fs.writeFileSync(out, JSON.stringify(res)); console.log('wrote ' + res.length + ' deals to ' + out); await b.close();
})();
