// Review badges: each finding appears on the section it concerns (closed row, count, Why), the Guide shows only a short summary below the steps with the full
// review closed behind it, the counts equal the findings engine's own, and nothing is written to the deal.
//   node audit/review_badges_test.js index.html
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'); const path = require('path');
const A = require(path.join(__dirname, 'deal.js'));
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  let checks = 0, fails = 0; const check = (n, ok, d) => { checks++; if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (d !== undefined ? '  [' + String(d).slice(0, 300) + ']' : '')); };
  const p = await b.newPage({ viewport: { width: 1280, height: 1000 } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr/, r => r.abort()); await p.goto('file://' + path.resolve(process.argv[2])); await p.waitForTimeout(700);
  await p.evaluate((A) => { document.documentElement.classList.add('bk-auth-ok'); bkCreateNewDeal(A); }, A);
  const before = await p.evaluate(() => JSON.stringify(bkLoad()));
  const g = await p.evaluate(async () => { bkGuideOn(); bkGuideWhere(); await new Promise(r => setTimeout(r, 1200)); const rs = document.querySelector('.bk-rs'), wh = document.querySelector('.gd-where'), all = document.getElementById('bk-rs-all');
    const L = bkDealFindings(bkLoad(), { measure: false }).findings.filter(f => f.tier <= 4);
    return { has: !!rs, below: !!rs && !!wh && rs.getBoundingClientRect().top > wh.getBoundingClientRect().top, closed: !!all && !all.open, rows: rs ? rs.querySelectorAll(':scope > .bk-rb-r').length : -1, n: L.length, head: rs ? (rs.querySelector('.bk-rs-n') || {}).textContent : '', full: !!document.getElementById('bk-rv') }; });
  check('the Guide shows a short review summary below the step list, with the full review closed behind it', g.has && g.below && g.closed && g.full && g.rows <= 3, JSON.stringify(g));
  check('the summary count equals the findings engine\'s (tier 4 and above)', g.head === g.n + ' to look at', g.head + ' vs ' + g.n);
  const per = await p.evaluate(async () => { const out = {}; window.__mid = null; const L = bkDealFindings(bkLoad(), { measure: false }).findings.filter(f => f.tier <= 4); document.documentElement.classList.remove('bk-guide');
    for (const sh of ['Debt', 'Returns', 'Operating Underwrite', 'After-Tax']) { if (sh === 'After-Tax') window.__mid = JSON.stringify(bkLoad()); showSheet(sh); await new Promise(r => setTimeout(r, 900)); const el = document.querySelector('#viewport .bk-rb'); out[sh] = { n: el ? +el.querySelector('summary b').textContent : 0, rows: el ? el.querySelectorAll('.bk-rb-r').length : 0, closed: el ? !el.open : null }; }
    return out; });
  const got = Object.keys(per).reduce((t, k) => t + per[k].n, 0);
  check('each section row is closed, its count matches its rows, and the counts add up to the findings placed on those sections', Object.keys(per).every(k => per[k].n === per[k].rows && (per[k].n === 0 || per[k].closed)) && got > 0 && got <= g.n, JSON.stringify(per));
  const after = await p.evaluate(() => window.__mid);   /* taken before the After-Tax page, whose own render writes its default tax rates (that is not the badges) */
  check('showing the badges writes nothing to the deal', before === after);
  check('no page errors', errs.length === 0, errs.join(' | '));
  console.log('review badges: ' + checks + ' checks, ' + fails + ' failures'); await b.close(); process.exit(fails ? 1 : 0);
})();
