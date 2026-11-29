// An entered 0% is a value, not a blank (owner-approved bug fix, November 2026). The investor PDF's exit cap x rent growth grid turned a 0% rent growth into 3% (`Number(x) || 0.03`), so its centre was not the deal.
// It now takes the growth that drives the deal's income (as the Sensitivity page does), keeps 0% as 0%, varies only that growth, and its centre cell is the deal's own levered IRR.
//   node audit/zero_values_test.js index.html
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'); const path = require('path');
const A = require(path.join(__dirname, 'deal.js'));
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  let checks = 0, fails = 0; const failed = []; const check = (n, ok, d) => { checks++; if (!ok) { fails++; failed.push(n.slice(0, 80)); } console.log((ok ? 'PASS ' : 'FAIL ') + n + (d !== undefined ? '  [' + String(d).slice(0, 400) + ']' : '')); };
  const p = await (await b.newContext({ viewport: { width: 1300, height: 900 } })).newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort()); await p.goto('file://' + path.resolve(process.argv[2])); await p.waitForTimeout(700);
  await p.evaluate((d) => { document.documentElement.classList.add('bk-auth-ok'); bkCreateNewDeal(d); }, A);
  const at = (x) => p.evaluate((x) => { const s = bkLoad(); Object.assign(s, x); bkSave(s); const g = bkReportSensitivity(), base = bkMonthlyReturns().irr; return { key: g.key, centreGrowth: g.rg[2], centreCap: g.ec[2], centre: g.v[2][2], base, exitCap: bkLoad().exitCap }; }, x);
  const r3 = await at({ rentGrowth: 0.03 });
  check('with 3% rent growth the PDF grid is centred on 3% and the deal\'s exit cap, and its centre cell is the deal\'s levered IRR', r3.key === 'rentGrowth' && Math.abs(r3.centreGrowth - 0.03) < 1e-12 && Math.abs(r3.centreCap - r3.exitCap) < 1e-12 && Math.abs(r3.centre - r3.base) < 1e-9, JSON.stringify(r3));
  const r0 = await at({ rentGrowth: 0 });
  check('an entered 0% rent growth stays 0% (it used to become 3%), and the centre cell is still the deal', Math.abs(r0.centreGrowth) < 1e-12 && Math.abs(r0.centre - r0.base) < 1e-9, JSON.stringify(r0));
  const pdf = await p.evaluate(() => bkReportHTML());
  check('the investor PDF prints the 0% column', /0\.00%/.test(pdf) && !/>3\.00%<\/th>[\s\S]{0,40}>3\.50%</.test(pdf));
  const scr = await p.evaluate(async () => { showSheet('Sensitivity'); await new Promise(r => setTimeout(r, 800)); const t = [...document.querySelectorAll('#viewport table')].find(t => /Exit Cap/.test(t.innerText) && /Rent Growth/.test(t.innerText) && t.rows.length >= 6); return { centre: t.rows[3].cells[3].innerText.split('\n')[0], base: (bkMonthlyReturns().irr * 100).toFixed(2) + '%' }; });
  check('the Sensitivity page\'s grid agrees: at 0% growth its centre is the deal\'s levered IRR', scr.centre === scr.base, JSON.stringify(scr));
  check('no page errors', errs.length === 0, errs.join('|'));
  console.log('zero values: ' + checks + ' checks, ' + fails + ' failures' + (fails ? ' -- failed: ' + failed.join(' || ') : '')); await b.close(); process.exit(fails ? 1 : 0);
})();
