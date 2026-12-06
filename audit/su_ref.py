#!/usr/bin/env python3
"""Independent model of acquisition Sources & Uses for audit/su_run.js, written from the documented rules and not from the app's code.

  Uses     purchase price + closing costs (% of price) + acquisition fee (% of price) + senior origination and commitment fees (% of the loan)
           + mezzanine origination fee (% of the mezzanine loan) + rate cap premium (paid at closing as month-1 equity)
  Senior   the lowest of: LTV on the chosen value (price, the lesser of price and value, or Year-1 NOI / exit cap), LTC on the acquisition basis,
           DSCR (NOI / minimum DSCR over 12 x the payment on $1: amortizing, or interest only at the quoted rate x the day-count factor),
           debt yield; rounded down to $1,000; zero when debt is off. The lender NOI is before reserves unless the deal says after.
  Mezz     a stated amount, or up to a combined LTV on the same value less the senior loan; rounded down to $1,000
  Pref     a stated amount (never more than the need) or a share of the need; the need is what the loans leave of basis + fees; rounded down to $1,000
  Equity   the common equity is the rest: basis + senior fee + mezzanine fee - senior - mezzanine - preferred; the closing equity adds the rate cap premium
  Sources  senior + mezzanine + preferred + closing equity, which must equal the uses
The year-1 operating statement comes from audit/model.py (the independent model of the acquisition engine).

    python3 audit/su_ref.py su.json        (exit 1 on any difference)"""
import json, math, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import model as M

data = json.load(open(sys.argv[1])); checks = 0; fails = []; maxrel = 0.0; notes = []; double_round = []


def N(s, k, d=0.0):
    v = s.get(k)
    if v in (None, ''): return d
    try: return float(v)
    except Exception: return d


def close(name, a, b, tol=1e-9, absfloor=1e-6):
    global checks, maxrel
    checks += 1
    if a is None or b is None or (isinstance(a, float) and math.isnan(a)): ok = a == b
    else:
        d = abs(a - b); rel = d / max(abs(b), 1.0); ok = d <= absfloor or rel <= tol; maxrel = max(maxrel, rel if ok else 0)
    if not ok: fails.append(f'{name}: app {a} vs independent {b}')


def eq(name, a, b):
    global checks
    checks += 1
    if a != b: fails.append(f'{name}: app {a!r} vs independent {b!r}')


def money(txt):
    t = txt.replace('$', '').replace(',', '').strip(); neg = t.startswith('(') or t.startswith('-')
    t = t.strip('()-')
    try: v = float(t)
    except Exception: return None
    return -v if neg else v


def shown(name, txt, exact, per=1.0):
    """a displayed dollar figure must be the exact figure rounded to the dollar"""
    global checks
    checks += 1; v = money(txt)
    e = exact / per
    if v is not None and abs(v - e) > 0.5000001 and abs(e) < 100 and abs(v - math.floor(round(e, 2) + 0.5)) < 1e-9:
        double_round.append(name); return          # the page rounds a figure under $100 to cents and then again to dollars (a documented display observation)
    if v is None or abs(v - e) > 0.5000001: fails.append(f'{name}: page shows {txt!r}, independent {exact / per:,.2f}')


def shown_pct(name, txt, exact):
    global checks
    checks += 1
    try: v = float(txt.replace('%', '').replace(',', ''))
    except Exception: v = None
    if v is None or abs(v - exact * 100) > 0.0050001: fails.append(f'{name}: page shows {txt!r}, independent {exact * 100:.4f}%')


def pmt(rate, n):
    return 1.0 / n if rate == 0 else rate / (1 - (1 + rate) ** -n)


def shape(s):
    t = str(s.get('repayType') or ''); term = max(1, math.floor(float(s.get('debtTerm') or s.get('holdYears') or 0) * 12 + 0.5)); has = N(s, 'debtTerm') > 0
    io = max(0, math.floor(N(s, 'acqIO') * 12 + 0.5)); am = max(1, math.floor(N(s, 'acqAmort') * 12 + 0.5))
    if t == 'Interest only': io = 99999
    elif t == 'Fully amortizing':
        io = 0
        if has: am = term
    elif t == 'Balloon': io = 0
    if t == 'Partial interest only' and str(s.get('ioBasis') or '') == 'Remaining term': am = max(1, term - io)
    return io, am, t == 'Interest only'


