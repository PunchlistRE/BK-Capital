#!/usr/bin/env python3
"""Independent model of the commercial lease engine (src/025), rebuilt from the documented rules and the tenant schedule alone.

    node audit/lease_run.js index.html lease.json && python3 audit/lease_ref.py lease.json

The rules (as documented in the engine's header and the lease pages):
  months      Model month 1 is the closing month. A date falls in month (year - closing year) x 12 + (month - closing month) + 1.
  current     A lease in place pays its rent per SF / 12 on its SF each month between its start and end. The start and end months are partial (days in the month): the first month pays
              (days in month - start day + 1) / days in month, the last day / days in month. Rent rises by the bump on each lease anniversary (the start month + 12, + 24 ...; with no start
              date, on closing anniversaries), or follows dated steps, or on each anniversary rises by the greater of the bump (a floor) and the CPI change over the 12 months ending `lag` months
              before it, optionally capped. Index: entered points, moving at the forecast in between and beyond; with none, the forecast alone.
  rollover    On expiry the space renews (probability p) at once, or is re-leased after the downtime (1 - p); each new lease rolls again to the end of the horizon (hold + 12 months). Branches are carried with
              their probabilities. A vacant suite leases up after its vacant months (else the downtime). A lease that ended before closing rolls at closing.
  new lease   Market rent at the start month = market rent per SF x market growth factor (x renewal % for a renewal), rising by the market bump each lease year; the first `free` months are free rent (counted as
              abated rent, space occupied); TI per SF at the start; leasing commission = pct x the lease's total scheduled rent after free months. Both at the start month, weighted.
  market growth  continuous monthly from month 1 ('month1') or stepping each year from year 2 ('year2'), with optional year-by-year rates; relative to month 1.
  recoveries  Tenant share of each recoverable line (its stated share, else its area share of the building), by type: NNN pays the share; Gross none; Base year pays the share above the base-year amount;
              Stop pays above the stop per SF; Fixed pays per SF. Taxes and insurance do not fall with vacancy; every other line's variable share falls with occupancy (floored by the gross-up level).
              A cap holds the controllable lines (everything except taxes, insurance, utilities) to the reference-year level grown at the cap rate, stepping on lease anniversaries.
  vacancy     The deal's commercial vacancy is a floor on retail vacancy: only the excess over the schedule's own vacancy is an extra loss, on potential income (occupied income grossed up by occupancy)."""
import json, math, sys
from datetime import date

POOL_FIXED = ('taxes', 'insurance')
UNCAPPED = ('taxes', 'insurance', 'utilities')
REC_TYPES = ('NNN', 'Gross', 'BaseYear', 'Stop', 'Fixed')


def num(v, d=0.0):
    try:
        x = float(v)
        return x if math.isfinite(x) else d
    except (TypeError, ValueError):
        return d


def has(v):
    return v is not None and v != '' and math.isfinite(num(v, float('nan')))


def pk(a, b):
    return float(a) if has(a) else b


def pdate(v):
    if not v:
        return None
    y, m, d = map(int, str(v)[:10].split('-'))
    return date(y, m, d)


def dim(d):
    nxt = date(d.year + (d.month == 12), d.month % 12 + 1, 1)
    return (nxt - date(d.year, d.month, 1)).days


def clamp01(v):
    return max(0.0, min(1.0, float(v)))


