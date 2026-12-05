// Dumps the debt engine's monthly schedule for a fixed set of loan structures (audit/debt_ref.py rebuilds each from the documented rules and compares).
//   node audit/debt_run.js index.html out.json
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const A = require(path.join(__dirname, 'deal.js'));
const html = path.resolve(process.argv[2] || 'index.html'), out = process.argv[3] || 'debt.json';
// a small seeded generator so the random cases are the same every run
let seed = 20261205; const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const pick = a => a[Math.floor(rnd() * a.length)];
const cases = [];
const add = (name, o) => cases.push({ name, o });
add('fixed amortizing', {});
add('fixed 5y term, 30y amort (balloon)', { repayType: 'Balloon', debtTerm: 5, acqAmort: 30 });
add('fully amortizing over 7y term', { repayType: 'Fully amortizing', debtTerm: 7, holdYears: 10 });
add('interest only', { repayType: 'Interest only' });
add('partial IO 2y, stated amort', { repayType: 'Partial interest only', acqIO: 2, acqAmort: 30, debtTerm: 7 });
add('partial IO 2y, remaining term', { repayType: 'Partial interest only', acqIO: 2, ioBasis: 'Remaining term', debtTerm: 7 });
add('IO then amortizing', { repayType: 'Interest only then amortizing', acqIO: 3, acqAmort: 25, debtTerm: 10, holdYears: 10 });
add('Actual/360', { debtDayCount: 'Actual/360' });
add('Actual/360 interest only', { debtDayCount: 'Actual/360', repayType: 'Interest only' });
add('Actual/365', { debtDayCount: 'Actual/365' });
add('floating flat', { debtRateType: 'Floating', debtIndexRate: 0.04, debtSpread: 0.025 });
add('floating drift, 6-month reset', { debtRateType: 'Floating', debtIndexRate: 0.04, debtSpread: 0.025, debtResetMonths: 6, debtIndexDrift: 0.005 });
add('floating drift, 5-month reset (resets straddle years)', { debtRateType: 'Floating', debtIndexRate: 0.04, debtSpread: 0.025, debtResetMonths: 5, debtIndexDrift: 0.01 });
add('floating, index floor and cap strike', { debtRateType: 'Floating', debtIndexRate: 0.01, debtSpread: 0.025, debtIndexFloor: 0.02, rateCapStrike: 0.05, debtIndexDrift: 0.02 });
add('floating, coupon floor and coupon cap', { debtRateType: 'Floating', debtIndexRate: 0.01, debtSpread: 0.02, debtFloor: 0.05, debtCap: 0.08, debtIndexDrift: 0.02 });
add('floating, saved annual curve', { debtRateType: 'Floating', debtIndexRate: 0.04, debtSpread: 0.03, debtIndexY1: 0.05, debtIndexY2: 0.045, debtIndexY3: 0.035, debtIndexDrift: 0.01 });
add('floating, curve with blank years', { debtRateType: 'Floating', debtIndexRate: 0.04, debtSpread: 0.03, debtIndexY2: 0.06, debtIndexDrift: 0.0025 });
add('floating, no index entered', { debtRateType: 'Floating', debtIndexRate: '', debtSpread: 0.03 });
add('floating IO Actual/360', { debtRateType: 'Floating', debtIndexRate: 0.04, debtSpread: 0.03, repayType: 'Interest only', debtDayCount: 'Actual/360', debtIndexDrift: -0.005 });
add('fixed SOFR-based keeps the fixed coupon', { debtRateType: 'Fixed (SOFR-based)', acqRate: 0.0569, debtIndexRate: 0.0394, debtSpread: 0.0175 });
add('3y term, two 12-month extensions exercised', { debtTerm: 3, holdYears: 6, debtExtCount: 2, debtExtMonths: 12, debtExtFeePct: 0.0025, debtExtUse: 1 });
add('3y term, extensions not exercised, hold past maturity', { debtTerm: 3, holdYears: 5, debtExtCount: 2, debtExtMonths: 12, debtExtFeePct: 0.0025 });
add('extension fee after hold ends is not charged', { debtTerm: 3, holdYears: 4, debtExtCount: 3, debtExtMonths: 12, debtExtFeePct: 0.005, debtExtUse: 1 });
add('exit fee at sale', { debtExitFeePct: 0.01 });
add('exit fee at early maturity (hold past term)', { debtTerm: 4, holdYears: 6, debtExitFeePct: 0.01 });
add('maturity inside hold, partial IO', { debtTerm: 5, holdYears: 8, repayType: 'Partial interest only', acqIO: 1, acqAmort: 30 });
add('origination and commitment fees', { acqOrigFee: 0.01, debtCommitFeePct: 0.005 });
add('LTC binding', { acqLTV: 0.95, acqLTC: 0.5, acqDSCR: 1.01 });
add('DSCR binding', { acqLTV: 0.95, acqLTC: 0, acqDSCR: 1.6 });
add('debt yield binding', { acqLTV: 0.95, acqLTC: 0, acqDSCR: 1.01, acqDebtYield: 0.12 });
add('interest-only sizing, Actual/360', { repayType: 'Interest only', acqLTV: 0.95, acqLTC: 0, acqDSCR: 1.3, debtDayCount: 'Actual/360' });
add('zero rate', { acqRate: 0 });
add('debt off', { debtEnabled: false });
for (let i = 0; i < 60; i++) {
  const o = { repayType: pick(['Fully amortizing', 'Interest only', 'Partial interest only', 'Balloon', 'Interest only then amortizing']), acqRate: 0.035 + rnd() * 0.05, acqAmort: pick([20, 25, 30]), acqIO: pick([0, 1, 2, 3]),
    debtTerm: pick([0, 3, 5, 7, 10]), holdYears: pick([3, 5, 7, 10]), debtDayCount: pick(['', '30/360', 'Actual/360', 'Actual/365']), acqLTV: 0.55 + rnd() * 0.25, acqDSCR: 1.15 + rnd() * 0.25 };
  if (rnd() < 0.5) o.ioBasis = pick(['Remaining term', 'Stated amortization']);
  if (rnd() < 0.5) Object.assign(o, { debtRateType: 'Floating', debtIndexRate: 0.02 + rnd() * 0.04, debtSpread: 0.015 + rnd() * 0.03, debtResetMonths: pick([1, 3, 6, 12]), debtIndexDrift: pick([-0.005, 0, 0.0025, 0.01]) });
  if (o.debtRateType && rnd() < 0.4) Object.assign(o, { debtIndexFloor: pick([0, 0.01, 0.03]), rateCapStrike: pick([0, 0.05, 0.07]), debtFloor: pick([0, 0.05]), debtCap: pick([0, 0.09]) });
  if (o.debtRateType && rnd() < 0.3) { o.debtIndexY1 = 0.03 + rnd() * 0.03; if (rnd() < 0.6) o.debtIndexY3 = 0.03 + rnd() * 0.03; }
  if (rnd() < 0.4) Object.assign(o, { debtExtCount: pick([1, 2, 3]), debtExtMonths: pick([6, 12]), debtExtFeePct: pick([0.0025, 0.005]), debtExtUse: 1 });
  if (rnd() < 0.3) o.debtExitFeePct = pick([0.005, 0.01]);
  add('random ' + (i + 1), o);
}
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
  await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort());
  await p.goto('file://' + html); await p.waitForTimeout(700);
  await p.evaluate(A => { document.documentElement.classList.add('bk-auth-ok'); bkCreateNewDeal(A); }, A);
  const res = [];
  for (const c of cases) {
    const r = await p.evaluate(o => bkRunWith(o, () => { const s = bkLoad(), d = bkDebt(), L = d.lifecycle;
      const keys = ['debtEnabled', 'repayType', 'ioBasis', 'acqRate', 'acqAmort', 'acqIO', 'debtTerm', 'holdYears', 'debtDayCount', 'debtRateType', 'debtIndexRate', 'debtSpread', 'debtResetMonths', 'debtIndexDrift', 'debtIndexFloor', 'rateCapStrike', 'debtFloor', 'debtCap',
        'debtExtUse', 'debtExtCount', 'debtExtMonths', 'debtExtFeePct', 'debtExitFeePct', 'acqLTV', 'acqLTC', 'acqDSCR', 'acqDebtYield', 'acqOrigFee', 'debtCommitFeePct', 'refiAtMaturity', 'prepayType', 'purchasePrice', 'closingCostsPct', 'exitCap', 'lenderNoiBasis'];
      const inp = {}; keys.forEach(k => { inp[k] = s[k]; }); for (let y = 1; y <= 10; y++) inp['debtIndexY' + y] = s['debtIndexY' + y];
      return { inp, loan: d.loan, fee: d.fee, binding: d.binding, byLTV: d.byLTV, byLTC: d.byLTC, byDSCR: d.byDSCR, byDebtYield: d.byDebtYield, dscrNoi: d.dscrNoi, basis: d.basis, stab: d.stab, ltvValue: d.ltvValue, coupon: d.coupon,
        maturity: L.maturityMonth, balloon: L.balloon, payoffAtSale: L.payoffAtSale, costs: L.costNotes, rows: L.combined.map(x => [x.m, x.beg, x.payment, x.interest, x.principal, x.balance, x.annualRate, x.payoff, x.draw]) }; }), c.o);
    res.push({ name: c.name, overrides: c.o, ...r });
  }
  fs.writeFileSync(out, JSON.stringify(res)); console.log('wrote ' + res.length + ' cases to ' + out); await b.close();
})();
