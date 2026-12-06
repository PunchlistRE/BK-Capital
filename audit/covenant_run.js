// Covenants (existing annual and monthly DSCR and debt-yield tests only) and every page that displays or reports a covenant figure, on seeded acquisition and development deals.
// audit/covenant_ref.py rebuilds the tests from the deal inputs and an independent loan schedule and monthly NOI, and reconciles each surface. Production code is not changed.
//   node audit/covenant_run.js index.html out.json
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const A = require(path.join(__dirname, 'deal.js')), V = require(path.join(__dirname, 'devdeal.js'));
const html = path.resolve(process.argv[2] || 'index.html'), out = process.argv[3] || 'covenant.json';
let seed = 20261231; const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const pick = a => a[Math.floor(rnd() * a.length)], between = (a, b) => a + rnd() * (b - a), r2 = x => Math.round(x * 100) / 100;
const STD = { cvRentGrowthStart: 'year2', cvOpexVariablePct: 0, cvLtvBasis: 'price', cvHurdleBasis: 'lp', cvBadDebtBasis: 'afterVacancy' };
const deals = []; const named = (name, o, kind, tune) => deals.push({ name, kind: kind || 'acq', tune, o: Object.assign({}, (kind === 'dev' ? V : A), o) });
named('amortizing, no debt-yield covenant', {});
named('amortizing, debt yield 9% (passes)', { minDebtYield: 0.09 });
named('amortizing, debt yield 10.5% (fails early years)', { minDebtYield: 0.105 });
named('saved 8% default (unconfirmed)', { minDebtYield: 0.08 });
named('debt yield entered as zero (no covenant)', { minDebtYield: 0 });
named('saved 8% confirmed', { minDebtYield: 0.08, _defaultsConfirmed: { minDebtYield: true } });
named('debt yield just above the actual, inside the 0.0001 tolerance', {}, 'acq', 'dyWithin');
named('debt yield just above the actual, outside the tolerance', {}, 'acq', 'dyOutside');
named('debt yield exactly at the actual', {}, 'acq', 'dyExact');
named('interest-only', { repayType: 'Interest only', minDebtYield: 0.09 });
named('interest-only, low debt yield', { repayType: 'Interest only', minDebtYield: 0.095 });
named('balloon inside the hold', { repayType: 'Balloon', debtTerm: 5, holdYears: 7, minDebtYield: 0.09 });
named('fully amortizing term inside the hold', { repayType: 'Fully amortizing', debtTerm: 5, holdYears: 7, minDebtYield: 0.09 });
named('lender NOI after reserves', { lenderNoiBasis: 'after', minDebtYield: 0.09 });
named('lender NOI before reserves', { lenderNoiBasis: 'before', minDebtYield: 0.09 });
named('LTV-bound loan, DSCR 1.10', { acqLTV: 0.7, acqDSCR: 1.1, minDebtYield: 0.08, _defaultsConfirmed: { minDebtYield: true } });
named('falling rents (breaches)', { rentGrowth: -0.04, opexGrowth: 0.03, minDebtYield: 0.09 });
named('falling rents, no debt-yield covenant', { rentGrowth: -0.05, opexGrowth: 0.04 });
named('flat rents, high expense growth', { rentGrowth: 0, opexGrowth: 0.06, taxGrowth: 0.05, minDebtYield: 0.09 });
for (const h of [1, 2, 3, 10, 15]) named('hold ' + h + ' years', { holdYears: h, minDebtYield: 0.09 });
named('high DSCR covenant 1.5', { acqDSCR: 1.5, minDebtYield: 0.09 });
named('low DSCR covenant 1.05', { acqDSCR: 1.05, acqLTV: 0.8, minDebtYield: 0.07 });
named('debt off', { debtEnabled: false });
named('legacy conventions', { cvRentGrowthStart: 'month1', cvOpexVariablePct: 0.4, cvLtvBasis: 'value', cvBadDebtBasis: 'legacy', minDebtYield: 0.09 });
for (let i = 0; i < 22; i++) {
  const units = pick([60, 120, 200]), avg = r2(between(1100, 2300)), gross = units * avg * 12;
  deals.push({ name: 'random deal ' + (i + 1), kind: 'acq', o: Object.assign({}, A, STD, { name: 'Random ' + i, units, avgRent: avg, gsf: units * 850, holdYears: pick([2, 3, 5, 7, 10]), taxes: gross * between(0.08, 0.13), insurance: gross * 0.03, utilities: gross * 0.045, rm: gross * 0.04,
    reserves: units * 300, purchasePrice: Math.round(gross * between(8, 13)), exitCap: pick([0.055, 0.0675, 0.08]), acqRate: between(0.045, 0.07), acqAmort: pick([25, 30]), acqLTV: between(0.55, 0.78), acqDSCR: pick([1.15, 1.2, 1.25, 1.35]),
    vacancy: pick([0.04, 0.08, 0.14]), rentGrowth: pick([-0.03, 0, 0.02, 0.03]), opexGrowth: pick([0.02, 0.03, 0.05]), minDebtYield: pick([undefined, 0.07, 0.09, 0.11]), lenderNoiBasis: pick([undefined, 'after', 'before']),
    repayType: pick(['Fully amortizing', 'Fully amortizing', 'Interest only', 'Balloon']), debtTerm: pick([5, 7, 10]), closing: pick(['1/1/2027', '6/15/2027']) }) });
}
// development deals: the permanent loan is tested from the takeout
named('development fixture', {}, 'dev');
named('development, debt yield 9%', { minDebtYield: 0.09 }, 'dev');
named('development, debt yield 9.8% (fails)', { minDebtYield: 0.098 }, 'dev');
named('development, permanent DSCR 1.4', { permDSCR: 1.4 }, 'dev');
named('development, permanent DSCR 1.1', { permDSCR: 1.1, permLTV: 0.75 }, 'dev');
named('development, lender basis after reserves', { lenderNoiBasis: 'after' }, 'dev');
named('development, lender basis before reserves', { lenderNoiBasis: 'before', minDebtYield: 0.09 }, 'dev');
named('development, no takeout', { refiAtStab: 0 }, 'dev');
named('development, sale before the takeout', { holdYears: 3, leaseupMonths: 24 }, 'dev');
named('development, interest-only permanent years', { permIO: 2, minDebtYield: 0.09 }, 'dev');
named('development, zero growth', { noiGrowth: 0, rentGrowth: 0, minDebtYield: 0.09 }, 'dev');
named('development, short lease-up', { leaseupMonths: 4, minDebtYield: 0.09 }, 'dev');
named('development, long hold', { holdYears: 10, minDebtYield: 0.09 }, 'dev');
named('development, takeout late in a year', { constructionMonths: 19, minDebtYield: 0.09 }, 'dev');
const SURF = process.env.COVENANT_QUICK ? ['Covenant Monitor'] : (process.env.COVENANT_INVENTORY ? ['Deal Underwrite', 'Property CF', 'Debt', 'Debt Schedule', 'Covenant Monitor', 'Refi / Recap', 'Financing Compare', 'QA', 'Audit Report', 'Budget vs Actual', 'Returns', 'Sources & Uses', 'Investors'] : ['Property CF', 'Debt', 'Covenant Monitor', 'Financing Compare', 'QA']);   // the pages the reference reconciles; COVENANT_INVENTORY=1 lists every page that mentions a covenant
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 1200 } });
  await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort());
  await p.goto('file://' + html); await p.waitForTimeout(700);
  const res = [];
  for (const d of deals) {
    let o = d.o;
    if (d.tune) {   // set the debt-yield covenant relative to the loan's own year-1 debt yield
      const dy1 = await p.evaluate(o => { document.documentElement.classList.add('bk-auth-ok'); const q = Object.assign({}, o); delete q.minDebtYield; bkCreateNewDeal(q); const u = bkAnnualCF(), dd = bkDebt(), a = dd.annual[0]; return bkLenderNoi(u.arr[0], bkLoad()) / a.ending; }, o);
      o = Object.assign({}, o, { minDebtYield: d.tune === 'dyWithin' ? dy1 + 0.00005 : d.tune === 'dyOutside' ? dy1 + 0.0002 : dy1 });
    }
    const got = await p.evaluate(async args => {
      const { o, SURF } = args; document.documentElement.classList.add('bk-auth-ok'); bkCreateNewDeal(o); const s = Object.assign({}, bkLoad()); delete s._history;
      const dd = (() => { try { return bkDebt(); } catch (e) { return null; } })(), dv = (typeof bkDevDebtView === 'function') ? bkDevDebtView() : null;
      let t12 = null; try { t12 = bkCovenantMonthlyT12(); } catch (e) { t12 = { error: String(e) }; }
      const T = {}, S = {};
      for (const sh of SURF) {
        try { showSheet(sh); } catch (e) { continue; } await new Promise(r => setTimeout(r, 200)); const v = document.getElementById('viewport'); if (!v) continue;
        const rows = [...v.querySelectorAll('tr')].map(tr => [...tr.children].map(c => c.innerText.trim().replace(/\s+/g, ' '))).filter(r => r.length);
        if (sh === 'Covenant Monitor') { [...v.querySelectorAll('table')].forEach(t => { const c = ((t.querySelector('caption') || {}).textContent || '').trim().replace(/\s+/g, ' '); T[c] = [...t.querySelectorAll('tr')].map(tr => [...tr.children].map(x => x.innerText.trim().replace(/\s+/g, ' '))).filter(r => r.length); }); }
        S[sh] = rows.filter(r => /dscr|debt yield|covenant|coverage|watch|debt service cov/i.test(r[0] || '')).map(r => r.slice(0, 40)); S[sh + '#words'] = ((v.innerText.match(/covenant/ig) || []).length) + ':' + ((v.innerText.match(/WATCH/g) || []).length);
      }
      return { s, debt: dd ? { loan: dd.loan, ltvValue: dd.ltvValue, basis: dd.basis, dscrNoi: dd.dscrNoi, debtEnabled: dd.debtEnabled, months: (dd.months || []).length, pmt: dd.pmt } : null,
        dvRows: dv ? bkMonthlyReturns().rows.map(z => ({ m: z.m, noi: z.noi, ds: z.ds })) : null,
        dv: dv ? { isDev: true, takeout: dv.takeout, takeoutMo: dv.takeoutMo, covDSCR: dv.covDSCR, covDY: dv.covDY, hold: dv.hold, reason: dv.reason, monthly: dv.monthly.map(z => ({ m: z.m, y: z.y, noi: z.noi, ds: z.ds, perm: z.perm, hasDs: z.hasDs })) } : null,
        t12: t12 && !t12.error ? { na: !!t12.na, reason: t12.reason, isDev: !!t12.isDev, rows: (t12.rows || []).map(r => ({ m: r.m, t12noi: r.t12noi, t12ds: r.t12ds, bal: r.bal, dscr: isFinite(r.dscr) ? r.dscr : null, dy: isFinite(r.dy) ? r.dy : null, lev: isFinite(r.lev) ? r.lev : null, inPeriod: r.inPeriod, state: r.state })), tested: t12.tested, watch: t12.watch, minDSCR: isFinite(t12.minDSCR) ? t12.minDSCR : null, minDY: isFinite(t12.minDY) ? t12.minDY : null, maxLev: isFinite(t12.maxLev) ? t12.maxLev : null, covDSCR: t12.covDSCR, covDY: t12.covDY, status: t12.status } : t12,
        T, S, cov: (typeof bkCovDY === 'function') ? bkCovDY(s) : null };
    }, { o, SURF });
    res.push(Object.assign({ name: d.name, kind: d.kind }, got));
  }
  fs.writeFileSync(out, JSON.stringify(res)); console.log('wrote ' + res.length + ' deals to ' + out); await b.close();
})();
