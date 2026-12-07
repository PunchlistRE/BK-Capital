// The Guide asks for what the deal's own facts call for (owner-approved, December 2026, after the 6 East Sidney underwriting run):
//   - retail or office suites on the property: the commercial vacancy and credit loss is asked (it stayed blank, which means none, on a deal with six retail units);
//   - an LP / GP split with a preferred return: the second hurdle and the LP share above the preferred return are asked (blank, the LP keeps every dollar above the pref and the GP earns only its pro-rata share);
//   - a deal with no suites and no LP / GP split is asked neither, and nothing is required that was not before (the readiness state is unchanged).
//   node audit/guide_expected_test.js index.html
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'); const path = require('path');
const A = require(path.join(__dirname, 'deal.js'));
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  let checks = 0, fails = 0; const check = (n, ok, d) => { checks++; if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (d !== undefined ? '  [' + String(d).slice(0, 500) + ']' : '')); };
  const ctx = await b.newContext({ viewport: { width: 1300, height: 1000 } }), p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort()); await p.goto('file://' + path.resolve(process.argv[2])); await p.waitForTimeout(700);
  await p.evaluate((d) => { document.documentElement.classList.add('bk-auth-ok'); bkCreateNewDeal(d); }, A);
  const set = (x) => p.evaluate((x) => { const s = bkLoad(); Object.keys(x).forEach(k => { if (x[k] === undefined) delete s[k]; else s[k] = x[k]; }); bkSave(s); }, x);
  const asked = () => p.evaluate(() => { const c = bkCompletion(), keys = []; c.sections.forEach(s => s.missing.forEach(m => keys.push(m.k))); return keys; });
  const state = () => p.evaluate(() => bkDealReadiness().state);

  // 1. an apartment building, no LP / GP split
  await set({ commercialArea: 0, commercialUnits: 0, rentRoll: [], gpShare: '', pref: '', hurdle2: '', t2LP: 1 });
  let k = await asked(); const stBase = await state();
  check('apartments only, no LP / GP split: neither the commercial vacancy nor the promote tiers are asked', !k.includes('commercialVacancy') && !k.includes('hurdle2') && !k.includes('t2LP'), k.join(','));

  // 2. shops on the property
  await set({ commercialUnits: 6, commercialArea: 4895, commercialVacancy: '' });
  k = await asked();
  check('retail suites on the property: the commercial vacancy is asked', k.includes('commercialVacancy'), k.join(','));
  await set({ commercialVacancy: 0.10 });
  k = await asked();
  check('...and stops being asked once it is entered', !k.includes('commercialVacancy'), k.join(','));

  // 3. an LP / GP split with a preferred return
  await set({ gpShare: 0.1, pref: 0.08, hurdle2: '', t2LP: 1 });
  k = await asked();
  check('LP / GP split with a preferred return and no tiers: the second hurdle and the LP share above the pref are asked', k.includes('hurdle2') && k.includes('t2LP'), k.join(','));
  await set({ hurdle2: 0.12 });
  k = await asked();
  check('the second hurdle entered but the stored 100% LP share untouched: the LP share is still asked', !k.includes('hurdle2') && k.includes('t2LP'), k.join(','));
  await set({ t2LP: 0.8 });
  k = await asked();
  check('an 80% LP share entered: neither is asked', !k.includes('hurdle2') && !k.includes('t2LP'), k.join(','));
  await set({ t2LP: 1, _assist: { on: true, accepted: { t2LP: { v: 1, at: '2026-12-07', from: 'entered' } }, skipped: {}, later: {} } });
  k = await asked();
  check('100% LP answered in the Guide (a deliberate no promote): not asked again', !k.includes('t2LP'), k.join(','));

  // 4. nothing is required that was not before
  await set({ _assist: undefined, gpShare: '', pref: '', hurdle2: '', t2LP: 1, commercialUnits: 0, commercialArea: 0, commercialVacancy: '' });
  check('the readiness state does not depend on the new expectations', (await state()) === stBase, stBase + ' -> ' + (await state()));
  check('no page errors', errs.length === 0, errs.join(' | '));
  console.log('guide expected: ' + checks + ' checks, ' + fails + ' failures');
  await b.close(); process.exit(fails ? 1 : 0);
})();
