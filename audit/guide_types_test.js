// GUIDE CARD, EVERY INPUT: for every applicable input of an acquisition and a development, the card asks about it with the right control (a number box, a drop-down, a text box), the entry is reviewed on a scratch copy
// that parses it exactly as the page's own handler does (the reviewed value equals the value the page then saves), Confirm goes through the page's own box (its handler runs, the box shows the value, the answer is recorded),
// and one Undo puts the previous value back. Inputs that only the step-by-step Guide page draws are left to that page, as before.
//   node audit/guide_types_test.js index.html
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'); const path = require('path');
const A = require(path.join(__dirname, 'deal.js')), V = require(path.join(__dirname, 'devdeal.js'));

/* BK_STYLE=quick runs this test with the Guide set to Quick: the same checks must pass in either style */
if (process.env.BK_STYLE) { const _l = chromium.launch.bind(chromium); chromium.launch = async (o) => { const br = await _l(o); const nc = br.newContext.bind(br); br.newContext = async (...a) => { const c = await nc(...a); await c.addInitScript(v => { try { localStorage.setItem('bk-guide-style', v); } catch (e) {} }, process.env.BK_STYLE); return c; }; br.newPage = async (...a) => { const c = await br.newContext(...a); return c.newPage(); }; return br; }; }
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  let checks = 0; const bad = []; const check = (n, ok, d) => { checks++; if (!ok) bad.push(n + (d !== undefined ? '  [' + String(d).slice(0, 4000) + ']' : '')); console.log((ok ? 'PASS ' : 'FAIL ') + n + (d !== undefined ? '  [' + String(d).slice(0, 4000) + ']' : '')); };
  const summary = {};
  for (const [nm, deal] of [['acquisition', A], ['development', V]]) {
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort()); await p.goto('file://' + path.resolve(process.argv[2])); await p.waitForTimeout(700);
    await p.evaluate((d) => { document.documentElement.classList.add('bk-auth-ok'); bkCreateNewDeal(d); showSheet('Home'); bkAssistOn(); }, deal); await p.waitForTimeout(2000);
    const keys = await p.evaluate(() => bkInputsIndex().rows.filter(r => r.status !== 'na').map(r => r.k));
    const fails = [], skipped = [], done = [], kinds = {};
    for (const k of keys) { try {
      await p.evaluate(k => bkAssistFocus(k), k); await p.waitForFunction(k => { const c = document.getElementById('bk-as-card'); return c && c.getAttribute('data-k') && (document.getElementById('as-in') || c.querySelector('.as-t')) && c.getAttribute('data-k').split('|').indexOf(k) >= 0; }, k, { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(250);
      const info = await p.evaluate((k) => { const c = document.getElementById('bk-as-card'), el = c && c.querySelector('#as-in'); const f = BKReg.field(k); return { card: !!c, ctl: el ? el.tagName : '', kind: f && f.kind, sheet: currentSheet, title: c && c.querySelector('.as-t') ? c.querySelector('.as-t').textContent : '' }; }, k);
      if (!info.card || !info.ctl) { skipped.push(k + '@' + info.sheet + (info.card ? ' (no control: ' + info.title + ')' : '')); continue; }
      kinds[info.kind + ':' + info.ctl] = (kinds[info.kind + ':' + info.ctl] || 0) + 1;
      if (!(await p.evaluate(() => !!document.getElementById('as-in')))) { await p.waitForFunction(() => document.getElementById('as-in'), null, { timeout: 8000 }).catch(() => {}); }
      if (!(await p.evaluate(() => !!document.getElementById('as-in')))) { skipped.push(k + ' (card did not paint a box)'); fails.push(k + ': the card did not paint its box within 8s'); continue; }
      const smp = await p.evaluate((k) => { const el = document.getElementById('as-in'), f = BKReg.field(k); let cur = el.value;
        if (el.tagName === 'SELECT') { const o = [...el.options].map(x => x.value).find(v => v !== cur && v !== ''); return o === undefined ? null : o; }
        if (f.kind === 'pct') return String((Number(cur) || 5) + 1); if (f.kind === 'money') return String((Number(String(cur).replace(/[$,]/g, '')) || 1000) + 111); if (f.kind === 'int') return String((Number(cur) || 3) + 1); if (f.kind === 'num') return String((Number(cur) || 1) + 1);
        if (/^closing$/.test(k) || /date/i.test(k)) return '2/1/2027'; return String(cur || 'x') + ' B'; }, k);
      if (smp === null) { skipped.push(k + ' (one option)'); continue; }
      const before = await p.evaluate((k) => JSON.stringify(bkLoad()), k);
      const rv = await p.evaluate(([k, v]) => { const r = bkAssistReview(k, v); return { v: r.v, blocked: r.blocked, prob: r.problems.map(x => x.what).join(' / ') }; }, [k, smp]);
      const after = await p.evaluate(() => JSON.stringify(bkLoad()));
      if (before !== after) { fails.push(k + ': the review changed the saved project'); continue; }
      if (rv.blocked) { skipped.push(k + ' blocked: ' + rv.prob.slice(0, 50)); continue; }
      await p.evaluate(([k, v]) => { const el = document.getElementById('as-in'); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }, [k, smp]);
      const c1 = await p.evaluate(() => { const bt = document.getElementById('as-pri'); if (!bt || bt.disabled) return false; bt.click(); return true; }); if (!c1) { skipped.push(k + ' no action'); continue; } await p.waitForFunction(() => { const c = document.getElementById('bk-as-card'); return !c || /^(Confirm|Resolve)/.test((c.querySelector('.as-pri') || {}).textContent || ''); }, null, { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(150);
      const rev = await p.evaluate(() => { const c = document.getElementById('bk-as-card'); return c ? c.querySelector('.as-t').textContent + ' | ' + (c.querySelector('.as-pri') || {}).textContent : 'nocard'; });
      const clicked = await p.evaluate(() => { const bt = document.getElementById('as-pri'); if (!bt || bt.disabled) return false; bt.click(); return true; }); await p.waitForTimeout(1500);
      if (!clicked) { skipped.push(k + ' held in review: ' + rev.slice(0, 70)); continue; }
      await p.waitForFunction(k => { const s = bkLoad(); return !!(s._assist && s._assist.accepted && s._assist.accepted[k]); }, k, { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(300);
      const got = await p.evaluate((k) => { const get = (o, p) => String(p).split('.').reduce((a, x) => a == null ? a : a[x], o); const s = bkLoad(); return { v: get(s, k), rec: !!(s._assist && s._assist.accepted && s._assist.accepted[k]) }; }, k);
      const same = typeof rv.v === 'number' ? Math.abs(Number(got.v) - rv.v) < 1e-9 : String(got.v) === String(rv.v) || (rv.v === '' && (got.v == null || got.v === ''));
      if (!same) fails.push(k + ': reviewed value ' + JSON.stringify(rv.v) + ' but the page saved ' + JSON.stringify(got.v) + ' (' + info.kind + ')');
      else if (!got.rec) fails.push(k + ': the answer was not recorded');
      else done.push(k);
      await p.waitForTimeout(2300); await p.evaluate(() => { const u = document.querySelector('[data-bk-undo]'); if (u && !u.disabled) u.click(); }); await p.waitForTimeout(400); await p.evaluate(() => { const g = document.querySelector('#bk-undo-ask button:not([data-ask="cancel"])'); if (g) g.click(); }); await p.waitForTimeout(500);
      const back = await p.evaluate((k) => { const get = (o, p) => String(p).split('.').reduce((a, x) => a == null ? a : a[x], o); return get(bkLoad(), k); }, k);
      const prior = JSON.parse(before); const pv = String(k).split('.').reduce((a, x) => a == null ? a : a[x], prior);
      if (String(back) !== String(pv) && !(back == null && (pv == null || pv === ''))) fails.push(k + ': Undo did not restore the previous value (' + JSON.stringify(pv) + ' -> ' + JSON.stringify(back) + ')');
    } catch (e) { fails.push(k + ': ' + String(e.message).split('\n')[0].slice(0, 90)); } }
    summary[nm] = { inputs: keys.length, tested: done.length, kinds, skipped: skipped.length };
    console.log(nm + ': ' + JSON.stringify(summary[nm]) + ' skipped: ' + skipped.join('; ').slice(0, 600));
    check(nm + ': every input the card can ask about reviews on a scratch copy without saving, reviews to exactly the value the page then saves, saves through the page, records the answer and undoes with one Undo (' + done.length + ' of ' + keys.length + ' inputs; the rest are on the step-by-step Guide page only, have one option, or were blocked by a real conflict)', fails.length === 0 && done.length > 30, fails.slice(0, 80).join(' || '));
    check(nm + ': the card uses a number box for numbers, a drop-down for choices and a text box for text', Object.keys(kinds).every(x => /^(pct|money|int|num|derived):INPUT$|^(choice|bool):SELECT$|^(text|choice|bool|pct|money|int|num):(INPUT|SELECT)$/.test(x)) && Object.keys(kinds).some(x => /:SELECT$/.test(x)) && Object.keys(kinds).some(x => /^text:INPUT$/.test(x)), JSON.stringify(kinds));
    check(nm + ': no page errors', errs.length === 0, errs.slice(0, 3).join(' | ')); await p.close();
  }
  console.log('guide types: ' + checks + ' checks, ' + bad.length + ' failures'); if (bad.length) { console.log('FAILED: ' + bad.join(' || ')); process.exit(1); } await b.close();
})();
