#!/usr/bin/env python3
"""Independent model of mezzanine debt and preferred equity through the cash flow, for audit/pref_run.js, written from the documented rules (the header of src/215 and the owner decision of
November 2026 on how a shortfall is treated) and not from the app's code.

  Mezzanine   interest only; a current-pay rate paid monthly and an accruing (PIK) rate added to the balance; repaid with what accrued at its term (or the hold, if shorter); sized as an amount, or up to a
              combined LTV on the senior LTV value, less the senior loan; rounded down to $1,000; its origination fee is a use
  Preferred   sized as an amount (never more than the need) or a share of the need; a current-pay return paid monthly, an accruing return compounded into what is owed; redeemed at the sale ahead of the common equity
  Order       the cash each month goes to the senior loan, then the mezzanine, then the preferred, then the common equity
  Shortfall   of the current pay: ACCRUE (unpaid return carried forward, paid first from later cash and at redemption), COMPOUND (added to the balance, earns the accruing return) or CALL (the common equity funds it)
  Redemption  PROCEEDS (paid from what is left; any unpaid is the holder's loss), GUARANTEE (the sponsor pays the shortfall outside the common equity), CONTRIBUTION (the common equity funds it);
              a minimum multiple tops the claim up to multiple x capital less the current pay already received
  Common      the cash left after all of that, less the closing equity in month 0; the IRR is the XIRR of those dated flows
The cash available before the stack is the same deal run with the stack switched off (the senior loan and the operations do not depend on it), less the mezzanine paid.

    python3 audit/pref_ref.py pref.json        (exit 1 on any difference)"""
import json, math, sys, os
from datetime import date
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import model as M

data = json.load(open(sys.argv[1])); checks = 0; fails = []; maxrel = 0.0; notes = []


def N(s, k, d=0.0):
    v = s.get(k)
    if v in (None, ''): return d
    try: return float(v)
    except Exception: return d


def close(name, a, b, tol=1e-9, absfloor=1e-4):
    global checks, maxrel
    checks += 1
    if a is None or b is None or (isinstance(a, float) and math.isnan(a)) or (isinstance(b, float) and math.isnan(b)): ok = (a is None or (isinstance(a, float) and math.isnan(a))) and (b is None or (isinstance(b, float) and math.isnan(b))) or a == b
    else:
        d = abs(a - b); rel = d / max(abs(b), 1.0); ok = d <= absfloor or rel <= tol
        if ok: maxrel = max(maxrel, rel)
    if not ok: fails.append(f'{name}: app {a} vs independent {b}')


def eq(name, a, b):
    global checks
    checks += 1
    if a != b: fails.append(f'{name}: app {a!r} vs independent {b!r}')


def money(t):
    t = t.replace('$', '').replace(',', '').strip(); neg = t.startswith('(') or t.startswith('-'); t = t.strip('()-')
    try: v = float(t)
    except Exception: return None
    return -v if neg else v


def shown(name, txt, exact):
    global checks
    checks += 1; v = money(txt)
    if v is None or abs(v - exact) > 0.5000001: fails.append(f'{name}: page shows {txt!r}, independent {exact:,.2f}')


SHORT = ('accrue', 'compound', 'call'); REDEEM = ('proceeds', 'guarantee', 'contribution')

