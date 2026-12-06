#!/usr/bin/env python3
"""Independent model of the loan at maturity and at the sale, for audit/maturity_run.js, written from the documented rules and not from the app's code.

  First loan  its schedule is audit/debt_ref.py's (independent, 93 structures); the balloon is its balance at the maturity month (or at the sale, if that comes first)
  Refinance   when the deal refinances at maturity and the maturity falls inside the hold, a new loan is sized at the maturity month on the lender NOI of that year:
              value = NOI / refinance cap rate (the exit cap when blank, 7% when both are blank); the loan is the lower of LTV x value and the DSCR capacity (NOI / minimum DSCR over 12 x the
              payment on $1 at the refinance rate and amortization), rounded down to $1,000; its origination fee is a percentage of the new loan; it pays the old balloon: the difference is
              cash to the partners (proceeds) or equity they call (shortfall); the new loan amortizes monthly from the month after maturity and its balance is repaid at the sale
  No refinance the balloon at maturity is called from the partners (balloon equity)
  Sale before maturity  the balance is repaid with a prepayment premium (none when open; a percentage when fixed or custom; the percentage for the year of the sale when stepped down; the present value of the
              coupon less the Treasury over the remaining months when yield maintenance, never less than a floor percentage; the same plus a cost percentage when defeased; nothing inside the open window before
              maturity) and an exit fee on the amount repaid
  Common      the monthly cash flow after all of it, less the closing equity in month 0; the IRR is the XIRR of those dated flows
The operating lines (NOI, reserves, asset and disposition fees, sale, capital items) are the engine's, validated by the lease, rent-roll and model.py references; the NOI at the maturity year comes from audit/model.py.

    python3 audit/maturity_ref.py maturity.json        (exit 1 on any difference)"""
import json, math, sys, os, re
from datetime import date
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import model as M
import debt_ref as D

data = json.load(open(sys.argv[1])); checks = 0; fails = []; maxrel = 0.0; notes = []


def N(s, k, d=0.0):
    v = s.get(k)
    if v in (None, ''): return d
    try: return float(v)
    except Exception: return d


def close(name, a, b, tol=1e-9, absfloor=1e-4):
    global checks, maxrel
    checks += 1
    if a is None or b is None or (isinstance(a, float) and math.isnan(a)) or (isinstance(b, float) and math.isnan(b)):
        ok = (a is None or (isinstance(a, float) and math.isnan(a))) and (b is None or (isinstance(b, float) and math.isnan(b))) or a == b
    else:
        d = abs(a - b); rel = d / max(abs(b), 1.0); ok = d <= absfloor or rel <= tol
        if ok: maxrel = max(maxrel, rel)
    if not ok: fails.append(f'{name}: app {a} vs independent {b}')


def eq(name, a, b):
    global checks
    checks += 1
    if a != b: fails.append(f'{name}: app {a!r} vs independent {b!r}')


def pmt(rate, n, pv=1.0):
    return pv / n if rate == 0 else pv * rate / (1 - (1 + rate) ** -n)


def premium(s, bal, m, maturity, coupon):
    t = str(s.get('prepayType') or ''); left = maturity - m
    if not bal > 0 or left <= 0 or not t or t == 'Open': return 0.0
    if left <= max(0, math.floor(N(s, 'prepayOpenMonths') + 0.5)): return 0.0
    yr = max(1, math.ceil(m / 12))
    if t in ('Fixed prepayment penalty', 'Custom'): return bal * max(0.0, N(s, 'prepayPct'))
    if t == 'Step-down':
        st = [float(x) for x in re.split(r'[^0-9.]+', str(s.get('prepaySteps') or '')) if x]
        p = st[yr - 1] if yr - 1 < len(st) else 0.0
        return bal * max(0.0, p / 100)
    if t in ('Yield maintenance', 'Defeasance'):
        tsy = N(s, 'prepayTreasury') if N(s, 'prepayTreasury') > 0 else (N(s, 'debtIndexRate') if N(s, 'debtIndexRate') > 0 else 0.04)
        diff = max(0.0, coupon - tsy); i = tsy / 12
        pv = (bal * diff / 12 * (1 - (1 + i) ** -left) / i if i > 0 else bal * diff / 12 * left) if diff > 0 else 0.0
        if t == 'Yield maintenance': return max(pv, bal * (N(s, 'prepayPct') if N(s, 'prepayPct') > 0 else 0.01))
        return pv + bal * (N(s, 'defeaseCostPct') if N(s, 'defeaseCostPct') > 0 else 0.005)
    return 0.0


