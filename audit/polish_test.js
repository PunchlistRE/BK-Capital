// Site polish (src/244 and the pass-1/2 presentation changes): second-row tabs are never cut off and share one width per row; the Overview shows one verdict;
// a page does not list the model-defaults finding twice; Model Checks states the finding in a line; portfolio tables have column headers; row heights are uniform.
//   node audit/polish_test.js index.html
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'); const path = require('path');
const A = require(path.join(__dirname, 'deal.js'));
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  let checks = 0; const bad = []; const check = (n, ok, d) => { checks++; if (!ok) bad.push(n + (d !== undefined ? '  [' + String(d).slice(0, 300) + ']' : '')); console.log((ok ? 'PASS ' : 'FAIL ') + n + (d !== undefined ? '  [' + String(d).slice(0, 240) + ']' : '')); };
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    const p = await b.newPage({ viewport: { width: w, height: h } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort()); await p.goto('file://' + path.resolve(process.argv[2])); await p.waitForTimeout(800);
    await p.evaluate((A) => { document.documentElement.classList.add('bk-auth-ok'); bkCreateNewDeal(A); bkSave(Object.assign(bkLoad(), A, { dealId: 'POL', name: 'Polish', acqLTV: '' })); bkPortfolioAddCurrent(); }, A);
    const tabs = [];
    for (const sh of ['Portfolio Analysis', 'Model Checks', 'Equity Waterfall', 'Operating Underwrite', 'Debt', 'Returns', 'IC Memo']) {
      await p.evaluate(s => showSheet(s), sh); await p.waitForTimeout(900);
      tabs.push(await p.evaluate((sh) => { const row = document.querySelector('.rb-tabs'); if (!row) return { sh, none: true }; const t = [...row.querySelectorAll('.rb-t')], cut = t.filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent.trim()), ws = [...new Set(t.map(e => Math.round(e.getBoundingClientRect().width)))]; return { sh, n: t.length, cut, widths: ws }; }, sh));
    }
    check(w + 'px: no second-row tab label is cut off on any of seven pages, and every tab in a row has the same width', tabs.every(x => x.none || (x.cut.length === 0 && x.widths.length === 1)), JSON.stringify(tabs.map(x => [x.sh, x.cut, x.widths])));
    await p.evaluate(() => showSheet('Home')); await p.waitForTimeout(1200);
    const home = await p.evaluate(() => { const chip = (document.querySelector('.pl-chips .status-chip') || {}).textContent || '', next = (document.querySelector('.pl-next .d') || {}).textContent || '', rows = [...document.querySelectorAll('.pl-check .pl-row')], hs = [...new Set(rows.map(r => Math.round(r.getBoundingClientRect().height)))], order = rows.map(r => ['fail', 'warn', '', 'pass'].indexOf(['fail', 'warn', 'pass'].find(c => r.classList.contains(c)) || '')), sorted = order.every((v, i) => i === 0 || v >= order[i - 1]);
      const acts = [...document.querySelectorAll('.pl-act')].map(e => Math.round(e.getBoundingClientRect().height)); return { chip: chip.trim(), nextLen: next.length, hs, sorted, acts: [...new Set(acts)] }; });
    check(w + 'px Overview: the verdict chip says incomplete (not "investment ready") while inputs are missing, the next-step detail is one short line, checklist rows are one height and worst first, and the Go to links share one height', /INCOMPLETE/i.test(home.chip) && home.nextLen <= 160 && home.hs.length <= (w < 700 ? 2 : 1) && home.sorted && home.acts.length === 1, JSON.stringify(home));
    await p.evaluate(() => showSheet('Debt')); await p.waitForTimeout(1200);
    const debt = await p.evaluate(() => { const badge = document.querySelector('.bk-rb'), panel = document.querySelector('.bk-md-panel'); const items = badge ? [...badge.querySelectorAll('.bk-rb-l span')].map(e => e.textContent) : []; return { panel: !!panel, badgeMentionsDefaults: items.some(t => /Model defaults not confirmed/i.test(t)), rows: [...new Set([...document.querySelectorAll('.bk-md-list li')].map(e => Math.round(e.getBoundingClientRect().height)))] }; });
    check(w + 'px Debt: the model-defaults table is drawn once (the "to look at" row does not repeat it) and its rows share one height', debt.panel && !debt.badgeMentionsDefaults && debt.rows.length === 1, JSON.stringify(debt));
    if (w > 700) {
      await p.evaluate(() => showSheet('Model Checks')); await p.waitForTimeout(1200);
      const mc = await p.evaluate(() => { const r = [...document.querySelectorAll('#viewport table tr')].find(x => /Model defaults not confirmed/.test(x.textContent)); const b = r && r.querySelector('b'); return { title: b ? b.textContent : '', long: b ? b.textContent.length : -1 }; });
      check('Model Checks: the model-defaults finding is stated in a line (the terms are in the explanation)', mc.long > 0 && mc.long <= 120, JSON.stringify(mc));
      await p.evaluate(() => showSheet('Portfolio Analysis')); await p.waitForTimeout(1000);
      const pf = await p.evaluate(() => [...document.querySelectorAll('#pf-type thead th, #pf-loc thead th')].map(e => e.textContent.trim()));
      check('Portfolio Analysis: the concentration tables have a header on every column', pf.length === 6 && pf.every(Boolean), JSON.stringify(pf));
    }
    check(w + 'px: no page errors', errs.length === 0, errs.join(' | ')); await p.close();
  }
  console.log('polish: ' + checks + ' checks, ' + bad.length + ' failures'); if (bad.length) { console.log('FAILED: ' + bad.join(' || ')); process.exit(1); } await b.close();
})();
