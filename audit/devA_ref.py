#!/usr/bin/env python3
"""Independent model of the development COST SCHEDULE, LEASE-UP DEFICIT, CONSTRUCTION-INTEREST ESTIMATE and FORWARD NOI (Development Stage A), for audit/devA_run.js.
Written from the documented rules (docs/DEV_COVENANT_REFERENCE_PROPOSAL.md D1 to D7, the Development page and the Excel-parity comments' stated rules) and the deal inputs alone.
It does not read src/, and it does not call any page helper. Only the deal inputs and, for comparison afterward, the engine's answers come from the page.

Reused independent reference (provenance in docs/DEV_COVENANT_REFERENCE_PROPOSAL.md section 1): audit/rentroll_ref.py year1(), the year-1 operating statement rebuilt from the inputs
(imports json, math, sys, datetime only; mutation-tested in #354). The development deals here use the average-rent statement, which that reference covers.

Rules recomputed
  windows      pre-development = round(predevMonths); construction = round(constructionMonths); lease-up = round(leaseupMonths); CO month = pre + construction; stabilization = max(CO + lease-up, 1);
               hold = max(1, round(holdYears x 12)); a 0-month construction window is one month at the first construction month; the 10% close-out lands in one month when there is no lease-up.
  budget       PSF: hard = GSF x $/SF, contingency = hard x %, soft = GSF x $/SF, FF&E = units x $/unit. LINES: the entered lines with an amount. SOURCE: 14 trade lines ($/GSF x GSF x k), then general
               conditions, contractor fee, risk and bonds, contingency, each on the running subtotal; the soft-cost ladder; k solves total cost = the source budget (solved here by bisection).
  curves (D1)  straight line = 1/length across the window. S-curve = increments of a normal distribution centred on the window, spread = window / steepness, truncated and rescaled so the shares add to 1.
  timing (D2)  with no line items, hard cost follows the hard curve over the construction window; soft cost = 28% pre-development + 62% construction (90% when there is no pre-development) + 10% lease-up,
               the 10% in the close-out month when there is no lease-up. With line items each line follows its own window and curve (defaults: hard and contingency the construction window, FF&E its last
               three months, soft cost month 1 to completion).
  beyond sale (D3) anything not yet spent in the sale month is spent in the sale month.
  lease-up (D4) deficit = max(0, -sum of NOI after reserves over the lease-up months); occupancy = pre-leased + (1 - pre-leased) x j / months; revenue and the management fee scale with occupancy, the
               other expenses and reserves do not; funded straight line over the lease-up months after the CO month.
  interest (D5, D7) estimated accrual months = max(3, round(0.7 x (months from the first construction month to the earlier of stabilization and the payoff))); interest accrues and is capitalized
               only while the month is at or before stabilization and before the payoff.
  forward NOI (D6) the twelve months after stabilization, each at the base NOI grown by operating year, operating year = ceil((month - stabilization + 1) / 12) (the monthly cash flow's year boundary).

TWO RUNS per deal. EXACT uses math.erf; the cost schedule must agree with the engine within the derived bound for the engine's published approximation of the normal curve
(A&S 7.1.26, |erf error| <= 1.5e-7, so |CDF error| <= 7.5e-8; share error <= 1.5e-7 (1 + share) / den, den = 1 - 2 Phi(-steepness/2)). PAIRED uses the same published approximation,
and EVERYTHING must then agree at 1e-9: the approximation never excuses a downstream difference.

    python3 audit/devA_ref.py devA.json        (exit 1 on any difference)"""
import json, math, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rentroll_ref as RR

data = json.load(open(sys.argv[1])); checks = 0; fails = []; maxrel = 0.0; shape = {}; notes = {}
DELTA = 7.5e-8   # |normal CDF error| of the published approximation


def N(s, k, d=0.0):
    v = s.get(k)
    if v in (None, ''): return d
    try:
        f = float(v)
        return f if math.isfinite(f) else d
    except Exception: return d


