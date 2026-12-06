// Runs the commercial lease engine (bkLeaseEval) on seeded random tenant schedules and markets and dumps the inputs and every monthly series for audit/lease_ref.py.
//   node audit/lease_run.js index.html out.json
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const A = require(path.join(__dirname, 'deal.js'));
const html = path.resolve(process.argv[2] || 'index.html'), out = process.argv[3] || 'lease.json';
let seed = 20261207; const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const pick = a => a[Math.floor(rnd() * a.length)], between = (a, b) => a + rnd() * (b - a), r2 = x => Math.round(x * 100) / 100;
const ymd = (y, m, d) => y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
const POOL = ['taxes', 'insurance', 'utilities', 'rm', 'contract', 'payroll', 'ga', 'marketing'];
function tenant(i, hold, opts) {
  const sf = pick([1500, 2400, 4000, 6500, 9000, 12000]), rent = r2(between(14, 48)), t = { tenant: 'T' + (i + 1), suite: 'S' + (i + 1), sf, status: 'Occupied', rent, mkt: r2(rent * between(0.85, 1.25)) };
  const kind = pick(['std', 'std', 'std', 'noStart', 'noEnd', 'expired', 'vacant', 'shortRemaining']);
  if (kind === 'vacant') { t.status = 'Vacant'; t.rent = 0; if (rnd() < 0.5) t.over = { vacantMonths: pick([0, 3, 6, 12]) }; }
  else {
    const sy = 2027 - pick([0, 1, 2, 3, 5]), sd = pick([1, 10, 15, 28]);
    if (kind !== 'noStart') t.start = ymd(sy, pick([1, 3, 6, 9, 12]), sd);
    if (kind === 'expired') t.end = ymd(2026, 6, 30);
    else if (kind === 'shortRemaining') t.end = ymd(2027, pick([3, 6, 9]), pick([10, 20, 28, 30]));
    else if (kind !== 'noEnd') t.end = ymd(2027 + pick([1, 2, 3, 4, 6]), pick([1, 4, 8, 11, 12]), pick([5, 15, 28, 31 > 30 ? 30 : 30]));
    const esc = pick(['bump', 'bump', 'steps', 'cpi', 'none']);
    if (esc === 'bump') t.bump = pick([0.02, 0.025, 0.03, 0.035]);
    if (esc === 'cpi') { t.esc = 'cpi'; t.bump = pick([0, 0.02]); t.cpiLag = pick([0, 1, 3]); if (rnd() < 0.5) t.cpiCap = pick([0.03, 0.04]); }
    if (esc === 'steps') { t.bump = 0.03; t.steps = [{ month: ymd(2027 + pick([0, 1]), pick([2, 5, 9]), 1), rent: r2(rent * 1.06) }, { month: ymd(2029 + pick([0, 1]), pick([3, 7]), 1), rent: r2(rent * 1.12) }]; }
  }
  t.recType = pick(['NNN', 'NNN', 'Gross', 'BaseYear', 'Stop', 'Fixed']);
  if (t.recType === 'Fixed') t.recFixed = r2(between(2, 9));
  if (t.recType === 'Stop') t.recStop = r2(between(3, 9));
  if (t.recType === 'BaseYear' && rnd() < 0.8) t.baseYear = pick([2025, 2026, 2027, 2028]);
  if (rnd() < 0.35 && t.recType !== 'Gross' && t.recType !== 'Fixed') t.recCap = pick([0.03, 0.05]);
  if (rnd() < 0.25) { t.recShares = {}; ['taxes', 'insurance', 'rm', 'utilities'].forEach(k => { if (rnd() < 0.8) t.recShares[k] = r2(between(0.05, 0.4)); }); }
  if (rnd() < 0.2) t.recRoll = pick(['NNN', 'Gross', 'BaseYear', 'Stop', 'Fixed']);
  if (rnd() < 0.3) { t.over = Object.assign(t.over || {}, { renewalProbability: r2(between(0.3, 0.8)), downtimeMonths: pick([0, 2, 5, 9]), tiNewPerSF: pick([10, 25, 40]), lcNewPct: pick([0.04, 0.06]), termNew: pick([36, 60, 84]), freeNew: pick([0, 3, 6]) }); }
  return t;
}
const cases = [];
for (let c = 0; c < 70; c++) {
  const hold = pick([3, 5, 5, 7, 10]), nT = pick([1, 2, 3, 5, 7]), leases = Array.from({ length: nT }, (_, i) => tenant(i, hold));
  const totSf = leases.reduce((a, l) => a + l.sf, 0);
  const mkt = { growth: pick([null, 0.02, 0.03]), bump: pick([0, 0.02, 0.03]), termNew: pick([36, 60, 84]), termRenew: pick([36, 60, 84]), freeNew: pick([0, 3, 6]), freeRenew: pick([0, 0, 2]), renewPct: pick([1, 0.95, 0.9]), creditLoss: pick([0, 0.01, 0.02]),
    recoverable: pick([['taxes', 'insurance', 'utilities', 'rm', 'contract'], ['taxes', 'insurance'], ['taxes', 'insurance', 'rm', 'contract', 'payroll', 'ga']]), grossUp: pick([1, 0.95, 0.9]), grossVar: pick([null, 0, 0.3, 0.6]), cpiForecast: pick([0, 0.02, 0.03]),
    cpiIndex: rnd() < 0.3 ? [{ month: '2026-12', value: 300 }, { month: '2028-06', value: r2(300 * between(1.03, 1.09)) }] : [] };
  const ra = { renewalProbability: r2(between(0.3, 0.85)), downtimeMonths: pick([0, 3, 6, 9]), tiNewPerSF: pick([0, 15, 30]), tiRenewalPerSF: pick([0, 5, 10]), lcNewPct: pick([0, 0.05, 0.06]), lcRenewalPct: pick([0, 0.025, 0.03]) };
  const s = { closing: pick(['2027-01-15', '2027-06-30', '2026-11-01']), holdYears: hold, gsf: Math.round(totSf * pick([1, 1, 1.25])), leases, leaseMkt: mkt, rolloverAssumptions: ra, commercialRentGrowth: pick([0.02, 0.03]),
    commercialVacancy: pick([0, 0, 0.05, 0.12]), cvRentGrowthStart: pick(['year2', 'month1']), cvOpexVariablePct: pick([0, 0.4]), taxes: 200000, insurance: 60000, utilities: 90000, rm: 110000, contract: 70000, payroll: 150000, ga: 40000, marketing: 20000, dealType: 'Acquisition', commLeaseModel: true };
  if (rnd() < 0.3) s.growthCurves = { commercial: [pick([0.01, 0.02]), pick([0.03, 0.04]), pick([0.02, 0.05])] };
  cases.push({ name: 'lease case ' + (c + 1), s, gT: pick([0, 0.03]), gO: pick([0, 0.025]) });
}
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
  await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort());
  await p.goto('file://' + html); await p.waitForTimeout(700);
  await p.evaluate(A => { document.documentElement.classList.add('bk-auth-ok'); bkCreateNewDeal(A); }, A);
  const res = [];
  for (const c of cases) {
    const eng = await p.evaluate(({ s, gT, gO }) => { const full = Object.assign({}, bkLoad(), s); const months = Math.min(15, Math.round(full.holdYears)) * 12;
      const e = bkLeaseEval(full, months, { tax: y => Math.pow(1 + gT, y - 1), opex: m => Math.pow(1 + gO, Math.floor((m - 1) / 12)) }, true);
      return { months, rent: e.rent, free: e.free, rec: e.rec, occ: e.occ, ti: e.ti, lc: e.lc, genVac: e.genVac, potential: e.potential, creditLoss: e.creditLoss, byT: e.byT, issues: e.issues.length }; }, c);
    res.push({ name: c.name, s: c.s, gT: c.gT, gO: c.gO, eng });
  }
  fs.writeFileSync(out, JSON.stringify(res)); console.log('wrote ' + res.length + ' cases to ' + out); await b.close();
})();
