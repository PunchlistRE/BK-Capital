// GUIDE CARD (src/242): the on-demand Guide is a card beside the input it asks about (a bottom sheet on a phone) with ONE obvious action; Next and Skip are quiet links; every entry is reviewed on a scratch copy
// and a conflicting or impossible value can never be confirmed; the walk goes section by section in page order (what stops the model calculating first), each stop with one sentence on why now.
//   node audit/guide_card_test.js index.html
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'); const path = require('path');
const A = require(path.join(__dirname, 'deal.js'));

/* BK_STYLE=quick runs this test with the Guide set to Quick: the same checks must pass in either style */
if (process.env.BK_STYLE) { const _l = chromium.launch.bind(chromium); chromium.launch = async (o) => { const br = await _l(o); const nc = br.newContext.bind(br); br.newContext = async (...a) => { const c = await nc(...a); await c.addInitScript(v => { try { localStorage.setItem('bk-guide-style', v); } catch (e) {} }, process.env.BK_STYLE); return c; }; br.newPage = async (...a) => { const c = await br.newContext(...a); return c.newPage(); }; return br; }; }
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  let checks = 0; const bad = []; const check = (n, ok, d) => { checks++; if (!ok) bad.push(n + (d !== undefined ? '  [' + String(d).slice(0, 300) + ']' : '')); console.log((ok ? 'PASS ' : 'FAIL ') + n + (d !== undefined ? '  [' + String(d).slice(0, 300) + ']' : '')); };
  const open = async (w, h, patch) => { const p = await b.newPage({ viewport: { width: w, height: h } }); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort()); await p.goto('file://' + path.resolve(process.argv[2])); await p.waitForTimeout(700);
    await p.evaluate(([A, patch]) => { document.documentElement.classList.add('bk-auth-ok'); bkCreateNewDeal(A); const s = bkLoad(); Object.assign(s, patch); bkSave(s); showSheet('Home'); }, [A, patch]); await p.waitForTimeout(800); await p.evaluate(() => bkAssistOn()); await p.waitForFunction(() => document.getElementById('bk-spot') && document.getElementById('bk-as-card'), null, { timeout: 20000 }).catch(() => {}); await p.waitForTimeout(300); return p; };
  const card = p => p.evaluate(() => { const c = document.getElementById('bk-as-card'); return c ? { txt: c.innerText.replace(/\s+/g, ' '), pri: (c.querySelector('.as-pri') || {}).textContent, priDis: !!(c.querySelector('.as-pri') || {}).disabled, r: c.getBoundingClientRect().toJSON(), links: [...c.querySelectorAll('.as-lks .as-lk')].filter(x => !x.hidden).map(x => x.textContent) } : null; });
  const p = await open(1440, 900, { acqLTV: '', acqRate: '' });
  const k0 = await p.evaluate(() => { const c = bkCompletion(); return { next: c.next.k, reason: c.next.reason, pos: c.next.position, miss: c.missing.map(m => m.k) }; });
  check('the walk starts with the loan-to-value (the loan size), not the interest rate, though both are open, and says why now in one sentence', k0.next === 'acqLTV' && k0.miss.indexOf('acqRate') > -1 && /^We’re setting this now because /.test(k0.reason) && k0.pos && k0.pos.total >= 2, JSON.stringify(k0));
  const c1 = await card(p); const spot = await p.evaluate(() => { const o = document.getElementById('bk-spot'); return o ? o.getBoundingClientRect().toJSON() : null; });
  check('the card sits beside the lit input (to its right), not as a bar across the top, with the one action "Use 65.00%" and only Next and Skip for now as quiet links', c1 && spot && c1.r.left >= spot.right  && /Loan-to-value/.test(c1.txt) && c1.pri === 'Use 65.00%' && c1.links.join('|') === 'Next|Skip for now', JSON.stringify([c1 && c1.r.left, spot && spot.right, c1 && c1.pri, c1 && c1.links]));
  check('with no interest rate yet, the card does not show a debt service or DSCR figure that would be wrong; it says when they will appear', /appear once the interest rate is entered/i.test(c1.txt), c1.txt.slice(0, 300));
  const raw0 = await p.evaluate(() => JSON.stringify(bkLoad()));
  await p.fill('#as-in', '70'); await p.waitForTimeout(300); const c2 = await card(p);
  check('editing the value turns the one action into "Review 70.00%" and offers Reset', c2.pri === 'Review 70.00%' && c2.links.indexOf('Reset') > -1, JSON.stringify([c2.pri, c2.links]));
  await p.click('#as-pri'); await p.waitForTimeout(700); const c3 = await card(p);
  const raw1 = await p.evaluate(() => JSON.stringify(bkLoad()));
  check('Review checks the entry on a scratch copy (nothing is saved yet) and the one action becomes "Confirm 70.00%"', c3.pri === 'Confirm 70.00%' && !c3.priDis && raw0 === raw1, c3.txt.slice(0, 260));
  check('the review is calm: a one-line status, and impact only as one sentence with details on demand (no table until asked)', /No conflicts|Within the typical range/.test(c3.txt) && !(await p.evaluate(() => !!document.querySelector('#bk-as-card .as-dt'))), c3.txt.slice(0, 260));
  await p.click('#as-pri'); await p.waitForTimeout(1500);
  const sv = await p.evaluate(() => { const s = bkLoad(); return { v: s.acqLTV, rec: s._assist && s._assist.accepted && s._assist.accepted.acqLTV, next: bkCompletion().next && bkCompletion().next.k, box: (document.querySelector('#ae-acqLTV') || {}).value }; });
  check('Confirm saves the entered value through the page’s own box (0.70), records it as accepted, and moves on to the next input', Math.abs(Number(sv.v) - 0.7) < 1e-9 && !!sv.rec && sv.next !== 'acqLTV', JSON.stringify(sv));
  /* an input the person chose (Go, a section, a conflict link) that already has a value: editing it and pressing Review keeps the page and the card where they are */
  const fo = await open(1440, 900, { acqLTV: '' }); await fo.evaluate(() => bkAssistFocus('units')); await fo.waitForTimeout(1800);
  const f0 = await fo.evaluate(() => currentSheet); await fo.fill('#as-in', '121'); await fo.click('#as-pri'); await fo.waitForTimeout(2200);
  const f1 = await fo.evaluate(() => ({ sheet: currentSheet, txt: (document.querySelector('#bk-as-card .as-t') || {}).textContent, pri: (document.querySelector('#bk-as-card .as-pri') || {}).textContent, spot: !!document.getElementById('bk-spot'), saved: bkLoad().units }));
  check('on an input the person chose that already has a value, editing it and pressing Review keeps the page where it is, the input lit, and nothing saved until Confirm', f1.sheet === f0 && /Units/.test(f1.txt) && f1.pri === 'Confirm 121' && f1.spot && f1.saved === 120, JSON.stringify([f0, f1]));
  await fo.click('#as-pri'); await fo.waitForTimeout(1800); const f2 = await fo.evaluate(() => ({ saved: bkLoad().units, rec: !!(bkLoad()._assist && bkLoad()._assist.accepted && bkLoad()._assist.accepted.units) }));
  check('Confirm then saves it (121) and records it', f2.saved === 121 && f2.rec, JSON.stringify(f2)); await fo.close();
  /* a newer choice cancels a step the guide had scheduled: confirm one input, and straight away choose another; the guide must not then move on from it */
  const rc = await open(1440, 900, { acqLTV: '' }); await rc.fill('#as-in', '70'); await rc.click('#as-pri'); await rc.waitForTimeout(500); await rc.click('#as-pri'); await rc.waitForTimeout(60);
  await rc.evaluate(() => bkAssistFocus('units')); await rc.waitForTimeout(2200);
  const rc1 = await rc.evaluate(() => ({ title: (document.querySelector('#bk-as-card .as-t') || {}).textContent, sheet: currentSheet, spot: !!document.getElementById('bk-spot') }));
  check('choosing another input right after confirming one is respected (the guide\u2019s own scheduled move to the next input does not override it)', /Units/.test(rc1.title) && rc1.sheet === 'Property' && rc1.spot, JSON.stringify(rc1)); await rc.close();
  /* the hard block */
  const rv = await p.evaluate(() => ({ typo: bkAssistReview('exitCap', '0.5'), ok: bkAssistReview('exitCap', '5.75'), pct: bkAssistReview('acqLTV', '150'), neg: bkAssistReview('purchasePrice', '-5'), none: bkAssistReview('acqRate', 'abc'), raw: JSON.stringify(bkLoad()) }));
  check('a value that creates a conflict (an exit cap of 0.5%) is blocked, with what conflicts and why; a sound value (5.75%) is not', rv.typo.blocked && /exit cap/i.test(rv.typo.problems[0].what) && !!rv.typo.problems[0].why && !rv.ok.blocked, JSON.stringify([rv.typo.problems[0], rv.ok.blocked]));
  check('impossible entries are blocked too: a share above 100%, a negative amount, no number', rv.pct.blocked && rv.neg.blocked && rv.none.blocked);
  const raw2 = await p.evaluate(() => JSON.stringify(bkLoad()));
  check('reviewing never saves anything (the project is byte-for-byte the same after every review)', rv.raw === raw2 && JSON.stringify(JSON.parse(rv.raw)) === raw2);
  await p.close();
  /* the blocked state in the card */
  const q = await open(1440, 900, { acqLTV: '' });
  await q.fill('#as-in', '150'); await q.click('#as-pri'); await q.waitForTimeout(600); const cb = await card(q);
  const raw3 = await q.evaluate(() => JSON.stringify(bkLoad()));
  check('when the entry cannot be used, the card says what is wrong and how to fix it, the action is disabled ("Resolve to continue") and nothing is saved', cb.priDis && /Resolve to continue/.test(cb.pri) && /between 0% and 100%/.test(cb.txt) && /Change this value/.test(cb.txt) && Number(JSON.parse(raw3).acqLTV || 0) === 0, cb.txt.slice(0, 300));
  await q.evaluate(() => bkAssistEdit()); await q.waitForTimeout(300); const sk0 = await q.evaluate(() => (bkLoad()._assist && bkLoad()._assist.skipped) || {});
  await q.evaluate(() => bkAssistLater(bkCompletion().next.k)); await q.waitForTimeout(1500); const nx = await q.evaluate(() => ({ next: bkCompletion().next && bkCompletion().next.k, skipped: Object.keys((bkLoad()._assist && bkLoad()._assist.skipped) || {}), c: bkCompletion().skipped }));
  check('Next moves on without answering and without marking the input skipped; Skip for now still parks it on the list', nx.next !== 'acqLTV' && nx.skipped.length === Object.keys(sk0).length && nx.c.length === 0, JSON.stringify(nx));
  check('no page errors (wide)', q.errs.length === 0, q.errs.join(' | ')); await q.close();
  /* debt service and DSCR on a debt input once the loan terms are in */
  const d = await open(1440, 900, { acqLTV: '' }); const cd = await card(d);
  check('on a loan input with the terms in, the card shows the loan, the debt service by the month and the year, and the DSCR at that value', /debt service/i.test(cd.txt) && /\/mo/.test(cd.txt) && /\/yr/.test(cd.txt) && /Lender DSCR \d\.\d\dx/.test(cd.txt), cd.txt.slice(0, 300));
  check('the debt figures are the deal\u2019s own: at 65% the card\u2019s monthly payment and DSCR equal what the debt engine gives for that value (read independently on a scratch copy)', await d.evaluate(() => { const r = bkAssistReview('acqLTV', '65'); const x = bkReadScratch(() => { const s = bkLoad(); s.acqLTV = 0.65; bkSave(s); const q = bkDebt(); return { pmt: q.pmt, dscr: q.dscr }; }); return !!r.after && Math.abs(r.after.pmt - x.pmt) < 0.01 && Math.abs(r.after.dscr - x.dscr) < 1e-9 && x.pmt > 0; }));
  const nl = await d.evaluate(() => bkReadScratch(() => { const s = bkLoad(); s.acqLTV = 0.6; bkSave(s); const r = bkAssistReview('acqLTV', '70'); return { note: r.note, impact: r.impact }; }));
  check('an entry that is not what limits the loan says so (the lender DSCR holds the loan down on this deal, so a higher LTV moves nothing yet)', !nl.impact && /held down by the lender DSCR/.test(nl.note || ''), JSON.stringify(nl));
  await d.close();
  /* a phone: bottom sheet */
  const m = await open(390, 844, { acqLTV: '' }); const cm = await card(m);
  check('on a phone the card is a bottom sheet across the screen and the page does not scroll sideways', cm && cm.r.left === 0 && Math.round(cm.r.right) === 390 && Math.round(cm.r.bottom) === 844 && await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), JSON.stringify(cm && cm.r));
  check('no page errors (phone)', m.errs.length === 0, m.errs.join(' | ')); await m.close();
  console.log('guide card: ' + checks + ' checks, ' + bad.length + ' failures'); if (bad.length) { console.log('FAILED: ' + bad.join(' || ')); process.exit(1); } await b.close();
})();