def evaluate(s, months, gT, gO):
    cd = pdate(s['closing']); cy, cm = cd.year, cd.month
    idx = lambda d: (d.year - cy) * 12 + (d.month - cm) + 1
    n = max(1, min(15, round(num(s['holdYears']) or 10)))
    H = n * 12 + 12
    M = dict(growth=None, bump=0.03, termNew=60, termRenew=60, freeNew=3, freeRenew=0, renewPct=1, creditLoss=0, recoverable=['taxes', 'insurance', 'utilities', 'rm', 'contract'], grossUp=1, grossVar=None, cpiForecast=0.025, cpiIndex=[])
    M.update(s.get('leaseMkt') or {})
    RA = dict(renewalProbability=0, downtimeMonths=0, tiNewPerSF=0, tiRenewalPerSF=0, lcNewPct=0, lcRenewalPct=0); RA.update(s.get('rolloverAssumptions') or {})
    g_mkt = float(M['growth']) if has(M['growth']) else num(s.get('commercialRentGrowth'))
    curve = (s.get('growthCurves') or {}).get('commercial')
    cont = str(s.get('cvRentGrowthStart') or 'month1') == 'month1'
    rate = lambda k: float(curve[k - 1]) if isinstance(curve, list) and k - 1 < len(curve) and has(curve[k - 1]) else g_mkt
    def fac(Y):                                   # growth accumulated over whole years 1..Y
        f = 1.0
        for k in range(1, Y + 1):
            f *= 1 + rate(k if cont else k + 1)
        return f
    def f_raw(m):
        Y = max(1, math.ceil(m / 12))
        return fac(Y - 1) * (1 + rate(Y)) ** ((m - 12 * (Y - 1)) / 12) if cont else fac(Y - 1)
    mf = lambda m: f_raw(max(1, m)) / f_raw(1)
    cf = num(M['cpiForecast'])
    pts = []
    for x in M['cpiIndex']:
        yy, mm = str(x.get('month'))[:7].split('-')
        if num(x.get('value')) > 0:
            pts.append(((int(yy) - cy) * 12 + (int(mm) - cm) + 1, num(x['value'])))
    pts.sort()
    def cpi_at(m):
        if not pts:
            return (1 + cf) ** (m / 12)
        prior = [p for p in pts if p[0] <= m]
        return prior[-1][1] * (1 + cf) ** ((m - prior[-1][0]) / 12) if prior else pts[0][1] / (1 + cf) ** ((pts[0][0] - m) / 12)
    leases = [l for l in s['leases'] if num(l.get('sf')) > 0]
    bsf = max(num(s.get('gsf')), sum(num(l.get('sf')) for l in s['leases']))
    segs = []   # one dict per lease segment

    for ti, L in enumerate(leases):
        sf = num(L['sf']); ov = L.get('over') or {}
        p = clamp01(pk(ov.get('renewalProbability'), num(RA['renewalProbability'])))
        down = max(0, round(pk(ov.get('downtimeMonths'), num(RA['downtimeMonths']))))
        tiN, tiR = pk(ov.get('tiNewPerSF'), num(RA['tiNewPerSF'])), pk(ov.get('tiRenewalPerSF'), num(RA['tiRenewalPerSF']))
        lcN, lcR = pk(ov.get('lcNewPct'), num(RA['lcNewPct'])), pk(ov.get('lcRenewalPct'), num(RA['lcRenewalPct']))
        termN, termR = max(1, round(pk(ov.get('termNew'), M['termNew']))), max(1, round(pk(ov.get('termRenew'), M['termRenew'])))
        freeN, freeR = max(0, round(pk(ov.get('freeNew'), M['freeNew']))), max(0, round(pk(ov.get('freeRenew'), M['freeRenew'])))
        rent = num(L.get('rent')); mkt = num(L.get('mkt')) if num(L.get('mkt')) > 0 else rent
        sD, eD = pdate(L.get('start')), pdate(L.get('end'))
        rtype = L.get('recType') if L.get('recType') in REC_TYPES else 'NNN'
        rfix, rstop, cap = num(L.get('recFixed')), num(L.get('recStop')), max(0.0, num(L.get('recCap')))
        shares = {k: min(1.0, float(v)) for k, v in (L.get('recShares') or {}).items() if has(v) and float(v) > 0}
        wk = shares if shares else {k: sf / bsf for k in M['recoverable']}
        rroll = L.get('recRoll') if L.get('recRoll') in REC_TYPES else rtype
        steps = sorted([((int(str(x['month'])[:4]) - cy) * 12 + (int(str(x['month'])[5:7]) - cm) + 1, float(x['rent'])) for x in (L.get('steps') or []) if has(x.get('rent'))])

        def new_lease(a, w, kind, ti=ti, sf=sf, wk=wk, rtype=rtype, rroll=rroll, rfix=rfix, rstop=rstop, cap=cap, L=L, mkt=mkt):
            term, free = (termR, freeR) if kind == 'renew' else (termN, freeN)
            r0 = mkt * mf(a) * (num(M['renewPct']) if kind == 'renew' else 1)
            bump = num(M['bump'])
            sched = sum(r0 * (1 + bump) ** (j // 12) * sf / 12 for j in range(free, term))
            seg = dict(t=ti, kind=kind, a=a, b=a + term - 1, w=w, sf=sf, r0=r0, bump=bump, free=free, ti=(tiR if kind == 'renew' else tiN) * sf * w, lc=(lcR if kind == 'renew' else lcN) * sched * w, tiAt=a,
                       rtype=rroll, rfix=rfix, rstop=rstop, wk=wk, cap=0.0 if L.get('recRoll') else cap, anc=a, base=a, fa=1, fb=1)
            segs.append(seg)
            return seg

        def roll(m, w):
            if m > H or w <= 1e-12:
                return
            r = new_lease(m, w * p, 'renew'); roll(r['b'] + 1, w * p)
            if m + down <= H:
                q = new_lease(m + down, w * (1 - p), 'new'); roll(q['b'] + 1, w * (1 - p))

        occupied = L.get('status') != 'Vacant' and (rent > 0 or L.get('end'))
        if not occupied:
            a0 = 1 + max(0, round(pk(ov.get('vacantMonths'), down)))
            if a0 <= H:
                v = new_lease(a0, 1.0, 'new'); roll(v['b'] + 1, 1.0)
            continue
        ks = idx(sD) if sD else -9999
        E = idx(eD) if eD else H + 9999
        anchor = ks if sD else 1
        if E < 1:
            roll(1, 1.0); continue
        fb = eD.day / dim(eD) if eD else 1.0
        fa = (dim(sD) - sD.day + 1) / dim(sD) if sD and ks >= 1 else 1.0
        esc_cpi = L.get('esc') == 'cpi' and not steps
        lag = max(0, round(pk(L.get('cpiLag'), 1))); cpcap = float(L['cpiCap']) if has(L.get('cpiCap')) else None
        bump = num(L.get('bump'))
        base = max(1, idx(date(int(L['baseYear']), 1, 1)) if L.get('baseYear') else ks)
        segs.append(dict(t=ti, kind='cur', a=ks, b=E, w=1.0, sf=sf, r0=rent, bump=bump, free=0, ti=0, lc=0, tiAt=0, rtype=rtype, rfix=rfix, rstop=rstop, wk=wk, cap=cap, anc=anchor, base=base,
                         fa=fa, fb=fb, steps=steps, cpi=esc_cpi, lag=lag, cpcap=cpcap))
        roll(E + 1, 1.0)

    def cur_rent(g, m):
        if g['steps']:
            r = g['r0']
            for sm, sr in g['steps']:
                if sm <= m:
                    r = sr
            return r
        r = g['r0']
        k = 1
        while True:
            A = g['anc'] + 12 * k
            if A > m:
                break
            if A >= 2:
                inc = g['bump']
                if g['cpi']:
                    inc = max(g['bump'], cpi_at(A - g['lag']) / cpi_at(A - g['lag'] - 12) - 1)
                    if g['cpcap'] is not None:
                        inc = min(g['cpcap'], inc)
                r *= 1 + inc
            k += 1
        return r

    z = lambda: [0.0] * months
    out = dict(rent=z(), free=z(), rec=z(), occ=z(), ti=z(), lc=z())
    byT = [dict(rent=z(), free=z(), rec=z(), cost=z(), occ=z(), ti=z(), lc=z()) for _ in leases]
    frac = lambda g, m: (g['fa'] if m == g['a'] and g['kind'] == 'cur' else 1) * (g['fb'] if m == g['b'] and g['kind'] == 'cur' else 1)
    for g in segs:
        T = byT[g['t']]
        for m in range(max(g['a'], 1), min(g['b'], months) + 1):
            fr = frac(g, m)
            psf = cur_rent(g, m) if g['kind'] == 'cur' else g['r0'] * (1 + g['bump']) ** ((m - g['a']) // 12)
            r = g['sf'] * psf / 12 * g['w'] * fr; f = 0.0
            if g['kind'] != 'cur' and m - g['a'] < g['free']:
                f, r = r, 0.0
            oc = g['sf'] * g['w'] * fr
            for tgt in (out, T):
                tgt['rent'][m - 1] += r; tgt['free'][m - 1] += f; tgt['occ'][m - 1] += oc
        if 1 <= g['tiAt'] <= months:
            i = g['tiAt'] - 1
            out['ti'][i] += g['ti']; out['lc'][i] += g['lc']; T['cost'][i] += g['ti'] + g['lc']; T['ti'][i] += g['ti']; T['lc'][i] += g['lc']
    tot = sum(num(l['sf']) for l in leases) or 1.0
    out['occ'] = [v / tot for v in out['occ']]
    vv = clamp01(M['grossVar']) if has(M['grossVar']) else clamp01(num(s.get('cvOpexVariablePct')))
    gu = clamp01(M['grossUp']) if has(M['grossUp']) else 1.0
    memo = {}
    def amt(k, m):
        m = max(1, min(months, m))
        if (k, m) not in memo:
            a = num(s.get(k)) / 12 * ((1 + gT) ** (math.ceil(m / 12) - 1) if k == 'taxes' else (1 + gO) ** ((m - 1) // 12))
            if k not in POOL_FIXED:
                a *= (1 - vv) + vv * max(out['occ'][m - 1], gu)
            memo[(k, m)] = a
        return memo[(k, m)]
    def pool(g, m):
        t = c = 0.0
        for k, sh in g['wk'].items():
            a = sh * amt(k, m); t += a
            if k not in UNCAPPED:
                c += a
        return t, c
    for g in segs:
        lo, hi = max(g['a'], 1), min(g['b'], months)
        if g['rtype'] == 'Gross' or hi < lo:
            continue
        T = byT[g['t']]
        ref = max(1, g['base'] if g['rtype'] == 'BaseYear' else g['a'])
        c0 = pool(g, ref)[1] if g['cap'] > 0 else 0.0
        bp = pool(g, g['base'])[0] if g['rtype'] == 'BaseYear' else 0.0
        for m in range(lo, hi + 1):
            if g['rtype'] == 'Fixed':
                rc = g['sf'] * g['rfix'] / 12 * (1 + gO) ** ((m - 1) // 12)
            else:
                tp, cp = pool(g, m); bill = tp
                if g['cap'] > 0 and m > ref:
                    k = (m - g['anc']) // 12 - (ref - g['anc']) // 12
                    bill = tp - cp + min(cp, c0 * (1 + g['cap']) ** max(0, k))
                rc = max(0.0, bill - bp) if g['rtype'] == 'BaseYear' else max(0.0, bill - g['sf'] * g['rstop'] / 12) if g['rtype'] == 'Stop' else bill
            rc *= g['w'] * frac(g, m)
            out['rec'][m - 1] += rc; T['rec'][m - 1] += rc
    gv = clamp01(num(s.get('commercialVacancy')))
    last = 0.0; pot = []; gvac = []
    for i, o in enumerate(out['occ']):
        if o > 0:
            last = (out['rent'][i] + out['free'][i] + out['rec'][i]) / o
        pot.append(last)
        extra = gv - (1 - o)
        gvac.append(extra * last if gv > 0 and o > 0 and extra > 0 else 0.0)
    for T, L in zip(byT, leases):
        T['occ'] = [v / num(L['sf']) for v in T['occ']]
    out.update(genVac=gvac, potential=pot, creditLoss=clamp01(num(M['creditLoss'])), byT=byT)
    return out


def main():
    cases = json.load(open(sys.argv[1]))
    checks = fails = 0; findings = []; worst = 0.0
    def cmp(name, what, got, want, rel=1e-8):
        nonlocal checks, fails, worst
        checks += 1; d = abs(got - want); worst = max(worst, d / max(1.0, abs(want)))
        if d > rel * max(1.0, abs(want)):
            fails += 1; findings.append('%s: %s engine %.6f, reference %.6f' % (name, what, got, want))
    for c in cases:
        w = evaluate(c['s'], c['eng']['months'], c['gT'], c['gO']); e = c['eng']; nm = c['name']
        for k in ('rent', 'free', 'rec', 'occ', 'ti', 'lc', 'genVac', 'potential'):
            for i in range(e['months']):
                cmp(nm, '%s month %d' % (k, i + 1), e[k][i], w[k][i])
        cmp(nm, 'credit loss', e['creditLoss'], w['creditLoss'])
        for ti, (eb, wb) in enumerate(zip(e['byT'], w['byT'])):
            for k in ('rent', 'free', 'rec', 'cost', 'occ', 'ti', 'lc'):
                for i in range(e['months']):
                    cmp(nm, 'tenant %d %s month %d' % (ti + 1, k, i + 1), eb[k][i], wb[k][i])
    print('%d checks across %d lease schedules; largest relative difference %.3g' % (checks, len(cases), worst))
    seen = {}
    for f in findings:
        seen.setdefault(f.split(':')[0], []).append(f)
    for key, fs in list(seen.items())[:25]:
        print('FINDING (%d differences) %s' % (len(fs), fs[0]))
    print('PASS: engine matches the independent model' if not fails else 'FAIL: %d differences in %d schedules' % (fails, len(seen)))
    return 1 if fails else 0


if __name__ == '__main__':
    sys.exit(main())
