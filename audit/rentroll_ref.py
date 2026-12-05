#!/usr/bin/env python3
"""Independent model of the operating statement and monthly cash flow for deals driven by a unit-by-unit rent roll, rebuilt from the documented rules (src/021, src/022, src/024, src/029) and the inputs alone.
Extends audit/model.py (the flat average-rent case) to the rent roll, growth curves, other-income lines, loss to lease and concessions, lease rollover, the renovation program and dated capital items.

    node audit/rentroll_run.js index.html rr.json && python3 audit/rentroll_ref.py rr.json

The rules:
  year 1 statement   Gross potential rent = (occupied units' in-place rent + vacant units' market rent) x 12 per tenant type (or every unit's market rent when the rent is applied at market); with no rent roll, average rent x units x 12.
                     Vacancy, loss to lease and concessions are percentages of gross rent; bad debt is a percentage of gross rent (or of rent after vacancy). Other income = per-unit income + flat lines + per-unit lines
                     (laundry, pet, parking ...) + the share of utilities billed back. Commercial income = commercial rent + recoveries, less the commercial vacancy rate. A recovery counts only while the unit is occupied with
                     rent above zero, or carries the explicit override. Management is a percentage of effective income; miscellaneous expense is $/SF of the building.
  monthly            Each line grows from its Year-1 amount: continuously by month (exponent m/12) or in a step at each year from year 2; by a year-by-year curve where entered (a blank year uses the single rate); residential rent
                     may have its own first-year rate; real estate taxes step annually from year 2. Controllable expenses scale by (1 - v) + v x occupancy, occupancy being the revenue-weighted blend of residential and commercial.
                     Concessions use the lease-up rate through the lease-up period. Reserves grow with expenses.
  rollover           A unit occupied at closing whose lease ends inside the hold rolls in that month: renewal (probability p) at market, else downtime and re-lease at market; the month's rent less the in-place rent adjusts the
                     rent line, and TI and leasing commission (by renewal or new) are capital below NOI, weighted by p.
  renovation         Units renovated evenly through the program years: rent lost while down, a premium afterwards, capex per unit.
  sale               Priced on the next twelve months' NOI after reserves (or before) over the exit cap, less sale costs. The acquisition outflow is dated the closing day; each month's cash flow the last day of the month.
"""
import json, math, sys
from datetime import date


def n(x, d=0.0):
    try:
        v = float(x)
        return v if math.isfinite(v) else d
    except (TypeError, ValueError):
        return d


def ok(v):
    return v is not None and v != '' and math.isfinite(n(v, float('nan')))


def pdate(v):
    y, m, d = map(int, str(v)[:10].split('-'))
    return date(y, m, d)


def month_end(c, k):
    y, m = divmod(c.month - 1 + k, 12)
    first = date(c.year + y, m + 1, 1)
    return date.fromordinal(first.toordinal() - 1)


def xirr(vals, dts):
    t = [(d - dts[0]).days / 365.0 for d in dts]
    f = lambda r: sum(v / (1 + r) ** ti for v, ti in zip(vals, t))
    lo, hi = -0.9999, 10.0
    if f(lo) * f(hi) > 0:
        return None
    for _ in range(300):
        mid = (lo + hi) / 2
        if f(lo) * f(mid) <= 0: hi = mid
        else: lo = mid
    return (lo + hi) / 2


