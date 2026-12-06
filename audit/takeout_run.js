// Development takeout: the permanent loan sized at stabilization (loan to value, DSCR and debt yield on the forward NOI), its fee, the construction payoff, the proceeds or the equity called, the permanent schedule,
// the loan held to the sale when there is no takeout, and the monthly returns through all of it, on seeded development deals. audit/takeout_ref.py recomputes each from the documented rules and compares.
// The forward NOI at the refinance and the construction facility's balance at stabilization are the engine's (the first is the operating curve, the second is checked by audit/su_dev_ref.py).
//   node audit/takeout_run.js index.html out.json
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const V = require(path.join(__dirname, 'devdeal.js'));
const html = path.resolve(process.argv[2] || 'index.html'), out = process.argv[3] || 'takeout.json';
let seed = 20270102; const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const pick = a => a[Math.floor(rnd() * a.length)], between = (a, b) => a + rnd() * (b - a);
const PSF = { devBudgetMode: 'PSF', hardPsf: 190, hardContPct: 0.05, softPsf: 45, ffePerUnit: 3500 };
const PERM = { refiAtStab: 1, permLTV: 0.65, permDSCR: 1.25, permDebtYield: 0, permRate: 0.0625, permAmort: 30, permIO: 0, permOrigFee: 0.01 };
const deals = [{ name: 'fixture', o: Object.assign({}, V) }]; const named = (name, o) => deals.push({ name, o: Object.assign({}, V, PSF, PERM, o) });
named('permanent loan, defaults', {}); named('LTV binding', { permLTV: 0.4, permDSCR: 1.05 }); named('DSCR binding', { permLTV: 0.9, permDSCR: 1.6 });
named('debt yield binding', { permLTV: 0.9, permDSCR: 1.05, permDebtYield: 0.12 }); named('interest-only period', { permIO: 3 }); named('interest-only longer than the hold', { permIO: 20 });
named('zero rate', { permRate: 0 }); named('no origination fee', { permOrigFee: 0 }); named('short amortization', { permAmort: 10 });
named('permanent loan smaller than the facility (equity called)', { permLTV: 0.3, permDSCR: 1.05 }); named('permanent loan larger than the facility (cash out)', { permLTV: 0.9, permDSCR: 1.05 });
named('no takeout: facility held to the sale', { refiAtStab: 0 }); named('no takeout and no facility', { refiAtStab: 0, conLTC: 0 });
named('sale before stabilization', { holdYears: 2 }); named('sale at stabilization', { holdYears: 3 }); named('sale shortly after stabilization', { holdYears: 4 });
named('exit cap blank (6% used)', { exitCap: '' });
for (let i = 0; i < 40; i++) {
  const o = { hardPsf: between(150, 260), softPsf: between(30, 70), purchasePrice: Math.round(between(3, 9) * 1e6), conRate: between(0.055, 0.095), conLTC: pick([0.5, 0.65, 0.75]), conOrigFee: pick([0, 0.01]),
    predevMonths: pick([0, 4, 6]), constructionMonths: pick([14, 18, 24]), leaseupMonths: pick([6, 12, 18]), holdYears: pick([2, 3, 4, 5, 6, 8]), refiAtStab: pick([0, 1, 1, 1]), exitCap: pick([0.05, 0.0525, 0.06]),
    permLTV: between(0.4, 0.8), permDSCR: pick([0, 1.15, 1.3, 1.5]), permDebtYield: pick([0, 0, 0.09, 0.11]), permRate: between(0.045, 0.075), permAmort: pick([20, 25, 30]), permIO: pick([0, 0, 1, 2, 4]), permOrigFee: pick([0, 0.005, 0.01]) };
  deals.push({ name: 'random dev ' + (i + 1), o: Object.assign({}, V, PSF, o) });
}
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 1200 } });
  await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort());
  await p.goto('file://' + html); await p.waitForTimeout(700);
  const res = [];
  for (const d of deals) {
    const got = await p.evaluate(o => { document.documentElement.classList.add('bk-auth-ok'); bkCreateNewDeal(o); const s = Object.assign({}, bkLoad()); delete s._history; let x, F, r; try { x = bkDevTakeoutV11(); F = bkFundingSummary(); r = bkMonthlyReturns(); } catch (e) { return { error: String(e) }; }
      const sc = {}; Object.keys(s).forEach(k => { const v = s[k]; if (v === null || typeof v !== 'object') sc[k] = v; });
      const xs = {}; ['stab', 'hold', 'noi', 'stabVal', 'ltvCap', 'dscrLoan', 'dyLoan', 'bindingTest', 'permLoan', 'permFee', 'conPayoff', 'refiProceeds', 'refiShortfall', 'permPmt', 'permDebtAtSale', 'devEquity', 'takeoutInHold', 'conHeldToSale', 'conHeldBalance', 'conIOPayment', 'commit', 'equityTotal'].forEach(k => xs[k] = x[k]);
      return { s: sc, x: xs, sched: (x.permSchedule || []).map(z => ({ mo: z.mo, interest: z.interest, principal: z.principal, payment: z.payment, end: z.end })), monthEnds: x.months.map(z => z.end),
        rows: r.rows.map(q => ({ m: q.m, ds: q.ds, refi: q.refi, refiEq: q.refiEq, payoff: q.payoff })), fs: { takeoutEquity: F.takeoutEquity, takeoutShortfall: F.takeoutShortfall, takeoutInHold: F.takeoutInHold } }; }, d.o);
    res.push(Object.assign({ name: d.name }, got));
  }
  fs.writeFileSync(out, JSON.stringify(res)); console.log('wrote ' + res.length + ' deals to ' + out); await b.close();
})();
