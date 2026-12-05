// Runs the partnership waterfall engine on seeded synthetic cash-flow streams (contributions, operating distributions, a refinance, a sale) under many sets of terms,
// and dumps the streams, the terms and every monthly row for audit/waterfall_ref.py to rebuild and compare.
//   node audit/waterfall_run.js index.html out.json
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const A = require(path.join(__dirname, 'deal.js'));
const html = path.resolve(process.argv[2] || 'index.html'), out = process.argv[3] || 'waterfall.json';
let seed = 20261206; const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const pick = a => a[Math.floor(rnd() * a.length)], between = (a, b) => a + rnd() * (b - a);
const monthEnd = (y, k) => new Date(Date.UTC(y, k, 0)).toISOString().slice(0, 10);   // the last day of month k of the hold (month 1 = January 2027), as the engine dates it
function stream(kind) {
  const n = kind.n, E = kind.equity, rows = [];
  const refiAt = kind.refi ? Math.floor(n * between(0.35, 0.6)) : -1;
  for (let k = 1; k <= n; k++) {
    const r = { dt: monthEnd(2027, k), wfContrib: 0, wfDist: 0, sale: 0, dispoFee: 0, payoff: 0, refi: 0, eqDraw: 0 };
    if (k === 1) { r.eqDraw = E; r.wfContrib = E; }
    if (k > 1 && rnd() < kind.callRate) r.wfContrib += E * between(0.01, 0.06);          // a capital call
    if (k > 1 || kind.opFirst) r.wfDist += rnd() < 0.9 ? E * between(0.002, kind.opMax) : 0;   // operating distribution (a month can have none)
    if (k === refiAt + 1) { r.refi = E * between(0.2, 0.7); r.wfDist += r.refi; }
    if (k === n) { r.sale = E * between(kind.saleLo, kind.saleHi) + 3e6; r.dispoFee = r.sale * 0.01; r.payoff = r.sale * between(0.45, 0.6); r.wfDist += Math.max(0, r.sale - r.dispoFee - r.payoff); }
    rows.push(r);
  }
  return { closeDt: '2027-01-15', rows };
}
const cases = [];
const add = (name, terms, kind) => cases.push({ name, terms, st: stream(Object.assign({ n: 60, equity: 6e6, callRate: 0, opMax: 0.012, saleLo: 1.0, saleHi: 1.6, refi: false, opFirst: false }, kind || {})) });
const T = (o) => Object.assign({ gpShare: 0.1, pref: 0.08, hurdle2: 0.12, hurdle3: 0.15, t2LP: 0.8, t3LP: 0.7, t4LP: 0.6, hurdleBasis: 1, cvHurdleBasis: 'lp', gpCatchup: 0, gpCatchupTarget: 0.2, promoteSplit: 0 }, o);
add('IRR hurdles, LP basis', T({}));
add('IRR hurdles, deal basis (legacy)', T({ cvHurdleBasis: 'deal' }));
add('IRR, catch-up 100% to 20%', T({ gpCatchup: 1, gpCatchupTarget: 0.2, gpCatchupRate: 1 }));
add('IRR, catch-up 50% rate to 20%', T({ gpCatchup: 1, gpCatchupTarget: 0.2, gpCatchupRate: 0.5 }));
add('IRR, catch-up on, deal basis', T({ gpCatchup: 1, gpCatchupTarget: 0.2, cvHurdleBasis: 'deal' }));
add('IRR, pref earned by the LP only', T({ prefLPOnly: 1 }));
add('IRR, pref LP-only with catch-up', T({ prefLPOnly: 1, gpCatchup: 1, gpCatchupTarget: 0.15, gpCatchupRate: 0.8 }));
add('IRR with capital calls', T({}), { callRate: 0.15 });
add('IRR with capital calls, deal basis', T({ cvHurdleBasis: 'deal' }), { callRate: 0.15 });
add('IRR with a refinance in the hold', T({}), { refi: true });
add('Equity multiple hurdles', T({ hurdleBasis: 2, em1: 1.3, em2: 1.7, em3: 2.2 }));
add('Equity multiple, catch-up', T({ hurdleBasis: 2, em1: 1.2, em2: 1.6, em3: 2.0, gpCatchup: 1, gpCatchupTarget: 0.2 }));
add('Equity multiple with capital calls', T({ hurdleBasis: 2, em1: 1.3, em2: 1.7, em3: 2.2 }), { callRate: 0.2 });
add('IRR and multiple, both must be met', T({ hurdleBasis: 3, em1: 1.3, em2: 1.7, em3: 2.2, hurdleBoth: 'all' }));
add('IRR and multiple, either is enough', T({ hurdleBasis: 3, em1: 1.3, em2: 1.7, em3: 2.2, hurdleBoth: 'either' }));
add('separate promotes for operating cash and sale', T({ promoteSplit: 1, t2LPs: 0.7, t3LPs: 0.6, t4LPs: 0.5 }), { refi: true });
add('promote split with blank sale splits (default to operating)', T({ promoteSplit: 1 }), { refi: true });
add('promote split with the multiple basis', T({ promoteSplit: 1, hurdleBasis: 2, em1: 1.3, em2: 1.7, em3: 2.2, t2LPs: 0.75, t3LPs: 0.65, t4LPs: 0.55 }), { refi: true });
add('short hold, 12 months', T({}), { n: 12, saleLo: 1.1, saleHi: 1.3 });
add('long hold, 120 months', T({}), { n: 120, opMax: 0.006 });
add('loss: sale below the equity', T({}), { saleLo: 0.2, saleHi: 0.4, opMax: 0.003 });
add('no distributions above the pref', T({}), { saleLo: 0.5, saleHi: 0.6, opMax: 0.002 });
add('GP share 0', T({ gpShare: 0 }));
add('GP share 50%', T({ gpShare: 0.5 }));
add('tier 2 splits at 100% to the LP (no promote)', T({ t2LP: 1, t3LP: 1, t4LP: 1 }));
for (let i = 0; i < 90; i++) {
  const basis = pick([1, 1, 2, 3]), em1 = between(1.1, 1.5), em2 = em1 + between(0.2, 0.5), em3 = em2 + between(0.2, 0.6);
  const h1 = between(0.05, 0.1), h2 = h1 + between(0.02, 0.05), h3 = h2 + between(0.02, 0.05);
  const t2 = between(0.6, 0.9), t3 = t2 - between(0.03, 0.15), t4 = t3 - between(0.03, 0.15);
  const o = { gpShare: pick([0, 0.02, 0.05, 0.1, 0.2]), pref: h1, hurdle2: h2, hurdle3: h3, t2LP: t2, t3LP: t3, t4LP: t4, hurdleBasis: basis, em1, em2, em3, hurdleBoth: pick(['all', 'either']),
    cvHurdleBasis: pick(['lp', 'lp', 'deal']), gpCatchup: pick([0, 0, 1]), gpCatchupTarget: pick([0.1, 0.2, 0.25]), gpCatchupRate: pick(['', 1, 0.75, 0.5]), prefLPOnly: pick([0, 0, 1]), promoteSplit: pick([0, 0, 1]) };
  if (o.promoteSplit) { o.t2LPs = t2 - 0.05; o.t3LPs = t3 - 0.05; o.t4LPs = t4 - 0.05; if (rnd() < 0.3) { o.t2LPs = ''; o.t3LPs = ''; o.t4LPs = ''; } }
  add('random ' + (i + 1), o, { n: pick([12, 36, 60, 84, 120]), equity: between(2e6, 2e7), callRate: pick([0, 0, 0.1, 0.25]), refi: rnd() < 0.4, opMax: between(0.004, 0.02), saleLo: between(0.4, 1.2), saleHi: between(1.3, 2.2) });
}
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
  await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort());
  await p.goto('file://' + html); await p.waitForTimeout(700);
  await p.evaluate(A => { document.documentElement.classList.add('bk-auth-ok'); bkCreateNewDeal(A); }, A);
  const res = [];
  for (const c of cases) {
    const eng = await p.evaluate(([terms, st]) => bkRunWith(terms, () => {
      const s = bkLoad(); const rows = st.rows.map(r => Object.assign({}, r, { dt: new Date(r.dt + 'T00:00:00'), cf: r.wfDist - r.wfContrib }));
      const x = { rows, closeDt: new Date(st.closeDt + 'T00:00:00'), s }; const w = bkWaterfallV07({ x, s });
      return { rows: w.rows.map(r => [r.t1, r.catchup, r.t2, r.t3, r.t4, r.lpDist, r.gpDist, r.promote, r.lpCon, r.gpCon]), lpIRR: w.lpIRR, gpIRR: w.gpIRR, lp: w.lp, gp: w.gp, promote: w.promote }; }), [c.terms, c.st]);
    res.push({ name: c.name, terms: c.terms, st: c.st, eng });
  }
  fs.writeFileSync(out, JSON.stringify(res)); console.log('wrote ' + res.length + ' cases to ' + out); await b.close();
})();
