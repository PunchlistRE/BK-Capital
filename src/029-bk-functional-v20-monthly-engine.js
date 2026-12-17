/* GP IRR as shown: with no GP equity contributed the IRR has no meaning (the solver returns its boundary), so screens and reports show none. Display only: the waterfall's own figure is unchanged. */
window.bkGpIrrShown = function (w) {
  return !w ? NaN : w.gp && !(Number(w.gp.contrib) > 0) ? NaN : w.gpIRR;
};

/* Punchlist Capital V2.0 - Monthly Engine group. Every sheet here reuses the already-verified engine
   (bkMonthlyReturns/bkWaterfallV07/bkAnnualCF/bkDebt) at its native monthly grain -- no separate
   or approximated calculation anywhere in this block. */

// ---- Waterfall (M): the same live bkWaterfallV07() engine Equity Waterfall already uses,
// shown in full (every month), where Equity Waterfall itself only shows the last 18 active months. ----
RENDERERS['Waterfall (M)'] = function () {
  const w = bkWaterfallV07(),
    s = w.s,
    m = n => (n < 0 ? '(' + bkFmt(-n) + ')' : bkFmt(n));
  const rr = w.rows
    .map(
      r =>
        `<tr><td class="rowlabel">${r.m}</td><td>${r.dt.toISOString().slice(0, 7)}</td><td>${m(r.con)}</td><td>${m(r.dist)}</td><td>${m(r.t1)}</td><td>${m(r.catchup)}</td><td>${m(r.t2)}</td><td>${m(r.t3)}</td><td>${m(r.t4)}</td><td>${m(r.promote)}</td><td>${m(r.lpCF)}</td><td>${m(r.gpCF)}</td></tr>`
    )
    .join('');
  const main = `<div class="tbl-wrap" style="max-height:640px;overflow:auto"><table class="fin"><caption>Waterfall (M) - Full Monthly Hurdle-Account Detail, All ${w.rows.length} Months</caption><thead><tr><th class="rowlabel-h">Mo</th><th>Date</th><th>Contribution</th><th>Available</th><th>Tier 1</th><th>Catch-Up</th><th>Tier 2</th><th>Tier 3</th><th>Tier 4</th><th>Promote</th><th>LP CF</th><th>GP CF</th></tr></thead><tbody>${rr}</tbody></table></div>
    <div class="note-flag"><span>&#10003;</span><div><b>Live -</b> every row is the waterfall engine's real per-month output, the same engine Equity Waterfall summarizes to its last 18 active months. This is the full, unabridged monthly detail.</div></div>`;
  const sidebar = sidebarShell(`<div class="card"><div class="card-head">Totals</div><div class="metric-list">
    <div class="metric-row"><span class="k">LP XIRR</span><span class="v">${isFinite(w.lpIRR) ? bkPct(w.lpIRR) : '-'}</span></div>
    <div class="metric-row"><span class="k">GP XIRR</span><span class="v">${isFinite(bkGpIrrShown(w)) ? bkPct(w.gpIRR) : '-'}</span></div>
    <div class="metric-row"><span class="k">Total Promote</span><span class="v">${m(w.promote)}</span></div>
  </div></div>${modelInfoCard(`<div class="metric-row"><span class="k">Tab Group</span><span class="v">Monthly Engine</span></div><div class="metric-row"><span class="k">Engine</span><span class="v"><span class="status-chip pass">Live</span></span></div>`)}${colorKeyCard()}`);
  return {
    title: 'Waterfall (M)',
    crumbs: 'Monthly Engine',
    desc: 'Full monthly hurdle-account waterfall detail, every month of the hold.',
    meta: {
      Property: s.name,
      Months: w.rows.length,
      'LP XIRR': isFinite(w.lpIRR) ? bkPct(w.lpIRR) : '-',
      Currency: 'USD'
    },
    main,
    sidebar
  };
};

