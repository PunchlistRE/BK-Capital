// Deal Optimizer: every lever, the target-return solves and the hurdle chips on seeded flat-rent deals with fixed-rate amortizing debt, read from the page as a user sees them, and the engine's own figures for
// each lever at full precision. audit/optimizer_ref.py recomputes each from audit/model.py (an independent model of the acquisition engine) and compares.
//   node audit/optimizer_run.js index.html out.json
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const A = require(path.join(__dirname, 'deal.js')), B = require(path.join(__dirname, 'dealB.js'));
const html = path.resolve(process.argv[2] || 'index.html'), out = process.argv[3] || 'optimizer.json';
let seed = 20261210; const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const pick = a => a[Math.floor(rnd() * a.length)], between = (a, b) => a + rnd() * (b - a), r2 = x => Math.round(x * 100) / 100;
const STD = { cvRentGrowthStart: 'year2', cvOpexVariablePct: 0, cvLtvBasis: 'price', cvHurdleBasis: 'lp', cvBadDebtBasis: 'afterVacancy' };
const LEGACY = { cvRentGrowthStart: 'month1', cvOpexVariablePct: 0.4, cvLtvBasis: 'value', cvHurdleBasis: 'deal', cvBadDebtBasis: 'legacy' };
const deals = [{ name: 'fixture A', o: Object.assign({}, A, STD, { reverseSolveTargetIRR: 0.15, hurdleEM: 1.8, hurdleCoC: 0.06, hurdleDSCR: 1.25, hurdleNPVRate: 0.1, gpShare: 0.1 }) },
  { name: 'fixture B', o: Object.assign({}, B, LEGACY, { reverseSolveTargetIRR: 0.12, hurdleDSCR: 1.2 }) }];
for (let i = 0; i < 14; i++) {
  const units = pick([60, 120, 200]), avg = r2(between(1100, 2300)), gross = units * avg * 12, hy = pick([3, 5, 7, 10]);
  const o = Object.assign({}, A, pick([STD, LEGACY]), { name: 'Random ' + i, units, avgRent: avg, gsf: units * 850, holdYears: hy, taxes: gross * between(0.08, 0.13), insurance: gross * 0.03, utilities: gross * 0.045, rm: gross * 0.04, contract: gross * 0.02, payroll: gross * 0.04, turnover: gross * 0.01, marketing: gross * 0.005, ga: gross * 0.01,
    reserves: units * 300, purchasePrice: Math.round(gross * between(9, 13)), exitCap: pick([0.055, 0.06, 0.0675]), acqRate: between(0.05, 0.07), acqAmort: pick([25, 30]), acqLTV: between(0.6, 0.75), acqDSCR: between(1.2, 1.3), gpShare: pick([0.05, 0.1, 0.2]),
    rentGrowth: pick([0.02, 0.03]), opexGrowth: pick([0.025, 0.03]), vacancy: pick([0.04, 0.07]), saleCostPct: pick([0.01, 0.02]), closing: pick(['1/1/2027', '6/15/2027']) });
  const t = pick([0.1, 0.13, 0.16]); o.reverseSolveTargetIRR = t; if (rnd() < 0.7) o.hurdleEM = pick([1.5, 1.9, 2.4]); if (rnd() < 0.7) o.hurdleCoC = pick([0.04, 0.07]); if (rnd() < 0.7) o.hurdleDSCR = pick([1.2, 1.4]); if (rnd() < 0.7) o.hurdleNPVRate = pick([0.08, 0.12]);
  deals.push({ name: 'random deal ' + (i + 1), o });
}
const OPEX = ['taxes', 'insurance', 'utilities', 'rm', 'contract', 'payroll', 'turnover', 'marketing', 'ga', 'miscPerGSF'];
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 1200 } });
  await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort());
  await p.goto('file://' + html); await p.waitForTimeout(700);
  const res = [];
  for (const d of deals) {
    await p.evaluate(o => { document.documentElement.classList.add('bk-auth-ok'); bkCreateNewDeal(o); }, d.o);
    // the levers as the page defines them in its own header (price 5% / 10% lower, rents 3% / 5% higher, expenses 5% / 10% lower, hold -/+ 2 years, exit cap -/+ 0.25%), written out here from that description
    const levers = await p.evaluate(OPEXKEYS => { const s = bkLoad(), P = Number(s.purchasePrice), H = Number(s.holdYears), X = Number(s.exitCap), L = [];
      const opex = f => { const o = {}; OPEXKEYS.forEach(k => { if (Number(s[k]) > 0) o[k] = Number(s[k]) * f; }); return o; };
      L.push(['Purchase price: 5% lower', { purchasePrice: P * 0.95 }], ['Purchase price: 10% lower', { purchasePrice: P * 0.9 }], ['Rental income: rents 3% higher', { avgRent: Number(s.avgRent) * 1.03 }], ['Rental income: rents 5% higher', { avgRent: Number(s.avgRent) * 1.05 }],
        ['Operating expenses: expenses 5% lower', opex(0.95)], ['Operating expenses: expenses 10% lower', opex(0.9)]);
      if (H > 2) L.push(['Hold period: ' + (H - 2) + ' years', { holdYears: H - 2 }]); L.push(['Hold period: ' + (H + 2) + ' years', { holdYears: H + 2 }]);
      L.push(['Exit assumptions: exit cap 0.25% lower', { exitCap: X - 0.0025 }], ['Exit assumptions: exit cap 0.25% higher', { exitCap: X + 0.0025 }]);
      return L; }, OPEX);
    const runs = [];
    for (const [label, ov] of [['baseline', {}]].concat(levers)) {
      runs.push(await p.evaluate(ov => bkRunWith(ov, () => { const s = Object.assign({}, bkLoad()); delete s._history; const r = bkMonthlyReturns(), dd = bkDebt(); return { s, irr: r.irr, em: r.moic, dscr: dd.dscr, loan: dd.loan }; }), ov).then(x => Object.assign({ label }, x)));
    }
    await p.evaluate(() => { showSheet('Deal Optimizer'); }); await p.waitForTimeout(600);
    const page = await p.evaluate(() => {
      const tbls = [...document.querySelectorAll('#viewport table.bk-opt')]; const cap = t => (t.querySelector('caption') || {}).textContent || '';
      const base = tbls.find(t => cap(t) === 'Baseline deal'), lev = tbls.find(t => /Deal levers/.test(cap(t)));
      const rows = t => t ? [...t.querySelectorAll('tbody tr')].map(r => [...r.children].map(c => c.innerText.replace(/\s+/g, ' ').trim())) : [];
      const note = [...document.querySelectorAll('#viewport .bk-ds-note')].map(n => n.innerText).find(t => /To reach the/.test(t)) || '';
      const hur = [...document.querySelectorAll('#viewport table.bk-input-grid')].map(t => [...t.querySelectorAll('tbody tr')].map(r => [...r.children].map(c => c.innerText.replace(/\s+/g, ' ').trim()))).find(r => r.length && /target/i.test(r[0][0] || '')) || [];
      return { base: rows(base), lev: rows(lev), note, hurdles: hur }; });
    res.push({ name: d.name, state: runs[0].s, runs: runs.map(r => ({ label: r.label, s: r.s, irr: r.irr, em: r.em, dscr: r.dscr, loan: r.loan })), page });
  }
  fs.writeFileSync(out, JSON.stringify(res)); console.log('wrote ' + res.length + ' deals to ' + out); await b.close();
})();
