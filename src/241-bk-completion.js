/* COMPLETION. One reading of a project's whole underwriting, for every user and every screen: what the project's analysis asks for, which sections are Completed, Started, Needs review, Not started or N/A,
   what is missing, invalid or unresolved, what is conditional, and what to do next. The Project hub, the on-demand Guide (src/242) and, in the next stage, Complete Analysis / Prepare Report all call this
   one function; there is no second set of rules.
   It reads only what already exists and adds no rule of its own: the registry's workflow and requirements (BKReg), the Inputs index (src/221: each input once, with its state for this project, the model
   defaults still unconfirmed), the deal review (src/223: ranked findings, each naming its rule), the Model Checks (bkConflicts) and the readiness gate (bkDealReadiness). Nothing is written, and the result
   is a function of the saved inputs alone: it is never stored, so it cannot go stale. `fingerprint` names the exact inputs it was read from (stored work such as a prepared draft compares against it).
   Next input, in order: a required input, then each review finding that names an input (the review's own ranking: Model Check errors, inputs needed for investment-readiness, expected inputs, warnings),
   leaving out inputs the user has skipped for now (_assist.skipped, which is never cleared by this module). */
(function () {
  'use strict';
  if (typeof bkLoad !== 'function' || !window.BKReg || typeof window.bkInputsIndex !== 'function') return;
  function safe(f, d) {
    try {
      var v = f();
      return v === undefined ? d : v;
    } catch (e) {
      return d;
    }
  }
  function hash(str) {
    var h = 5381;
    for (var i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
  }
  /* the inputs the project's own analysis reads: underscore keys are bookkeeping (history, guide state, scenarios) and are not assumptions */
  /* The inputs and the confirmations a reading depends on: every assumption (the keys without an underscore) and the user's confirmations (the model defaults and tax rates confirmed, the Model Checks acknowledged, the document import's confidence flags). Bookkeeping (history, guide and assistant state, scenarios) is not part of it. */
  var CONFIRMS = ['_defaultsConfirmed', '_taxConfirmed', '_ack', '_imp'];
  /* one rule for combining statuses (a page that holds several sections, a sidebar group, a tab): any Needs review wins; all Completed is Completed; all Not started is Not started; otherwise Started; N/A only when every part is N/A */
  window.bkRollStatus = function (list) {
    var l = (list || []).filter(function (x) {
      return x && x !== 'optional' && x !== 'none';
    });
    if (!l.length) return null;
    var real = l.filter(function (x) {
      return x !== 'na';
    });
    if (!real.length) return 'na';
    if (real.indexOf('review') > -1) return 'review';
    if (
      real.every(function (x) {
        return x === 'completed';
      })
    )
      return 'completed';
    if (
      real.every(function (x) {
        return x === 'notstarted';
      })
    )
      return 'notstarted';
    return 'started';
  };
  window.bkFingerprint = function (s) {
    s = s || bkLoad();
    var o = {};
    Object.keys(s)
      .sort()
      .forEach(function (k) {
        if (k.charAt(0) !== '_' || CONFIRMS.indexOf(k) > -1) o[k] = s[k];
      });
    return hash(JSON.stringify(o));
  };
  var ASKED = { required: 1, needed: 1, expected: 1 };
  var LABEL = {
    completed: 'Completed',
    started: 'In Progress',
    review: 'Needs Review',
    notstarted: 'Not Started',
    optional: 'No required inputs',
    na: 'N/A'
  }; /* N/A = the project's own choices make the section not apply; No required inputs = it applies but asks for nothing */

  /* Reading a project must never write to it. Some of the model's own functions (the monthly engine, a page's draw) save the defaults they need as they run (the rollover terms, the after-tax rates); a reading run on the open project would therefore change what was saved. So the reading runs on a scratch copy: bkLoad and bkSave are swapped for the call, as the scenario comparison does, and the open project is untouched. */
  /* The copy carries a marker key, so the results the model memoises by deal state (the integrity checks, the credit gate) are kept apart from the real deal's: a reading can then never answer for, or hide a change in, the open project. */
  window.bkReadScratch = function (fn) {
    var real = bkLoad(),
      copy = JSON.parse(JSON.stringify(real)),
      L = window.bkLoad,
      S = window.bkSave;
    copy._bkReading = 1;
    window.bkLoad = function () {
      return copy;
    };
    window.bkSave = function (d) {
      Object.assign(copy, d);
      return d;
    };
    try {
      return fn(copy);
    } finally {
      window.bkLoad = L;
      window.bkSave = S;
    }
  };
  function reading(s, focusK) {
    s = s || bkLoad();
    var R = window.BKReg,
      a = R.of(s),
      ix = window.bkInputsIndex(),
      rows = ix.rows || [],
      steps = R.workflow(a.id) || [];
    var q = safe(
        function () {
          return window.bkDealFindings(s, { measure: false });
        },
        { findings: [] }
      ),
      F = q.findings || [];
    var cf =
        safe(function () {
          return window.bkConflicts();
        }, []) || [],
      rd = safe(function () {
        return window.bkDealReadiness();
      }, null);
    var skipped = (s._assist && s._assist.skipped) || {},
      later = (s._assist && s._assist.later) || {},
      byStep = {};
    rows.forEach(function (r) {
      (byStep[r.stepId] = byStep[r.stepId] || []).push(r);
    });
    var fieldStep = {};
    rows.forEach(function (r) {
      fieldStep[r.k] = r.stepId;
    });
    var fStep = function (f) {
      return (
        (f.field && fieldStep[f.field]) ||
        (f.fieldsOf &&
          f.fieldsOf
            .map(function (k) {
              return fieldStep[k];
            })
            .filter(Boolean)[0]) ||
        null
      );
    };
    var secs = [];
    steps.forEach(function (st) {
      var rs = byStep[st.id] || [];
      if (!rs.length)
        return; /* a step that asks for no input (the review, the decision page) is not an input section */
      var on =
        typeof st.when !== 'function' ||
        safe(function () {
          return !!st.when(s);
        }, true);
      var asked = rs.filter(function (r) {
          return ASKED[r.req] && r.status !== 'na';
        }),
        entered = asked.filter(function (r) {
          return r.present && r.status !== 'incomplete';
        });
      var miss = asked.filter(function (r) {
        return !(r.present && r.status !== 'incomplete');
      });
      var flags = F.filter(function (f) {
          return f.tier <= 4 && fStep(f) === st.id;
        }),
        defaults = rs.filter(function (r) {
          return r.modelDefault && r.status !== 'na';
        });
      var low = rs.filter(function (r) {
        return s._imp && s._imp.fields && s._imp.fields[r.k] && r.present;
      });
      var live = rs.filter(function (r) {
        return r.status !== 'na';
      });
      /* N/A: the project's own choices switch the section off (its step does not apply, or every input it would ask has been switched off, as the loan's are when there is no debt). No required inputs: it applies, and all of what it holds is optional by nature. */
      var status =
        !on ||
        !live.length ||
        (!asked.length &&
          rs.some(function (r) {
            return r.status === 'na';
          }))
          ? 'na'
          : !asked.length
            ? 'optional'
            : !entered.length && asked.length
              ? 'notstarted'
              : miss.length
                ? 'started'
                : flags.length || defaults.length || low.length
                  ? 'review'
                  : 'completed';
      secs.push({
        id: st.id,
        title: st.title,
        sheet: st.sheet,
        status: status,
        label: LABEL[status],
        entered: entered.length,
        total: asked.length,
        missing: miss.map(function (r) {
          return { k: r.k, label: r.label, status: r.status };
        }),
        review: flags.length + defaults.length + low.length,
        flags: flags.map(function (f) {
          return { id: f.id, title: f.title, cls: f.cls, tier: f.tier };
        })
      });
    });
    /* the same reading by page (the sheet an input is drawn on): the sidebar's status symbols. A page with no input to answer has no entry. */
    var pg = {};
    rows.forEach(function (r) {
      var t = safe(function () {
          return window.bkInputTargetOf(r);
        }, null),
        sh = t && t.sheet;
      if (!sh) return;
      var o = (pg[sh] = pg[sh] || { rows: [] });
      o.rows.push(r);
    });
    var pages = {};
    Object.keys(pg).forEach(function (sh) {
      var rs = pg[sh].rows,
        asked = rs.filter(function (r) {
          return ASKED[r.req] && r.status !== 'na';
        }),
        ent = asked.filter(function (r) {
          return r.present && r.status !== 'incomplete';
        });
      var flagged =
        rs.some(function (r) {
          return r.status !== 'na' && (r.modelDefault || (s._imp && s._imp.fields && s._imp.fields[r.k] && r.present));
        }) ||
        F.some(function (f) {
          return (
            f.tier <= 4 &&
            ((f.field &&
              rs.some(function (r) {
                return r.k === f.field;
              })) ||
              (!f.field && f.sheet === sh))
          );
        });
      /* a page that asks for nothing itself takes the status of the section(s) drawn on it (the loan page shows the debt section's status, and N/A when there is no debt); a page that is neither carries none */
      if (!asked.length) {
        var on = secs
            .filter(function (x) {
              return x.sheet === sh;
            })
            .map(function (x) {
              return x.status;
            }),
          roll = window.bkRollStatus(on);
        if (!roll) return;
        pages[sh] = { status: roll, label: LABEL[roll], entered: 0, total: 0, from: 'section' };
        return;
      }
      var status = !asked.length
        ? 'na'
        : !ent.length
          ? 'notstarted'
          : ent.length < asked.length
            ? 'started'
            : flagged
              ? 'review'
              : 'completed';
      pages[sh] = { status: status, label: LABEL[status], entered: ent.length, total: asked.length };
    });
    var applicable = secs.filter(function (x) {
        return x.status !== 'na' && x.status !== 'optional';
      }),
      ent = applicable.reduce(function (t, x) {
        return t + x.entered;
      }, 0),
      tot = applicable.reduce(function (t, x) {
        return t + x.total;
      }, 0);
    var done = applicable.filter(function (x) {
      return x.status === 'completed';
    }).length;
    var count = function (st) {
      return secs.filter(function (x) {
        return x.status === st;
      }).length;
    };
    var missing = rows
      .filter(function (r) {
        return ASKED[r.req] && r.status !== 'na' && !(r.present && r.status !== 'incomplete');
      })
      .map(function (r) {
        return { k: r.k, label: r.label, req: r.req, step: r.step, stepId: r.stepId, sheet: r.sheet };
      });
    var invalid = cf
      .filter(function (c) {
        return c.level === 'ERROR' && !c.acknowledged;
      })
      .map(function (c) {
        return { id: c.id, message: c.message, why: c.why || '', sheet: c.sheet, fields: c.fields || [] };
      });
    var warnings = cf
      .filter(function (c) {
        return c.level === 'WARN' && !c.acknowledged;
      })
      .map(function (c) {
        return { id: c.id, message: c.message, sheet: c.sheet };
      });
    var confirm = rows
      .filter(function (r) {
        return r.modelDefault && r.status !== 'na';
      })
      .map(function (r) {
        return { k: r.k, label: r.label, note: r.note };
      });
    var conditional = rows
      .filter(function (r) {
        return r.depends && ASKED[r.req] && r.status !== 'na' && !r.present;
      })
      .map(function (r) {
        return { k: r.k, label: r.label, why: 'Asked because of what is entered elsewhere on this project.' };
      });
    /* the next input: the review's own ranking, restricted to findings that name an input a person can fill in or confirm, minus what was skipped for now */
    var next = null,
      why = function (f, r) {
        return (f && f.detail) || (r && r.help) || '';
      };
    /* within a tier, the project's own order: the workflow's steps, then the order of the inputs in each step (the review's debt-and-tax-first ranking is for its list, not for walking a project) */
    var stepAt = {},
      rowAt = {};
    steps.forEach(function (st, i) {
      stepAt[st.id] = i;
    });
    rows.forEach(function (r, i) {
      rowAt[r.k] = i;
    });
    /* the walk: what stops the model calculating first (tier 1), then the project's own order, section by section and in the order the inputs sit on the page; the review's tiers (needed for investment-ready, not entered, to confirm) decide what is outstanding, not the order it is walked in */
    var ordered = F.filter(function (f) {
      return f.tier <= 4;
    })
      .slice()
      .sort(function (x, y) {
        var bx = x.tier <= 1 ? 0 : 1,
          by = y.tier <= 1 ? 0 : 1;
        if (bx !== by) return bx - by;
        var kx = x.field || (x.fieldsOf && x.fieldsOf[0]),
          ky = y.field || (y.fieldsOf && y.fieldsOf[0]);
        var sx = stepAt[fStep(x)] == null ? 99 : stepAt[fStep(x)],
          sy = stepAt[fStep(y)] == null ? 99 : stepAt[fStep(y)];
        if (sx !== sy) return sx - sy;
        var dr = (rowAt[kx] == null ? 999 : rowAt[kx]) - (rowAt[ky] == null ? 999 : rowAt[ky]);
        return dr || x.tier - y.tier;
      });
    var REASON = {
      acqLTV: 'it determines how much debt the project can support',
      acqLTC: 'it caps the loan against what the project costs',
      acqRate: 'it sets the debt service, and with it the coverage tests and every return',
      acqAmort: 'it sets the size of each loan payment',
      acqOrigFee: 'it is a closing cost that comes straight out of your equity',
      purchasePrice: 'every other number is measured against it',
      units: 'rents and expenses scale with the size of the building',
      exitCap: 'it sets the sale price, and most of the return is made at the sale',
      holdYears: 'it sets how long the cash flows run before the sale',
      taxRate: 'the after-tax returns rest on it',
      capGainsRate: 'the tax at the sale rests on it',
      depRecaptureRate: 'the tax at the sale rests on it',
      landValuePct: 'it sets how much of the price can be depreciated'
    };
    var STEPWHY = {
      property: 'the rest of the model is built on what the property is',
      price: 'the price and closing costs set how much equity the deal needs',
      income: 'income drives everything below it',
      expenses: 'expenses set the NOI that the lender and a buyer value',
      valueadd: 'the plan sets the cost and timing of the upside',
      debt: 'it determines how much debt the project can support',
      partners: 'it decides how the profit is shared',
      exit: 'the sale is where most of the return is made',
      tax: 'the after-tax returns rest on it',
      decision: 'it is the bar the deal is judged against'
    };
    /* Quick style: the same reason in a few words (the person chooses Guided or Quick; the data, the checks and the walk are the same) */
    var SHORT = {
      acqLTV: 'Sets how much debt the deal can carry.',
      acqLTC: 'Caps the loan against what the project costs.',
      acqRate: 'Drives debt service, coverage and every return.',
      acqAmort: 'Sets the size of each loan payment.',
      acqOrigFee: 'A closing cost paid from equity.',
      purchasePrice: 'Everything else is measured against it.',
      units: 'Rents and expenses scale with it.',
      exitCap: 'Sets the sale price and most of the return.',
      holdYears: 'Sets how long cash flows run before the sale.',
      taxRate: 'After-tax returns rest on it.',
      capGainsRate: 'Sets the tax at the sale.',
      depRecaptureRate: 'Sets the tax at the sale.',
      landValuePct: 'Sets how much of the price can be depreciated.'
    };
    var STEPSHORT = {
      property: 'The model is built on what the property is.',
      price: 'Sets the equity the deal needs.',
      income: 'Drives everything below it.',
      expenses: 'Sets the NOI that lenders and buyers value.',
      valueadd: 'Sets the cost and timing of the upside.',
      debt: 'Sets how much debt the deal can carry.',
      partners: 'Decides how the profit is shared.',
      exit: 'The sale is where most of the return is made.',
      tax: 'After-tax returns rest on it.',
      decision: 'The bar the deal is judged against.'
    };
    var shortOf = function (k, step, tier) {
      return tier <= 1 ? 'Required before the model can calculate.' : SHORT[k] || STEPSHORT[step] || '';
    };
    window.BK_GUIDE_SHORT = { field: SHORT, step: STEPSHORT };
    /* every other analysis's steps: the reason in a clause for Guided ("We're setting this now because ...") and in a few words for Quick */
    var MORE = {
      land: [
        'the land cost and the budget set how much equity the project needs',
        'Sets the cost and the equity the project needs.'
      ],
      mix: [
        'the unit mix and size set the rent roll everything else is built on',
        'The rent roll is built on the mix.'
      ],
      inplace: [
        'in-place rents and occupancy are the income the value starts from',
        'The starting income for the value.'
      ],
      market: [
        'market rents are the benchmark the in-place income is tested against',
        'The benchmark for in-place income.'
      ],
      vacancy: ['vacancy and credit loss reduce every dollar of income', 'Reduces every dollar of income.'],
      noi: ['NOI is the figure the value and the lender both rest on', 'The value and the loan rest on NOI.'],
      caprate: ['the cap rate turns NOI into value', 'Turns NOI into value.'],
      value: [
        'it is the value the rest of the analysis is measured against',
        'The figure the analysis is measured against.'
      ],
      review: ['it is the last check before the result is relied on', 'The last check before you rely on it.'],
      ops: ['operating income and costs set the NOI the analysis rests on', 'Sets the NOI the analysis rests on.'],
      existing: [
        'the existing loan sets what has to be repaid and what it costs today',
        'What the existing loan costs today.'
      ],
      proposed: [
        'the proposed loan terms drive the new payment and the proceeds',
        'Drive the new payment and the proceeds.'
      ],
      lender: ['the lender\u2019s tests decide how large the new loan can be', 'Decide how large the new loan can be.'],
      sizing: ['sizing sets the loan amount the tests allow', 'Sets the loan amount the tests allow.'],
      costs: ['costs reduce what is left for the owner', 'Reduce what is left for the owner.'],
      proceeds: [
        'proceeds are what the owner receives after repaying the old loan',
        'What you receive after repaying the old loan.'
      ],
      alts: [
        'the alternatives show what the decision is worth against the other choices',
        'Shows what it is worth against other choices.'
      ],
      forward: [
        'the forward view sets the income the hold decision is judged on',
        'Sets the income the decision is judged on.'
      ],
      capex: [
        'capital spending changes both the income and the cash needed',
        'Changes the income and the cash needed.'
      ],
      period: ['the hold period sets how long the cash flows run', 'Sets how long cash flows run.'],
      compare: ['it compares the choices on the same basis', 'Compares the choices on one basis.'],
      sens: ['it shows how far the result moves when the assumptions do', 'Shows how far the result moves.'],
      acq: ['the acquisition terms set the price and what closing needs', 'Sets the price and what closing needs.'],
      revenue: ['revenue is the top line everything below it depends on', 'The top line everything depends on.'],
      capital: [
        'the capital structure decides who funds the deal and on what terms',
        'Decides who funds the deal and how.'
      ],
      financing: ['it determines how much debt the project can support', 'Sets how much debt the deal can carry.'],
      su: ['sources and uses must tie before the numbers can be trusted', 'Sources and uses must tie.'],
      debtsched: [
        'the loan schedule sets the payments and the balance over time',
        'Sets payments and balance over time.'
      ],
      opcf: ['operating cash flow is what the property pays out each year', 'What the property pays out each year.'],
      reserves: [
        'reserves set aside the cash the property needs for capital items',
        'Cash set aside for capital items.'
      ],
      depr: ['depreciation sets the tax shield the after-tax return depends on', 'Sets the tax shield.'],
      aftertax: ['the after-tax return rests on these tax inputs', 'The after-tax return rests on them.'],
      refi: ['a refinance changes the loan, the cash out and the later returns', 'Changes the loan and the cash out.'],
      investors: [
        'the investors decide who puts in the equity and on what terms',
        'Decide who funds the equity and how.'
      ],
      waterfall: ['the waterfall decides how the profit is split', 'Decides how the profit is split.'],
      returns: ['the returns are the result the rest of the model produces', 'The result the model produces.'],
      overview: ['the overview sets what the portfolio is made of', 'Sets what the portfolio is made of.'],
      select: ['the selection decides which assets are counted', 'Decides which assets are counted.'],
      assets: ['each asset\u2019s figures feed the portfolio totals', 'Each asset feeds the totals.'],
      values: [
        'the values set the portfolio\u2019s worth and its leverage',
        'Sets the portfolio\u2019s worth and leverage.'
      ],
      consolidate: ['consolidation combines the assets on one basis', 'Combines the assets on one basis.'],
      risk: ['risk shows where the portfolio is most exposed', 'Shows where the portfolio is exposed.'],
      scenarios: [
        'scenarios show how the result changes when conditions do',
        'Shows how results change with conditions.'
      ],
      company: ['the company profile sets what is being valued', 'Sets what is being valued.'],
      ebitda: ['EBITDA is the earnings figure the value rests on', 'The value rests on EBITDA.'],
      wc: ['working capital ties up cash the business needs to run', 'Cash the business needs to run.'],
      fcf: ['free cash flow is what the owner can actually take out', 'What the owner can take out.'],
      valuation: ['it turns the earnings into a value', 'Turns earnings into value.']
    };
    Object.keys(MORE).forEach(function (id) {
      if (!STEPWHY[id]) STEPWHY[id] = MORE[id][0];
      if (!STEPSHORT[id]) STEPSHORT[id] = MORE[id][1];
    });
    window.BK_GUIDE_WHY = { field: REASON, step: STEPWHY };
    var reasonOf = function (k, step, tier) {
      var w = tier <= 1 ? 'the model cannot calculate without it' : REASON[k] || STEPWHY[step] || '';
      return w ? 'We\u2019re setting this now because ' + w + '.' : '';
    };
    /* the walk: everything still open in order; a question put off with Next comes back only once everything else has been asked, the longest-deferred first */
    var keyOf = function (f) {
        return f.field || (f.fieldsOf && f.fieldsOf[0]);
      },
      rowOf = function (k) {
        return rows.filter(function (x) {
          return x.k === k;
        })[0];
      },
      seenK = {};
    var open = ordered.filter(function (f) {
      var k = keyOf(f);
      if (!k || skipped[k] || seenK[k] || !rowOf(k)) return false;
      seenK[k] = 1;
      return true;
    });
    var walk = open
      .filter(function (f) {
        return !later[keyOf(f)];
      })
      .concat(
        open
          .filter(function (f) {
            return later[keyOf(f)];
          })
          .sort(function (a, b) {
            return Number(later[keyOf(a)]) - Number(later[keyOf(b)]);
          })
      );
    for (var i = 0; i < walk.length && !next; i++) {
      var f = walk[i];
      var k = keyOf(f),
        r = rowOf(k);
      var secNow =
          secs.filter(function (x) {
            return x.id === fStep(f);
          })[0] || null,
        inSec = open.filter(function (g) {
          return fStep(g) === fStep(f);
        }),
        done0 = secNow ? secNow.entered : 0;
      next = {
        k: k,
        label: r.label,
        reason: reasonOf(k, fStep(f), f.tier),
        shortReason: shortOf(k, fStep(f), f.tier),
        position: secNow ? { index: done0 + inSec.indexOf(f) + 1, total: done0 + inSec.length } : null,
        section: fStep(f),
        sectionTitle:
          (
            secs.filter(function (x) {
              return x.id === fStep(f);
            })[0] || {}
          ).title || r.step,
        sheet: r.sheet,
        tier: f.tier,
        finding: f.title,
        why: why(f, r),
        help: r.help || '',
        kind: f.kind
      };
    }
    if (focusK) {
      var fr = rows.filter(function (x) {
        return x.k === focusK;
      })[0];
      if (fr) {
        var fsec =
          secs.filter(function (x) {
            return x.id === fr.stepId;
          })[0] || null;
        next = {
          k: focusK,
          label: fr.label,
          reason: reasonOf(focusK, fr.stepId, 3),
          shortReason: shortOf(focusK, fr.stepId, 3),
          position: fsec ? { index: Math.min(fsec.total, fsec.entered + 1), total: fsec.total } : null,
          section: fr.stepId,
          sectionTitle: (fsec || {}).title || fr.step,
          sheet: fr.sheet,
          tier: 3,
          finding: '',
          why: fr.help || '',
          help: fr.help || '',
          kind: 'focus',
          focused: true
        };
      }
    }
    var sg = next
      ? safe(function () {
          var fl = R.field(next.k);
          return fl && typeof fl.sug === 'function' ? fl.sug(s) : null;
        }, null)
      : null;
    if (next && sg && sg.v != null)
      next.suggest = {
        value: sg.v,
        text: safe(function () {
          return window.bkKindFmt(R.field(next.k), sg.v);
        }, String(sg.v)),
        why: sg.why || '',
        from: "the guide's own suggestion"
      };
    if (next && s._imp) {
      var im = s._imp.fields && s._imp.fields[next.k];
      next.document = im
        ? {
            source: s._imp.source,
            note: im.why || 'read from the document with low confidence; confirm it',
            level: im.l
          }
        : {
            source: s._imp.source,
            note: 'The document on file (' + s._imp.source + ') did not give a value for this.'
          };
    }
    var skippedList = Object.keys(skipped).filter(function (k) {
      return skipped[k];
    });
    return {
      analysis: a.id,
      analysisName: a.name,
      dealType: s.dealType,
      sections: secs,
      counts: {
        completed: count('completed'),
        started: count('started'),
        review: count('review'),
        notstarted: count('notstarted'),
        optional: count('optional'),
        na: count('na'),
        applicable: applicable.length
      },
      progress: {
        entered: ent,
        total: tot,
        pct: tot ? Math.round((100 * ent) / tot) : 0,
        sectionsDone: done,
        sections: applicable.length
      },
      pages: pages,
      missing: missing,
      invalid: invalid,
      warnings: warnings,
      confirmations: confirm,
      conditional: conditional,
      findings: F.filter(function (f) {
        return f.tier <= 4;
      }),
      skipped: skippedList,
      can: !rd || rd.canCalculate !== false,
      readiness: rd,
      next: next,
      fingerprint: window.bkFingerprint(s)
    };
  }
  /* focusK: ask about this input instead of the next one in the walk (the person chose it: a Go button, a conflict link, a section) */
  window.bkCompletion = function (s, focusK) {
    return window.bkReadScratch(function () {
      return reading(undefined, focusK);
    });
  };
  /* the same reading for a saved project that is not open: on a scratch copy of its inputs, nothing written */
  window.bkCompletionFor = function (snap) {
    if (!snap) return window.bkCompletion();
    return typeof window.bkScenarioRun === 'function'
      ? window.bkScenarioRun(snap, function () {
          return window.bkCompletion();
        })
      : null;
  };
  window.BK_COMPLETION_LABELS = LABEL;
  /* What a prepared draft or a checked report carries: the reading it was made from and the fingerprint of the assumptions and confirmations behind it. It is stale the moment the project no longer fingerprints the same: a changed assumption,
   an uploaded or replaced document, a changed choice that moves what applies, a confirmed default or an acknowledged check all change the fingerprint, and the reading is always redone from the saved project, never from the record. */
  window.bkReadinessRecord = function (s) {
    s = s || bkLoad();
    var c = window.bkCompletion(s);
    return {
      fingerprint: c.fingerprint,
      at: new Date().toISOString(),
      can: c.can,
      progress: c.progress,
      counts: c.counts,
      missing: c.missing.length,
      invalid: c.invalid.length,
      findings: c.findings.length
    };
  };
  window.bkReadinessStale = function (rec, s) {
    return !rec || !rec.fingerprint || rec.fingerprint !== window.bkFingerprint(s || bkLoad());
  };
  /* every save of the open project, however it happened (a box, an import, the guide, a document): the screens that show the reading refresh from this, not from the event that caused the save */
  var wl = { fn: [], last: null, t: null };
  function raw() {
    try {
      return typeof BK_STORE !== 'undefined' ? localStorage.getItem(BK_STORE) : null;
    } catch (e) {
      return null;
    }
  }
  window.bkOnDealChange = function (fn) {
    wl.fn.push(fn);
    if (!wl.t) {
      wl.last = raw();
      wl.t = setInterval(function () {
        if (document.hidden) return;
        var r = raw();
        if (r !== wl.last) {
          wl.last = r;
          wl.fn.forEach(function (f) {
            try {
              f();
            } catch (e) {}
          });
        }
      }, 250);
    }
  };
})();
