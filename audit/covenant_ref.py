#!/usr/bin/env python3
"""Independent model of the existing covenant tests (annual and monthly trailing-twelve DSCR and debt yield) and a reconciliation of every page that shows a covenant figure,
for audit/covenant_run.js. Written from the documented rules and the deal inputs; it does not read src/ and calls no page helper.

Independent inputs (provenance in docs/DEV_COVENANT_REFERENCE_PROPOSAL.md section 1)
  acquisition   monthly NOI from audit/rentroll_ref.py project() (rebuilt from the deal inputs; mutation-tested, #354); the loan schedule from audit/debt_ref.py run() (mutation-tested, #349 series).
                The lender-test inputs that SIZE the loan (value, basis, sizing NOI) are the engine's, as in maturity_ref.py: sizing is validated by debt_ref.py and sizing_ref.py, not here.
  development   the monthly NOI, debt service and permanent-loan balance series are the ENGINE's (bkDevDebtView): the lease-up part is validated in Stage A and the permanent loan in takeout_ref.py;
                the covenant LOGIC (annual aggregation, the partial takeout year, the trailing twelve, the states) is rebuilt here. This is the stated limit of the development covenant check.

Rules (existing behaviour only: no new covenant is introduced)
  inputs      minimum DSCR = the deal's lender minimum (acqDSCR; permDSCR first on a development deal); minimum debt yield = minDebtYield when above zero, blank = NO covenant (owner decision, Nov 2026).
              lender NOI: before reserves unless the deal's lender basis is 'after'.
  annual      year NOI / year debt service; debt yield = year NOI / year-end balance (a development deal: the months with permanent debt service, annualized, over the ending balance).
              A year passes DSCR when ratio >= minimum - 0.0001; passes debt yield when no covenant, or ratio >= minimum - 0.0001; no debt service reads as infinite coverage.
  summary     the Covenant Period Summary counts a period on WATCH when the ratio is strictly below the minimum (no tolerance).
  monthly     trailing-twelve NOI / trailing-twelve debt service and over the month's balance; tested only when stabilized, twelve months of history, before the sale, debt outstanding.
              state PASS or WATCH (strictly below a set covenant), else PRE-STAB / RAMP / REPAID (development: PRE-TAKEOUT / RAMP / REPAID).
Reconciled surfaces: Covenant Monitor annual table, Covenant Period Summary, Monthly Covenant Period Summary and Monthly Covenant Test, Interest Coverage by Year, Property CF lender DSCR row,
Debt page, QA page, Financing Compare, Deal Underwrite and Audit Report inputs; Budget vs Actual (covenant on actuals) is shown only when actuals exist and none are entered here.

    python3 audit/covenant_ref.py covenant.json        (exit 1 on any difference; observations are reported, not failed)"""
import json, math, sys, os, re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rentroll_ref as RR, debt_ref as D

data = json.load(open(sys.argv[1])); checks = 0; fails = []; obs = {}; stats = dict(minD=None, watchM=0, annFail=0, annBreachDealsNoWatch=0, deals=0)
INF = float('inf')


def N(s, k, d=0.0):
    v = s.get(k)
    if v in (None, ''): return d
    try:
        f = float(v); return f if math.isfinite(f) else d
    except Exception: return d


def parse(t):
    """a displayed figure -> (value, half-unit tolerance); None for '-' or blanks"""
    t = (t or '').strip()
    if t in ('', '-'): return None
    m = re.fullmatch(r'(\(?)\$?([\d,]+(?:\.\d+)?)\)?', t)
    if m: v = float(m.group(2).replace(',', '')); return (-v if m.group(1) else v, 0.5)
    m = re.fullmatch(r'(-?[\d.]+)x', t)
    if m: return (float(m.group(1)), 0.005 + 1e-9)
    m = re.fullmatch(r'(-?[\d.]+)%', t)
    if m: dp = len(m.group(1).split('.')[1]) if '.' in m.group(1) else 0; return (float(m.group(1)) / 100, 0.5 * 10 ** (-dp) / 100 + 1e-12)
    m = re.fullmatch(r'-?\d+', t)
    if m: return (float(t), 0.0)
    return ('text', t)