// ---- Lease Cohort CF: a real, formula-driven rollover projection built on V16's lease dates
// and global/per-unit rollover assumptions -- probability-weighted blend of renew-at-market vs.
// downtime-then-re-lease, since this app has no per-lease "decided outcome" field (nor should it
// fabricate one). Explicitly NOT wired into bkAnnualCF's core NOI -- that stays flat-growth and
// Excel-verified, unchanged. This is a supplemental lens on rollover risk, clearly labeled as such. ----
function bkCohortMonthEntry(unit, month, closing, dealState) {
  const sf = Number(unit.sf) || 0;
  const marketRentMo = Number(unit.marketRent) || 0,
    inPlaceMo = Number(unit.inPlaceRent) || 0;
  const eff = bkRolloverFor(unit, dealState);
  const p = Math.max(0, Math.min(1, Number(eff.renewalProbability) || 0));
  const downtime = Math.max(0, Math.round(Number(eff.downtimeMonths) || 0));

  if (!unit.leaseStart && !unit.leaseEnd) {
    const luMonths = Math.max(1, downtime || 6);
    if (month <= luMonths)
      return {
        status: 'Lease-Up',
        rent: 0,
        oneTime: month === 1 ? Number(eff.tiNewPerSF) * sf + Number(eff.lcNewPct) * marketRentMo * 12 : 0
      };
    return { status: 'Leased (New)', rent: marketRentMo, oneTime: 0 };
  }

  const rollMonth = bkLeaseRolloverMonth(unit.leaseEnd, closing);
  if (rollMonth === null || month < rollMonth) return { status: 'In-Place', rent: inPlaceMo, oneTime: 0 };

  const monthsPast = month - rollMonth;
  const nonRenewRent = monthsPast < downtime ? 0 : marketRentMo;
  const blendedRent = p * marketRentMo + (1 - p) * nonRenewRent;
  let oneTime = 0;
  if (month === rollMonth) {
    const renewCost = Number(eff.tiRenewalPerSF) * sf + Number(eff.lcRenewalPct) * marketRentMo * 12;
    const newCost = Number(eff.tiNewPerSF) * sf + Number(eff.lcNewPct) * marketRentMo * 12;
    oneTime = p * renewCost + (1 - p) * newCost;
  }
  return {
    status: monthsPast < downtime ? 'Rollover (blended)' : 'Rolled / Re-Leased (blended)',
    rent: blendedRent,
    oneTime
  };
}
/* The rollover as a monthly adjustment to the operating engine's rent lines (bkAnnualCF): for each OCCUPIED unit with a lease end inside the hold, the cohort's rent that month minus the in-place rent the base line already carries, in the dollars of the rent roll (the engine grows them with the rent growth, as it grows the rest). Residential units adjust the residential line, commercial units the retail line. The one-time TI and LC go to leasing capital. Undated units are left alone. */
window.bkRolloverAdj = function (s, holdMonths) {
  s = s || bkLoad();
  if (s.rolloverInNoi === false) return null;
  const rr = Array.isArray(s.rentRoll) ? s.rentRoll : [];
  if (!rr.length) return null;
  const live = rr.filter(function (u) {
    if (u.status !== 'Occupied' || !u.leaseEnd) return false;
    const rm = bkLeaseRolloverMonth(u.leaseEnd, s.closing);
    return rm !== null && rm >= 1 && rm <= holdMonths;
  });
  if (!live.length) return null;
  const H = holdMonths + 12,
    z = function () {
      return new Array(H).fill(0);
    },
    out = {
      res: z(),
      comm: z(),
      cost: z(),
      units: live.length
    }; /* the engine also looks 12 months past the hold for the terminal NOI */
  live.forEach(function (u) {
    const inPl = Number(u.inPlaceRent) || 0,
      tgt = u.tenantType === 'Commercial' ? out.comm : out.res;
    for (let m = 1; m <= H; m++) {
      const e = bkCohortMonthEntry(u, m, s.closing, s);
      tgt[m - 1] += e.rent - inPl;
      out.cost[m - 1] += e.oneTime;
    }
  });
  return out;
};
function bkLeaseCohortCFV20() {
  const s = bkEnsureV16();
  const rr = Array.isArray(s.rentRoll) ? s.rentRoll : [];
  const holdMonths = Math.max(1, Math.round(Number(s.holdYears || 10) * 12));
  const n = Math.ceil(holdMonths / 12);
  const perUnit = rr.map(u => ({
    u,
    rollMonth: bkLeaseRolloverMonth(u.leaseEnd, s.closing),
    eff: bkRolloverFor(u, s),
    overridden: !!(u.rolloverOverride && typeof u.rolloverOverride === 'object')
  }));
  const annual = [];
  for (let y = 1; y <= n; y++) {
    let rent = 0,
      oneTime = 0;
    for (let mm = 1; mm <= 12; mm++) {
      const month = (y - 1) * 12 + mm;
      if (month > holdMonths) break;
      rr.forEach(u => {
        const e = bkCohortMonthEntry(u, month, s.closing, s);
        rent += e.rent;
        oneTime += e.oneTime;
      });
    }
    annual.push({ y, rent, oneTime, net: rent - oneTime });
  }
  return { s, rr, perUnit, annual, holdMonths };
}
RENDERERS['Lease Cohort CF'] = function () {
  const x = bkLeaseCohortCFV20(),
    s = x.s,
    money = n => (n < 0 ? '(' + bkFmt(-n) + ')' : bkFmt(n));
  const unitRows = x.perUnit
    .map(
      ({ u, rollMonth, eff, overridden }) =>
        `<tr><td class="rowlabel">${bkEsc(u.unitId || '-')}</td><td>${u.sf || 0}</td><td>${u.leaseEnd || (u.status === 'Occupied' ? 'No date: in place' : 'Vacant at acq.')}</td><td>${rollMonth !== null ? rollMonth : '-'}</td><td>${bkPct(Number(eff.renewalProbability) || 0)}</td><td>${Number(eff.downtimeMonths) || 0} mo</td><td>${overridden ? '<span class="status-chip warn">Override</span>' : 'Global'}</td></tr>`
    )
    .join('');
  const shown = x.annual,
    heads = shown.map(r => `<th>Year ${r.y}</th>`).join('');
  /* no lease end on file for any occupied unit: nothing rolls during the analysis, so say so before the per-unit rows (the zeros in Renewal Prob. and Downtime are not used) */
  const noEnds =
    x.perUnit.length &&
    !x.perUnit.some(({ u, rollMonth }) => rollMonth !== null || (u.leaseEnd && u.status === 'Occupied'));
  const rollNote = noEnds
    ? `<div class="note-flag warn"><span>&#9888;</span><div><b>No lease end dates are on file, so no unit rolls over during the analysis.</b> Every occupied unit is held at its in-place rent; renewal probability and downtime are not applied. Enter lease end dates on the Rent Roll (or commercial lease dates on Tenants &gt; Commercial Leases) to model rollover.</div></div>`
    : '';
  const main =
    rollNote +
    `<div class="tbl-wrap"><table class="fin"><caption>Per-Unit Rollover Summary</caption><thead><tr><th class="rowlabel-h">Unit</th><th>SF</th><th>Lease End</th><th>Rollover Mo.</th><th>Renewal Prob.</th><th>Downtime</th><th>Assumptions</th></tr></thead><tbody>${unitRows || '<tr><td class="rowlabel" colspan="7">No rent roll units.</td></tr>'}</tbody></table></div>
    <div class="tbl-wrap" style="margin-top:16px;"><table class="fin"><caption>Blended Annual Lease Cohort Cash Flow - Projection</caption><thead><tr><th class="rowlabel-h">Line Item</th>${heads}</tr></thead><tbody>
    <tr><td class="rowlabel">Blended Rent (renewal/re-lease probability-weighted)</td>${shown.map(r => `<td>${money(r.rent)}</td>`).join('')}</tr>
    <tr><td class="rowlabel">Blended TI/LC (rollover months only)</td>${shown.map(r => `<td>${money(-r.oneTime)}</td>`).join('')}</tr>
    <tr class="grandtotal"><td class="rowlabel">Net Cohort Cash Flow</td>${shown.map(r => `<td>${money(r.net)}</td>`).join('')}</tr>
    </tbody></table></div>
    <div class="note-flag"><span>&#9888;</span><div><b>Projection - not part of the core NOI or IRR -</b> this blends each lease's renewal-probability-weighted outcome (renew at market with a lighter TI/LC, or downtime and re-lease with fuller TI/LC) using each unit's lease dates and the rollover assumptions on Rent Roll. The operating statement and returns still use flat rent-roll growth; this page is a supplemental view of rollover risk. A unit that is vacant at acquisition uses the global downtime months as a lease-up period from month 1.</div></div>`;
  const sidebar = sidebarShell(`<div class="card"><div class="card-head">Cohort Summary</div><div class="metric-list">
    <div class="metric-row"><span class="k">Units Tracked</span><span class="v">${x.rr.length}</span></div>
    <div class="metric-row"><span class="k">Year 1 Blended Rent</span><span class="v">${x.annual[0] ? money(x.annual[0].rent) : '-'}</span></div>
  </div></div>${modelInfoCard(`<div class="metric-row"><span class="k">Tab Group</span><span class="v">Monthly Engine</span></div><div class="metric-row"><span class="k">Engine</span><span class="v"><span class="status-chip warn">Projection</span></span></div>`)}${colorKeyCard()}`);
  return {
    title: 'Lease Cohort CF',
    crumbs: 'Monthly Engine',
    desc: 'Per-lease rollover projection: renewal-probability-weighted rent and TI/LC, wired into NOI (and the leasing capital) for every occupied unit with a lease end inside the hold; switch it off with rolloverInNoi = false.',
    meta: { Property: s.name, Units: x.rr.length, Currency: 'USD', Status: 'Projection' },
    main,
    sidebar
  };
};

