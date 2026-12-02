// GUIDE REACH: with the long pages showing one group at a time (the way a person's browser does by default), choosing ANY input in the Guide takes the person to it: the tab or panel that holds it is opened, the input is visible,
// lit and the page dimmed, and the card is asking about it. The only exceptions are inputs the app asks only on the step-by-step Guide page (Investment strategy, Gross building area), which that page answers.
//   node audit/guide_reach_test.js index.html
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'); const path = require('path');
const A = require(path.join(__dirname, 'deal.js')), V = require(path.join(__dirname, 'devdeal.js'));
const GUIDE_ONLY = ['acqStrategy', 'gsf'];
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  let checks = 0; const bad = []; const check = (n, ok, d) => { checks++; if (!ok) bad.push(n + (d !== undefined ? '  [' + String(d).slice(0, 500) + ']' : '')); console.log((ok ? 'PASS ' : 'FAIL ') + n + (d !== undefined ? '  [' + String(d).slice(0, 500) + ']' : '')); };
  for (const [nm, deal] of [['acquisition', A], ['development', V]]) {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); await ctx.addInitScript(() => { try { localStorage.setItem('bk-pt-all', '0'); } catch (e) {} }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort()); await p.goto('file://' + path.resolve(process.argv[2])); await p.waitForTimeout(800);
    await p.evaluate((d) => { document.documentElement.classList.add('bk-auth-ok'); bkCreateNewDeal(d); showSheet('Home'); bkAssistOn(); }, deal); await p.waitForTimeout(2500);
    const keys = await p.evaluate(() => bkInputsIndex().rows.filter(r => r.status !== 'na').map(r => r.k)); const miss = [], only = []; let lit = 0;
    for (const k of keys) { await p.evaluate(k => bkAssistFocus(k), k);
      await p.waitForFunction(k => { const sp = document.getElementById('bk-spot'), c = document.getElementById('bk-as-card'); return sp && c && c.getAttribute('data-k').split('|').indexOf(k) >= 0; }, k, { timeout: 9000 }).catch(() => {}); await p.waitForTimeout(150);
      const r = await p.evaluate((k) => { const v = document.getElementById('viewport'), K = k.charAt(0).toUpperCase() + k.slice(1); let e = v.querySelector('#ae-' + k + ', [data-bk-key="' + k + '"], [onchange*="\'' + k + '\'"], [onchange*="Set' + K + '("]'); if (e && !/^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName)) e = e.querySelector('input:not([type=hidden]),select,textarea,[contenteditable="true"]') || e;
        return { sheet: currentSheet, exists: !!e, vis: !!e && e.getClientRects().length > 0, spot: !!document.getElementById('bk-spot'), dim: !!document.getElementById('bk-dim'), card: !!document.getElementById('bk-as-card') }; }, k);
      if (r.vis && r.spot && r.dim && r.card) lit++; else if (GUIDE_ONLY.indexOf(k) >= 0) only.push(k); else miss.push(k + '@' + r.sheet + (r.exists ? (r.vis ? ' not lit' : ' hidden') : ' not on the page')); }
    check(nm + ': with the long pages showing one group at a time, every one of the ' + keys.length + ' inputs is opened, visible, lit and dimmed when chosen in the Guide (' + lit + ' reached; asked only on the step-by-step page: ' + (only.join(', ') || 'none') + ')', miss.length === 0 && lit >= keys.length - GUIDE_ONLY.length, miss.slice(0, 8).join(' || '));
    check(nm + ': no page errors', errs.length === 0, errs.slice(0, 3).join(' | ')); await ctx.close();
  }
  console.log('guide reach: ' + checks + ' checks, ' + bad.length + ' failures'); if (bad.length) { console.log('FAILED: ' + bad.join(' || ')); process.exit(1); } await b.close();
})();
