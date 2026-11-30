// PORTFOLIO COMPARISON: compare the portfolio under any two states, on the existing portfolio engine. Validation of src/239.
//   (1) every measure equals Portfolio Analysis's own figure for the same list of deals (the saved portfolio, and the portfolio without each holding)
//   (2) nothing is written: the saved portfolio and the open deal are identical afterwards
//   (3) the case states equal each holding run under its own case drivers (bkScenarioOverrides)
//   (4) attribution: each holding's effect equals an independent run of A with only that holding swapped; effects + interaction = total change for every measure; a single differing holding has an interaction of exactly zero
//   (5) A against B is the negative of B against A in the total; the page shows three blocks; the part contains no IRR or discounting code
//   node audit/portfolio_compare_test.js index.html
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'); const path = require('path'), fs = require('fs');
const A = require(path.join(__dirname, 'deal.js')), D = require(path.join(__dirname, 'devdeal.js'));
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  let checks = 0; const bad = []; const check = (n, ok, d) => { checks++; if (!ok) bad.push(n + (d !== undefined ? '  [' + String(d).slice(0, 300) + ']' : '')); console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && d !== undefined ? '  [' + String(d).slice(0, 300) + ']' : '')); };
  const p = await b.newPage({ viewport: { width: 1400, height: 900 } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort()); await p.goto('file://' + path.resolve(process.argv[2])); await p.waitForTimeout(700);
  /* a portfolio of three: the acquisition, a second acquisition with other terms, and a development */
  await p.evaluate(([A, D]) => { document.documentElement.classList.add('bk-auth-ok'); const save = (d, x) => { bkCreateNewDeal(d); const s = Object.assign(bkLoad(), d, x); bkSave(s); bkPortfolioAddCurrent(); };
    save(A, { dealId: 'pf-one', name: 'One' }); save(A, { dealId: 'pf-two', name: 'Two', purchasePrice: 31000000, exitCap: 0.0675, acqRate: 0.0725, holdYears: 6 }); save(D, { dealId: 'pf-dev', name: 'Dev' });
    bkCreateNewDeal(A); bkSave(Object.assign(bkLoad(), A, { name: 'Open deal' })); }, [A, D]);
  const n = await p.evaluate(() => bkPortfolioLoad().length); check('three holdings are saved to the portfolio', n === 3, n);
  const store = () => p.evaluate(() => JSON.stringify([bkPortfolioLoad(), bkLoad()]));
  const before = await store();
  const IDS = ['value', 'debt', 'eqv', 'noi', 'ltv', 'cap', 'irr', 'moic', 'mat', 'profit', 'contrib', 'count'];
  const near = (a, c, t) => (a === null && c === null) || (isFinite(a) && isFinite(c) && Math.abs(a - c) <= (t == null ? 1e-9 : t) * Math.max(1, Math.abs(c)));
  /* (1) the saved portfolio and the portfolio without each holding equal Portfolio Analysis */
  const base = await p.evaluate(() => { const c = bkPortfolioCompare(bkPortfolioCompareState('base'), bkPortfolioCompareState('base')), r = bkPortfolioAnalysis(); return { cmp: c, eng: { value: r.gav, debt: r.debt, eqv: r.equity, noi: r.noi, ltv: r.ltv, cap: r.capRate, irr: r.irr, moic: r.moic, mat: r.maturing, profit: r.C.profit, contrib: r.C.contrib, count: r.count } }; });
  check('comparing the portfolio with itself runs, has no differing holding, and every change is zero', base.cmp.ok && base.cmp.holdings.length === 0 && IDS.every(i => base.cmp.total[i] === 0 || base.cmp.total[i] === null), JSON.stringify(base.cmp.total));
  check('every measure of the saved portfolio equals Portfolio Analysis\'s own figure', IDS.every(i => near(base.cmp.A[i], base.eng[i])), IDS.filter(i => !near(base.cmp.A[i], base.eng[i])).join());
  const wo = await p.evaluate(() => { const r = bkPortfolioAnalysis(); return bkPortfolioCompareSources().filter(o => /^without:/.test(o.key)).map(o => { const c = bkPortfolioCompare(bkPortfolioCompareState('base'), bkPortfolioCompareState(o.key)), nm = o.label.replace(/^Without /, ''); const sc = (r.scenarios || []).filter(x => x.name === nm)[0]; return { k: o.key, ok: c.ok, irrB: c.ok ? c.B.irr : null, scenIrr: sc ? sc.irr : null, holdings: c.ok ? c.holdings.length : -1, inter: c.ok ? c.interaction : null, eff: c.ok ? c.holdings[0] && c.holdings[0].impact : null, total: c.ok ? c.total : null }; }); });
  check('the portfolio without each holding equals the "without each holding" IRR Portfolio Analysis already shows', wo.length === 3 && wo.every(x => x.ok && near(x.irrB, x.scenIrr, 1e-9)), JSON.stringify(wo.map(x => [x.k, x.irrB, x.scenIrr])));
  check('one differing holding: its effect is the whole change and the interaction is exactly zero, for every measure', wo.every(x => x.holdings === 1 && IDS.every(i => x.inter[i] === 0 || x.inter[i] === null || Math.abs(x.inter[i]) < 1e-9 * Math.max(1, Math.abs(x.total[i])))), JSON.stringify(wo.map(x => x.holdings)));
  /* (3) the case states equal each holding under its own case drivers */
  const cs = await p.evaluate(() => ['Upside', 'Downside'].map(c => { const st = bkPortfolioCompareState('case:' + c), saved = bkPortfolioLoad(); const own = saved.map(sn => Object.assign({}, sn, bkScenarioOverrides(sn, c), { scenarioCase: 'Base' })); const r = bkPortfolioAnalysis(own), m = bkPortfolioCompare(bkPortfolioCompareState('base'), st);
    return { c, same: JSON.stringify(st.map(x => x.snap)) === JSON.stringify(own), irr: r.irr, cmpIrr: m.ok ? m.B.irr : null, gav: r.gav, cmpGav: m.ok ? m.B.value : null }; }));
  check('the Upside and Downside states are each holding under its own case drivers, and the measures equal the engine\'s for that list', cs.every(x => x.same && near(x.cmpIrr, x.irr) && near(x.cmpGav, x.gav)), JSON.stringify(cs));
  /* (4) attribution */
  const pairs = [['base', 'case:Downside'], ['base', 'case:Upside'], ['case:Upside', 'case:Downside'], ['base', 'without:pf-two'], ['without:pf-one', 'without:pf-dev']];
  for (const [a, c] of pairs) {
    const r = await p.evaluate(([a, c]) => { const R = bkPortfolioCompare(bkPortfolioCompareState(a), bkPortfolioCompareState(c)); if (!R.ok) return { ok: false, e: R.errors }; const SA = bkPortfolioCompareState(a), SB = bkPortfolioCompareState(c), ids = ['value', 'debt', 'eqv', 'noi', 'ltv', 'cap', 'irr', 'moic', 'mat'];
      /* independent: swap each differing holding into A by hand and run Portfolio Analysis directly */
      const mine = (list) => { const r = bkPortfolioAnalysis(list.map(x => x.snap)); return { value: r.gav, debt: r.debt, eqv: r.equity, noi: r.noi, ltv: r.ltv, cap: r.capRate, irr: r.irr, moic: r.moic, mat: r.maturing }; };
      const A0 = mine(SA), ind = R.holdings.map(h => { const bb = SB.filter(x => x.key === h.key)[0], aa = SA.filter(x => x.key === h.key)[0]; const list = aa ? SA.map(x => x.key === h.key ? bb : x).filter(Boolean) : SA.concat([bb]); const m = mine(list); const o = {}; ids.forEach(i => { o[i] = m[i] === null || A0[i] === null ? null : m[i] - A0[i]; }); return o; });
      return { ok: true, n: R.holdings.length, eff: R.holdings.map(h => h.impact), ind, rec: R.reconcile, total: R.total, inter: R.interaction, ids }; }, [a, c]);
    check(a + ' vs ' + c + ': runs, ' + (r.n || 0) + ' holdings differ', r.ok && r.n > 0, JSON.stringify(r.e || r.n));
    if (!r.ok) continue;
    const effOK = r.eff.every((e, k) => r.ids.every(i => near(e[i], r.ind[k][i], 1e-9)));
    check(a + ' vs ' + c + ': each holding\'s effect equals an independent run of A with only that holding swapped', effOK);
    check(a + ' vs ' + c + ': effects + interaction = total change, for all measures', IDS.every(i => r.rec[i] === null || Math.abs(r.rec[i]) < 1e-9), JSON.stringify(r.rec));
  }
  const rev = await p.evaluate(() => { const f = bkPortfolioCompare(bkPortfolioCompareState('base'), bkPortfolioCompareState('case:Downside')), r = bkPortfolioCompare(bkPortfolioCompareState('case:Downside'), bkPortfolioCompareState('base')); return { f: f.total, r: r.total }; });
  check('A against B is the negative of B against A in the total change', IDS.every(i => (rev.f[i] === null && rev.r[i] === null) || near(rev.f[i], -rev.r[i], 1e-9)), JSON.stringify(rev));
  /* (2) nothing written */
  check('a comparison writes nothing: the saved portfolio and the open deal are identical afterwards', (await store()) === before);
  /* (5) the page */
  const pg = await p.evaluate(async () => { showSheet('Portfolio Compare'); await new Promise(r => setTimeout(r, 600)); bkPortfolioCompareRun(); await new Promise(r => setTimeout(r, 900)); const t = document.getElementById('viewport').innerText; return { b1: /1\. What differs/.test(t), b2: /2\. What it did/.test(t), b3: /3\. Why/.test(t), meas: ['Gross asset value', 'Portfolio IRR', 'Portfolio multiple', 'Debt maturing'].every(x => t.includes(x)), inter: /Interaction/.test(t) && /Total change/.test(t), nav: [...document.querySelectorAll('a,button,div,span')].some(e => e.children.length === 0 && /Portfolio Compare/.test(e.textContent)) }; });
  check('the page shows the three blocks, the measures, the interaction and total lines, and is in the Portfolio navigation', pg.b1 && pg.b2 && pg.b3 && pg.meas && pg.inter && pg.nav, JSON.stringify(pg));
  check('the page changes nothing either', (await store()) === before);
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', '239-bk-portfolio-compare.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  check('the part contains no IRR, XIRR or discounting code (only the existing functions are called)', !/\b(xirr|bkXirr|bkIrr|irr\s*\(|Math\.pow\(\s*1\s*\+|npv|discount)/i.test(src));
  check('no page errors', errs.length === 0, errs.join(' | '));
  console.log('portfolio compare: ' + checks + ' checks, ' + bad.length + ' failures'); if (bad.length) { console.log('FAILED: ' + bad.join(' || ')); process.exit(1); } await b.close();
})();