def jround(x): return math.floor(x + 0.5)


def phi_exact(z): return 0.5 * (1 + math.erf(z / math.sqrt(2)))


def phi_approx(z):
    # the published approximation (Abramowitz and Stegun 7.1.26), used only in the PAIRED run
    x = z / math.sqrt(2); sg = -1 if x < 0 else 1; a = abs(x); t = 1 / (1 + .3275911 * a)
    y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - .284496736) * t + .254829592) * t * math.exp(-a * a)
    return 0.5 * (1 + sg * y)


def share(month, start, length, method, steep, phi):
    start = jround(float(start or 0)); length = jround(float(length or 0))
    if length <= 0 or month < start or month > start + length - 1: return 0.0
    if str(method or '').lower().startswith('s-'):
        d = max(.0001, float(steep) if steep else 1.0); sig = length / d; k = month - start + 1
        den = 1 - 2 * phi(0 - length / 2 / sig)
        return max(0.0, (phi(k - length / 2 and (k - length / 2) / sig) - phi((k - 1 - length / 2) / sig)) / den) if den else 1.0 / length
    return 1.0 / length


def share_bound(month, start, length, method, steep):
    """derived bound on |engine share - exact share| for one line (0 for straight lines)"""
    start = jround(float(start or 0)); length = jround(float(length or 0))
    if length <= 0 or month < start or month > start + length - 1: return 0.0
    if not str(method or '').lower().startswith('s-'): return 0.0
    d = max(.0001, float(steep) if steep else 1.0); den = 1 - 2 * phi_exact(-d / 2)
    sh = share(month, start, length, method, steep, phi_exact)
    return 1.5e-7 * (1 + sh) / den if den > 1e-9 else 1.0


def close(name, a, b, tol=1e-9, absfloor=1e-6, bound=0.0):
    global checks, maxrel
    checks += 1
    if a is None or b is None: ok = a == b
    else:
        d = abs(a - b); rel = d / max(abs(b), 1.0); ok = d <= absfloor + bound or rel <= tol
        if ok and not bound: maxrel = max(maxrel, rel)
    if not ok: fails.append(f'{name}: app {a} vs independent {b}')


# ---------------------------------------------------------------- budget
def hard_ladder(s, gsf, k):
    scn = 1 + N(s, 'scnHardPct')
    trades = ['hc_demo', 'hc_sitework', 'hc_excavation', 'hc_parking', 'hc_podium', 'hc_envelope', 'hc_roofing', 'hc_mep', 'hc_elevators', 'hc_partitions', 'hc_unitint', 'hc_amenity', 'hc_commshell', 'hc_landscape']
    sub = sum(gsf * N(s, t) * scn * k for t in trades)
    gc = sub * N(s, 'hardGCPct'); fee = (sub + gc) * N(s, 'hardContractorFeePct'); bonds = (sub + gc + fee) * N(s, 'hardRiskBondsPct')
    cont = (sub + gc + fee + bonds) * N(s, 'hardContPct')
    return sub + gc + fee + bonds + cont


def soft_ladder(s, gsf, hard_total, price, k):
    scn = 1 + N(s, 'scnSoftPct'); retail = N(s, 'commercialArea') or gsf; units = N(s, 'units')
    gsf_rates = ['sc_civil', 'sc_environmental', 'sc_entitlement', 'sc_permits', 'sc_legal', 'sc_retaxconst', 'sc_ocip', 'sc_marketing', 'sc_testing', 'sc_sustainability', 'sc_technology']
    sub = hard_total * N(s, 'sc_ae') + sum(gsf * N(s, r) * scn * k for r in gsf_rates) + retail * N(s, 'sc_ti') * scn * k + units * N(s, 'sc_ffe') * scn * k + price * N(s, 'sc_title') + hard_total * N(s, 'cmFeePct')
    dev = N(s, 'devFeePct') * (hard_total + sub); cont = (sub + dev) * N(s, 'softContPct')
    return sub + dev + cont


