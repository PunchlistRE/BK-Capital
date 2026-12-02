// GUIDE STYLE (Guided / Quick), src/241 + src/242: one Guide, two presentations. Quick shortens the wording only: the reason for the input in a few words, and a suggestion's note as its range when it states one.
// Everything else is the same: the data, validation and conflict blocking, the review and its impact, the debt figures, the confirmations, the walk and the saved answers. The choice is the person's, in the card's menu,
// kept across projects and sessions, and switching it never resets progress, dismisses a conflict or changes an answer.
//   node audit/guide_quick_test.js index.html
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'); const path = require('path');
const A = require(path.join(__dirname, 'deal.js')), V = require(path.join(__dirname, 'devdeal.js'));
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  let checks = 0; const bad = []; const check = (n, ok, d) => { checks++; if (!ok) bad.push(n + (d !== undefined ? '  [' + String(d).slice(0, 500) + ']' : '')); console.log((ok ? 'PASS ' : 'FAIL ') + n + (d !== undefined ? '  [' + String(d).slice(0, 500) + ']' : '')); };
  const open = async (w, h, patch, deal, ctxIn) => { const ctx = ctxIn || await b.newContext({ viewport: { width: w, height: h } }); const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort()); await p.goto('file://' + path.resolve(process.argv[2])); await p.waitForTimeout(700);
    await p.evaluate(([d, patch]) => { document.documentElement.classList.add('bk-auth-ok'); bkCreateNewDeal(d); const s = bkLoad(); Object.assign(s, patch); bkSave(s); showSheet('Home'); bkAssistOn(); }, [deal || A, patch || { acqLTV: '' }]); await p.waitForTimeout(2800); return p; };
  const parts = p => p.evaluate(() => { const c = document.getElementById('bk-as-card'); if (!c) return null; const g = s => (c.querySelector(s) || {}).textContent || ''; const clone = c.cloneNode(true); ['.as-reason', '.as-cap2', '.as-det'].forEach(s => clone.querySelectorAll(s).forEach(e => e.remove())); return { reason: g('.as-reason'), cap: g('.as-cap2'), rest: clone.innerText.replace(/\s+/g, ' ').trim(), pri: g('.as-pri'), title: g('.as-t') }; });
  const setStyle = (p, v) => p.evaluate(v => { const d = document.querySelector('#bk-as-card .as-det'); if (d) d.open = true; const btn = [...document.querySelectorAll('#bk-as-card .as-seg button')].find(x => x.textContent === v); btn.click(); }, v);
  /* ---- default, the switch, the wording */
  let p = await open(1440, 900);
  const g0 = await parts(p), pref0 = await p.evaluate(() => localStorage.getItem('bk-guide-style'));
  check('the Guide starts in Guided style: nothing is stored until the person chooses, and the full reason is shown', !pref0 && /^We’re setting this now because/.test(g0.reason) && /Most lenders cap multifamily at 65% to 75%/.test(g0.cap), JSON.stringify([pref0, g0.reason, g0.cap]));
  const menu = await p.evaluate(() => { const d = document.querySelector('#bk-as-card .as-det'); d.open = true; return { seg: [...document.querySelectorAll('#bk-as-card .as-seg button')].map(x => x.textContent + ':' + x.getAttribute('aria-pressed')), visibleToggle: !!document.querySelector('#bk-as-card > .as-b .as-seg') }; });
  check('the style switch lives in the card’s ⋯ menu (Guided pressed), not on the card itself', menu.seg.join() === 'Guided:true,Quick:false' && !menu.visibleToggle, JSON.stringify(menu));
  const raw0 = await p.evaluate(() => JSON.stringify(bkLoad())), cmp0 = await p.evaluate(() => { const c = bkCompletion(); return JSON.stringify([c.next.k, c.progress, c.missing.length, c.fingerprint]); });
  await setStyle(p, 'Quick'); await p.waitForTimeout(500); const q0 = await parts(p);
  check('Quick: the reason is a few words ("Sets how much debt the deal can carry.") and the suggestion note becomes its range ("typical 65–75%")', q0.reason === 'Sets how much debt the deal can carry.' && q0.cap === 'Suggested · typical 65–75%' && q0.reason.length < g0.reason.length / 1.5, JSON.stringify([q0.reason, q0.cap]));
  check('everything else on the card is identical in both styles: the title, the one action, the debt service and lender DSCR line, the links', q0.rest === g0.rest && q0.pri === g0.pri && q0.title === g0.title, JSON.stringify([q0.rest.slice(0, 200), g0.rest.slice(0, 200)]));
  const raw1 = await p.evaluate(() => JSON.stringify(bkLoad())), cmp1 = await p.evaluate(() => { const c = bkCompletion(); return JSON.stringify([c.next.k, c.progress, c.missing.length, c.fingerprint]); });
  check('switching style writes nothing to the project and changes no progress, next input or fingerprint', raw0 === raw1 && cmp0 === cmp1, cmp0 + ' / ' + cmp1);
  /* ---- the review and a conflict are identical, and switching mid-way keeps them */
  await p.fill('#as-in', '70'); await p.click('#as-pri'); await p.waitForTimeout(800); const qr = await parts(p);
  await setStyle(p, 'Guided'); await p.waitForTimeout(500); const gr = await parts(p);
  check('mid-review, switching style keeps the review exactly (same status, impact and Confirm) and saves nothing', qr.rest === gr.rest && /Confirm 70\.00%/.test(gr.pri) && Math.abs(Number(JSON.parse(await p.evaluate(() => JSON.stringify(bkLoad()))).acqLTV || 0)) === 0, JSON.stringify([qr.pri, gr.pri]));
  await p.evaluate(() => bkAssistEdit()); await p.waitForTimeout(300); await p.fill('#as-in', '150'); await p.click('#as-pri'); await p.waitForTimeout(800); const gc = await parts(p);
  await setStyle(p, 'Quick'); await p.waitForTimeout(500); const qc = await parts(p); const dis = await p.evaluate(() => !!document.querySelector('#bk-as-card .as-pri').disabled);
  check('a conflict reads in full in both styles, stays blocked after switching, and the action stays disabled', gc.rest === qc.rest && /between 0% and 100%/.test(qc.rest) && /Resolve to continue/.test(qc.pri) && dis, JSON.stringify([gc.rest.slice(0, 160), qc.pri, dis]));
  const rv = await p.evaluate(() => { const a = bkAssistReview('exitCap', '0.5'); return a.blocked && a.problems[0].what; });
  check('the conflict blocking itself does not depend on the style (an exit cap of 0.5% is blocked in Quick)', !!rv, rv);
  /* the range statement in the review stays in both */
  await p.evaluate(() => bkAssistEdit()); await p.waitForTimeout(300); await p.fill('#as-in', '70'); await p.click('#as-pri'); await p.waitForTimeout(800); const qrange = await parts(p);
  check('the review keeps "Within the typical range (55%–80%)" in Quick: it is validation, not instruction', /Within the typical range \(55%.80%\)/.test(qrange.rest), qrange.rest.slice(0, 200));
  /* an answer given in Quick is the same answer */
  await p.click('#as-pri'); await p.waitForTimeout(2400); const ans = await p.evaluate(() => ({ v: bkLoad().acqLTV, rec: bkLoad()._assist.accepted.acqLTV, next: bkCompletion().next.k }));
  check('an answer confirmed in Quick is saved and recorded exactly as in Guided (0.70, who and when) and the walk moves on', Math.abs(ans.v - 0.7) < 1e-9 && !!ans.rec && ans.next !== 'acqLTV', JSON.stringify(ans));
  const ctx = p.context();
  /* ---- the preference persists: across projects, and in a new tab of the same browser */
  await p.evaluate(() => { bkCreateNewDeal({ name: 'Second', dealId: 'TWO' }); showSheet('Home'); bkAssistOn(); }); await p.waitForTimeout(2800); const sp = await parts(p);
  check('the preference carries to another project (Quick wording on the new project’s first input)', sp && !/^We’re setting this now because/.test(sp.reason) && sp.reason.length > 5, JSON.stringify(sp && sp.reason));
  const p2 = await open(1440, 900, { acqLTV: '' }, A, ctx); const np = await parts(p2);
  check('a new tab of the same browser opens in Quick (the preference is kept in the browser)', np && np.reason === 'Sets how much debt the deal can carry.', JSON.stringify(np && np.reason));
  /* served over http so storage survives a reload */
  { const http = require('http'), fs = require('fs'); const html = fs.readFileSync(path.resolve(process.argv[2])); const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(html); }); await new Promise(r => srv.listen(0, '127.0.0.1', r));
    const c2 = await b.newContext({ viewport: { width: 1440, height: 900 } }); const q = await c2.newPage(); await q.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort()); await q.goto('http://127.0.0.1:' + srv.address().port + '/'); await q.waitForTimeout(700);
    await q.evaluate(() => localStorage.setItem('bk-guide-style', 'quick')); await q.reload(); await q.waitForTimeout(1500); const kept = await q.evaluate(() => ({ pref: localStorage.getItem('bk-guide-style'), api: bkGuideStyle() }));
    check('after a reload the preference is still Quick', kept.pref === 'quick' && kept.api === 'quick', JSON.stringify(kept)); await c2.close(); srv.close(); }
  check('no page errors', p.errs.length === 0 && p2.errs.length === 0, p.errs.concat(p2.errs).join(' | ')); await ctx.close();
  /* ---- every input: Quick never loses information */
  for (const [nm, deal] of [['acquisition', A], ['development', V]]) {
    const c3 = await b.newContext({ viewport: { width: 1440, height: 900 } }); const q = await open(1440, 900, {}, deal, c3);
    const keys = await q.evaluate(() => bkInputsIndex().rows.filter(r => r.status !== 'na').map(r => r.k)); const probs = []; let n = 0, shorter = 0;
    for (const k of keys) { await q.evaluate(() => localStorage.setItem('bk-guide-style', 'guided')); await q.evaluate(k => bkAssistFocus(k), k); await q.waitForFunction(k => { const c = document.getElementById('bk-as-card'); return c && c.getAttribute('data-k').split('|').indexOf(k) >= 0; }, k, { timeout: 8000 }).catch(() => {}); await q.waitForTimeout(250);
      const G = await parts(q); if (!G || !G.title) continue; await q.evaluate(() => bkGuideStyle('quick')); await q.waitForTimeout(350); const Q = await parts(q);
      n++; if (!Q) { probs.push(k + ': no card in Quick'); continue; }
      if (!Q.reason) probs.push(k + ': Quick has no reason'); if (G.reason && Q.reason.length > G.reason.length) probs.push(k + ': Quick reason longer than Guided'); if (Q.reason.length < G.reason.length) shorter++;
      if (Q.rest !== G.rest) probs.push(k + ': card differs beyond the wording');
      const nums = s => (String(s).match(/\d+(?:\.\d+)?/g) || []).join(','); if (/^Suggested/.test(G.cap) && /typical/.test(Q.cap)) { const gn = (G.cap.match(/\d+(?:\.\d+)?/g) || []); const qn = (Q.cap.match(/\d+(?:\.\d+)?/g) || []); if (!qn.every(x => gn.indexOf(x) >= 0)) probs.push(k + ': Quick range ' + Q.cap + ' is not in the Guided note'); }
      else if (/^Suggested/.test(G.cap) && Q.cap !== G.cap) probs.push(k + ': a note with no range was changed'); else if (!/^Suggested/.test(G.cap) && Q.cap !== G.cap) probs.push(k + ': the caption changed (' + G.cap + ' / ' + Q.cap + ')'); }
    check(nm + ': on every input (' + n + ') Quick has a short reason, never a longer one, keeps every number and every note it cannot state as a range, and the rest of the card is identical', probs.length === 0 && n > 30 && shorter > n * 0.8, probs.slice(0, 6).join(' || ') + ' [' + shorter + ' shorter of ' + n + ']'); await c3.close();
  }
  /* ---- every step of every analysis has a Guided reason and a Quick one, and Quick is the shorter */
  { const q = await open(1440, 900, {}); const cov = await q.evaluate(() => { const R = BKReg, W = window.BK_GUIDE_WHY, S = window.BK_GUIDE_SHORT, miss = [], long = []; let n = 0; R.analyses().forEach(a => (R.workflow(a.id) || []).forEach(st => { n++; const full = W.step[st.id], short = S.step[st.id]; if (!full) miss.push(a.id + '.' + st.id + ' (Guided)'); if (!short) miss.push(a.id + '.' + st.id + ' (Quick)'); else if (full && short.length > ('We\u2019re setting this now because ' + full + '.').length) long.push(a.id + '.' + st.id); })); return { n, miss, long, shortStyle: Object.values(S.field).concat(Object.values(S.step)).every(x => /^[A-Z].*\.$/.test(x) && x.length <= 60) }; });
    check('every step of every analysis (' + cov.n + ' steps in 8 analyses) has a Guided reason and a Quick one, Quick is never longer, and every Quick phrase is one short sentence', cov.miss.length === 0 && cov.long.length === 0 && cov.shortStyle, JSON.stringify(cov)); await q.context().close(); }
  console.log('guide quick: ' + checks + ' checks, ' + bad.length + ' failures'); if (bad.length) { console.log('FAILED: ' + bad.join(' || ')); process.exit(1); } await b.close();
})();
