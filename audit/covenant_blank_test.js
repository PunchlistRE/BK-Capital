// Covenant debt yield, owner decision option B (November 2026): a blank minimum debt yield means NO debt-yield covenant, everywhere. Covenant Monitor no longer saves 8% when it opens, so a covenant test
// elsewhere never changes because a page was viewed. A covenant is entered deliberately. A deal that already carries the 8% the page used to save keeps it applied, labelled the model's old default, until confirmed or cleared.
//   node audit/covenant_blank_test.js index.html
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'); const path = require('path');
const A = require(path.join(__dirname, 'deal.js')), D = require(path.join(__dirname, 'devdeal.js'));
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  let checks = 0, fails = 0; const failed = []; const check = (n, ok, d) => { checks++; if (!ok) { fails++; failed.push(n.slice(0, 80)); } console.log((ok ? 'PASS ' : 'FAIL ') + n + (d !== undefined ? '  [' + String(d).slice(0, 400) + ']' : '')); };
  const open = async (deal, x, del) => { const ctx = await b.newContext({ viewport: { width: 1300, height: 1000 } }), p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
    await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort()); await p.goto('file://' + path.resolve(process.argv[2])); await p.waitForTimeout(700);
    await p.evaluate(([d, x]) => { document.documentElement.classList.add('bk-auth-ok'); bkCreateNewDeal(d); const s = bkLoad(); delete s.minDebtYield; Object.assign(s, x || {}); bkSave(s); }, [deal, x || null]); return p; };
  /* a loan large enough that the debt yield sits below 8% */
  const LOW = { acqLTV: 0.85, acqDSCR: 1.0 };
  const t12 = (p) => p.evaluate(() => JSON.stringify(bkCovenantMonthlyT12()));   /* the whole monthly covenant test the other pages read (src/086) */
  const p = await open(A, LOW);
  const before = await t12(p);
  const page = await p.evaluate(async () => { showSheet('Covenant Monitor'); await new Promise(r => setTimeout(r, 900)); const v = document.getElementById('viewport'); const rows = [...v.querySelectorAll('table.fin tr')].map(r => r.innerText.replace(/\s+/g, ' ')); return { saved: bkLoad().minDebtYield, dyRow: rows.find(r => /^Debt Yield \(/.test(r)) || '', test: rows.find(r => /^Debt Yield Test/.test(r)) || '', side: v.innerText.match(/Min Debt Yield\s*\n?\s*([^\n]+)/) }; });
  check('opening Covenant Monitor saves nothing into the deal (it used to save 8%)', page.saved === undefined, String(page.saved));
  check('with no covenant entered the page says so and tests nothing: "no covenant entered", "Not tested", "None entered"', /no covenant entered/.test(page.dyRow) && /Not tested/i.test(page.test) && !/PASS|FAIL/.test(page.test) && page.side && /None entered/.test(page.side[1]), JSON.stringify(page));
  check('the covenant tests elsewhere are the same before and after the page is viewed (a view never changes a result)', (await t12(p)) === before, before);
  const nc = await p.evaluate(() => !bkConflicts().some(c => c.id === 'debt.covenant-dy-default'));
  check('a blank covenant raises no Model Check (it is not a default being applied)', nc);

  /* entered deliberately */
  await p.evaluate(() => { const s = bkLoad(); s.minDebtYield = 0.09; bkSave(s); });
  const ent = await p.evaluate(async () => { showSheet('Covenant Monitor'); await new Promise(r => setTimeout(r, 900)); const rows = [...document.querySelectorAll('#viewport table.fin tr')].map(r => r.innerText.replace(/\s+/g, ' ')); return { dyRow: rows.find(r => /^Debt Yield \(/.test(r)) || '', test: rows.find(r => /^Debt Yield Test/.test(r)) || '' }; });
  check('the comparison above is sensitive: entering a covenant does change the monthly covenant test', (await t12(p)) !== before);
  check('a covenant the user enters (9%) is tested: the row names it and each year passes or fails', /min 9\.00%/.test(ent.dyRow) && /PASS|FAIL/.test(ent.test), JSON.stringify(ent));

  /* the 8% saved by the old page is kept, labelled, and can be confirmed or cleared */
  const q = await open(A, Object.assign({ minDebtYield: 0.08 }, LOW));
  const lg = await q.evaluate(async () => { const r0 = JSON.stringify(bkCovenantMonthlyT12()); showSheet('Covenant Monitor'); await new Promise(r => setTimeout(r, 900)); const v = document.getElementById('viewport'); const c = bkConflicts().find(x => x.id === 'debt.covenant-dy-default'); return { note: !!v.querySelector('.bk-covdy-note'), rule: c && c.level, applied: /min 8\.00%/.test(v.innerText), same: JSON.stringify(bkCovenantMonthlyT12()) === r0 }; });
  check('a deal that already carries the 8% the old page saved keeps it applied (no figure changes), labelled the model\'s old default with a Model Check', lg.note && lg.rule === 'WARN' && lg.applied && lg.same, JSON.stringify(lg));
  await q.evaluate(() => bkCovDYConfirm());
  check('confirming it makes it the user\'s: the label and the Model Check go', await q.evaluate(() => !bkCovDY().savedDefault && !bkConflicts().some(c => c.id === 'debt.covenant-dy-default') && bkLoad().minDebtYield === 0.08));
  const r = await open(A, Object.assign({ minDebtYield: 0.08 }, LOW)); await r.evaluate(() => bkCovDYClear());
  check('clearing it leaves no covenant (blank), and nothing is tested', await r.evaluate(() => bkLoad().minDebtYield === undefined && !bkCovDY().has));

  /* a development deal: the same rule on its own covenant page */
  const d = await open(D);
  const dv = await d.evaluate(async () => { showSheet('Covenant Monitor'); await new Promise(r => setTimeout(r, 900)); const t = document.getElementById('viewport').innerText; return { saved: bkLoad().minDebtYield, none: /no covenant entered|None entered|Not applicable/.test(t), pass: /Debt Yield Test[^\n]*PASS/.test(t) }; });
  check('on a development deal the page saves nothing either, and a blank covenant is not tested', dv.saved === undefined && dv.none && !dv.pass, JSON.stringify(dv));
  check('no page errors', [p, q, r, d].every(x => x.errs.length === 0), [p, q, r, d].map(x => x.errs.join('|')).join(' '));
  console.log('covenant blank: ' + checks + ' checks, ' + fails + ' failures' + (fails ? ' -- failed: ' + failed.join(' || ') : '')); await b.close(); process.exit(fails ? 1 : 0);
})();