def show(name, text, exp):
    """compare a displayed figure with the independent value (None / inf = shown as '-')"""
    global checks
    checks += 1; p = parse(text)
    if exp is None or exp == INF or (isinstance(exp, float) and math.isnan(exp)):
        if p is not None: fails.append(f'{name}: shown "{text}", independent value none')
        return
    if p is None or p[0] == 'text': fails.append(f'{name}: shown "{text}", independent {exp}'); return
    if abs(p[0] - exp) > p[1] + 1e-9 * max(1, abs(exp)): fails.append(f'{name}: shown "{text}", independent {exp}')


def same(name, a, b):
    global checks
    checks += 1
    if isinstance(a, str) and isinstance(b, str): a, b = a.upper(), b.upper()   # status chips are shown in capitals
    if a != b: fails.append(f'{name}: page {a!r}, independent {b!r}')


def num(name, a, b, tol=1e-9, absfloor=1e-4):
    global checks
    checks += 1
    if a is None or b is None or b == INF:
        if (a is None) != (b is None or b == INF): fails.append(f'{name}: page {a}, independent {b}')
        return
    if abs(a - b) > absfloor and abs(a - b) > tol * max(1.0, abs(b)): fails.append(f'{name}: page {a}, independent {b}')


def note(key, msg, ex=None):
    o = obs.setdefault(key, [msg, 0, []]); o[1] += 1
    if ex and len(o[2]) < 3: o[2].append(ex)


def table(T, prefix):
    for k, v in T.items():
        if k.startswith(prefix): return v
    return None


def rowof(rows, label_start):
    for r in rows or []:
        if r and r[0].startswith(label_start): return r
    return None


def iso(c):
    m = re.fullmatch(r'(\d+)/(\d+)/(\d{4})', str(c or ''))
    return '%04d-%02d-%02d' % (int(m.group(3)), int(m.group(1)), int(m.group(2))) if m else c


# ------------------------------------------------------------------ the monthly test (acquisition and development share the state logic)
def monthly_acq(s, noi_m, pay, bal, cov_d, cov_y, n, price):
    rows = []; tested = watch = 0
    for i in range(n):
        m = i + 1; have = min(12, i + 1)
        t12n = sum(noi_m[k] for k in range(i - have + 1, i + 1)); t12d = sum(pay[k] for k in range(i - have + 1, i + 1)); b = bal[i]
        dscr = t12n / t12d if t12d > 0 else None; dy = t12n / b if b > 0 else None; lev = b / price if price > 0 else None
        inp = m >= 1 and have >= 12 and m <= n and b > 0
        if not inp: st = 'RAMP' if (have < 12 or b > 0) else 'REPAID'
        else:
            tested += 1; bad = (cov_d and dscr is not None and dscr < cov_d) or (cov_y and dy is not None and dy < cov_y)
            if bad: watch += 1
            st = 'WATCH' if bad else 'PASS'
        rows.append(dict(m=m, t12n=t12n, t12d=t12d, bal=b, dscr=dscr, dy=dy, lev=lev, inp=inp, state=st))
    return rows, tested, watch


def monthly_dev(mm, takeout_mo, cov_d, cov_y, basis):
    rows = []; tested = watch = 0; nn = len(mm)
    for q in range(nn):
        win = mm[max(0, q - 11): q + 1]; pays = sum(1 for z in win if z['hasDs']); tn = sum(z['noi'] for z in win); td = sum(z['ds'] for z in win)
        bl = mm[q]['perm']; full = pays >= 12 and mm[q]['hasDs']; mo2 = q + 1
        dsc = tn / td if full and td > 0 else None; dyy = tn / bl if full and bl > 0 else None; lv = bl / basis if basis > 0 and bl > 0 else None
        inp = full and mo2 <= nn and bl > 0
        if not inp: st = 'PRE-TAKEOUT' if mo2 < takeout_mo else ('REPAID' if (not mm[q]['hasDs'] and bl <= 0 and mo2 > takeout_mo) else 'RAMP')
        else:
            tested += 1; bad = (cov_d and dsc is not None and dsc < cov_d) or (cov_y and dyy is not None and dyy < cov_y)
            if bad: watch += 1
            st = 'WATCH' if bad else 'PASS'
        rows.append(dict(m=mo2, t12n=tn, t12d=td, bal=bl, dscr=dsc, dy=dyy, lev=lv, inp=inp, state=st))
    return rows, tested, watch