// ---- Shared helper: full monthly bkMonthlyReturns() for a portfolio snapshot, via the same
// safe scratch-copy swap bkPortfolioMetricsFor (Portfolio) already uses. ----
function bkPortfolioMonthlyFor(snapshot) {
  const origLoad = window.bkLoad,
    origSave = window.bkSave;
  const scratch = JSON.parse(JSON.stringify(snapshot));
  window.bkLoad = function () {
    return scratch;
  };
  window.bkSave = function (d) {
    Object.assign(scratch, d);
  };
  let out;
  try {
    out = { ok: true, r: bkMonthlyReturns() };
  } catch (e) {
    out = { ok: false, error: String((e && e.message) || e) };
  } finally {
    window.bkLoad = origLoad;
    window.bkSave = origSave;
  }
  return out;
}

// ---- Portfolio M: the portfolio month by month, on the calendar. One calendar year is shown at a time (twelve months and the year's total),
// chosen with the year switch above the table, so a long portfolio never becomes a table of a hundred columns. Each deal's own monthly rows are
// placed on their own dates, so deals that close at different times line up on the calendar. ----
window.bkPMYear = function (y) {
  try {
    localStorage.setItem('bkcapital.pm.year', String(y));
  } catch (e) {}
  showSheet('Portfolio M');
};
RENDERERS['Portfolio M'] = function () {
  const saved = bkPortfolioLoad(),
    money = n => (Math.abs(n) < 0.5 ? '–' : n < 0 ? '(' + bkFmt(-n) + ')' : bkFmt(n));
  const perDeal = saved.map(snap => ({ snap, res: bkPortfolioMonthlyFor(snap) })).filter(x => x.res.ok);
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  // every deal's rows, keyed by calendar month
  const cell = {},
    years = new Set();
  perDeal.forEach(({ snap, res }, di) => {
    res.r.rows.forEach(row => {
      const d = row.dt instanceof Date ? row.dt : new Date(row.dt),
        y = d.getUTCFullYear(),
        m = d.getUTCMonth(),
        k = y * 12 + m;
      years.add(y);
      const c = cell[k] || (cell[k] = { noi: 0, ds: 0, cf: 0, deal: {} });
      c.noi += Number(row.noi) || 0;
      c.ds += Number(row.ds) || 0;
      c.cf += Number(row.cf) || 0;
      c.deal[di] = (c.deal[di] || 0) + (Number(row.cf) || 0);
    });
  });
  const Y = [...years].sort((a, b) => a - b);
  let pick = NaN;
  try {
    pick = Number(localStorage.getItem('bkcapital.pm.year'));
  } catch (e) {}
  if (!Y.includes(pick)) {
    const now = new Date().getUTCFullYear();
    pick = Y.includes(now) ? now : Y[0] || now;
  }
  const ks = MON.map((_, m) => pick * 12 + m),
    get = (k, f) => (cell[k] ? f(cell[k]) : 0),
    tot = f => ks.reduce((t, k) => t + get(k, f), 0);
  const head = `<tr><th class="rowlabel-h">${pick}</th>${MON.map(m => `<th>${m} ${pick}</th>`).join('')}<th>Total ${pick}</th></tr>`;
  const line = (label, f, cls) =>
    `<tr${cls ? ` class="${cls}"` : ''}><td class="rowlabel">${label}</td>${ks.map(k => `<td>${money(get(k, f))}</td>`).join('')}<td>${money(tot(f))}</td></tr>`;
  const byDeal = perDeal
    .map(({ snap }, di) => line(bkEsc(snap.name || snap.dealId || 'Deal'), c => c.deal[di] || 0))
    .join('');
  const seg =
    Y.length > 1
      ? `<div class="bk-pm-years"><span class="bk-pm-l">Calendar year</span><span class="bk-seg">${Y.map(y => `<button type="button" aria-pressed="${y === pick}" class="${y === pick ? 'on' : ''}" onclick="bkPMYear(${y})">${y}</button>`).join('')}</span></div>`
      : '';
  const main = perDeal.length
    ? `${seg}<div class="tbl-wrap"><table class="fin bk-pm"><caption>Portfolio cash flow by month, ${pick} (${perDeal.length} deal${perDeal.length === 1 ? '' : 's'})</caption><thead>${head}</thead><tbody>
    ${line('Combined NOI', c => c.noi)}${line('Combined debt service', c => -c.ds)}${line('Combined net equity cash flow', c => c.cf, 'grandtotal')}
    ${perDeal.length > 1 ? `<tr class="sec"><td class="rowlabel" colspan="14">Net equity cash flow by deal</td></tr>${byDeal}` : ''}
    </tbody></table></div>
    <div class="note-flag"><span>&#10003;</span><div><b>Month by month, on the calendar.</b> Each deal's own monthly rows are placed on their own dates and added together, so deals that close at different times line up. A month before a deal closes or after it sells shows a dash. The closing month carries the equity put in at closing. Choose another year above; the Annual view gives the whole hold by deal-relative year.</div></div>`
    : `<div class="note-flag"><span>&#9432;</span><div>${saved.length ? 'Saved deals exist but none produced a valid cash flow (see Portfolio for per-deal engine errors).' : 'No saved deals yet. Save an underwritten deal from the Portfolio page.'}</div></div>`;
  const sidebar =
    sidebarShell(`<div class="card"><div class="card-head">Portfolio by month</div><div class="metric-list">
    <div class="metric-row"><span class="k">Deals included</span><span class="v">${perDeal.length}</span></div>
    <div class="metric-row"><span class="k">Calendar years</span><span class="v">${Y.length ? Y[0] + '–' + Y[Y.length - 1] : '-'}</span></div>
    <div class="metric-row"><span class="k">Net equity cash flow, ${pick}</span><span class="v">${money(tot(c => c.cf))}</span></div>
  </div></div>${modelInfoCard(`<div class="metric-row"><span class="k">Tab Group</span><span class="v">Monthly Engine</span></div><div class="metric-row"><span class="k">Engine</span><span class="v"><span class="status-chip pass">Live</span></span></div>`)}${colorKeyCard()}`);
  return {
    title: 'Portfolio M',
    crumbs: 'Monthly Engine',
    desc: 'The portfolio month by month on the calendar: NOI, debt service and net equity cash flow, in total and by deal.',
    meta: {
      Deals: perDeal.length,
      Year: pick,
      'Portfolio IRR': typeof bkPortfolioIRRText === 'function' ? bkPortfolioIRRText() : '-',
      Currency: 'USD'
    },
    main: main + (typeof bkPortfolioMBlock === 'function' ? bkPortfolioMBlock() : ''),
    sidebar
  };
};

