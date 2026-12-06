// Sources & Uses on seeded flat-rent acquisition deals: the engine's debt sizing, the funding summary, the capital stack and the three Sources & Uses tables as a reader sees them.
// audit/su_ref.py recomputes every figure from the documented rules (and audit/model.py for the operating statement) and compares.
//   node audit/su_run.js index.html out.json
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const A = require(path.join(__dirname, 'deal.js'));
const html = path.resolve(process.argv[2] || 'index.html'), out = process.argv[3] || 'su.json';
let seed = 20261215; const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const pick = a => a[Math.floor(rnd() * a.length)], between = (a, b) => a + rnd() * (b - a), r2 = x => Math.round(x * 100) / 100;
const STD = { cvRentGrowthStart: 'year2', cvOpexVariablePct: 0, cvLtvBasis: 'price', cvHurdleBasis: 'lp', cvBadDebtBasis: 'afterVacancy' };
const LEGACY = { cvRentGrowthStart: 'month1', cvOpexVariablePct: 0.4, cvLtvBasis: 'value', cvHurdleBasis: 'deal', cvBadDebtBasis: 'legacy' };
const deals = [{ name: 'fixture A', o: Object.assign({}, A) }];
const named = (name, o) => deals.push({ name, o: Object.assign({}, A, o) });
// the cases a user is likely to set up, one at a time
named('mezzanine amount', { mezzAmount: 6000000, mezzRate: 0.11, mezzOrigFee: 0.01 });
named('mezzanine to combined LTV', { mezzCLTV: 0.8, mezzRate: 0.12, mezzOrigFee: 0.015 });
named('preferred equity amount', { prefAmount: 4000000, prefCurrentRate: 0.08, prefAccrualRate: 0.04 });
named('preferred equity share of the need', { prefPct: 0.4, prefCurrentRate: 0.07 });
named('preferred amount above the need', { prefAmount: 900000000, prefCurrentRate: 0.07 });
named('mezzanine and preferred together', { mezzAmount: 5000000, mezzOrigFee: 0.01, mezzRate: 0.1, prefPct: 0.5, prefCurrentRate: 0.08 });
named('rate cap premium', { rateCapCost: 350000 });
named('rate cap with mezzanine and preferred', { rateCapCost: 250000, mezzAmount: 4000000, mezzOrigFee: 0.02, mezzRate: 0.1, prefAmount: 3000000, prefCurrentRate: 0.08 });
named('debt off', { debtEnabled: false });
named('debt off with mezzanine requested', { debtEnabled: false, mezzAmount: 3000000, mezzRate: 0.1 });
named('no closing costs, no fees', { closingCostsPct: 0, acqOrigFee: 0, acqFeePct: 0 });
named('acquisition fee 1.5%', { acqFeePct: 0.015 });
named('LTC binding', { acqLTV: 0.95, acqLTC: 0.5, acqDSCR: 1.01 });
named('DSCR binding', { acqLTV: 0.95, acqLTC: 0, acqDSCR: 1.7 });
named('debt yield binding', { acqLTV: 0.95, acqLTC: 0, acqDSCR: 1.01, acqDebtYield: 0.12 });
named('interest only sizing', { repayType: 'Interest only', acqLTV: 0.95, acqLTC: 0, acqDSCR: 1.3 });
named('interest only sizing, Actual/360', { repayType: 'Interest only', debtDayCount: 'Actual/360', acqLTV: 0.95, acqLTC: 0, acqDSCR: 1.3 });
named('lender NOI after reserves', { lenderNoiBasis: 'after', acqLTV: 0.95, acqDSCR: 1.25 });
named('commitment fee', { debtCommitFeePct: 0.005, acqOrigFee: 0.01 });
named('loan to the nearest thousand: odd price', { purchasePrice: 31234567, acqLTV: 0.6137 });
named('hold as long as the loan', { holdYears: 10, debtTerm: 10 });
for (let i = 0; i < 64; i++) {
  const units = pick([40, 90, 150, 240]), avg = r2(between(1000, 2400)), gross = units * avg * 12, hy = pick([3, 5, 7, 10]);
  const o = Object.assign({}, A, pick([STD, LEGACY]), { name: 'Random ' + i, units, avgRent: avg, gsf: units * 850, holdYears: hy, taxes: gross * between(0.08, 0.13), insurance: gross * 0.03, utilities: gross * 0.045, rm: gross * 0.04, contract: gross * 0.02, payroll: gross * 0.04, turnover: gross * 0.01, marketing: gross * 0.005, ga: gross * 0.01, miscPerGSF: 0,
    reserves: units * 300, purchasePrice: Math.round(gross * between(8, 13)), exitCap: pick([0.05, 0.06, 0.0675, 0.075]), acqRate: between(0.04, 0.075), acqAmort: pick([20, 25, 30]), acqLTV: between(0.5, 0.8), acqDSCR: pick([0, 1.15, 1.25, 1.4]),
    acqLTC: pick([0, 0, 0.6, 0.7]), acqDebtYield: pick([0, 0, 0.08, 0.1]), acqOrigFee: pick([0, 0.005, 0.01, 0.015]), closingCostsPct: pick([0, 0.01, 0.02, 0.03]), acqFeePct: pick([0, 0, 0.005, 0.01]), gpShare: pick([0.05, 0.1, 0.25]),
    vacancy: pick([0.04, 0.07, 0.1]), rentGrowth: pick([0.02, 0.03]), closing: pick(['1/1/2027', '6/15/2027']) });
  if (rnd() < 0.2) o.debtCommitFeePct = pick([0.0025, 0.005]);
  if (rnd() < 0.25) o.lenderNoiBasis = 'after';
  if (rnd() < 0.3) { o.repayType = pick(['Interest only', 'Fully amortizing', 'Partial interest only', 'Balloon']); if (o.repayType === 'Partial interest only') { o.acqIO = pick([1, 2, 3]); if (rnd() < 0.5) o.ioBasis = 'Remaining term'; } if (o.repayType === 'Fully amortizing' && rnd() < 0.5) o.debtTerm = pick([7, 10]); else if (rnd() < 0.5) o.debtTerm = pick([5, 7, 10]); }
  if (rnd() < 0.2) o.debtDayCount = 'Actual/360';
  if (rnd() < 0.15) o.debtEnabled = false;
  if (rnd() < 0.2) o.rateCapCost = pick([100000, 250000, 400000]);
  if (rnd() < 0.35) { if (rnd() < 0.5) o.mezzAmount = Math.round(o.purchasePrice * between(0.05, 0.2)); else o.mezzCLTV = between(0.7, 0.9); Object.assign(o, { mezzRate: between(0.08, 0.13), mezzPikRate: pick([0, 0, 0.02]), mezzOrigFee: pick([0, 0.01, 0.02]) }); }
  if (rnd() < 0.3) { if (rnd() < 0.5) o.prefAmount = Math.round(o.purchasePrice * between(0.03, 0.15)); else o.prefPct = between(0.1, 0.6); Object.assign(o, { prefCurrentRate: between(0.05, 0.1), prefAccrualRate: pick([0, 0.03]) }); }
  deals.push({ name: 'random deal ' + (i + 1), o });
}
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 1200 } });
  await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort());
  await p.goto('file://' + html); await p.waitForTimeout(700);
  const res = [];
  for (const d of deals) {
    const got = await p.evaluate(o => { document.documentElement.classList.add('bk-auth-ok'); bkCreateNewDeal(o); const s = Object.assign({}, bkLoad()); delete s._history;
      const dd = bkDebt(), op = bkCalc(), F = bkFundingSummary(), r = bkMonthlyReturns(), w = (() => { try { return bkWaterfallV07(); } catch (e) { return null; } })();
      const strip = k => { const c = JSON.parse(JSON.stringify(k, (key, v) => (key === 'rows' || key === 's' || key === 'months' || key === 'annual' || key === 'combined' || key === 'lifecycle' || key === 'op' || key === 'x' || key === 'd' || key === 'ties' || key === 'failed') ? undefined : v)); return c; };
      return { s, debt: { loan: dd.loan, fee: dd.fee, equity: dd.equity, basis: dd.basis, stab: dd.stab, ltvValue: dd.ltvValue, byLTV: dd.byLTV, byLTC: dd.byLTC, byDSCR: dd.byDSCR, byDebtYield: dd.byDebtYield, dscrNoi: dd.dscrNoi, binding: dd.binding, ltv: dd.ltv, ltc: dd.ltc, pmtAmortizing: dd.pmtAmortizing, seniorEquity: dd.seniorEquity, debtEnabled: dd.debtEnabled, stack: dd.stack ? { mezz: dd.stack.mezz, mezzFee: dd.stack.mezzFee, pref: dd.stack.pref, need: dd.stack.need, active: dd.stack.active, cltv: dd.stack.cltv, combinedDscr: dd.stack.combinedDscr } : null },
        op: { noi: op.noi, after: op.after, egi: op.egi, reserves: op.reserves }, fs: { uses: F.uses, sources: F.sources, totalUses: F.totalUses, totalSources: F.totalSources, loan: F.loan, equity: F.equity, engineEquity: F.engineEquity, mezz: F.mezz, pref: F.pref, contributed: F.contributed, postClosing: F.postClosing,
          ties: (F.ties || []).map(t => ({ id: t.id, ok: t.ok, a: t.a, b: t.b })), measures: F.measures ? { closing: F.measures.closingEquity.amount, contributed: F.measures.totalContributedEquity.amount, tpc: F.measures.totalProjectCapitalization.amount, calls: F.measures.callsTotal, tpcSources: F.measures.totalProjectCapitalization.closingSources } : null },
        ret: { contrib: r.contrib, eq0: r.rows[0] ? r.rows[0].eqDraw : null, rows: r.rows.slice(0, 1).map(q => ({ eqDraw: q.eqDraw, wfContrib: q.wfContrib })) }, wf: w ? { lp: w.lp && w.lp.contrib, gp: w.gp && w.gp.contrib } : null }; }, d.o);
    await p.evaluate(() => { showSheet('Sources & Uses'); }); await p.waitForTimeout(250);
    const page = await p.evaluate(() => { const T = {}; [...document.querySelectorAll('#viewport table')].forEach(t => { const c = ((t.querySelector('caption') || {}).textContent || '').trim(); T[c || 'untitled-' + Object.keys(T).length] = [...t.querySelectorAll('tr')].map(r => [...r.children].map(x => x.innerText.replace(/\s+/g, ' ').trim())); });
      const side = [...document.querySelectorAll('#viewport .metric-row, .metric-row')].map(r => r.innerText.replace(/\s+/g, ' ').trim()); return { T, side }; });
    res.push(Object.assign({ name: d.name, page }, got));
  }
  fs.writeFileSync(out, JSON.stringify(res)); console.log('wrote ' + res.length + ' deals to ' + out); await b.close();
})();
