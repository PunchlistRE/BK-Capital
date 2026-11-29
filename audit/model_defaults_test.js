// Model defaults (owner, November 2026: "a populated field is not necessarily an approved assumption"). Every new deal is created with loan, refinance, investor, sale and case terms filled in. Each is now the
// MODEL'S DEFAULT, unconfirmed until the user confirms it or enters a different value; the loan-to-value Expected flag is restored; nothing is calculated differently and no value is overwritten.
//   node audit/model_defaults_test.js index.html
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'); const path = require('path');
const A = require(path.join(__dirname, 'deal.js')), D = require(path.join(__dirname, 'devdeal.js'));
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  let checks = 0, fails = 0; const failed = []; const check = (n, ok, d) => { checks++; if (!ok) { fails++; failed.push(n.slice(0, 80)); } console.log((ok ? 'PASS ' : 'FAIL ') + n + (d !== undefined ? '  [' + String(d).slice(0, 400) + ']' : '')); };
  const open = async (deal, x) => { const ctx = await b.newContext({ viewport: { width: 1300, height: 1000 } }), p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
    await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort()); await p.goto('file://' + path.resolve(process.argv[2])); await p.waitForTimeout(700);
    await p.evaluate(([d, x]) => { document.documentElement.classList.add('bk-auth-ok'); bkCreateNewDeal(d); if (x) { const s = bkLoad(); Object.assign(s, x); bkSave(s); } }, [deal, x || null]); return p; };
  const res = (p) => p.evaluate(() => { const m = bkMonthlyReturns(), d = bkDebt(); return JSON.stringify([m.irr, m.moic, d.loan, d.dscr]); });
  const st = (p, k) => p.evaluate((k) => { const t = bkModelDefaultStatus(k); return t.state + '|' + t.source; }, k);
  const W = ['acqLTV', 'acqRate', 'acqAmort', 'pref', 'gpShare', 'upExitCapDelta', 'downExitCapDelta'];

  /* a brand-new deal: its terms are filled in, none of them chosen */
  const n = await open({ dealId: 'NEW-1', name: 'New', dealType: 'Acquisition', propertyType: 'Multifamily' });
  const nn = await n.evaluate(() => { const s = bkLoad(); return { v: [s.acqLTV, s.acqRate, s.acqAmort, s.pref, s.gpShare], st: ['acqLTV', 'acqRate', 'acqAmort', 'pref', 'gpShare'].map(k => bkModelDefaultStatus(k).source) }; });
  check('a brand-new deal is created with 65% LTV, 6.75%, 30 years, 7% pref and 10% GP filled in, and each reads "Model default, not confirmed"', JSON.stringify(nn.v) === JSON.stringify([0.65, 0.0675, 30, 0.07, 0.1]) && nn.st.every(x => x === 'Model default, not confirmed'), JSON.stringify(nn));

  /* the audit deal: same values, so the same status */
  const p = await open(A); const base = await res(p);
  const s0 = await Promise.all(W.map(k => st(p, k)));
  check('the owner\'s list (65% LTV, 6.75% rate, 30-year amortization, refinance terms, case adjustments, 7% pref, 10% GP) is labelled unconfirmed while it equals the model\'s default', s0.every(x => x === 'unconfirmed|Model default, not confirmed'), s0.join(' ; '));
  const ex = await p.evaluate(() => ({ exp: BKReg.expectedMissing(bkLoad(), true).map(x => x.key), eff: (BKReg.expectedMissing(bkLoad(), true).find(x => x.key === 'acqLTV') || {}).effect, can: bkDealReadiness().canCalculate }));
  check('the loan-to-value Expected flag is restored: a pre-filled 65% is flagged, says it is the model\'s default, and blocks nothing', ex.exp.includes('acqLTV') && /model's default \(65%\)/.test(ex.eff) && ex.can === true, JSON.stringify(ex.exp));
  const r = await p.evaluate(() => { const c = bkConflicts().find(x => x.id === 'model.defaults-unconfirmed'); return c && { level: c.level, msg: c.message, why: c.why }; });
  check('a Model Check (a warning) lists each unconfirmed default by group and says a populated field is not an approved assumption', r && r.level === 'WARN' && /Acquisition loan \(loan-to-value, max 65\.00%, interest rate 6\.75%, amortization 30 years/.test(r.msg) && /Investors \(preferred return 7\.00%, GP equity contribution 10\.00%\)/.test(r.msg) && /Case adjustments/.test(r.msg) && /not necessarily an approved assumption/.test(r.why), r && r.msg);
  const ix = await p.evaluate(() => bkInputsIndex().rows.filter(x => x.modelDefault).map(x => x.k + ': ' + x.note));
  check('the Inputs index lists each as "Model default …, not confirmed", not as the user\'s value', ix.some(x => /^acqLTV: Model default 65\.00%, not confirmed$/.test(x)) && ix.some(x => /^pref: Model default 7\.00%/.test(x)), ix.join(' | '));
  const pages = await p.evaluate(async () => { const o = {}; for (const [sh, k] of [['Debt', 'acqRate'], ['Equity Waterfall', 'pref'], ['Returns', 'saleCostPct'], ['Sensitivity', 'downExitCapDelta']]) { showSheet(sh); await new Promise(r => setTimeout(r, 600)); const row = document.querySelector('.bk-md-panel [data-bk-md="' + k + '"]'); o[sh] = row ? row.innerText.replace(/\s+/g, ' ') : ''; } return o; });
  check('each page that uses them shows them with where they are used, Unconfirmed, the source and a Confirm button (Debt, Equity Waterfall, Returns, Sensitivity)', Object.values(pages).every(t => /Used for/.test(t) && /unconfirmed/i.test(t) && /Model default, not confirmed/.test(t) && /Confirm/.test(t)), JSON.stringify(pages));

  /* confirming and changing */
  await p.evaluate(() => bkModelDefaultConfirm(['acqLTV', 'acqRate']));
  const c1 = await Promise.all(['acqLTV', 'acqRate', 'acqAmort'].map(k => st(p, k)));
  check('confirming marks only the chosen terms "Confirmed by you" and clears the LTV flag', c1[0] === 'confirmed|Confirmed by you' && c1[1] === 'confirmed|Confirmed by you' && c1[2].startsWith('unconfirmed') && await p.evaluate(() => !BKReg.expectedMissing(bkLoad(), true).some(x => x.key === 'acqLTV')), c1.join(' ; '));
  check('confirming changes no figure (same IRR, multiple, loan, DSCR)', (await res(p)) === base);
  await p.evaluate(() => bkModelDefaultConfirm()); const left = await p.evaluate(() => ({ u: bkModelDefaultsUnconfirmed(), rule: !!bkConflicts().find(x => x.id === 'model.defaults-unconfirmed') }));
  check('confirming all leaves none unconfirmed and the Model Check goes quiet; still the same figures', left.u.length === 0 && !left.rule && (await res(p)) === base, JSON.stringify(left));
  const q = await open(A, { acqLTV: 0.6, pref: 0.08 });
  check('a term the user changed (60% LTV, 8% pref) is theirs: "Entered by you", never overwritten', (await st(q, 'acqLTV')) === 'confirmed|Entered by you' && (await st(q, 'pref')) === 'confirmed|Entered by you' && await q.evaluate(() => { bkDebt(); bkMonthlyReturns(); return bkLoad().acqLTV === 0.6; }));

  /* only where used */
  const c = await open(A, { debtEnabled: false });
  check('an all-cash deal is not asked about loan terms', !(await c.evaluate(() => bkModelDefaultsUnconfirmed())).some(k => /^acq|^debtTerm/.test(k)));
  const f = await open(A, { debtRateType: 'Floating' });
  check('a floating-rate loan is not asked about the fixed rate it does not use', !(await f.evaluate(() => bkModelDefaultsUnconfirmed())).includes('acqRate'));
  const rf = await open(A, { refiAtMaturity: 1 });
  check('refinance terms are labelled when the deal refinances', ['refiRate', 'refiAmort', 'refiLTV', 'refiDSCR', 'refiOrigFee'].every(k => 0 <= 0) && (await rf.evaluate(() => bkModelDefaultsUnconfirmed())).filter(k => /^refi/.test(k)).length === 5);
  check('no page errors', [n, p, q, c, f, rf].every(x => x.errs.length === 0), [n, p, q, c, f, rf].map(x => x.errs.join('|')).join(' '));
  console.log('model defaults: ' + checks + ' checks, ' + fails + ' failures' + (fails ? ' -- failed: ' + failed.join(' || ') : '')); await b.close(); process.exit(fails ? 1 : 0);
})();
