#!/usr/bin/env python3
"""Independent model of Hold & Disposition (src/218), rebuilt from the page's documented rules and the deal inputs alone. The year-1 operating statement it starts from is itself recomputed
here (audit/rentroll_ref.py year1), not read from the engine.

    node audit/hold_run.js index.html hold.json && python3 audit/hold_ref.py hold.json

The rules (header of src/218 and the page notes):
  sell now   value (entered, else year-1 NOI / the market cap rate) less the cost of sale, the existing loan's payoff (balance + prepayment penalty) and the estimated tax on the sale.
  hold       year by year: income grown at the rent growth and expenses at the expense growth (blank = the rent growth), less replacement reserves (grown with expenses), debt service on the existing loan,
             and dated capital; the loan balance is repaid by the owner at its maturity when that falls inside the hold. At the end: a sale at the exit cap on the next year's NOI, less cost of sale, the
             loan balance and the tax.
  loan       Level payment over the remaining amortization (interest only when none is entered), set from the opening balance; the last payment never exceeds what is owed.
  compare    IRR of the cash given up by not selling today (the net proceeds today) against each year's cash flow and the sale; NPV at the discount rate (entered, else the target IRR, else 8%);
             HOLD when the IRR clears the discount rate; the IRR of selling in each year; the exit cap at which the hold IRR equals the discount rate; a sensitivity grid.
  tax        Only with a cost basis: gain = price - costs - (basis - accumulated depreciation, grown by the annual depreciation); the part up to the accumulated depreciation at the recapture
             rate (25% blank), the rest at the capital gains rate (20% blank); none when there is no gain."""
import json, math, os, sys
from datetime import date

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rentroll_ref import year1  # noqa: E402


def n(x):
    if x is None or x == '':
        return None
    try:
        v = float(x)
    except (TypeError, ValueError):
        return None
    return v if math.isfinite(v) else None


def pos(x):
    v = n(x)
    return v if v is not None and v > 0 else None


def parse_date(t):
    t = str(t or '').strip()
    if '-' in t[:5]:
        y, m, d = t[:10].split('-'); return date(int(y), int(m), int(d))
    m, d, y = t.split('/'); y = int(y); y += 2000 if y < 100 else 0
    return date(y, int(m), int(d))


def months_to(txt, start):
    t = str(txt or '').strip()
    if not t:
        return None
    if '-' in t[:5]:
        y, mo = int(t[:4]), int(t[5:7])
    else:
        mo, _, y = t.split('/'); mo, y = int(mo), int(y); y += 2000 if y < 100 else 0
    return (y - start.year) * 12 + (mo - start.month)


def irr(cf):
    f = lambda r: sum(v / (1 + r) ** t for t, v in enumerate(cf))
    lo, hi = -0.99, 5.0
    a, b = f(lo), f(hi)
    if not (math.isfinite(a) and math.isfinite(b)) or a * b > 0:
        return None
    for _ in range(200):
        m = (lo + hi) / 2; v = f(m)
        if a * v <= 0: hi, b = m, v
        else: lo, a = m, v
    return (lo + hi) / 2


def sale_tax(s, price, costs, years):
    basis = pos(s.get('holdTaxBasis'))
    if not basis:
        return None
    acc = max(0.0, n(s.get('holdAccumDep')) or 0.0) + max(0.0, n(s.get('holdAnnualDep')) or 0.0) * years
    gain = price - costs - (basis - acc)
    if gain <= 0:
        return 0.0
    rr = n(s.get('depRecaptureRate')); rr = 0.25 if rr is None else rr
    cg = n(s.get('capGainsRate')); cg = 0.20 if cg is None else cg
    rec = min(gain, acc)
    return rec * rr + (gain - rec) * cg


