#!/usr/bin/env python3
"""Independent model of the partnership waterfall, rebuilt from the deal terms and the dated contribution / distribution stream alone (no engine value is used as an input).

    node audit/waterfall_run.js index.html wf.json && python3 audit/waterfall_ref.py wf.json

The rules (as documented in src/016, src/045 and the equity-structure pages), written here as a sequence of claims on each month's distributable cash:
  accounts   Each hurdle k (pref, hurdle 2, hurdle 3) has an account of what the LP must still receive to have earned that hurdle. Each month the account grows by (1+rate)^(days/365) on its
             opening balance, plus the LP's new contribution (the closing equity is dated the closing day and accrues from then, other contributions at the month end); it is reduced by what the
             LP actually receives; it never goes below zero. A multiple hurdle is instead: LP cumulative contributions x multiple - LP cumulative receipts, never below zero. With both, the
             amount still required is the larger of the two (both must be met) or the smaller (either is enough).
  tier 1     Cash is shared pari passu (LP share 1 - gpShare) until the LP has received what hurdle 1 requires; with prefLPOnly the LP alone receives it.
  catch-up   If switched on: the GP takes catchupRate of each dollar (the LP the rest) until the GP's cumulative promote equals target x cumulative profit distributed so far (profit = cash
             distributed through this point - cash contributed).
  tier 2, 3  The deal's split (t2LP, t3LP) until the LP has received what hurdle 2, then hurdle 3, requires; tier 4 is the remainder at t4LP.
  promote    The GP's receipts above its pro-rata share of the cash distributed to the tiers it takes part in.
  promote split  With promoteSplit on, the month's cash is taken in two parts, operating first and sale / refinance proceeds second (net of payoff and disposition fee), the second part at the
             sale splits (blank = the operating splits), both through the same accounts.
  legacy 'deal' convention (IRR basis only, no promote split): the accounts run on total equity and are reduced by total distributions, and each tier takes the whole month's cash until its account is
             cleared. The multiple and combined bases and the promote split are always tested on the LP's own cash flows.
  returns    IRR is the XIRR of each partner's dated flows (the closing equity on the closing date), solved here by bisection."""
import json, math, sys
from datetime import date


def n(x, d=0.0):
    try:
        v = float(x)
        return v if math.isfinite(v) else d
    except (TypeError, ValueError):
        return d


def day(s):
    y, m, dd = map(int, s[:10].split('-'))
    return date(y, m, dd).toordinal()


def xirr(vals, days):
    """bisection on the net present value, dates as actual days / 365 from the first flow"""
    if not any(v > 0 for v in vals) or not any(v < 0 for v in vals):
        return None
    t = [(d - days[0]) / 365.0 for d in days]
    f = lambda r: sum(v / (1 + r) ** ti for v, ti in zip(vals, t))
    lo, hi = -0.9999, 10.0
    flo, fhi = f(lo), f(hi)
    if flo * fhi > 0:
        return None
    for _ in range(300):
        mid = (lo + hi) / 2
        fm = f(mid)
        if flo * fm <= 0:
            hi, fhi = mid, fm
        else:
            lo, flo = mid, fm
    return (lo + hi) / 2


