#!/usr/bin/env python3
"""Independent model of the acquisition-debt schedule, rebuilt from the rules documented in src/047 (header comment) and the debt-structure page, not from the engine's code.
It is given only the loan terms, the lender-test inputs the engine reads from the operating model (NOI, value, basis) and nothing the engine computed about the schedule.
Compares loan size, binding test, fees, every month's rate / interest / principal / payment / balance, the maturity, the balloon repaid at sale, and the loan costs.

    node audit/debt_run.js index.html debt.json && python3 audit/debt_ref.py debt.json

Rules, as documented:
  rate        Fixed: the fixed-rate field. Floating: the index (saved annual curve for a year when entered, otherwise today's index + drift x (year-1); held for each reset period, the
              year read at the first month of the period), bounded below by the SOFR floor and above by the purchased-cap strike, plus the spread, never below the coupon floor, never above
              the coupon cap. A floating loan with no index entered keeps the fixed rate.
  day count   Actual/360 accrues 365/360 of the quoted rate's interest; payments are set on the quoted rate. 30/360, Actual/365 and blank accrue the quoted rate.
  repayment   Interest only: never amortizes. Fully amortizing: over the loan term when one is set, else the amortization. Balloon: from month 1 over the amortization.
              Partial IO / IO-then-amortizing: acqIO years interest only, then over the amortization, or over the remaining term when ioBasis says so. Interest only years do not use up the amortization.
  maturity    the term (debtTerm, or the hold when blank) plus the extensions exercised. After maturity inside the hold the loan is repaid (no refinance in these cases): zero rows.
  costs       extension fee = pct x balance at each extension date (term, term + length, ...) that falls inside the hold; exit fee = pct x the balance repaid (at maturity inside the hold, else at sale).
  sizing      lowest of LTV x value, LTC x basis, DSCR (NOI / DSCR / annual debt service per $1: the interest-only payment for an interest-only loan, else the level amortizing payment), debt yield; rounded down to $1,000."""
import json, math, sys


def n(x, d=0.0):
    try:
        v = float(x)
        return v if math.isfinite(v) else d
    except (TypeError, ValueError):
        return d


def rnd(x):
    return math.floor(x + 0.5)           # round half up, as the app does


def pmt(r, k, pv):
    if not k:
        return 0.0
    return pv / k if not r else pv * r / (1 - (1 + r) ** -k)


def blank(v):
    return v is None or v == ''


def floating(i):
    return str(i.get('debtRateType') or 'Fixed') == 'Floating'