def budget(s, gsf, units, price):
    mode = str(s.get('devBudgetMode') or '').upper()
    if mode in ('PSF', 'LINES'):
        if mode == 'PSF':
            hard = gsf * N(s, 'hardPsf'); rows = [('hard', hard), ('cont', hard * N(s, 'hardContPct')), ('soft', gsf * N(s, 'softPsf')), ('ffe', units * N(s, 'ffePerUnit'))]
            rows = [dict(cls=c, amount=a, start=None, len=None, method=None, rate=None) for c, a in rows if a > 0]
        else:
            rows = []
            for l in (s.get('budgetLines') or []):
                a = N(l or {}, 'amount')
                if not l or not a > 0: continue
                blank = lambda v: v in ('', None)
                cls = l.get('cls') if l.get('cls') in ('hard', 'cont', 'soft', 'ffe') else 'hard'
                rows.append(dict(cls=cls, amount=a, start=None if blank(l.get('start')) else max(1, jround(N(l, 'start'))), len=None if blank(l.get('len')) else max(1, jround(N(l, 'len'))),
                                 method=None if blank(l.get('method')) else str(l.get('method')), rate=None if blank(l.get('rate')) else N(l, 'rate')))
        hard = sum(r['amount'] for r in rows if r['cls'] in ('hard', 'cont')); soft = sum(r['amount'] for r in rows if r['cls'] in ('soft', 'ffe'))
        return hard, soft, rows, 1.0
    target = N(s, 'sourceConstruction')
    if mode == 'SOURCE' and target > 0:
        f = lambda k: hard_ladder(s, gsf, k) + soft_ladder(s, gsf, hard_ladder(s, gsf, k), price, k)
        lo, hi = -1e4, 1e4
        for _ in range(200):
            mid = (lo + hi) / 2
            if f(mid) < target: lo = mid
            else: hi = mid
        k = (lo + hi) / 2
    else: k = 1.0
    h = hard_ladder(s, gsf, k)
    return h, soft_ladder(s, gsf, h, price, k), None, k


