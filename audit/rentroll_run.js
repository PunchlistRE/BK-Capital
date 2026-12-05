// Runs the operating engine on seeded random acquisition deals driven by a unit-by-unit rent roll (residential and commercial units, vacant units, recoveries and their gate, lease expiries with
// rollover, growth curves, miscellaneous and other income lines, loss to lease, concessions, a renovation program, dated capital items) and dumps every statement and monthly line for audit/rentroll_ref.py.
//   node audit/rentroll_run.js index.html out.json
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const A = require(path.join(__dirname, 'deal.js'));
const html = path.resolve(process.argv[2] || 'index.html'), out = process.argv[3] || 'rentroll.json';
let seed = 20261208; const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const pick = a => a[Math.floor(rnd() * a.length)], between = (a, b) => a + rnd() * (b - a), r2 = x => Math.round(x * 100) / 100;
const ymd = (y, m, d) => y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
function unit(i, commercial) {
  const sf = commercial ? pick([1800, 3500, 6000, 9000]) : pick([620, 780, 900, 1100]), occ = rnd() < 0.82;
  const market = commercial ? r2(sf * between(18, 34) / 12) : r2(between(1300, 2600)), inpl = occ ? r2(market * between(0.82, 1.08)) : 0;
  const u = { unitId: (commercial ? 'C' : 'R') + (i + 1), tenantType: commercial ? 'Commercial' : 'Residential', sf, status: occ ? 'Occupied' : 'Vacant', inPlaceRent: inpl, marketRent: market, recovery: commercial ? r2(sf * between(4, 9) / 12) : 0 };
  if (commercial && rnd() < 0.15) u.recoveryOverride = true;
  if (occ && rnd() < 0.85) { u.leaseStart = ymd(2025, pick([1, 6, 10]), 1); const k = pick(['soon', 'mid', 'late', 'beyond', 'before']); u.leaseEnd = k === 'soon' ? ymd(2027, pick([3, 8, 12]), 28) : k === 'mid' ? ymd(2029, pick([2, 6, 11]), 15) : k === 'late' ? ymd(2031, 5, 31) : k === 'beyond' ? ymd(2040, 1, 31) : ymd(2026, 5, 31); }
  if (rnd() < 0.2) u.rolloverOverride = { renewalProbability: r2(between(0.3, 0.9)), downtimeMonths: pick([0, 2, 5]), tiNewPerSF: pick([5, 15]), lcNewPct: pick([0.03, 0.06]) };
  return u;
}
const cases = [];
for (let c = 0; c < 80; c++) {
  const nRes = pick([0, 6, 12, 20]), nCom = pick([0, 1, 3, 5]); if (nRes + nCom === 0) { c--; continue; }
  const rentRoll = []; for (let i = 0; i < nRes; i++) rentRoll.push(unit(i, false)); for (let i = 0; i < nCom; i++) rentRoll.push(unit(i, true));
  const cont = pick(['month1', 'year2']);
  const gross = rentRoll.reduce((a, u) => a + (u.status === 'Occupied' ? u.inPlaceRent : u.marketRent) * 12, 0) || 1e5;   // expenses and price scale with the rent, so the deals are realistic
  const o = { rentRoll, revenueBasis: 'RENT ROLL', rentAppliedBasis: pick(['In-Place', 'In-Place', 'Market']), holdYears: pick([3, 5, 7, 10]), closing: pick(['2027-01-15', '2027-07-01']),
    units: nRes || 1, gsf: nRes * 850 + nCom * 4000 + 2000, vacancy: pick([0.03, 0.06, 0.1]), badDebtPct: pick([0, 0.01, 0.02]), commercialVacancy: pick([0, 0.05, 0.1]), lossToLeasePct: pick([0, 0.01, 0.02]), concessionPct: pick([0, 0.005, 0.01]),
    concessionLeaseUpPct: pick(['', 0.02, 0.03]), leaseupMonths: pick([0, 3, 6]), otherIncomePerUnit: pick([0, 300, 600]), miscPerGSF: pick([0, 0.2, 0.35]),
    miscIncome: rnd() < 0.5 ? [{ name: 'Antenna', amount: 12000, freq: 'Annually' }, { name: 'Storage', amount: 800, freq: 'Monthly' }] : [], oiLaundry: pick([0, 40]), oiPetRent: pick([0, 60]), oiParking: pick([0, 120]), oiRubsPct: pick([0, 0.5, 0.8]),
    taxes: gross * between(0.08, 0.13), insurance: gross * between(0.02, 0.04), utilities: gross * between(0.03, 0.06), rm: gross * between(0.03, 0.05), contract: gross * between(0.01, 0.03), payroll: gross * between(0, 0.06), turnover: gross * between(0, 0.015), marketing: gross * between(0, 0.01), ga: gross * between(0.005, 0.02),
    mgmtPct: pick([0.03, 0.04]), reserves: gross * between(0, 0.02), rentGrowth: pick([0.02, 0.03]), commercialRentGrowth: pick([0.02, 0.03]), otherGrowth: pick([0.02, 0.03]), opexGrowth: pick([0.025, 0.035]), taxGrowth: pick([0.02, 0.04]),
    cvRentGrowthStart: cont, cvOpexVariablePct: pick([0.4, 0, 0.25]), cvBadDebtBasis: pick(['legacy', 'afterVacancy', 'gross']), exitCap: pick([0.055, 0.065]), saleCostPct: pick([0.01, 0.02]), exitNoiBasis: pick(['', 'before']),
    purchasePrice: gross * between(11, 16), closingCostsPct: 0.015, acqFeePct: pick([0, 0.01]), dealType: 'Acquisition', commLeaseModel: false,
    rolloverAssumptions: { renewalProbability: r2(between(0.4, 0.85)), downtimeMonths: pick([0, 2, 4, 6]), tiNewPerSF: pick([0, 10, 25]), tiRenewalPerSF: pick([0, 5]), lcNewPct: pick([0, 0.05]), lcRenewalPct: pick([0, 0.025]) }, rolloverInNoi: pick([true, true, false]) };
  if (cont === 'month1' && rnd() < 0.5) o.rentGrowthY1 = pick([0.01, 0.04]);
  if (rnd() < 0.5) o.growthCurves = { rent: [pick([0.01, 0.02]), pick(['', 0.04]), 0.03], commercial: [0.02, 0.04, ''], other: [0.01, '', 0.03], opex: [0.03, 0.035, 0.02], tax: ['', 0.05, 0.03] };
  if (o.rentGrowthY1 && o.growthCurves && rnd() < 0.6) delete o.growthCurves.rent;   // so the first-year rate runs both alone and together with a curve
  if (rnd() < 0.3) o.curveShiftRent = pick([-0.01, 0.01]);
  if (rnd() < 0.5) o.capex = [{ name: 'Roof', month: '2028-03', amount: 150000 }, { name: 'Lobby', month: '2029-09', amount: 80000 }, { name: 'Early', month: '2026-01', amount: 5000 }];
  if (nRes && rnd() < 0.3) Object.assign(o, { renoUnitsPerYear: pick([2, 4]), renoStartYear: pick([1, 2]), renoYears: pick([2, 3]), renoDownMonths: pick([1, 2]), renoPremium: pick([150, 250]), renoCapexPerUnit: pick([8000, 14000]) });
  cases.push({ name: 'rent roll ' + (c + 1), o });
}
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
  await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort());
  await p.goto('file://' + html); await p.waitForTimeout(700);
  await p.evaluate(A => { document.documentElement.classList.add('bk-auth-ok'); bkCreateNewDeal(A); }, A);
  const res = [];
  for (const c of cases) {
    const eng = await p.evaluate(o => bkRunWith(o, () => { const y = bkCalc(), a = bkAnnualCF(); const L = ['egi', 'noiBeforeReserves', 'noi', 'totalOpex', 'gprGross', 'resVac', 'resRev', 'bad', 'ltl', 'concess', 'netRes', 'commGross', 'commVac', 'comm', 'other', 'ctrlOpex', 'insurance', 'taxes', 'mgmt', 'reserves'];
      const yk = ['gpr', 'vacancy', 'bad', 'ltl', 'concess', 'netRes', 'commercial', 'recovery', 'commercialVac', 'netComm', 'other', 'egi', 'mgmt', 'misc', 'total', 'noi', 'after'];
      const Y = {}; yk.forEach(k => { Y[k] = y[k]; });
      return { y1: Y, months: a.monthly.map(r => L.map(k => r[k])), lines: L, capex: a.capex, terminalNOI: a.terminalNOI, grossSale: a.grossSale, netSale: a.netSale, initial: a.initial, irr: a.irr, moic: a.moic, holdMonths: a.holdMonths }; }), c.o);
    res.push({ name: c.name, o: c.o, eng });
  }
  fs.writeFileSync(out, JSON.stringify(res)); console.log('wrote ' + res.length + ' cases to ' + out); await b.close();
})();
