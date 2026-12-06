// Regression tests for the covenant findings F1-F7 (owner-approved corrections). Output assertions on the built page; no mutation suite.
//   node audit/covenant_fix_test.js index.html
const { chromium } = require('playwright'); const path = require('path');
const A = require(path.join(__dirname, 'deal.js')), V = require(path.join(__dirname, 'devdeal.js'));
const html = path.resolve(process.argv[2] || 'index.html'); let fails = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { fails++; console.log('FAIL: ' + m); } };
const close = (a, b, t, m) => ok(Math.abs(a - b) <= (t || 1e-9) * Math.max(1, Math.abs(b)), m + ' (got ' + a + ', expected ' + b + ')');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 1200 } });
  await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort());
  await p.goto('file://' + html); await p.waitForTimeout(700);
  const ev = (fn, arg) => p.evaluate(fn, arg);
  const setup = o => ev(o => { document.documentElement.classList.add('bk-auth-ok'); bkCreateNewDeal(o); return true; }, o);
  const page = (sh) => ev(async sh => { showSheet(sh); await new Promise(r => setTimeout(r, 250)); const v = document.getElementById('viewport');
    return { rows: [...v.querySelectorAll('tr')].map(tr => [...tr.children].map(c => c.innerText.trim().replace(/\s+/g, ' '))), tables: [...v.querySelectorAll('table')].map(t => ({ cap: ((t.querySelector('caption') || {}).textContent || '').trim(), rows: [...t.querySelectorAll('tr')].map(tr => [...tr.children].map(c => c.innerText.trim().replace(/\s+/g, ' '))) })), text: v.innerText }; }, sh);
  const row = (pg, start) => pg.rows.find(r => r[0] && r[0].startsWith(start));
  const x = t => parseFloat(String(t).replace(/[^0-9.\-]/g, ''));

  // F6: a development deal reads real NOI on either lender basis (before reserves = after + the month's reserves)
  for (const basis of ['before', 'after']) {
    await setup(Object.assign({}, V, { lenderNoiBasis: basis, reserves: 60000 }));
    const r = await ev(() => { const dv = bkDevDebtView(), rows = bkMonthlyReturns().rows; return { mo: dv.takeoutMo, m: dv.monthly.map(z => ({ m: z.m, noi: z.noi, ds: z.ds, has: z.hasDs })), rows: rows.map(z => ({ m: z.m, noi: z.noi, nb: z.noiBeforeReserves })) }; });
    const t = r.m.filter(z => z.has); ok(t.length > 0, 'F6 ' + basis + ': permanent months exist');
    t.forEach(z => { const row = r.rows.find(q => q.m === z.m); close(z.noi, basis === 'after' ? row.noi : row.nb, 1e-9, 'F6 ' + basis + ' month ' + z.m + ' covenant NOI'); ok(z.noi > 0, 'F6 ' + basis + ' month ' + z.m + ' NOI is not zero'); });
    const z0 = r.rows.find(q => q.m === r.mo); if (basis === 'before') ok(z0.nb > z0.noi, 'F6: NOI before reserves exceeds NOI after reserves in an operating month with reserves');
    const mon = await ev(() => { const t = bkCovenantMonthlyT12(); return (t.rows || []).filter(q => q.dscr != null && isFinite(q.dscr)).map(q => q.dscr); });
    ok(mon.length > 0 && Math.min.apply(null, mon) > 0.5, 'F6 ' + basis + ': monthly DSCR is not zero (min ' + Math.min.apply(null, mon).toFixed(3) + ')');
    // F2: QA coverage on a development deal is the permanent loan's lowest tested year, not the land loan
    const qa = row(await page('QA'), 'Debt Service Coverage'); const exp = await ev(() => Math.min.apply(null, bkDevDebtView().years.filter(a => a.tested && a.ds > 0).map(a => a.noi / a.ds)));
    ok(!!qa, 'F2 ' + basis + ': QA shows a coverage band'); if (qa) { ok(Math.abs(x(qa[1]) - exp) < 0.006, 'F2 ' + basis + ': QA ' + qa[1] + ' = permanent loan ' + exp.toFixed(3)); const land = await ev(() => bkDebt().dscr); ok(Math.abs(x(qa[1]) - land) > 0.5 || Math.abs(exp - land) < 0.01, 'F2: QA is not the land loan (' + land.toFixed(2) + 'x)'); }
    // F1: the development covenant page states the lender NOI basis it tests and sizes on
    const cm = await page('Covenant Monitor'); ok(new RegExp('lender NOI basis \\(' + basis + ' reserves\\)').test(cm.text), 'F1 ' + basis + ': development Covenant Monitor states the lender NOI basis');
  }
  // F3: Debt Yield at Close respects the lender NOI basis
  for (const basis of ['after', 'before']) {
    await setup(Object.assign({}, A, { lenderNoiBasis: basis }));
    const d = await ev(() => { const d = bkDebt(); return { loan: d.loan, n: d.dscrNoi, before: d.op.noi }; }); const dy = row(await page('Debt'), 'Debt Yield at Close');
    ok(Math.abs(x(dy[1]) / 100 - d.n / d.loan) < 0.00006, 'F3 ' + basis + ': Debt Yield at Close ' + dy[1] + ' = lender-basis NOI / loan ' + (100 * d.n / d.loan).toFixed(3) + '%');
    if (basis === 'after') ok(Math.abs(d.n - d.before) > 1, 'F3: the two NOI bases differ on this deal');
  }
  // F4: Financing Compare shows both DSCRs on an interest-only loan, each labelled
  await setup(Object.assign({}, A, { repayType: 'Interest only', minDebtYield: 0.09 }));
  const d4 = await ev(() => { const d = bkDebt(); return { am: d.dscrAmortizing, act: d.dscr }; }); const fc = await page('Financing Compare');
  const ra = row(fc, 'Lender DSCR on the amortizing payment, base'), rb = row(fc, 'Lender DSCR on the actual payment, base'), sa = row(fc, 'Lender DSCR on the actual payment, stressed'), sm = row(fc, 'Lender DSCR on the amortizing payment, stressed');
  ok(ra && rb && sa && sm, 'F4: all four labelled DSCR rows present');
  if (ra && rb && sa && sm) { close(x(ra[1]), d4.am, 0.006, 'F4 amortizing base'); close(x(rb[1]), d4.act, 0.006, 'F4 actual base'); ok(x(rb[1]) > x(ra[1]) + 0.05, 'F4: interest-only actual DSCR exceeds the amortizing sizing DSCR'); ok(x(sa[1]) > x(sm[1]), 'F4: stressed actual exceeds stressed amortizing'); }
  // F5: strict comparison; a debt-yield minimum 0.00005 above the loan's own year-1 debt yield fails on every surface
  await setup(Object.assign({}, A, { minDebtYield: undefined }));
  const dy1 = await ev(() => { const u = bkAnnualCF(), d = bkDebt(); return bkLenderNoi(u.arr[0], bkLoad()) / d.annual[0].ending; });
  await setup(Object.assign({}, A, { minDebtYield: dy1 + 0.00005 }));
  const cm = await page('Covenant Monitor'); const ann = cm.tables.find(t => /Annual/i.test(t.cap) || /Covenant Monitor/.test(t.cap)) || cm.tables[0];
  const dyTest = ann.rows.find(r => /debt yield test/i.test(r[0] || '') || /debt yield.*pass/i.test(r[0] || '')); const sumTxt = cm.text;
  ok(dyTest && /FAIL/.test(dyTest[1]), 'F5: annual debt-yield test fails at 0.00005 below the minimum (' + (dyTest && dyTest[1]) + ')');
  ok(/WATCH/.test(sumTxt), 'F5: period summary and monthly test also flag it');
  // F7: the year-1 statement-NOI coverage figures say so
  await setup(Object.assign({}, A));
  const dr = row(await page('Debt'), 'Debt Service Coverage'); ok(dr && /year-1 underwriting NOI/.test(dr[0]), 'F7: Debt page coverage labelled with its NOI basis (' + (dr && dr[0]) + ')');
  const qa7 = row(await page('QA'), 'Debt Service Coverage'); ok(qa7 && /year-1 underwriting NOI/.test(qa7[0]), 'F7: QA coverage labelled with its NOI basis');
  console.log(checks + ' checks, ' + fails + ' failed'); await b.close(); process.exit(fails ? 1 : 0);
})();