def year1(s):
    N = lambda k: n(s.get(k))
    rr = s.get('rentRoll') or []
    use = len(rr) > 0
    market = s.get('rentAppliedBasis') == 'Market'
    res = [u for u in rr if u['tenantType'] == 'Residential']; com = [u for u in rr if u['tenantType'] == 'Commercial']
    inpl = lambda arr: sum(n(u['inPlaceRent']) for u in arr if u['status'] == 'Occupied') + sum(n(u['marketRent']) for u in arr if u['status'] != 'Occupied')
    mk = lambda arr: sum(n(u['marketRent']) for u in arr)
    active = lambda u: (u['status'] == 'Occupied' and n(u['inPlaceRent']) > 0) or u.get('recoveryOverride') is True
    gpr = (mk(res) if market else inpl(res)) * 12 if use else N('avgRent') * N('units') * 12
    vac = -gpr * N('vacancy')
    bd = s.get('cvBadDebtBasis') or 'legacy'
    bad = -(gpr + vac) * N('badDebtPct') if bd == 'afterVacancy' else -gpr * N('badDebtPct')
    ltl = -gpr * N('lossToLeasePct'); conc = -gpr * N('concessionPct')
    netres = gpr + vac + bad + ltl + conc
    misc_inc = sum(n(l.get('amount')) * (12 if l.get('freq') == 'Monthly' else 1) for l in (s.get('miscIncome') or []))
    lines = sum(N(k) for k in ('oiLaundry', 'oiLateFees', 'oiPetRent', 'oiPetFees', 'oiParking', 'oiStorage')) * N('units') + max(0, min(1, N('oiRubsPct'))) * N('utilities')
    other = N('otherIncomePerUnit') * N('units') + misc_inc + lines
    commercial = (mk(com) if market else inpl(com)) * 12 if use else N('commercialArea') * N('commercialRent')
    recovery = sum(n(u['recovery']) for u in com if active(u)) * 12 if use else N('commercialArea') * N('recovery')
    cvr = max(0.0, min(1.0, N('commercialVacancy')))
    cvac = -(commercial + recovery) * cvr
    netcomm = commercial + recovery + cvac
    egi = netres + netcomm + other
    mgmt = egi * N('mgmtPct'); misc = N('gsf') * N('miscPerGSF')
    total = sum(N(k) for k in ('taxes', 'insurance', 'utilities', 'rm', 'contract', 'payroll', 'turnover', 'marketing', 'ga')) + mgmt + misc
    noi = egi - total
    return dict(gpr=gpr, vacancy=vac, bad=bad, ltl=ltl, concess=conc, netRes=netres, commercial=commercial, recovery=recovery, commercialVac=cvac, netComm=netcomm, other=other, egi=egi, mgmt=mgmt, misc=misc, total=total, noi=noi,
                after=noi - N('reserves'), resUnits=len(res))