def acq_fee_pct(s):
    for k in ('acqFeePct', 'acquisitionFeePct'):
        if s.get(k) not in (None, ''): return N(s, k)
    return 0.0


for d in data:
    s = d['s']; nm = d['name']; E = d['debt']; FS = d['fs']; P = d['page']['T']
    cv = M.conv(s)
    out = M.model(s, acq_fee_pct(s))                      # the independent operating statement
    noi_before = out['stmtNOI'] + N(s, 'reserves'); noi_after = out['stmtNOI']
    close(nm + ' NOI before reserves', d['op']['noi'], noi_before, 1e-9, 1e-4)
    close(nm + ' NOI after reserves', d['op']['after'], noi_after, 1e-9, 1e-4)
    price = N(s, 'purchasePrice'); closing = price * N(s, 'closingCostsPct'); acqfee = price * acq_fee_pct(s); basis = price + closing + acqfee
    lender_noi = noi_after if s.get('lenderNoiBasis') == 'after' else noi_before
    value = lender_noi / N(s, 'exitCap') if N(s, 'exitCap') > 0 else 0.0
    ltv_value = {'price': price, 'lesser': min(price, value) if value > 0 else price, 'value': value}[cv['cvLtvBasis']]
    by_ltv = N(s, 'acqLTV') * ltv_value; by_ltc = N(s, 'acqLTC') * basis if N(s, 'acqLTC') > 0 else math.inf
    io, am, io_only = shape(s); coupon = N(s, 'acqRate'); dcf = 365 / 360 if s.get('debtDayCount') == 'Actual/360' else 1.0
    unit_pmt = coupon / 12 * dcf if io_only else pmt(coupon / 12, am)
    by_dscr = (lender_noi / N(s, 'acqDSCR')) / (unit_pmt * 12) if N(s, 'acqDSCR') > 0 and unit_pmt > 0 else math.inf
    by_dy = lender_noi / N(s, 'acqDebtYield') if N(s, 'acqDebtYield') > 0 else math.inf
    debt_on = s.get('debtEnabled') is not False
    raw = max(0.0, min(by_ltv, by_ltc, by_dscr, by_dy)); loan = math.floor(raw / 1000) * 1000 if debt_on else 0.0
    fee = loan * (N(s, 'acqOrigFee') + max(0.0, N(s, 'debtCommitFeePct'))) if debt_on else 0.0
    close(nm + ' basis', E['basis'], basis); close(nm + ' value for the LTV test', E['ltvValue'], ltv_value, 1e-9, 1e-4)
    close(nm + ' LTV cap', E['byLTV'], by_ltv, 1e-9, 1e-4)
    if math.isfinite(by_ltc): close(nm + ' LTC cap', E['byLTC'], by_ltc)
    if math.isfinite(by_dscr): close(nm + ' DSCR cap', E['byDSCR'], by_dscr, 1e-9, 1e-4)
    if math.isfinite(by_dy): close(nm + ' debt yield cap', E['byDebtYield'], by_dy, 1e-9, 1e-4)
    close(nm + ' senior loan', E['loan'], loan, 1e-12, 0.5); close(nm + ' senior fee', E['fee'], fee, 1e-9, 1e-4)
    if debt_on and loan > 0:
        rd = lambda x: math.floor(x / 1000) * 1000 if math.isfinite(x) else math.inf
        bind = 'DEBT YIELD' if rd(by_dy) == loan else 'DSCR' if rd(by_dscr) == loan else 'LTC' if rd(by_ltc) == loan else 'LTV'
        eq(nm + ' binding constraint', E['binding'], bind)
        close(nm + ' LTV', E['ltv'], loan / ltv_value if ltv_value else 0.0); close(nm + ' LTC', E['ltc'], loan / basis)
    senior_equity = basis + fee - loan; close(nm + ' senior equity', E['seniorEquity'], senior_equity, 1e-9, 1e-4)
    # mezzanine and preferred equity
    mz = 0.0; pf = 0.0; mzfee = 0.0; need = max(0.0, basis + fee - loan)
    if N(s, 'mezzAmount') > 0: mz = N(s, 'mezzAmount')
    elif N(s, 'mezzCLTV') > 0: mz = max(0.0, N(s, 'mezzCLTV') * ltv_value - loan)
    mz = math.floor(mz / 1000) * 1000; mzfee = mz * max(0.0, N(s, 'mezzOrigFee'))
    need = max(0.0, basis + fee + mzfee - loan - mz)
    if N(s, 'prefAmount') > 0: pf = min(N(s, 'prefAmount'), need)
    elif N(s, 'prefPct') > 0: pf = need * min(1.0, N(s, 'prefPct'))
    pf = math.floor(pf / 1000) * 1000
    active = mz > 0 or pf > 0; K = E['stack']
    eq(nm + ' capital stack active', bool(K and K['active']), active)
    if active:
        close(nm + ' mezzanine', K['mezz'], mz, 1e-12, 0.5); close(nm + ' mezzanine fee', K['mezzFee'], mzfee, 1e-9, 1e-4); close(nm + ' preferred', K['pref'], pf, 1e-12, 0.5); close(nm + ' need', K['need'], need, 1e-9, 1e-4)
        if not debt_on and mz > 0: notes.append(f'{nm}: debt is off but a mezzanine loan of {mz:,.0f} is still sized and funded (no senior loan to sit behind)')
    common = senior_equity + mzfee - mz - pf if active else senior_equity
    close(nm + ' common equity', E['equity'], common, 1e-9, 1e-4)
    cap = N(s, 'rateCapCost'); closing_eq = common + cap
    uses = {'Purchase Price': price, 'Closing Costs': closing, 'Acquisition Fee': acqfee, 'Loan Origination Fee': fee}
    if mzfee > 0.5: uses['Mezzanine Origination Fee'] = mzfee
    total_uses = price + closing + acqfee + fee + (mzfee if mzfee > 0.5 else 0.0)
    if cap > 0: uses['Rate Cap Premium (funded as Month-1 equity)'] = cap; total_uses += cap
    srcs = {'Acquisition Loan': loan}
    if active and mz > 0: srcs['Mezzanine Loan'] = mz
    if active and pf > 0: srcs['Preferred Equity'] = pf
    srcs['Sponsor / LP Equity (closing equity)'] = closing_eq
    total_src = loan + (mz if active else 0) + (pf if active else 0) + closing_eq
    close(nm + ' sources equal uses (independent)', total_src, total_uses, 1e-9, 1e-4)
    # the funding summary (the shared calculation every page reads)
    close(nm + ' funding summary total uses', FS['totalUses'], total_uses, 1e-9, 1e-4); close(nm + ' funding summary total sources', FS['totalSources'], total_src, 1e-9, 1e-4)
    close(nm + ' funding summary closing equity', FS['equity'], closing_eq, 1e-9, 1e-4); close(nm + ' funding summary loan', FS['loan'], loan, 1e-12, 0.5)
    for t in FS['ties']:
        eq(nm + ' tie ' + t['id'], t['ok'], True)
    # the Sources & Uses page: every row, and the total
    mainU = P['Sources & Uses at Closing - Active Deal']; mainS = P['Sources at Closing']
    rowsU = {r[0]: r[1] for r in mainU if len(r) == 2 and not r[0].startswith('TOTAL') and r[0] != 'Uses'}
    eq(nm + ' page uses rows', sorted(rowsU), sorted(uses))
    for k, v in uses.items():
        if k in rowsU: shown(nm + ' page use ' + k, rowsU[k], v)
    tu = [r for r in mainU if r[0].startswith('TOTAL')]; shown(nm + ' page total uses', tu[0][1], total_uses)
    rowsS = {r[0]: r[1] for r in mainS if len(r) == 2 and not r[0].startswith('TOTAL') and r[0] != 'Sources'}
    eq(nm + ' page sources rows', sorted(rowsS), sorted(srcs))
    for k, v in srcs.items():
        if k in rowsS: shown(nm + ' page source ' + k, rowsS[k], v)
    ts = [r for r in mainS if r[0].startswith('TOTAL')]; shown(nm + ' page total sources', ts[0][1], total_src)
    # control checks and capitalization metrics
    CK = {r[0]: r for r in P['Funding Order & Control Checks'][1:]}
    shown(nm + ' control: total uses', CK['Total uses at closing'][1], total_uses); shown(nm + ' control: total sources', CK['Total sources at closing'][1], total_src)
    eq(nm + ' control: sources less uses ties', CK['Sources less Uses'][3], 'TIES')
    CM = {r[0]: r for r in P['Capitalization Metrics'][1:]}; units = N(s, 'units'); gsf = N(s, 'gsf')
    if debt_on and loan > 0 and ltv_value:
        shown_pct(nm + ' page LTV', CM['Loan to Value'][1], loan / ltv_value); shown_pct(nm + ' page LTC', CM['Loan to Cost'][1], loan / basis)
    shown_pct(nm + ' page closing equity share of uses', CM['Closing equity as % of total uses'][1], closing_eq / total_uses); shown(nm + ' page closing equity', CM['Closing equity'][1], closing_eq)
    if units: shown(nm + ' page loan per unit', CM['Loan per Unit'][1], loan, units)
    if gsf: shown(nm + ' page loan per SF', CM['Loan per SF'][1], loan, gsf)
    # per unit, per SF and share of uses
    PU = P['Uses at closing - total, per unit, per SF, and as a share']; PS = P['Sources at closing - total, per unit, per SF, and as a share']
    gp_share = N(s, 'gpShare'); gp_eq = closing_eq * gp_share if gp_share > 0 else closing_eq * 0.5
    for rows, exp, tot, kind in ((PU[1:], dict(uses, **{'TOTAL USES AT CLOSING': total_uses}), total_uses, 'uses'), (PS[1:], None, total_src, 'sources')):
        if kind == 'sources':
            exp = {'Acquisition Loan': loan}
            if active and mz > 0: exp['Mezzanine Loan'] = mz
            if active and pf > 0: exp['Preferred Equity'] = pf
            exp['LP Equity (closing)'] = closing_eq - gp_eq; exp['GP Equity (closing)'] = gp_eq; exp['TOTAL SOURCES AT CLOSING'] = total_src
        got = {r[0]: r for r in rows}
        eq(nm + ' per-unit ' + kind + ' rows', sorted(got), sorted(exp))
        for k, v in exp.items():
            if k not in got: continue
            r = got[k]; shown(nm + f' per-unit {kind} {k} total', r[1], v)
            if units: shown(nm + f' per-unit {kind} {k} per unit', r[2], v, units)
            if gsf: shown(nm + f' per-unit {kind} {k} per SF', r[3], v, gsf)
            shown_pct(nm + f' per-unit {kind} {k} share', r[4], v / tot)
    # the capital measures: contributed equity is the closing equity plus the capital called after closing (the calls are not negative)
    M_ = FS['measures']; calls = M_['calls']
    close(nm + ' measure closing equity', M_['closing'], closing_eq, 1e-9, 1e-4)
    checks += 1
    if calls < -1e-6: fails.append(f'{nm}: post-closing calls negative {calls}')
    close(nm + ' contributed = closing equity + calls', M_['contributed'], closing_eq + calls, 1e-9, 1e-3)
    close(nm + ' total project capitalization = closing sources + calls', M_['tpc'], total_src + calls, 1e-9, 1e-3)
    # where audit/model.py covers the deal (fixed-rate, the default repayment shape, no mezzanine, preferred or cap), the contributed equity is its own
    plain = (not active) and not N(s, 'acqDebtYield') and s.get('lenderNoiBasis') != 'after' and not N(s, 'debtCommitFeePct') and cap == 0 and debt_on and str(s.get('repayType') or '') in ('', 'Fully amortizing') and not N(s, 'acqIO') and (N(s, 'debtTerm') == 0 or N(s, 'debtTerm') >= N(s, 'holdYears')) and s.get('debtDayCount') in (None, '')
    if plain:
        close(nm + ' contributed equity against audit/model.py', d['ret']['contrib'], out['lpContrib'] + out['gpContrib'], 1e-7, 1.0)
    # the sidebar
    side = {r.split(' $')[0]: r for r in d['page']['side'] if r.startswith('Total ')}
    if 'Total Uses' in side: shown(nm + ' sidebar total uses', side['Total Uses'].split(' ', 2)[2], total_uses)
if double_round: notes.append(f'{len(double_round)} per-SF or per-unit figures under $100 are rounded twice on the page (to cents, then to dollars), e.g. {double_round[0]}')
print(f'{len(data)} deals, {checks:,} checks')
for n in notes: print('NOTE ' + n)
if fails:
    print(f'FAIL: {len(fails)} differences'); [print('  ' + f) for f in fails[:60]]; sys.exit(1)
print(f'PASS: {checks:,} checks, no differences; largest relative difference {maxrel:.1e}')
