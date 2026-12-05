// Runs the Hold & Disposition analysis (bkHold) on seeded random deals (an existing loan with or without amortization and maturity inside or outside the hold, a value entered or derived from a cap rate,
// capital items, a cost basis with depreciation recapture, blank inputs) and dumps every figure for audit/hold_ref.py.
//   node audit/hold_run.js index.html out.json
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const A = require(path.join(__dirname, 'deal.js'));
const html = path.resolve(process.argv[2] || 'index.html'), out = process.argv[3] || 'hold.json';
let seed = 20261209; const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const pick = a => a[Math.floor(rnd() * a.length)], between = (a, b) => a + rnd() * (b - a), r2 = x => Math.round(x * 100) / 100;
const cases = [];
for (let c = 0; c < 90; c++) {
  const units = pick([24, 60, 120, 200]), avgRent = r2(between(1100, 2400)), gross = units * avgRent * 12;
  const hy = pick([2, 3, 5, 7, 10]), closingY = pick([2026, 2027]);
  const o = { units, avgRent, vacancy: pick([0.04, 0.07]), badDebtPct: pick([0, 0.01]), lossToLeasePct: pick([0, 0.01]), concessionPct: pick([0, 0.005]), otherIncomePerUnit: pick([0, 400]), gsf: units * 850, miscPerGSF: pick([0, 0.2]),
    taxes: gross * between(0.08, 0.13), insurance: gross * between(0.02, 0.04), utilities: gross * between(0.03, 0.06), rm: gross * between(0.03, 0.05), contract: gross * between(0.01, 0.03), payroll: gross * between(0.02, 0.06), turnover: gross * 0.01, marketing: gross * 0.005, ga: gross * 0.01,
    mgmtPct: pick([0.03, 0.04]), reserves: units * pick([0, 250, 400]), rentGrowth: pick([0.02, 0.03, 0.035]), opexGrowth: pick(['', 0.025, 0.03]), exitCap: pick([0.055, 0.0625, 0.07]), saleCostPct: pick([0.01, 0.02, 0.03, '']),
    holdYears: hy, closing: pick([closingY + '-01-15', closingY + '-06-30']), dealType: 'Acquisition', revenueBasis: 'AVERAGE RENT', rentRoll: [], commLeaseModel: false,
    exLoanBalance: pick([0, gross * 3.5, gross * 5, '']), exLoanRate: pick([0, 0.0425, 0.0575]), exLoanAmort: pick([0, 3, 5, 25, 30, '']), exPrepay: pick([0, 40000, '']),
    holdDiscRate: pick(['', 0.07, 0.09, 0.12]), reverseSolveTargetIRR: pick(['', 0.12]), capex: rnd() < 0.5 ? [{ name: 'Roof', month: (closingY + 1) + '-03', amount: 120000 }, { name: 'Lobby', month: (closingY + 3) + '-09', amount: 60000 }] : [] };
  if (rnd() < 0.5) o.currentValue = gross * between(8, 13); else o.valCapRate = pick([0.055, 0.0625, 0.07]);
  if (rnd() < 0.3) o.valDate = pick(['2027-03-01', '6/1/2027']);
  if (o.exLoanBalance) o.exLoanMaturity = pick(['', (closingY + 1) + '-06-30', '12/31/' + (closingY + 4), (closingY + 12) + '-01-31', (closingY - 1) + '-01-31', '6/30/' + (closingY + hy)]);
  if (rnd() < 0.55) { o.holdTaxBasis = gross * between(5, 9); o.holdAccumDep = pick([0, gross * 1.2, gross * 2.5]); o.holdAnnualDep = pick([0, gross * 0.18]); if (rnd() < 0.4) { o.depRecaptureRate = pick([0.25, 0.2]); o.capGainsRate = pick([0.15, 0.2, 0.238]); } }
  cases.push({ name: 'hold ' + (c + 1), o });
}
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
  await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort());
  await p.goto('file://' + html); await p.waitForTimeout(700);
  await p.evaluate(A => { document.documentElement.classList.add('bk-auth-ok'); bkCreateNewDeal(A); }, A);
  const res = [];
  for (const c of cases) {
    const eng = await p.evaluate(o => bkRunWith(o, () => { const st = Object.assign({}, bkLoad()); delete st._history; const r = bkHold(bkLoad()); const cs = x => x && { irr: x.irr, npv: x.npv, multiple: x.multiple, profit: x.profit, flows: x.flows, exit: { price: x.exit.price, costs: x.exit.costs, payoff: x.exit.payoff, tax: x.exit.tax, net: x.exit.net } };
      return { state: st, ok: !!r.ok, missing: r.missing, value: r.value, disc: r.disc, N: r.N, now: r.now && { price: r.now.price, costs: r.now.costs, payoff: r.now.payoff, tax: r.now.tax, net: r.now.net }, maturityMonth: r.maturityMonth,
        yrs: r.yrs.map(y => [y.egi, y.opex, y.noi, y.reserves, y.capex, y.ds, y.interest, y.balloon, y.cf]), hold: cs(r.hold), byYear: r.byYear && r.byYear.map(cs), call: r.call, breakEvenCap: r.breakEvenCap, grid: r.sens && r.sens.grid, caps: r.sens && r.sens.caps, growth: r.sens && r.sens.growth,
        checks: r.checks && r.checks.map(k => k.ok), calc: { egi: r.calc.egi, total: r.calc.total, noi: r.calc.noi, after: r.calc.after } }; }), c.o);
    res.push({ name: c.name, o: c.o, eng });
  }
  fs.writeFileSync(out, JSON.stringify(res)); console.log('wrote ' + res.length + ' cases to ' + out); await b.close();
})();