for d in data:
    s = d['s']; nm = d['name']; K = d['K']; D = d['debt']; rows = d['rows']; base = d['base']
    hold = max(1, math.floor(N(s, 'holdYears') * 12 + 0.5)); cv = M.conv(s)
    # ---- sizing (the senior loan is the engine's: validated in the debt and Sources & Uses references)
    loan = D['loan']; ltv_value = D['ltvValue']
    price = N(s, 'purchasePrice'); acqpct = N(s, 'acqFeePct') if s.get('acqFeePct') not in (None, '') else N(s, 'acquisitionFeePct')
    basis = price * (1 + N(s, 'closingCostsPct') + acqpct); fee = D['seniorEquity'] - 0  # senior equity = basis + fee - loan
    sen_fee = D['seniorEquity'] - basis + loan
    mz = N(s, 'mezzAmount') if N(s, 'mezzAmount') > 0 else (max(0.0, N(s, 'mezzCLTV') * ltv_value - loan) if N(s, 'mezzCLTV') > 0 else 0.0)
    mz = math.floor(mz / 1000) * 1000; mzfee = mz * max(0.0, N(s, 'mezzOrigFee'))
    need = max(0.0, basis + sen_fee + mzfee - loan - mz)
    pf = min(N(s, 'prefAmount'), need) if N(s, 'prefAmount') > 0 else (need * min(1.0, N(s, 'prefPct')) if N(s, 'prefPct') > 0 else 0.0)
    pf = math.floor(pf / 1000) * 1000; active = mz > 0 or pf > 0
    eq(nm + ' stack active', bool(K['active']), active)
    if active:
        close(nm + ' mezzanine', K['mezz'], mz, 1e-12, 0.5); close(nm + ' preferred', K['pref'], pf, 1e-12, 0.5); close(nm + ' mezzanine fee', K['mezzFee'], mzfee, 1e-9, 1e-4)
        close(nm + ' common equity', D['equity'], D['seniorEquity'] + mzfee - mz - pf, 1e-9, 1e-4)
        if loan > 0 and ltv_value > 0: close(nm + ' combined LTV', K['cltv'], (loan + mz) / ltv_value)
    # ---- the mezzanine schedule
    cur = max(0.0, N(s, 'mezzRate')); pik = max(0.0, N(s, 'mezzPikRate'))
    mterm = min(hold, math.floor(N(s, 'mezzTerm') * 12 + 0.5)) if N(s, 'mezzTerm') > 0 else hold
    mb = mz; mezz_paid = []
    for m in range(1, hold + 1):
        intr = pk = pay = 0.0
        if mb > 0 and m <= mterm:
            intr = mb * cur / 12; pk = mb * pik / 12; mb += pk
            if m == mterm: pay = mb; mb = 0.0
        mezz_paid.append(intr + pay)
        if active and mz > 0:
            kr = K['rows'][m - 1]
            close(f'{nm} mezzanine interest m{m}', kr['mezzInterest'], intr); close(f'{nm} mezzanine PIK m{m}', kr['mezzPik'], pk); close(f'{nm} mezzanine payoff m{m}', kr['mezzPayoff'], pay)
    if active and mz > 0 and loan > 0 and D['pmt'] > 0:
        close(nm + ' combined DSCR', K['combinedDscr'], D['dscrNoi'] / ((D['pmt'] + (mz * cur / 12)) * 12), 1e-9, 1e-6)
    # ---- the preferred ledger
    T = d['treat']; shortfall = s.get('prefShortfall') if s.get('prefShortfall') in SHORT else 'accrue'; redemption = s.get('prefRedemption') if s.get('prefRedemption') in REDEEM else 'proceeds'
    eq(nm + ' shortfall treatment', T['shortfall'], shortfall); eq(nm + ' redemption treatment', T['redemption'], redemption)
    pc = max(0.0, N(s, 'prefCurrentRate')); pa = max(0.0, N(s, 'prefAccrualRate')); mm = N(s, 'prefMinMultiple') if N(s, 'prefMinMultiple') > 0 else 0.0
    owed = pf; unpaid = 0.0; paid_total = 0.0
    S = dict(capital=pf, currentDue=0.0, currentPaid=0.0, accrued=0.0, compounded=0.0, unpaidReturnAtSale=0.0, redemptionClaim=0.0, redemptionPaid=0.0, fromProceeds=0.0, byGuarantee=0.0, byCommon=0.0, loss=0.0, commonCalls=0.0, minMultipleTopUp=0.0)
    prefpaid = []; prefguar = []
    for m in range(1, hold + 1):
        avail = base[m - 1] - mezz_paid[m - 1]; pp = pg = 0.0
        if pf > 0 and (owed > 0 or unpaid > 0):
            cash = max(0.0, avail); due = pf * pc / 12; ac = owed * pa / 12; owed += ac; S['accrued'] += ac; S['currentDue'] += due
            want = due + (unpaid if shortfall == 'accrue' else 0.0)
            c = due if shortfall == 'call' else min(cash, want); short = 0.0 if shortfall == 'call' else want - c
            if shortfall == 'call': S['commonCalls'] += max(0.0, due - cash)
            if shortfall == 'accrue': unpaid = short
            elif shortfall == 'compound': owed += short; S['compounded'] += short
            paid_total += c; S['currentPaid'] += c; redeem = 0.0
            if m == hold:
                left = max(0.0, cash - c); claim = owed + unpaid; top = max(0.0, mm * pf - paid_total - claim) if mm else 0.0; R = claim + top; pay = R; g = 0.0; loss = 0.0
                if redemption == 'proceeds': pay = min(R, left); loss = R - pay
                elif redemption == 'guarantee': g = max(0.0, R - left)
                S['unpaidReturnAtSale'] = unpaid; S['redemptionClaim'] = R; S['redemptionPaid'] = pay; S['fromProceeds'] = min(pay, left); S['byGuarantee'] = g
                S['byCommon'] = max(0.0, R - left) if redemption == 'contribution' else 0.0; S['loss'] = loss; S['minMultipleTopUp'] = top
                redeem = pay; pg = g; owed = 0.0; unpaid = 0.0
            pp = c + redeem
        prefpaid.append(pp); prefguar.append(pg)
    if pf > 0 and d['pref']:
        for k, v in S.items(): close(f'{nm} preferred ledger {k}', d['pref'][k], v, 1e-9, 1e-3)
    elif pf > 0: fails.append(nm + ': no preferred ledger returned')
    # ---- the common equity's cash flow and returns
    eqdraw = D['equity'] + N(s, 'rateCapCost'); close(nm + ' closing draw', d['eqDraw'], eqdraw, 1e-9, 1e-4)
    xv = [-eqdraw]; contrib = 0.0; dist = 0.0
    for m in range(1, hold + 1):
        r = rows[m - 1]; before = base[m - 1] - (mezz_paid[m - 1] if active else 0.0)
        other = before - prefpaid[m - 1] + prefguar[m - 1]; draw = eqdraw if m == 1 else 0.0; cf = other - draw
        close(f'{nm} month {m} mezzanine paid', r['mezzPaid'], mezz_paid[m - 1] if active else 0.0, 1e-9, 1e-3); close(f'{nm} month {m} preferred paid', r['prefPaid'], prefpaid[m - 1], 1e-9, 1e-3)
        close(f'{nm} month {m} guarantee', r['prefGuar'], prefguar[m - 1], 1e-9, 1e-3); close(f'{nm} month {m} common cash flow', r['cf'], cf, 1e-9, 1e-3)
        close(f'{nm} month {m} contribution', r['wfContrib'], draw + max(0.0, -other), 1e-9, 1e-3); close(f'{nm} month {m} distribution', r['wfDist'], max(0.0, other), 1e-9, 1e-3)
        xv.append(other); contrib += draw + max(0.0, -other); dist += max(0.0, other)
    dts = [date.fromisoformat(x) for x in d['xd']]
    irr = M.xirr(xv, dts); close(nm + ' common IRR', d['irr'], irr, 1e-6, 1e-7)
    close(nm + ' contributed equity', d['contrib'], contrib, 1e-9, 1e-3); close(nm + ' distributions', d['dist'], dist, 1e-9, 1e-3); close(nm + ' multiple', d['moic'], dist / contrib if contrib else 0.0, 1e-9, 1e-9)
    if d['wf']: close(nm + ' partners\' contributions equal the common contributions', abs(d['wf']['lp']) + abs(d['wf']['gp']), contrib, 1e-7, 1.0)
    # ---- the page
    if pf > 0:
        key = next((k for k in d['page']['T'] if k.startswith('Preferred equity: what is owed')), None)
        if key is None: fails.append(nm + ': the ledger table is missing from Deal Underwrite')
        else:
            tab = {r[0].replace(' ', '').strip(): r for r in d['page']['T'][key][1:]}
            for lab, k in (('Capital', 'capital'), ('Current return due', 'currentDue'), ('Current return paid', 'currentPaid'), ('Accruing return added', 'accrued'), ('Redemption claimed at the sale', 'redemptionClaim'), ('paid from the sale proceeds', 'fromProceeds'), ('paid by the sponsor guarantee', 'byGuarantee'), ('funded by the common equity', 'byCommon'), ("unpaid: the holder's loss", 'loss')):
                if lab in tab: shown(f'{nm} page {lab}', tab[lab][1], S[k])
                else: fails.append(f'{nm}: the page has no row {lab!r}')
            for lab, k, thr in (('Unpaid current return compounded', 'compounded', 0.5), ('Accrued but unpaid return at the sale', 'unpaidReturnAtSale', 0.5), ('Top-up to the minimum multiple', 'minMultipleTopUp', 0.5), ('Common equity called for current pay', 'commonCalls', None)):
                present = lab in tab
                if thr is not None:
                    eq(f'{nm} page shows {lab!r} only when it is over $0.50', present, S[k] > thr)
                if present: shown(f'{nm} page {lab}', tab[lab][1], S[k])
print(f'{len(data)} deals, {checks:,} checks')
for n in notes: print('NOTE ' + n)
if fails:
    print(f'FAIL: {len(fails)} differences'); [print('  ' + f) for f in fails[:60]]; sys.exit(1)
print(f'PASS: {checks:,} checks, no differences; largest relative difference {maxrel:.1e}')
