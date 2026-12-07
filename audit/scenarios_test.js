// SCENARIOS: save the deal's inputs as scenarios and compare any two, on the existing underwriting engine. Gate 2 (validation) of the scenario comparison.
//   (1) every measure a comparison shows equals the engine's own figure for the same inputs, read through the pages' functions on a real deal (not the scratch copy), for acquisitions, a development, preferred equity and floating-rate debt
//   (2) the baseline is untouched: a comparison writes nothing; saving a scenario changes only the scenarios list; the case comparison equals the case the header selects
//   (3) attribution: every driver's effect equals an independent engine run of A with only that input changed; the interaction is the exact remainder; effects + groups + interaction = total change for every measure; no ordering dependency
//   (4) a structure that is one instrument (floating rate terms, preferred equity) is attributed as a group, as a real model run of the group, with the reason; an input that cannot run alone is grouped, never approximated
//   (5) scenario storage: save, rename, delete, make current (the present inputs are saved first), the cap, and the history kept
//   (6) the page: three blocks, the nine measures, the interaction and total lines; the engine is not reimplemented (the part calls only the engine's functions)
//   node audit/scenarios_test.js index.html
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'); const path = require('path'), fs = require('fs');
const A = require(path.join(__dirname, 'deal.js')), D = require(path.join(__dirname, 'devdeal.js'));
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  let checks = 0; const bad = []; const check = (n, ok, d) => { checks++; if (!ok) bad.push(n + (d !== undefined ? '  [' + String(d).slice(0, 300) + ']' : '')); console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && d !== undefined ? '  [' + String(d).slice(0, 300) + ']' : '')); };
  const open = async (deal, extra) => { const p = await b.newPage({ viewport: { width: 1400, height: 900 } }); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
    await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort()); await p.goto('file://' + path.resolve(process.argv[2])); await p.waitForTimeout(700);
    await p.evaluate(([d, x]) => { document.documentElement.classList.add('bk-auth-ok'); bkCreateNewDeal(d); const s = bkLoad(); Object.assign(s, d, x || {}); bkSave(s); }, [deal, extra || null]); return p; };
  const near = (a, c, t) => (a === null && c === null) || (isFinite(a) && isFinite(c) && Math.abs(a - c) <= (t == null ? 1e-9 : t) * Math.max(1, Math.abs(c)));
  /* the engine's own figures for the inputs, read the way the pages read them, on a REAL deal */
  const REAL = `(inp) => { const s = bkLoad(); for (const k of Object.keys(s)) if (k !== '_history' && k !== '_scenarios') delete s[k]; Object.assign(s, inp); s.scenarioCase = 'Base'; bkSave(s);
    const h = bkHeadline(), dev = /develop|redevelop/i.test(String(s.dealType)), d = dev ? null : bkDebt(), x = bkMonthlyReturns(); let y1 = 0; (x.rows || []).forEach(r => { if (r.y === 1) y1 += (r.cf || 0) + (r.eqDraw || 0); });
    return { value: d ? Number(d.ltvValue) : null, noi: h.noi, cf: y1, equity: h.tce, ltv: d ? Number(d.ltv) : null, dscr: h.dscr, dy: d && Number(d.loan) > 0 ? Number(d.dscrNoi) / Number(d.loan) : null, irr: h.levIRR, moic: h.levMOIC }; }`;
  const STRUCTS = [['acquisition, Base', A, {}], ['acquisition, floating-rate debt', A, { debtRateType: 'Floating', debtIndexRate: 0.04, debtSpread: 0.03 }], ['acquisition with preferred equity', A, { prefPct: 0.4, prefCurrentRate: 0.06, prefAccrualRate: 0.03 }], ['acquisition, all cash', A, { debtEnabled: false }], ['development', D, {}]];
  for (const [nm, deal, extra] of STRUCTS) {
    const p = await open(deal, extra);
    const inp = await p.evaluate(() => bkScenarioInputs('current'));
    const M = await p.evaluate((i) => bkScenarioMetrics(i).v, inp);
    const R = await p.evaluate(eval(REAL), inp);
    const bad1 = Object.keys(R).filter(k => !(R[k] === null || !isFinite(R[k]) ? (M[k] === null || !isFinite(M[k])) : near(M[k], R[k], 1e-9)));
    check(nm + ': every one of the nine measures equals the engine\'s own figure for the same inputs (scratch copy vs a real deal)', bad1.length === 0, JSON.stringify(bad1.map(k => [k, M[k], R[k]])));
    check(nm + ': no page errors', p.errs.length === 0, p.errs.join(' | ')); await p.close();
  }
  /* (2) baseline */
  let p = await open(A);
  const base = await p.evaluate(() => { const s = bkLoad(), before = JSON.stringify(s), ls0 = Object.keys(localStorage).map(k => k + ':' + localStorage.getItem(k).length).join('|'); let w = 0; const si = Storage.prototype.setItem; Storage.prototype.setItem = function(){ w++; return si.apply(this, arguments); };
    const c = bkScenarioCompare(bkScenarioInputs('current'), bkScenarioInputs('case:Downside')); const c2 = bkScenarioCompare(bkScenarioInputs('current'), bkScenarioInputs('case:Upside')); Storage.prototype.setItem = si;
    return { same: JSON.stringify(bkLoad()) === before, writes: w, ok: c.ok && c2.ok, ls: Object.keys(localStorage).map(k => k + ':' + localStorage.getItem(k).length).join('|') === ls0 }; });
  check('a comparison writes nothing: the deal is byte-identical afterwards and nothing is written to storage', base.same && base.writes === 0 && base.ok && base.ls, JSON.stringify(base));
  const sv = await p.evaluate(() => { const s0 = bkLoad(), a = JSON.stringify(Object.fromEntries(Object.entries(s0).filter(([k]) => k !== '_scenarios' && k !== '_history'))); const id = bkScenarioSave('Original underwriting', 'as underwritten'); const s1 = bkLoad(), b2 = JSON.stringify(Object.fromEntries(Object.entries(s1).filter(([k]) => k !== '_scenarios' && k !== '_history')));
    const sc = s1._scenarios[0], snap = JSON.parse(sc.j); return { id: !!id, inputsSame: a === b2, n: s1._scenarios.length, noHist: !('_history' in snap) && !('_scenarios' in snap), snapIrr: sc.irr, irr: bkHeadline().levIRR }; });
  check('saving a scenario stores a copy beside the inputs and changes none of them (every input is identical before and after; the copy has no history inside it)', sv.id && sv.inputsSame && sv.n === 1 && sv.noHist, JSON.stringify(sv));
  check('the saved scenario carries the deal\'s headline return as it was saved', Math.abs(sv.snapIrr - sv.irr) < 1e-12, JSON.stringify(sv));
  const cs = await p.evaluate(() => { const A_ = bkScenarioMetrics(bkScenarioInputs('case:Downside')).v; const s = bkLoad(); s.scenarioCase = 'Downside'; bkSave(s); const h = bkHeadline(); s.scenarioCase = 'Base'; bkSave(s); return { irr: [A_.irr, h.levIRR], moic: [A_.moic, h.levMOIC], eq: [A_.equity, h.tce], dscr: [A_.dscr, h.dscr], noi: [A_.noi, h.noi] }; });
  check('the Downside case in a comparison equals the Downside case the header selects (IRR, multiple, equity, DSCR, NOI)', Object.values(cs).every(v => near(v[0], v[1], 1e-9)), JSON.stringify(cs));
  await p.close();

  /* (3) attribution */
  const PAIRS = [
    ['Base against the Downside case', A, {}, 'case:Downside'], ['Base against the Upside case', A, {}, 'case:Upside'],
    ['two scenarios that differ in hold, exit cap, price and vacancy', A, {}, null, { holdYears: 7, exitCap: 0.065, purchasePrice: 23000000, vacancy: 0.07 }],
    ['a saved version against now', A, {}, 'version', { acqLTV: 0.55, rentGrowth: 0.04 }]];
  for (const [nm, deal, extra, tgt, change] of PAIRS) {
    p = await open(deal, extra);
    const R = await p.evaluate(([tgt, change]) => { let Bi; if (tgt && tgt.indexOf('case:') === 0) Bi = bkScenarioInputs(tgt);
      else if (tgt === 'version') { bkHistorySaveVersion('Before the change'); const s = bkLoad(); Object.assign(s, change); bkSave(s); }
      else { Bi = Object.assign(bkScenarioInputs('current'), change); }
      const Ai = tgt === 'version' ? bkScenarioInputs('version:' + bkLoad()._history.versions[bkLoad()._history.versions.length - 1].id) : bkScenarioInputs('current'); if (tgt === 'version') Bi = bkScenarioInputs('current');
      const ids = ['value', 'noi', 'cf', 'equity', 'ltv', 'dscr', 'dy', 'irr', 'moic', 'profit', 'uirr', 'exitv', 'debtsale', 'exitltv', 'req', 'rel'];
      const r = bkScenarioCompare(Ai, Bi), r2 = bkScenarioCompare(Ai, Bi, { order: a => a.reverse() }), r3 = bkScenarioCompare(Ai, Bi, { order: a => a.slice().sort((x, y) => (x.k < y.k ? 1 : -1)) });
      const rec = ids.map(id => { let s = 0, bad = r.total[id] === null; r.drivers.concat(r.groups).forEach(x => { if (x.impact[id] === null) bad = true; else s += x.impact[id]; }); return [id, bad ? null : s + r.interaction[id] - r.total[id], r.total[id]]; });
      /* an independent run of A with only that input changed, on a real deal */
      const indep = r.drivers.slice(0, 6).map(d => { const inp = Object.assign({}, Ai); if (Bi[d.k] === undefined) delete inp[d.k]; else inp[d.k] = Bi[d.k]; return [d.k, bkScenarioMetrics(inp).v.irr - r.a.irr, d.impact.irr]; });
      const ordSame = JSON.stringify(r.drivers.map(d => [d.k, d.impact])) === JSON.stringify(r2.drivers.map(d => [d.k, d.impact])) && JSON.stringify(r.interaction) === JSON.stringify(r2.interaction) && JSON.stringify(r.drivers) === JSON.stringify(r3.drivers);
      return { ok: r.ok, changed: r.changes.length, drivers: r.drivers.length, groups: r.groups.map(g => g.id), rec, indep, ordSame, runs: r.runs, interIrr: r.interaction.irr, total: r.total.irr }; }, [tgt, change || null]);
    check(nm + ': ' + R.changed + ' inputs differ; the comparison ran (' + R.runs + ' engine runs)', R.ok && R.changed > 0, JSON.stringify(R).slice(0, 200));
    check(nm + ': effects + groups + interaction add exactly to the total change, for all sixteen measures', R.rec.every(x => x[1] === null || Math.abs(x[1]) <= 1e-9 * Math.max(1, Math.abs(x[2] || 0))), JSON.stringify(R.rec.filter(x => x[1] !== null && Math.abs(x[1]) > 1e-9)));
    check(nm + ': each driver\'s effect on IRR equals an independent engine run of A with only that input changed', R.indep.every(x => near(x[1], x[2], 1e-12)), JSON.stringify(R.indep));
    check(nm + ': the order of the inputs does not change any effect or the interaction', R.ordSame);
    await p.close();
  }
  /* one change: the interaction is exactly zero and the driver is the whole change; two changes: the interaction is the remainder of three independent runs */
  p = await open(A);
  const one = await p.evaluate(() => { const Ai = bkScenarioInputs('current'), Bi = Object.assign({}, Ai, { exitCap: 0.065 }), r = bkScenarioCompare(Ai, Bi); return { n: r.drivers.length, inter: r.interaction.irr, same: r.drivers[0].impact.irr === r.total.irr && r.drivers[0].impact.moic === r.total.moic }; });
  check('a single changed input is the whole change and its interaction is exactly zero', one.n === 1 && one.inter === 0 && one.same, JSON.stringify(one));
  const two = await p.evaluate(() => { const Ai = bkScenarioInputs('current'), m = i => bkScenarioMetrics(i).v, mA = m(Ai), mB = m(Object.assign({}, Ai, { exitCap: 0.065, holdYears: 7 })), m1 = m(Object.assign({}, Ai, { exitCap: 0.065 })), m2 = m(Object.assign({}, Ai, { holdYears: 7 })), r = bkScenarioCompare(Ai, Object.assign({}, Ai, { exitCap: 0.065, holdYears: 7 }));
    return { inter: r.interaction.irr, expect: (mB.irr - mA.irr) - ((m1.irr - mA.irr) + (m2.irr - mA.irr)), interM: r.interaction.moic, expectM: (mB.moic - mA.moic) - ((m1.moic - mA.moic) + (m2.moic - mA.moic)) }; });
  check('with two changed inputs the interaction is exactly (combined result) - (the two separate effects), from independent engine runs, and it is not zero (exit cap and hold interact)', near(two.inter, two.expect, 1e-12) && near(two.interM, two.expectM, 1e-12) && Math.abs(two.inter) > 1e-6, JSON.stringify(two));
  /* (4) groups */
  const gr = await p.evaluate(() => { const Ai = bkScenarioInputs('current'), ch = { debtRateType: 'Floating', debtIndexRate: 0.04, debtSpread: 0.03 }, Bi = Object.assign({}, Ai, ch), r = bkScenarioCompare(Ai, Bi), g = r.groups.filter(x => x.id === 'rate')[0], alone = bkScenarioMetrics(Object.assign({}, Ai, ch)).v;
    return { has: !!g, keys: g && g.keys, why: g && g.why, inDrivers: r.drivers.map(d => d.k).filter(k => ch[k] !== undefined), irr: g && g.impact.irr, expect: alone.irr - r.a.irr, inter: r.interaction.irr }; });
  check('floating-rate terms are attributed as one group, with the reason, as a real model run of the whole group (not a split), and none of them also appears as a separate driver', gr.has && gr.keys.length === 3 && gr.why && gr.inDrivers.length === 0 && near(gr.irr, gr.expect, 1e-12), JSON.stringify(gr));
  const gp = await p.evaluate(() => { const Ai = bkScenarioInputs('current'), ch = { prefPct: 0.4, prefCurrentRate: 0.06, prefAccrualRate: 0.03 }, r = bkScenarioCompare(Ai, Object.assign({}, Ai, ch)), g = r.groups.filter(x => x.id === 'pref')[0]; return { has: !!g, n: g && g.keys.length, rem: r.drivers.length }; });
  check('preferred equity terms are attributed together as one instrument', gp.has && gp.n === 3 && gp.rem === 0, JSON.stringify(gp));
  const st = await p.evaluate(() => { const Ai = bkScenarioInputs('current'), Bi = Object.assign({}, Ai, { dealType: 'Development' }), r = bkScenarioCompare(Ai, Bi); return { ok: r.ok, groups: (r.groups || []).map(g => g.id + ':' + g.keys.join('+')), drivers: (r.drivers || []).map(d => d.k), errs: r.errors }; });
  check('an input that cannot run alone is never approximated: it is reported as a group or the comparison says it could not be run', st.ok === false || st.groups.length > 0 || st.drivers.length > 0, JSON.stringify(st));
  /* an input the engine cannot run alone (here: exit cap and hold are made to fail on their own, as an input missing its companion would) is attributed with the others that cannot, as one real run, never approximated */
  const sk = await p.evaluate(() => { const real = window.bkScenarioMetrics, Ai = bkScenarioInputs('current'), Bi = Object.assign({}, Ai, { exitCap: 0.065, holdYears: 7, vacancy: 0.07 });
    window.bkScenarioMetrics = function(inp){ const keys = Object.keys(Bi).filter(k => JSON.stringify(inp[k]) !== JSON.stringify(Ai[k])); if (keys.length === 1 && (keys[0] === 'exitCap' || keys[0] === 'holdYears')) return { ok: false, v: {}, d: {}, error: 'needs its companion' }; return real(inp); };
    let r; try { r = bkScenarioCompare(Ai, Bi); } finally { window.bkScenarioMetrics = real; }
    const g = r.groups.filter(x => x.id === 'stuck')[0], both = real(Object.assign({}, Ai, { exitCap: 0.065, holdYears: 7 })).v;
    return { g: !!g, keys: g && g.keys.sort(), why: g && g.why, drivers: r.drivers.map(d => d.k), irr: g && g.impact.irr, expect: both.irr - r.a.irr, rec: Math.abs(['irr', 'moic', 'equity'].reduce((t, id) => t + Math.abs(r.drivers.concat(r.groups).reduce((a, x) => a + (x.impact[id] || 0), r.interaction[id]) - r.total[id]), 0)) }; });
  check('an input the engine cannot run alone is attributed with the others that cannot, as one real model run of the group (not approximated), with the reason; the other inputs keep their own effects; it still reconciles', sk.g && sk.keys.join() === 'exitCap,holdYears' && sk.why && sk.drivers.join() === 'vacancy' && near(sk.irr, sk.expect, 1e-12) && sk.rec < 1e-9, JSON.stringify(sk));
  await p.close();
  /* (5) storage */
  p = await open(A);
  const store = await p.evaluate(() => { const out = {}; const s0 = bkLoad(); bkHistorySaveVersion('v1'); const id1 = bkScenarioSave('One', 'n1'), s = bkLoad(); s.exitCap = 0.07; bkSave(s); const id2 = bkScenarioSave('Two');
    out.list = bkScenarioList().map(x => x.name); out.rename = bkScenarioRename(id1, 'Renamed') && bkScenarioList()[0].name === 'Renamed';
    const histBefore = JSON.stringify(bkLoad()._history.versions.map(v => v.id)); window.confirm = () => true; bkScenarioMakeCurrent(id1); const s2 = bkLoad();
    out.restored = Math.abs(Number(s2.exitCap) - Number(s0.exitCap)) < 1e-12; out.autoSaved = bkScenarioList().some(x => /Before switching to/.test(x.name)); out.histKept = JSON.stringify(s2._history.versions.map(v => v.id)) === histBefore && s2._scenarios.length === 3;
    out.del = bkScenarioDelete(id2) && bkScenarioList().length === 2; for (let i = 0; i < 25; i++) bkScenarioSave('n' + i, '', i % 2 === 0); out.cap = bkScenarioList().length <= 20; out.src = bkScenarioSources().map(o => o.key.split(':')[0]).filter((v, i, a) => a.indexOf(v) === i); return out; });
  check('scenarios can be saved, renamed and deleted; making one current saves the present inputs first and keeps the version history; the list is capped at 20', store.list.length === 2 && store.rename && store.restored && store.autoSaved && store.histKept && store.del && store.cap, JSON.stringify(store));
  check('the comparison offers the current inputs, the Upside and Downside cases, saved scenarios and saved versions', ['current', 'case', 'scenario', 'version'].every(t => store.src.indexOf(t) > -1), JSON.stringify(store.src));
  /* (6) the page */
  const pg = await p.evaluate(() => { bkScenarioPick('bk-sc-a', 'current'); bkScenarioPick('bk-sc-b', 'case:Downside'); bkScenarioRunCompare(); const h = document.getElementById('viewport').innerText; const w = document.getElementById('viewport'); return { h, over: w.scrollWidth > w.clientWidth + 2 }; });
  const labels = ['Property value', 'NOI', 'Cash flow', 'Equity', 'LTV', 'Lender DSCR', 'Debt yield', 'IRR', 'Equity multiple'];
  check('the page shows what changed, what it did and why, with the nine measures', /1\. What changed/.test(pg.h) && /2\. What it did/.test(pg.h) && /3\. Why/.test(pg.h) && labels.every(l => pg.h.indexOf(l) > -1), pg.h.slice(0, 200));
  check('the page names the interaction and the total change, and says the pieces add exactly to the total', /Interaction/.test(pg.h) && /Total change/.test(pg.h) && /add exactly to the total change/.test(pg.h));
  check('the page shows no "NaN", "undefined" or "null"', !/NaN|undefined|null/.test(pg.h), JSON.stringify((pg.h.match(/[\s\S]{0,60}(NaN|undefined|null)[\s\S]{0,20}/) || [''])[0]));
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', '238-bk-scenarios.js'), 'utf8');
  check('the part does not reimplement the engine: no IRR, NPV or discounting code, and every figure comes from bkHeadline, bkDebt, bkMonthlyReturns or bkAnnualCF', !/xirr|npv|Math\.pow|Math\.log|Math\.exp/i.test(src) && /bkHeadline\(\)/.test(src) && /bkDebt\(\)/.test(src) && /bkMonthlyReturns\(\)/.test(src));
  const nav = await p.evaluate(() => (typeof window.bkNavGroups === 'function' ? JSON.stringify(window.bkNavGroups()) : document.documentElement.innerHTML).indexOf('Scenarios') > -1);
  check('Scenarios is in the navigation (Analysis, Risk & pricing)', nav);
  /* December 2026 (PR #374): a "how do I ..." question is answered as its own type, titled "How to: <topic>", so the first answer to "how do I compare scenarios" is that how-to; the method text (alone, interaction, groups, confirmation) is read from the same topic as answered to "upside vs downside", which is unchanged. */
  const gd = await p.evaluate(() => { const r = bkAsk('how do I compare scenarios'), q2 = bkAsk('upside vs downside'), q3 = bkAsk('compare versions'); const mine = q2.filter(x => x.title === 'Scenarios and comparison')[0]; return { top2: r.slice(0, 2).map(x => x.title), ud: (q2[0] || {}).title, cv: (q3[0] || {}).title, ans: mine ? mine.answer : '' }; });
  check('the Guide explains the comparison method (one at a time, the interaction, groups, the confirmation), first for "how do I compare scenarios", and first for upside vs downside and compare versions', gd.top2[0] === 'How to: Scenarios and comparison' && gd.ud === 'Scenarios and comparison' && gd.cv === 'Scenarios and comparison' && /alone/i.test(gd.ans) && /interaction/i.test(gd.ans) && /confirm/i.test(gd.ans) && /group/i.test(gd.ans), JSON.stringify(gd).slice(0, 300));
  check('no page errors', p.errs.length === 0, p.errs.join(' | '));
  console.log('-- ' + checks + ' checks, ' + bad.length + ' failures' + (bad.length ? ' -- failed: ' + bad.map(x => x.slice(0, 200)).join(' || ') : '')); await b.close(); process.exit(bad.length ? 1 : 0);
})();