def project(s):
    N = lambda k: n(s.get(k))
    y1 = year1(s)
    hold = max(1, min(15, round(N('holdYears') or 10))) * 12
    cont = (s.get('cvRentGrowthStart') or 'month1') == 'month1'
    opexVar = n(s.get('cvOpexVariablePct'), 0.4) if ok(s.get('cvOpexVariablePct')) else 0.4
    badbasis = s.get('cvBadDebtBasis') or 'legacy'
    rg, cg, og, xg, tg = N('rentGrowth'), N('commercialRentGrowth'), N('otherGrowth'), N('opexGrowth'), N('taxGrowth')
    y1rate = N('rentGrowthY1') if cont and N('rentGrowthY1') > 0 else None
    gc = s.get('growthCurves') if isinstance(s.get('growthCurves'), dict) else None
    shift = N('curveShiftRent')
    has = lambda k: bool(gc and isinstance(gc.get(k), list) and any(ok(v) for v in gc[k]))
    def factor(stream, scalar, y1r, legacy):
        if not has(stream) and not (y1r and stream == 'rent'):
            return legacy
        a = (gc or {}).get(stream) or []
        def rate(k):
            if k - 1 < len(a) and ok(a[k - 1]):
                return float(a[k - 1]) + (shift if stream == 'rent' else 0)
            if k == 1 and stream == 'rent' and y1r and cont:
                return y1r
            return scalar
        def full(Y):
            f = 1.0
            for k in range(1, Y + 1):
                f *= 1 + rate(k if cont else k + 1)
            return f
        if cont:
            return lambda m: full(math.ceil(m / 12) - 1) * (1 + rate(math.ceil(m / 12))) ** ((m - 12 * (math.ceil(m / 12) - 1)) / 12)
        return lambda m: full(math.ceil(m / 12) - 1)
    ex = (lambda m: math.ceil(m / 12) - 1) if not cont else (lambda m: m / 12)
    if y1rate is None:
        rent_leg = lambda m: (1 + rg) ** ex(m)
    else:
        rent_leg = lambda m: (1 + y1rate) ** (min(m, 12) / 12) * (1 + rg) ** (max(m - 12, 0) / 12)
    rentF = factor('rent', rg, y1rate, rent_leg)
    commF = factor('commercial', cg, 0, lambda m: (1 + cg) ** ex(m))
    otherF = factor('other', og, 0, lambda m: (1 + og) ** ex(m))
    opexF = factor('opex', xg, 0, lambda m: (1 + xg) ** ex(m))
    taxA = (gc or {}).get('tax') or []
    def taxF(yr):
        if has('tax'):
            f = 1.0
            for k in range(2, yr + 1):
                f *= 1 + (float(taxA[k - 1]) if k - 1 < len(taxA) and ok(taxA[k - 1]) else tg)
            return f
        return (1 + tg) ** (yr - 1)
    H = hold + 12
    # rollover
    closing = pdate(s['closing'])
    RO = None
    if s.get('rolloverInNoi') is not False and s.get('rentRoll'):
        eff = dict(renewalProbability=0, downtimeMonths=0, tiNewPerSF=0, tiRenewalPerSF=0, lcNewPct=0, lcRenewalPct=0); eff.update(s.get('rolloverAssumptions') or {})
        res_a, com_a, cost = [0.0] * H, [0.0] * H, [0.0] * H; live = 0
        for u in s['rentRoll']:
            if u['status'] != 'Occupied' or not u.get('leaseEnd'):
                continue
            e = pdate(u['leaseEnd']); rm = (e.year - closing.year) * 12 + (e.month - closing.month) + 1
            if not 1 <= rm <= hold:
                continue
            live += 1
            ef = dict(eff); ef.update(u.get('rolloverOverride') or {})
            p = max(0.0, min(1.0, n(ef['renewalProbability']))); down = max(0, round(n(ef['downtimeMonths'])))
            sf, mkt, inp = n(u['sf']), n(u['marketRent']), n(u['inPlaceRent'])
            tgt = com_a if u['tenantType'] == 'Commercial' else res_a
            for m in range(1, H + 1):
                if m < rm:
                    rent, one = inp, 0.0
                else:
                    past = m - rm
                    rent = p * mkt + (1 - p) * (0.0 if past < down else mkt); one = 0.0
                    if m == rm:
                        one = p * (n(ef['tiRenewalPerSF']) * sf + n(ef['lcRenewalPct']) * mkt * 12) + (1 - p) * (n(ef['tiNewPerSF']) * sf + n(ef['lcNewPct']) * mkt * 12)
                tgt[m - 1] += rent - inp; cost[m - 1] += one
        RO = (res_a, com_a, cost) if live else None
    # renovation program
    RN = None
    per = N('renoUnitsPerYear')
    if per > 0:
        start = max(1, round(N('renoStartYear') or 1)); years = max(1, round(N('renoYears') or 1)); down = max(0, round(N('renoDownMonths')))
        prem, capex_u = N('renoPremium'), N('renoCapexPerUnit'); cap = N('units') or math.inf
        avg = (y1['gpr'] / 12) / y1['resUnits'] if y1['resUnits'] > 0 else 0.0
        rres, rcost = [0.0] * H, [0.0] * H; done = 0.0
        for t in range((start - 1) * 12 + 1, min(hold, (start - 1 + years) * 12) + 1):
            u = min(per / 12, max(0.0, cap - done))
            if not u > 0: break
            done += u; rcost[t - 1] += u * capex_u
            for m in range(t, H + 1):
                rres[m - 1] += -u * avg if m < t + down else u * prem
        RN = (rres, rcost)
    k_gpr = y1['gpr']; k_ret = y1['commercial'] + y1['recovery']
    k_ctrl = sum(N(k) for k in ('rm', 'payroll', 'turnover', 'utilities', 'contract', 'marketing', 'ga')) + y1['misc']
    k_ins, k_tax, k_res, k_oth = N('insurance'), N('taxes'), N('reserves'), y1['other']
    res_units = y1['resUnits'] if s.get('rentRoll') else N('units')
    vacancy = max(0.0, min(1.0, N('vacancy'))); res_occ = (1 - vacancy) if res_units > 0 else 0.0
    comm_occ = 1 - max(0.0, min(1.0, N('commercialVacancy')))
    bdp, ltlp, cp = N('badDebtPct'), N('lossToLeasePct'), N('concessionPct')
    clu = cp if not ok(s.get('concessionLeaseUpPct')) else N('concessionLeaseUpPct')
    stab = max(0, round(N('leaseupMonths'))); mg = N('mgmtPct')
    def month(m):
        yr = math.ceil(m / 12)
        gB = k_gpr / 12 + (RO[0][m - 1] if RO else 0) + (RN[0][m - 1] if RN else 0); cB = k_ret / 12 + (RO[1][m - 1] if RO else 0)
        resRev = gB * res_occ * rentF(m)
        bad = -(gB * rentF(m)) * bdp if badbasis == 'gross' else -resRev * bdp
        gG = gB * rentF(m); ltl = -gG * ltlp; conc = -gG * (clu if m <= stab else cp)
        netres = resRev + bad + ltl + conc
        comm = cB * comm_occ * commF(m); other = (k_oth / 12) * otherF(m); egi = netres + comm + other
        w = k_gpr + k_ret
        blend = (k_gpr * res_occ + k_ret * comm_occ) / w if w > 0 else 1.0
        ctrl = -(k_ctrl / 12) * opexF(m) * ((1 - opexVar) + opexVar * blend)
        ins = -(k_ins / 12) * opexF(m); tax = -(k_tax / 12) * taxF(yr); mgmt = -egi * mg
        opex = ctrl + ins + tax + mgmt; nb = egi + opex; resv = -(k_res / 12) * opexF(m)
        return dict(egi=egi, noiBeforeReserves=nb, noi=nb + resv, totalOpex=opex, gprGross=gG, resVac=resRev - gG, resRev=resRev, bad=bad, ltl=ltl, concess=conc, netRes=netres, commGross=cB * commF(m), commVac=comm - cB * commF(m),
                    comm=comm, other=other, ctrlOpex=ctrl, insurance=ins, taxes=tax, mgmt=mgmt, reserves=resv)
    rows = [month(m) for m in range(1, hold + 1)]
    fwd = sum(month(m)['noiBeforeReserves' if s.get('exitNoiBasis') == 'before' else 'noi'] for m in range(hold + 1, hold + 13))
    cx = [0.0] * hold
    for l in s.get('capex') or []:
        try:
            y, mo = str(l['month'])[:7].split('-'); k = (int(y) - closing.year) * 12 + (int(mo) - closing.month) + 1
        except Exception:
            continue
        if 1 <= k <= hold: cx[k - 1] += n(l['amount'])
    for i in range(hold):
        cx[i] += (RO[2][i] if RO else 0) + (RN[1][i] if RN else 0)
    gross = fwd / N('exitCap') if N('exitCap') else 0.0
    net = gross - gross * N('saleCostPct')
    initial = -(N('purchasePrice') * (1 + N('closingCostsPct') + n(s.get('acqFeePct'))))
    vals = [initial] + [rows[i]['noi'] - cx[i] + (net if i == hold - 1 else 0) for i in range(hold)]
    dts = [closing] + [month_end(closing, m) for m in range(1, hold + 1)]
    inflow = sum(max(0, v) for v in vals); outflow = sum(max(0, -v) for v in vals)
    return dict(y1=y1, rows=rows, capex=cx, terminal=fwd, gross=gross, net=net, initial=initial, irr=xirr(vals, dts), moic=inflow / outflow if outflow else 0.0, hold=hold)


