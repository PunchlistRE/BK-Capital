// The investor summary states the purchase price that earns the hurdle (owner-approved, December 2026): an acquisition only, every other assumption as entered, solved against the real engine on a scratch copy; nothing is written.
//   node audit/report_hurdle_price_test.js index.html
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'); const path = require('path');
const A = require(path.join(__dirname, 'deal.js')), V = require(path.join(__dirname, 'devdeal.js'));
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  let checks = 0, fails = 0; const check = (n, ok, d) => { checks++; if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (d !== undefined ? '  [' + String(d).slice(0, 400) + ']' : '')); };
  const open = async (deal) => { const ctx = await b.newContext({ viewport: { width: 1300, height: 1000 } }), p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort()); await p.goto('file://' + path.resolve(process.argv[2])); await p.waitForTimeout(700);
    await p.evaluate((d) => { document.documentElement.classList.add('bk-auth-ok'); bkCreateNewDeal(d); }, deal); await p.waitForTimeout(500); return { p, errs }; };
  const report = (p) => p.evaluate(() => { bkReportHTML(); /* the first report on a fresh deal fills the model's defaults (same on main); the deal is then stable */ const before = JSON.stringify(bkLoad()); const h = bkReportHTML(); const after = JSON.stringify(bkLoad()); const t = h.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    const m = t.match(/the purchase price that earns exactly the ([\d.]+)% hurdle is about \$([\d.]+)M ?, (?:([\d.]+)% (below|above) the \$([\d.]+)M|the price) in this case/); return { m, unchanged: before === after, has: /earns exactly the/.test(t), price: Number(bkLoad().purchasePrice), hurdle: (bkPolicy().targetIRR) }; });

  // 1. an acquisition: the sentence is present, the price reaches the hurdle on the real engine, nothing is written
  let { p, errs } = await open(A); let r = await report(p);
  check('acquisition: the summary states the purchase price that earns the hurdle', !!r.m, r.m && r.m[0]);
  if (r.m) {
    const stated = Number(r.m[2]) * 1e6, irr = await p.evaluate((px) => bkRunScenario({ purchasePrice: px }).irr, stated);
    check('the stated price earns the hurdle on the real engine (within 0.15 points)', Math.abs(irr - r.hurdle) < 0.0015, 'IRR at $' + stated + ' = ' + irr + ', hurdle ' + r.hurdle);
    const rel = r.m[4] ? (r.m[4] === 'below' ? -1 : 1) * Number(r.m[3]) / 100 : 0, actual = stated / r.price - 1;
    check('the stated difference from the price in the deal matches (within 0.1 points)', Math.abs(rel - actual) < 0.001, 'stated ' + rel + ' actual ' + actual);
    const lowerPrice = stated < r.price, deal = await p.evaluate(() => bkMonthlyReturns().irr);
    check('"below" when the deal returns less than the hurdle, "above" when more', r.m[4] ? ((r.m[4] === 'below') === (deal < r.hurdle) || Math.abs(deal - r.hurdle) < 0.001) : true, 'deal IRR ' + deal + ' hurdle ' + r.hurdle + ' ' + (r.m[4] || 'equal'));
  }
  check('the saved deal is not changed by writing the report', r.unchanged);
  // 2. a deal that returns more than the hurdle states a price above the one in the deal
  await p.evaluate(() => { const s = bkLoad(); s.exitCap = 0.045; bkSave(s); }); r = await report(p);
  const hi = await p.evaluate(() => bkMonthlyReturns().irr);
  check('a deal that clears the hurdle: the price is stated as above the price in the deal (or omitted when no price up to twice the asking reaches it)', !r.has || (r.m && r.m[4] === 'above' && hi > r.hurdle), 'IRR ' + hi + (r.m ? ' ' + r.m[0].slice(0, 120) : ' omitted'));
  check('no page errors (acquisition)', errs.length === 0, errs.join(' | '));
  // 3. a development deal does not state it
  ({ p, errs } = await open(V)); r = await report(p);
  check('development: the sentence is not shown (the purchase price is not the lever on a ground-up deal)', !r.has);
  check('no page errors (development)', errs.length === 0, errs.join(' | '));
  console.log('report hurdle price: ' + checks + ' checks, ' + fails + ' failures');
  await b.close(); process.exit(fails ? 1 : 0);
})();
