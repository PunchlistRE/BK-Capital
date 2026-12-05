#!/usr/bin/env python3
"""Independent check of the Deal Optimizer (src/216) against audit/model.py, an independent model of the acquisition engine written from the documented conventions.

    node audit/optimizer_run.js index.html opt.json && python3 audit/optimizer_ref.py opt.json

For flat-rent acquisitions with fixed-rate amortizing debt (the case model.py covers) it recomputes, for the baseline and for every lever the page lists (price 5% / 10% lower, rents 3% / 5% higher,
operating expenses 5% / 10% lower, hold 2 years shorter / longer, exit cap 0.25% lower / higher), the levered IRR, equity multiple, year-1 cash-on-cash and lender DSCR, and compares them to
  (1) the engine's own figures for the same scratch run, at full precision, and
  (2) what the Deal Optimizer page shows, to the precision it shows them (two decimals of a percent, two of a multiple, whole dollars),
and recomputes the three "to reach the target IRR on its own" solves (bisection on the price, a rent factor and the exit cap, the same brackets as the page) and the hurdle chips (MEETS / n SHORT).
Definitions used: cash-on-cash = the first twelve months' levered cash flow / equity at closing; DSCR = year-1 NOI before reserves / the first month's payment x 12; NPV = the dated levered flows
discounted at the hurdle rate."""
import json, math, os, re, sys
from datetime import date

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from model import model  # noqa: E402


def num(x, d=0.0):
    try:
        v = float(x)
        return v if math.isfinite(v) else d
    except (TypeError, ValueError):
        return d


def measures(s):
    fee = num(s.get('acqFeePct')) if s.get('acqFeePct') not in (None, '') else num(s.get('acquisitionFeePct'))
    m = model(s, fee)
    eq = m['equity']
    y1 = sum(m['levCF'][:12])
    noi_before = m['stmtNOI'] + num(s.get('reserves'))
    out = dict(irr=m['levIRR'], em=m['levMOIC'], coc=y1 / eq if eq > 0 else None, dscr=noi_before / (m['monthlyPmt'] * 12) if m['monthlyPmt'] else None, loan=m['loan'], equity=eq, noi=noi_before, price=num(s['purchasePrice']))
    disc = num(s.get('hurdleNPVRate'))
    if disc > 0:
        vals = [-eq] + m['levCF']; dts = m['levDates']; t0 = dts[0]
        out['npv'] = sum(v / (1 + disc) ** ((d - t0).days / 365.25) for v, d in zip(vals, dts))        # the page's day count: 365.25-day years
        out['npv365'] = sum(v / (1 + disc) ** ((d - t0).days / 365.0) for v, d in zip(vals, dts))      # the IRR's day count, for comparison
    return out


HURDLES = [('irr', 'reverseSolveTargetIRR'), ('em', 'hurdleEM'), ('coc', 'hurdleCoC'), ('dscr', 'hurdleDSCR'), ('npv', 'hurdleNPVRate')]


def unmet(s, m):
    out = []
    for k, f in HURDLES:
        t = num(s.get(f))
        if not t > 0: continue
        if k == 'npv': ok = m.get('npv') is not None and m['npv'] >= 0
        else: ok = m.get(k) is not None and math.isfinite(m[k]) and m[k] >= t - 1e-9
        if not ok: out.append(k)
    return out


def solve(mk, lo, hi, target, s):
    def f(x):
        try:
            v = model_irr(mk(x))
        except Exception:
            return float('nan')
        return v - target if v is not None and math.isfinite(v) else float('nan')
    a, b = f(lo), f(hi)
    if not (math.isfinite(a) and math.isfinite(b)) or a * b > 0:
        return None
    for _ in range(60):
        mid = (lo + hi) / 2; v = f(mid)
        if not math.isfinite(v): return None
        if a * v <= 0: hi, b = mid, v
        else: lo, a = mid, v
    return (lo + hi) / 2


def model_irr(s):
    fee = num(s.get('acqFeePct')) if s.get('acqFeePct') not in (None, '') else num(s.get('acquisitionFeePct'))
    return model(s, fee)['levIRR']


