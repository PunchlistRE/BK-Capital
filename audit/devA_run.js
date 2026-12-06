// Development Stage A: the cost schedule (draw curves), the budget totals behind it, the lease-up deficit, the construction-interest estimate and the forward NOI at stabilization,
// on seeded development deals. audit/devA_ref.py recomputes each from the documented rules and the deal inputs alone and compares. Production code is not changed.
//   node audit/devA_run.js index.html out.json
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const V = require(path.join(__dirname, 'devdeal.js'));
const html = path.resolve(process.argv[2] || 'index.html'), out = process.argv[3] || 'devA.json';
let seed = 20261230; const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const pick = a => a[Math.floor(rnd() * a.length)], between = (a, b) => a + rnd() * (b - a), r2 = x => Math.round(x * 100) / 100;
const PSF = { devBudgetMode: 'PSF', hardPsf: 190, hardContPct: 0.05, softPsf: 45, ffePerUnit: 3500 };
const LINES = n => ({ devBudgetMode: 'LINES', budgetLines: n });
const deals = []; const named = (name, o) => deals.push({ name, o: Object.assign({}, V, o) });
// SOURCE mode (the fixture's own): the cost ladders, the calibration to the source budget, the 28 / 62 / 10 soft-cost split
named('fixture, SOURCE budget, straight lines', {});
named('SOURCE, S-curves steep 9', { hardCurveMethod: 'S-Curve', hardCurveSteepness: 9, softConMethod: 'S-Curve', softConSteepness: 9 });
named('SOURCE, S-curves steep 1', { hardCurveMethod: 'S-Curve', hardCurveSteepness: 1, softConMethod: 'S-Curve', softConSteepness: 1 });
named('SOURCE, S-curve steep 5, short construction', { hardCurveMethod: 'S-Curve', hardCurveSteepness: 5, softConMethod: 'S-Curve', softConSteepness: 5, constructionMonths: 6 });
named('SOURCE, S-curve steep 3, long construction', { hardCurveMethod: 'S-Curve', hardCurveSteepness: 3, constructionMonths: 36, predevMonths: 12 });
named('SOURCE, S-curve with blank steepness', { hardCurveMethod: 'S-Curve', softConMethod: 'S-Curve' });
named('SOURCE, pre-development and lease-up soft shares S-curved', { softPreMethod: 'S-Curve', softLeaseMethod: 'S-Curve', predevMonths: 8, leaseupMonths: 10 });
named('SOURCE, no pre-development (28% moves to construction)', { predevMonths: 0 });
named('SOURCE, no lease-up (10% lands in one month)', { leaseupMonths: 0 });
named('SOURCE, no lease-up and no construction', { leaseupMonths: 0, constructionMonths: 0, predevMonths: 4 });
named('SOURCE, zero construction months', { constructionMonths: 0 });
named('SOURCE, no source budget (ladder at k = 1)', { sourceConstruction: 0 });
named('SOURCE, source budget below the fixed items', { sourceConstruction: 3000000 });
named('SOURCE, retail TI and a commercial area', { sc_ti: 25, commercialArea: 12000, hc_commshell: 30 });
named('SOURCE, retail TI with no commercial area (falls back to GSF)', { sc_ti: 25 });
named('SOURCE, sale before cost ends (cost swept into the sale month)', { holdYears: 2, constructionMonths: 24 });
named('SOURCE, sale before stabilization', { holdYears: 3, leaseupMonths: 24 });
named('SOURCE, sale in the closing month', { holdYears: 1 / 12 });
named('SOURCE, hold with a fractional month (rounds up)', { holdYears: 4.05 });
named('SOURCE, hold with a fractional month (rounds down)', { holdYears: 4.02 });
named('SOURCE, no refinance at stabilization', { refiAtStab: 0 });
named('SOURCE, no refinance, short hold', { refiAtStab: 0, holdYears: 2 });
// PSF and line-item budgets: each line has its own window and curve
named('PSF budget, straight', Object.assign({}, PSF));
named('PSF budget, S-curve default steepness (7 hard, 5 soft)', Object.assign({}, PSF, { hardCurveMethod: 'S-Curve', softConMethod: 'S-Curve' }));
named('PSF budget, S-curve set steepness', Object.assign({}, PSF, { hardCurveMethod: 'S-Curve', hardCurveSteepness: 4, softConMethod: 'S-Curve', softConSteepness: 8 }));
named('PSF budget, no FF&E', Object.assign({}, PSF, { ffePerUnit: 0 }));
named('PSF budget, no pre-development', Object.assign({}, PSF, { predevMonths: 0 }));
named('PSF budget, 3-month construction (FF&E over fewer months)', Object.assign({}, PSF, { constructionMonths: 3 }));
named('PSF budget, cost beyond the sale', Object.assign({}, PSF, { holdYears: 2, constructionMonths: 24 }));
named('line items, defaults', Object.assign({}, LINES([{ id: 'a', cls: 'hard', name: 'Shell', amount: 14000000 }, { id: 'b', cls: 'cont', name: 'Contingency', amount: 700000 }, { id: 'c', cls: 'soft', name: 'Soft', amount: 4000000 }, { id: 'd', cls: 'ffe', name: 'FF&E', amount: 500000 }])));
named('line items, own windows and curves', Object.assign({}, LINES([{ id: 'a', cls: 'hard', name: 'Sitework', amount: 3000000, start: 7, len: 4, method: 'S-Curve', rate: 5 }, { id: 'b', cls: 'hard', name: 'Vertical', amount: 12000000, start: 10, len: 14, method: 'S-Curve', rate: 9 }, { id: 'c', cls: 'cont', name: 'Contingency', amount: 800000, start: 7, len: 18 }, { id: 'd', cls: 'soft', name: 'A&E', amount: 1500000, start: 1, len: 24, method: 'S-Curve', rate: 3 }, { id: 'e', cls: 'soft', name: 'Fees', amount: 900000, start: 5, len: 1 }, { id: 'f', cls: 'ffe', name: 'FF&E', amount: 450000, start: 22, len: 3, method: 'Straight-Line' }])));
named('line items, a line extending beyond the sale', Object.assign({}, { holdYears: 2 }, LINES([{ id: 'a', cls: 'hard', name: 'Shell', amount: 14000000, start: 7, len: 30, method: 'S-Curve', rate: 5 }, { id: 'c', cls: 'soft', name: 'Soft', amount: 4000000, start: 1, len: 40 }])));
// lease-up deficit
for (const [lu, pre] of [[3, 0], [8, 0.2], [14, 0], [14, 0.5], [24, 0.1], [12, 1], [12, 0.99]]) named('lease-up ' + lu + ' months, pre-leased ' + pre * 100 + '%', { leaseupMonths: lu, preleasedPct: pre });
named('lease-up with a deficit of zero (high income)', { avgRent: 3600, leaseupMonths: 6, preleasedPct: 0.5 });
named('lease-up, vacancy 20%, management 5%', { vacancy: 0.2, mgmtPct: 0.05 });
named('lease-up, large reserves', { reserves: 400000 });
// interest window and forward NOI
for (const [pre, con, lu, ref] of [[6, 18, 14, 1], [0, 12, 3, 1], [12, 30, 20, 1], [2, 6, 0, 1], [6, 18, 14, 0], [0, 4, 2, 0]]) named('interest window pre ' + pre + ' con ' + con + ' lease ' + lu + (ref ? '' : ' no refi'), { predevMonths: pre, constructionMonths: con, leaseupMonths: lu, refiAtStab: ref, conUtil: 0.6, conRate: 0.075 });
for (const g of [0, 0.01, 0.03, 0.05]) named('forward NOI, growth ' + g * 100 + '%', { noiGrowth: g, rentGrowth: g });
named('forward NOI, growth from rent growth only', { noiGrowth: undefined, rentGrowth: 0.04 });
named('forward NOI, stabilized NOI override', { stabilizedNOI: 2400000, noiGrowth: 0.03 });
named('forward NOI, lender basis after reserves', { lenderNoiBasis: 'after', noiGrowth: 0.03 });
named('forward NOI, lender basis before reserves', { lenderNoiBasis: 'before', noiGrowth: 0.03 });
for (let i = 0; i < 70; i++) {
  const units = pick([60, 120, 150, 220]), gsf = units * pick([850, 1000]), avg = r2(between(1700, 2600)), mode = pick(['SOURCE', 'SOURCE', 'PSF', 'LINES']);
  const pre = pick([0, 3, 6, 9, 12]), con = pick([4, 8, 12, 18, 24, 30, 36]), lu = pick([0, 2, 6, 12, 18, 24]);
  const o = Object.assign({}, V, { name: 'Random dev ' + i, units, gsf, avgRent: avg, vacancy: pick([0.04, 0.06, 0.1]), mgmtPct: pick([0.02, 0.03, 0.04]), reserves: units * pick([200, 300]),
    taxes: units * between(2500, 4200), insurance: units * 1100, utilities: units * 600, rm: units * 600, contract: units * 500, payroll: units * 2200, turnover: units * 250, marketing: units * 300, ga: units * 600,
    purchasePrice: Math.round(between(3, 9) * 1e6), predevMonths: pre, constructionMonths: con, leaseupMonths: lu, preleasedPct: pick([0, 0, 0.1, 0.3, 0.6]), holdYears: pick([2, 3, 4, 6, 8, 10]),
    hardCurveMethod: pick(['Straight-Line', 'S-Curve']), hardCurveSteepness: pick([undefined, 1, 3, 5, 7, 9]), softConMethod: pick(['Straight-Line', 'S-Curve']), softConSteepness: pick([undefined, 1, 4, 5, 9]),
    softPreMethod: pick(['Straight-Line', 'S-Curve']), softLeaseMethod: pick(['Straight-Line', 'S-Curve']),
    conRate: between(0.055, 0.095), conUtil: pick([0.4, 0.5, 0.6, 0.7]), refiAtStab: pick([1, 1, 0]), rentGrowth: pick([0, 0.02, 0.03, 0.05]), noiGrowth: pick([undefined, undefined, 0, 0.02, 0.04]), lenderNoiBasis: pick([undefined, 'after', 'before']),
    sourceConstruction: Math.round(gsf * between(150, 260)), hc_sitework: between(5, 14), hc_podium: between(15, 30), hc_mep: between(18, 30), hardGCPct: pick([0.04, 0.06]), hardContPct: pick([0.03, 0.05, 0.08]), softContPct: pick([0.03, 0.05]), devFeePct: pick([0, 0.03, 0.04]) });
  if (mode === 'PSF') Object.assign(o, PSF, { hardPsf: between(150, 260), softPsf: between(30, 70), ffePerUnit: pick([0, 2500, 4500]), hardContPct: pick([0, 0.03, 0.05]) });
  if (mode === 'LINES') { const hard = gsf * between(140, 230); Object.assign(o, { devBudgetMode: 'LINES', budgetLines: [
    { id: 'h1', cls: 'hard', name: 'Site', amount: Math.round(hard * 0.15), start: pick([null, pre + 1, pre + 2]), len: pick([null, 3, 6]), method: pick([null, 'S-Curve', 'Straight-Line']), rate: pick([null, 3, 7]) },
    { id: 'h2', cls: 'hard', name: 'Vertical', amount: Math.round(hard * 0.85), start: null, len: null, method: pick([null, 'S-Curve']), rate: pick([null, 5, 9]) },
    { id: 'c1', cls: 'cont', name: 'Contingency', amount: Math.round(hard * 0.05) },
    { id: 's1', cls: 'soft', name: 'Soft', amount: Math.round(gsf * between(30, 70)), start: pick([null, 1, 3]), len: pick([null, 12, 40]), method: pick([null, 'S-Curve']), rate: pick([null, 4]) },
    { id: 'f1', cls: 'ffe', name: 'FF&E', amount: units * pick([0, 3000]) }] }); }
  deals.push({ name: 'random deal ' + (i + 1) + ' (' + mode + ')', o });
}
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 1200 } });
  await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort());
  await p.goto('file://' + html); await p.waitForTimeout(700);
  const res = [];
  for (const d of deals) {
    const got = await p.evaluate(o => {
      document.documentElement.classList.add('bk-auth-ok'); bkCreateNewDeal(o); const s = Object.assign({}, bkLoad()); delete s._history;
      const f = bkDevFundingV10(), x = bkDevV09(), c = bkCalc(), fw = bkDevForwardNOI(f);
      const bp = (x.budgetRows && x.budgetRows.length) ? bkDevBudgetPlan(x, s) : null;
      const plan = bp ? bp.rows.map(r => ({ id: r.id, cls: r.cls, side: r.side, amount: r.amount, start: r.start, len: r.len, end: r.end, method: r.method, rate: r.rate })) : null;
      const sample = (typeof bkNormCdf === 'function') ? Array.from({ length: 129 }, (_, i) => { const z = -6.4 + i * 0.1; return [z, bkNormCdf(z)]; }) : null;
      return { s, x: { isDev: x.isDev, preMo: x.preMo, conMo: x.conMo, luMo: x.luMo, co: x.co, stab: x.stab, hold: x.hold, land: x.land, close: x.close, acq: x.acq, pre: x.pre, hard: x.hard, soft: x.soft, leaseDef: x.leaseDef, unlev: x.unlev, calibK: x.calibK, budgetMode: x.budgetMode, ramp: (x.leaseupRamp || []).map(r => ({ mo: r.mo, occ: r.occ, egi: r.egi, noi: r.noi, after: r.after })) },
        c: { egi: c.egi, total: c.total, mgmt: c.mgmt, noi: c.noi, after: c.after }, plan,
        months: f.months.map(m => ({ mo: m.mo, hard: m.hard, soft: m.soft, lease: m.lease, capInt: m.capInt, excess: m.excess, loanDraw: m.loanDraw })),
        commit: f.commit, estInt: f.estInt, fw: { fwd: fw.fwdNOI, base: fw.baseNOI, g: fw.noiGrowth }, sample }; }, d.o);
    res.push(Object.assign({ name: d.name }, got));
  }
  fs.writeFileSync(out, JSON.stringify(res)); console.log('wrote ' + res.length + ' deals to ' + out); await b.close();
})();
