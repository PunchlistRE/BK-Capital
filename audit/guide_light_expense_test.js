// Guide advice: an entered expense line far below what a building this size runs is raised as a proposal (owner-approved, December 2026).
//   repairs and maintenance < $250 a unit, on-site payroll < $300, contract services < $150 (a convention stated in the advice text); acquisitions of 5+ units; blank lines are the expected-input rule's, not this one.
//   A proposal only: the deal is unchanged until it is accepted. No calculation changed.
//   node audit/guide_light_expense_test.js index.html
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'); const path = require('path');
const A = require(path.join(__dirname, 'deal.js'));
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  let checks = 0, fails = 0; const check = (n, ok, d) => { checks++; if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (d !== undefined ? '  [' + String(d).slice(0, 400) + ']' : '')); };
  const ctx = await b.newContext({ viewport: { width: 1300, height: 1000 } }), p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort()); await p.goto('file://' + path.resolve(process.argv[2])); await p.waitForTimeout(700);
  await p.evaluate((d) => { document.documentElement.classList.add('bk-auth-ok'); bkCreateNewDeal(d); }, A);
  const set = (x) => p.evaluate((x) => { const s = bkLoad(); Object.keys(x).forEach(k => { if (x[k] === undefined) delete s[k]; else s[k] = x[k]; }); bkSave(s); }, x);
  const adv = () => p.evaluate(() => bkGuideAdvice().filter(a => a.fix && ['rm', 'payroll', 'contract'].includes(a.fix.k)).map(a => ({ k: a.fix.k, v: a.fix.v, text: a.text, lvl: a.lvl })));
  await set({ dealType: 'Acquisition', units: 20, rm: 20000, payroll: 20000, contract: 10000 });
  let a = await adv(); const keys = () => a.map(x => x.k).sort().join(',');
  check('normal lines ($1,000 / $1,000 / $500 a unit): no light-expense advice', a.length === 0, JSON.stringify(a));
  await set({ rm: 2000, payroll: 2000, contract: 1000 }); a = await adv();
  check('all three far below: three proposals', keys() === 'contract,payroll,rm', keys());
  check('each proposes the floor for 20 units ($5,000 / $6,000 / $3,000)', a.every(x => ({ rm: 5000, payroll: 6000, contract: 3000 })[x.k] === x.v), JSON.stringify(a.map(x => [x.k, x.v])));
  check('the text states the per-unit figure and is an observation, not a warning', a.every(x => /a unit/.test(x.text) && x.lvl === 'info'), a[0] && a[0].text);
  await set({ rm: '', payroll: 0, contract: '' }); a = await adv();
  check('blank or zero lines are not this rule\'s (the expected-input rule asks for them)', a.length === 0, JSON.stringify(a));
  const before = await p.evaluate(() => JSON.stringify(bkLoad()));
  await set({ rm: 2000 }); await adv(); const mid = await p.evaluate(() => JSON.stringify(bkLoad()));
  const after = await p.evaluate(() => { bkGuideAdvice(); return JSON.stringify(bkLoad()); });
  check('reading the advice does not change the deal', mid === after);
  await set({ units: 4, rm: 100 }); a = await adv();
  check('under 5 units: no advice', a.length === 0, JSON.stringify(a));
  await set({ units: 20, dealType: 'Development', rm: 100 }); a = await adv();
  check('a development: no advice', a.length === 0, JSON.stringify(a));
  check('no page errors', errs.length === 0, errs.join('|'));
  console.log(checks + ' checks, ' + fails + ' failures'); await b.close(); process.exit(fails ? 1 : 0);
})();
