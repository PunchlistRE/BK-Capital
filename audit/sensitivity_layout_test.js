// Sensitivity layout cleanup (owner-approved, 17 Dec 2026): the explorer's settings sit in an even two-column grid (one column on a phone), the repeated break-even verdict is said once and the rows are muted,
// the Detailed grids band carries one explanatory line. Layout only: every setting, figure and label is still there.
//   node audit/sensitivity_layout_test.js index.html
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'); const path = require('path');
const A = require(path.join(__dirname, 'deal.js'));
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  let checks = 0, fails = 0; const failed = []; const check = (n, ok, d) => { checks++; if (!ok) { fails++; failed.push(n.slice(0, 80)); } console.log((ok ? 'PASS ' : 'FAIL ') + n + (d !== undefined ? '  [' + String(d).slice(0, 400) + ']' : '')); };
  const open = async (w) => { const ctx = await b.newContext({ viewport: { width: w, height: 1000 } }), p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
    await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort()); await p.goto('file://' + path.resolve(process.argv[2])); await p.waitForTimeout(700);
    await p.evaluate((d) => { document.documentElement.classList.add('bk-auth-ok'); bkCreateNewDeal(d); showSheet('Sensitivity'); }, A); await p.waitForTimeout(900); return p; };
  const geo = (p) => p.evaluate(() => { const c = document.querySelector('.bk-sx-controls'), k = [...c.querySelectorAll('.bk-sx-ctl')].map(e => e.getBoundingClientRect()), r = c.querySelector('[data-sx-reset]').getBoundingClientRect();
    return { n: k.length, cols: new Set(k.map(x => Math.round(x.left))).size, rows: new Set(k.map(x => Math.round(x.top))).size, resetBelow: r.top >= Math.max(...k.map(x => x.bottom)) - 1, sels: [...c.querySelectorAll('select')].map(s => s.getAttribute('data-sx')).join(), over: c.scrollWidth > c.clientWidth + 1 }; });
  const d = await open(1300), g = await geo(d);
  check('desktop: the four settings sit in two even columns and two rows, Reset on its own line below', g.n === 3 + 1 && g.cols === 2 && g.rows === 2 && g.resetBelow && !g.over, JSON.stringify(g));
  check('every setting is still there (metric, heat map rows, heat map columns, step size)', /metric/.test(g.sels) && /gy/.test(g.sels) && /gx/.test(g.sels) && await d.evaluate(() => document.querySelectorAll('[data-sx-step]').length === 3));
  const be = await d.evaluate(() => { const c = [...document.querySelectorAll('.bk-sx-card')].find(e => /^Break-even/.test(e.innerText.trim())), rows = [...c.querySelectorAll('tbody tr')]; return { note: (c.querySelector('.bk-sx-be-note') || {}).innerText, rows: rows.length, muted: rows.every(r => +getComputedStyle(r.querySelector('.cushion-neg')).opacity < 1), txt: [...new Set(rows.map(r => r.lastElementChild.innerText.trim()))].join('|') }; });
  check('break-even: when every driver is already below target the verdict is said once, and the seven rows keep their figures with the verdict muted', /Every driver is already below the target/.test(be.note || '') && be.rows === 7 && be.muted && be.txt === 'Already below target', JSON.stringify(be));
  const dg = await d.evaluate(() => { const a = [...document.querySelectorAll('.bk-sx-card')].find(e => /^Detailed grids/.test(e.innerText.trim())); return a ? a.innerText : ''; });
  check('the Detailed grids band carries its explanatory line above the dropdown', /Every grid the explorer draws from/.test(dg), dg.replace(/\n/g, ' / '));
  const m = await open(390), gm = await geo(m);
  check('phone: one column, nothing overflows', gm.cols === 1 && !gm.over && await m.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), JSON.stringify(gm));
  check('no page errors', d.errs.length === 0 && m.errs.length === 0, d.errs.concat(m.errs).join('|'));
  console.log('sensitivity layout: ' + checks + ' checks, ' + fails + ' failures' + (fails ? ' -- failed: ' + failed.join(' || ') : '')); await b.close(); process.exit(fails ? 1 : 0);
})();
