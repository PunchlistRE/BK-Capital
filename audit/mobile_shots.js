// Phone-width (390 px) and desktop screenshots of the page chrome, blank and populated deal.
//   node audit/mobile_shots.js index.html outdir [--measure]   writes PNGs; --measure prints where the title and first input sit and asserts the compact layout.
const { chromium, devices } = require('playwright'); const path = require('path'); const fs = require('fs');
const A = require(path.join(__dirname, 'deal.js'));
const html = path.resolve(process.argv[2] || 'index.html'), out = process.argv[3] || '.', measure = process.argv.includes('--measure');
fs.mkdirSync(out, { recursive: true });
const SHOTS = [['phone-blank-inputs', 'phone', null, 'Deal Underwrite'], ['phone-populated-inputs', 'phone', A, 'Deal Underwrite'], ['phone-populated-property', 'phone', A, 'Property'], ['phone-populated-returns', 'phone', A, 'Returns'], ['phone-populated-debt', 'phone', A, 'Debt'],
  ['desktop-blank-inputs', 'desk', null, 'Deal Underwrite'], ['desktop-populated-inputs', 'desk', A, 'Deal Underwrite'], ['desktop-populated-returns', 'desk', A, 'Returns']];
(async () => {
  const b = await chromium.launch(); let fails = 0; const res = {};
  for (const [name, kind, deal, sheet] of SHOTS) {
    const ctx = await b.newContext(kind === 'phone' ? { ...devices['iPhone 13'] } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }); const p = await ctx.newPage();
    await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort());
    await p.goto('file://' + html); await p.waitForTimeout(900);
    await p.evaluate(async ([deal, sheet]) => { document.documentElement.classList.add('bk-auth-ok'); bkCreateNewDeal(deal || {}); showSheet(sheet); await new Promise(r => setTimeout(r, 500)); }, [deal, sheet]);
    await p.waitForTimeout(500);
    await p.screenshot({ path: path.join(out, name + '.png') });
    if (kind === 'phone') {
      const m = await p.evaluate(() => { const f = document.querySelector('.sheet-frame.active'), vh = innerHeight; const top = e => e ? Math.round(e.getBoundingClientRect().top) : null;
        const h2 = f.querySelector('h2'), inp = [...f.querySelectorAll('.body-grid input:not([type=hidden]), .body-grid select, .body-grid textarea')].find(e => e.offsetParent && e.getBoundingClientRect().height > 0);
        const fit = [...f.querySelectorAll('.bk-steps, .bk-ribbon .rb-cmds')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.className.split(' ')[0] + ' ' + e.scrollWidth + '>' + e.clientWidth);   // rows that must show every label without scrolling
        const tiny = [...f.querySelectorAll('.bk-step, .tabnav .grp-btn, .bk-ribbon .rb-t, .bk-ribbon .rb-c')].filter(e => e.getBoundingClientRect().width > 0 && parseFloat(getComputedStyle(e).fontSize) < 10).map(e => (e.innerText || '').trim().slice(0, 16));
        return { vh, title: top(h2), firstInput: top(inp), scrollW: document.documentElement.scrollWidth, innerW: innerWidth, fit, tiny, stepsText: [...f.querySelectorAll('.bk-step')].map(e => e.innerText.trim()), chromeBottom: top(f.querySelector('.title-block')) }; });
      res[name] = m;
      if (measure) {
        const ok = (c, msg) => { if (!c) { fails++; console.log('FAIL ' + name + ': ' + msg); } };
        ok(m.scrollW <= m.innerW, 'horizontal overflow ' + m.scrollW + ' > ' + m.innerW); ok(m.fit.length === 0, 'action / workflow row overflows (labels clipped): ' + m.fit.join(', '));
        ok(m.tiny.length === 0, 'navigation labels rendered too small to read: ' + m.tiny.join(', '));
        ok(m.title != null && m.title <= 0.36 * m.vh, 'page title at ' + m.title + 'px, want <= ' + Math.round(0.36 * m.vh) + ' of ' + m.vh);
        if (m.firstInput != null && name === 'phone-blank-inputs') ok(m.firstInput <= 0.9 * m.vh, 'first input at ' + m.firstInput + 'px, want inside the first screen (<= ' + Math.round(0.9 * m.vh) + ')');
      }
    }
    await ctx.close();
  }
  console.log(JSON.stringify(res, null, 1)); if (measure) console.log(fails ? fails + ' failed' : 'all phone-layout checks passed');
  await b.close(); process.exit(fails ? 1 : 0);
})();
