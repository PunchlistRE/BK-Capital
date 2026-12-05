#!/usr/bin/env python3
"""Independent model of development Sources & Uses and the construction facility for audit/su_dev_run.js, written from the documented rules
(audit/FUNDING_RECONCILIATION.md, docs) and not from the app's code.

  Budget      land (or the residual land override) + closing and acquisition fees on the land + predevelopment carry + hard cost (per-SF line x GSF plus its contingency)
              + soft cost (per-SF line x GSF plus FF&E per unit) + the lease-up operating deficit
  Facility    commitment = the lowest of: LTC x (cost + legal) / (1 - LTC x (fee factor + interest factor)) and LTV x stabilized value, rounded down to $1,000
              (or a fixed amount); the interest factor is utilization x rate x the accrual months / 12; fees = commitment x (origination + cap cost + guaranty) + legal, paid in month preMo + 1
              the balance ceiling is the larger of the commitment and the ceiling input; equity-first target = the input, or cost + fees + estimated interest - commitment
  Each month  the need (land, hard, soft, lease-up deficit, fees, unused-commitment fee, reserves funded) less the operating reserve drawn is paid by equity until the target is met,
              then by facility draws (within the commitment and the ceiling), and what is left is equity overflow. Interest on the opening balance is capitalized up to the ceiling,
              the rest is paid currently, by the interest reserve first and then by equity.
  Page        every line of the Sources & Uses tables is one of those figures, and Sources = Uses
The monthly cost SCHEDULE (the draw curves) and the lease-up deficit are taken from the engine as given, and tied back to the budget totals: they are covered by the development tests, not here.

    python3 audit/su_dev_ref.py su_dev.json        (exit 1 on any difference)"""
import json, math, sys

data = json.load(open(sys.argv[1])); checks = 0; fails = []; maxrel = 0.0; notes = []; lv_bound = []; val_diff = []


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


jsround = lambda x: math.floor(x + 0.5)

