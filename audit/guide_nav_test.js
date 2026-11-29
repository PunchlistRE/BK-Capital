// Output directory and guide navigation (owner-approved, November 2026). The output directory lists every output this deal produces by the question it answers and opens each where it already lives; the guide,
// the search box and Ask the guide use it (and the Inputs index) to send you to the input you need or the output that answers you. No new menus, no copies of pages, nothing written.
//   node audit/guide_nav_test.js index.html
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'); const path = require('path');
const A = require(path.join(__dirname, 'deal.js')), D = require(path.join(__dirname, 'devdeal.js'));
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  let checks = 0, fails = 0; const failed = []; const check = (n, ok, d) => { checks++; if (!ok) { fails++; failed.push(n.slice(0, 80)); } console.log((ok ? 'PASS ' : 'FAIL ') + n + (d !== undefined ? '  [' + String(d).slice(0, 500) + ']' : '')); };
  const open = async (deal) => { const ctx = await b.newContext({ viewport: { width: 1300, height: 1000 } }), p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
    await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort()); await p.goto('file://' + path.resolve(process.argv[2])); await p.waitForTimeout(700);
    await p.evaluate((d) => { document.documentElement.classList.add('bk-auth-ok'); bkCreateNewDeal(d); }, deal); return p; };
  const snap = (p) => p.evaluate(() => JSON.stringify(bkLoad(), (k, v) => (k === '_hist' || k === '_guide' || k === 'rolloverAssumptions') ? undefined : v));
  const p = await open(A), before = await snap(p);

  /* ---- the directory ---- */
  const ix = await p.evaluate(() => bkOutputsIndex().map(g => ({ label: g.label, items: g.items.map(i => i.sheet) })));
  const labels = ix.map(g => g.label);
  check('the directory groups outputs by purpose: operating performance, valuation, financing, returns, tax and investor reporting (development only on a development deal)', ['Operating performance', 'Valuation', 'Financing', 'Returns', 'Tax', 'Investor reporting'].every(l => labels.includes(l)) && !labels.includes('Development'), labels.join());
  const all = ix.flatMap(g => g.items);
  const real = await p.evaluate((all) => all.filter(s => !RENDERERS[s]), all);
  check('every entry is a page or report that exists; none is listed twice', real.length === 0 && new Set(all).size === all.length, real.join());
  const pg = await p.evaluate(async () => { showSheet('Outputs Index'); await new Promise(r => setTimeout(r, 600)); const v = document.getElementById('viewport'); return { n: v.querySelectorAll('[data-bk-out]').length, t: v.innerText, menu: GROUPS.filter(g => g.sheets.includes('Outputs Index')).map(g => g.label).join(), label: bkNavLabel('Outputs Index') }; });
  check('the page shows each output with what it answers and an Open button, and sits first under Reports as "Output directory" (no new tab or menu)', pg.n === all.length && /Loan size, rate, payment, Lender DSCR/.test(pg.t) && pg.menu === 'Reports' && pg.label === 'Output directory', JSON.stringify([pg.n, all.length, pg.menu]));
  const bad = [];
  for (const s of all) { const r = await p.evaluate(async (s) => { showSheet('Outputs Index'); await new Promise(r => setTimeout(r, 120)); const b = document.querySelector('[data-bk-out="' + s.replace(/"/g, '\\"') + '"] button'); if (!b) return 'no button'; b.click(); await new Promise(r => setTimeout(r, 250)); return currentSheet === s ? '' : 'landed on ' + currentSheet; }, s); if (r) bad.push(s + ': ' + r); }
  check('every Open lands on that output where it already lives (' + all.length + ' outputs)', bad.length === 0, bad.join(' | '));
  const vis = await p.evaluate((all) => all.filter(s => { const h = bkNavHostOf(s); return !bkNavVisible({ sheets: [h] }).length; }), all);
  check('the directory lists only what the menus show for this deal\'s analysis', vis.length === 0, vis.join());
  const d = await open(D); const dl = await d.evaluate(() => bkOutputsIndex().map(g => g.label));
  check('a development deal adds its development outputs (budget, schedule, lease-up, draws, residual land)', dl.includes('Development') && await d.evaluate(() => bkOutputsIndex().find(g => g.id === 'development').items.map(i => i.sheet).join() === 'Development,Dev Schedule,Dev Lease-Up,Dev Draws,Residual Land'), dl.join());

  /* ---- no duplicate or misleading entries, for every analysis ---- */
  const x = await open(A);   /* these checks change the analysis and the leases, so they run on their own deal, not the one checked for writes below */
  const per = await x.evaluate(() => { const out = {}; const s0 = bkLoad(); ['valuation', 'refinance', 'hold', 'acquisition', 'portfolio', 'business'].forEach(t => { const s = bkLoad(); s.analysisType = t; bkSave(s); out[t] = bkOutputsIndex().flatMap(g => g.items.map(i => i.sheet)); }); bkSave(s0); return out; });
  check('an analysis without investor returns lists the property value report, not the return summary it replaces (no entry twice under two names)', ['valuation', 'refinance', 'hold'].every(t => !per[t].includes('Valuation Report') && per[t].includes('Property Valuation Report') && per[t].includes('Present Value Report')) && per.acquisition.includes('Valuation Report'), JSON.stringify({ v: per.valuation }));
  check('a portfolio analysis lists the portfolio outputs; a business analysis the business valuation and report', per.portfolio.join() === 'Portfolio Analysis,Portfolio Report' && per.business.includes('Business Valuation') && per.business.includes('Business Report'), JSON.stringify([per.portfolio, per.business]));
  check('no analysis lists the same output twice', Object.values(per).every(l => new Set(l).size === l.length));
  const lease = await x.evaluate(() => { const a = bkOutputsIndex().flatMap(g => g.items.map(i => i.sheet)); const s = bkLoad(); s.commLeaseModel = true; s.leases = [{ tenant: 'Cafe', suite: 'G1', sf: 3000, status: 'Occupied', start: '2027-01-01', end: '2031-12-31', rent: 40, bump: 0.03, mkt: 40, recType: 'NNN', recFixed: 0 }]; s.commercialArea = 3000; bkSave(s); const b = bkOutputsIndex().flatMap(g => g.items.map(i => i.sheet)); delete s.leases; s.commLeaseModel = false; s.commercialArea = 0; bkSave(s); return { without: a.filter(x => /Lease/.test(x)), withL: b.filter(x => /Lease/.test(x)) }; });
  check('the tenant-by-tenant lease reports are listed only when the deal has commercial leases (they would be empty otherwise)', lease.without.length === 0 && lease.withL.join() === 'Lease Schedule,Lease Audit Report', JSON.stringify(lease));
  const kind = { a: await x.evaluate(async () => { showSheet('Outputs Index'); await new Promise(r => setTimeout(r, 400)); return document.querySelector('.bk-ox-lead').innerText; }), d: await d.evaluate(async () => { showSheet('Outputs Index'); await new Promise(r => setTimeout(r, 400)); return document.querySelector('.bk-ox-lead').innerText; }) };
  check('the page says which kind of deal it lists outputs for, and how development outputs are treated', /Acquisition/.test(kind.a) && /not listed for this one/.test(kind.a) && /development deal/.test(kind.d) && /listed under Development/.test(kind.d), JSON.stringify(kind));

  /* ---- the search box and Ask the guide use it ---- */
  const search = (q) => p.evaluate(async (q) => { bkPalette.open(); const i = document.getElementById('pl-pq'); i.value = q; i.dispatchEvent(new Event('input')); await new Promise(r => setTimeout(r, 60)); const t = [...document.querySelectorAll('#pl-pl .it')].map(e => e.innerText.split('\n')[0]); bkPalette.close(); return t; }, q);
  const sr = { dscr: await search('dscr'), npv: await search('npv'), promote: await search('promote'), sweep: await search('cash sweep') };
  check('the search box finds an output by what it answers: "dscr" finds Debt, "npv" the present value report, "promote" the waterfall, "cash sweep" the covenant monitor', sr.dscr.includes('Debt') && sr.npv.some(x => /Present Value/.test(x)) && sr.promote.includes('Equity Waterfall') && sr.sweep.includes('Covenant Monitor'), JSON.stringify(sr));
  const ask = await p.evaluate(() => { const go = (q) => (bkAsk(q)[0] || {}).title || ''; return { sweep: go('cash sweep'), draw: go('construction loan funding'), cov: (bkAskTopics().find(t => t.title === 'Covenant Monitor') || {}).go }; });
  check('Ask the guide answers with the output that answers the question ("cash sweep" goes to the covenant monitor)', /Covenant/.test(ask.sweep) && ask.cov && ask.cov.sheet === 'Covenant Monitor', JSON.stringify(ask));

  /* ---- the guide sends you to the input you need and to the output that answers you ---- */
  const steps = await p.evaluate(async () => { const out = {}; bkGuideOn(); for (const id of ['price', 'income', 'debt', 'partners', 'exit', 'tax']) { bkGuideGo(id); await new Promise(r => setTimeout(r, 350)); const el = document.getElementById('gd-out'); out[id] = el ? el.innerText : ''; } return out; });
  check('each step says where its answer shows (Sources & Uses, the cash flow, Debt, the waterfall, Returns, After-Tax), with a link to the whole directory', /Sources & Uses/.test(steps.price) && /Property CF|Cash flow/i.test(steps.income) && /^Where this shows: Debt/.test(steps.debt) && /Equity Waterfall|Annual/.test(steps.partners) && /Returns/.test(steps.exit) && /After-Tax/.test(steps.tax) && Object.values(steps).every(t => /All outputs/.test(t)), JSON.stringify(steps));
  const go = await p.evaluate(async () => { bkGuideGo('debt'); await new Promise(r => setTimeout(r, 350)); [...document.querySelectorAll('#gd-out button')][0].click(); await new Promise(r => setTimeout(r, 500)); return { sheet: currentSheet, guide: document.documentElement.classList.contains('bk-guide'), back: !!document.getElementById('bk-guide-back') }; });
  check('following it opens the output itself, and the guide steps aside with the way back', go.sheet === 'Debt' && !go.guide && go.back, JSON.stringify(go));
  const inp = await p.evaluate(async () => { const calls = []; const g = window.bkInputsGo; window.bkInputsGo = (k) => calls.push(k); bkGuideField('insurance'); window.bkInputsGo = g; return calls.join(); });
  check('an input the guide needs opens through the Inputs index\'s own jump (bkInputsGo)', inp === 'insurance');
  const pk = await p.evaluate(async () => { bkGuideOn(); bkGuideGo('review'); await new Promise(r => setTimeout(r, 700)); return document.querySelector('.gd').innerText; });
  check('the guide\'s last screen lists the output directory with the package', /Every output, by what it answers/.test(pk) && /Open the output directory/.test(pk));
  /* some pages save defaults when they are drawn (After-Tax: the tax rates and land share; Covenant Monitor: a minimum debt yield). Those are the pages' own writes, reported separately; the directory and the
     guide must add none of their own: the deal changes exactly as it does when the same pages are opened directly. */
  const ref = await open(A), r0 = await snap(ref);
  await ref.evaluate(async (all) => { for (const s of all) { showSheet(s); await new Promise(r => setTimeout(r, 120)); } showSheet('Insurance' in RENDERERS ? 'Insurance' : 'Home'); }, all);
  const changed = (a, b) => { a = JSON.parse(a); b = JSON.parse(b); return [...new Set(Object.keys(a).concat(Object.keys(b)))].filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k])).map(k => k + '=' + JSON.stringify(b[k])).sort().join(';'); };
  const mine = changed(before, await snap(p)), theirs = changed(r0, await snap(ref));
  check('the directory, the search, Ask the guide and the guide links write nothing of their own: the deal changes exactly as it does when the same pages are opened directly', mine === theirs, 'directory and guide: ' + mine + ' | pages opened directly: ' + theirs);
  check('no page errors', p.errs.length === 0 && d.errs.length === 0 && ref.errs.length === 0 && x.errs.length === 0, p.errs.concat(d.errs, ref.errs, x.errs).join('|'));
  console.log('guide nav: ' + checks + ' checks, ' + fails + ' failures' + (fails ? ' -- failed: ' + failed.join(' || ') : '')); await b.close(); process.exit(fails ? 1 : 0);
})();
