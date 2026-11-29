// WATERFALL REPORT: the hurdle-by-hurdle tables reconcile to the engine, every tier and every year. Reads only; no calculation is changed.
// Owner finding (November 2026): "Distributions applied" on the Waterfall Report did not match the LP distributions for the same year (Tier 1, year 1: $154,087 applied against $153,639 distributed).
// Cause: the report recomputed each year's accrual at a flat 1/12 of the annual rate and took "applied" as the difference, while the engine accrues by actual days / 365 (the basis the IRR hurdle is tested on).
// This test rebuilds the three hurdle accounts independently from the engine's monthly rows (own code: dated flows, actual days) and checks the report's every figure, for every tier and year:
//   (1) the account foots: beginning + return accrued + contributions - distributions applied = ending (to the dollar)
//   (2) return accrued = the independent accrual (opening balance + the equity dated at closing, grown by actual days / 365 at the hurdle rate)
//   (3) distributions applied = what the LP received (this and the earlier tiers), capped at the balance in the period the account clears
//   (4) ending balance = the engine's b1 / b2 / b3 at the year end
//   (5) "LP distributions in earlier tiers" is the LP's own share of the earlier tiers (deal-basis accounts keep the total, labelled as the total)
//   (6) the LP and GP cash flow rows = the engine's monthly cash flows rolled up by year; their sum over the hold = the waterfall summary's distributions, and the tiers add to them
// Streams: the 6 East Sidney Avenue waterfall rebuilt from the owner's PDF (annual cash spread evenly by month: it reproduces the PDF's LP $5,091,505, GP $760,888 and promote $175,649), plus streams with later capital calls, an
// account that clears mid-hold, a GP catch-up, and deal-basis accounts. The engine is not touched: the totals are compared with the engine's own.
//   node audit/waterfall_hurdle_report_test.js index.html
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'); const path = require('path');
const YR = [170710, 179873, 189336, 199110, 209204, 219628, 230393, 241509, 252989], TOTAL = 5852393, EQ = 2353620, OPS10 = 22070;
const BASE = { dealId: 'WF-TEST', name: '6 East Sidney Avenue', location: 'Mt Vernon, NY', dealType: 'Acquisition', propertyType: 'Mixed-Use', units: 24, purchasePrice: 6250000, holdYears: 10, closing: '1/1/2027', pref: 0.08, hurdle2: 0.12, hurdle3: 0.18, gpShare: 0.10, t2LP: 0.8, t3LP: 0.7, t4LP: 0.6, gpCatchup: 0 };
const STREAMS = [
  ['6 East Sidney Avenue (rebuilt from the PDF)', {}, {}],
  ['a capital call in month 30 and a refinancing distribution that clears Tier 1 in year 4', {}, { calls: { 30: 400000 }, extra: { 40: 3200000 } }],
  ['GP catch-up (80% to the GP up to 20% of profit)', { gpCatchup: 1, gpCatchupTarget: 0.2, gpCatchupRate: 0.8 }, {}],
  ['deal-basis hurdle accounts (on total equity, reduced by total distributions)', { cvHurdleBasis: 'deal' }, { calls: { 30: 400000 } }],
  ['all three accounts cleared before the sale (a large mid-hold distribution)', {}, { extra: { 60: 6500000 } }]
];
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined }); const p = await b.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort()); await p.goto('file://' + path.resolve(process.argv[2])); await p.waitForTimeout(700);
  let checks = 0; const bad = []; const check = (n, ok, d) => { checks++; if (!ok) bad.push(n + (d !== undefined ? '  [' + String(d).slice(0, 260) + ']' : '')); console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && d !== undefined ? '  [' + String(d).slice(0, 260) + ']' : '')); };
  for (const [name, over, opt] of STREAMS) {
    const R = await p.evaluate((a) => { document.documentElement.classList.add('bk-auth-ok'); const [BASE, over, opt, YR, TOTAL, EQ, OPS10] = a; const A = Object.assign({}, BASE, over); bkCreateNewDeal(A); const s = bkLoad(); Object.assign(s, A); bkSave(s);
      const base = bkMonthlyReturns(), rows = [], y10 = TOTAL - YR.reduce((t, v) => t + v, 0);
      for (let m = 1; m <= 120; m++) { const y = Math.ceil(m / 12), dt = new Date(Date.UTC(2027, m, 0)); let dist = y <= 9 ? YR[y - 1] / 12 : (m === 120 ? y10 - OPS10 * 11 : OPS10);
        dist += (opt.extra && opt.extra[m]) || 0; const call = (opt.calls && opt.calls[m]) || 0; const con = (m === 1 ? EQ : 0) + call, d2 = dist - (call ? 0 : 0);
        rows.push({ m, y, dt, cf: d2 - con, wfContrib: con, wfDist: d2, eqDraw: m === 1 ? EQ : 0 }); }
      const x = Object.assign({}, base, { rows, closeDt: new Date(Date.UTC(2027, 0, 1)), eqDraw: EQ, s }); window.bkMonthlyReturns = function () { return x; }; try { bkMonthlyReturns = window.bkMonthlyReturns; } catch (e) {}
      const w = bkWaterfallV07(), sm = bkWaterfallSummary(), html = bkWaterfallReportHTML(), TM = bkWfTiming(w.x), conv = bkConventions(s).cvHurdleBasis;
      return { html, conv, rows: w.rows.map(r => ({ y: Math.ceil(r.m / 12), con: r.con, dist: r.dist, t1: r.t1, catchup: r.catchup, t2: r.t2, t3: r.t3, t4: r.t4, lpDist: r.lpDist, gpDist: r.gpDist, lpCF: r.lpCF, gpCF: r.gpCF, b1: r.b1, b2: r.b2, b3: r.b3 })),
        days: w.rows.map((r, i) => Math.pow(1, 1) && [TM.f(s.pref, i), TM.f(s.hurdle2, i), TM.f(s.hurdle3, i), TM.closing(r.con, i)]), sm: { lp: sm.lp, gp: sm.gp, total: sm.total }, s: { gpShare: +s.gpShare, t2LP: +s.t2LP, t3LP: +s.t3LP, t4LP: +s.t4LP, gpCatchupRate: s.gpCatchupRate } }; }, [BASE, over, opt, YR, TOTAL, EQ, OPS10]);
    const T = n => name + ': ' + n, lpMode = R.conv === 'lp', lpS = 1 - R.s.gpShare, Y = 10, z = () => new Array(Y + 1).fill(0);
    /* the report's tables, read back by row label (the nth occurrence is the nth tier) */
    const cell = t => { const neg = /\(/.test(t); const v = parseFloat(String(t).replace(/[^0-9.]/g, '')); return isNaN(v) ? 0 : (neg ? -v : v); };
    const rowsOf = l => [...R.html.matchAll(new RegExp('<tr[^>]*><td>' + l + '</td>(.*?)</tr>', 'g'))].map(m => [...m[1].matchAll(/<td[^>]*>([^<]*)<\/td>/g)].map(zz => cell(zz[1])));
    const beg = rowsOf('Beginning balance'), acc = rowsOf('(?:Preferred return accrued|Return accrued at [^<]*)'), con = rowsOf('Contributions'), app = rowsOf('Distributions applied'), end = rowsOf('Ending balance'), pri = rowsOf(lpMode ? 'LP distributions in earlier tiers' : 'Prior distributions \\(earlier tiers\\)');
    check(T('the report has the three hurdle accounts (beginning balance, return accrued, distributions applied, ending balance for each)'), beg.length === 3 && acc.length === 3 && app.length === 3 && end.length === 3, [beg.length, acc.length, app.length, end.length].join());
    if (beg.length !== 3) continue;
    /* the independent accounts, from the engine's monthly rows: actual days / 365, the closing equity from the first day, the rest at the month-end, reduced by what the account is reduced by */
    const cu = R.s.gpCatchupRate === undefined || R.s.gpCatchupRate === null || R.s.gpCatchupRate === '' ? 1 : Math.min(1, Math.max(0, +R.s.gpCatchupRate));
    const I = [0, 1, 2].map(() => ({ acc: z(), app: z(), end: z(), con: z() })), bal = [0, 0, 0], lpRec = z(), gpRec = z(), lpCF = z(), gpCF = z(), P = [z(), z(), z()];
    R.rows.forEach((r, i) => { const y = r.y, hc = lpMode ? lpS : 1, c = r.con * hc, clc = R.days[i][3] * hc;
      const recv = [lpMode ? r.lpDist : r.t1, lpMode ? r.lpDist : r.t1 + r.catchup + r.t2, lpMode ? r.lpDist : r.t1 + r.catchup + r.t2 + r.t3];
      for (let k = 0; k < 3; k++) { const f = R.days[i][k], a = (bal[k] + clc) * f + (c - clc), ac = (bal[k] + clc) * (f - 1), ap = Math.min(a, recv[k]), e = Math.max(0, a - recv[k]); I[k].acc[y] += ac; I[k].app[y] += ap; I[k].con[y] += c; I[k].end[y] = e; bal[k] = e; }
      lpRec[y] += r.lpDist; gpRec[y] += r.gpDist; const c0 = i === 0 ? R.days[0][3] : 0;   /* the equity at closing is the Close column, not year 1 */
      lpCF[y] += r.lpCF + c0 * lpS; gpCF[y] += r.gpCF + c0 * R.s.gpShare;
      const lp1 = r.t1 * lpS, lpcu = (1 - cu) * r.catchup, lp2 = r.t2 * R.s.t2LP; P[0][y] += lpMode ? lp1 : r.t1; P[1][y] += lpMode ? lp1 + lpcu : r.t1 + r.catchup; P[2][y] += lpMode ? lp1 + lpcu + lp2 : r.t1 + r.catchup + r.t2; });
    let nF = 0, nA = 0, nP = 0, nE = 0, nR = 0, worst = '';
    for (let k = 0; k < 3; k++) for (let y = 1; y <= Y; y++) {
      const B = beg[k][y], C = con[k] ? con[k][y] : 0, A_ = acc[k][y], P_ = -app[k][y], E = end[k][y];
      if (Math.abs(B + A_ + C - P_ - E) > 2.01) { nF++; worst = worst || 'tier ' + (k + 1) + ' year ' + y + ': ' + [B, A_, C, P_, E].join(' '); }
      if (Math.abs(A_ - I[k].acc[y]) > 1.01) { nA++; worst = worst || 'accrual tier ' + (k + 1) + ' year ' + y + ': ' + A_ + ' vs ' + I[k].acc[y]; }
      if (Math.abs(P_ - I[k].app[y]) > 1.01) { nP++; worst = worst || 'applied tier ' + (k + 1) + ' year ' + y + ': ' + P_ + ' vs ' + I[k].app[y]; }
      if (Math.abs(E - I[k].end[y]) > 1.01) { nE++; worst = worst || 'ending tier ' + (k + 1) + ' year ' + y + ': ' + E + ' vs ' + I[k].end[y]; }
      if (k > 0 && pri[k - 1] && Math.abs(pri[k - 1][y] - P[k][y]) > 1.01) { nR++; worst = worst || 'prior tier ' + (k + 1) + ' year ' + y + ': ' + pri[k - 1][y] + ' vs ' + P[k][y]; } }
    check(T('every account foots, every tier and year: beginning + return accrued + contributions - distributions applied = ending (30 account-years)'), nF === 0, nF + ' off; ' + worst);
    check(T('return accrued is the engine\'s accrual (actual days / 365, the opening balance and the equity dated at closing) in every tier and year'), nA === 0, nA + ' off; ' + worst);
    check(T('distributions applied is what the LP received (this and the earlier tiers), capped at the balance in the period the account clears, in every tier and year'), nP === 0, nP + ' off; ' + worst);
    check(T('the ending balance is the engine\'s b1 / b2 / b3 at every year end'), nE === 0, nE + ' off; ' + worst);
    check(T(lpMode ? '"LP distributions in earlier tiers" is the LP\'s own share of Tiers 1 and 2 (not the total, which includes the GP), in every year' : 'deal-basis accounts: "Prior distributions (earlier tiers)" is the total of the earlier tiers, as labelled'), nR === 0 && pri.length >= 2, nR + ' off; ' + worst);
    if (lpMode) { const nonCleared = []; for (let y = 1; y <= Y; y++) if (I[0].end[y] > 0.5 && y < Y) nonCleared.push(y); check(T('in years the account is not cleared, applied = the LP\'s distributions for the year exactly (Tier 1)'), nonCleared.every(y => Math.abs(-app[0][y] - P[0][y]) <= 1.01), JSON.stringify(nonCleared)); }
    /* partner cash flows and the final waterfall */
    const lpRow = rowsOf('LP cash flow')[0], gpRow = rowsOf('GP cash flow')[0]; let nC = 0, whC = ''; for (let y = 1; y <= Y; y++) if (Math.abs(lpRow[y] - lpCF[y]) > 1.01 || Math.abs(gpRow[y] - gpCF[y]) > 1.01) { nC++; whC = whC || 'year ' + y + ': LP ' + lpRow[y] + ' vs ' + lpCF[y] + ', GP ' + gpRow[y] + ' vs ' + gpCF[y]; }
    check(T('the report\'s LP and GP cash flow rows = the engine\'s monthly cash flows rolled up by year, every year'), !!lpRow && !!gpRow && nC === 0, nC + ' years off; ' + whC);
    const sum = a => a.reduce((t, v) => t + v, 0), t = R.sm.total;
    check(T('final waterfall: LP + GP distributions over the hold = the engine\'s, the summary\'s total, and the four tiers (with catch-up) add to it'), Math.abs(sum(lpRec) + sum(gpRec) - t.dist) <= 0.5 && Math.abs(sum(lpRec) - R.sm.lp.dist) <= 0.5 && Math.abs(sum(gpRec) - R.sm.gp.dist) <= 0.5 && Math.abs(sum(R.rows.map(r => r.t1 + r.catchup + r.t2 + r.t3 + r.t4)) - t.dist) <= 0.5, [sum(lpRec), R.sm.lp.dist, sum(gpRec), R.sm.gp.dist, t.dist].map(Math.round).join(' '));
    if (name.startsWith('6 East')) check(T('it reproduces the owner\'s PDF: LP $5,091,505, GP $760,888, GP promote $175,649 (to the dollar)'), Math.round(R.sm.lp.dist) === 5091505 && Math.round(R.sm.gp.dist) === 760888 && Math.round(R.sm.gp.promote) === 175649, [R.sm.lp.dist, R.sm.gp.dist, R.sm.gp.promote].map(Math.round).join(' '));
    check(T('the convention under test is the one in force (' + (lpMode ? 'LP basis' : 'deal basis') + ')'), name.indexOf('deal-basis') < 0 || R.conv === 'deal', R.conv);
  }
  check('no page errors', p.errs.length === 0, p.errs.join(' | '));
  console.log('-- ' + checks + ' checks, ' + bad.length + ' failures' + (bad.length ? ' -- failed: ' + bad.map(x => x.slice(0, 200)).join(' || ') : '')); await b.close(); process.exit(bad.length ? 1 : 0);
})();