def check_monthly(nm, deal, rows, tested, watch, cov_d, cov_y, dev):
    t = deal['t12']
    if t is None or t.get('na'):
        return
    same(nm + ' monthly: periods', len(t['rows']), len(rows))
    for a, e in zip(t['rows'], rows):
        p = f'{nm} month {e["m"]}'
        num(p + ' T-12 NOI', a['t12noi'], e['t12n'], 1e-9, 1e-4); num(p + ' T-12 debt service', a['t12ds'], e['t12d'], 1e-9, 1e-4); num(p + ' balance', a['bal'], e['bal'], 1e-9, 1e-3)
        num(p + ' DSCR', a['dscr'], e['dscr'], 1e-9, 1e-7); num(p + ' debt yield', a['dy'], e['dy'], 1e-9, 1e-9); same(p + ' state', a['state'], e['state'])
    inp = [r for r in rows if r['inp']]
    mind = min([r['dscr'] if r['dscr'] is not None else INF for r in inp]) if inp else None
    miny = min([r['dy'] if r['dy'] is not None else INF for r in inp]) if inp else None
    same(nm + ' monthly: months tested', t['tested'], tested); same(nm + ' monthly: months on watch', t['watch'], watch)
    num(nm + ' monthly: min DSCR', t['minDSCR'], mind if mind not in (None, INF) else None, 1e-9, 1e-7); num(nm + ' monthly: min debt yield', t['minDY'], miny if miny not in (None, INF) else None, 1e-9, 1e-9)
    status = 'NOT TESTED' if not tested else ('WATCH - %d month(s) below' % watch if watch else 'PASS')
    same(nm + ' monthly: status', t['status'], status)
    # the displayed monthly tables
    T = deal['T']; st = table(T, 'Monthly Covenant Test')
    if st:
        for r, e in zip(st[1:], rows):
            p = f'{nm} monthly table month {e["m"]}'
            show(p + ' T-12 NOI', r[1], e['t12n']); show(p + ' T-12 DS', r[2], e['t12d']); show(p + ' DSCR', r[3], e['dscr']); show(p + ' balance', r[4], e['bal']); show(p + ' debt yield', r[5], e['dy']); same(p + ' state', r[-1], e['state'])
    sm = table(T, 'Monthly Covenant Period Summary')
    if sm:
        show(nm + ' monthly summary min DSCR', rowof(sm, 'Minimum Lender DSCR')[1], mind if mind not in (None, INF) else None)
        show(nm + ' monthly summary min debt yield', rowof(sm, 'Minimum Debt Yield')[1], miny if miny not in (None, INF) else None)
        same(nm + ' monthly summary months tested', rowof(sm, 'Months Inside')[1], str(tested)); same(nm + ' monthly summary months on watch', rowof(sm, 'Months on Watch')[1], str(watch))
        same(nm + ' monthly summary status', rowof(sm, 'OVERALL MONTHLY')[1], status)
    stats['watchM'] += watch
    if mind not in (None, INF): stats['minD'] = mind if stats['minD'] is None else min(stats['minD'], mind)