n_refi = n_bal = n_pre = 0
for d in data:
    s = d['s']; nm = d['name']; L = d['L']; rows = d['rows']; DB = d['debt']
    run = D.run({'inp': s, 'ltvValue': DB['ltvValue'], 'basis': DB['basis'], 'dscrNoi': DB['dscrNoi']})
    hold = run['rows'] and len(run['rows']); hold = D.rnd(N(s, 'holdYears') * 12); mat = run['maturity']; orig = run['rows']
    close(nm + ' first loan', DB['loan'], run['loan'], 1e-12, 0.5)
    eq(nm + ' maturity month', L['maturity'], mat); eq(nm + ' sale before maturity flag', bool(L['preExit']), mat < hold)
    pre_exit = mat < hold; off = s.get('debtEnabled') is False
    close(nm + ' balloon', L['balloon'], run['balloon'], 1e-9, 1e-3)
    # ---- the refinance
    refi = None
    if N(s, 'refiAtMaturity') and pre_exit and not off:
        out = M.model(s, N(s, 'acqFeePct'))
        cv = M.conv(s); ycount = len(out['noiYear']); y = min(ycount - 1, max(0, math.ceil(mat / 12) - 1))
        noi = out['noiYear'][y] if s.get('lenderNoiBasis') == 'after' else out['lenderNoiYear'][y]
        cap = max(0.0001, N(s, 'refiCapRate') or N(s, 'exitCap') or 0.07); val = noi / cap
        am = max(1.0, (N(s, 'refiAmort') or 30) * 12); unit = pmt(N(s, 'refiRate') / 12, am)
        by_ltv = val * N(s, 'refiLTV'); by_dscr = (noi / N(s, 'refiDSCR')) / (unit * 12) if N(s, 'refiDSCR') > 0 and unit > 0 else math.inf
        rl = max(0.0, math.floor(min(by_ltv, by_dscr) / 1000) * 1000); fee = rl * N(s, 'refiOrigFee')
        refi = dict(loan=rl, fee=fee, pmt=pmt(N(s, 'refiRate') / 12, am, rl), value=val, noi=noi, cap=cap, byLTV=by_ltv, byDSCR=by_dscr, binding='DSCR' if (math.isfinite(by_dscr) and math.floor(by_dscr / 1000) * 1000 == rl) else 'LTV')
        n_refi += 1
        R = L['refi']; eq(nm + ' refinance present', R is not None, True)
        if R:
            close(nm + ' refinance NOI', R['noi'], noi, 1e-9, 1e-3); close(nm + ' refinance value', R['value'], val, 1e-9, 1e-2); close(nm + ' refinance LTV cap', R['byLTV'], by_ltv, 1e-9, 1e-2)
            if math.isfinite(by_dscr): close(nm + ' refinance DSCR cap', R['byDSCR'], by_dscr, 1e-9, 1e-2)
            close(nm + ' refinance loan', R['loan'], rl, 1e-12, 0.5); close(nm + ' refinance fee', R['fee'], fee, 1e-9, 1e-3); close(nm + ' refinance payment', R['pmt'], refi['pmt'], 1e-9, 1e-6)
            eq(nm + ' refinance binding test', R['binding'], refi['binding'])
    else:
        eq(nm + ' no refinance', L['refi'], None)
    # ---- the refinance schedule and the flows
    refi_rows = {}; rb = refi['loan'] if refi else 0.0
    if refi:
        for m in range(mat + 1, hold + 1):
            beg = rb; it = rb * N(s, 'refiRate') / 12; pr = max(0.0, min(rb, refi['pmt'] - it)); pay = min(refi['pmt'], it + pr); rb = max(0.0, rb - pr); refi_rows[m] = dict(payment=pay, interest=it, principal=pr, balance=rb)
        eq(nm + ' refinance schedule length', len(L['refiMonths']), len(refi_rows))
        for x in L['refiMonths']:
            e = refi_rows[x['m']]
            for k in ('payment', 'interest', 'principal', 'balance'): close(f'{nm} refinance month {x["m"]} {k}', x[k], e[k], 1e-9, 1e-4)
    payoff_sale = 0.0 if off else (((rb if refi_rows else refi['loan']) if refi else 0.0) if (refi and hold > mat) else (orig[hold - 1]['balance'] if not pre_exit else 0.0))
    close(nm + ' payoff at the sale', L['payoffAtSale'], payoff_sale, 1e-9, 1e-3)
    ds = []; refi_p = []; refi_s = []; bal_eq = []; costs = [0.0] * hold
    for m in range(1, hold + 1):
        if m <= mat or not refi: pay = orig[m - 1]['payment'] if m <= len(orig) else 0.0
        else: pay = refi_rows[m]['payment']
        ds.append(0.0 if off else pay)
        refi_p.append(max(0.0, refi['loan'] - run['balloon'] - refi['fee']) if (refi and m == mat) else 0.0)
        refi_s.append(max(0.0, run['balloon'] + refi['fee'] - refi['loan']) if (refi and m == mat) else 0.0)
        bal_eq.append(run['balloon'] if (pre_exit and not refi and m == mat and not off and run['loan'] > 0) else 0.0)
    for (k, mm), v in run['costs'].items():
        if 1 <= mm <= hold: costs[mm - 1] += v
    if not pre_exit and not off and payoff_sale > 0:
        cpn = orig[hold - 1]['rate']; prem = premium(s, payoff_sale, hold, mat, cpn)
        if prem > 0: costs[hold - 1] += prem; n_pre += 1
    if pre_exit and refi: costs[mat - 1] += refi['fee'] * 0.0
    for m in range(1, hold + 1):
        r = rows[m - 1]
        close(f'{nm} month {m} debt service', r['ds'], ds[m - 1], 1e-9, 1e-3); close(f'{nm} month {m} refinance proceeds', r['refi'], refi_p[m - 1], 1e-9, 1e-3)
        close(f'{nm} month {m} refinance shortfall', r['refiEq'], refi_s[m - 1], 1e-9, 1e-3); close(f'{nm} month {m} balloon equity', r['balloonEq'], bal_eq[m - 1], 1e-9, 1e-3)
        close(f'{nm} month {m} payoff', r['payoff'], payoff_sale if m == hold else 0.0, 1e-9, 1e-3)
        close(f'{nm} month {m} loan costs', r['loanCost'], costs[m - 1], 1e-9, 1e-3)
    # ---- the common equity's cash flow and returns
    eqdraw = DB['equity'] + N(s, 'rateCapCost'); xv = [-eqdraw]; contrib = dist = 0.0
    for m in range(1, hold + 1):
        r = rows[m - 1]
        other = r['noi'] - r['reserve'] - ds[m - 1] - r['assetFee'] + r['sale'] - r['dispoFee'] - (payoff_sale if m == hold else 0.0) + refi_p[m - 1] - refi_s[m - 1] - bal_eq[m - 1] - r['capex'] - costs[m - 1]
        draw = eqdraw if m == 1 else 0.0
        close(f'{nm} month {m} common cash flow', r['cf'], other - draw, 1e-9, 1e-3); xv.append(other); contrib += draw + max(0.0, -other); dist += max(0.0, other)
    close(nm + ' contributed equity', d['contrib'], contrib, 1e-9, 1e-3); close(nm + ' distributions', d['dist'], dist, 1e-9, 1e-3)
    irr = M.xirr(xv, [date.fromisoformat(x) for x in d['xd']]); close(nm + ' common IRR', d['irr'], irr, 1e-6, 1e-7)
notes.append(f'{n_refi} deals refinance at maturity; {n_pre} deals pay a prepayment premium at the sale')
print(f'{len(data)} deals, {checks:,} checks')
for n in notes: print('NOTE ' + n)
if fails:
    print(f'FAIL: {len(fails)} differences'); [print('  ' + f) for f in fails[:60]]; sys.exit(1)
print(f'PASS: {checks:,} checks, no differences; largest relative difference {maxrel:.1e}')
