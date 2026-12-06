// Mezzanine debt and preferred equity through the monthly cash flow: the stack's sizing, the mezzanine schedule, the preferred ledger under every treatment of a shortfall, the common equity's cash flow and returns,
// and the ledger table on the page, on seeded flat-rent acquisition deals. audit/pref_ref.py recomputes each from the documented rules and compares.
// The cash available before the stack is taken from the SAME deal run with the stack switched off (the senior loan and the operations do not depend on it).
//   node audit/pref_run.js index.html out.json
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const A = require(path.join(__dirname, 'deal.js'));
const html = path.resolve(process.argv[2] || 'index.html'), out = process.argv[3] || 'pref.json';
let seed = 20261222; const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const pick = a => a[Math.floor(rnd() * a.length)], between = (a, b) => a + rnd() * (b - a), r2 = x => Math.round(x * 100) / 100;
const STD = { cvRentGrowthStart: 'year2', cvOpexVariablePct: 0, cvLtvBasis: 'price', cvHurdleBasis: 'lp', cvBadDebtBasis: 'afterVacancy' };
const SH = ['accrue', 'compound', 'call'], RD = ['proceeds', 'guarantee', 'contribution'];
const deals = []; const named = (name, o) => deals.push({ name, o: Object.assign({}, A, o) });
for (const sh of SH) for (const rd of RD) named('preferred, ' + sh + ' / ' + rd, { prefAmount: 4000000, prefCurrentRate: 0.09, prefAccrualRate: 0.04, prefShortfall: sh, prefRedemption: rd });
for (const sh of SH) for (const rd of RD) named('stressed preferred, ' + sh + ' / ' + rd, { prefAmount: 9000000, prefCurrentRate: 0.15, prefAccrualRate: 0.06, prefMinMultiple: 1.8, prefShortfall: sh, prefRedemption: rd, exitCap: 0.11, vacancy: 0.12 });
named('preferred defaults (treatments not chosen)', { prefAmount: 4000000, prefCurrentRate: 0.08 });
named('preferred minimum multiple', { prefAmount: 4000000, prefCurrentRate: 0.06, prefMinMultiple: 1.6, prefShortfall: 'accrue', prefRedemption: 'proceeds' });
named('preferred accruing only', { prefAmount: 3000000, prefAccrualRate: 0.1, prefShortfall: 'accrue', prefRedemption: 'proceeds' });
named('preferred current only', { prefAmount: 3000000, prefCurrentRate: 0.1, prefShortfall: 'accrue', prefRedemption: 'proceeds' });
named('mezzanine current pay', { mezzAmount: 6000000, mezzRate: 0.11, mezzOrigFee: 0.01 });
named('mezzanine with PIK', { mezzAmount: 6000000, mezzRate: 0.08, mezzPikRate: 0.04, mezzOrigFee: 0.01 });
named('mezzanine PIK only', { mezzAmount: 6000000, mezzRate: 0, mezzPikRate: 0.1 });
named('mezzanine term inside the hold', { mezzAmount: 6000000, mezzRate: 0.1, mezzPikRate: 0.02, mezzTerm: 3, holdYears: 7 });
named('mezzanine term longer than the hold', { mezzAmount: 6000000, mezzRate: 0.1, mezzTerm: 20 });
named('mezzanine to combined LTV', { mezzCLTV: 0.8, mezzRate: 0.12, mezzPikRate: 0.02 });
named('mezzanine and preferred together', { mezzAmount: 5000000, mezzRate: 0.1, mezzPikRate: 0.02, mezzOrigFee: 0.015, prefPct: 0.5, prefCurrentRate: 0.08, prefAccrualRate: 0.03, prefMinMultiple: 1.5, prefShortfall: 'compound', prefRedemption: 'guarantee' });
named('mezzanine and preferred, short hold', { mezzAmount: 5000000, mezzRate: 0.1, prefAmount: 3000000, prefCurrentRate: 0.08, holdYears: 2, prefShortfall: 'accrue', prefRedemption: 'proceeds' });
named('stack with a balloon loan', { mezzAmount: 4000000, mezzRate: 0.1, prefAmount: 3000000, prefCurrentRate: 0.08, repayType: 'Balloon', debtTerm: 5, holdYears: 7, prefShortfall: 'accrue', prefRedemption: 'proceeds' });
named('stack with an interest-only loan', { mezzAmount: 4000000, mezzRate: 0.1, prefAmount: 3000000, prefCurrentRate: 0.08, repayType: 'Interest only', prefShortfall: 'call', prefRedemption: 'contribution' });
named('stack with a rate cap', { mezzAmount: 4000000, mezzRate: 0.1, prefAmount: 3000000, prefCurrentRate: 0.08, rateCapCost: 300000, prefShortfall: 'accrue', prefRedemption: 'proceeds' });
named('no stack at all', {});
for (let i = 0; i < 70; i++) {
  const units = pick([60, 120, 200]), avg = r2(between(1100, 2300)), gross = units * avg * 12, hy = pick([2, 3, 5, 7, 10]);
  const o = Object.assign({}, A, STD, { name: 'Random ' + i, units, avgRent: avg, gsf: units * 850, holdYears: hy, taxes: gross * between(0.08, 0.13), insurance: gross * 0.03, utilities: gross * 0.045, rm: gross * 0.04, contract: gross * 0.02, payroll: gross * 0.04, turnover: gross * 0.01, marketing: gross * 0.005, ga: gross * 0.01, miscPerGSF: 0,
    reserves: units * 300, purchasePrice: Math.round(gross * between(8, 13)), exitCap: pick([0.055, 0.0675, 0.08, 0.1]), acqRate: between(0.045, 0.07), acqAmort: pick([25, 30]), acqLTV: between(0.55, 0.78), acqDSCR: pick([1.2, 1.3]), gpShare: pick([0.05, 0.1, 0.25]),
    vacancy: pick([0.04, 0.08, 0.14]), rentGrowth: pick([0.02, 0.03]), saleCostPct: pick([0.01, 0.02]), closing: pick(['1/1/2027', '6/15/2027']) });
  if (rnd() < 0.7) { if (rnd() < 0.5) o.mezzAmount = Math.round(o.purchasePrice * between(0.05, 0.2)); else o.mezzCLTV = between(0.75, 0.92); Object.assign(o, { mezzRate: between(0.07, 0.14), mezzPikRate: pick([0, 0, 0.02, 0.05]), mezzOrigFee: pick([0, 0.01, 0.02]) }); if (rnd() < 0.3) o.mezzTerm = pick([2, 3, 5]); }
  if (rnd() < 0.75) { if (rnd() < 0.5) o.prefAmount = Math.round(o.purchasePrice * between(0.04, 0.2)); else o.prefPct = between(0.15, 0.8); Object.assign(o, { prefCurrentRate: pick([0, 0.05, 0.08, 0.12]), prefAccrualRate: pick([0, 0.03, 0.06]), prefShortfall: pick(SH), prefRedemption: pick(RD) }); if (rnd() < 0.35) o.prefMinMultiple = pick([1.3, 1.6, 2.0]); }
  if (rnd() < 0.2) o.rateCapCost = pick([100000, 250000]);
  if (rnd() < 0.2) { o.repayType = pick(['Interest only', 'Balloon', 'Fully amortizing']); if (o.repayType !== 'Interest only') o.debtTerm = pick([5, 7, 10]); }
  deals.push({ name: 'random deal ' + (i + 1), o });
}
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 1200 } });
  await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort());
  await p.goto('file://' + html); await p.waitForTimeout(700);
  const res = [];
  for (const d of deals) {
    const got = await p.evaluate(o => { document.documentElement.classList.add('bk-auth-ok'); bkCreateNewDeal(o); const s = Object.assign({}, bkLoad()); delete s._history;
      const dd = bkDebt(), r = bkMonthlyReturns(), K = dd.stack || {}, w = (() => { try { return bkWaterfallV07(); } catch (e) { return null; } })();
      const base = bkRunWith({ mezzAmount: 0, mezzCLTV: 0, prefAmount: 0, prefPct: 0 }, () => { const q = bkMonthlyReturns(); return q.rows.map(x => x.cf + x.eqDraw); });
      const rows = r.rows.map(x => ({ m: x.m, mezzPaid: x.mezzPaid, prefPaid: x.prefPaid, prefGuar: x.prefGuar, cf: x.cf, eqDraw: x.eqDraw, wfContrib: x.wfContrib, wfDist: x.wfDist }));
      const L = r.pref ? JSON.parse(JSON.stringify(r.pref)) : null;
      return { s, debt: { loan: dd.loan, equity: dd.equity, seniorEquity: dd.seniorEquity, pmt: dd.pmt, dscrNoi: dd.dscrNoi, ltvValue: dd.ltvValue, debtEnabled: dd.debtEnabled }, K: { active: K.active, mezz: K.mezz, mezzFee: K.mezzFee, pref: K.pref, need: K.need, combinedDscr: K.combinedDscr, cltv: K.cltv, rows: (K.rows || []).map(z => ({ mezzInterest: z.mezzInterest, mezzPik: z.mezzPik, mezzPayoff: z.mezzPayoff, mezzBal: z.mezzBal })) },
        rows, base, pref: L, irr: r.irr, moic: r.moic, contrib: r.contrib, dist: r.dist, eqDraw: r.eqDraw, xv: r.xirrValues, xd: r.xirrDates.map(x => new Date(x).toISOString().slice(0, 10)), wf: w ? { lp: w.lp.contrib, gp: w.gp.contrib } : null,
        treat: bkPrefTreatment(s) }; }, d.o);
    await p.evaluate(() => { showSheet('Deal Underwrite'); }); await p.waitForTimeout(250);
    const page = await p.evaluate(() => { const T = {}; [...document.querySelectorAll('#viewport table')].forEach(t => { const c = ((t.querySelector('caption') || {}).textContent || '').trim(); if (/Preferred equity: what is owed|Mezzanine/.test(c)) T[c] = [...t.querySelectorAll('tr')].map(r => [...r.children].map(x => x.innerText.replace(/\s+/g, ' ').trim())); });
      const note = [...document.querySelectorAll('#viewport .bk-ds-note')].map(n => n.innerText.replace(/\s+/g, ' ')).find(t => /Capital stack at closing/.test(t)) || ''; return { T, note }; });
    res.push(Object.assign({ name: d.name, page }, got));
  }
  fs.writeFileSync(out, JSON.stringify(res)); console.log('wrote ' + res.length + ' deals to ' + out); await b.close();
})();