def waterfall(terms, st):
    T = lambda k, d=0.0: n(terms.get(k), d)
    gs, ls = T('gpShare'), 1 - T('gpShare')
    basis = int(n(terms.get('hurdleBasis'), 1))
    split = n(terms.get('promoteSplit')) == 1
    legacy = terms.get('cvHurdleBasis') == 'deal' and basis == 1 and not split
    rates = [T('pref'), T('hurdle2'), T('hurdle3')]
    ems = [max(0.0, T('em1')), max(0.0, T('em2')), max(0.0, T('em3'))]
    op = [T('t2LP'), T('t3LP'), T('t4LP')]
    sl = [op[i] if terms.get(k) in (None, '') else n(terms.get(k)) for i, k in enumerate(('t2LPs', 't3LPs', 't4LPs'))]
    cr = 1.0 if terms.get('gpCatchupRate') in (None, '') else min(1.0, max(0.0, n(terms.get('gpCatchupRate'))))
    catch_on, tg, lp_only = bool(n(terms.get('gpCatchup'))), T('gpCatchupTarget'), n(terms.get('prefLPOnly')) == 1
    both_all = str(terms.get('hurdleBoth') or 'all') != 'either'
    rows = st['rows']
    eq0 = n(rows[0].get('eqDraw'))
    prev = day(st['closeDt'])
    dts = [day(r['dt']) for r in rows]
    acct = [0.0, 0.0, 0.0]
    cum_con = cum_dist = cum_prom = lp_con = lp_got_total = 0.0
    out = []
    for i, r in enumerate(rows):
        gap = dts[i] - (dts[i - 1] if i else prev)
        days = gap if gap > 0 else 365.0 / 12
        con = n(r['wfContrib']); dist = n(r['wfDist'])
        close = min(con, eq0) if i == 0 else 0.0
        grow = [(1 + x) ** (days / 365.0) for x in rates]
        cum_con += con
        if legacy:
            req = [(acct[k] + close) * grow[k] + (con - close) for k in range(3)]
            t1 = min(dist, req[0]); acct[0] = req[0] - t1
            rem1 = max(0.0, dist - t1)
            profit = max(0.0, cum_dist + t1 - cum_con)
            cu = (min(rem1, max(0.0, (tg * profit - cum_prom) / (cr - tg))) if cr > tg else rem1) if catch_on else 0.0
            t2 = min(max(0.0, dist - t1 - cu), max(0.0, req[1] - t1 - cu)); acct[1] = max(0.0, req[1] - t1 - cu - t2)
            t3 = min(max(0.0, dist - t1 - cu - t2), max(0.0, req[2] - t1 - cu - t2)); acct[2] = max(0.0, req[2] - t1 - cu - t2 - t3)
            t4 = max(0.0, dist - t1 - cu - t2 - t3)
            lp = t1 * ls + (1 - cr) * cu + t2 * op[0] + t3 * op[1] + t4 * op[2]
            gp = t1 * gs + cu * cr + t2 * (1 - op[0]) + t3 * (1 - op[1]) + t4 * (1 - op[2])
            prom = max(0.0, gp - gs * (t1 + cu + t2 + t3 + t4))
            cum_prom += prom; cum_dist += t1 + cu + t2 + t3 + t4
            out.append(dict(t1=t1, cu=cu, t2=t2, t3=t3, t4=t4, lp=lp, gp=gp, prom=prom, lpcon=-con * ls, gpcon=-con * gs))
            continue
        lc = con * ls; lcl = close * ls
        lp_con += lc
        irr_acct = [(acct[k] + lcl) * grow[k] + (lc - lcl) for k in range(3)]
        need = []
        for k in range(3):
            a = irr_acct[k]; e = max(0.0, lp_con * ems[k] - lp_got_total)
            if basis == 1: need.append(a)
            elif basis == 2: need.append(e)
            else: need.append(max(a, e) if both_all else min(a, e))
        sale_net = max(0.0, n(r.get('sale')) - n(r.get('dispoFee')) - n(r.get('payoff')) + n(r.get('refi')))
        sale_part = min(dist, sale_net) if split else 0.0
        parts = [(dist - sale_part, op), (sale_part, sl)] if split else [(dist, op)]
        got = 0.0; month = dict(t1=0.0, cu=0.0, t2=0.0, t3=0.0, t4=0.0, lp=0.0, gp=0.0, prom=0.0)
        for d, L in parts:
            if not d > 0: continue
            e = [max(0.0, need[k] - got) for k in range(3)]
            t1 = min(d, e[0]) if lp_only else (min(d, e[0] / ls) if ls > 0 else d)
            lp1 = t1 if lp_only else t1 * ls
            profit = max(0.0, cum_dist + t1 - cum_con)
            rem1 = max(0.0, d - t1)
            cu = (min(rem1, max(0.0, (tg * profit - cum_prom) / (cr - tg))) if cr > tg else rem1) if (catch_on and tg < 1) else 0.0
            lpcu = (1 - cr) * cu
            t2 = min(max(0.0, d - t1 - cu), max(0.0, e[1] - lp1 - lpcu) / L[0]) if L[0] > 0 else 0.0
            t3 = min(max(0.0, d - t1 - cu - t2), max(0.0, e[2] - lp1 - lpcu - t2 * L[0]) / L[1]) if L[1] > 0 else 0.0
            t4 = max(0.0, d - t1 - cu - t2 - t3)
            lp = lp1 + lpcu + t2 * L[0] + t3 * L[1] + t4 * L[2]
            gp = (0.0 if lp_only else t1 * gs) + cu * cr + t2 * (1 - L[0]) + t3 * (1 - L[1]) + t4 * (1 - L[2])
            prom = max(0.0, gp - gs * ((0.0 if lp_only else t1) + cu + t2 + t3 + t4))
            cum_prom += prom; cum_dist += t1 + cu + t2 + t3 + t4
            got += lp; lp_got_total += lp
            for k, v in (('t1', t1), ('cu', cu), ('t2', t2), ('t3', t3), ('t4', t4), ('lp', lp), ('gp', gp), ('prom', prom)): month[k] += v
        acct = [max(0.0, irr_acct[k] - got) for k in range(3)]
        month.update(lpcon=-lc, gpcon=-con * gs)
        out.append(month)
    # returns
    def irr(share, key):
        vals = [o['lp' if key == 'lp' else 'gp'] + o['lpcon' if key == 'lp' else 'gpcon'] for o in out]
        closing = -eq0 * share
        if closing:
            v = [closing, vals[0] - closing] + vals[1:]; d = [day(st['closeDt'])] + dts
        else:
            v, d = vals, dts
        return xirr(v, d)
    tot = lambda k: sum(o[k] for o in out)
    return dict(rows=out, lpIRR=irr(ls, 'lp'), gpIRR=irr(gs, 'gp'), lpDist=tot('lp'), gpDist=tot('gp'), promote=tot('prom'))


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
        d = abs(got - want); worst = max(worst, d)
        if d > rel * max(1.0, abs(want)):
            fails += 1; findings.append('%s: %s engine %.6f, reference %.6f' % (name, what, got, want))
    for c in cases:
        w = waterfall(c['terms'], c['st']); e = c['eng']; nm = c['name']
        names = ['t1', 'cu', 't2', 't3', 't4', 'lp', 'gp', 'prom', 'lpcon', 'gpcon']
        for i, (er, wr) in enumerate(zip(e['rows'], w['rows'])):
            for k, nme in enumerate(names):
                cmp(nm, '%s month %d' % (nme, i + 1), er[k], wr[nme], 1e-8)
            dist = n(c['st']['rows'][i]['wfDist'])
            cmp(nm, 'LP + GP = cash distributed, month %d' % (i + 1), er[5] + er[6], dist, 1e-9)
        cmp(nm, 'LP XIRR', e['lpIRR'] if e['lpIRR'] == e['lpIRR'] else None, w['lpIRR'], 1e-6)
        # a GP who contributes nothing has no return: the engine's raw figure is a solver bound, and every page shows it as a dash (bkGpIrrShown), so it is compared only when the GP puts money in
        if e['gp']['contrib'] > 0:
            cmp(nm, 'GP XIRR', e['gpIRR'] if e['gpIRR'] == e['gpIRR'] else None, w['gpIRR'], 1e-6)
        cmp(nm, 'LP distributions', e['lp']['dist'], w['lpDist'], 1e-9)
        cmp(nm, 'GP distributions', e['gp']['dist'], w['gpDist'], 1e-9)
        cmp(nm, 'promote', e['promote'], w['promote'], 1e-8)
    print('%d checks across %d waterfalls; largest difference %.3g' % (checks, len(cases), worst))
    seen = {}
    for f in findings:
        key = f.split(':')[0]; seen.setdefault(key, []).append(f)
    for key, fs in list(seen.items())[:25]:
        print('FINDING (%d differences) %s' % (len(fs), fs[0]))
    print('PASS: engine matches the independent model' if not fails else 'FAIL: %d differences in %d waterfalls' % (fails, len(seen)))
    return 1 if fails else 0


if __name__ == '__main__':
    sys.exit(main())