// ---- Deal Vectors (M): raw per-month vectors for the active deal -- what every other
// annual-summarized sheet in this app derives from. ----
RENDERERS['Deal Vectors (M)'] = function () {
  const s = bkLoad(),
    d = bkDebt(),
    r = bkMonthlyReturns(),
    money = n => (n < 0 ? '(' + bkFmt(-n) + ')' : bkFmt(n));
  const shown = r.rows; // WAVE 2C: display cap lifted from 24 to the full monthly vector
  /* a development deal: Interest, Principal and Loan Balance come from the development debt view (the construction facility until the takeout, then the permanent loan), the same series as the Debt Service column; the acquisition loan is not part of its cash flows */
  const dv = typeof bkDevDebtView === 'function' ? bkDevDebtView() : null;
  const rows = shown
    .map((row, i) => {
      const dm = dv && dv.monthly[i],
        dr = dm
          ? { interest: dm.interest, principal: dm.principal, balance: dm.bal }
          : d.months[i] || { interest: 0, principal: 0, balance: 0 };
      return `<tr><td class="rowlabel">${row.m}</td><td>${row.dt.toISOString().slice(0, 7)}</td><td>${money(row.egi)}</td><td>${money(row.noi)}</td><td>${money(dr.interest)}</td><td>${money(dr.principal)}</td><td>${money(dr.balance)}</td><td>${money(row.ds)}</td><td>${money(row.assetFee)}</td><td>${money(row.cf)}</td></tr>`;
    })
    .join('');
  const main = `<div class="tbl-wrap" style="max-height:640px;overflow:auto"><table class="fin"><caption>Deal Vectors (M) - Raw Monthly Engine Output, All ${r.rows.length} Months</caption><thead><tr><th class="rowlabel-h">Mo</th><th>Date</th><th>EGI</th><th>NOI</th><th>Interest</th><th>Principal</th><th>Loan Balance</th><th>Debt Service</th><th>Asset Fee</th><th>Net Equity CF</th></tr></thead><tbody>${rows}</tbody></table></div>
    <div class="note-flag"><span>&#10003;</span><div><b>Live -</b> the unaggregated monthly operating, debt and equity cash-flow vectors for the active deal - the figures every annual summary in the app is built from. Useful for exporting or spot-checking a specific month.${dv ? ' <b>Development deal:</b> Loan Balance is the construction facility until the takeout and the permanent loan after it. Interest and Principal are the cash interest and principal in Debt Service, so they add to it every month; the construction loan&rsquo;s interest is capitalized, not paid, and is on the Debt Schedule.' : ''}</div></div>`;
  const sidebar = sidebarShell(`<div class="card"><div class="card-head">Vector Lengths</div><div class="metric-list">
    <div class="metric-row"><span class="k">Months</span><span class="v">${r.rows.length}</span></div>
    <div class="metric-row"><span class="k">Hold</span><span class="v">${s.holdYears} yrs</span></div>
  </div></div>${modelInfoCard(`<div class="metric-row"><span class="k">Tab Group</span><span class="v">Monthly Engine</span></div><div class="metric-row"><span class="k">Engine</span><span class="v"><span class="status-chip pass">Live</span></span></div>`)}${colorKeyCard()}`);
  return {
    title: 'Deal Vectors (M)',
    crumbs: 'Monthly Engine',
    desc: 'Raw monthly EGI/NOI/debt/cash-flow vectors for the active deal.',
    meta: { Property: s.name, Months: r.rows.length, Currency: 'USD' },
    main,
    sidebar
  };
};

