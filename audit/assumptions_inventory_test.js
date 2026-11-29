// Assumption inventory and in-memory fallbacks (owner, November 2026: "a populated field is not necessarily an approved assumption"). Every default the model supplies is listed in one place with its value,
// status and use; a fallback a page uses because a field is blank is named on that page, unconfirmed, never saved by viewing, saved only by the user's click; method settings the model's base supplies are listed.
// No calculation changes.
//   node audit/assumptions_inventory_test.js index.html
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'); const path = require('path');
const A = require(path.join(__dirname, 'deal.js')), D = require(path.join(__dirname, 'devdeal.js'));
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  let checks = 0, fails = 0; const failed = []; const check = (n, ok, d) => { checks++; if (!ok) { fails++; failed.push(n.slice(0, 80)); } console.log((ok ? 'PASS ' : 'FAIL ') + n + (d !== undefined ? '  [' + String(d).slice(0, 400) + ']' : '')); };
  const open = async (deal, x) => { const ctx = await b.newContext({ viewport: { width: 1300, height: 1000 } }), p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
    await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort()); await p.goto('file://' + path.resolve(process.argv[2])); await p.waitForTimeout(700);
    await p.evaluate(([d, x]) => { document.documentElement.classList.add('bk-auth-ok'); bkCreateNewDeal(d); if (x) { const s = bkLoad(); Object.assign(s, x); Object.keys(x).forEach(k => { if (x[k] === null) delete s[k]; }); bkSave(s); } }, [deal, x || null]); return p; };
  const raw = (p) => p.evaluate(() => localStorage.getItem(BK_STORE));
  const p = await open(A, { holdDiscRate: null, reverseSolveTargetIRR: null });

  /* the inventory page */
  const inv = await p.evaluate(async () => { showSheet('Assumptions Inventory'); await new Promise(r => setTimeout(r, 600)); const rows = bkAssumptionInventory(); return { cats: [...new Set(rows.map(r => r.cat))], n: rows.length, page: document.querySelectorAll('#viewport .bk-inv tbody tr').length, menu: GROUPS.filter(g => g.sheets.includes('Assumptions Inventory')).map(g => g.label).join(), states: [...new Set(rows.map(r => r.state))], btn: document.querySelectorAll('#viewport .bk-inv button').length, unc: rows.filter(r => r.state === 'unconfirmed').length }; });
  const need = ['Tax assumptions', 'Lease rollover', 'Method settings from the model\'s base', 'Fallbacks when a field is blank', 'Policy defaults'];
  check('the inventory lists every kind of model default in one place (tax, rollover, method settings, fallbacks, policy defaults; and the new-deal terms and the covenant where those parts are present)', need.every(c => inv.cats.includes(c)) && inv.page === inv.n && inv.menu === 'Checks', JSON.stringify(inv.cats));
  check('each row says its status (unconfirmed / confirmed / not in use), and each unconfirmed row has a Confirm button', inv.states.every(s => /^(unconfirmed|confirmed|not in use|none entered|owner policy)$/.test(s)) && inv.btn === inv.unc && inv.unc > 0, JSON.stringify([inv.states, inv.btn, inv.unc]));
  const opt = await p.evaluate(() => ({ md: typeof bkModelDefaultStatus === 'function', cov: typeof bkCovDY === 'function', cats: [...new Set(bkAssumptionInventory().map(r => r.cat))] }));
  check('when the new-deal terms part and the covenant part are present, the inventory lists them too', (!opt.md || opt.cats.includes('Terms the deal was created with')) && (!opt.cov || opt.cats.includes('Covenant')), JSON.stringify(opt));

  /* a fallback in use is named on its page, never saved by viewing */
  const r0 = await raw(p);
  const hv = await p.evaluate(async () => { showSheet('Hold vs Sell'); await new Promise(r => setTimeout(r, 700)); const e = document.querySelector('[data-bk-fb="hold-disc"]'); return e ? e.innerText.replace(/\s+/g, ' ') : ''; });
  check('a fallback the page uses because the field is blank is named there: the model\'s default (8.00%), what it is used for, that it is not saved, with Enter it and Use buttons', /model's default of 8\.00%/.test(hv) && /not saved/.test(hv) && /Use 8\.00%/.test(hv), hv);
  check('viewing the page saves nothing into the deal', (await raw(p)) === r0);
  const irr0 = await p.evaluate(() => JSON.stringify(bkMonthlyReturns().irr));
  await p.evaluate(() => bkFallbackUse('hold-disc'));
  const used = await p.evaluate(() => ({ v: bkLoad().holdDiscRate, inUse: bkFallbacksInUse().includes('hold-disc'), note: !!document.querySelector('[data-bk-fb="hold-disc"]') }));
  check('"Use 8.00%" saves it as the user\'s, deliberately; the label then goes', used.v === 0.08 && !used.inUse && !used.note, JSON.stringify(used));
  check('no return changes (the page used the same 8% before)', (await p.evaluate(() => JSON.stringify(bkMonthlyReturns().irr))) === irr0);

  /* method settings from the model's base */
  const d = await open(D);
  const ms = await d.evaluate(() => { const r = bkAssumptionInventory().filter(x => x.cat === 'Method settings from the model\'s base'); return { unc: r.filter(x => x.state === 'unconfirmed').map(x => x.label), hc: r.find(x => /Hard-cost draw curve/.test(x.label)) }; });
  check('on a development deal the method settings the model supplies are listed unconfirmed (hard-cost draw curve, budget mode, …)', ms.unc.length >= 8 && ms.hc && ms.hc.state === 'unconfirmed' && /not chosen/.test(ms.hc.source), JSON.stringify(ms.unc));
  await d.evaluate(() => bkMethodDefaultConfirm('hardCurveMethod'));
  check('confirming a method setting marks it confirmed; nothing else changes', await d.evaluate(() => { const r = bkMethodDefaultStatus('hardCurveMethod'); return r.state === 'confirmed' && r.source === 'Confirmed by you' && bkLoad().hardCurveMethod === 'S-Curve'; }));
  const a = await open(A);
  check('on an acquisition the development settings are listed as not in use', await a.evaluate(() => bkAssumptionInventory().filter(x => /draw curve|budget mode/i.test(x.label)).every(x => x.state === 'not in use')));
  check('no page errors', [p, d, a].every(x => x.errs.length === 0), [p, d, a].map(x => x.errs.join('|')).join(' '));
  console.log('assumptions inventory: ' + checks + ' checks, ' + fails + ' failures' + (fails ? ' -- failed: ' + failed.join(' || ') : '')); await b.close(); process.exit(fails ? 1 : 0);
})();