def hold(s, over=None):
    s = dict(s); s.update(over or {})
    y = year1(s)
    N = max(1, round(n(s.get('holdYears')) or 5))
    g = n(s.get('rentGrowth')) or 0.0
    og = n(s.get('opexGrowth')); og = g if og is None else og
    egi1, opex1, noi1 = y['egi'], y['total'], y['noi']
    res1 = noi1 - y['after']
    cap, cv = pos(s.get('valCapRate')), pos(s.get('currentValue'))
    value = cv or (noi1 / cap if cap and noi1 > 0 else None)
    exit_cap = pos(s.get('exitCap')); cost = n(s.get('saleCostPct'))
    disc = pos(s.get('holdDiscRate')) or pos(s.get('reverseSolveTargetIRR')) or 0.08
    bal0 = n(s.get('exLoanBalance')); rate = pos(s.get('exLoanRate')) or 0.0; am = n(s.get('exLoanAmort')); prepay = n(s.get('exPrepay')) or 0.0
    missing = []
    if not noi1 > 0: missing.append('noi')
    if not value: missing.append('value')
    if bal0 is None: missing.append('balance')
    if not exit_cap: missing.append('exit')
    if cost is None: missing.append('cost')
    start = parse_date(s.get('valDate') or s.get('closing'))
    mat = months_to(s.get('exLoanMaturity'), start)
    yrs = []
    for k in range(1, N + 2):
        e = egi1 * (1 + g) ** (k - 1); x = opex1 * (1 + og) ** (k - 1)
        yrs.append(dict(egi=e, opex=x, noi=e - x, reserves=res1 * (1 + og) ** (k - 1)))
    # dated capital, counted from the analysis date
    cl = parse_date(s.get('valDate') or s.get('closing'))
    cx = [0.0] * (N * 12)
    for l in s.get('capex') or []:
        try:
            yy, mm = str(l['month'])[:7].split('-'); kk = (int(yy) - cl.year) * 12 + (int(mm) - cl.month) + 1
        except Exception:
            continue
        if 1 <= kk <= N * 12: cx[kk - 1] += n(l['amount']) or 0.0
    for k, r in enumerate(yrs):
        r['capex'] = sum(cx[k * 12:(k + 1) * 12]) if k < N else 0.0
        r['ds'] = r['interest'] = r['balloon'] = 0.0
    bal = bal0 or 0.0
    i = rate / 12; mp = ((i / (1 - (1 + i) ** -round(am * 12))) if i else 1 / round(am * 12)) * bal if am and am > 0 else 0.0
    bal_at = [bal]
    for m in range(1, N * 12 + 1):
        yi = math.ceil(m / 12) - 1; it = bal * rate / 12; ds = prin = ball = 0.0
        if bal > 0:
            if am and am > 0:
                ds = min(mp, bal + it); prin = ds - it
            else:
                ds = it
            bal -= prin
            if mat is not None and m == mat:
                ball = bal; bal = 0.0
        yrs[yi]['ds'] += ds; yrs[yi]['interest'] += it; yrs[yi]['balloon'] += ball
        if m % 12 == 0: bal_at.append(bal)
    for r in yrs:
        r['cf'] = r['noi'] - r['reserves'] - r['ds'] - r['capex'] - r['balloon']
    out = dict(missing=missing, yrs=yrs, value=value, disc=disc, N=N, mat=mat)
    now = None
    if value and bal0 is not None and cost is not None:
        t0 = sale_tax(s, value, value * cost, 0)
        now = dict(price=value, costs=value * cost, payoff=(bal0 or 0) + prepay, tax=t0)
        now['net'] = now['price'] - now['costs'] - now['payoff'] - (t0 or 0)
    out['now'] = now
    out['ok'] = not missing and now is not None
    if not out['ok']:
        return out
    def case(k, xc):
        price = yrs[k]['noi'] / xc; costs = price * cost; payoff = bal_at[k] if k < len(bal_at) else 0.0; tax = sale_tax(s, price, costs, k)
        net = price - costs - payoff - (tax or 0)
        flows = [-now['net']] + [r['cf'] + (net if j == k - 1 else 0) for j, r in enumerate(yrs[:k])]
        inflow = sum(r['cf'] for r in yrs[:k]) + net
        return dict(irr=irr(flows), npv=sum(v / (1 + disc) ** t for t, v in enumerate(flows)), multiple=inflow / now['net'] if now['net'] > 0 else None, profit=inflow - now['net'], flows=flows,
                    exit=dict(price=price, costs=costs, payoff=payoff, tax=tax, net=net))
    out['hold'] = case(N, exit_cap); out['byYear'] = [case(k, exit_cap) for k in range(1, N + 1)]
    out['call'] = None if out['hold']['irr'] is None else ('HOLD' if out['hold']['irr'] >= disc else 'SELL')
    def f(xc):
        h = case(N, xc)['irr']
        return float('nan') if h is None else h - disc
    lo, hi = 0.02, 0.2; fa, fb = f(lo), f(hi)
    if math.isfinite(fa) and math.isfinite(fb) and fa * fb < 0:
        for _ in range(60):
            mid = (lo + hi) / 2; fm = f(mid)
            if fa * fm <= 0: hi, fb = mid, fm
            else: lo, fa = mid, fm
        out['breakEven'] = (lo + hi) / 2
    else:
        out['breakEven'] = None
    if not (over and over.get('_sens')):
        caps = [exit_cap + d for d in (-0.005, -0.0025, 0, 0.0025, 0.005)]; gr = [g + d for d in (-0.01, 0, 0.01)]
        out['caps'], out['growth'] = caps, gr
        out['grid'] = [[(lambda h: h['hold']['irr'] if h['ok'] else None)(hold(s, dict(rentGrowth=gg, exitCap=xc, _sens=1))) for xc in caps] for gg in gr]
    return out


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
            fails += 1; findings.append('%s: %s engine %.8f, reference %.8f' % (name, what, got, want))
    for c in cases:
        e = c['eng']; nm = c['name']; w = hold(e['state'])
        cmp(nm, 'complete', int(e['ok']), int(w['ok'])); cmp(nm, 'inputs missing', len(e['missing']), len(w['missing']))
        cmp(nm, 'value', e['value'], w['value']); cmp(nm, 'discount rate', e['disc'], w['disc']); cmp(nm, 'maturity month', e['maturityMonth'], w['mat'])
        for k, (er, wr) in enumerate(zip(e['yrs'], w['yrs'])):
            # the extra year after the hold exists only to price the sale (no loan, capital or cash flow is carried in it)
            n_cols = 4 if k >= e['N'] else 9
            for lab, a, b in list(zip(('egi', 'opex', 'noi', 'reserves', 'capital', 'debt service', 'interest', 'balloon', 'cash flow'), er, (wr['egi'], wr['opex'], wr['noi'], wr['reserves'], wr['capex'], wr['ds'], wr['interest'], wr['balloon'], wr['cf'])))[:n_cols]:
                cmp(nm, '%s year %d' % (lab, k + 1), a, b)
        if not w['ok']:
            continue
        for lab in ('price', 'costs', 'payoff', 'tax', 'net'):
            cmp(nm, 'sell now %s' % lab, e['now'][lab], w['now'][lab])
        def cc(tag, ce, cw):
            for lab in ('irr', 'npv', 'multiple', 'profit'):
                cmp(nm, '%s %s' % (tag, lab), ce[lab], cw[lab], 1e-9)
            for lab in ('price', 'costs', 'payoff', 'tax', 'net'):
                cmp(nm, '%s exit %s' % (tag, lab), ce['exit'][lab], cw['exit'][lab])
            for j, (a, b) in enumerate(zip(ce['flows'], cw['flows'])):
                cmp(nm, '%s flow %d' % (tag, j), a, b)
        cc('hold', e['hold'], w['hold'])
        for k, (a, b) in enumerate(zip(e['byYear'], w['byYear'])):
            cc('sell in year %d' % (k + 1), a, b)
        checks += 1
        if e['call'] != w['call']:
            fails += 1; findings.append('%s: call engine %s, reference %s' % (nm, e['call'], w['call']))
        cmp(nm, 'break-even exit cap', e['breakEvenCap'], w['breakEven'], 1e-9)
        for a_row, b_row in zip(e['grid'], w['grid']):
            for a, b in zip(a_row, b_row):
                cmp(nm, 'sensitivity IRR', a, b, 1e-9)
        checks += 1
        if not all(e['checks']):
            fails += 1; findings.append('%s: one of the engine\'s own built-in checks is false' % nm)
    print('%d checks across %d hold analyses (%d complete); largest relative difference %.3g' % (checks, len(cases), sum(1 for c in cases if c['eng']['ok']), worst))
    seen = {}
    for f in findings:
        seen.setdefault(f.split(':')[0], []).append(f)
    for key, fs in list(seen.items())[:25]:
        print('FINDING (%d differences) %s' % (len(fs), fs[0]))
    print('PASS: engine matches the independent model' if not fails else 'FAIL: %d differences in %d analyses' % (fails, len(seen)))
    return 1 if fails else 0


if __name__ == '__main__':
    sys.exit(main())
