/* CAPITAL STACK: mezzanine debt and preferred equity between the senior loan and the common equity (acquisitions).
     Mezzanine loan   subordinate to the senior mortgage, secured by the ownership interest in the property-owning entity. Sized as a fixed amount, or up to a
                      combined loan-to-value (senior + mezzanine) on the same value the senior LTV test uses. Interest only: a current-pay rate paid monthly
                      after senior debt service, and an optional accruing (PIK) rate added to its balance. Repaid with what accrued at its maturity or the sale.
     Preferred equity not a loan: contractual return and priority ahead of the common equity. Sized as a fixed amount or a share of the equity the deal still
                      needs after the loans. A current-pay return paid monthly, an accruing return compounded into what it is owed; redeemed (capital plus
                      what accrued) at the sale, ahead of the common equity, with an optional minimum multiple.
   Both are sources at closing, so the common (sponsor / LP) equity is smaller by their proceeds; the mezzanine origination fee is a use. Their payments come
   out of the cash flow before the common equity, so the returns, the waterfall and every page that reads bkDebt().equity see the common equity only.
   A deal with neither is calculated exactly as before. */
(function () {
  'use strict';
  function num(v) {
    var n = Number(v);
    return isFinite(n) ? n : 0;
  }
  function esc(x) {
    return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function dev(s) {
    return /develop/i.test(String((s || {}).dealType || ''));
  }
  /* the sizes, from the senior loan's figures */
  function size(s, d) {
    var out = { mezz: 0, mezzFee: 0, pref: 0, active: false };
    if (dev(s) || !d) return out;
    var mz =
      num(s.mezzAmount) > 0
        ? num(s.mezzAmount)
        : num(s.mezzCLTV) > 0
          ? Math.max(0, num(s.mezzCLTV) * num(d.ltvValue) - num(d.loan))
          : 0;
    mz = Math.floor(mz / 1000) * 1000;
    var fee = mz * Math.max(0, num(s.mezzOrigFee));
    var need = Math.max(
      0,
      num(d.basis) + num(d.fee) + fee - num(d.loan) - mz
    ); /* the equity the deal still needs after both loans */
    var pf =
      num(s.prefAmount) > 0
        ? Math.min(num(s.prefAmount), need)
        : num(s.prefPct) > 0
          ? need * Math.min(1, num(s.prefPct))
          : 0;
    pf = Math.floor(pf / 1000) * 1000;
    out.mezz = mz;
    out.mezzFee = fee;
    out.pref = pf;
    out.active = mz > 0 || pf > 0;
    out.need = need;
    return out;
  }
  /* month by month: what each is paid currently, what accrues, and the payoff */
  function schedule(s, K, holdM) {
    var mz = K.mezz,
      pf = K.pref,
      mTerm = num(s.mezzTerm) > 0 ? Math.min(holdM, Math.round(num(s.mezzTerm) * 12)) : holdM;
    var cur = Math.max(0, num(s.mezzRate)),
      pik = Math.max(0, num(s.mezzPikRate)),
      pc = Math.max(0, num(s.prefCurrentRate)),
      pa = Math.max(0, num(s.prefAccrualRate));
    var rows = [],
      mb = mz,
      owed = pf,
      paidPref = 0;
    for (var m = 1; m <= holdM; m++) {
      var r = {
        m: m,
        mezzInterest: 0,
        mezzPik: 0,
        mezzPayoff: 0,
        mezzBal: 0,
        prefPaid: 0,
        prefAccrued: 0,
        prefRedeem: 0,
        prefOwed: 0
      };
      if (mb > 0 && m <= mTerm) {
        r.mezzInterest = (mb * cur) / 12;
        r.mezzPik = (mb * pik) / 12;
        mb += r.mezzPik;
        if (m === mTerm) {
          r.mezzPayoff = mb;
          mb = 0;
        }
      }
      if (owed > 0) {
        r.prefPaid = (pf * pc) / 12;
        r.prefAccrued = (owed * pa) / 12;
        owed += r.prefAccrued;
        paidPref += r.prefPaid;
        if (m === holdM) {
          var minM = num(s.prefMinMultiple) > 0 ? num(s.prefMinMultiple) * pf - paidPref : 0;
          r.prefRedeem = Math.max(owed, minM);
          owed = 0;
        }
      }
      r.mezzBal = mb;
      r.prefOwed = owed;
      rows.push(r);
    }
    return rows;
  }
  /* HOW THE PREFERRED EQUITY IS PAID WHEN THE CASH IS NOT THERE (owner decision, November 2026: the model reflects the contract, it does not manufacture obligations to make the waterfall balance).
   Two treatments, each chosen and confirmed by the user; the model's default is the first of each:
     Redemption at the sale   proceeds      the holder is repaid from what is left after the senior loan and mezzanine; any unpaid redemption is the holder's loss
                              guarantee     the sponsor has a separate contractual obligation to cover the shortfall: paid to the holder, kept OUT of the common equity's cash flow and shown on its own line
                              contribution  the common investors fund the shortfall, only when the governing documents require it (the common equity is called)
   Current pay short of cash accrue         the unpaid return carries forward as accrued but unpaid return and is paid first from later cash and at the redemption (default)
                              compound      the unpaid return is added to the preferred balance and earns the accruing return, repaid at the redemption (only if the agreement provides)
                              call          the common equity is called for the shortfall (only if the agreement expressly provides)
   Accrued, compounded and PIK-type amounts stay separate in the ledger. Nothing here changes a deal with no preferred equity, or a month when the cash covers the current pay. */
  var REDEEM = {
    proceeds: 'Proceeds only: the holder takes any shortfall as a loss',
    guarantee: 'Sponsor guarantee: the sponsor covers the shortfall outside the waterfall',
    contribution: 'Common equity contribution: the common investors fund the shortfall'
  };
  var SHORT = {
    accrue: 'Accrue: unpaid return carries forward',
    compound: 'Compound: unpaid return added to the preferred balance',
    call: 'Capital call: the common equity funds the shortfall'
  };
  window.BK_PREF_REDEMPTION = REDEEM;
  window.BK_PREF_SHORTFALL = SHORT;
  window.bkPrefTreatment = function (s) {
    s = s || bkLoad();
    var r = String(s.prefRedemption),
      c = String(s.prefShortfall),
      ok = function (v) {
        return v !== undefined && v !== null && v !== '' && v !== 'undefined' && v !== 'null';
      };
    return {
      redemption: REDEEM[r] ? r : 'proceeds',
      shortfall: SHORT[c] ? c : 'accrue',
      redemptionConfirmed: !!REDEEM[r] && ok(s.prefRedemption),
      shortfallConfirmed: !!SHORT[c] && ok(s.prefShortfall)
    };
  };
  /* the ledger: one step a month, given the cash available that month BEFORE the preferred equity (after the senior loan, mezzanine, fees, capital and, in the last month, the sale) */
  window.bkPrefLedger = function (s, K, holdM) {
    var T = window.bkPrefTreatment(s),
      pf = K.pref || 0,
      pc = Math.max(0, num(s.prefCurrentRate)),
      pa = Math.max(0, num(s.prefAccrualRate)),
      mm = num(s.prefMinMultiple) > 0 ? num(s.prefMinMultiple) : 0;
    var owed = pf,
      unpaid = 0,
      paidTotal = 0,
      rows = [],
      S = {
        capital: pf,
        currentDue: 0,
        currentPaid: 0,
        accrued: 0,
        compounded: 0,
        unpaidReturnAtSale: 0,
        redemptionClaim: 0,
        redemptionPaid: 0,
        fromProceeds: 0,
        byGuarantee: 0,
        byCommon: 0,
        loss: 0,
        commonCalls: 0,
        minMultipleTopUp: 0,
        treatment: T
      };
    return {
      treatment: T,
      summary: S,
      rows: rows,
      step: function (m, avail) {
        var o = { m: m, current: 0, redeem: 0, paid: 0, guarantee: 0, commonCall: 0, loss: 0, unpaid: 0, owed: 0 };
        if (pf > 0 && (owed > 0 || unpaid > 0)) {
          var cash = Math.max(0, num(avail)),
            due = (pf * pc) / 12,
            ac = (owed * pa) / 12;
          owed += ac;
          S.accrued += ac;
          S.currentDue += due;
          var want = due + (T.shortfall === 'accrue' ? unpaid : 0),
            cur = T.shortfall === 'call' ? due : Math.min(cash, want),
            short = T.shortfall === 'call' ? 0 : want - cur;
          if (T.shortfall === 'call') o.commonCall = Math.max(0, due - cash);
          if (T.shortfall === 'accrue') unpaid = short;
          else if (T.shortfall === 'compound') {
            owed += short;
            S.compounded += short;
          }
          paidTotal += cur;
          S.currentPaid += cur;
          S.commonCalls += o.commonCall;
          o.current = cur;
          if (m === holdM) {
            var left = Math.max(0, cash - cur),
              claim = owed + unpaid,
              topUp = mm ? Math.max(0, mm * pf - paidTotal - claim) : 0,
              R = claim + topUp,
              pay = R,
              g = 0;
            if (T.redemption === 'proceeds') {
              pay = Math.min(R, left);
              o.loss = R - pay;
            } else if (T.redemption === 'guarantee') {
              g = Math.max(0, R - left);
            }
            S.unpaidReturnAtSale = unpaid;
            S.redemptionClaim = R;
            S.redemptionPaid = pay;
            S.fromProceeds = Math.min(pay, left);
            S.byGuarantee = g;
            S.byCommon = T.redemption === 'contribution' ? Math.max(0, R - left) : 0;
            S.loss = o.loss;
            S.minMultipleTopUp = topUp;
            o.redeem = pay;
            o.guarantee = g;
            owed = 0;
            unpaid = 0;
          }
          o.paid = o.current + o.redeem;
        }
        o.unpaid = unpaid;
        o.owed = owed;
        rows.push(o);
        return o;
      }
    };
  };
  var _debt = window.bkDebt;
  if (typeof _debt === 'function' && !_debt.__bkStack) {
    var w = function () {
      var d = _debt.apply(this, arguments);
      if (!d || d.__bkStackDone) return d; /* results are cached (src/184b): apply once per result */
      try {
        d.__bkStackDone = true;
        var s = d.s || bkLoad(),
          K = size(s, d);
        d.stack = K;
        d.seniorEquity = d.equity;
        if (K.active) {
          d.equity =
            d.equity +
            K.mezzFee -
            K.mezz -
            K.pref; /* the common equity: the rest of the basis after both loans and the preferred equity */
          var hold = Math.max(1, Math.round(num(s.holdYears) * 12));
          K.rows = schedule(s, K, hold);
          var m1 = K.rows[0] || {};
          K.combinedDscr = d.pmt > 0 ? num(d.dscrNoi) / ((num(d.pmt) + num(m1.mezzInterest)) * 12) : 0;
          K.cltv = num(d.ltvValue) > 0 ? (num(d.loan) + K.mezz) / num(d.ltvValue) : 0;
        }
      } catch (e) {}
      return d;
    };
    w.__bkStack = true;
    window.bkDebt = w;
    try {
      bkDebt = w;
    } catch (e) {}
  }
  window.bkCapitalStack = function () {
    var d = bkDebt();
    return d.stack || { active: false };
  };

  /* a treatment row: shows what the model is using (its default until chosen) and whether the user has chosen it */
  function prefSel(label, key, opts, eff, confirmed) {
    return (
      '<tr data-bk-key="' +
      key +
      '"><td class="rowlabel">' +
      label +
      '</td><td class="v"><select onchange="bkSetField(\'' +
      key +
      '\',this.value)">' +
      opts
        .map(function (o) {
          return '<option value="' + o[0] + '"' + (o[0] === eff ? ' selected' : '') + '>' + esc(o[1]) + '</option>';
        })
        .join('') +
      '</select></td><td style="text-align:left">' +
      (confirmed ? 'chosen by you' : '<b>model default, not confirmed</b>') +
      '</td><td data-bk-align="text">' +
      bkTemplateChip(key) +
      '</td></tr>'
    );
  }
  /* the user adopts the defaults shown as their own (the same values are saved: no figure changes) */
  window.bkPrefTreatmentConfirm = function () {
    var s = bkLoad(),
      T = window.bkPrefTreatment(s);
    s.prefRedemption = T.redemption;
    s.prefShortfall = T.shortfall;
    bkSave(s);
    if (typeof showSheet === 'function' && typeof currentSheet !== 'undefined') showSheet(currentSheet);
  };
  window.bkPrefTreatmentOpen = function (s) {
    s = s || bkLoad();
    var K = window.bkCapitalStack();
    if (!K.active || !(K.pref > 0)) return [];
    var T = window.bkPrefTreatment(s),
      o = [];
    if (!T.shortfallConfirmed) o.push('prefShortfall');
    if (!T.redemptionConfirmed) o.push('prefRedemption');
    return o;
  };
  /* what the holder is owed and what it is paid, and who paid it: the obligations reconciled */
  function ledgerHtml(s, K) {
    if (!(K.pref > 0)) return '';
    var L = null;
    try {
      L = bkMonthlyReturns().pref;
    } catch (e) {}
    if (!L) return '';
    var T = L.treatment,
      m = function (n) {
        return n < 0 ? '($' + bkFmt(-n) + ')' : '$' + bkFmt(n);
      },
      tr = function (a, b, c) {
        return (
          '<tr><td class="rowlabel">' +
          a +
          '</td><td class="v">' +
          b +
          '</td><td style="text-align:left">' +
          (c || '') +
          '</td></tr>'
        );
      };
    var open = window.bkPrefTreatmentOpen(s),
      why = {
        proceeds:
          "The holder is repaid from the sale proceeds left after the senior loan and mezzanine. Whatever is not covered is the holder's loss: the common equity is not called and the sponsor does not pay it. Choose this unless the documents say otherwise.",
        guarantee:
          "The sponsor has a separate contractual obligation to pay the holder any shortfall. It is paid to the holder, shown on its own line and kept out of the common equity's cash flow and the waterfall. Choose this only if a guarantee exists.",
        contribution:
          'The common investors fund the shortfall as additional capital, which enters the waterfall as a contribution. Choose this only if the governing documents require it.'
      },
      sw = {
        accrue:
          'A month the cash does not cover the current pay, the unpaid return is carried as accrued but unpaid return, paid first from later cash and in full at the redemption. No capital is called.',
        compound:
          'The unpaid return is added to the preferred balance and earns the accruing return from then on, repaid at the redemption. Choose this only if the agreement provides for compounding.',
        call: 'The common equity is called for the shortfall. Choose this only if the agreement expressly requires it.'
      };
    return (
      '<div class="tbl-wrap" style="margin-top:12px;"><table class="fin"><caption>Preferred equity: what is owed, what is paid and by whom</caption><thead><tr><th class="rowlabel-h">Item</th><th>Amount</th><th style="text-align:left">Meaning</th></tr></thead><tbody>' +
      tr('Capital', m(L.capital), 'what the preferred investor put in at closing') +
      tr('Current return due', m(L.currentDue), 'the contractual current-pay return over the hold') +
      tr('Current return paid', m(L.currentPaid), 'paid from cash') +
      tr('Accruing return added', m(L.accrued), 'compounded into the balance owed') +
      (L.compounded > 0.5
        ? tr('Unpaid current return compounded', m(L.compounded), 'added to the preferred balance')
        : '') +
      (L.unpaidReturnAtSale > 0.5
        ? tr(
            'Accrued but unpaid return at the sale',
            m(L.unpaidReturnAtSale),
            'carried forward, claimed at the redemption'
          )
        : '') +
      (L.minMultipleTopUp > 0.5
        ? tr('Top-up to the minimum multiple', m(L.minMultipleTopUp), 'the minimum multiple exceeded what was owed')
        : '') +
      tr('Redemption claimed at the sale', m(L.redemptionClaim), 'capital, accruals, unpaid return and any top-up') +
      tr('&nbsp;&nbsp;paid from the sale proceeds', m(L.fromProceeds), 'after the senior loan and mezzanine') +
      tr('&nbsp;&nbsp;paid by the sponsor guarantee', m(L.byGuarantee), 'outside the common equity and the waterfall') +
      tr('&nbsp;&nbsp;funded by the common equity', m(L.byCommon), 'a contribution to the waterfall') +
      tr("&nbsp;&nbsp;unpaid: the holder's loss", m(L.loss), 'the claim not covered') +
      tr('Common equity called for current pay', m(L.commonCalls), 'only when the treatment is a capital call') +
      '</tbody></table></div><div class="bk-ds-note"><b>How a shortfall is treated.</b> Current pay: ' +
      esc(SHORT[T.shortfall]) +
      '. ' +
      sw[T.shortfall] +
      '<br><b>Redemption at the sale:</b> ' +
      esc(REDEEM[T.redemption]) +
      '. ' +
      why[T.redemption] +
      (open.length
        ? '<br><b>These are the model\'s defaults, not yet confirmed.</b> Confirm them if they match the agreement, or choose another. <button type="button" class="bk-btn" onclick="bkPrefTreatmentConfirm()">Confirm the defaults</button>'
        : '<br>Chosen by you.') +
      '</div>'
    );
  }
  /* the inputs, after the senior loan's groups on Deal Underwrite */
  function groupHtml(s) {
    var K = window.bkCapitalStack(),
      d = bkDebt(),
      PT = window.bkPrefTreatment(s);
    var rows =
      bkInput('Mezzanine loan amount', 'mezzAmount', '$ (or size by combined LTV below)', 'money') +
      bkInput('Mezzanine: max combined LTV', 'mezzCLTV', '% senior + mezzanine', 'pct') +
      bkInput('Mezzanine current-pay rate', 'mezzRate', '% a year, paid monthly', 'pct') +
      bkInput('Mezzanine accruing (PIK) rate', 'mezzPikRate', '% a year, added to the balance', 'pct') +
      bkInput('Mezzanine origination fee', 'mezzOrigFee', '% of the mezzanine loan', 'pct') +
      bkInput('Mezzanine term', 'mezzTerm', 'years (blank = the hold)', 'num') +
      bkInput('Preferred equity amount', 'prefAmount', '$ (or a share below)', 'money') +
      bkInput('Preferred equity: share of the equity need', 'prefPct', '% of the equity after the loans', 'pct') +
      bkInput('Preferred current-pay return', 'prefCurrentRate', '% a year on its capital, paid monthly', 'pct') +
      bkInput('Preferred accruing return', 'prefAccrualRate', '% a year, compounded, paid at redemption', 'pct') +
      bkInput('Preferred minimum multiple', 'prefMinMultiple', 'x its capital (blank = none)', 'num') +
      prefSel(
        'Preferred: when the cash is short, current pay',
        'prefShortfall',
        [
          ['accrue', 'Accrue (model default)'],
          ['compound', 'Compound into the balance'],
          ['call', 'Capital call on the common equity']
        ],
        PT.shortfall,
        PT.shortfallConfirmed
      ) +
      prefSel(
        'Preferred: redemption at the sale',
        'prefRedemption',
        [
          ['proceeds', 'Proceeds only (model default)'],
          ['guarantee', 'Sponsor guarantee'],
          ['contribution', 'Common equity contribution']
        ],
        PT.redemption,
        PT.redemptionConfirmed
      );
    rows = rows.replace(/>undefined</g, '><').replace(/>null</g, '><');
    var note = K.active
      ? '<div class="bk-ds-note">Capital stack at closing: senior loan $' +
        bkFmt(d.loan) +
        (K.mezz ? ' · mezzanine $' + bkFmt(K.mezz) + ' (combined LTV ' + (K.cltv * 100).toFixed(1) + '%)' : '') +
        (K.pref ? ' · preferred equity $' + bkFmt(K.pref) : '') +
        ' · common equity $' +
        bkFmt(d.equity) +
        '.' +
        (K.mezz
          ? ' Combined DSCR (senior and mezzanine current pay), year 1: ' + K.combinedDscr.toFixed(2) + 'x.'
          : '') +
        ' Both are paid before the common equity, monthly and at the sale.</div>'
      : '<div class="bk-ds-note">Optional. Mezzanine debt sits behind the senior mortgage; preferred equity is not a loan but is paid a contractual return ahead of the common equity. Both reduce the common equity needed at closing.</div>';
    return (
      '<div class="tbl-wrap" style="margin-top:16px;"><table class="fin bk-input-grid bk-debt-grp"><caption>Mezzanine &amp; Preferred Equity</caption><thead><tr><th class="rowlabel-h">Field</th><th>Value</th><th style="text-align:left">Units</th><th>Status</th></tr></thead><tbody>' +
      rows +
      '</tbody></table></div>' +
      note +
      ledgerHtml(s, K)
    );
  }
  function wrapR(name, fn) {
    if (!window.RENDERERS || typeof RENDERERS[name] !== 'function' || RENDERERS[name]['__bkStack']) return;
    var prev = RENDERERS[name],
      w2 = function () {
        return fn(prev.apply(this, arguments));
      };
    w2.__bkStack = true;
    Object.keys(prev).forEach(function (k) {
      if (!(k in w2)) w2[k] = prev[k];
    });
    RENDERERS[name] = w2;
    if (typeof window.bkRegisterRenderer === 'function')
      try {
        window.bkRegisterRenderer(name, w2);
      } catch (e) {}
  }
  wrapR('Deal Underwrite', function (o) {
    try {
      var s = bkLoad();
      if (!o || typeof o.main !== 'string' || dev(s)) return o;
      var m = o.main,
        i = m.indexOf('<caption>Underwriting &amp; Covenants</caption>');
      if (i < 0) return o;
      var e = m.indexOf('</table></div>', i);
      if (e < 0) return o;
      e += '</table></div>'.length;
      var nx = m.indexOf('<div class="bk-ds-note">', e);
      if (nx === e) e = m.indexOf('</div>', nx) + 6;
      o.main = m.slice(0, e) + groupHtml(s) + m.slice(e);
    } catch (x) {}
    return o;
  });
  /* Sources & Uses: the mezzanine loan and the preferred equity are sources, the mezzanine fee a use */
  var _fs = window.bkFundingSummary;
  if (typeof _fs === 'function' && !_fs.__bkStack) {
    var fw = function () {
      var F = _fs.apply(this, arguments);
      if (!F || F.__bkStackDone) return F;
      try {
        F.__bkStackDone = true;
        if (!F.dev) {
          var K = window.bkCapitalStack();
          if (K.active) {
            if (K.mezzFee > 0.5) {
              F.uses.push(['Mezzanine Origination Fee', K.mezzFee]);
              F.totalUses += K.mezzFee;
            }
            var i = F.sources.findIndex(function (x) {
                return /^Equity/.test(x[0]);
              }),
              add = [];
            if (K.mezz > 0) add.push(['Mezzanine Loan', K.mezz]);
            if (K.pref > 0) add.push(['Preferred Equity', K.pref]);
            F.sources.splice(i < 0 ? F.sources.length : i, 0, add[0], add[1]);
            F.sources = F.sources.filter(Boolean);
            F.mezz = K.mezz;
            F.pref = K.pref;
            F.totalSources = F.sources.reduce(function (t, x) {
              return t + num(x[1]);
            }, 0);
            var su = (F.ties || []).find(function (t) {
              return t.id === 'su';
            });
            if (su) {
              su.a = F.totalSources;
              su.b = F.totalUses;
              su.ok = Math.abs(su.a - su.b) <= 1;
            }
            if (F.measures && F.measures.totalProjectCapitalization) {
              var tp = F.measures.totalProjectCapitalization;
              tp.amount += K.mezz + K.pref;
              tp.closingSources = F.totalSources;
              tp.mezzanine = K.mezz;
              tp.preferred = K.pref;
              var ct = (F.ties || []).find(function (t) {
                return t.id === 'capTotal';
              });
              if (ct) {
                ct.a = tp.amount;
                ct.b = F.totalSources + num(F.measures.callsTotal);
                ct.ok = Math.abs(ct.a - ct.b) <= 1;
              }
            }
            F.failed = (F.ties || []).filter(function (t) {
              return !t.ok;
            });
          }
        }
      } catch (e) {}
      return F;
    };
    fw.__bkStack = true;
    window.bkFundingSummary = fw;
    try {
      bkFundingSummary = fw;
    } catch (e) {}
  }
  (function regPrefRule() {
    if (typeof window.bkAddConflictRule !== 'function') {
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', regPrefRule);
      return;
    }
    window.bkAddConflictRule('debt.pref-treatment-unconfirmed', 'WARN', 'Debt', 'Debt', function (s) {
      var o = window.bkPrefTreatmentOpen(s);
      if (!o.length) return null;
      var T = window.bkPrefTreatment(s);
      return {
        msg:
          'Preferred equity: ' +
          (o.indexOf('prefShortfall') > -1 ? 'how a current-pay shortfall is treated (' + T.shortfall + ')' : '') +
          (o.length > 1 ? ' and ' : '') +
          (o.indexOf('prefRedemption') > -1
            ? 'how a redemption shortfall at the sale is treated (' + T.redemption + ')'
            : '') +
          ' ' +
          (o.length > 1 ? 'are' : 'is') +
          " the model's default, not confirmed.",
        why: 'The treatment decides who bears a shortfall: the holder (proceeds only, accrue), the sponsor (guarantee) or the common investors (contribution, capital call). The defaults call no capital from the common equity and assume no guarantee. Confirm them if they match the agreement, or choose another on Deal Underwrite.',
        fields: ['prefShortfall', 'prefRedemption']
      };
    });
  })();
})();
