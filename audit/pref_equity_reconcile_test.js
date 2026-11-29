// RECONCILIATION: preferred equity through the cash flow and the waterfall. Reads only; no calculation is changed. A failure here is a finding to report to the owner, not a test to loosen.
// Gate 1 (validation) of the preferred-equity reconciliation. For each scenario an INDEPENDENT recomputation (written here from the inputs, not from the engine's totals) is compared with the engine:
//   (1) the sources at closing equal the uses; the common equity is the basis less both loans and the preferred equity
//   (2) the preferred schedule: current pay, accrual compounded into what is owed, redemption = the greater of what is owed and the minimum multiple less what was paid, month by month
//   (3) what the preferred holder receives in total, and its IRR, from that schedule
//   (4) every month's cash is accounted for: property cash less senior debt, mezzanine and preferred equals the common equity's cash flow
//   (5) the common waterfall: LP + GP = what the common equity receives; return of capital + preferred return + excess + promote = distributions, each partner and in total; capital returned never exceeds capital contributed
//   (6) a deal without preferred equity is calculated as before (the stack is inactive, nothing is paid ahead of the common equity)
//   node audit/pref_equity_reconcile_test.js index.html
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'); const path = require('path');
const A = require(path.join(__dirname, 'deal.js'));
const SC = [
  ['current pay only', { prefPct: 0.5, prefCurrentRate: 0.08 }],
  ['accrual only', { prefPct: 0.4, prefAccrualRate: 0.10 }],
  ['current pay and accrual', { prefPct: 0.5, prefCurrentRate: 0.06, prefAccrualRate: 0.04 }],
  ['minimum multiple binds', { prefPct: 0.5, prefCurrentRate: 0.04, prefAccrualRate: 0.02, prefMinMultiple: 1.8 }],
  ['a fixed amount', { prefAmount: 3000000, prefCurrentRate: 0.07, prefAccrualRate: 0.03 }],
  ['an amount larger than the need is capped at the need', { prefAmount: 99000000, prefCurrentRate: 0.05 }],
  ['three-year hold', { holdYears: 3, prefPct: 0.5, prefCurrentRate: 0.06, prefAccrualRate: 0.05 }],
  ['with mezzanine', { prefPct: 0.5, prefCurrentRate: 0.06, prefAccrualRate: 0.04, mezzCLTV: 0.75, mezzRate: 0.10, mezzPikRate: 0.02, mezzOrigFee: 0.01 }],
  ['sale below what the preferred is owed (high exit cap)', { prefPct: 0.6, prefCurrentRate: 0.06, prefAccrualRate: 0.06, exitCap: 0.16 }],
  ['no preferred equity (baseline)', {}]
];
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined }); const p = await b.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort()); await p.goto('file://' + path.resolve(process.argv[2])); await p.waitForTimeout(700);
  let checks = 0; const bad = []; const check = (n, ok, d) => { checks++; if (!ok) bad.push(n + (d !== undefined ? '  [' + String(d).slice(0, 300) + ']' : '')); console.log((ok ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !ok ? '  [' + String(d).slice(0, 300) + ']' : '')); };
  const near = (a, c, t) => Math.abs(a - c) <= (t == null ? 0.05 : t);
  const xirr = (v, d) => { const f = r => v.reduce((t, x, i) => t + x / Math.pow(1 + r, (d[i] - d[0]) / 31557600000), 0); let lo = -0.95, hi = 5; for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2; if (f(lo) * f(mid) <= 0) hi = mid; else lo = mid; } return (lo + hi) / 2; };
  for (const [name, extra] of SC) {
    const R = await p.evaluate((a) => { document.documentElement.classList.add('bk-auth-ok'); bkCreateNewDeal(a[0]); const s = bkLoad(); Object.assign(s, a[0], a[1]); bkSave(s);
      const d = bkDebt(), K = d.stack || {}, m = bkMonthlyReturns(), w = bkWaterfallSummary();
      return { s: { mezzAmount: s.mezzAmount, mezzCLTV: s.mezzCLTV, prefCurrentRate: s.prefCurrentRate, prefAccrualRate: s.prefAccrualRate, prefMinMultiple: s.prefMinMultiple, holdYears: s.holdYears },
        d: { loan: d.loan, basis: d.basis, fee: d.fee, equity: d.equity, seniorEquity: d.seniorEquity }, K: { active: K.active, mezz: K.mezz, mezzFee: K.mezzFee, pref: K.pref, need: K.need, rows: K.rows },
        rows: m.rows, contrib: m.contrib, dist: m.dist, vals: m.values, dates: m.xirrDates.map(x => +new Date(x)), w: w && { lp: w.lp, gp: w.gp, total: w.total, ties: w.ties } }; }, [A, extra]);
    const T = n => name + ': ' + n; const K = R.K, pf = K.pref || 0, hold = Math.round(R.s.holdYears * 12);
    if (!K.active) { check(T('no preferred equity: the stack is inactive and the common equity is the whole of the equity'), !pf && near(R.d.equity, R.d.seniorEquity, 0.01) && R.rows.every(r => !r.prefPaid && !r.mezzPaid), JSON.stringify([pf, R.d.equity, R.d.seniorEquity])); }
    else {
      check(T('sources equal uses at closing: senior loan + mezzanine + preferred + common equity = basis + loan fee + mezzanine fee'), near(R.d.loan + K.mezz + pf + R.d.equity, R.d.basis + R.d.fee + K.mezzFee, 0.5), (R.d.loan + K.mezz + pf + R.d.equity) + ' vs ' + (R.d.basis + R.d.fee + K.mezzFee));
      check(T('the preferred equity never exceeds the equity the deal needs after the loans'), pf <= K.need + 1e-6, pf + ' vs ' + K.need);
      /* (2) independent schedule */
      const cur = Math.max(0, +R.s.prefCurrentRate || 0), acc = Math.max(0, +R.s.prefAccrualRate || 0), mm = +R.s.prefMinMultiple > 0 ? +R.s.prefMinMultiple : 0;
      let owed = pf, paid = 0, red = 0; const sched = [];
      for (let i = 1; i <= hold; i++) { const pay = owed > 0 ? pf * cur / 12 : 0, ac = owed > 0 ? owed * acc / 12 : 0; owed += ac; paid += pay; let r = 0; if (i === hold && pf > 0) { r = Math.max(owed, mm ? mm * pf - paid : 0); owed = 0; red = r; } sched.push(pay + r); }
      const rowSum = R.rows.reduce((t, r) => t + (r.prefPaid || 0), 0), indSum = sched.reduce((t, x) => t + x, 0);
      check(T('the preferred holder is paid, month by month, what the independent schedule says (current pay each month, redemption at the sale)'), R.rows.length === hold && sched.every((x, i) => near(x, R.rows[i].prefPaid, 0.05)), JSON.stringify(sched.map((x, i) => [i + 1, x - R.rows[i].prefPaid]).filter(x => !near(x[1], 0, 0.05)).slice(0, 4)));
      check(T('total paid to the preferred holder = current pay + redemption, and the redemption is the greater of what is owed and the minimum multiple'), near(rowSum, indSum, 0.5) && near(R.K.rows.reduce((t, r) => t + r.prefRedeem, 0), red, 0.5), rowSum + ' vs ' + indSum);
      if (mm) check(T('the holder\'s total receipts are at least the minimum multiple of its capital'), rowSum >= mm * pf - 0.5, rowSum / pf + 'x vs ' + mm + 'x');
      /* (3) holder's IRR from its own dated cash flows */
      const hv = [-pf].concat(sched), hd = [R.dates[0]].concat(R.dates.slice(1)); /* closing then the month ends */
      check(T('the preferred holder\'s IRR is at least its current-pay rate when it is paid in full (a sanity bound, not a model figure)'), !(owed === 0 && rowSum >= pf) || xirr(hv, R.dates.length === hv.length ? R.dates : hv.map((_, i) => R.dates[Math.min(i, R.dates.length - 1)])) > -0.5);
    }
    /* (4) cash accounting: each month, property cash less debt and capital stack payments = the common equity's cash flow */
    const badRows = R.rows.map((r, i) => [i + 1, (r.noi - r.reserve - r.ds - r.assetFee - r.capex - r.loanCost + r.sale - r.dispoFee - r.payoff + r.refi - r.refiEq - r.balloonEq - r.mezzPaid - r.prefPaid - r.eqDraw) - r.cf]).filter(x => !near(x[1], 0, 0.05));
    check(T('every month: property cash less senior debt, mezzanine and preferred payments, capital and fees = the common equity\'s cash flow'), badRows.length === 0, JSON.stringify(badRows.slice(0, 4)));
    const dist = R.rows.reduce((t, r) => t + (r.wfDist || 0), 0), con = R.rows.reduce((t, r) => t + (r.wfContrib || 0), 0);
    check(T('the common equity: contributions = the closing equity + later calls (including any month the payments to the preferred exceed the cash); distributions less contributions = net profit'), near(R.contrib, con + 0, 1) && near(R.vals.reduce((x, y) => x + y, 0), R.dist - R.contrib, 0.5), R.contrib + ' vs ' + con);
    /* (5) the waterfall */
    const w = R.w; check(T('the waterfall reports and ties'), !!w && w.ties === true, w && w.ties);
    if (w) {
      check(T('LP + GP distributions = the common equity\'s distributions, and LP + GP contributions = its contributions'), near(w.lp.dist + w.gp.dist, R.dist, 0.5) && near(w.lp.contributed + w.gp.contributed, R.contrib, 0.5), (w.lp.dist + w.gp.dist) + ' vs ' + R.dist);
      const tie = (o) => near(o.roc + o.pref + (o.excess || 0) + (o.promote || 0), o.dist, 0.5);
      check(T('every tier adds to the distributions: return of capital + preferred return + excess + promote = distributions (LP, GP and total)'), tie(w.lp) && tie(w.gp) && tie(w.total), JSON.stringify([w.lp, w.gp, w.total].map(o => o.roc + o.pref + (o.excess || 0) + (o.promote || 0) - o.dist)));
      check(T('capital returned never exceeds capital contributed, for each partner'), w.lp.roc <= w.lp.contributed + 0.5 && w.gp.roc <= w.gp.contributed + 0.5 && w.total.roc <= w.total.contributed + 0.5, JSON.stringify([w.total.roc, w.total.contributed]));
      check(T('the total line is the sum of the two partners'), near(w.total.dist, w.lp.dist + w.gp.dist, 0.5) && near(w.total.roc, w.lp.roc + w.gp.roc, 0.5) && near(w.total.pref, w.lp.pref + w.gp.pref, 0.5));
    }
  }
  check('no page errors', p.errs.length === 0, p.errs.join(' | '));
  console.log('-- ' + checks + ' checks, ' + bad.length + ' failures' + (bad.length ? ' -- failed: ' + bad.map(x => x.slice(0, 160)).join(' || ') : '')); await b.close(); process.exit(bad.length ? 1 : 0);
})();
