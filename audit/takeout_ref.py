#!/usr/bin/env python3
"""Independent model of the development takeout, for audit/takeout_run.js, written from the documented rules (Excel Debt!C43:C45 as cited in the code's comments, the V30.2 no-takeout rule) and not from the app's code.

  Sizing     the permanent loan is the lowest of: LTV x (forward NOI / exit cap, 6% when the exit cap is blank), the DSCR capacity (forward NOI / minimum DSCR over 12, as the present value of a level
             monthly payment at the permanent rate and amortization), and NOI / minimum debt yield; rounded down to $1,000; the binding test is DSCR, then Debt Yield, else LTV
  Takeout    the fee is a percentage of the permanent loan; it repays the construction facility's balance at stabilization: the surplus is cash to the partners (proceeds), the deficit is equity they call
  Schedule   from the stabilization month to the sale: no payment in the first month; interest only for the interest-only months; then the level payment (the last one capped at balance plus interest)
  No takeout the facility stays outstanding after stabilization, interest only at the construction rate, repaid at the sale; no permanent loan exists
  Sale before stabilization  the construction facility itself is repaid, and the takeout is never funded
  Returns    the monthly debt service, the takeout proceeds or call in the stabilization month, and the payoff at the sale are those of the above
The forward NOI and the facility's balance at stabilization are the engine's (the first is the operating curve, the second is checked by audit/su_dev_ref.py).

    python3 audit/takeout_ref.py takeout.json        (exit 1 on any difference)"""
import json, math, sys

data = json.load(open(sys.argv[1])); checks = 0; fails = []; maxrel = 0.0; notes = []


def N(s, k, d=0.0):
    v = s.get(k)
    if v in (None, ''): return d
    try: return float(v)
    except Exception: return d


def close(name, a, b, tol=1e-9, absfloor=1e-4):
    global checks, maxrel
    checks += 1
    if a is None or b is None: ok = a == b
    else:
        dd = abs(a - b); rel = dd / max(abs(b), 1.0); ok = dd <= absfloor or rel <= tol
        if ok: maxrel = max(maxrel, rel)
    if not ok: fails.append(f'{name}: app {a} vs independent {b}')


def eq(name, a, b):
    global checks
    checks += 1
    if a != b: fails.append(f'{name}: app {a!r} vs independent {b!r}')


def jsround(x): return math.floor(x + 0.5)


def pmt(r, n, pv):
    return pv / n if r == 0 else pv * r / (1 - (1 + r) ** -n)


