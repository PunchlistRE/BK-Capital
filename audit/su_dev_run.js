// Development Sources & Uses: the budget, the construction facility sizing and its month-by-month funding (equity first, draws, capitalized interest, interest beyond the limit, reserves),
// and the Sources & Uses page, on seeded development deals. audit/su_dev_ref.py recomputes the budget totals, the commitment, the fees and the whole funding loop from the documented rules
// (taking the monthly cost SCHEDULE, the draw-curve output, as given) and compares.
//   node audit/su_dev_run.js index.html out.json
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const V = require(path.join(__dirname, 'devdeal.js'));
const html = path.resolve(process.argv[2] || 'index.html'), out = process.argv[3] || 'su_dev.json';
let seed = 20261220; const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const pick = a => a[Math.floor(rnd() * a.length)], between = (a, b) => a + rnd() * (b - a);
const PSF = { devBudgetMode: 'PSF', hardPsf: 190, hardContPct: 0.05, softPsf: 45, ffePerUnit: 3500 };
const deals = [{ name: 'fixture, SOURCE budget', o: Object.assign({}, V) }];
const named = (name, o) => deals.push({ name, o: Object.assign({}, V, PSF, o) });
named('per-SF budget', {});
named('LTC 55%', { conLTC: 0.55 }); named('LTC 80%', { conLTC: 0.8 }); named('value bound facility', { conLTV: 0.3 });
named('fixed facility amount', { conFixedAmt: 18000000 }); named('fixed amount and ceiling', { conFixedAmt: 18000000, conCeiling: 22000000 });
named('ceiling above the commitment', { conCeiling: 26000000 }); named('equity first amount', { conEquityFirst: 9000000 });
named('unused commitment fee', { conUnusedFeePct: 0.005 }); named('all fees', { conOrigFee: 0.015, conCapCost: 0.005, guarantyFeePct: 0.0025, lenderLegal: 85000, conUnusedFeePct: 0.0025 });
named('no refinance at stabilization', { refiAtStab: 0 }); named('no facility', { conLTC: 0 });
named('interest reserve', { initReserves: [{ name: 'Interest reserve', amount: 1000000, at: 'close', use: 'interest' }] });
named('operating reserve', { initReserves: [{ name: 'Operating reserve', amount: 600000, at: 'close', use: 'operating' }] });
named('held reserve', { initReserves: [{ name: 'Held reserve', amount: 400000, at: 'close', use: 'held' }] });
named('residual land override', { landOverrideOn: 1, residualLandValue: 4800000 });
for (let i = 0; i < 40; i++) {
  const o = { name: 'Random dev ' + i, hardPsf: between(150, 260), softPsf: between(30, 70), hardContPct: pick([0, 0.03, 0.05, 0.08]), ffePerUnit: pick([0, 2500, 4500]), purchasePrice: Math.round(between(3, 9) * 1e6),
    conRate: between(0.055, 0.095), conLTC: pick([0.5, 0.6, 0.65, 0.7, 0.75]), conOrigFee: pick([0, 0.005, 0.01, 0.015]), conCapCost: pick([0, 0, 0.003]), guarantyFeePct: pick([0, 0, 0.0025]), lenderLegal: pick([0, 0, 60000, 120000]),
    closingPct: pick([0.02, 0.05]), acqFeePct: pick([0, 0.01]), predevCarry: pick([0, 100000, 250000]), predevMonths: pick([0, 4, 6, 9]), constructionMonths: pick([14, 18, 24]), leaseupMonths: pick([6, 12, 18]), holdYears: pick([5, 6, 8]),
    refiAtStab: pick([0, 1, 1]), exitCap: pick([0.05, 0.0525, 0.06]), conUtil: pick([0.5, 0.6, 0.7]) };
  if (rnd() < 0.25) o.conLTV = between(0.35, 0.65);
  if (rnd() < 0.2) o.conFixedAmt = Math.round(between(15, 24) * 1e6);
  if (rnd() < 0.2) o.conCeiling = Math.round(between(22, 30) * 1e6);
  if (rnd() < 0.2) o.conEquityFirst = Math.round(between(6, 14) * 1e6);
  if (rnd() < 0.3) o.conUnusedFeePct = pick([0.0025, 0.005]);
  if (rnd() < 0.3) o.initReserves = [{ name: 'Reserve', amount: pick([300000, 800000, 1500000]), at: pick(['close', 'close']), use: pick(['interest', 'operating', 'held']) }];
  if (rnd() < 0.2) { o.landOverrideOn = 1; o.residualLandValue = Math.round(between(3, 8) * 1e6); }
  deals.push({ name: 'random dev ' + (i + 1), o: Object.assign({}, V, PSF, o) });
}
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 1200 } });
  await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort());
  await p.goto('file://' + html); await p.waitForTimeout(700);
  const res = [];
  for (const d of deals) {
    const got = await p.evaluate(o => { document.documentElement.classList.add('bk-auth-ok'); bkCreateNewDeal(o); const s = Object.assign({}, bkLoad()); delete s._history; let x, F, op; try { x = bkDevTakeoutV11(); F = bkFundingSummary(); op = bkCalc(); } catch (e) { return { error: String(e) }; }
      const sc = {}; Object.keys(s).forEach(k => { const v = s[k]; if (v === null || typeof v !== 'object') sc[k] = v; }); sc.initReserves = s.initReserves || [];
      const xs = {}; ['land', 'close', 'acq', 'pre', 'hard', 'soft', 'leaseDef', 'unlev', 'commit', 'balCap', 'eqTarget', 'upfrontFees', 'stab', 'hold', 'preMo', 'conMo', 'co', 'stabVal', 'estInt', 'rate', 'feeFac', 'actualCapInt', 'equityTotal', 'overflowTotal', 'unusedFees', 'resFunded', 'resDrawn', 'resRelease', 'fixedFacility', 'isDev', 'budgetMode'].forEach(k => xs[k] = x[k]);
      return { s: sc, x: xs, resList: JSON.parse(JSON.stringify(x.resList || [])), months: x.months.map(z => Object.assign({}, z)), noi: op.noi, fs: { uses: F.uses, sources: F.sources, totalUses: F.totalUses, totalSources: F.totalSources, loan: F.loan, principal: F.principal, capInt: F.capInt, commit: F.commit, ceiling: F.ceiling, equity: F.equity, engineEquity: F.engineEquity, excess: F.excess, reserveDraws: F.reserveDraws, ties: (F.ties || []).map(t => ({ id: t.id, ok: t.ok })) } }; }, d.o);
    if (got.error) { res.push({ name: d.name, error: got.error }); continue; }
    await p.evaluate(() => { showSheet('Sources & Uses'); }); await p.waitForTimeout(250);
    const page = await p.evaluate(() => { const T = {}; [...document.querySelectorAll('#viewport table')].forEach(t => { const c = ((t.querySelector('caption') || {}).textContent || '').trim(); T[c || 'untitled-' + Object.keys(T).length] = [...t.querySelectorAll('tr')].map(r => [...r.children].map(x => x.innerText.replace(/\s+/g, ' ').trim())); }); return T; });
    res.push(Object.assign({ name: d.name, page }, got));
  }
  fs.writeFileSync(out, JSON.stringify(res)); console.log('wrote ' + res.length + ' deals to ' + out); await b.close();
})();
