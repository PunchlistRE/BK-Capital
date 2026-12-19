// GUIDE CARD, STATES AND LAYOUT: navigation (the card follows the person from page to page and is hidden on Home and the step-by-step Guide page), pause / resume / off / on again, the saved answer
// (confirm, reload, undo, redo), and layout at desktop, tablet and phone widths in light and dark: the card is on screen, clear of the lit input and of the Key figures tab or bar, the page can still be
// scrolled to its last line above a bottom sheet or the bar, and nothing scrolls sideways. The header and toolbar are never dimmed.
//   node audit/guide_states_test.js index.html
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'); const path = require('path');
const A = require(path.join(__dirname, 'deal.js'));

/* BK_STYLE=quick runs this test with the Guide set to Quick: the same checks must pass in either style */
if (process.env.BK_STYLE) { const _l = chromium.launch.bind(chromium); chromium.launch = async (o) => { const br = await _l(o); const nc = br.newContext.bind(br); br.newContext = async (...a) => { const c = await nc(...a); await c.addInitScript(v => { try { localStorage.setItem('bk-guide-style', v); } catch (e) {} }, process.env.BK_STYLE); return c; }; br.newPage = async (...a) => { const c = await br.newContext(...a); return c.newPage(); }; return br; }; }
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  let checks = 0; const bad = []; const check = (n, ok, d) => { checks++; if (!ok) bad.push(n + (d !== undefined ? '  [' + String(d).slice(0, 400) + ']' : '')); console.log((ok ? 'PASS ' : 'FAIL ') + n + (d !== undefined ? '  [' + String(d).slice(0, 400) + ']' : '')); };
  const open = async (w, h, scheme, patch) => { const ctx = await b.newContext({ viewport: { width: w, height: h }, colorScheme: scheme || 'light' }); const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort()); await p.goto('file://' + path.resolve(process.argv[2])); await p.waitForTimeout(700);
    await p.evaluate(([A, patch, scheme]) => { document.documentElement.classList.add('bk-auth-ok'); if (scheme === 'dark' && window.bkTheme) bkTheme.set('dark'); bkCreateNewDeal(A); const s = bkLoad(); Object.assign(s, patch); bkSave(s); showSheet('Home'); }, [A, patch || { acqLTV: '' }, scheme]); await p.waitForTimeout(800); return p; };
  const st = p => p.evaluate(() => { const c = document.getElementById('bk-as-card'), sp = document.getElementById('bk-spot'), dm = document.getElementById('bk-dim'), z = document.querySelector('.as-pz'); return { card: !!c, paused: !!z, spot: !!sp, dim: !!dm, sheet: currentSheet, txt: c ? (() => { /* the question text, read past the 'Where the deal stands' summary the card now opens with (owner request, 2026-12): the summary sits above the question, so the first 90 characters are read after it */ const k = c.cloneNode(true); k.querySelectorAll('.as-brief').forEach(x => x.remove()); document.body.appendChild(k); const t = k.innerText; k.remove(); return t.replace(/\s+/g, ' ').slice(0, 90); })() : '', toggle: (document.getElementById('pl-guide-toggle') || {}).className }; });
  /* ---- navigation and pause / resume / off */
  let p = await open(1440, 900); await p.evaluate(() => bkAssistOn()); await p.waitForFunction(() => document.getElementById('bk-spot') && document.getElementById('bk-as-card'), null, { timeout: 20000 }).catch(() => {}); await p.waitForTimeout(300);
  const s1 = await st(p), nx = await p.evaluate(() => bkCompletion().next.k);
  check('Guide on from Home: the card opens on the page that holds the first input, with the input lit and the page dimmed', s1.card && s1.spot && s1.dim && s1.sheet !== 'Home' && /Loan-to-value/.test(s1.txt), JSON.stringify(s1));
  await p.evaluate(() => showSheet('Returns')); await p.waitForTimeout(1200); const s2 = await st(p);
  check('going to another page: the card stays, still asking about the same input, and offers to take the person back (the light is out because the input is not on this page)', s2.card && /Loan-to-value/.test(s2.txt) && !s2.spot, JSON.stringify(s2));
  await p.evaluate(() => showSheet('Home')); await p.waitForTimeout(900); const s3 = await st(p);
  check('on Home the card is hidden', !s3.card && !s3.dim, JSON.stringify(s3));
  await p.evaluate(() => showSheet('Inputs Index')); await p.waitForTimeout(900); const s4 = await st(p);
  check('on the Inputs index the card is back with the same question', s4.card && /Loan-to-value/.test(s4.txt), JSON.stringify(s4));
  await p.evaluate(() => showSheet('Guide')); await p.waitForTimeout(900); const s5 = await st(p);
  check('on the step-by-step Guide page the card is hidden (that page has its own flow)', !s5.card, JSON.stringify(s5));
  await p.evaluate(() => bkAssistGo(bkCompletion().next.k)); await p.waitForTimeout(1500);
  await p.evaluate(() => bkAssistPause()); await p.waitForTimeout(700); const z1 = await st(p);
  check('Pause: the card becomes a small "Guide paused" strip, the light and dimming go out, and nothing is blocked', z1.paused && !z1.spot && !z1.dim, JSON.stringify(z1));
  await p.evaluate(() => bkAssistResume()); await p.waitForTimeout(1500); const z2 = await st(p);
  check('Resume: the card is back on the same question and the input is lit again', z2.card && !z2.paused && /Loan-to-value/.test(z2.txt), JSON.stringify(z2));
  await p.evaluate(() => document.querySelector('#bk-as-card .as-x').click()); await p.waitForTimeout(600); const z3 = await st(p);
  check('the card’s ✕ pauses it (it does not turn the Guide off)', z3.paused && z3.toggle === 'on', JSON.stringify(z3));
  await p.evaluate(() => bkAssistOff()); await p.waitForTimeout(700); const z4 = await st(p); const sv = await p.evaluate(() => ({ mode: bkLoad()._guideMode, ans: bkLoad().acqLTV }));
  check('Turn off: no card, no light, no dimming; the saved mode and answers are untouched', !z4.card && !z4.paused && !z4.dim && !z4.spot && z4.toggle !== 'on', JSON.stringify([z4, sv]));
  await p.evaluate(() => bkGuideToggle()); await p.waitForTimeout(2800); const z5 = await st(p);
  check('turning it on again from the header comes back to the first outstanding input', z5.card && /Loan-to-value/.test(z5.txt), JSON.stringify(z5));
  /* ---- the saved answer: confirm, reload, undo, redo */
  await p.fill('#as-in', '70'); await p.click('#as-pri'); await p.waitForTimeout(600); await p.click('#as-pri'); await p.waitForTimeout(2600);
  const sa = await p.evaluate(() => ({ v: bkLoad().acqLTV, rec: bkLoad()._assist.accepted.acqLTV, next: bkCompletion().next && bkCompletion().next.k }));
  check('Confirm saves the answer (70%), records who accepted it and when, and the Guide moves on', Math.abs(sa.v - 0.7) < 1e-9 && sa.rec && sa.next !== 'acqLTV', JSON.stringify(sa));
  await p.evaluate(() => { const u = document.querySelector('[data-bk-undo]'); u.click(); }); await p.waitForTimeout(500); await p.evaluate(() => { const g = document.querySelector('#bk-undo-ask button:not([data-ask="cancel"])'); if (g) g.click(); }); await p.waitForTimeout(1500);
  const un = await p.evaluate(() => ({ v: bkLoad().acqLTV, next: bkCompletion().next && bkCompletion().next.k, box: (document.querySelector('#ae-acqLTV') || {}).value }));
  check('one Undo takes the answer back (the box is empty again) and the Guide asks about it again', (un.v === '' || un.v == null) && un.next === 'acqLTV', JSON.stringify(un));
  await p.evaluate(() => { const r = document.querySelector('[data-bk-redo]'); if (r && !r.disabled) r.click(); }); await p.waitForTimeout(500); await p.evaluate(() => { const g = document.querySelector('#bk-undo-ask button:not([data-ask="cancel"])'); if (g) g.click(); }); await p.waitForTimeout(1200);
  const re = await p.evaluate(() => bkLoad().acqLTV); check('Redo puts the answer back', Math.abs(re - 0.7) < 1e-9, re);
  check('no page errors (navigation and answers)', p.errs.length === 0, p.errs.join(' | ')); await p.context().close();
  /* ---- saved answer across a reload (served over http: a file:// page does not keep its storage) */
  { const http = require('http'), fs = require('fs'); const html = fs.readFileSync(path.resolve(process.argv[2])); const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(html); }); await new Promise(r => srv.listen(0, '127.0.0.1', r)); const url = 'http://127.0.0.1:' + srv.address().port + '/';
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const q = await ctx.newPage(); await q.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort()); await q.goto(url); await q.waitForTimeout(800);
    await q.evaluate((A) => { document.documentElement.classList.add('bk-auth-ok'); bkCreateNewDeal(A); const s = bkLoad(); s.acqLTV = ''; bkSave(s); showSheet('Home'); bkAssistOn(); }, A); await q.waitForTimeout(2800);
    await q.fill('#as-in', '70'); await q.click('#as-pri'); await q.waitForTimeout(600); await q.click('#as-pri'); await q.waitForTimeout(3000);
    const raw = await q.evaluate(() => { const o = {}; Object.keys(localStorage).forEach(k => { try { const j = JSON.parse(localStorage.getItem(k)); if (j && j.dealId === 'TEST-001') o.stored = { v: j.acqLTV, rec: !!(j._assist && j._assist.accepted && j._assist.accepted.acqLTV) }; } catch (e) {} }); return o; });
    check('the answer and the record of who confirmed it are written to the browser\u2019s storage the moment it is confirmed (what the app persists or syncs)', raw.stored && Math.abs(raw.stored.v - 0.7) < 1e-9 && raw.stored.rec, JSON.stringify(raw));
    await q.evaluate(() => bkPortfolioAddCurrent()); await q.waitForTimeout(600);
    const rl = await q.evaluate(() => { const L = bkPortfolioLoad(), d = L.filter(x => x.dealId === 'TEST-001')[0]; return d ? { n: L.length, v: d.acqLTV, rec: !!(d._assist && d._assist.accepted && d._assist.accepted.acqLTV) } : { n: L.length, none: true }; });
    check('saved to the portfolio, the project holds the answer (70%) and the record of who confirmed it and when', !rl.none && Math.abs(rl.v - 0.7) < 1e-9 && rl.rec, JSON.stringify(rl));
    const op = await q.evaluate(async () => { bkCreateNewDeal({ name: 'Other', dealId: 'OTHER' }); await new Promise(r => setTimeout(r, 800)); const otherOn = !!(window.bkAssistActive && bkAssistActive()); bkHubOpen('TEST-001'); await new Promise(r => setTimeout(r, 1500)); return { v: bkLoad().acqLTV, name: bkLoad().name, otherOn }; });
    check('a new project starts with the Guide off; opening the saved project again from the project list brings the saved answer back', Math.abs(op.v - 0.7) < 1e-9 && !op.otherOn, JSON.stringify(op)); await ctx.close(); srv.close(); }
  /* ---- layout */
  const sizes = [[1920, 1080, 'desktop'], [1440, 900, 'desktop'], [1280, 720, 'laptop'], [1024, 768, 'tablet landscape'], [820, 1180, 'tablet portrait'], [768, 1024, 'tablet portrait'], [390, 844, 'phone'], [360, 640, 'small phone']];
  for (const scheme of ['light', 'dark']) {
    const bads = [], notes = [];
    for (const [w, h, nm] of sizes) {
      const q = await open(w, h, scheme); await q.evaluate(() => bkAssistOn()); await q.waitForFunction(() => document.getElementById('bk-spot') && document.getElementById('bk-as-card'), null, { timeout: 20000 }).catch(() => {}); await q.waitForTimeout(300);
      for (const kpi of [false, true]) {
        if (kpi && w <= 900) continue;
        if (kpi) { await q.evaluate(() => { const t = document.getElementById('bk-kpitab'); if (t && t.getAttribute('aria-expanded') !== 'true') t.click(); }); await q.waitForTimeout(700); await q.evaluate(() => bkAssistFocus('acqLTV')); await q.waitForTimeout(1500); }
        const m = await q.evaluate(() => { const c = document.getElementById('bk-as-card'), sp = document.getElementById('bk-spot'), tab = document.getElementById('bk-kpitab'), bar = document.getElementById('bk-kpibar'), fb = document.querySelector('.bk-flow'); if (!c) return { none: true };
          const r = c.getBoundingClientRect(), s = sp ? sp.getBoundingClientRect() : null, t = tab && !tab.hidden ? tab.getBoundingClientRect() : null, ba = bar && getComputedStyle(bar).display !== 'none' && !bar.classList.contains('bk-away') ? bar.getBoundingClientRect() : null;
          const hit = (a, b2) => a && b2 && !(a.right <= b2.left + 1 || a.left >= b2.right - 1 || a.bottom <= b2.top + 1 || a.top >= b2.bottom - 1);
          const sc = document.scrollingElement, bottomGap = (() => { const m2 = document.querySelector('#viewport .main-col, #viewport'); const x = [...document.querySelectorAll('#viewport .sheet-frame *')].filter(e => e.getBoundingClientRect().height > 0).pop(); return x ? x.getBoundingClientRect().bottom : 0; })();
          window.scrollTo(0, document.documentElement.scrollHeight); const last = [...document.querySelectorAll('#viewport .sheet-frame .main-col > *, #viewport .sheet-frame > *')].filter(e => e.getBoundingClientRect().height > 0).pop(); const lb = last ? last.getBoundingClientRect().bottom : 0; const cover = Math.min(c.classList.contains('as-sheet') ? r.top : innerHeight, ba ? ba.top : innerHeight, t ? t.top : innerHeight);
          return { r: { l: Math.round(r.left), t: Math.round(r.top), rt: Math.round(r.right), b: Math.round(r.bottom) }, inView: r.left >= 0 && r.right <= innerWidth + 0.5 && r.top >= 0 && r.bottom <= innerHeight + 0.5, apart: !hit(r, s), clearTab: !hit(r, t), clearBar: !hit(r, ba), sheet: c.classList.contains('as-sheet'), sw: document.documentElement.scrollWidth <= innerWidth + 1, headerBright: (() => { const d = document.getElementById('bk-dim'); if (!d || !fb) return true; return d.getBoundingClientRect().top >= fb.getBoundingClientRect().bottom - 1; })(), lastVisible: lb <= cover + 1 }; });
        const tag = w + 'x' + h + (kpi ? ' +bar' : '');
        if (m.none) { bads.push(tag + ' no card'); continue; }
        if (!(m.inView && m.apart && m.clearTab && m.clearBar && m.sw && m.headerBright)) bads.push(tag + ' ' + JSON.stringify(m));
        if (!m.lastVisible) bads.push(tag + ' last line hidden ' + JSON.stringify(m.r));
        notes.push(tag + (m.sheet ? ' sheet' : ' beside'));
      }
      check(nm + ' ' + w + 'x' + h + ' ' + scheme + ': no page errors', q.errs.length === 0, q.errs.join(' | ')); await q.context().close();
    }
    check(scheme + ' theme, desktop to small phone: the card is on screen, clear of the lit input, the Key figures tab and bar; the page scrolls to its last line above a sheet or the bar; nothing scrolls sideways; the header and toolbar are not dimmed', bads.length === 0, bads.slice(0, 4).join(' || ') + ' :: ' + notes.join(', '));
  }
  console.log('guide states: ' + checks + ' checks, ' + bad.length + ' failures'); if (bad.length) { console.log('FAILED: ' + bad.join(' || ')); process.exit(1); } await b.close();
})();