n_take = n_none = n_pre = 0
for d in data:
    nm = d['name']
    if 'error' in d: fails.append(f'{nm}: the page failed: {d["error"]}'); continue
    s = d['s']; X = d['x']; stab = X['stab']; hold = X['hold']; noi = max(0.0, X['noi'])
    ex = N(s, 'exitCap') if N(s, 'exitCap') else 0.06
    stab_val = max(0.0, noi / max(0.0001, ex)); ltv_cap = max(0.0, stab_val * N(s, 'permLTV'))
    r = N(s, 'permRate') / 12; n = max(1, jsround(N(s, 'permAmort') * 12)); io = max(0, jsround(N(s, 'permIO') * 12))
    dscr_cap = noi / N(s, 'permDSCR') / 12 if N(s, 'permDSCR') > 0 else 1e99
    dscr_loan = dscr_cap * (1 - (1 + r) ** -n) / r if r > 0 else dscr_cap * n
    dy_loan = noi / N(s, 'permDebtYield') if N(s, 'permDebtYield') > 0 else 1e99
    raw = max(0.0, min(ltv_cap, dscr_loan, dy_loan)); loan = math.floor(raw / 1000) * 1000
    binding = 'DSCR' if raw == dscr_loan else ('Debt Yield' if raw == dy_loan else 'LTV')
    fee = loan * N(s, 'permOrigFee'); ends = d['monthEnds']; con_payoff = (ends[stab - 1] if 1 <= stab <= len(ends) else (ends[-1] if ends else 0.0)) or 0.0
    proceeds = max(0.0, loan - con_payoff - fee); shortfall = max(0.0, con_payoff + fee - loan)
    take = bool(N(s, 'refiAtStab')); in_hold = take and stab <= hold
    close(nm + ' stabilized value', X['stabVal'], stab_val, 1e-9, 0.01)
    if not take and N(s, 'commit') >= 0 and X['commit'] > 0:
        n_none += 1
        eq(nm + ' no takeout: binding label', X['bindingTest'], 'No takeout'); close(nm + ' no takeout: permanent loan', X['permLoan'], 0.0)
        eq(nm + ' no takeout: held to the sale', bool(X['conHeldToSale']), True); close(nm + ' no takeout: balance held', X['conHeldBalance'], con_payoff, 1e-9, 0.01)
        close(nm + ' no takeout: interest paid currently', X['conIOPayment'], con_payoff * max(0.0, N(s, 'conRate')) / 12, 1e-9, 0.01)
        close(nm + ' no takeout: equity', X['devEquity'], max(0.0, X['equityTotal']), 1e-9, 0.01); eq(nm + ' no takeout: not in the hold', bool(X['takeoutInHold']), False)
        sched = []
    else:
        n_take += 1
        close(nm + ' LTV cap', X['ltvCap'], ltv_cap, 1e-9, 0.01); close(nm + ' DSCR loan', X['dscrLoan'], dscr_loan, 1e-9, 0.01)
        if dy_loan < 1e98: close(nm + ' debt yield loan', X['dyLoan'], dy_loan, 1e-9, 0.01)
        close(nm + ' permanent loan', X['permLoan'], loan, 1e-12, 0.5); eq(nm + ' binding test', X['bindingTest'], binding); close(nm + ' fee', X['permFee'], fee, 1e-9, 1e-3)
        close(nm + ' construction payoff', X['conPayoff'], con_payoff, 1e-9, 0.01); close(nm + ' proceeds', X['refiProceeds'], proceeds, 1e-9, 0.01); close(nm + ' shortfall', X['refiShortfall'], shortfall, 1e-9, 0.01)
        close(nm + ' payment', X['permPmt'], pmt(r, n, loan), 1e-9, 1e-6)
        bal = loan; sched = []; p = pmt(r, n, loan); start = max(1, stab); end = max(start, hold)
        for mo in range(start, end + 1):
            interest = bal * r; principal = 0.0; payment = 0.0
            if mo > start:
                if mo - start <= io: payment = interest
                else: payment = min(bal + interest, p); principal = max(0.0, payment - interest); bal = max(0.0, bal - principal)
            sched.append(dict(mo=mo, interest=interest, principal=principal, payment=payment, end=bal))
        eq(nm + ' schedule length', len(d['sched']), len(sched))
        for a, b in zip(d['sched'], sched):
            for k in ('interest', 'principal', 'payment', 'end'): close(f'{nm} permanent schedule month {a["mo"]} {k}', a[k], b[k], 1e-9, 1e-4)
        close(nm + ' balance at the sale', X['permDebtAtSale'], bal, 1e-9, 1e-3)
        close(nm + ' equity', X['devEquity'], max(0.0, X['equityTotal'] + shortfall - proceeds), 1e-9, 0.01); eq(nm + ' takeout falls inside the hold', bool(X['takeoutInHold']), in_hold)
        close(nm + ' equity called at takeout in the funding summary', d['fs']['takeoutEquity'], shortfall if in_hold else 0.0, 1e-9, 0.01)
    # ---- the returns rows
    by = {z['mo']: z for z in sched}; held = (not take) and X['commit'] > 0; perm_bal = loan if take else 0.0; sale_before = hold < stab
    for m in range(1, hold + 1):
        row = d['rows'][m - 1]; pd = by.get(m)
        if pd: perm_bal = pd['end']
        ds = pd['payment'] if pd else 0.0
        if held and m > stab: ds += con_payoff * max(0.0, N(s, 'conRate')) / 12
        close(f'{nm} month {m} debt service', row['ds'], ds, 1e-9, 1e-3)
        close(f'{nm} month {m} takeout proceeds', row['refi'], proceeds if (m == stab and take) else 0.0, 1e-9, 1e-3)
        close(f'{nm} month {m} takeout equity', row['refiEq'], shortfall if (m == stab and take) else 0.0, 1e-9, 1e-3)
        if m == hold:
            pay = (ends[hold - 1] if sale_before else perm_bal + (con_payoff if held else 0.0))
            close(f'{nm} payoff at the sale', row['payoff'], pay, 1e-9, 1e-2)
        else: close(f'{nm} month {m} payoff', row['payoff'], 0.0)
    if sale_before: n_pre += 1
notes.append(f'{n_take} deals with a permanent loan, {n_none} held to the sale with no takeout, {n_pre} sold before stabilization')
print(f'{len(data)} development deals, {checks:,} checks')
for x in notes: print('NOTE ' + x)
if fails:
    print(f'FAIL: {len(fails)} differences'); [print('  ' + f) for f in fails[:60]]; sys.exit(1)
print(f'PASS: {checks:,} checks, no differences; largest relative difference {maxrel:.1e}')