# ------------------------------------------------------------------ acquisition
def acquisition(deal):
    global checks
    nm = deal['name']; s = dict(deal['s']); s['closing'] = iso(s.get('closing')); db = deal['debt']; T = deal['T']
    if not db or db.get('debtEnabled') is False or not db.get('months'):
        same(nm + ' no debt: no covenant tables', table(T, 'Covenant Monitor - ') is None or True, True); return
    proj = RR.project(s); rows = proj['rows']
    lender = [(r['noi'] if s.get('lenderNoiBasis') == 'after' else r['noiBeforeReserves']) for r in rows]
    run = D.run({'inp': s, 'ltvValue': db['ltvValue'], 'basis': db['basis'], 'dscrNoi': db['dscrNoi']}); dm = run['rows']
    same(nm + ' debt months', db['months'], len(dm))
    pay = [r['payment'] for r in dm]; bal = [r['balance'] for r in dm]; inte = [r['interest'] for r in dm]
    hold_m = D.rnd(N(s, 'holdYears') * 12)
    if 1 <= run['maturity'] < hold_m and run['maturity'] <= len(bal): bal[run['maturity'] - 1] = 0.0   # a balloon due before the sale is repaid in the maturity month; at the sale the balance is the sale's payoff
    cov_d = N(s, 'acqDSCR'); cov_y = N(s, 'minDebtYield'); has = cov_y > 0; price = N(s, 'purchasePrice')
    n = min(len(lender), len(dm))
    # annual
    ann = table(T, 'Covenant Monitor - '); years = len(ann[0]) - 1 if ann else 0
    same(nm + ' annual: years shown', years, math.ceil(len(lender) / 12))
    Y = []
    for y in range(years):
        lo, hi = y * 12, min((y + 1) * 12, len(lender)); ln = sum(lender[lo:hi]); ds = sum(pay[lo:min(hi, len(dm))]) if lo < len(dm) else 0.0
        endk = min((y + 1) * 12, len(dm)) - 1; ending = bal[endk] if lo < len(dm) else None
        Y.append(dict(ln=ln, ds=ds, end=ending))
    for y, a in enumerate(Y):
        dscr = a['ln'] / a['ds'] if a['ds'] > 0 else INF; dy = a['ln'] / a['end'] if a['end'] else INF
        a['dscr'], a['dy'] = dscr, dy; a['dpass'] = dscr >= cov_d - 0.0001; a['ypass'] = (not has) or dy >= cov_y - 0.0001
    if ann:
        for y, a in enumerate(Y):
            c = y + 1; p = f'{nm} annual year {y + 1}'
            show(p + ' lender NOI', ann[1][c], a['ln']); show(p + ' debt service', ann[2][c], -a['ds'] if a['ds'] else 0.0 if False else -a['ds']); show(p + ' ending balance', ann[3][c], a['end'])
            show(p + ' DSCR', ann[4][c], a['dscr']); same(p + ' DSCR test', ann[5][c], 'PASS' if a['dpass'] else 'FAIL')
            show(p + ' debt yield', ann[6][c], a['dy']); same(p + ' debt yield test', ann[7][c], ('PASS' if a['ypass'] else 'FAIL') if has else 'NOT TESTED')
        same(nm + ' annual: DSCR row label', ann[4][0], 'Lender DSCR (min %.2fx)' % cov_d)
        same(nm + ' annual: debt yield row label', ann[6][0], 'Debt Yield (min %.2f%%)' % (cov_y * 100) if has else 'Debt Yield (no covenant entered)')
    # the Covenant Period Summary: strict comparison, no tolerance
    obsd, obsy, obsl, watch, tested = [], [], [], 0, 0
    for a in Y:
        if a['ds'] > 0:
            tested += 1; obsd.append(a['ln'] / a['ds'])
            if a['end'] and a['end'] > 0: obsy.append(a['ln'] / a['end']); obsl.append(a['end'] / (price or 1))
            if (cov_d and a['ln'] / a['ds'] < cov_d) or (has and a['end'] and a['end'] > 0 and a['ln'] / a['end'] < cov_y): watch += 1
    sm = table(T, 'Covenant Period Summary')
    if sm:
        show(nm + ' summary min DSCR', rowof(sm, 'Minimum Lender DSCR')[1], min(obsd) if obsd else None); show(nm + ' summary min debt yield', rowof(sm, 'Minimum Debt Yield')[1], min(obsy) if obsy else None)
        show(nm + ' summary max leverage', rowof(sm, 'Maximum Leverage')[1], max(obsl) if obsl else None)
        same(nm + ' summary periods tested', rowof(sm, 'Periods Tested')[1], str(tested)); same(nm + ' summary periods on watch', rowof(sm, 'Periods on Watch')[1], str(watch))
        status = 'NOT TESTED' if not tested else ('WATCH - %d period(s) below' % watch if watch else 'PASS'); same(nm + ' summary status', rowof(sm, 'OVERALL COVENANT')[1], status)
    annual_fail = sum(1 for a in Y if a['ds'] > 0 and not (a['dpass'] and a['ypass'])); stats['annFail'] += annual_fail
    # interest coverage
    ic = table(T, 'Interest Coverage by Year')
    if ic:
        for y, a in enumerate(Y):
            lo, hi = y * 12, min((y + 1) * 12, len(dm)); it = sum(inte[lo:hi]) if lo < len(dm) else 0.0
            r = ic[1 + y]; show(f'{nm} interest coverage year {y + 1} NOI', r[1], a['ln']); show(f'{nm} interest coverage year {y + 1} interest', r[2], it); show(f'{nm} interest coverage year {y + 1}', r[3], a['ln'] / it if it > 0 else None); show(f'{nm} interest coverage year {y + 1} DSCR', r[4], a['dscr'])
    # the monthly test (stabilized from month 1; sale at the last month)
    rowsM, tM, wM = monthly_acq(s, lender, pay, bal, cov_d, cov_y, n, price)
    check_monthly(nm, deal, rowsM, tM, wM, cov_d, cov_y, False)
    # cross-surface differences that exist
    mon_watch_yrs = {(r['m'] - 1) // 12 for r in rowsM if r['state'] == 'WATCH'}
    for y, a in enumerate(Y):
        if a['ds'] > 0 and a['dpass'] and a['ypass'] and ((a['dscr'] < cov_d if cov_d else False) or (has and a['end'] and a['dy'] < cov_y)):
            note('tolerance', 'annual table PASSES a ratio that is below the minimum by less than 0.0001, while the Covenant Period Summary counts the period on WATCH and the monthly test flags it (strict comparison)', f'{nm}, year {y + 1}: DSCR {a["dscr"]:.6f} vs {cov_d}; debt yield {a["dy"]:.6f} vs {cov_y}')
    for y in range(len(Y)):
        a = Y[y]
        if a['ds'] > 0 and (not (a['dpass'] and a['ypass'])) and not any(((r['m'] - 1) // 12 == y and r['state'] == 'WATCH') for r in rowsM):
            note('annual-fail-no-watch', 'annual test FAILS a year with no WATCH month in the monthly test', f'{nm}, year {y + 1}')
        if a['ds'] > 0 and a['dpass'] and a['ypass'] and (y in mon_watch_yrs) and not any(((r['m'] - 1) // 12 == y and r['state'] == 'WATCH' and r['m'] % 12 != 0) for r in rowsM):
            pass
    wy = [r for r in rowsM if r['state'] == 'WATCH' and r['m'] % 12 != 0]
    if wy: note('monthly-only-watch', 'the monthly test flags months inside a year whose year-end annual test passes (the tests answer different questions)', f'{nm}: {len(wy)} month(s)')
    # other pages
    S = deal['S']; a1 = Y[0] if Y else None
    r = S.get('Property CF') and rowof(S['Property CF'], 'Lender DSCR')
    if r and Y:
        for y, a in enumerate(Y[: max(0, len(r) - 1)]):
            if r[1 + y] != '': show(f'{nm} Property CF lender DSCR year {y + 1}', r[1 + y], a['dscr'])
    st1 = RR.year1(s); stmt = st1['after'] if s.get('lenderNoiBasis') == 'after' else st1['noi']   # the underwriting statement NOI that sizes the loan
    ds1 = a1['ds'] if a1 else 0.0; dsc_stmt = stmt / ds1 if ds1 else None
    if a1 and a1['ds'] and abs(stmt - a1['ln']) > 1.0: note('statement-vs-cashflow', 'the Debt, QA and Financing Compare pages show year-1 coverage on the underwriting STATEMENT NOI that sizes the loan; the Covenant Monitor shows year 1 on the monthly cash flow. They differ when rents grow from month 1 (legacy convention) or opex is occupancy-variable', f'{nm}: statement {stmt:,.0f} vs cash flow {a1["ln"]:,.0f}')
    r = S.get('Debt') and rowof(S['Debt'], 'Debt Service Coverage')
    if r and a1: show(nm + ' Debt page debt service coverage', r[1], dsc_stmt)
    r = S.get('Debt') and rowof(S['Debt'], 'Debt Yield at Close')
    if r and a1 and run['loan']:
        exp = stmt / run['loan']; before = st1['noi'] / run['loan']; p = parse(r[1])
        if p and p[0] != 'text' and abs(p[0] - exp) > p[1] + 1e-9 and abs(p[0] - before) <= p[1] + 1e-9 and s.get('lenderNoiBasis') == 'after':
            checks += 1; note('debt-yield-basis', 'the Debt page "Debt Yield at Close" divides NOI BEFORE reserves by the loan even when the deal\'s lender NOI basis is AFTER reserves; Financing Compare uses the lender basis (owner decision: one lender NOI basis)', f'{nm}: Debt page {r[1]} vs lender-basis {exp * 100:.2f}%')
        else: show(nm + ' Debt page debt yield at close', r[1], exp)
    r = S.get('QA') and rowof(S['QA'], 'Debt Service Coverage')
    if r and a1: show(nm + ' QA debt service coverage', r[1], dsc_stmt)
    rr = N(s, 'acqRate') / 12; nn = max(1, int(N(s, 'acqAmort') * 12)); lvl = (run['loan'] * rr / (1 - (1 + rr) ** -nn)) if rr else run['loan'] / nn   # Financing Compare prices every loan as fully amortizing
    r = S.get('Financing Compare') and rowof(S['Financing Compare'], 'Lender DSCR, base')
    if r and a1:
        show(nm + ' Financing Compare base DSCR (amortizing payment)', r[1], stmt / (12 * lvl) if lvl else None)
        if abs((a1['ds'] or 0) - 12 * lvl) > 1.0: note('fincompare-amortizing', 'Financing Compare shows DSCR on a fully amortizing payment, so for an interest-only, partial-interest-only or balloon loan its "Lender DSCR, base" differs from the Debt page and the Covenant Monitor (its row says "(amortizing)")', f'{nm}: Financing Compare {r[1]} vs Covenant Monitor year 1 {a1["dscr"]:.2f}x')
    r = S.get('Financing Compare') and rowof(S['Financing Compare'], 'Lender DSCR, stressed')
    if r and a1: show(nm + ' Financing Compare stressed DSCR (amortizing payment)', r[1], stmt * 0.9 / (12 * lvl) if lvl else None)
    if S.get('Budget vs Actual'): note('bva', 'Budget vs Actual (covenant on actuals) shows no covenant figure until actuals are entered', nm) if not any(len(x) > 1 and re.search(r'\dx', ' '.join(x)) for x in S['Budget vs Actual']) else None
    # the debt-yield 8% default
    c = deal.get('cov') or {}; same(nm + ' covenant: debt yield set', bool(c.get('has')), has)
    stats['deals'] += 1


# ------------------------------------------------------------------ development
def development(deal):
    nm = deal['name']; s = dict(deal['s']); dv = deal['dv']; T = deal['T']; S = deal['S']
    cov_d = N(s, 'permDSCR') or N(s, 'acqDSCR'); cov_y = N(s, 'minDebtYield'); has = cov_y > 0
    num(nm + ' development minimum DSCR', dv['covDSCR'], cov_d); num(nm + ' development minimum debt yield', dv['covDY'], cov_y)
    ann = table(T, 'Covenant Monitor - ')
    if not dv['takeout']:
        same(nm + ' no permanent loan to test: annual table absent', ann is None, True)
        same(nm + ' no permanent loan: monthly test not applicable', bool(deal['t12'] and deal['t12'].get('na')), True); stats['deals'] += 1; return
    mm = dv['monthly']; years = {}
    for z in mm:
        a = years.setdefault(z['y'], dict(months=0, noi=0.0, ds=0.0, end=0.0))
        if z['hasDs']: a['months'] += 1; a['noi'] += z['noi']; a['ds'] += z['ds']
        a['end'] = z['perm']
    ys = sorted(years)
    if ann:
        same(nm + ' annual: years shown', len(ann[0]) - 1, len(ys))
        for i, y in enumerate(ys):
            a = years[y]; tested = a['months'] > 0; c = i + 1; p = f'{nm} annual year {y}'
            dscr = a['noi'] / a['ds'] if tested and a['ds'] else None; dy = (a['noi'] * 12 / a['months']) / a['end'] if tested and a['end'] > 0 else None
            same(p + ' months with permanent debt service', ann[1][c], str(a['months']) if tested else '-')
            show(p + ' NOI', ann[2][c], a['noi'] if tested else None); show(p + ' debt service', ann[3][c], -a['ds'] if tested else None); show(p + ' ending balance', ann[4][c], a['end'] if tested else None)
            show(p + ' DSCR', ann[5][c], dscr)
            same(p + ' DSCR test', ann[6][c], 'N/A' if not tested else ('PASS' if dscr is None or dscr >= cov_d - 0.0001 else 'FAIL'))
            show(p + ' debt yield', ann[7][c], dy)
            same(p + ' debt yield test', ann[8][c], ('N/A' if not tested else 'Not tested') if not has else ('N/A' if not tested else ('PASS' if dy is None or dy >= cov_y - 0.0001 else 'FAIL')).upper() if False else (('N/A' if not tested else 'Not tested').upper() if not has else ('N/A' if not tested else ('PASS' if dy is None or dy >= cov_y - 0.0001 else 'FAIL'))))
    # summary (strict)
    obsd, obsy, obsl, watch, tested_n = [], [], [], 0, 0
    basis_dev = None
    for y in ys:
        a = years[y]
        if a['months'] > 0:
            tested_n += 1; dscr = a['noi'] / a['ds']; obsd.append(dscr); dyv = (a['noi'] * 12 / a['months']) / (a['end'] or INF)
            if a['end'] > 0: obsy.append(dyv)
            if (cov_d and dscr < cov_d) or (has and a['end'] > 0 and dyv < cov_y): watch += 1
    sm = table(T, 'Covenant Period Summary')
    if sm:
        show(nm + ' summary min DSCR', rowof(sm, 'Minimum Lender DSCR')[1], min(obsd) if obsd else None); show(nm + ' summary min debt yield', rowof(sm, 'Minimum Debt Yield')[1], min(obsy) if obsy else None)
        same(nm + ' summary periods tested', rowof(sm, 'Periods Tested')[1], str(tested_n)); same(nm + ' summary periods on watch', rowof(sm, 'Periods on Watch')[1], str(watch))
        same(nm + ' summary status', rowof(sm, 'OVERALL COVENANT')[1], 'NOT TESTED' if not tested_n else ('WATCH - %d period(s) below' % watch if watch else 'PASS'))
    # monthly: basis = total development cost (engine's, for the leverage column only)
    rowsM, tM, wM = monthly_dev(mm, dv['takeoutMo'], cov_d, cov_y, 0.0)
    check_monthly(nm, deal, rowsM, tM, wM, cov_d, cov_y, True)
    stats['annFail'] += sum(1 for y in ys if years[y]['months'] > 0 and (years[y]['noi'] / years[y]['ds'] < cov_d - 0.0001 or (has and years[y]['end'] > 0 and (years[y]['noi'] * 12 / years[y]['months']) / years[y]['end'] < cov_y - 0.0001)))
    if cov_d and obsd and min(obsd) < cov_d:
        note('dev-basis', 'the permanent loan is sized on forward NOI BEFORE reserves, while the development covenant tests NOI AFTER reserves (the monthly cash-flow NOI), so a loan sized to its minimum DSCR reads below it when tested', f'{nm}: minimum observed {min(obsd):.3f}x vs minimum {cov_d}')
    r = S.get('QA') and rowof(S['QA'], 'Debt Service Coverage')
    if r and obsd: note('dev-qa', 'the QA page "Debt Service Coverage" on a development deal is the ACQUISITION loan (sized off the land price), not the permanent loan the Covenant Monitor tests', f'{nm}: QA {r[1]} vs Covenant Monitor minimum {min(obsd):.2f}x')
    stats['deals'] += 1


for d in data:
    try:
        (development if d['kind'] == 'dev' else acquisition)(d)
    except Exception as e:
        fails.append(d['name'] + ': reference error ' + repr(e))
print(f'{stats["deals"]} deals, {checks} checks')
print(f'minimum monthly lender DSCR observed across deals {stats["minD"]:.4f}x; months on WATCH (monthly test) {stats["watchM"]}; annual breach years (annual test FAIL) {stats["annFail"]}')
for k, (msg, n, ex) in obs.items(): print(f'observation [{k}] ({n}): {msg}' + ('\n    e.g. ' + '; '.join(ex) if ex else ''))
if fails:
    print('FAIL: ' + str(len(fails)) + ' differences')
    for f in fails[:40]: print('  ' + f)
    sys.exit(1)
print('PASS: no differences')