def run(deal, phi, label):
    s = deal['s']; X = deal['x']; nm = deal['name'] + ' [' + label + ']'
    pre = max(0, jround(N(s, 'predevMonths'))); con = max(0, jround(N(s, 'constructionMonths'))); lu = max(0, jround(N(s, 'leaseupMonths'))); co = pre + con
    stab = max(co + lu, 1); hold = max(1, jround(N(s, 'holdYears', 5) * 12))
    for k, v in (('preMo', pre), ('conMo', con), ('luMo', lu), ('co', co), ('stab', stab), ('hold', hold)): close(nm + ' window ' + k, X[k], v)
    gsf = N(s, 'gsf'); units = N(s, 'units')
    land = N(s, 'residualLandValue') if N(s, 'landOverrideOn') else N(s, 'purchasePrice')
    fee = N(s, 'acqFeePct') if s.get('acqFeePct') not in (None, '') else (N(s, 'acquisitionFeePct') if s.get('acquisitionFeePct') not in (None, '') else 0)
    close_c = land * N(s, 'closingPct'); acq = land * fee; predev = N(s, 'predevCarry')
    close(nm + ' land', X['land'], land); close(nm + ' closing', X['close'], close_c); close(nm + ' acquisition fee', X['acq'], acq); close(nm + ' predevelopment carry', X['pre'], predev)
    hard, soft, rows, k = budget(s, gsf, units, land)
    close(nm + ' hard cost total', X['hard'], hard); close(nm + ' soft cost total', X['soft'], soft)
    if rows is None and str(s.get('devBudgetMode') or '').upper() == 'SOURCE' and N(s, 'sourceConstruction') > 0: close(nm + ' calibration factor', X['calibK'], k, 1e-8)
    # lease-up deficit
    # development deals resolve to the legacy conventions (audit/model.py: "Development deals are out of scope: the app resolves them to the legacy conventions"): bad debt on gross rent
    s_leg = dict(s); s_leg['cvBadDebtBasis'] = 'legacy'; st = RR.year1(s_leg); c = deal['c']
    for kk in ('egi', 'total', 'mgmt', 'noi', 'after'): close(nm + ' year-1 statement ' + kk, c[kk], st[kk])
    ramp = []; pre_l = max(0.0, min(1.0, N(s, 'preleasedPct'))); mgp = N(s, 'mgmtPct'); resv = N(s, 'reserves'); fixed = st['total'] - st['mgmt']
    for j in range(lu):
        occ = min(1.0, pre_l + (1 - pre_l) * j / lu); egi = st['egi'] * occ / 12; mg = egi * mgp; noi = egi - fixed / 12 - mg
        ramp.append(dict(mo=co + j, occ=occ, egi=egi, noi=noi, after=noi - resv / 12))
    lease_def = max(0.0, -sum(r['after'] for r in ramp)) if lu > 0 else 0.0
    close(nm + ' lease-up months', len(X['ramp']), len(ramp))
    for i, r in enumerate(ramp[:len(X['ramp'])]):
        for kk in ('mo', 'occ', 'egi', 'noi', 'after'): close(nm + f' lease-up month {r["mo"]} {kk}', X['ramp'][i][kk], r[kk])
    close(nm + ' lease-up deficit', X['leaseDef'], lease_def)
    close(nm + ' unlevered cost', X['unlev'], land + close_c + acq + predev + hard + soft + lease_def)
    # the monthly schedule
    con_start = pre + 1; con_len = max(1, con); closeout = -1 if lu > 0 else (co if con > 0 else pre + 1); sweep = hold
    hm, hs = s.get('hardCurveMethod'), s.get('softConMethod'); hst, sst = s.get('hardCurveSteepness'), s.get('softConSteepness')
    lines = []   # (side, amount, start, len, method, steep)
    if rows is not None:
        for r in rows:
            side = 'hard' if r['cls'] in ('hard', 'cont') else 'soft'
            start, ln = r['start'], r['len']
            if start is None or ln is None:
                if side == 'hard':
                    start = con_start if start is None else start; ln = con_len if ln is None else ln
                elif r['cls'] == 'ffe':
                    L = min(3, con_len); start = con_start + con_len - L if start is None else start; ln = L if ln is None else ln
                else:
                    start = 1 if start is None else start; ln = max(1, co) if ln is None else ln
            method = r['method'] or (hm if side == 'hard' else ('Straight-Line' if r['cls'] == 'ffe' else sm_(s))) or 'Straight-Line'
            rate = r['rate'] if r['rate'] is not None else ((N(s, 'hardCurveSteepness') or 7) if side == 'hard' else (N(s, 'softConSteepness') or 5))
            lines.append((side, r['amount'], start, ln, method, rate))
        if deal.get('plan'):
            close(nm + ' line count', len(deal['plan']), len(lines))
            for i, pl in enumerate(deal['plan'][:len(lines)]):
                L = lines[i]; close(nm + f' line {i} start', pl['start'], L[2]); close(nm + f' line {i} length', pl['len'], L[3]); close(nm + f' line {i} amount', pl['amount'], L[1])
                close(nm + f' line {i} rate', pl['rate'], L[5])
    cum = dict(hard=0.0, soft=0.0, lease=0.0); tot = dict(hard=0.0, soft=0.0, lease=0.0)
    for m in deal['months']:
        mo = m['mo']
        if rows is not None:
            h = sum(a * share(mo, st_, ln, me, ra, phi) for sd, a, st_, ln, me, ra in lines if sd == 'hard')
            so = sum(a * share(mo, st_, ln, me, ra, phi) for sd, a, st_, ln, me, ra in lines if sd == 'soft')
            hb = sum(a * share_bound(mo, st_, ln, me, ra) for sd, a, st_, ln, me, ra in lines if sd == 'hard')
            sb = sum(a * share_bound(mo, st_, ln, me, ra) for sd, a, st_, ln, me, ra in lines if sd == 'soft')
        else:
            h = hard * share(mo, con_start, con_len, hm, hst, phi); hb = hard * share_bound(mo, con_start, con_len, hm, hst)
            ps = share(mo, 1, pre, s.get('softPreMethod'), 1, phi) if pre > 0 else 0.0; cs = share(mo, con_start, con_len, sm_(s), sst, phi); ls = share(mo, co + 1, lu, s.get('softLeaseMethod'), 1, phi) if lu > 0 else 0.0
            so = soft * (.28 * ps + (.62 + (.28 if pre == 0 else 0)) * cs + .10 * ls)
            sb = soft * ((.28 * share_bound(mo, 1, pre, s.get('softPreMethod'), 1) if pre > 0 else 0) + (.62 + (.28 if pre == 0 else 0)) * share_bound(mo, con_start, con_len, sm_(s), sst) + (.10 * share_bound(mo, co + 1, lu, s.get('softLeaseMethod'), 1) if lu > 0 else 0))
            if lu == 0 and mo == closeout: so += soft * .10
        le = lease_def * share(mo, co + 1, lu, 'Straight-Line', 1, phi)
        cum['hard'] += h; cum['soft'] += so; cum['lease'] += le
        swept = False
        if mo == sweep:
            if hard - cum['hard'] > .01: h += hard - cum['hard']; swept = True
            if soft - cum['soft'] > .01: so += soft - cum['soft']; swept = True
            if lease_def - cum['lease'] > .01: le += lease_def - cum['lease']; swept = True
        cb = 0.0
        if label == 'exact':
            # cumulative share error is bounded by 4 delta / den per curved line; the sum over earlier months of the per-month bounds is a safe cap
            cb = 0.0
        m_h, m_s = (hb, sb)
        if label == 'exact' and mo == sweep:
            m_h = hb + sum(a * 3e-7 for sd, a, st_, ln, me, ra in lines if sd == 'hard' and str(me or '').lower().startswith('s-')) if rows is not None else hb + (hard * 3e-7 if str(hm or '').lower().startswith('s-') else 0)
            m_s = sb + (sum(a * 3e-7 for sd, a, st_, ln, me, ra in lines if sd == 'soft' and str(me or '').lower().startswith('s-')) if rows is not None else soft * 3e-7)
        bnd_h = m_h if label == 'exact' else 0.0; bnd_s = m_s if label == 'exact' else 0.0
        close(nm + f' month {mo} hard cost', m['hard'], h, bound=bnd_h); close(nm + f' month {mo} soft cost', m['soft'], so, bound=bnd_s); close(nm + f' month {mo} lease-up funding', m['lease'], le)
        tot['hard'] += m['hard']; tot['soft'] += m['soft']; tot['lease'] += m['lease']
        if label == 'exact':
            sh_h = abs(m['hard'] - h); shape['maxdollar'] = max(shape.get('maxdollar', 0.0), sh_h, abs(m['soft'] - so))
    close(nm + ' hard cost spent by the sale', tot['hard'], hard, 1e-9, 0.02 + (hard * 1e-6 if label == 'exact' else 0)); close(nm + ' soft cost spent by the sale', tot['soft'], soft, 1e-9, 0.02 + (soft * 1e-6 if label == 'exact' else 0))
    close(nm + ' lease-up deficit funded by the sale', tot['lease'], lease_def, 1e-9, 0.02)
    # interest estimate and where interest is capitalized
    payoff = stab if N(s, 'refiAtStab') else hold
    accr = max(3, jround((min(payoff, stab) - (pre + 1) + 1) * .7)); int_fac = max(0.0, N(s, 'conUtil')) * max(0.0, N(s, 'conRate')) * accr / 12
    close(nm + ' estimated interest = commitment x factor', deal['estInt'], deal['commit'] * int_fac)
    for m in deal['months']:
        mo = m['mo']
        if not (mo <= stab and mo < payoff):
            close(nm + f' month {mo} no capitalized interest after stabilization or the payoff', m['capInt'] + m['excess'], 0.0)
        if not mo < payoff: close(nm + f' month {mo} no draw at or after the payoff', m['loanDraw'], 0.0)
    # forward NOI (the monthly cash flow's operating-year boundary)
    cc = st; resv_ = max(0.0, cc['noi'] - cc['after']) if s.get('lenderNoiBasis') == 'after' else 0.0
    base = max(0.0, (N(s, 'stabilizedNOI') or cc['noi']) - resv_); g = N(s, 'noiGrowth') or N(s, 'rentGrowth')
    fwd = sum(base * (1 + g) ** (max(1, math.ceil((mo - stab + 1) / 12)) - 1) / 12 for mo in range(stab + 1, stab + 13))
    close(nm + ' forward NOI base', deal['fw']['base'], base); close(nm + ' forward NOI', deal['fw']['fwd'], fwd); close(nm + ' forward NOI growth', deal['fw']['g'], g)
    if label == 'exact':
        alt = sum(base * (1 + g) ** (max(1, math.ceil((mo - stab) / 12)) - 1) / 12 for mo in range(stab + 1, stab + 13))
        if fwd > 0: notes.setdefault('fwd', []).append((fwd - alt) / fwd)
        if rows is None and (not hst and hm and str(hm).lower().startswith('s-')): notes['blank-steepness'] = notes.get('blank-steepness', 0) + 1
        if rows is None and N(s, 'sc_ti') and not N(s, 'commercialArea'): notes['ti-gsf'] = notes.get('ti-gsf', 0) + 1
        if lu > 0 and lease_def > 0: notes['leasedef'] = notes.get('leasedef', 0) + 1
    return lease_def