for d in data:
    nm = d['name']
    if 'error' in d: fails.append(f'{nm}: the page failed: {d["error"]}'); continue
    s = d['s']; X = d['x']; mo = d['months']; FS = d['fs']; P = d['page']
    # ---- the budget
    land = N(s, 'residualLandValue') if N(s, 'landOverrideOn') else N(s, 'purchasePrice')
    acq_pct = N(s, 'acqFeePct') if s.get('acqFeePct') not in (None, '') else N(s, 'acquisitionFeePct')
    close_c = land * N(s, 'closingPct'); acq = land * acq_pct; pre = N(s, 'predevCarry')
    gsf = N(s, 'gsf'); units = N(s, 'units')
    close(nm + ' land', X['land'], land); close(nm + ' closing costs', X['close'], close_c); close(nm + ' acquisition fee', X['acq'], acq); close(nm + ' predevelopment carry', X['pre'], pre)
    if str(s.get('devBudgetMode')).upper() == 'PSF':
        hard = gsf * N(s, 'hardPsf') * (1 + N(s, 'hardContPct')); soft = gsf * N(s, 'softPsf') + units * N(s, 'ffePerUnit')
        close(nm + ' hard cost budget', X['hard'], hard); close(nm + ' soft cost budget', X['soft'], soft)
    elif N(s, 'sourceConstruction') > 0:
        close(nm + ' hard + soft equal the source construction budget', X['hard'] + X['soft'], N(s, 'sourceConstruction'), 1e-9, 1.0)
    hard, soft = X['hard'], X['soft']
    lease_def = sum(m['lease'] for m in mo)
    close(nm + ' lease-up deficit equals the schedule', X['leaseDef'], lease_def, 1e-9, 0.01)
    unlev = land + close_c + acq + pre + hard + soft + X['leaseDef']
    close(nm + ' cost before financing', X['unlev'], unlev, 1e-9, 0.01)
    # the schedule ties back to the budget
    close(nm + ' schedule hard', sum(m['hard'] for m in mo), hard, 1e-9, 0.01); close(nm + ' schedule soft', sum(m['soft'] for m in mo), soft, 1e-9, 0.01)
    close(nm + ' schedule land and fees in month 1', mo[0]['land'], land + close_c + acq + pre, 1e-9, 0.01)
    # ---- the facility
    stab = X['stab']; hold = X['hold']; pre_mo = X['preMo']; rate = max(0.0, N(s, 'conRate'))
    fee_fac = max(0.0, N(s, 'conOrigFee') + N(s, 'conCapCost') + N(s, 'guarantyFeePct'))
    payoff = stab if N(s, 'refiAtStab') else hold
    accr = max(3, jsround((min(payoff, stab) - (pre_mo + 1) + 1) * 0.7)); int_fac = max(0.0, N(s, 'conUtil')) * rate * accr / 12
    legal = N(s, 'lenderLegal'); U0 = unlev + legal; ltc = N(s, 'conLTC'); ltv = N(s, 'conLTV')
    stab_val = d['noi'] / N(s, 'exitCap') if N(s, 'exitCap') > 0 else 0.0
    if abs(X['stabVal'] - stab_val) > 0.01: val_diff.append(nm)
    if ltv > 0 and ltv * stab_val < commit_ltc: lv_bound.append(nm)
    commit_ltc = ltc * U0 / (1 - ltc * (fee_fac + int_fac)) if ltc > 0 and ltc * (fee_fac + int_fac) < 1 else 0.0
    commit_ltv = ltv * stab_val if ltv > 0 else math.inf
    cap_a = commit_ltc if ltc > 0 else math.inf; raw = min(cap_a, commit_ltv)
    commit_calc = max(0.0, math.floor(raw / 1000) * 1000) if math.isfinite(raw) else 0.0
    fixed = max(0.0, N(s, 'conFixedAmt')); ceil = max(0.0, N(s, 'conCeiling')); eqfirst = max(0.0, N(s, 'conEquityFirst')); unused_pct = max(0.0, N(s, 'conUnusedFeePct'))
    commit = fixed if fixed > 0 else commit_calc; bal_cap = max(commit, ceil)
    upfront = commit * fee_fac + legal; est_int = commit * int_fac
    eq_target = eqfirst if eqfirst > 0 else (max(0.0, unlev + upfront + est_int - commit) if commit > 0 else 9.9e14)
    close(nm + ' commitment', X['commit'], commit, 1e-12, 0.5); close(nm + ' balance ceiling', X['balCap'], bal_cap, 1e-12, 0.5)
    close(nm + ' estimated interest', X['estInt'], est_int, 1e-9, 0.01); close(nm + ' equity-first target', X['eqTarget'], eq_target, 1e-9, 0.01)
    # ---- the month-by-month funding
    res = {}
    for r in d['resList']: res.setdefault(r['mo'], []).append(r)
    op_bal = int_bal = held_bal = 0.0; prin = bal = cum_eq = 0.0; unused_t = cap_int_t = overflow_t = res_funded = res_drawn = 0.0
    sums = dict(eq=0.0, draw=0.0, capint=0.0, excess=0.0, resint=0.0, reslease=0.0, overflow=0.0)
    for m in mo:
        k = m['mo']; unused = max(0.0, commit - prin) * unused_pct / 12 if (unused_pct > 0 and commit > 0 and k >= pre_mo + 1 and k <= stab and k < payoff) else 0.0
        rf = 0.0
        for r in res.get(k, []):
            rf += r['amount']
            if r['use'] == 'operating': op_bal += r['amount']
            elif r['use'] == 'interest': int_bal += r['amount']
            else: held_bal += r['amount']
        res_funded += rf
        res_lease = min(m['lease'], op_bal); op_bal -= res_lease
        need = m['land'] + m['hard'] + m['soft'] + m['lease'] + m['fees'] + unused + rf; fund_need = need - res_lease
        e = min(fund_need, max(0.0, eq_target - cum_eq)); cum_eq += e
        beg = bal; live = commit > 0 and k < payoff
        interest = beg * rate / 12 if (commit > 0 and k <= stab and k < payoff) else 0.0
        capint = min(interest, max(0.0, bal_cap - beg)); excess = max(0.0, interest - capint)
        draw = min(max(0.0, fund_need - e), max(0.0, commit - prin), max(0.0, bal_cap - beg - capint)) if live else 0.0
        overflow = max(0.0, fund_need - e - draw); resint = min(excess, int_bal); int_bal -= resint
        res_drawn += res_lease + resint; bal = beg + capint + draw; prin += draw; cap_int_t += capint; overflow_t += overflow + excess - resint; unused_t += unused
        for key, v in (('eq', e), ('draw', draw), ('capint', capint), ('excess', excess), ('resint', resint), ('reslease', res_lease), ('overflow', overflow)): sums[key] += v
        for key, v in (('need', need), ('eq', e), ('beg', beg), ('capInt', capint), ('excess', excess), ('loanDraw', draw), ('overflow', overflow), ('end', bal), ('unused', unused), ('resLease', res_lease), ('resInt', resint)):
            close(f'{nm} month {k} {key}', m[key], v, 1e-9, 0.01)
    close(nm + ' fees in the cost', X['upfrontFees'], upfront + unused_t, 1e-9, 0.01); close(nm + ' capitalized interest', X['actualCapInt'], cap_int_t, 1e-9, 0.01)
    close(nm + ' equity in total', X['equityTotal'], cum_eq + overflow_t, 1e-9, 0.01); close(nm + ' reserves funded', X['resFunded'], res_funded, 1e-9, 0.01)
    close(nm + ' reserves drawn', X['resDrawn'], res_drawn, 1e-9, 0.01); close(nm + ' reserves released', X['resRelease'], op_bal + int_bal + held_bal, 1e-9, 0.01)
    if bal > bal_cap + 0.01 and commit > 0: fails.append(f'{nm}: facility balance above the ceiling')
    if prin > commit + 0.01: fails.append(f'{nm}: principal above the commitment')
    # ---- Sources & Uses
    uses = [('Land / Purchase Price', land), ('Closing / Diligence Costs', close_c), ('Acquisition Fee', acq)]
    if pre > 0.5: uses.append(('Predevelopment Carry', pre))
    uses += [('Hard Costs', hard), ('Soft Costs', soft)]
    if X['leaseDef'] > 0.5: uses.append(('Lease-Up Operating Deficit', X['leaseDef']))
    uses += [('Construction Facility Fees (origination and unused commitment)', upfront + unused_t), ('Capitalized Construction Interest', cap_int_t), ('Interest Beyond the Facility Limit (paid currently)', sums['excess'])]
    if res_funded > 0.5: uses.append(('Initial Reserves Funded', res_funded))
    eq_int = sums['excess'] - sums['resint']
    srcs = [('Construction Facility - draws', sums['draw']), ('Construction Facility - capitalized interest', cap_int_t), ('Equity - equity-first funding', sums['eq'])]
    if abs(sums['overflow']) > 0.5: srcs.append(('Equity - cost overflow beyond the commitment', sums['overflow']))
    if abs(eq_int) > 0.5: srcs.append(('Equity - interest beyond the facility limit, after the interest reserve' if sums['resint'] > 0.5 else 'Equity - interest beyond the facility limit', eq_int))
    if sums['reslease'] > 0.5: srcs.append(('Initial reserves - drawn for the lease-up operating shortfall', sums['reslease']))
    if sums['resint'] > 0.5: srcs.append(('Initial reserves - drawn for interest beyond the facility limit', sums['resint']))
    tu = sum(v for _, v in uses); ts = sum(v for _, v in srcs)
    close(nm + ' sources equal uses (independent)', ts, tu, 1e-9, 0.01)
    F_uses = {a: b for a, b in FS['uses']}; F_src = {a: b for a, b in FS['sources']}
    eq(nm + ' funding summary use lines', sorted(F_uses), sorted(a for a, _ in uses)); eq(nm + ' funding summary source lines', sorted(F_src), sorted(a for a, _ in srcs))
    for a, v in uses:
        if a in F_uses: close(nm + ' use ' + a, F_uses[a], v, 1e-9, 0.01)
    for a, v in srcs:
        if a in F_src: close(nm + ' source ' + a, F_src[a], v, 1e-9, 0.01)
    close(nm + ' total uses', FS['totalUses'], tu, 1e-9, 0.01); close(nm + ' total sources', FS['totalSources'], ts, 1e-9, 0.01)
    equity = sums['eq'] + sums['overflow'] + eq_int
    close(nm + ' equity at funding', FS['equity'], equity, 1e-9, 0.01); close(nm + ' engine equity equals the schedule', FS['engineEquity'], X['equityTotal'], 1e-9, 0.01)
    close(nm + ' facility', FS['loan'], sums['draw'] + cap_int_t, 1e-9, 0.01)
    for t in FS['ties']: eq(nm + ' tie ' + t['id'], t['ok'], True)
    # the page
    pg_u = next(v for k, v in P.items() if k.startswith('Sources & Uses - Active Deal')); pg_s = P['Sources']
    rows_u = {r[0]: r[1] for r in pg_u if len(r) == 2 and r[0] != 'Uses' and not r[0].startswith('TOTAL')}; rows_s = {r[0]: r[1] for r in pg_s if len(r) == 2 and r[0] != 'Sources' and not r[0].startswith('TOTAL')}
    eq(nm + ' page uses lines', sorted(rows_u), sorted(a for a, _ in uses)); eq(nm + ' page sources lines', sorted(rows_s), sorted(a for a, _ in srcs))
    for a, v in uses:
        if a in rows_u: shown(nm + ' page use ' + a, rows_u[a], v)
    for a, v in srcs:
        if a in rows_s: shown(nm + ' page source ' + a, rows_s[a], v)
    for tab, tot in ((pg_u, tu), (pg_s, ts)):
        t = [r for r in tab if r[0].startswith('TOTAL')]
        if t: shown(nm + ' page ' + t[0][0], t[0][1], tot)
notes.append(f'{len(lv_bound)} deals have a facility bound by loan to value, the rest by loan to cost or a fixed amount')
notes.append(f'{len(val_diff)} deals: the facility\'s loan-to-value test uses Year-1 NOI / exit cap, while the takeout\'s stabilized value (shown on the Debt page) uses NOI at stabilization; two different values for the same name (owner decision)')
print(f'{len(data)} development deals, {checks:,} checks')
for n in notes: print('NOTE ' + n)
if fails:
    print(f'FAIL: {len(fails)} differences'); [print('  ' + f) for f in fails[:60]]; sys.exit(1)
print(f'PASS: {checks:,} checks, no differences; largest relative difference {maxrel:.1e}')