// ---- Ledger (M): the same verified monthly figures, broken into discrete transaction lines ----
RENDERERS['Ledger (M)'] = function () {
  const s = bkLoad(),
    u = bkAnnualCF(),
    r = bkMonthlyReturns(),
    money = n => (n < 0 ? '(' + bkFmt(-n) + ')' : bkFmt(n));
  const shown = r.rows; // WAVE 2C: display cap lifted from 24 to the full monthly vector
  const entries = [];
  shown.forEach((row, i) => {
    /* a development deal's operating lines are its own monthly rows (nothing earned before delivery, then lease-up and operations), not the stabilized acquisition-style months that bkAnnualCF returns from month 1 */
    const mo = (row.equityDraw !== undefined ? null : u.monthly[i]) || {
      egi: row.egi,
      noiBeforeReserves: row.noi,
      noi: row.noi
    };
    const opex = -(mo.egi - mo.noiBeforeReserves),
      reserve = -(mo.noiBeforeReserves - mo.noi),
      label = row.dt.toISOString().slice(0, 7);
    /* a development deal lists only the lines that have an amount in the month (nothing is earned or paid in the years before delivery) */
    const dev0 = row.equityDraw !== undefined,
      keep = a => !dev0 || Math.abs(a) > 0.005;
    if (keep(mo.egi)) entries.push({ m: row.m, dt: label, item: 'Revenue (EGI)', amt: mo.egi });
    if (keep(opex)) entries.push({ m: row.m, dt: label, item: 'Operating Expenses', amt: opex });
    if (Math.abs(reserve) > 0.005) entries.push({ m: row.m, dt: label, item: 'Reserves', amt: reserve });
    if (keep(-row.ds)) entries.push({ m: row.m, dt: label, item: 'Debt Service', amt: -row.ds });
    if (row.assetFee) entries.push({ m: row.m, dt: label, item: 'Asset Management Fee', amt: -row.assetFee });
    /* equity by what it is and when it is called: the closing equity (an acquisition pays it in month 1, a development deal calls it through its funding schedule), then each capital call after closing */
    const devRow = row.equityDraw !== undefined,
      closeCall = devRow ? Number(row.equityDraw) || 0 : row.m === 1 ? Number(row.eqDraw) || 0 : 0;
    if (closeCall > 0.005)
      entries.push({
        m: row.m,
        dt: label,
        item: devRow ? bkCapName('closingEquity', true) : 'Closing equity',
        amt: -closeCall
      });
    if (devRow) {
      if ((Number(row.refiEq) || 0) > 0.005)
        entries.push({ m: row.m, dt: label, item: 'Capital call - takeout equity', amt: -Number(row.refiEq) });
      if ((Number(row.opShort) || 0) > 0.005)
        entries.push({
          m: row.m,
          dt: label,
          item: 'Capital call - ' + bkCapName('unfundedInterimCashRequirement', false).toLowerCase(),
          amt: -Number(row.opShort)
        });
    } else {
      const call = Math.max(0, (Number(row.wfContrib) || 0) - (Number(row.eqDraw) || 0));
      if (call > 0.005) entries.push({ m: row.m, dt: label, item: 'Capital call after closing', amt: -call });
    }
    if (row.sale) entries.push({ m: row.m, dt: label, item: 'Sale Proceeds (Net)', amt: row.sale });
    if (row.dispoFee) entries.push({ m: row.m, dt: label, item: 'Disposition Fee', amt: -row.dispoFee });
    if (row.payoff) entries.push({ m: row.m, dt: label, item: 'Debt Payoff at Sale', amt: -row.payoff });
    /* the rest of a development month's cash flow: leasing capital, the takeout loan's proceeds after it repays the construction loan, and the operating reserve applied or released */
    if (dev0) {
      if (Math.abs(Number(row.leaseCap) || 0) > 0.005)
        entries.push({ m: row.m, dt: label, item: 'Leasing Capital', amt: -Number(row.leaseCap) });
      if (Math.abs(Number(row.refi) || 0) > 0.005)
        entries.push({ m: row.m, dt: label, item: 'Takeout Loan Proceeds', amt: Number(row.refi) });
      const rsv = (Number(row.resOp) || 0) + (Number(row.resRelease) || 0);
      if (Math.abs(rsv) > 0.005)
        entries.push({ m: row.m, dt: label, item: 'Operating Reserve Applied and Released', amt: rsv });
    }
  });
  const rows = entries
    .map(
      e => `<tr><td class="rowlabel">${e.m}</td><td>${e.dt}</td><td>${bkEsc(e.item)}</td><td>${money(e.amt)}</td></tr>`
    )
    .join('');
  const main = `<div class="tbl-wrap" style="max-height:640px;overflow:auto"><table class="fin"><caption>Ledger (M) - Monthly Transaction Detail, All ${shown.length} Months</caption><thead><tr><th class="rowlabel-h">Mo</th><th>Date</th><th>Line Item</th><th>Amount</th></tr></thead><tbody>${rows}</tbody></table></div>
    <div class="note-flag"><span>&#10003;</span><div><b>Live -</b> the same verified monthly figures as Property CF/Debt Schedule/Returns, broken into discrete per-month transaction lines rather than annual columns -- no separate calculation.</div></div>`;
  const sidebar = sidebarShell(`<div class="card"><div class="card-head">Ledger</div><div class="metric-list">
    <div class="metric-row"><span class="k">Entries Shown</span><span class="v">${entries.length}</span></div>
    <div class="metric-row"><span class="k">Months Shown</span><span class="v">${shown.length} / ${r.rows.length}</span></div>
  </div></div>${modelInfoCard(`<div class="metric-row"><span class="k">Tab Group</span><span class="v">Monthly Engine</span></div><div class="metric-row"><span class="k">Engine</span><span class="v"><span class="status-chip pass">Live</span></span></div>`)}${colorKeyCard()}`);
  return {
    title: 'Ledger (M)',
    crumbs: 'Monthly Engine',
    desc: 'Discrete monthly transaction ledger for the active deal.',
    meta: { Property: s.name, Months: shown.length, Currency: 'USD' },
    main,
    sidebar
  };
};

bkRefreshRailStatus();