def main():
    cases = json.load(open(sys.argv[1]))
    checks = fails = 0; findings = []; worst = 0.0
    def cmp(name, what, got, want, rel=1e-9):
        nonlocal checks, fails, worst
        checks += 1
        if got is None or want is None:
            if (got is None) != (want is None):
                fails += 1; findings.append('%s: %s engine %s, reference %s' % (name, what, got, want))
            return
        d = abs(got - want); worst = max(worst, d / max(1.0, abs(want)))
        if d > rel * max(1.0, abs(want)):
            fails += 1; findings.append('%s: %s engine %.6f, reference %.6f' % (name, what, got, want))
    for c in cases:
        w = project(c['o']); e = c['eng']; nm = c['name']
        for k, v in e['y1'].items():
            cmp(nm, 'year 1 %s' % k, v, w['y1'][k])
        cmp(nm, 'months', e['holdMonths'], w['hold'])
        for i, row in enumerate(e['months']):
            for k, v in zip(e['lines'], row):
                cmp(nm, '%s month %d' % (k, i + 1), v, w['rows'][i][k])
            cmp(nm, 'capital month %d' % (i + 1), e['capex'][i], w['capex'][i])
        cmp(nm, 'forward NOI at sale', e['terminalNOI'], w['terminal']); cmp(nm, 'gross sale', e['grossSale'], w['gross']); cmp(nm, 'net sale', e['netSale'], w['net'])
        cmp(nm, 'acquisition outflow', e['initial'], w['initial'])
        cmp(nm, 'unlevered IRR', e['irr'], w['irr'], 1e-7); cmp(nm, 'unlevered multiple', e['moic'], w['moic'], 1e-9)
    print('%d checks across %d rent-roll deals; largest relative difference %.3g' % (checks, len(cases), worst))
    seen = {}
    for f in findings:
        seen.setdefault(f.split(':')[0], []).append(f)
    for key, fs in list(seen.items())[:25]:
        print('FINDING (%d differences) %s' % (len(fs), fs[0]))
    print('PASS: engine matches the independent model' if not fails else 'FAIL: %d differences in %d deals' % (fails, len(seen)))
    return 1 if fails else 0


if __name__ == '__main__':
    sys.exit(main())