def sm_(s): return s.get('softConMethod')


nstab = 0
for d in data:
    if not d['x']['isDev']: fails.append(d['name'] + ': not a development deal'); continue
    run(d, phi_exact, 'exact'); run(d, phi_approx, 'paired'); nstab += 1
# property test of the published approximation, over the domain of the S-curve (|z| <= steepness / 2, steepness up to 12)
worst = 0.0
if data and data[0].get('sample'):
    for z, v in data[0]['sample']: worst = max(worst, abs(v - phi_exact(z)))
    checks += 1
    if worst > DELTA + 1e-12: fails.append(f'engine normal CDF error {worst:.3e} exceeds the published bound {DELTA:.1e}')
print(f'{nstab} development deals, {checks} checks, largest relative difference where no tolerance applies {maxrel:.2e}')
print(f'normal CDF approximation: largest error on [-6.4, 6.4] {worst:.2e} (published bound {DELTA:.1e}); largest cost-schedule dollar difference to exact {shape.get("maxdollar", 0):.4f}')
if notes.get('fwd'):
    fw = notes['fwd']; print(f'forward NOI (class M, owner-accepted): the alternative convention with all twelve months at year-1 growth is lower by up to {max(fw) * 100:.3f}% over {len(fw)} deals')
for kk, msg in (('blank-steepness', 'S-curve with a blank steepness: 1 in the ladder path, 7 hard / 5 soft in the line-item path (class M, undocumented default)'), ('ti-gsf', 'retail TI with no commercial area is charged on the whole GSF (class M)'), ('leasedef', 'lease-up deficit is measured over the CO month to stabilization - 1 and funded over the months after CO (class M)')):
    if notes.get(kk): print('observation: ' + msg + f' ({notes[kk]} deals)')
if fails:
    print('FAIL: ' + str(len(fails)) + ' differences')
    for f in fails[:30]: print('  ' + f)
    sys.exit(1)
print('PASS: no differences')
