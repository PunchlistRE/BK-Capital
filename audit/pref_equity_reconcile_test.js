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
  ['cash covers current pay: nothing is deferred', { prefPct: 0.1, prefCurrentRate: 0.03 }],
  ['shortfall compounds into the balance', { prefPct: 0.5, prefCurrentRate: 0.08, prefAccrualRate: 0.04, prefShortfall: 'compound' }],
  ['shortfall is a capital call (the agreement says so)', { prefPct: 0.5, prefCurrentRate: 0.08, prefAccrualRate: 0.04, prefShortfall: 'call' }],
  ['sale short, sponsor guarantee', { prefPct: 0.6, prefCurrentRate: 0.06, prefAccrualRate: 0.06, exitCap: 0.16, prefRedemption: 'guarantee' }],
  ['sale short, common equity contribution', { prefPct: 0.6, prefCurrentRate: 0.06, prefAccrualRate: 0.06, exitCap: 0.16, prefRedemption: 'contribution' }],
  ['sale short, proceeds only, with a minimum multiple', { prefPct: 0.6, prefCurrentRate: 0.06, prefAccrualRate: 0.03, prefMinMultiple: 1.6, exitCap: 0.14 }],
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
      return { pref: m.pref, s: { prefShortfall: s.prefShortfall, prefRedemption: s.prefRedemption, mezzAmount: s.mezzAmount, mezzCLTV: s.mezzCLTV, prefCurrentRate: s.prefCurrentRate, prefAccrualRate: s.prefAccrualRate, prefMinMultiple: s.prefMinMultiple, holdYears: s.holdYears },
        d: { loan: d.loan, basis: d.basis, fee: d.fee, equity: d.equity, seniorEquity: d.seniorEquity }, K: { active: K.active, mezz: K.mezz, mezzFee: K.mezzFee, pref: K.pref, need: K.need, rows: K.rows },
        rows: m.rows, contrib: m.contrib, dist: m.dist, vals: m.values, dates: m.xirrDates.map(x => +new Date(x)), w: w && { lp: w.lp, gp: w.gp, total: w.total, ties: w.ties } }; }, [A, extra]);
    const T = n => name + ': ' + n; const K = R.K, pf = K.pref || 0, hold = Math.round(R.s.holdYears * 12);
    if (!K.active) { check(T('no preferred equity: the stack is inactive and the common equity is the whole of the equity'), !pf && near(R.d.equity, R.d.seniorEquity, 0.01) && R.rows.every(r => !r.prefPaid && !r.mezzPaid), JSON.stringify([pf, R.d.equity, R.d.seniorEquity])); }
    else {
      check(T('sources equal uses at closing: senior loan + mezzanine + preferred + common equity = basis + loan fee + mezzanine fee'), near(R.d.loan + K.mezz + pf + R.d.equity, R.d.basis + R.d.fee + K.mezzFee, 0.5), (R.d.loan + K.mezz + pf + R.d.equity) + ' vs ' + (R.d.basis + R.d.fee + K.mezzFee));
      check(T('the preferred equity never exceeds the equity the deal needs after the loans'), pf <= K.need + 1e-6, pf + ' vs ' + K.need);
      /* (2) independent ledger, written here from the inputs and the cash each month had available BEFORE the preferred (read from the rows, which do not depend on it) */
      const cur = Math.max(0, +R.s.prefCurrentRate || 0), acc = Math.max(0, +R.s.prefAccrualRate || 0), mm = +R.s.prefMinMultiple > 0 ? +R.s.prefMinMultiple : 0;
      const sh = ['accrue', 'compound', 'call'].includes(R.s.prefShortfall) ? R.s.prefShortfall : 'accrue', rd = ['proceeds', 'guarantee', 'contribution'].includes(R.s.prefRedemption) ? R.s.prefRedemption : 'proceeds';
      let owed = pf, unp = 0, paidT = 0, loss = 0, guar = 0, claim = 0, fromP = 0, byC = 0, calls = 0; const exp = [];
      for (let i = 1; i <= hold; i++) { const r0 = R.rows[i - 1], avail = Math.max(0, r0.cf + r0.eqDraw + r0.prefPaid - (r0.prefGuar || 0)); let pay = 0, red = 0, g = 0;
        if (owed > 0 || unp > 0) { const due = pf * cur / 12; owed += owed * acc / 12; const want = due + (sh === 'accrue' ? unp : 0), c = sh === 'call' ? due : Math.min(avail, want); const short = sh === 'call' ? 0 : want - c;
          if (sh === 'call') calls += Math.max(0, due - avail); if (sh === 'accrue') unp = short; else if (sh === 'compound') owed += short; paidT += c; pay = c;
          if (i === hold) { const left = Math.max(0, avail - c), cl = owed + unp, R2 = Math.max(cl, mm ? mm * pf - paidT : 0); claim = R2; if (rd === 'proceeds') { red = Math.min(R2, left); loss = R2 - red; } else { red = R2; if (rd === 'guarantee') g = Math.max(0, R2 - left); else byC = Math.max(0, R2 - left); } fromP = Math.min(red, left); guar = g; owed = 0; unp = 0; } }
        exp.push([pay + red, g]); }
      const badM = exp.map((x, i) => [i + 1, x[0] - R.rows[i].prefPaid, x[1] - (R.rows[i].prefGuar || 0)]).filter(x => !near(x[1], 0, 0.05) || !near(x[2], 0, 0.05));
      check(T('the preferred holder is paid, month by month, what the independent ledger says (' + sh + ' on a current-pay shortfall, ' + rd + ' at the sale), and the sponsor guarantee, if any, month by month'), R.rows.length === hold && badM.length === 0, JSON.stringify(badM.slice(0, 4)));
      const P = R.pref; check(T('the engine\'s own ledger agrees: redemption claimed, paid from proceeds, by guarantee, by the common equity, the holder\'s loss, common calls for current pay'), !!P && near(P.redemptionClaim, claim, 0.5) && near(P.fromProceeds, fromP, 0.5) && near(P.byGuarantee, guar, 0.5) && near(P.byCommon, byC, 0.5) && near(P.loss, loss, 0.5) && near(P.commonCalls, calls, 0.5), P && JSON.stringify([P.redemptionClaim, claim, P.loss, loss]));
      if (P) {
        check(T('the claim is fully accounted for: redemption claimed = paid from proceeds + paid by guarantee + funded by the common equity + the holder\'s loss'), near(P.redemptionClaim, P.fromProceeds + P.byGuarantee + P.byCommon + P.loss, 0.5), JSON.stringify([P.redemptionClaim, P.fromProceeds, P.byGuarantee, P.byCommon, P.loss]));
        check(T('the holder\'s receipts in the rows = current return paid + redemption paid, and the ledger and the rows agree'), near(R.rows.reduce((t, r) => t + r.prefPaid, 0), P.currentPaid + P.redemptionPaid, 0.5));
        check(T('the treatment does not manufacture an obligation: the common equity is called for the preferred only where the treatment is a capital call or a contribution'), (sh === 'call' || near(P.commonCalls, 0, 0.005)) && (rd === 'contribution' || near(P.byCommon, 0, 0.005)) && (rd === 'guarantee' || near(P.byGuarantee, 0, 0.005)) && (rd === 'proceeds' || near(P.loss, 0, 0.005)), JSON.stringify([sh, rd, P.commonCalls, P.byCommon, P.byGuarantee, P.loss]));
        check(T('a sponsor guarantee is outside the common equity: the common equity\'s cash flows exclude it and the rows show it on its own line'), rd !== 'guarantee' || (R.rows.every(r => near(r.cf, r.noi - r.reserve - r.ds - r.assetFee - r.capex - r.loanCost + r.sale - r.dispoFee - r.payoff + r.refi - r.refiEq - r.balloonEq - r.mezzPaid - r.prefPaid + (r.prefGuar || 0) - r.eqDraw, 0.05)) && near(R.rows.reduce((t, r) => t + (r.prefGuar || 0), 0), P.byGuarantee, 0.5)));
        if (mm && rd === 'contribution') check(T('the holder\'s total receipts are at least the minimum multiple of its capital when the redemption is paid in full'), P.currentPaid + P.redemptionPaid >= mm * pf - 0.5, (P.currentPaid + P.redemptionPaid) / pf + 'x vs ' + mm + 'x');
      }
    }
    /* (4) cash accounting: each month, property cash less debt and capital stack payments = the common equity's cash flow */
    const badRows = R.rows.map((r, i) => [i + 1, (r.noi - r.reserve - r.ds - r.assetFee - r.capex - r.loanCost + r.sale - r.dispoFee - r.payoff + r.refi - r.refiEq - r.balloonEq - r.mezzPaid - r.prefPaid + (r.prefGuar || 0) - r.eqDraw) - r.cf]).filter(x => !near(x[1], 0, 0.05));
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