def index_for_month(i, m):
    R = max(1, rnd(n(i.get('debtResetMonths'))) or 1)
    m0 = ((max(1, m) - 1) // R) * R + 1
    y = min(10, max(1, math.ceil(m0 / 12)))
    v = i.get('debtIndexY%d' % y)
    idx = max(0.0, n(v)) if not blank(v) and math.isfinite(n(v, float('nan'))) else max(0.0, n(i.get('debtIndexRate')) + n(i.get('debtIndexDrift')) * (y - 1))
    return max(idx, n(i.get('debtIndexFloor'))) if n(i.get('debtIndexFloor')) > 0 else idx


def rate_for_month(i, m):
    if not floating(i) or blank(i.get('debtIndexRate')):
        return max(0.0, n(i.get('acqRate')))
    idx = index_for_month(i, m)
    strike = max(0.0, n(i.get('rateCapStrike')))
    if strike > 0:
        idx = min(idx, strike)
    r = max(idx + max(0.0, n(i.get('debtSpread'))), max(0.0, n(i.get('debtFloor'))))
    cap = max(0.0, n(i.get('debtCap')))
    return min(r, cap) if cap > 0 else r


def shape(i):
    t = str(i.get('repayType') or '')
    term = max(1, rnd((n(i.get('debtTerm')) or n(i.get('holdYears'))) * 12))
    io = max(0, rnd(n(i.get('acqIO')) * 12))
    am = max(1, rnd(n(i.get('acqAmort')) * 12))
    if t == 'Interest only':
        io = 99999
    elif t == 'Fully amortizing':
        io = 0
        if n(i.get('debtTerm')) > 0:
            am = term
    elif t == 'Balloon':
        io = 0
    if t == 'Partial interest only' and str(i.get('ioBasis') or '') == 'Remaining term':
        am = max(1, term - io)
    return io, am, term, t == 'Interest only'


def ext_months(i):
    if n(i.get('debtExtUse')) != 1:
        return 0
    return max(0, rnd(n(i.get('debtExtCount')))) * max(0, rnd(n(i.get('debtExtMonths'))))


def run(c):
    i = c['inp']
    hold = rnd(n(i['holdYears']) * 12)
    io, am, term, interest_only = shape(i)
    dcf = 365 / 360 if str(i.get('debtDayCount') or '') == 'Actual/360' else 1.0
    off = i.get('debtEnabled') is False
    maturity = max(1, term + ext_months(i))
    # sizing
    coupon = rate_for_month(i, 1)
    unit = coupon / 12 * dcf if interest_only else pmt(coupon / 12, am, 1)
    by_ltv = n(i['acqLTV']) * c['ltvValue']
    by_ltc = n(i['acqLTC']) * c['basis'] if n(i['acqLTC']) > 0 else math.inf
    by_dscr = (c['dscrNoi'] / n(i['acqDSCR'])) / (unit * 12) if n(i['acqDSCR']) > 0 and unit > 0 else math.inf
    by_dy = c['dscrNoi'] / n(i['acqDebtYield']) if n(i['acqDebtYield']) > 0 else math.inf
    raw = max(0.0, min(by_ltv, by_ltc, by_dscr, by_dy))
    loan = 0.0 if off else math.floor(raw / 1000) * 1000
    fee = 0.0 if off else loan * (n(i['acqOrigFee']) + max(0.0, n(i.get('debtCommitFeePct'))))
    rows, bal = [], loan
    for m in range(1, hold + 1):
        if m > maturity:
            rows.append(dict(m=m, beg=0, payment=0, interest=0, principal=0, balance=0, rate=0))
            continue
        r = rate_for_month(i, m)
        beg = bal
        interest = bal * r / 12 * dcf
        principal, payment = 0.0, interest
        if m > io:
            payment = pmt(r / 12, max(1, am - (m - io - 1)), bal)
            principal = max(0.0, min(bal, payment - interest))
        bal = max(0.0, bal - principal)
        rows.append(dict(m=m, beg=beg, payment=payment, interest=interest, principal=principal, balance=bal, rate=r))
    pre_exit = maturity < hold
    at = lambda m: rows[m - 1]['balance'] if 1 <= m <= len(rows) else 0.0
    balloon = at(min(maturity, hold))
    costs = {}
    if ext_months(i) > 0 and loan > 0 and not off:
        base, k, ln, pct = term, rnd(n(i.get('debtExtCount'))), rnd(n(i.get('debtExtMonths'))), max(0.0, n(i.get('debtExtFeePct')))
        for j in range(max(0, k)):
            mm = base + j * ln
            if 1 <= mm <= hold and pct > 0:
                costs[('extension fee', mm)] = at(mm) * pct
    xf = n(i.get('debtExitFeePct'))
    if pre_exit and loan > 0 and not off and xf > 0:
        costs[('exit fee', maturity)] = balloon * xf
    payoff = 0.0 if off else (at(hold) if not pre_exit else 0.0)
    if not pre_exit and not off and payoff > 0 and xf > 0:
        costs[('exit fee', hold)] = payoff * xf
    return dict(loan=loan, fee=fee, rows=rows, maturity=maturity, balloon=balloon, payoff=payoff, costs=costs, coupon=coupon)


def main():
    cases = json.load(open(sys.argv[1]))
    checks = fails = 0
    findings = []
    worst = 0.0
    def cmp(name, what, got, want, rel=1e-9):
        nonlocal checks, fails, worst
        checks += 1
        d = abs(got - want)
        worst = max(worst, d)
        if d > rel * max(1.0, abs(want)):
            fails += 1
            findings.append('%s: %s engine %.6f, reference %.6f' % (name, what, got, want))
    for c in cases:
        w = run(c)
        nm = c['name']
        cmp(nm, 'loan', c['loan'], w['loan'], 1e-9)
        cmp(nm, 'fee', c['fee'], w['fee'], 1e-9)
        cmp(nm, 'month-1 coupon', c['coupon'], w['coupon'], 1e-12)
        cmp(nm, 'maturity', c['maturity'], w['maturity'], 0)
        cmp(nm, 'balloon repaid', c['balloon'], w['balloon'], 1e-9)
        cmp(nm, 'payoff at sale', c['payoffAtSale'], w['payoff'], 1e-9)
        for e, r in zip(c['rows'], w['rows']):
            m, beg, pay, intr, prin, bal, rate, payoff, draw = e
            if m != r['m']:
                findings.append('%s: row order %s vs %s' % (nm, m, r['m'])); fails += 1; continue
            if m == c['maturity'] and m < len(w['rows']):
                bal = bal - draw + payoff                  # the engine's maturity row is shown after the balloon is repaid; the schedule balance is before it
            for k, a, b in (('rate', rate, r['rate']), ('beginning', beg, r['beg']), ('interest', intr, r['interest']), ('principal', prin, r['principal']), ('payment', pay, r['payment']), ('balance', bal, r['balance'])):
                cmp(nm, '%s month %d' % (k, m), a, b, 1e-9)
        got = {(x['kind'], x['m']): x['amount'] for x in c['costs']}
        for key in set(got) | set(w['costs']):
            cmp(nm, 'cost %s' % (key,), got.get(key, 0.0), w['costs'].get(key, 0.0), 1e-9)
        # the row identity the engine documents: beg + draw - principal - payoff = balance
        for e in c['rows']:
            m, beg, pay, intr, prin, bal, rate, payoff, draw = e
            cmp(nm, 'row identity month %d' % m, beg + draw - prin - payoff, bal, 1e-9)
    print('%d checks across %d structures; largest difference %.3g' % (checks, len(cases), worst))
    for f in findings[:40]:
        print('FINDING ' + f)
    if len(findings) > 40:
        print('... and %d more' % (len(findings) - 40))
    print('PASS: engine matches the independent model' if not fails else 'FAIL: %d differences' % fails)
    return 1 if fails else 0


if __name__ == '__main__':
    sys.exit(main())