def shown(txt):
    """a displayed number and the half-unit of its last digit"""
    t = txt.replace(',', '').replace('$', '').replace('(', '-').replace(')', '')
    mm = re.search(r'-?\d+(?:\.(\d+))?', t)
    if not mm: return None, None
    d = len(mm.group(1) or '')
    return float(mm.group(0)), 0.5 * 10 ** -d


def main():
    deals = json.load(open(sys.argv[1]))
    checks = fails = 0; findings = []
    def ok(name, what, cond, detail=''):
        nonlocal checks, fails
        checks += 1
        if not cond:
            fails += 1; findings.append('%s: %s %s' % (name, what, detail))
    def near(name, what, got, want, tol):
        ok(name, what, got is not None and want is not None and abs(got - want) <= tol, 'engine/page %s, reference %s' % (got, want))
    npv_gap = []; skipped = []
    for d in deals:
        nm = d['name']; ref = [measures(r['s']) for r in d['runs']]
        # 1. the engine's scratch runs against the independent model, full precision
        for r, m in zip(d['runs'], ref):
            tag = '%s / %s' % (nm, r['label'])
            beyond = num(r['s'].get('holdYears')) > num(r['s'].get('debtTerm')) > 0      # the loan matures inside the hold: the engine repays the balloon from equity, which model.py does not model
            if beyond: skipped.append(tag)
            else: near(tag, 'levered IRR', r['irr'], m['irr'], 1e-7); near(tag, 'equity multiple', r['em'], m['em'], 1e-7 * max(1, m['em']))
            near(tag, 'lender DSCR', r['dscr'], m['dscr'], 1e-7); near(tag, 'loan', r['loan'], m['loan'], 0.5)
        # 2. the page: baseline
        P = d['page']; base = {r[0]: r[1] for r in P['base']}; b0 = ref[0]; s0 = d['state']
        v, h = shown(base['Purchase price']); near(nm, 'page price', v, b0['price'], h + 1e-9)
        v, h = shown(base['Net operating income, year 1']); near(nm, 'page NOI', v, b0['noi'], h + 1e-6)
        v, h = shown(base['Going-in cap rate']); near(nm, 'page going-in cap rate', v / 100, b0['noi'] / b0['price'], h / 100 + 1e-9)
        v, h = shown(base['Equity at closing']); near(nm, 'page equity', v, b0['equity'], h + 1e-6)
        v, h = shown(base['Levered IRR']); near(nm, 'page IRR', v / 100, b0['irr'], h / 100 + 1e-9)
        v, h = shown(base['Equity multiple']); near(nm, 'page multiple', v, b0['em'], h + 1e-9)
        v, h = shown(base['Year-1 cash-on-cash']); near(nm, 'page cash-on-cash', v / 100, b0['coc'], h / 100 + 1e-9)
        v, h = shown(base['Lender DSCR, year 1']); near(nm, 'page DSCR', v, b0['dscr'], h + 1e-9)
        loan = re.search(r'\$([\d,]+) \(', base['Financing']); near(nm, 'page loan', float(loan.group(1).replace(',', '')), b0['loan'], 0.5)
        # 3. the page: each lever
        ok(nm, 'lever rows', len(P['lev']) == len(d['runs']) - 1, '%d rows for %d levers' % (len(P['lev']), len(d['runs']) - 1))
        for row, r, m in zip(P['lev'], d['runs'][1:], ref[1:]):
            tag = '%s / %s' % (nm, r['label'])
            beyond = tag in skipped
            if not beyond:
                v, h = shown(row[1].split(' ')[0]); near(tag, 'page IRR', v / 100, m['irr'], h / 100 + 1e-9)
                v, h = shown(row[2]); near(tag, 'page multiple', v, m['em'], h + 1e-9)
            v, h = shown(row[3]); near(tag, 'page cash-on-cash', v / 100, m['coc'], h / 100 + 1e-9)
            v, h = shown(row[4]); near(tag, 'page DSCR', v, m['dscr'], h + 1e-9)
            u = unmet(r['s'], m); want = 'MEETS ALL' if not u else '%d SHORT' % len(u)
            if not beyond and any(num(s0.get(f)) > 0 for _, f in HURDLES): ok(tag, 'hurdle chip', row[5] == want, 'page %r, reference %r' % (row[5], want))
        # 4. hurdle chips and NPV on the baseline
        for row in P['hurdles']:
            key = [k for k, lab in zip(('irr', 'em', 'coc', 'dscr', 'npv'), ('Levered IRR', 'Equity multiple', 'Year-1 cash-on-cash', 'Lender DSCR', 'NPV')) if row[0].startswith(lab)]
            if not key: continue
            k = key[0]; set_ = num(s0.get(dict(HURDLES)[k])) > 0
            if not set_: continue
            meets = k not in unmet(s0, b0); ok(nm, 'baseline chip ' + k, row[3].startswith('MEETS') == meets, 'page %r, reference meets=%s' % (row[3], meets))
            if k == 'npv':
                v, h = shown(row[3].split('NPV')[1]); near(nm, 'page NPV', v, b0['npv'], h + 1e-6); npv_gap.append(abs(b0['npv'] - b0['npv365']))
        # 5. the three solves
        t = num(s0.get('reverseSolveTargetIRR'))
        if t > 0:
            Pp, X = num(s0['purchasePrice']), num(s0['exitCap']); note = P['note']
            sp = solve(lambda x: dict(s0, purchasePrice=x), Pp * 0.5, Pp * 1.3, t, s0)
            mt = re.search(r'Purchase price (.*?) (?:·|Each)', note)
            if sp is None: ok(nm, 'price solve', mt and 'not within' in mt.group(1), 'page %r, reference none' % (mt and mt.group(1)))
            else:
                v, h = shown(mt.group(1)) if mt and 'not within' not in mt.group(1) else (None, None); near(nm, 'price solve', v, sp, 1.0)
            sr = solve(lambda x: dict(s0, avgRent=num(s0['avgRent']) * x, commercialRent=num(s0.get('commercialRent')) * x), 0.7, 1.5, t, s0)
            mt = re.search(r'Rental income (.*?) (?:·|Each)', note)
            if sr is None: ok(nm, 'rent solve', mt and 'not within' in mt.group(1), 'page %r, reference none' % (mt and mt.group(1)))
            else:
                v, h = shown(mt.group(1).split('rents')[1]) if mt and 'not within' not in mt.group(1) else (None, None)
                sign = -1 if mt and 'lower' in mt.group(1) else 1; near(nm, 'rent solve', None if v is None else sign * abs(v) / 100, sr - 1, 0.0006)
            if X > 0:
                sx = solve(lambda x: dict(s0, exitCap=x), max(0.02, X - 0.03), X + 0.03, t, s0)
                mt = re.search(r'Exit cap rate (.*?)(?: ·|\. Each)', note)
                if sx is None: ok(nm, 'exit cap solve', mt and 'not within' in mt.group(1), 'page %r, reference none' % (mt and mt.group(1)))
                else:
                    v, h = shown(mt.group(1).split(' ')[0]) if mt and 'not within' not in mt.group(1) else (None, None); near(nm, 'exit cap solve', None if v is None else v / 100, sx, 0.00006)
    print('%d checks across %d deals' % (checks, len(deals)))
    if skipped: print('NOTE: %d lever runs extend the hold past the loan maturity; their IRR, multiple and chip are not compared (the independent model has the loan run the whole hold)' % len(skipped))
    if npv_gap: print('NOTE: the page discounts NPV on 365.25-day years, the IRR on 365; the two NPVs differ by up to $%.0f on these deals' % max(npv_gap))
    seen = {}
    for f in findings: seen.setdefault(f.split(':')[0].split(' / ')[0], []).append(f)
    for key, fs in list(seen.items())[:25]: print('FINDING (%d differences) %s' % (len(fs), fs[0]))
    print('PASS: the Deal Optimizer matches the independent model' if not fails else 'FAIL: %d differences in %d deals' % (fails, len(seen)))
    return 1 if fails else 0


if __name__ == '__main__':
    sys.exit(main())
