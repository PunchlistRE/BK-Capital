/* Step-by-step guide: one section at a time, essentials only, nothing written until you confirm, skipped steps remembered. Toggle in the header. */
(function () {
  'use strict';
  if (typeof RENDERERS === 'undefined' || typeof window.bkLoad !== 'function') return;
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function safe(f, d) {
    try {
      var v = f();
      return v === undefined ? d : v;
    } catch (e) {
      return d;
    }
  }
  function active() {
    return typeof window.bkHasActiveDeal !== 'function' || window.bkHasActiveDeal();
  }
  var PREF = 'bkcapital.guide.on';
  function prefOn() {
    try {
      return localStorage.getItem(PREF) === '1';
    } catch (e) {
      return false;
    }
  }
  function setPref(v) {
    try {
      localStorage.setItem(PREF, v ? '1' : '0');
    } catch (e) {}
  }
  var st = { step: null, draft: {}, screen: '', checked: {}, q: null, depth: null, fi: 0 };
  /* per-deal guide memory kept in the browser, not on the deal: the depth chosen and the step last open (resume anywhere) */
  function memKey(k) {
    var id = '';
    try {
      id = String((bkLoad() || {}).dealId || '');
    } catch (e) {}
    return 'bkcapital.guide.' + id + '.' + k;
  }
  function memGet(k) {
    try {
      return localStorage.getItem(memKey(k));
    } catch (e) {
      return null;
    }
  }
  function memSet(k, v) {
    try {
      localStorage.setItem(memKey(k), v);
    } catch (e) {}
  }
  function depth() {
    return st.depth || memGet('depth') || 'standard';
  }
  /* Full depth: each step also asks the optional figures of its own area (keys that exist in the registry's field dictionary; none is required) */
  var FULL_EXTRA = {
    property: ['gla', 'commercialArea', 'commercialUnits'],
    income: [
      'oiLaundry',
      'oiLateFees',
      'oiPetRent',
      'oiPetFees',
      'oiParking',
      'oiStorage',
      'oiRubsPct',
      'badDebtPct',
      'concessionPct',
      'lossToLeasePct',
      'renoUnitsPerYear',
      'renoDownMonths',
      'renoPremium',
      'renoCapexPerUnit'
    ],
    expenses: ['utilities', 'rm', 'payroll', 'contract', 'ga', 'reserves'],
    debt: [
      'acqIO',
      'acqOrigFee',
      'debtIndexFloor',
      'rateCapStrike',
      'debtResetMonths',
      'debtIndexDrift',
      'debtDayCount',
      'recourse',
      'prepayType',
      'debtExitFeePct',
      'acqDSCR',
      'acqDebtYield'
    ],
    exit: ['saleCostPct', 'rentGrowth', 'opexGrowth']
  };

  /* ------------------------------------------------------------ what each step asks (essentials only; "add detail" opens the full sheet) */
  function f(k, label, t, o) {
    return Object.assign({ k: k, label: label, t: t }, o || {});
  }
  var INC = {
    id: 'income',
    title: 'Rents and other income',
    why: 'Income is what everything else rests on. Use the rent the units earn today; add the upside later, on purpose.',
    sheet: 'Deal Underwrite',
    fields: [
      f('avgRent', 'Average rent per unit, per month', 'money', {
        req: 1,
        help: 'Total monthly scheduled rent divided by units.'
      }),
      f('otherIncomePerUnit', 'Other income per unit, per year', 'money', {
        help: 'Laundry, parking, fees, utility bill-back.'
      }),
      f('vacancy', 'Vacancy', 'pct', {
        req: 1,
        sug: function (s) {
          return {
            v: 0.05,
            why: window.bkVacWhy
              ? window.bkVacWhy(s || (typeof bkLoad === 'function' ? bkLoad() : {}))
              : 'Stabilized multifamily is usually underwritten at 5%. Use more if the building is not full.'
          };
        }
      })
    ]
  };
  var EXP = function (dev) {
    return {
      id: 'expenses',
      title: 'Operating expenses',
      why: 'Use the last twelve months where you have them. A missing line (management, repairs, reserves) is the most common way an NOI looks better than it is.',
      sheet: 'Deal Underwrite',
      fields: [
        f('taxes', 'Real estate taxes, per year', 'money', { req: 1 }),
        f('insurance', 'Insurance, per year', 'money', { req: 1 }),
        f('utilities', 'Utilities the owner pays, per year', 'money'),
        f('rm', 'Repairs and maintenance, per year', 'money', { req: 1 }),
        f('mgmtPct', 'Management fee, % of income', 'pct', {
          req: 1,
          sug: function () {
            return {
              v: 0.03,
              why: 'Third-party managers charge about 3% to 5% of collected income. Include a fee even if you self-manage.'
            };
          }
        }),
        f('payroll', 'On-site payroll, per year', 'money'),
        f('contract', 'Contract services (landscaping, snow, pest), per year', 'money'),
        f('ga', 'General, admin and other, per year', 'money'),
        f('reserves', 'Replacement reserves, per year', 'money', {
          sug: function (s) {
            var u = Number(s.units) || 0;
            return u ? { v: u * 300, why: 'Reserves are usually $250 to $300 a unit a year (' + u + ' units).' } : null;
          }
        })
      ]
    };
  };
  var EXIT = {
    id: 'exit',
    title: 'Hold and exit',
    why: 'How long you keep it and what you assume it sells for. The exit cap rate moves the answer more than anything else here.',
    sheet: 'Deal Underwrite',
    fields: [
      f('holdYears', 'Hold period, years', 'int', {
        req: 1,
        sug: function () {
          return { v: 5, why: 'Five years is the usual base case.' };
        }
      }),
      f('exitCap', 'Exit cap rate', 'pct', {
        req: 1,
        sug: function (s) {
          var c = safe(function () {
              return bkCalc();
            }, {}),
            p = Number(s.purchasePrice) || 0;
          return c.noi && p
            ? {
                v: Math.round((c.noi / p + 0.0025) * 10000) / 10000,
                why:
                  'The going-in cap rate (' +
                  ((c.noi / p) * 100).toFixed(2) +
                  '%) plus 0.25%, so the sale is not assumed to be better than the purchase.'
              }
            : { v: 0.06, why: 'No price or income yet; 6% is a placeholder.' };
        }
      }),
      f('rentGrowth', 'Annual rent growth', 'pct', {
        sug: function () {
          return { v: 0.03, why: '3% is a common long-run assumption; use less in a soft market.' };
        }
      }),
      f('opexGrowth', 'Annual expense growth', 'pct', {
        sug: function () {
          return { v: 0.03, why: 'Expenses usually grow at about 3% a year.' };
        }
      }),
      f('saleCostPct', 'Cost of sale, % of price', 'pct', {
        sug: function () {
          return { v: 0.02, why: 'Broker and closing costs on a sale are about 2%.' };
        }
      })
    ]
  };
  var ACQ = [
    {
      id: 'property',
      title: 'The property',
      why: 'The basics that size everything else.',
      sheet: 'Deal Underwrite',
      fields: [
        f('name', 'Name', 'text', { req: 1 }),
        f('location', 'City, state', 'text'),
        f('units', 'Units', 'int', { req: 1 }),
        f('gsf', 'Building area, SF', 'int')
      ]
    },
    {
      id: 'price',
      title: 'Price and closing',
      why: 'What you pay and what it costs to close.',
      sheet: 'Deal Underwrite',
      fields: [
        f('purchasePrice', 'Purchase price', 'money', { req: 1 }),
        f('closingCostsPct', 'Closing costs, % of price', 'pct', {
          req: 1,
          sug: function () {
            return { v: 0.02, why: 'Legal, title, lender fees and inspections are typically 1.5% to 3%.' };
          }
        }),
        f('closing', 'Closing date', 'text', { help: 'For example 3/1/2027.' })
      ]
    },
    INC,
    EXP(false),
    {
      id: 'debt',
      title: 'Financing',
      why: 'The loan changes the return and the risk. Skip it and the returns shown are all-cash.',
      sheet: 'Debt',
      fields: [
        f('debtEnabled', 'Use acquisition debt', 'bool'),
        f('acqLTV', 'Loan-to-value, max', 'pct', {
          req: 1,
          sug: function () {
            return { v: 0.65, why: 'Most lenders cap multifamily at 65% to 75%; 65% is a safe starting point.' };
          }
        }),
        f('acqRate', 'Interest rate', 'pct', {
          req: 1,
          sug: function () {
            return { v: 0.0675, why: 'A placeholder until you have a lender quote.' };
          }
        }),
        f('acqAmort', 'Amortization, years', 'int', {
          sug: function () {
            return { v: 30, why: '30 years is standard.' };
          }
        }),
        f('acqIO', 'Interest-only years', 'num', { help: '0 if none.' }),
        f('acqOrigFee', 'Origination fee, %', 'pct', {
          sug: function () {
            return { v: 0.01, why: '1% is typical.' };
          }
        })
      ]
    },
    EXIT
  ];
  var DEVS = [
    {
      id: 'property',
      title: 'The project',
      why: 'What is being built.',
      sheet: 'Deal Underwrite',
      fields: [
        f('name', 'Name', 'text', { req: 1 }),
        f('location', 'City, state', 'text'),
        f('units', 'Residential units', 'int', { req: 1 }),
        f('gsf', 'Gross building area, SF', 'int')
      ]
    },
    {
      id: 'land',
      title: 'Land and budget',
      why: 'The two big costs. Land is the price; the construction budget is hard and soft costs together.',
      sheet: 'Deal Underwrite',
      fields: [
        f('purchasePrice', 'Land price', 'money', { req: 1 }),
        f('sourceConstruction', 'Construction budget (hard + soft)', 'money', { req: 1 }),
        f('closing', 'Closing date', 'text'),
        f('predevMonths', 'Pre-development, months', 'int', {
          sug: function () {
            return { v: 6, why: 'Permits and bidding usually take 3 to 9 months.' };
          }
        }),
        f('constructionMonths', 'Construction, months', 'int', {
          req: 1,
          sug: function () {
            return { v: 18, why: 'Mid-rise multifamily usually builds in 16 to 24 months.' };
          }
        }),
        f('leaseupMonths', 'Lease-up, months', 'int', {
          sug: function () {
            return { v: 12, why: 'New buildings usually lease up in 10 to 16 months.' };
          }
        })
      ]
    },
    INC,
    EXP(true),
    {
      id: 'debt',
      title: 'Financing',
      why: 'A construction loan, then a permanent loan once the building is stabilized.',
      sheet: 'Debt',
      fields: [
        f('conLTC', 'Construction loan, % of cost', 'pct', {
          req: 1,
          sug: function () {
            return { v: 0.65, why: 'Construction lenders usually lend 60% to 70% of cost.' };
          }
        }),
        f('conRate', 'Construction loan rate', 'pct', {
          req: 1,
          sug: function () {
            return { v: 0.075, why: 'A placeholder until you have a quote.' };
          }
        }),
        f('permRate', 'Permanent loan rate', 'pct', {
          sug: function () {
            return { v: 0.0675, why: 'A placeholder until you have a quote.' };
          }
        }),
        f('permAmort', 'Permanent amortization, years', 'int', {
          sug: function () {
            return { v: 30, why: '30 years is standard.' };
          }
        })
      ]
    },
    EXIT
  ];
  /* the steps come from the analysis registry (src/139d): the deal's own analysis decides them. The lists above are the fallback if the registry is not loaded. */
  /* the two "type" questions, said plainly: what the building is (it decides which benchmarks and which steps apply) and what you plan to do with it (it decides whether the renovation steps appear) */
  var SWITCH = {
    loanType: 1,
    loanPurpose: 1,
    lenderType: 1,
    debtRateType: 1,
    debtIndexName: 1,
    debtIndexTenor: 1,
    repayType: 1,
    debtEnabled: 1
  };
  var CHOICE_COPY = {
    debtRateType: {
      label: 'How is the interest rate set?',
      help: 'This decides which rate questions follow. SOFR is a floating benchmark: a loan priced over it either floats or locks the rate at closing.',
      opts: {
        Fixed: 'One contractual rate for the whole term. Enter the rate.',
        'Fixed (SOFR-based)':
          'SOFR plus a spread on the lock date, then fixed for the term. Later moves in SOFR do not change it.',
        Floating:
          "An index (usually SOFR) plus a spread, reset through the term. Later months follow your rate outlook, not today's rate."
      }
    },
    ioBasis: {
      label: 'After the interest-only period, what does it amortize over?',
      help: 'Decides the payment after the interest-only months and whether anything is left to repay at maturity.',
      opts: {
        'Stated schedule': 'The stated amortization schedule (for example 30 years); a balloon is left at maturity.',
        'Remaining term': 'The rest of the loan term, so the loan is paid off by maturity.'
      }
    },
    repayType: {
      label: 'How is the principal repaid?',
      help: 'Decides the payment and what is still owed at maturity or sale.',
      opts: {
        'Fully amortizing': 'Paid off over the term: nothing left at maturity.',
        'Interest only': 'Interest only for the whole term: the full loan is repaid at maturity or sale.',
        'Partial interest only':
          'Interest only for part of the term, then amortizing. You also choose what it amortizes over: the stated schedule, or the remaining term so the loan is paid off at maturity.',
        'Interest only then amortizing':
          'Interest only for the period you enter, then amortizing on the stated schedule; a balloon is left at maturity if that schedule is longer than the rest of the term.',
        Balloon: 'Amortizes over a longer schedule than the term; the rest is repaid at maturity.'
      }
    },
    propertyType: {
      label: 'What kind of building is it?',
      short: 'Property type',
      help: 'The use of the building. It decides which market benchmarks apply (they are for multifamily) and whether the commercial-space step is asked.',
      opts: {
        Multifamily: 'Apartments. Market benchmarks apply.',
        'Mixed-Use': 'Apartments with shops or offices. Adds the commercial-space step.',
        Industrial: 'Warehouse or flex. Adds the commercial-space step; no multifamily benchmarks.',
        Retail: 'Shops. Adds the commercial-space step; no multifamily benchmarks.',
        Office: 'Offices. Adds the commercial-space step; no multifamily benchmarks.',
        Hospitality: 'Hotel. Underwritten on the standard steps.',
        Land: 'Vacant land.',
        Other: 'Anything else.'
      }
    },
    acqStrategy: {
      label: 'What is your plan for it?',
      help: 'Your business plan, not the building. It decides whether the guide asks about renovations and extra income.',
      opts: {
        Stabilized: 'Buy it as it is and hold. No renovation step.',
        'Value-add': 'Renovate or reposition to raise rents. Adds the value-add step.',
        Opportunistic: 'Heavy change or turnaround. Adds the value-add step.',
        'Lease-up': 'Fill vacant space. Adds the value-add step.',
        Redevelopment: 'Rebuild or convert. Adds the value-add step.',
        'Portfolio acquisition': 'One deal in a larger purchase. No renovation step.'
      }
    }
  };
  function fromRegistry(s) {
    var R = window.BKReg;
    if (!R) return null;
    var a = R.of(s),
      wf = a && a.live ? R.workflow(a.id) : null;
    if (!wf || !wf.length) return null;
    return wf
      .filter(function (st) {
        return (
          typeof st.when !== 'function' ||
          safe(function () {
            return st.when(s);
          }, true)
        );
      })
      .map(function (st) {
        return {
          id: st.id,
          title: st.title,
          why: st.why,
          sheet: st.sheet,
          skippable: !!st.skippable,
          fields: (st.fields || [])
            .filter(function (e) {
              var d = R.field(e.k);
              return d && d.kind !== 'derived' && d.kind !== 'table' && R.requirement(e, s) !== 'na';
            })
            .map(function (e) {
              var d = R.field(e.k),
                o = { k: e.k, label: e.label || d.label, t: d.kind === 'choice' ? 'text' : d.kind };
              if (d.kind === 'choice' && d.options) o.opts = d.options.slice();
              var cp = CHOICE_COPY[e.k];
              if (cp) {
                o.short = cp.short || o.label;
                o.label = cp.label;
                o.help = cp.help;
                o.optHelp = cp.opts;
              }
              var rq = R.requirement(e, s);
              if (rq === 'required' || rq === 'needed') o.req = 1;
              else if (rq === 'expected') o.expected = 1;
              /* required / needed: the model's own (src/081); expected: flagged while blank, never blocking */ var h =
                e.help || d.help;
              if (h) o.help = h;
              var sg = e.sug || d.sug;
              if (sg) o.sug = sg;
              if (cp) o.help = cp.help;
              return o;
            })
        };
      });
  }
  var FULL_EXTRA_DEV = {
    property: ['gla', 'commercialArea', 'commercialUnits'],
    income: ['badDebtPct', 'concessionPct'],
    expenses: ['reserves'],
    debt: ['conFixedAmt', 'permRate', 'permAmort'],
    exit: ['saleCostPct', 'rentGrowth', 'opexGrowth']
  }; /* a development has no renovation program or acquisition loan: its Full detail is its own */
  function fullExtras(list, s) {
    var R = window.BKReg;
    if (!R || depth() !== 'full') return list;
    var EX = /develop/i.test(String((s || {}).dealType || '')) ? FULL_EXTRA_DEV : FULL_EXTRA;
    return list.map(function (sec) {
      var have = {};
      sec.fields.forEach(function (fl) {
        have[fl.k] = 1;
      });
      var add = (EX[sec.id] || [])
        .filter(function (k) {
          var d = R.field(k);
          return (
            d &&
            !have[k] &&
            d.kind !== 'derived' &&
            d.kind !== 'table' &&
            !d.planned &&
            !(
              typeof d.when === 'function' &&
              !safe(function () {
                return d.when(s || {});
              }, true)
            )
          );
        })
        .map(function (k) {
          var d = R.field(k),
            o = { k: k, label: d.label, t: d.kind === 'choice' ? 'text' : d.kind };
          if (d.help) o.help = d.help;
          if (d.sug) o.sug = d.sug;
          return o;
        });
      return add.length ? Object.assign({}, sec, { fields: sec.fields.concat(add) }) : sec;
    });
  }
  /* questions that apply only when the deal has commercial space: rent, recoveries and vacancy on commercial space are asked (and suggested) once there is
   commercial area, a suite count, a commercial lease, or a figure already entered; a residential deal is never asked for a commercial vacancy rate */
  var COMM_ONLY = { commercialRent: 1, recovery: 1, commercialVacancy: 1 };
  function hasComm(d) {
    var n = function (k) {
      return Number(d[k]) || 0;
    };
    return (
      n('commercialArea') > 0 ||
      n('commercialUnits') > 0 ||
      n('commercialRent') > 0 ||
      n('recovery') > 0 ||
      (Array.isArray(d.leases) && d.leases.length > 0)
    );
  }
  function sections(s) {
    s = s || bkLoad();
    var d = Object.assign({}, s, st.draft || {}),
      list = fullExtras(fromRegistry(d) || (/develop/i.test(String(s.dealType || '')) ? DEVS : ACQ), d),
      comm =
        hasComm(
          d
        ); /* the steps follow the answers being typed: picking a floating rate shows the index questions at once */
    return comm
      ? list
      : list.map(function (sec) {
          return Object.assign({}, sec, {
            fields: sec.fields.filter(function (fl) {
              return !COMM_ONLY[fl.k];
            })
          });
        });
  }
  window.bkGuideSections = function (s) {
    return sections(s);
  };

  /* ------------------------------------------------------------ values */
  function gstate(s) {
    var g = (s && s._guide) || {};
    return {
      done: g.done || {},
      skipped: g.skipped || {},
      from: g.from || null,
      assumed: g.assumed || [],
      confirmed: g.confirmed || {}
    };
  }
  function fmt(fl, v) {
    if (fl.t === 'bool') return !!v;
    if (v == null || v === '' || (fl.t !== 'text' && Number(v) === 0)) return '';
    if (fl.t === 'pct') return (Math.round(Number(v) * 10000) / 100).toString();
    if (fl.t === 'money' || fl.t === 'int')
      return isFinite(Number(v)) ? Math.round(Number(v)).toLocaleString('en-US') : String(v);
    return String(v);
  }
  function parse(fl, raw) {
    raw = String(raw).trim();
    if (fl.t === 'text') return raw;
    var n = parseFloat(raw.replace(/[^0-9.-]/g, ''));
    if (!isFinite(n)) return null;
    return fl.t === 'pct' ? n / 100 : n;
  }
  var SRC = { purchasePrice: 'price', units: 'units', gsf: 'sf', avgRent: 'unitMix', name: 'name', location: 'name' };
  function srcPage(g, k) {
    if (!g.from || !g.from.pages) return null;
    var key = SRC[k] || 'income';
    return g.from.pages[key] || g.from.pages.income || null;
  }
  function money0(n) {
    var r = Math.round(n);
    return r < 0 ? '($' + (-r).toLocaleString('en-US') + ')' : '$' + r.toLocaleString('en-US');
  } /* a negative amount in parentheses, as on the reports (not "$-894,000") */
  function cur(s, fl) {
    return Object.prototype.hasOwnProperty.call(st.draft, fl.k) ? st.draft[fl.k] : s[fl.k];
  }
  function missing(sec, s) {
    var rr = typeof window.bkRequiredRows === 'function' ? window.bkRequiredRows().core : {};
    return sec.fields.filter(function (fl) {
      if (Object.prototype.hasOwnProperty.call(rr, fl.k)) return true;
      if (!fl.req) return false;
      var v = s[fl.k];
      return fl.t === 'text' ? !String(v || '').trim() : !(Number(v) > 0);
    });
  }
  function status(sec, s, g) {
    if (g.skipped[sec.id]) return 'skipped';
    var m = missing(sec, s).length;
    if (g.done[sec.id]) return m ? 'partial' : 'done';
    return m ? 'todo' : 'filled';
  }

  /* ------------------------------------------------------------ reading the deal as it stands: advice, impact, one-line summaries */
  function pc(v, d) {
    return v == null || !isFinite(v) ? '—' : (v * 100).toFixed(d == null ? 1 : d) + '%';
  }
  function irrWith(ov) {
    return safe(function () {
      return window.bkRunWith(ov || {}, function () {
        var m = bkMonthlyReturns();
        return { irr: m.irr, moic: m.moic };
      });
    }, null);
  }
  /* where a market range comes from: the Market Benchmarks page, with the date of its figures (a range is never presented without its source) */
  function srcOf(r) {
    var a = (r && (r.asOf || (r.def && r.def.asOf))) || '';
    return 'Market Benchmarks' + (a ? ', ' + a : '');
  }
  function advice(s) {
    var out = [],
      dev = /develop/i.test(String(s.dealType || '')),
      units = Number(s.units) || 0,
      price = Number(s.purchasePrice) || 0,
      c =
        safe(function () {
          return bkCalc();
        }, {}) || {},
      noi = Number(c.noi) || 0,
      egi = Number(c.egi) || 0;
    var FIELD_OF = [
      [/^Vacancy/, 'vacancy'],
      [/management fee/, 'mgmtPct'],
      [/replacement reserves/, 'reserves'],
      [/^Insurance/, 'insurance'],
      [/^Taxes are/, 'taxes'],
      [/^You sell at/, 'exitCap'],
      [/^A hold of/, 'holdYears'],
      [/^Rent growth/, 'rentGrowth'],
      [/^Expenses grow/, 'opexGrowth'],
      [/^Closing costs/, 'closingCostsPct'],
      [/^The loan will be/, 'acqLTV'],
      [/^Loan-to-value is/i, 'acqLTV'],
      [/^(Interest rate|Rate) is/i, 'acqRate'],
      [/^A construction period/, 'constructionMonths']
    ];
    function add(sec, lvl, text, fix) {
      var f = fix ? fix.k : null;
      if (!f)
        FIELD_OF.some(function (r) {
          if (r[0].test(text)) {
            f = r[1];
            return true;
          }
          return false;
        });
      out.push({ sec: sec, lvl: lvl, text: text, fix: fix || null, field: f });
    }
    if (Number(s.vacancy) < 0.03)
      add(
        'income',
        'warn',
        'Vacancy is ' +
          pc(Number(s.vacancy), 1) +
          '. Even full buildings turn over; underwriting at 5% is the usual cushion.',
        { k: 'vacancy', v: 0.05, label: 'Propose 5%' }
      );
    if (!(Number(s.mgmtPct) > 0) && egi)
      add(
        'expenses',
        'warn',
        'There is no management fee. A buyer or lender will add 3% to 5% of income, even if you self-manage.',
        { k: 'mgmtPct', v: 0.03, label: 'Propose 3%' }
      );
    if (!(Number(s.reserves) > 0) && units)
      add(
        'expenses',
        'warn',
        'No replacement reserves. They are usually $250 to $300 a unit a year (' +
          money0(units * 300) +
          ' for ' +
          units +
          ' units).',
        { k: 'reserves', v: units * 300, label: 'Propose ' + money0(units * 300) }
      );
    if (!(Number(s.insurance) > 0)) add('expenses', 'warn', 'Insurance is blank; it is a real cost on every building.');
    if (egi && noi) {
      var ratio = 1 - noi / egi;
      if (ratio < 0.33)
        add(
          'expenses',
          'warn',
          'Expenses are only ' +
            pc(ratio, 0) +
            ' of income. Multifamily usually runs 35% to 50%; a low ratio often means a missing line.'
        );
      else if (ratio > 0.55)
        add(
          'expenses',
          'info',
          'Expenses are ' + pc(ratio, 0) + ' of income, on the heavy side. Check taxes and utilities.'
        );
    }
    /* LIGHT EXPENSE LINES: an entered line far below what a building this size usually runs reads as a missing cost. A proposal only (the deal is not changed until it is accepted); a blank line is the expected-input rule's, not this one. The floors are a convention shown in the text: dollars a unit a year. */
    if (!dev && units >= 5)
      [
        ['rm', 'Repairs and maintenance', 250, 'about $400 to $700 a unit'],
        ['payroll', 'On-site payroll', 300, 'about $500 to $1,000 a unit'],
        ['contract', 'Contract services', 150, 'about $250 to $500 a unit']
      ].forEach(function (L) {
        var v = Number(s[L[0]]);
        if (v > 0 && v / units < L[2]) {
          var fl = Math.round(units * L[2]);
          add(
            'expenses',
            'info',
            L[1] +
              ' is ' +
              money0(v) +
              ' a year, ' +
              money0(v / units) +
              ' a unit. Buildings this size usually run ' +
              L[3] +
              '; a figure this low often means a missing cost.',
            { k: L[0], v: fl, label: 'Propose ' + money0(fl) }
          );
        }
      });
    if (price && Number(s.taxes) > 0) {
      var tr = Number(s.taxes) / price;
      if (tr < 0.006)
        add(
          'expenses',
          'info',
          'Taxes are ' +
            pc(tr, 2) +
            ' of price. Many towns reassess at sale; check what the bill becomes at your price.'
        );
    }
    if (!dev && price && noi && Number(s.exitCap) > 0) {
      var going = noi / price;
      /* on a development the price is the land: the yield on cost is the test (the spread advice below) */ if (
        Number(s.exitCap) <
        going - 0.0005
      )
        add(
          'exit',
          'warn',
          'You sell at a ' +
            pc(Number(s.exitCap), 2) +
            ' cap but buy at ' +
            pc(going, 2) +
            '. That adds value on paper. Selling at the going-in cap or a little higher is the cautious case.',
          { k: 'exitCap', v: Math.round((going + 0.0025) * 10000) / 10000, label: 'Propose ' + pc(going + 0.0025, 2) }
        );
    }
    if (Number(s.holdYears) > 0 && (Number(s.holdYears) < 3 || Number(s.holdYears) > 10))
      add('exit', 'info', 'A hold of ' + s.holdYears + ' years is unusual. Five to seven is typical.');
    if (Number(s.rentGrowth) > 0.04)
      add('exit', 'warn', 'Rent growth of ' + pc(Number(s.rentGrowth), 1) + ' a year is aggressive over a full hold.', {
        k: 'rentGrowth',
        v: 0.03,
        label: 'Propose 3%'
      });
    if (Number(s.rentGrowth) > 0 && Number(s.opexGrowth) > 0 && Number(s.opexGrowth) < Number(s.rentGrowth) - 0.015)
      add(
        'exit',
        'info',
        'Expenses grow ' +
          pc(Number(s.opexGrowth), 1) +
          ' against rents at ' +
          pc(Number(s.rentGrowth), 1) +
          '. Costs rarely grow slower than rents for long.'
      );
    if (!(Number(s.closingCostsPct) > 0))
      add('price', 'warn', 'Closing costs are zero. Legal, title and lender fees are typically 1.5% to 3% of price.', {
        k: 'closingCostsPct',
        v: 0.02,
        label: 'Propose 2%'
      });
    if (!dev && s.debtEnabled !== false) {
      var d = safe(function () {
        return bkDebt();
      }, null);
      if (d && d.loan) {
        if (d.binding && d.binding !== 'LTV' && Number(s.acqLTV) > 0 && d.byLTV && d.loan < d.byLTV * 0.97)
          add(
            'debt',
            'info',
            'The loan will be ' +
              money0(d.loan) +
              ', sized by ' +
              (d.binding === 'DSCR' ? 'the lender DSCR requirement' : d.binding === 'LTC' ? 'cost' : d.binding) +
              ', not the ' +
              pc(Number(s.acqLTV), 0) +
              ' loan-to-value you set (' +
              money0(d.byLTV) +
              ').'
          );
        if (d.dscr && d.dscr < 1.2)
          add('debt', 'warn', 'Year-1 coverage is ' + d.dscr.toFixed(2) + 'x. Most lenders want 1.20x to 1.25x.');
      }
      var mk = safe(function () {
        return bkMarketCompare();
      }, null);
      if (mk && mk.rows) {
        mk.rows.forEach(function (r) {
          if (r.status !== 'IN RANGE' && (r.id === 'rate' || r.id === 'ltv'))
            add(
              'debt',
              'info',
              r.label +
                ' is ' +
                (r.id === 'ltv' ? pc(r.value, 0) : pc(r.value, 2)) +
                ', ' +
                r.status.toLowerCase() +
                ' (' +
                (r.id === 'ltv' ? pc(r.low, 0) + ' to ' + pc(r.high, 0) : pc(r.low, 2) + ' to ' + pc(r.high, 2)) +
                '; ' +
                srcOf(r) +
                ').'
            );
          if (r.status !== 'IN RANGE' && r.id === 'opexUnit')
            add(
              'expenses',
              'info',
              'Operating expenses per unit are ' +
                money0(r.value) +
                ', ' +
                r.status.toLowerCase() +
                ' (' +
                money0(r.low) +
                ' to ' +
                money0(r.high) +
                '; ' +
                srcOf(r) +
                ').'
            );
        });
      }
    }
    if (dev) {
      var cm = Number(s.constructionMonths) || 0;
      if (cm && (cm < 12 || cm > 30))
        add('land', 'info', 'A construction period of ' + cm + ' months is outside the usual 12 to 30.');
      var gate = safe(function () {
        return bkDealGate();
      }, null);
      var sp =
        gate && gate.rows
          ? gate.rows.filter(function (r) {
              return r.id === 'devSpread' && r.applicable;
            })[0]
          : null;
      if (sp && sp.value != null && sp.value < sp.threshold)
        add(
          'exit',
          'warn',
          'The yield on cost is only ' +
            Math.round(sp.value) +
            ' bps over the exit cap; the house wants ' +
            Math.round(sp.threshold) +
            '. Development risk needs a bigger cushion than that.'
        );
    }
    var gt = safe(function () {
      return bkDealGate();
    }, null);
    if (gt && /DECLINE|HOLD/i.test(gt.verdict || '') && gt.action)
      add('review', 'warn', 'The credit gate says decline: ' + gt.action);
    return out;
  }
  function secOf(secs, id) {
    return secs.filter(function (x) {
      return x.id === id;
    })[0];
  }
  function readLine(id, s) {
    var c =
        safe(function () {
          return bkCalc();
        }, {}) || {},
      p = Number(s.purchasePrice) || 0,
      u = Number(s.units) || 0,
      dev = /develop/i.test(String(s.dealType || ''));
    if (id === 'property')
      return (
        [s.name, s.location, u ? u + ' units' : '', Number(s.gsf) ? Number(s.gsf).toLocaleString('en-US') + ' SF' : '']
          .filter(Boolean)
          .join(' · ') || 'Nothing entered yet'
      );
    if (id === 'price')
      return p
        ? money0(p) +
            (u ? ' (' + money0(p / u) + ' a unit)' : '') +
            ', closing costs ' +
            pc(Number(s.closingCostsPct), 1)
        : 'No price yet';
    if (id === 'land')
      return p
        ? 'Land ' +
            money0(p) +
            ', construction ' +
            (Number(s.sourceConstruction) ? money0(Number(s.sourceConstruction)) : 'budget not set') +
            ', ' +
            (s.constructionMonths || '?') +
            ' months to build'
        : 'No land price yet';
    if (id === 'income')
      return Number(s.avgRent)
        ? 'Rent ' +
            money0(Number(s.avgRent)) +
            ' a unit a month, vacancy ' +
            pc(Number(s.vacancy), 1) +
            (c.egi ? ', income ' + money0(c.egi) : '')
        : 'No rent entered yet';
    if (id === 'expenses')
      return c.noi
        ? 'NOI ' +
            money0(c.noi) +
            (p ? ', ' + pc(c.noi / p, 2) + ' on price' : '') +
            (c.egi ? ', expenses ' + pc(1 - c.noi / c.egi, 0) + ' of income' : '')
        : 'No expenses entered yet';
    if (id === 'debt') {
      if (dev) return 'Construction loan ' + pc(Number(s.conLTC), 0) + ' of cost at ' + pc(Number(s.conRate), 2);
      var d = safe(function () {
        return bkDebt();
      }, null);
      return s.debtEnabled === false
        ? 'All cash'
        : d && d.loan
          ? 'Loan ' +
            money0(d.loan) +
            ' (' +
            pc(d.ltv, 0) +
            ' of price) at ' +
            pc(Number(s.acqRate), 2) +
            ', coverage ' +
            (d.dscr ? d.dscr.toFixed(2) + 'x' : '—')
          : 'No loan sized yet';
    }
    if (id === 'exit')
      return (
        (s.holdYears || '?') +
        ' years, exit cap ' +
        pc(Number(s.exitCap), 2) +
        ', rent growth ' +
        pc(Number(s.rentGrowth), 1)
      );
    return '';
  }

  /* ------------------------------------------------------------ safeguards: a figure that cannot be right is stopped (red, and the step will not continue); one that is unusual is flagged (amber) with what is typical */
  var LIM = {
    acqLTV: {
      hi: 1,
      soft: [0.4, 0.8],
      say: 'Lenders rarely go above 75% on stabilized multifamily; above 80% is unusual.'
    },
    conLTC: { hi: 1, soft: [0.5, 0.75], say: 'Construction lenders usually lend 60% to 70% of cost.' },
    acqRate: { hi: 0.25, soft: [0.03, 0.12], say: 'Rates between 4% and 9% are typical today.' },
    conRate: { hi: 0.25, soft: [0.04, 0.12], say: 'Construction rates are usually 6% to 10%.' },
    permRate: { hi: 0.25, soft: [0.03, 0.12], say: 'Permanent rates are usually 4% to 8%.' },
    acqAmort: { hi: 40, soft: [20, 30], say: '25 to 30 years is standard.' },
    permAmort: { hi: 40, soft: [20, 30], say: '25 to 30 years is standard.' },
    acqIO: { hi: 10, soft: [0, 5], say: 'Interest-only periods are usually 0 to 3 years.' },
    acqOrigFee: { hi: 0.1, soft: [0, 0.02], say: 'Origination fees are usually 0.5% to 1.5%.' },
    closingCostsPct: { hi: 0.15, soft: [0.005, 0.04], say: 'Closing costs are usually 1.5% to 3% of price.' },
    vacancy: { hi: 0.9, soft: [0.03, 0.2], say: 'Vacancy is usually 5% to 10%.' },
    mgmtPct: { hi: 0.15, soft: [0.02, 0.06], say: 'Management fees are usually 3% to 5% of income.' },
    exitCap: { hi: 0.25, lo: 0.02, soft: [0.04, 0.09], say: 'Exit cap rates are usually 4.5% to 8%.' },
    rentGrowth: { hi: 0.15, soft: [0, 0.05], say: 'Long-run rent growth is usually 2% to 3.5%.' },
    opexGrowth: { hi: 0.15, soft: [0, 0.05], say: 'Expense growth is usually about 3%.' },
    saleCostPct: { hi: 0.15, soft: [0.005, 0.04], say: 'Selling costs are usually about 2%.' },
    holdYears: { hi: 15, lo: 1, soft: [3, 10], say: 'The model runs up to 15 years; five to seven is typical.' },
    gpShare: {
      hi: 1,
      soft: [0, 0.5],
      say: 'GP co-investment is usually 5% to 20% of the equity. Above 50% the sponsor puts in most of it.'
    },
    pref: { hi: 1, soft: [0.05, 0.12], say: 'Preferred returns are usually 6% to 10%.' },
    hurdle2: { hi: 1, soft: [0.08, 0.25], say: 'A second hurdle is usually 10% to 15%.' },
    hurdle3: { hi: 1, soft: [0.1, 0.3], say: 'A third hurdle is usually 15% to 20%.' },
    t2LP: { hi: 1, soft: [0.4, 1], say: 'LP shares above the preferred return are usually 70% to 90%.' },
    t3LP: { hi: 1, soft: [0.4, 1], say: 'LP shares fall as the hurdles are passed: usually 60% to 80% here.' },
    t4LP: { hi: 1, soft: [0.4, 1], say: 'LP shares fall as the hurdles are passed: usually 50% to 70% here.' },
    predevMonths: { hi: 60, soft: [0, 18], say: 'Pre-development usually takes 3 to 12 months.' },
    constructionMonths: { hi: 84, soft: [12, 30], say: 'Mid-rise buildings usually take 16 to 24 months.' },
    leaseupMonths: { hi: 60, soft: [3, 24], say: 'Lease-up usually takes 10 to 16 months.' },
    capRefiDebtYield: { hi: 1, soft: [0.06, 0.13], say: 'Lenders usually want a debt yield of 8% to 11%.' },
    capSellCoE: { hi: 1, soft: [0.01, 0.1], say: 'Sell levels for cash-on-equity are usually 3% to 6%.' },
    capSellNOIGrowth: { hi: 1, soft: [0, 0.05], say: 'Growth sell levels are usually 1% to 3%.' },
    capKeepCoE: { hi: 1, soft: [0.03, 0.15], say: 'Keep levels for cash-on-equity are usually 5% to 8%.' },
    capRefiHeadroom: { hi: 1e9, say: '' },
    units: { hi: 20000 }
  };
  function pctTxt(v) {
    return Math.round(v * 10000) / 100 + '%';
  }
  /* a model check that names this figure is shown on the figure (the check's own message, with its level) */
  var CONFLICT_FIELD = {
    'acct.occupancy-vs-vacancy': ['vacancy'],
    'acct.reserves-zero': ['reserves'],
    'acct.mgmt-zero': ['mgmtPct'],
    'acct.exit-below-going-in': ['exitCap'],
    'val.exit-cap-typo': ['exitCap'],
    'val.exit-cap-unusual': ['exitCap'],
    'val.exit-far-above-going-in': ['exitCap'],
    'val.going-in-cap-low': ['purchasePrice'],
    'acct.units-vs-gsf': ['units', 'gsf'],
    'debt.loan-above-cost': ['acqLTV'],
    'acct.ltv-on-value': ['acqLTV'],
    'debt.term-before-hold': ['holdYears'],
    'debt.io-longer-than-term': ['acqIO'],
    'dev.no-construction': ['constructionMonths'],
    'dev.no-leaseup': ['leaseupMonths'],
    'dev.con-loan-zero-rate': ['conRate'],
    'wf.gp-share-extreme': ['gpShare']
  };
  function modelWarn(sec, out) {
    var list = safe(function () {
      return !window.bkConflicts
        ? []
        : window.bkRunWith && st.draft && Object.keys(st.draft).length
          ? window.bkRunWith(st.draft, window.bkConflicts)
          : window.bkConflicts();
    }, []);
    list.forEach(function (c) {
      if (c.acknowledged || c.level === 'INFO') return;
      (CONFLICT_FIELD[c.id] || []).forEach(function (k) {
        if (
          !sec.fields.some(function (f) {
            return f.k === k;
          })
        )
          return;
        (out[k] = out[k] || []).push({ lvl: c.level === 'ERROR' ? 'err' : 'warn', text: 'Model check: ' + c.message });
      });
    });
  }
  /* the published market range beside the figure, with a flag when it sits outside (the Market Benchmarks page's own ranges) */
  var MKT = { exitCap: 'exitCap', opexGrowth: 'opexGrowth', acqRate: 'rate', acqLTV: 'ltv' };
  function mktLine(k) {
    var id = MKT[k];
    if (!id) return '';
    var m = safe(function () {
      return window.bkMarketCompare ? window.bkMarketCompare() : null;
    }, null);
    if (!m || !m.applies) return '';
    var r = m.rows.filter(function (x) {
      return x.id === id;
    })[0];
    if (!r) return '';
    var f = function (v) {
        return id === 'ltv' || id === 'rate' || id === 'exitCap' || id === 'opexGrowth'
          ? (v * 100).toFixed(2) + '%'
          : String(v);
      },
      out = /RANGE/.test(r.status) && r.status !== 'IN RANGE';
    return (
      '<div class="gd-mk' +
      (out ? ' out' : '') +
      '">Market range ' +
      f(r.low) +
      ' to ' +
      f(r.high) +
      ' (Market Benchmarks)' +
      (out ? ' \u00b7 <b>' + (r.status === 'ABOVE RANGE' ? 'above' : 'below') + ' the range</b>' : '') +
      '</div>'
    );
  }
  function checks(sec, s) {
    var out = {},
      val = function (k) {
        var fl = null;
        sec.fields.forEach(function (x) {
          if (x.k === k) fl = x;
        });
        return fl ? cur(s, fl) : s[k];
      },
      num = function (k) {
        var v = val(k);
        return v === '' || v == null ? NaN : Number(v);
      };
    function add(k, lvl, text) {
      (out[k] = out[k] || []).push({ lvl: lvl, text: text });
    }
    sec.fields.forEach(function (fl) {
      if (fl.t === 'text' || fl.t === 'bool') return;
      var v = num(fl.k);
      if (!isFinite(v) || (v === 0 && !LIM[fl.k])) return;
      var L = LIM[fl.k] || {},
        p = fl.t === 'pct',
        show = p ? pctTxt(v) : v.toLocaleString('en-US');
      if (v < 0) {
        add(fl.k, 'err', show + ' is negative. This cannot be below zero.');
        return;
      }
      if (p && v > (L.hi != null ? L.hi : 1)) {
        add(
          fl.k,
          'err',
          show +
            ' is more than ' +
            pctTxt(L.hi != null ? L.hi : 1) +
            (L.hi == null || L.hi === 1
              ? '. A percentage cannot be over 100 percent: type 8 for 8 percent.'
              : '. That cannot be right: type 8 for 8 percent.') +
            (L.say ? ' ' + L.say : '')
        );
        return;
      }
      if (!p && L.hi != null && v > L.hi) {
        add(
          fl.k,
          'err',
          show + ' is more than the model allows (' + L.hi.toLocaleString('en-US') + '). ' + (L.say || '')
        );
        return;
      }
      if (L.lo != null && v > 0 && v < L.lo) {
        add(
          fl.k,
          'err',
          show +
            ' is below ' +
            (p ? pctTxt(L.lo) : L.lo) +
            ', which is not a credible figure here. Percentages are typed as whole numbers: 5 means 5 percent.'
        );
        return;
      }
      if (v === 0) return;
      if (p && v < 0.01 && L.soft && L.soft[0] >= 0.03)
        add(
          fl.k,
          'warn',
          show + ' is very small. Percentages are typed as whole numbers: did you mean ' + v * 100 + ' percent?'
        );
      else if (L.soft && (v < L.soft[0] || v > L.soft[1]))
        add(fl.k, 'warn', show + ' is outside the usual range. ' + (L.say || ''));
    });
    /* between fields */
    var pref = num('pref'),
      h2 = num('hurdle2'),
      h3 = num('hurdle3'),
      t2 = num('t2LP'),
      t3 = num('t3LP'),
      t4 = num('t4LP'),
      gp = num('gpShare'),
      io = num('acqIO'),
      am = num('acqAmort');
    if (isFinite(h2) && isFinite(pref) && h2 > 0 && pref > 0 && h2 <= pref)
      add(
        'hurdle2',
        'err',
        'The second hurdle (' +
          pctTxt(h2) +
          ') must be higher than the preferred return (' +
          pctTxt(pref) +
          '); otherwise the split above the pref never applies.'
      );
    if (isFinite(h3) && isFinite(h2) && h3 > 0 && h2 > 0 && h3 <= h2)
      add(
        'hurdle3',
        'err',
        'The third hurdle (' + pctTxt(h3) + ') must be higher than the second hurdle (' + pctTxt(h2) + ').'
      );
    if (isFinite(h3) && h3 > 0 && !(h2 > 0)) add('hurdle3', 'warn', 'A third hurdle needs a second hurdle below it.');
    if (isFinite(t3) && isFinite(t2) && t3 > t2)
      add(
        't3LP',
        'warn',
        'The LP share usually falls as the hurdles are passed, but this (' +
          pctTxt(t3) +
          ') is higher than the share before it (' +
          pctTxt(t2) +
          ').'
      );
    if (isFinite(t4) && isFinite(t3) && t4 > t3)
      add(
        't4LP',
        'warn',
        'The LP share usually falls as the hurdles are passed, but this (' +
          pctTxt(t4) +
          ') is higher than the share before it (' +
          pctTxt(t3) +
          ').'
      );
    if (
      isFinite(gp) &&
      gp > 0 &&
      !(pref > 0) &&
      sec.fields.some(function (x) {
        return x.k === 'pref';
      })
    )
      add(
        'pref',
        'info',
        'There is a GP share but no preferred return. Without one, profit is split from the first dollar.'
      );
    var ks = num('capSellCoE'),
      kk = num('capKeepCoE');
    if (isFinite(ks) && isFinite(kk) && ks > 0 && kk > 0 && kk < ks)
      add(
        'capKeepCoE',
        'err',
        'The keep level (' +
          pctTxt(kk) +
          ') cannot be lower than the sell level (' +
          pctTxt(ks) +
          '); between them the test would say both keep and sell.'
      );
    var ga = num('gsf'),
      la = num('gla');
    if (isFinite(ga) && isFinite(la) && ga > 0 && la > 0) {
      if (la > ga)
        add(
          'gla',
          'err',
          'Leasable area (' +
            la.toLocaleString('en-US') +
            ' SF) cannot be more than the gross building area (' +
            ga.toLocaleString('en-US') +
            ' SF). Gross includes corridors, lobbies and mechanical space; leasable is what tenants rent.'
        );
      else if (la / ga < 0.6)
        add(
          'gla',
          'warn',
          'Leasable area is only ' +
            pctTxt(la / ga) +
            ' of the gross building area. Check both figures; most buildings are 75 to 90 percent efficient.'
        );
    }
    if (isFinite(io) && isFinite(am) && am > 0 && io > am)
      add(
        'acqIO',
        'err',
        'Interest-only years (' + io + ') cannot be longer than the amortization (' + am + ' years).'
      );
    modelWarn(sec, out);
    return out;
  }
  function msgHtml(list) {
    return (list || [])
      .map(function (m) {
        return (
          '<div class="' +
          m.lvl +
          '">' +
          (m.lvl === 'err' ? 'Fix this: ' : m.lvl === 'warn' ? 'Check this: ' : '') +
          esc(m.text) +
          '</div>'
        );
      })
      .join('');
  }
  function errorsOf(sec, s) {
    var m = checks(sec, s),
      o = [];
    Object.keys(m).forEach(function (k) {
      m[k].forEach(function (x) {
        if (x.lvl === 'err') o.push({ k: k, text: x.text });
      });
    });
    return o;
  }
  function paintMsgs(sec) {
    var s = bkLoad(),
      m = checks(sec, s);
    sec.fields.forEach(function (fl) {
      var el = document.getElementById('gdm-' + fl.k);
      if (el) el.innerHTML = msgHtml(m[fl.k]);
    });
    var errs = errorsOf(sec, s),
      btn = document.getElementById('gd-next');
    if (btn) {
      btn.disabled = errs.length > 0;
      btn.title = errs.length ? 'Fix the red items first' : '';
      if (errs.length) btn.textContent = 'Fix the red items to continue';
      else {
        var rows =
          safe(function () {
            return changeList(s, sec);
          }, []) || [];
        btn.textContent = rows.length
          ? 'Save ' + rows.length + ' change' + (rows.length === 1 ? '' : 's') + ' without confirming'
          : 'Continue without confirming';
      }
      btn.style.opacity = errs.length ? '.55' : '';
    }
  }
  /* sources and uses: what the deal costs, what the loan covers, and who puts up the equity. Read from the engine under the figures being edited. */
  function tn(k, d, dev) {
    if (typeof window.bkCapName === 'function') {
      var v = window.bkCapName(k, dev);
      if (v) return v;
    }
    var t = window.BK_CAPITAL_TERMS;
    return (t && t[k] && t[k].name) || d;
  }
  function suInner(s0) {
    var F = safe(function () {
      return window.bkRunWith(Object.assign({}, st.draft), function () {
        return bkFundingSummary();
      });
    }, null);
    if (!F || !(F.totalUses > 0))
      return '<div class="gd-card" style="font-size:11px">Enter the price, the budget and the financing first; then the cost, the loan and the equity appear here.</div>';
    function row(a, b, c, cls) {
      return (
        '<tr' +
        (cls ? ' class="' + cls + '"' : '') +
        '><td>' +
        esc(a) +
        '</td><td style="text-align:right">' +
        (b == null ? '' : money0(b)) +
        '</td><td style="text-align:right">' +
        (c == null ? '' : esc(c)) +
        '</td></tr>'
      );
    }
    var T = 'width:100%;border-collapse:collapse;font-size:11px',
      cells = 'padding:6px 8px;border-bottom:1px solid var(--line,#e3e8ee)',
      dev = F.dev,
      tu = F.totalUses;
    var uses = F.uses.filter(function (r) {
      return Math.abs(r[1]) > 0.5;
    });
    var gpTxt = F.gpEquity > 0 ? pctTxt(F.gpEquity / F.equity) : '0% (none)';
    return (
      '<div class="gd-card gd-su"><style>.gd-su td,.gd-su th{' +
      cells +
      '}.gd-su table{table-layout:fixed}.gd-su td:nth-child(2),.gd-su th:nth-child(2){width:150px}.gd-su td:nth-child(3),.gd-su th:nth-child(3){width:200px;text-align:right}.gd-su td:first-child{overflow-wrap:anywhere}.gd-su th{text-align:left;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--ink-500,#566a80)}.gd-su tr.t td{font-weight:700;border-top:2px solid #0e2a4a}</style>' +
      '<div style="font-size:11px;color:var(--ink-500,#566a80);margin-bottom:8px"><b>Read only.</b> These figures come from the same calculation as the Sources &amp; Uses page. Change them where they are entered: the loan on the Financing step, the GP equity share in the Partnership panel, the investors on the Investors page.</div>' +
      '<table style="' +
      T +
      '"><thead><tr><th>Uses: what the deal costs</th><th style="text-align:right">$</th><th style="text-align:right">% of uses</th></tr></thead><tbody>' +
      uses
        .map(function (r) {
          return row(r[0], r[1], pctTxt(r[1] / tu));
        })
        .join('') +
      row('Total uses', tu, null, 't') +
      '</tbody></table>' +
      '<table style="' +
      T +
      ';margin-top:14px"><thead><tr><th>Sources: where the money comes from</th><th style="text-align:right">$</th><th style="text-align:right">% of uses</th></tr></thead><tbody>' +
      row(dev ? 'Construction facility (draws + capitalized interest)' : 'Loan', F.loan, pctTxt(F.loan / tu)) +
      row(tn('closingEquity', 'Closing equity', dev), F.equity, pctTxt(F.equity / tu)) +
      (dev && F.reserveDraws > 0.5 ? row('Initial reserves drawn', F.reserveDraws, pctTxt(F.reserveDraws / tu)) : '') +
      row('Total sources', F.totalSources, null, 't') +
      '</tbody></table>' +
      '<table style="' +
      T +
      ';margin-top:14px"><thead><tr><th>Who puts up the ' +
      tn('closingEquity', 'Closing equity', dev).toLowerCase() +
      '</th><th style="text-align:right">$</th><th style="text-align:right">% of equity</th></tr></thead><tbody>' +
      row('GP / sponsor equity', F.gpEquity, gpTxt) +
      row('Limited partners (LPs)', F.lpEquity, pctTxt(F.equity ? F.lpEquity / F.equity : 1)) +
      row(tn('closingEquity', 'Closing equity', dev), F.equity, null, 't') +
      '</tbody></table>' +
      (F.measures && !canCalc(st.draft)
        ? '<table style="' +
          T +
          ';margin-top:14px"><thead><tr><th>The capital measures</th><th style="text-align:right">$</th><th style="text-align:right">Note</th></tr></thead><tbody>' +
          row(
            tn('closingEquity', 'Closing equity', dev),
            F.measures.closingEquity.amount,
            dev ? 'in Sources & Uses' : 'paid at closing'
          ) +
          '<tr class="gd-wait"><td colspan="3">' +
          esc(tn('postClosingCapitalCalls', 'Post-closing capital calls')) +
          ', ' +
          esc(tn('totalContributedEquity', 'Total contributed equity').toLowerCase()) +
          ' and ' +
          esc(tn('totalProjectCapitalization', 'Total project capitalization').toLowerCase()) +
          ' are worked out from the monthly returns, so they appear once the deal can run (the hold and exit are its last inputs).</td></tr></tbody></table>'
        : F.measures
          ? (function () {
              var m = F.measures,
                ce = m.closingEquity,
                tc = m.totalContributedEquity,
                oc = m.operatingCashRequirement,
                ui = m.unfundedInterimCashRequirement || { amount: 0 },
                tp = m.totalProjectCapitalization,
                mo = function (a, b) {
                  return !a ? '' : b && b !== a ? 'months ' + a + ' to ' + b : 'month ' + a;
                };
              var calls = (m.calls || [])
                .map(function (c) {
                  return c.name.toLowerCase() + ' ' + money0(c.amount) + (c.from ? ' (' + mo(c.from, c.to) + ')' : '');
                })
                .join(', ');
              return (
                '<table style="' +
                T +
                ';margin-top:14px"><thead><tr><th>The capital measures</th><th style="text-align:right">$</th><th style="text-align:right">Note</th></tr></thead><tbody>' +
                row(
                  tn('closingEquity', 'Closing equity', dev),
                  ce.amount,
                  dev ? 'in Sources & Uses' : 'paid at closing'
                ) +
                row(tn('postClosingCapitalCalls', 'Post-closing capital calls'), m.callsTotal, calls || 'none') +
                row(tn('totalContributedEquity', 'Total contributed equity'), tc.amount, 'all GP and LP capital', 't') +
                row(
                  tn('operatingCashRequirement', 'Operating cash requirement'),
                  oc.amount,
                  dev
                    ? oc.inFunding > 0.5
                      ? 'net lease-up deficit in Sources & Uses'
                      : 'none in Sources & Uses'
                    : oc.amount > 0.5
                      ? 'called from the partners after closing'
                      : 'none'
                ) +
                (dev
                  ? row(
                      tn('unfundedInterimCashRequirement', 'Unfunded interim cash requirement'),
                      ui.amount,
                      ui.amount > 0.5
                        ? 'partners ' +
                            money0(ui.byPartners) +
                            (ui.byReserve > 0.5 ? ', operating reserve ' + money0(ui.byReserve) : '') +
                            (ui.nettedFromDistributions > 0.5
                              ? ', netted against distributions ' + money0(ui.nettedFromDistributions)
                              : '') +
                            '; not added to the requirement'
                        : 'none'
                    )
                  : '') +
                row(
                  tn('totalProjectCapitalization', 'Total project capitalization'),
                  tp.amount,
                  'closing sources + calls',
                  't'
                ) +
                '</tbody></table>'
              );
            })()
          : '') +
      '<div style="font-size:11px;margin-top:10px;color:var(--ink-500,#566a80)">The GP equity share is what the GP puts in. It is separate from the GP\'s share of the profits (preferred return, catch-up and promote tiers), which are set on the next step.' +
      (F.failed.length && canCalc(st.draft)
        ? ' <b style="color:#a32f24">Does not tie: ' + esc(F.failed[0].label) + '.</b>'
        : '') +
      '</div>' +
      '<div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="pl-hbtn" onclick="document.documentElement.classList.remove(\'bk-guide\');bkEdGo(\'Investment\',\'Investment\',\'jv\')">Edit GP equity share (Investment &rsaquo; Partnership)</button><button type="button" class="pl-hbtn" onclick="bkGuideDetail(\'Investors\')">Investors page</button><button type="button" class="pl-hbtn" onclick="bkGuideDetail(\'Sources & Uses\')">Full Sources &amp; Uses</button></div></div>'
    );
  }
  function paintSU(sec) {
    var el = document.getElementById('gd-su');
    if (el) el.innerHTML = suInner(bkLoad());
  }

  /* ------------------------------------------------------------ pages */
  function css() {
    return (
      css0() +
      '<style id="bk-guide-plus">.gd-muted{opacity:.72;font-weight:400}.gd-f>select,html body #viewport .gd .gd-f>select{width:140px !important;min-width:0 !important;max-width:140px !important;margin-left:22px;justify-self:start;box-sizing:border-box;height:32px}.gd-f>input[type=text]{width:140px;margin-left:22px;justify-self:start;box-sizing:border-box;text-align:right}.gd-f .gd-iw{display:grid !important;grid-template-columns:16px minmax(0,1fr) 22px;gap:0 6px;align-items:center;width:100%;max-width:100%}.gd-f .gd-iw>input,html body #viewport .gd .gd-f .gd-iw>input[type=text]{grid-column:2;width:100% !important;max-width:none !important;min-width:0 !important;box-sizing:border-box;text-align:right}.gd-f .gd-iw>i:first-child{grid-column:1;text-align:right}.gd-f .gd-iw.suf>i{grid-column:3;text-align:left}.gd-depth{display:inline-flex;gap:0;border:1px solid #c9d1dc;border-radius:999px;overflow:hidden;margin:0 0 12px}.gd-depth button{border:0;background:#fff;padding:6px 14px;cursor:pointer;font:600 11px Inter,system-ui,sans-serif;color:#163a62;display:flex;flex-direction:column;align-items:center;line-height:1.2}.gd-depth button span{font-weight:400;font-size:10px;color:#566a80}.gd-depth button.on{background:#163a62;color:#fff}.gd-depth button.on span{color:#b9c8d8}.gd-opt.gd-first{border-color:#3E9AE6;background:#f3f8fe}.gd-tag.ent{background:#eef3f8;color:#44515f}.gd-what{font-size:11px;color:#12609f;margin-top:4px}.gd-what:empty{display:none}.gd-mk{font-size:11px;color:#566a80;margin-top:3px}.gd-mk.out{color:#a05a00}.gd-qbar{position:relative;display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:10px 0 12px;font:600 11px Inter,system-ui,sans-serif;color:#12609f}.gd-qbar i{position:absolute;left:0;bottom:4px;height:3px;background:#3E9AE6;border-radius:2px}</style>' +
      '<style id="bk-guide-safe">.gd-m{grid-column:1/-1;font-size:11px}.gd-m div{padding:5px 9px;border-left:3px solid;margin-top:5px;line-height:1.4}.gd-m .err{color:#a32f24;background:#fbe6e3;border-color:#c0392b}.gd-m .warn{color:#8a5a12;background:#fbf1dc;border-color:#b7791f}.gd-m .info{color:#1b3f66;background:#eaf1fa;border-color:#1f4e8c}#gd-next:disabled{cursor:not-allowed}' +
      '.gd-iw{display:inline-flex;align-items:center;gap:6px;max-width:100%;vertical-align:middle}.gd-iw > i{font-style:normal;font-size:12px;font-weight:600;color:var(--ink-500,#566a80)}.gd-iw > input{min-width:0}' +
      '.gd-key{display:flex;flex-wrap:wrap;gap:4px 14px;margin:-12px 0 20px;font-size:11px;color:var(--ink-500,#566a80)}.gd-key span{display:inline-flex;align-items:center;gap:5px}.gd-key i{font-style:normal;width:16px;height:16px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:10px}.gd-key i.done{background:#2e8b57;color:#fff}.gd-key i.filled{background:#bfdbf5;color:#12609f}.gd-key i.partial,.gd-key i.skipped{background:#e3a72f;color:#fff}' +
      '.gd-imp.wait{background:var(--surface,#fff);color:var(--ink-500,#566a80);border-style:dashed}.gd-su tr.gd-wait td{font-size:11px;color:var(--ink-500,#566a80);font-style:italic}html body #viewport .gd h1[tabindex]:focus,html body #viewport .gd h1[tabindex]:focus-visible{outline:none !important;box-shadow:none !important}' +
      '@media (max-width:560px){.gd-prog:not(.open) .gd-chip:not(.cur):not(.gd-more){display:none}.gd-more{display:flex !important}.gd-chip{min-height:36px}.gd .gd-btn.link{min-height:36px;display:inline-flex;align-items:center}.gd-key{margin-top:-14px}}</style>'
    );
  }
  function css0() {
    return (
      '<style id="bk-guide-css">html.bk-guide .rail,html.bk-guide .tabnav,html.bk-guide .bk-flow,html.bk-guide .side-col,html.bk-guide .bk-stepnav,html.bk-guide .title-block,html.bk-guide .pl-toolbar{display:none !important}html.bk-guide .shell{grid-template-columns:1fr !important}' +
      '.gd{max-width:780px;margin:0 auto;padding:26px 18px 90px}.gd h1{font-size:22px;margin:6px 0 4px}.gd .sub{color:var(--ink-500,#566a80);font-size:12px;margin:0 0 18px;line-height:1.5}.gd-prog{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 22px}.gd-chip{display:flex;align-items:center;gap:6px;border:1px solid var(--line,#dbe4ec);background:var(--surface,#fff);border-radius:999px;padding:6px 12px;font-size:11px;cursor:pointer;color:inherit}.gd-chip i{font-style:normal;width:16px;height:16px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:10px;background:#e8eef5}.gd-chip.cur{border-color:#1a7fd6;box-shadow:0 0 0 1px #1a7fd6 inset;font-weight:700}.gd-chip.done i{background:#2e8b57;color:#fff}.gd-chip.skipped i{background:#e3a72f;color:#fff}.gd-chip.partial i{background:#e3a72f;color:#fff}.gd-chip.filled i{background:#bfdbf5;color:#12609f}' +
      '.gd-card{background:var(--surface,#fff);border:1px solid var(--line,#dbe4ec);border-radius:12px;padding:18px 20px;margin-bottom:14px}.gd-f{display:grid;grid-template-columns:1fr 190px;gap:6px 16px;align-items:center;padding:10px 0;border-top:1px solid var(--line,#eef2f6)}.gd-f:first-child{border-top:0}.gd-f label{font-size:12px;font-weight:600}.gd-f .h{font-size:11px;color:var(--ink-500,#566a80);font-weight:400;display:block;margin-top:2px}.gd-f input[type=text]{width:100%;padding:9px 11px;border:1px solid var(--line,#dbe4ec);border-radius:8px;font:inherit;font-size:12px;text-align:right}.gd-f input.chg{border-color:#1a7fd6;background:#f0f7fe}' +
      '.gd-view{font-size:11px;margin-left:6px;color:#12609f}.gd-pk{display:flex;gap:14px;align-items:center;justify-content:space-between;padding:10px 0;border-top:1px solid var(--line,#e3e8ee)}.gd-pk:first-of-type{border-top:0}.gd-pk small{display:block;font-weight:400;color:var(--ink-500,#566a80);font-size:11px;margin-top:2px}.gd-pk .gd-btn{flex:none;white-space:nowrap}@media(max-width:600px){.gd-pk{flex-direction:column;align-items:stretch}}.gd-chk{font-size:11px;font-weight:400 !important;color:var(--ink-500,#566a80);display:flex;gap:6px;align-items:center}.gd-adv{background:#fffaf0;border:1px solid #f0dfb4;border-radius:12px;padding:12px 16px;margin-bottom:14px;font-size:12px}.gd-adv b{display:block;margin-bottom:6px;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#8a6410}.gd-adv .it{display:flex;gap:10px;align-items:center;padding:5px 0;border-top:1px solid #f4e8c8}.gd-adv .it:first-of-type{border-top:0}.gd-adv .it span{flex:1}.gd-imp{font-size:11px;background:#f0f7fe;border:1px solid #bfdbf5;border-radius:10px;padding:9px 14px;margin-bottom:14px;display:flex;gap:16px;flex-wrap:wrap}.gd-imp b{font-size:12px}.gd-dbt{font-size:11px;background:#f6f8fb;border-radius:10px;padding:10px 14px;margin-top:12px;line-height:1.55}.gd-where{display:grid;grid-template-columns:1fr;gap:8px}.gd-w{display:grid;grid-template-columns:34px minmax(210px,max-content) minmax(0,1fr);gap:12px;align-items:center;border:1px solid var(--line,#dbe4ec);background:var(--surface,#fff);border-radius:12px;padding:12px 14px;cursor:pointer;text-align:left;font:inherit;color:inherit}.gd-w:hover{border-color:#1a7fd6}.gd-w i{font-style:normal;width:26px;height:26px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:11px;background:#e8eef5}.gd-w.done i{background:#2e8b57;color:#fff}.gd-w.filled i{background:#bfdbf5;color:#12609f}.gd-w.skipped i,.gd-w.partial i{background:#e3a72f;color:#fff}.gd-w small{display:block;color:var(--ink-500,#566a80);font-size:11px;margin-top:2px}.gd-sug>span{flex:1 1 100%}.gd-sug .gd-btn{flex:0 0 auto}.gd-sug .gd-btn.link{margin-left:2px}.gd-sug{grid-column:1/-1;margin-top:6px;font-size:11px;background:#eef5fc;border-left:3px solid #1a7fd6;border-radius:0 8px 8px 0;padding:7px 11px;display:flex;gap:10px;align-items:center;flex-wrap:wrap}.gd-sug button{margin-left:auto}.gd-tag{display:inline-block;font-size:10px;letter-spacing:.08em;text-transform:uppercase;font-weight:700;border-radius:999px;padding:2px 8px;margin-left:8px;vertical-align:middle}.gd-tag.from{background:#e3f3ea;color:#1f7a4c}.gd-tag.assumed{background:#fbf1d9;color:#8a6410}' +
      '.gd-act{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:16px}.gd-btn{border:1px solid #0e2a4a;background:#0e2a4a;color:#fff;border-radius:999px;padding:10px 20px;font:700 11px inherit;letter-spacing:.08em;text-transform:uppercase;cursor:pointer}.gd-btn.ghost{background:transparent;color:#0e2a4a}.gd-btn.link{border:0;background:none;color:#12609f;padding:10px 4px;text-decoration:underline}.gd-chg{font-size:11px;background:#f0f7fe;border:1px solid #bfdbf5;border-radius:10px;padding:10px 14px;margin-top:14px}.gd-chg b{display:block;margin-bottom:4px}.gd-res{display:flex;gap:18px;flex-wrap:wrap;font-size:11px;margin-top:6px}.gd-res span b{font-size:13px}' +
      '.gd-start{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}@media (max-width:620px){.gd-start{grid-template-columns:1fr}}.gd-opt{display:flex;flex-direction:column;justify-content:flex-start;align-items:flex-start;border:1px solid var(--line,#dbe4ec);background:var(--surface,#fff);border-radius:12px;padding:16px 18px;text-align:left;cursor:pointer;font:inherit;color:inherit}.gd-opt:hover{border-color:#1a7fd6}.gd-opt b{display:block;font-size:12px;margin-bottom:4px}.gd-opt span{font-size:11px;color:var(--ink-500,#566a80);line-height:1.45}' +
      '#bk-guide-back{position:fixed;left:18px;bottom:18px;z-index:80;background:#0e2a4a;color:#fff;border:0;border-radius:999px;padding:11px 18px;font:700 11px inherit;letter-spacing:.06em;cursor:pointer;box-shadow:0 6px 18px rgba(14,42,74,.35)}' +
      '#pl-guide-toggle{display:inline-flex;align-items:center;gap:8px;background:transparent;border:1px solid rgba(255,255,255,.35);color:#fff;border-radius:999px;padding:7px 13px;font:700 10px inherit;letter-spacing:.1em;text-transform:uppercase;cursor:pointer}#pl-guide-toggle i{width:26px;height:14px;border-radius:7px;background:rgba(255,255,255,.3);position:relative;display:inline-block}#pl-guide-toggle i:after{content:"";position:absolute;top:2px;left:2px;width:10px;height:10px;border-radius:50%;background:#fff;transition:left .15s}#pl-guide-toggle.on i{background:#3E9AE6}#pl-guide-toggle.on i:after{left:14px}@media (max-width:760px){.gd-f{grid-template-columns:1fr}.gd-w{grid-template-columns:30px 1fr}.gd-w>small:last-child{grid-column:2}}@media (max-width:560px){#pl-guide-toggle{font-size:0;padding:7px 9px}#pl-guide-toggle i{margin:0}.pl-user button{padding:6px 9px;font-size:10px}.brand-mark .sub{display:none}.pl-searchwrap{gap:6px}}</style>'
    );
  }

  function progress(secs, s, g) {
    return (
      '<div class="gd-prog">' +
      secs
        .map(function (sec, i) {
          var sv = status(sec, s, g),
            cls = (st.step === sec.id ? 'cur ' : '') + sv,
            mark =
              sv === 'done' ? '✓' : sv === 'skipped' ? '⚑' : sv === 'partial' ? '!' : sv === 'filled' ? '●' : i + 1;
          return (
            '<button type="button" class="gd-chip ' +
            cls +
            '" onclick="bkGuideGo(\'' +
            sec.id +
            '\')"><i>' +
            mark +
            '</i>' +
            esc(
              sec.title.replace(/^The /, '').replace(/^./, function (c) {
                return c.toUpperCase();
              })
            ) +
            '</button>'
          );
        })
        .join('') +
      '<button type="button" class="gd-chip' +
      (st.step === 'review' ? ' cur' : '') +
      '" onclick="bkGuideGo(\'review\')"><i>★</i>Review</button>' +
      '<button type="button" class="gd-chip gd-more" aria-expanded="false" onclick="var p=this.parentNode,o=p.classList.toggle(\'open\');this.setAttribute(\'aria-expanded\',o);this.lastChild.textContent=o?\'Hide the steps\':\'All steps\'"><i>&#8942;</i><span>All steps</span></button></div>' +
      '<div class="gd-key"><span><i class="done">✓</i>reviewed</span><span><i class="filled">●</i>entered, not yet reviewed</span><span><i class="partial">!</i>reviewed, a figure missing</span><span><i class="skipped">⚑</i>skipped</span></div>'
    );
  }

  /* how many steps the guide walks for each kind of deal: the registry's workflow when it has one, else the built-in list (the start screen used to promise "about 15 questions") */
  function stepCount(type) {
    var id = type === 'Development' ? 'development' : 'acquisition',
      wf = safe(function () {
        return window.BKReg && window.BKReg.workflow ? window.BKReg.workflow(id) : null;
      }, null);
    var blank = { dealType: type };
    if (wf)
      wf = wf.filter(function (x) {
        return (
          typeof x.when !== 'function' ||
          safe(function () {
            return x.when(blank);
          }, true)
        );
      });
    return (wf && wf.length) || (type === 'Development' ? DEVS.length : ACQ.length);
  }
  function startScreen() {
    return (
      '<div class="gd"><h1>Let\'s set up a deal</h1><p class="sub">Start from blank or from a document. Whichever you pick, nothing is changed until you confirm it, you can skip any step, and the guide reminds you what you skipped.</p>' +
      depthPicker(true) +
      '<div class="gd-start"><button type="button" class="gd-opt gd-first" onclick="bkGuideDoc(\'Import\')"><b>Start from your documents</b><span>An offering memorandum, listing, T-12 (Yardi operating statement), rent roll or a whole package, on one page. I work out what each one is, read it, and then walk you through confirming what came from where and what is still missing.</span></button>' +
      '<button type="button" class="gd-opt" onclick="bkGuideBlank(\'Acquisition\')"><b>Start from blank: an acquisition</b><span>A building you would buy and operate. ' +
      stepCount('Acquisition') +
      ' short steps, in a logical order, then a review.</span></button>' +
      '<button type="button" class="gd-opt" onclick="bkGuideBlank(\'Development\')"><b>Start from blank: a development</b><span>Land, a construction budget and a timeline, then financing and exit. ' +
      stepCount('Development') +
      ' short steps, then a review.</span></button>' +
      '<button type="button" class="gd-opt" onclick="bkGuideQuick()"><b>Quick start: nine numbers, a first answer</b><span>Price, units, rent, taxes, insurance and other expenses per unit, the loan and the exit cap on one page, with the levered IRR and both DSCRs as you type. Then carry on in the standard steps, or stop there.</span></button>' +
      '</div>' +
      '<div class="gd-act"><button type="button" class="gd-btn link" onclick="bkGuideOff()">Turn the guide off and use the full app</button></div></div>'
    );
  }
  /* what I would suggest for a field: the registry's own suggestion for a number, or, for a choice, the option the other entries point to */
  function choiceSug(k, s) {
    var n = function (x) {
      return Number(s[x]) || 0;
    };
    if (
      k === 'propertyType' &&
      (n('commercialArea') > 0 || n('commercialUnits') > 0) &&
      /^(multifamily)?$/i.test(String(s.propertyType || ''))
    )
      return {
        v: 'Mixed-Use',
        why:
          'There is commercial space entered (' +
          (n('commercialArea')
            ? n('commercialArea').toLocaleString('en-US') + ' SF'
            : n('commercialUnits') + ' suites') +
          '), so the building is mixed-use. That adds the commercial steps and sets the market benchmarks aside.'
      };
    if (
      k === 'acqStrategy' &&
      (n('renoUnitsPerYear') > 0 || n('renoPremium') > 0) &&
      /^(stabilized)?$/i.test(String(s.acqStrategy || ''))
    )
      return {
        v: 'Value-add',
        why:
          'A renovation program is entered (' +
          (n('renoUnitsPerYear') || '') +
          ' units a year), so this is a value-add plan, not buy and hold.'
      };
    return null;
  }
  function sugOf(fl, s) {
    var d = Object.assign({}, s, st.draft);
    if (fl.opts) {
      var cs = safe(function () {
        return choiceSug(fl.k, d);
      }, null);
      if (cs || !fl.sug) return cs;
      var fs = safe(function () {
        return fl.sug(d);
      }, null);
      return fs && fl.opts.indexOf(String(fs.v)) >= 0 ? fs : null;
    }
    return fl.sug
      ? safe(function () {
          return fl.sug(d);
        }, null)
      : null;
  }
  window.bkGuideKeep = function (k) {
    st.kept = st.kept || {};
    st.kept[k] = 1;
    show();
  };
  function fieldRow(fl, s, g) {
    var v = cur(s, fl),
      tag = '',
      changed = Object.prototype.hasOwnProperty.call(st.draft, fl.k),
      id = 'gdf-' + fl.k;
    if (g.from && g.from.keys.indexOf(fl.k) >= 0 && g.assumed.indexOf(fl.k) < 0) {
      var pg = srcPage(g, fl.k);
      tag =
        '<span class="gd-tag from">from the ' +
        esc(g.from.label) +
        (pg ? ', p.' + pg : '') +
        '</span>' +
        (pg && g.from.label === 'OM'
          ? '<a href="#" class="gd-view" onclick="bkGuideViewSource(' + pg + ');return false">view</a>'
          : '');
    }
    var unchecked = g.assumed.indexOf(fl.k) >= 0 && !g.confirmed[fl.k] && !st.checked[fl.k] && !changed;
    if (unchecked) tag = '<span class="gd-tag assumed">my assumption: check it</span>';
    var imp = s._imp && s._imp.fields && s._imp.fields[fl.k],
      flagged = imp && !changed && !st.checked[fl.k] && !unchecked;
    if (flagged)
      tag =
        '<span class="gd-tag assumed" title="' +
        esc(imp.why) +
        '">' +
        (imp.l === 'low' ? 'import: low confidence' : 'import: check it') +
        '</span>';
    if (!tag && !changed) {
      if (g.confirmed[fl.k]) tag = '<span class="gd-tag ent">confirmed</span>';
      else if (fl.t === 'text' ? String(v || '').trim() : Number(v) > 0)
        tag = '<span class="gd-tag ent">you entered</span>';
    }
    var input;
    if (fl.opts) {
      var cv = String(v == null ? '' : v);
      input =
        '<select id="' +
        id +
        '" class="' +
        (changed ? 'chg' : '') +
        '" onchange="bkGuideDraft(\'' +
        fl.k +
        "',this.value);bkGuideOptHint('" +
        fl.k +
        '\',this)"><option value="">Choose\u2026</option>' +
        fl.opts
          .map(function (o) {
            return '<option' + (o === cv ? ' selected' : '') + '>' + esc(o) + '</option>';
          })
          .join('') +
        '</select>';
    } else if (fl.t === 'bool')
      input =
        '<label style="display:flex;gap:8px;justify-content:flex-end;font-weight:400"><input type="checkbox" id="' +
        id +
        '"' +
        (v !== false && v !== 0 ? ' checked' : '') +
        ' onchange="bkGuideDraft(\'' +
        fl.k +
        '\',this.checked)"> Yes</label>';
    else
      input =
        '<span class="gd-iw' +
        (fl.t === 'money' ? ' pre' : fl.t === 'pct' ? ' suf' : '') +
        '">' +
        (fl.t === 'money' ? '<i aria-hidden="true">$</i>' : '') +
        '<input type="text" id="' +
        id +
        '" value="' +
        esc(fmt(fl, v)) +
        '" class="' +
        (changed ? 'chg' : '') +
        '" inputmode="' +
        (fl.t === 'text' ? 'text' : 'decimal') +
        '" onfocus="bkGuideWhat(\'' +
        fl.k +
        '\')" onchange="bkGuideDraft(\'' +
        fl.k +
        '\',this.value)" autocomplete="off">' +
        (fl.t === 'pct' ? '<i aria-hidden="true">%</i>' : '') +
        '</span>'; /* the unit sits in the box: $ before an amount, % after a percentage */
    var sug = sugOf(fl, s),
      isOpt = !!fl.opts,
      empty = fl.t === 'text' || isOpt ? !String(v || '').trim() : !(Number(v) > 0);
    var same = sug && (isOpt ? String(v) === String(sug.v) : Math.abs(Number(v) - sug.v) < 1e-9);
    /* a different option is offered when the field is blank, is my assumption, or differs a lot from what I would suggest; "Keep mine" closes it and counts as confirmed */
    var apart =
        sug &&
        !empty &&
        !isOpt &&
        Math.abs(Number(v) - sug.v) > Math.max(Math.abs(sug.v) * 0.2, fl.t === 'pct' ? 0.005 : 0.5),
      kept = (st.kept || {})[fl.k] || g.confirmed[fl.k];
    var sugRow =
      sug && !same && !kept && (empty || g.assumed.indexOf(fl.k) >= 0 || apart || isOpt)
        ? '<div class="gd-sug" data-k="' +
          fl.k +
          '" data-v="' +
          esc(String(sug.v)) +
          '"><span>' +
          (empty || g.assumed.indexOf(fl.k) >= 0 ? 'I suggest ' : 'A different option: ') +
          '<b>' +
          esc(isOpt ? String(sug.v) : fmt(fl, sug.v) + (fl.t === 'pct' ? '%' : '')) +
          '</b>. ' +
          esc(sug.why) +
          '</span><button type="button" class="gd-btn ghost" style="padding:6px 14px" onclick="bkGuideUse(\'' +
          fl.k +
          '\')">Use this</button>' +
          (empty
            ? ''
            : '<button type="button" class="gd-btn link" style="padding:6px 10px" onclick="bkGuideKeep(\'' +
              fl.k +
              '\')">Keep mine</button>') +
          '</div>'
        : '';
    var chk =
      unchecked || flagged
        ? (flagged ? '<div style="font-size:11px;margin:0 0 4px">' + esc(imp.why) + '</div>' : '') +
          '<label class="gd-chk"><input type="checkbox" onchange="bkGuideCheck(\'' +
          fl.k +
          '\',this.checked)"> I have checked this figure</label>'
        : '';
    return (
      '<div class="gd-f"><label for="' +
      id +
      '">' +
      esc(fl.label + (fl.t === 'pct' && fl.label.indexOf('%') < 0 ? ' (%)' : '')) +
      (fl.req ? ' <span style="color:#b23a2c">*</span>' : '') +
      tag +
      (fl.help ? '<span class="h">' + esc(fl.help) + '</span>' : '') +
      '</label>' +
      input +
      '<div class="gd-m" id="gdm-' +
      fl.k +
      '">' +
      msgHtml((st.msgs || {})[fl.k]) +
      '</div><div class="gd-what" id="gdw-' +
      fl.k +
      '"></div>' +
      (fl.optHelp
        ? '<div class="gd-mk">' +
          esc(fl.optHelp[String(v || '')] || 'Pick the closest fit; you can change it later.') +
          '</div>'
        : '') +
      mktLine(fl.k) +
      sugRow +
      (chk ? '<div style="grid-column:1/-1">' + chk + '</div>' : '') +
      '</div>'
    );
  }
  function changeList(s, sec) {
    var rows = Object.keys(st.draft)
      .map(function (k) {
        var fl = sec.fields.filter(function (x) {
          return x.k === k;
        })[0];
        if (!fl) return '';
        var a = fmt(fl, s[k]),
          b = fmt(fl, st.draft[k]),
          sfx = fl.t === 'pct' ? '%' : '';
        if (String(a) === String(b) || (a === '' && b === '')) return '';
        /* blank to blank, or the same value, is not a change */ return (
          esc(fl.label) +
          ': ' +
          (a === '' ? '(blank)' : esc(a) + sfx) +
          ' → <b style="display:inline">' +
          esc(b) +
          sfx +
          '</b>'
        );
      })
      .filter(Boolean);
    return rows;
  }
  /* The guide shows BOTH coverage figures, each named, and each the same figure the model shows elsewhere (owner's decision, November 2026): the lender DSCR is the headline's
   (bkHeadline: the acquisition loan's going-in DSCR on the deal's lender NOI, as the sizing; for a development, the permanent loan's on stabilized NOI before reserves), and the
   house DSCR is the credit-policy test's (bkDebtCapacity: NOI after reserves over the year-1 debt service; acquisitions only). long: add the basis and the house minimum in words. */
  function bothDscr(s, long) {
    var dev = /develop/i.test(String((s || {}).dealType || '')),
      hd = safe(function () {
        return window.bkHeadline();
      }, null),
      v = hd && isFinite(hd.dscr) && hd.dscr ? hd.dscr : null;
    var cap = dev
        ? null
        : safe(function () {
            return window.bkDebtCapacity();
          }, null),
      hv = cap && cap.box && isFinite(cap.box.dscr) ? cap.box.dscr : null;
    var lb = dev ? 'stabilized NOI, before reserves' : bkDscrBasis('lender', s),
      h = '';
    if (v)
      h +=
        '<span title="' +
        esc(bkDscrShort('lender') + ': ' + lb + ' over the year-1 debt service, as the loan is sized') +
        '">Lender DSCR <b>' +
        v.toFixed(2) +
        'x</b>' +
        (long ? ' <small>(' + esc(lb) + ')</small>' : '') +
        '</span>';
    if (hv)
      h +=
        '<span title="' +
        esc(
          bkDscrShort('house') +
            ': NOI after reserves over the year-1 debt service, the house credit-policy test (minimum ' +
            cap.policy.minDSCR.toFixed(2) +
            'x)'
        ) +
        '">House DSCR <b>' +
        hv.toFixed(2) +
        'x</b>' +
        (long ? ' <small>(NOI after reserves; minimum ' + cap.policy.minDSCR.toFixed(2) + 'x)</small>' : '') +
        '</span>';
    return { dev: dev, lender: v, house: hv, html: h };
  }
  function resultStrip(s, sec) {
    var c = safe(function () {
        return bkCalc();
      }, null),
      out = [];
    if (!c) return '';
    if (sec.id === 'income' || sec.id === 'expenses') {
      if (c.egi) out.push('<span>Income <b>' + money0(c.egi) + '</b></span>');
      var hasExp =
        Number(c.total) >
        0; /* before any operating expense is entered, net operating income would equal income: it is not shown until expenses are in */
      if (c.noi && hasExp) out.push('<span>Net operating income <b>' + money0(c.noi) + '</b></span>');
      else if (c.egi && sec.id === 'income')
        out.push(
          '<span class="gd-muted">Net operating income shows once operating expenses are entered (next step)</span>'
        );
      var p = /develop/i.test(String(s.dealType || '')) ? 0 : Number(s.purchasePrice) || 0;
      if (c.noi && p && hasExp)
        out.push('<span>Cap rate on price <b>' + ((c.noi / p) * 100).toFixed(2) + '%</b></span>');
    }
    if (sec.id === 'debt') {
      var dscrs = bothDscr(s),
        d = dscrs.dev
          ? null
          : safe(function () {
              return bkDebt();
            }, null),
        hd = dscrs.dev
          ? safe(function () {
              return window.bkHeadline();
            }, null)
          : null,
        ln = d ? d.loan : hd && hd.loan,
        eq = d ? d.equity : hd && hd.equity;
      if (ln)
        out.push(
          '<span>' +
            (dscrs.dev ? 'Construction loan' : 'Loan') +
            ' <b>' +
            money0(ln) +
            '</b></span>' +
            dscrs.html +
            (dscrs.dev
              ? hd && isFinite(hd.tce) && hd.tce
                ? '<span>' +
                  esc(
                    typeof bkCapName === 'function'
                      ? bkCapName('totalContributedEquity', true)
                      : 'Total contributed equity'
                  ) +
                  ' <b>' +
                  money0(hd.tce) +
                  '</b></span>'
                : ''
              : '<span>Equity <b>' + money0(eq) + '</b></span>')
        );
    }
    if (sec.id === 'partners') {
      var w = safe(function () {
        return window.bkWaterfallSummary ? window.bkWaterfallSummary() : null;
      }, null);
      if (w && w.lp && w.gp && w.total.dist > 0) {
        var pc = function (v) {
            return isFinite(v) ? (v * 100).toFixed(2) + '%' : 'n/a';
          },
          mx = function (v) {
            return isFinite(v) ? v.toFixed(2) + 'x' : 'n/a';
          };
        out.push(
          '<span>LPs receive <b>' +
            money0(w.lp.dist) +
            '</b> on ' +
            money0(w.lp.contributed) +
            ' in (' +
            pc(w.lp.irr) +
            ' IRR, ' +
            mx(w.lp.moic) +
            ')</span>'
        );
        out.push(
          '<span>GP receives <b>' +
            money0(w.gp.dist) +
            '</b> on ' +
            money0(w.gp.contributed) +
            ' in (' +
            pc(w.gp.irr) +
            ' IRR, ' +
            mx(w.gp.moic) +
            ')</span>'
        );
        out.push('<span>of which promote <b>' + money0(w.gp.promote) + '</b></span>');
      }
    }
    return out.length ? '<div class="gd-res">' + out.join('') + '</div>' : '';
  }
  function stepScreen(secs, sec, s, g) {
    var i = secs.indexOf(sec),
      miss = missing(sec, s);
    var body =
      '<div class="gd">' +
      depthPicker(true) +
      '<div style="display:flex;justify-content:space-between;align-items:center"><div style="font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#12609f;font-weight:700">Step ' +
      (i + 1) +
      ' of ' +
      secs.length +
      '</div><button type="button" class="gd-btn link" style="padding:0" onclick="bkGuideWhere()">Where this deal stands</button></div><h1>' +
      esc(sec.title) +
      '</h1><p class="sub">' +
      esc(sec.why) +
      '</p>' +
      progress(secs, s, g);
    var fromNote =
      g.from &&
      sec.fields.some(function (fl) {
        return g.from.keys.indexOf(fl.k) >= 0;
      })
        ? '<div class="gd-card" style="background:#f4faf6;border-color:#cfe8d8;font-size:11px">Filled in from the ' +
          esc(g.from.label) +
          '. Check each figure against the source before you confirm.</div>'
        : '';
    var advBox = '<div id="gd-advw">' + stepFindingsHtml(s, sec) + '</div>';
    var rr = sec.id === 'income' ? rentRollNote(s) : '';
    st.msgs = checks(sec, s);
    var strip = resultStrip(s, sec),
      inner =
        sec.fields
          .map(function (fl) {
            return fieldRow(fl, s, g);
          })
          .join('') + rr;
    body +=
      fromNote +
      advBox +
      '<div id="gd-imp"></div>' +
      (inner || strip ? '<div class="gd-card">' + inner + '<div id="gd-resw">' + strip + '</div></div>' : '') +
      (sec.id === 'debt' && !/develop/i.test(String(s.dealType || '')) ? '<div id="gd-dbt"></div>' : '');
    body += (sec.id === 'sources' ? '<div id="gd-su">' + suInner(s) + '</div>' : '') + '<div id="gd-chg"></div>';
    body +=
      '<div class="gd-act"><button type="button" class="gd-btn" id="gd-confirm" onclick="bkGuideConfirm()">Confirm this step and continue</button><button type="button" class="gd-btn ghost" id="gd-next" onclick="bkGuideNext()">Continue without confirming</button><button type="button" class="gd-btn ghost" onclick="bkGuideSkip()">Skip for now</button>' +
      (i > 0 ? '<button type="button" class="gd-btn link" onclick="bkGuideBack()">Back</button>' : '') +
      '<button type="button" class="gd-btn link" style="margin-left:auto" onclick="bkGuideDetail(\'' +
      sec.sheet +
      '\')">Add more detail on the full sheet</button></div><div style="margin-top:6px"><button type="button" class="gd-btn link" onclick="bkGuideNew()">Start a different deal</button></div>';
    body += resultLink(sec);
    body +=
      '<p class="sub" id="gd-still" style="margin-top:10px">' + stillHtml(miss, expectedBlank(sec, s)) + '</p></div>';
    return body;
  }
  /* the review's findings for this step: the same engine as the review (src/223), limited to the step's own inputs; each has its class (warning, recommendation, observation) and, where there is one, a proposal that goes through the confirm step */
  /* WHERE THE STEP'S ANSWER SHOWS: the output in the output directory (src/232) that this step's inputs feed, opened where it lives (the guide steps aside with the way back). Only outputs this deal produces. */
  var STEP_OUT = {
    property: 'Property CF',
    price: 'Sources & Uses',
    land: 'Development',
    income: 'Property CF',
    expenses: 'Property CF',
    debt: 'Debt',
    partners: 'Equity Waterfall',
    exit: 'Returns',
    tax: 'After-Tax'
  };
  function resultLink(sec) {
    var sh = STEP_OUT[sec.id];
    if (!sh || typeof window.bkOutputsIndex !== 'function') return '';
    var it = null;
    safe(function () {
      window.bkOutputsIndex().forEach(function (g) {
        g.items.forEach(function (x) {
          if (x.sheet === sh) it = x;
        });
      });
    }, 0);
    if (!it) return '';
    return (
      '<div class="gd-out" id="gd-out" style="margin-top:10px;font-size:11px">Where this shows: <button type="button" class="gd-btn link" style="padding:0" onclick="bkGuideResult(\'' +
      esc(sh).replace(/'/g, "\\'") +
      '\')">' +
      esc(it.label) +
      '</button> (' +
      esc(it.purpose.toLowerCase()) +
      '): ' +
      esc(it.answers) +
      ' <button type="button" class="gd-btn link" style="padding:0" onclick="bkGuideResult(\'Outputs Index\')">All outputs</button></div>'
    );
  }
  window.bkGuideStepOutput = function (id) {
    return STEP_OUT[id] || null;
  };
  function stepFindings(s, sec) {
    var keys = sec.fields.map(function (fl) {
        return fl.k;
      }),
      q = safe(function () {
        return window.bkDealFindings(s, { measure: false });
      }, null);
    if (!q) return [];
    return q.findings
      .filter(function (f) {
        if (f.kind === 'consequential') return false;
        if (f.kind === 'missing' && f.tier === 0 && f.field && keys.indexOf(f.field) > -1) return false;
        /* a required blank on this step is already starred on the form below: no second warning for it */ return (
          (f.field && keys.indexOf(f.field) > -1) ||
          (f.fieldsOf &&
            f.fieldsOf.some(function (k) {
              return keys.indexOf(k) > -1;
            })) ||
          (f.advSec === sec.id && !f.field)
        );
      })
      .slice(0, 5);
  }
  function findingsBox(list) {
    return list.length && typeof window.bkFindingsHtml === 'function'
      ? '<div class="gd-adv"><b>From the review of this deal, for this step</b>' +
          window.bkFindingsHtml(list, { noOpen: true }) +
          '</div>'
      : '';
  }
  function stepFindingsHtml(s, sec) {
    return findingsBox(stepFindings(s, sec));
  }
  function stillHtml(miss, exp) {
    return (
      (miss.length
        ? 'Still needed here: ' +
          miss
            .map(function (m) {
              return esc((m.short || m.label).toLowerCase());
            })
            .join(', ') +
          '.'
        : '') +
      (function () {
        var tx = (exp || []).filter(function (m) {
            return window.BK_TAX_RATES && window.BK_TAX_RATES[m.k];
          }),
          op = (exp || []).filter(function (m) {
            return !(window.BK_TAX_RATES && window.BK_TAX_RATES[m.k]);
          }),
          o = '';
        if (op.length)
          o +=
            (miss.length ? ' ' : '') +
            '<b>Expected, not entered (most material first):</b> ' +
            op
              .map(function (m) {
                return esc(String(m.label).toLowerCase().replace(/,.*$/, ''));
              })
              .join(', ') +
            '. A blank line is counted as zero, so NOI and returns may be overstated.';
        if (tx.length)
          o +=
            (miss.length || op.length ? ' ' : '') +
            '<b>Tax assumptions not confirmed:</b> ' +
            tx
              .map(function (m) {
                return esc(String(m.label).toLowerCase());
              })
              .join(', ') +
            ". The after-tax figures use the model's defaults (provisional) until you confirm or change them.";
        return o;
      })()
    );
  }
  /* the step's expected inputs still blank, most material first (the same list and order as the Inputs index and the Home page: BKReg.expectedMissing) */
  function expectedBlank(sec, s) {
    var R = window.BKReg;
    if (!R || !R.expectedMissing) return [];
    var order = safe(function () {
      return R.expectedMissing(s, true).map(function (x) {
        return x.key;
      });
    }, []);
    return sec.fields
      .filter(function (fl) {
        return fl.expected && order.indexOf(fl.k) > -1;
      })
      .sort(function (a, b) {
        return order.indexOf(a.k) - order.indexOf(b.k);
      });
  }
  /* what the step says about the deal reads the figures as typed, before they are confirmed: the same advice, result strip and "still needed" line, evaluated with the draft through the engine's own
   override runner (bkRunWith, as the IRR line and the Sources and Uses panel already are). Nothing is saved. */
  function withDraft(fn) {
    var keys = Object.keys(st.draft);
    if (!keys.length)
      return safe(function () {
        return fn(bkLoad());
      }, null);
    return safe(function () {
      return window.bkRunWith(Object.assign({}, st.draft), function () {
        return fn(bkLoad());
      });
    }, null);
  }
  function paintLive(sec) {
    var a = document.getElementById('gd-advw');
    if (a) {
      a.innerHTML =
        withDraft(function (x) {
          return stepFindingsHtml(x, sec);
        }) || '';
    }
    var r = document.getElementById('gd-resw');
    if (r) {
      var t = withDraft(function (x) {
        return resultStrip(x, sec);
      });
      r.innerHTML = t || '';
    }
    var m = document.getElementById('gd-still');
    if (m) {
      var miss = withDraft(function (x) {
        return missing(sec, x);
      });
      var xb =
        withDraft(function (x) {
          return expectedBlank(sec, x);
        }) || [];
      if (miss)
        m.innerHTML = stillHtml(
          miss.filter(function (fl) {
            var d = st.draft[fl.k];
            return !(
              Object.prototype.hasOwnProperty.call(st.draft, fl.k) &&
              (fl.t === 'text' ? String(d || '').trim() : Number(d) > 0)
            );
          }),
          xb.filter(function (fl) {
            var d = st.draft[fl.k];
            return !(
              Object.prototype.hasOwnProperty.call(st.draft, fl.k) &&
              (fl.t === 'text' ? String(d || '').trim() : Number(d) >= 0 && String(d).trim() !== '')
            );
          })
        );
    }
    [].forEach.call(document.querySelectorAll('.gd-sug[data-k]'), function (e) {
      var k = e.getAttribute('data-k'),
        v = Number(e.getAttribute('data-v')),
        d = Object.prototype.hasOwnProperty.call(st.draft, k) ? Number(st.draft[k]) : null;
      e.style.display = d != null && isFinite(v) && Math.abs(d - v) < 1e-9 ? 'none' : '';
    });
  }
  function canCalc(draft) {
    return !!safe(function () {
      return draft && Object.keys(draft).length
        ? window.bkRunWith(Object.assign({}, draft), function () {
            return bkDealReadiness().canCalculate;
          })
        : bkDealReadiness().canCalculate;
    }, false);
  }
  window.bkGuideAdvice = function (s) {
    return advice(s || bkLoad());
  };
  function adviceAll(s) {
    var q = safe(function () {
      return window.bkDealFindings(s, { measure: false });
    }, null);
    return q
      ? q.findings
          .filter(function (f) {
            return (f.advice || f.fromAdvice) && f.tier <= 4;
          })
          .slice(0, 4)
      : [];
  }
  /* THE DECISION (1.9): the review reads like an IC summary. The verdict against house policy, the three drivers of the result and what would fix it are the existing engines' own answers: the credit gate (bkDealGate), the sensitivity drivers (bkSensDrivers, run through bkRunWith) and Deal Remedies (bkRemRun); nothing is recalculated here. */
  var REM = null,
    DRV = null;
  function dealKeyG() {
    try {
      return JSON.stringify(bkLoad());
    } catch (e) {
      return '';
    }
  }
  window.bkGuideFix = function () {
    if (typeof window.bkRemRun !== 'function') return;
    var key = dealKeyG();
    window.bkRemRun(function (P) {
      REM = { key: key, P: P };
      if (typeof showSheet === 'function') showSheet('Guide');
    });
  };
  window.bkGuideApplyFix = function (k) {
    if (!REM || REM.key !== dealKeyG()) return;
    var z = REM.P[k];
    if (!z || !z.ov) return;
    var s = bkLoad();
    Object.assign(s, z.ov);
    bkSave(s);
    REM = null;
    DRV = null;
    if (typeof showSheet === 'function') showSheet('Guide');
  };
  window.bkGuideDrivers = function () {
    var key = dealKeyG(),
      el = document.getElementById('gd-drv');
    if (!el) return;
    if (DRV && DRV.key === key) {
      el.innerHTML = DRV.html;
      return;
    }
    setTimeout(function () {
      var list = [];
      try {
        var s = bkLoad(),
          D = window.bkSensDrivers ? window.bkSensDrivers(s) : [];
        var irrOf = function (ov) {
          return window.bkInCase(function () {
            return window.bkRunWith(ov, function () {
              return bkMonthlyReturns().irr;
            });
          });
        };
        D.forEach(function (d) {
          var a = irrOf(d.ov(-d.step)),
            b = irrOf(d.ov(d.step));
          if (isFinite(a) && isFinite(b)) list.push({ label: d.label, a: a, b: b, swing: Math.abs(b - a) });
        });
      } catch (e) {}
      list.sort(function (x, y) {
        return y.swing - x.swing;
      });
      var html = list.length
        ? '<ol style="margin:6px 0 0 18px;padding:0;line-height:1.7">' +
          list
            .slice(0, 3)
            .map(function (d) {
              return (
                '<li><b>' +
                esc(d.label) +
                '</b>: levered IRR ' +
                (d.a * 100).toFixed(2) +
                '% to ' +
                (d.b * 100).toFixed(2) +
                '% over one step down and up.</li>'
              );
            })
            .join('') +
          '</ol>'
        : '<span class="sub">The drivers could not be run for this deal.</span>';
      DRV = { key: dealKeyG(), html: html };
      var e2 = document.getElementById('gd-drv');
      if (e2) e2.innerHTML = html;
    }, 30);
  };
  function fixList(s) {
    if (!REM || REM.key !== dealKeyG()) return '';
    var P = REM.P || {},
      M = function (v) {
        return '$' + Math.round(Number(v) || 0).toLocaleString('en-US');
      },
      rows = [];
    var line = function (k, text, sn) {
      rows.push(
        '<li>' +
          text +
          (sn && sn.verdict ? ' <span class="sub">(credit verdict then: <b>' + esc(sn.verdict) + '</b>)</span>' : '') +
          ' <a href="#" onclick="bkGuideApplyFix(\'' +
          k +
          '\');return false">Apply it</a></li>'
      );
    };
    if (P.resize && P.resize.ov && P.resize.s)
      line(
        'resize',
        'Cut the senior loan to <b>' +
          M(P.resize.target) +
          '</b>: ' +
          M(P.base ? P.resize.s.loan - P.base.loan : 0) +
          ' of debt, ' +
          M(P.base ? P.resize.s.equity - P.base.equity : 0) +
          ' more equity',
        P.resize.s
      );
    if (P.price && P.price.ov && P.price.atX)
      line(
        'price',
        'Pay no more than <b>' +
          M(P.price.atX.price) +
          '</b>' +
          (P.base ? ' (' + M(P.price.atX.price - P.base.price) + ')' : ''),
        P.price.atX
      );
    if (P.rent && P.rent.ov && P.rent.atX)
      line('rent', 'Raise residential rents about <b>' + (P.rent.u * 100).toFixed(1) + '%</b>', P.rent.atX);
    if (P.occ && P.occ.ov && P.occ.atX)
      line('occ', 'Reach <b>' + ((1 - P.occ.v) * 100).toFixed(1) + '%</b> occupancy', P.occ.atX);
    return rows.length
      ? '<ul style="margin:8px 0 0 18px;padding:0;line-height:1.8">' +
          rows.join('') +
          '</ul><p class="sub" style="margin:6px 0 0">Each was solved with the real engine; applying one changes the deal (Undo reverses it).</p>'
      : '<p class="sub" style="margin:6px 0 0">No single change clears the policy within the ranges tried. See Deal Remedies for the closest cases.</p>';
  }
  function decisionCard(s, gate) {
    var v = gate && gate.verdict ? String(gate.verdict) : '',
      bad = /DECLINE|HOLD/i.test(v),
      dev = /develop/i.test(String(s.dealType || ''));
    var h =
      '<div class="gd-card"><b>The decision</b><p style="margin:6px 0 0">' +
      (v
        ? 'Against house policy this deal is <b style="color:' +
          (bad ? '#b42318' : /APPROVE|PASS/i.test(v) ? '#1a7f37' : '#b26a00') +
          '">' +
          esc(v) +
          '</b>' +
          (gate.action ? '. ' + esc(gate.action) : '.')
        : 'The credit gate has no verdict yet: enter the missing inputs above.') +
      '</p>' +
      '<p class="sub" style="margin:8px 0 0"><b>Two DSCRs, two questions.</b> The Lender DSCR is the coverage as the lender tests it (the lender NOI, against the loan\'s own minimum). The House DSCR is the firm\'s own credit test (NOI after reserves, against the house minimum). They can differ; neither is wrong.</p>' +
      '<div style="margin-top:10px"><b style="font-size:11px">The three drivers of the result</b><div id="gd-drv"><span class="sub">Working them out…</span></div></div>';
    if (!dev) {
      h +=
        '<div style="margin-top:10px"><b style="font-size:11px">' +
        (bad ? 'What would fix it' : 'Other options to compare') +
        '</b>' +
        (REM && REM.key === dealKeyG()
          ? fixList(s)
          : '<p class="sub" style="margin:6px 0 0">Resize the debt, cut the price, raise rents or fill the building: <button type="button" class="gd-btn ghost" onclick="bkGuideFix()">Work out each fix</button> <span id="bk-rem-prog" class="sub"></span></p>') +
        '</div>';
    }
    setTimeout(window.bkGuideDrivers, 0);
    return h + '</div>';
  }
  function reviewScreen(secs, s, g) {
    var skipped = secs.filter(function (sec) {
        return g.skipped[sec.id];
      }),
      todo = secs.filter(function (sec) {
        return !g.done[sec.id] && !g.skipped[sec.id];
      }),
      partial = secs.filter(function (sec) {
        return g.done[sec.id] && missing(sec, s).length;
      });
    var unconf = g.assumed.filter(function (k) {
      return !g.confirmed[k];
    });
    var k = safe(function () {
        return window.bkProFormaKit && bkProFormaKit.build();
      }, null),
      gate = safe(function () {
        return bkDealGate();
      }, null),
      conf = safe(function () {
        return window.bkConflicts
          ? window.bkConflicts().filter(function (c) {
              return c.level !== 'INFO' && !c.acknowledged;
            })
          : [];
      }, []);
    var h =
      '<div class="gd"><div style="font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#12609f;font-weight:700">Last step</div><h1>Review</h1><p class="sub">Here is where the deal stands and what is still open.</p>' +
      progress(secs, s, g);
    if (k)
      h +=
        '<div class="gd-card"><div class="gd-res" style="font-size:12px"><span>Levered IRR <b>' +
        (isFinite(k.irr) ? (k.irr * 100).toFixed(2) + '%' : '—') +
        '</b></span><span>Multiple <b>' +
        (isFinite(k.moic) ? k.moic.toFixed(2) + 'x' : '—') +
        '</b></span>' +
        bothDscr(s, true).html +
        (gate ? '<span>Credit gate <b>' + esc(gate.verdict) + '</b></span>' : '') +
        '</div></div>';
    if (k) h += decisionCard(s, gate);
    var open = [];
    skipped.forEach(function (sec) {
      open.push(
        '<li><b>' +
          esc(sec.title) +
          '</b> was skipped. <a href="#" onclick="bkGuideGo(\'' +
          sec.id +
          '\');return false">Go back</a></li>'
      );
    });
    todo.forEach(function (sec) {
      open.push(
        '<li><b>' +
          esc(sec.title) +
          '</b> has not been done. <a href="#" onclick="bkGuideGo(\'' +
          sec.id +
          '\');return false">Do it</a></li>'
      );
    });
    partial.forEach(function (sec) {
      open.push(
        '<li><b>' +
          esc(sec.title) +
          '</b> is missing ' +
          missing(sec, s)
            .map(function (m) {
              return esc(m.label.toLowerCase());
            })
            .join(', ') +
          '. <a href="#" onclick="bkGuideGo(\'' +
          sec.id +
          '\');return false">Fix</a></li>'
      );
    });
    if (unconf.length) {
      var labs = unconf.map(function (k) {
        var fl = null;
        secs.forEach(function (sc) {
          sc.fields.forEach(function (x) {
            if (x.k === k) fl = { l: x.label, sec: sc.id };
          });
        });
        return fl
          ? '<a href="#" onclick="bkGuideGo(\'' + fl.sec + '\');return false">' + esc(fl.l.toLowerCase()) + '</a>'
          : esc(k);
      });
      open.push(
        '<li>' +
          unconf.length +
          ' assumption' +
          (unconf.length === 1 ? '' : 's') +
          ' I made for you ' +
          (unconf.length === 1 ? 'has' : 'have') +
          ' not been checked: ' +
          labs.join(', ') +
          '.</li>'
      );
    }
    var unrev = secs.filter(function (sec) {
      return status(sec, s, g) === 'filled';
    });
    if (unrev.length)
      open.push(
        '<li>' +
          unrev.length +
          ' section' +
          (unrev.length === 1 ? ' is' : 's are') +
          ' filled in but not reviewed here: ' +
          unrev
            .map(function (x) {
              return esc(x.title.toLowerCase());
            })
            .join(', ') +
          '.</li>'
      );
    adviceAll(s).forEach(function (a) {
      open.push('<li>' + esc(a.title) + '</li>');
    });
    if (conf.length)
      open.push(
        '<li>' +
          conf.length +
          ' model check' +
          (conf.length === 1 ? '' : 's') +
          ' to look at. <a href="#" onclick="bkGuideDetail(\'Model Checks\');return false">Open Model Checks</a></li>'
      );
    h +=
      '<div class="gd-card"><b>' +
      (open.length ? 'Still open' : 'Nothing is open') +
      '</b>' +
      (open.length
        ? '<ul style="margin:8px 0 0 18px;padding:0;line-height:1.7">' + open.join('') + '</ul>'
        : '<p class="sub" style="margin:6px 0 0">Every step is done and every assumption has been checked.</p>') +
      '</div>';
    /* the package: what to send, each piece one click, with a plain line on what it is; the deal goes to the committee from Deal Review */
    var own = safe(function () {
        return window.bkAnalysisReport ? window.bkAnalysisReport() : null;
      }, null),
      rets = safe(function () {
        return window.bkAnalysisHasReturns ? window.bkAnalysisHasReturns() : true;
      }, true); /* a valuation sends its own report: no investor PDF, waterfall or committee */
    var hasWf =
        rets &&
        !!safe(function () {
          return window.bkWaterfallSummaryHTML && /class="page/.test(window.bkWaterfallSummaryHTML());
        }, false),
      nOpen = open.length;
    var pk = function (title, what, btn, fn, pri) {
      return (
        '<div class="gd-pk"><div><b>' +
        title +
        '</b><small>' +
        what +
        '</small></div><button type="button" class="gd-btn' +
        (pri ? '' : ' ghost') +
        '" onclick="' +
        fn +
        '">' +
        btn +
        '</button></div>'
      );
    };
    h +=
      '<div class="gd-card"><b>Your package</b><p class="sub" style="margin:4px 0 10px">' +
      (nOpen
        ? 'Some items above are still open. You can build the documents now; they show what is entered today.'
        : 'Everything is checked. Build what you need, then send it.') +
      '</p>' +
      (own
        ? pk(
            esc(own.label.charAt(0).toUpperCase() + own.label.slice(1)),
            esc(own.what),
            'Open the report',
            "bkGuideDetail('" + own.sheet + "')",
            !nOpen
          )
        : pk(
            'Investor PDF',
            'The investor summary: dashboard, sources and uses, annual cash flow, waterfall, returns by exit year, risk, credit and market.',
            'Build investor PDF',
            'bkReportOpen()',
            !nOpen
          )) +
      pk(
        'Full property report',
        'Every page of the model in navigation order: cover, contents, summaries and the detail behind them.',
        'Compile full report',
        "bkPackOpen('full')",
        false
      ) +
      (hasWf
        ? pk(
            'Waterfall summary',
            'One page: who contributes, what each tier pays, and what the LP and the GP receive by year.',
            'Waterfall summary',
            'bkWaterfallSummaryOpen()',
            false
          )
        : '') +
      (typeof window.bkOutputsIndex === 'function'
        ? pk(
            'Every output, by what it answers',
            'The output directory: operating performance, valuation, financing, returns, tax and investor reporting, each opening where it lives.',
            'Open the output directory',
            "bkGuideResult('Outputs Index')",
            false
          )
        : '') +
      (rets
        ? pk(
            'Send to the committee',
            'Add a note and submit the deal for IC approval; comments and the approval history are kept with the deal.',
            'Open Deal Review',
            "bkGuideDetail('Deal Review')",
            false
          )
        : '') +
      '</div>';
    h +=
      '<div class="gd-act">' +
      (rets
        ? '<button type="button" class="gd-btn ghost" onclick="bkGuideDetail(\'Returns\')">Open Returns</button>'
        : '<button type="button" class="gd-btn ghost" onclick="bkGuideDetail(\'' +
          (own ? own.sheet : 'Home') +
          '\')">Open the report</button>') +
      '<button type="button" class="gd-btn link" onclick="bkGuideBack()">Back</button><button type="button" class="gd-btn link" style="margin-left:auto" onclick="bkGuideOff()">Turn the guide off</button></div></div>';
    return h;
  }

  /* ------------------------------------------------------------ flow */
  function firstOpen(secs, s, g) {
    var o = secs.filter(function (sec) {
      return !g.done[sec.id] && !g.skipped[sec.id];
    })[0];
    return o ? o.id : 'review';
  }
  function whereScreen(secs, s, g) {
    var q0 = safe(function () {
        return window.bkDealFindings(s, { measure: false });
      }, null),
      walkTo = findingQueue(secs, s)[0],
      first = secs.filter(function (sec) {
        var sv = status(sec, s, g);
        return sv === 'todo' || sv === 'skipped' || sv === 'partial';
      })[0];
    var h =
      '<div class="gd"><div style="font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#12609f;font-weight:700">Where this deal stands</div><h1>' +
      esc(s.name || 'This deal') +
      '</h1><p class="sub">I read what is entered now. Nothing here changes it. Pick a section, or let me walk you through from the start.</p>';
    h +=
      '<div class="gd-where">' +
      secs
        .map(function (sec, i) {
          var sv = status(sec, s, g),
            mark =
              sv === 'done' ? '✓' : sv === 'skipped' ? '⚑' : sv === 'partial' ? '!' : sv === 'filled' ? '●' : i + 1,
            note =
              sv === 'todo'
                ? 'Needs: ' +
                  missing(sec, s)
                    .map(function (m) {
                      return m.label.toLowerCase();
                    })
                    .join(', ')
                : sv === 'skipped'
                  ? 'You skipped this'
                  : sv === 'filled'
                    ? 'Entered, not yet reviewed here'
                    : sv === 'partial'
                      ? 'Reviewed, but missing ' +
                        missing(sec, s)
                          .map(function (m) {
                            return m.label.toLowerCase();
                          })
                          .join(', ')
                      : 'Reviewed';
          var xb =
            sv === 'filled' || sv === 'done'
              ? expectedBlank(sec, s)
              : []; /* an expected input still blank is flagged on the step, not hidden behind 'entered' */
          if (xb.length) {
            mark = '!';
            note =
              'Expected, not entered: ' +
              xb
                .map(function (m) {
                  return String(m.label).toLowerCase().replace(/,.*$/, '');
                })
                .join(', ');
          }
          return (
            '<button type="button" class="gd-w ' +
            sv +
            '" onclick="bkGuideGo(\'' +
            sec.id +
            '\')"><i>' +
            mark +
            '</i><span><b>' +
            esc(sec.title) +
            '</b><small>' +
            esc(readLine(sec.id, s)) +
            '</small></span><small style="text-align:right">' +
            esc(note) +
            '</small></button>'
          );
        })
        .join('') +
      '</div>';
    h +=
      '<div class="gd-act">' +
      (walkTo
        ? '<button type="button" class="gd-btn" onclick="bkGuideFindings()">Walk me through what the review found</button>'
        : '') +
      '<button type="button" class="gd-btn' +
      (walkTo ? ' ghost' : '') +
      '" onclick="bkGuideGo(\'' +
      (first ? first.id : 'review') +
      '\')">' +
      (first ? 'Take me to ' + esc(first.title.toLowerCase()) : 'Go to the review') +
      '</button><button type="button" class="gd-btn ghost" onclick="bkGuideGo(\'' +
      secs[0].id +
      '\')">Walk me through from the start</button><button type="button" class="gd-btn link" onclick="bkGuideGo(\'review\')">Skip to the review</button><button type="button" class="gd-btn link" style="margin-left:auto" onclick="bkGuideNew()">Start a different deal</button></div>';
    h +=
      (typeof window.bkReviewHtml === 'function' ? window.bkReviewHtml(s) : '') +
      '</div>'; /* the review summary sits below the steps, so it never competes with them */
    return h;
  }
  /* QUICK DEPTH (1.9): one page, the figures that decide a first answer. The expenses are the deal's own per-unit lines (taxes, insurance, and the other operating lines as one scaled total); nothing is written until "Use these"; the result is the engine run on a copy (bkRunWith). */
  var QL = [
    ['purchasePrice', 'Purchase price', 'money', '$'],
    ['units', 'Units', 'int', ''],
    ['avgRent', 'Average rent per unit, per month', 'money', '$'],
    ['qTaxes', 'Real estate taxes, per unit per year', 'money', '$'],
    ['qIns', 'Insurance, per unit per year', 'money', '$'],
    ['qOther', 'Other operating expenses, per unit per year', 'money', '$'],
    ['acqLTV', 'Loan-to-value', 'pct', ''],
    ['acqRate', 'Interest rate', 'pct', ''],
    ['exitCap', 'Exit cap rate', 'pct', '']
  ];
  var OTHERX = ['utilities', 'rm', 'payroll', 'turnover', 'contract', 'marketing', 'ga'];
  var QDEF = [
    'holdYears',
    'vacancy',
    'mgmtPct',
    'rentGrowth',
    'opexGrowth'
  ]; /* what a first answer needs beyond the nine numbers: the registry's own suggestions, recorded as assumptions the review lists */
  function qAssumed(s) {
    var out = {};
    QDEF.forEach(function (k) {
      if (Number(s[k]) > 0) return;
      var f = window.BKReg && window.BKReg.field(k),
        sg =
          f && typeof f.sug === 'function'
            ? safe(function () {
                return f.sug(s);
              }, null)
            : null;
      if (sg && sg.v != null) out[k] = { v: sg.v, why: sg.why || '', label: f.label };
    });
    return out;
  }
  function qNum(raw) {
    var n = parseFloat(String(raw).replace(/[$,%\s]/g, ''));
    return isFinite(n) ? n : null;
  }
  function qUnits(s, d) {
    var u = d.units != null ? Number(d.units) : Number(s.units);
    return u > 0 ? u : 0;
  }
  function qShow(s, k) {
    var d = st.q || {};
    if (d[k] != null) return d[k];
    var u = qUnits(s, d);
    if (k === 'qTaxes') return u ? (Number(s.taxes) || 0) / u : 0;
    if (k === 'qIns') return u ? (Number(s.insurance) || 0) / u : 0;
    if (k === 'qOther')
      return u
        ? OTHERX.reduce(function (t, x) {
            return t + (Number(s[x]) || 0);
          }, 0) / u
        : 0;
    return Number(s[k]) || 0;
  }
  function qOverrides(s) {
    var d = st.q || {},
      o = {},
      u = qUnits(s, d);
    ['purchasePrice', 'units', 'avgRent', 'acqLTV', 'acqRate', 'exitCap'].forEach(function (k) {
      if (d[k] != null) o[k] = d[k];
    });
    if (u) {
      if (d.qTaxes != null) o.taxes = d.qTaxes * u;
      if (d.qIns != null) o.insurance = d.qIns * u;
      if (d.qOther != null) {
        var tot = d.qOther * u,
          base = OTHERX.reduce(function (t, x) {
            return t + (Number(s[x]) || 0);
          }, 0);
        if (base > 0)
          OTHERX.forEach(function (x) {
            o[x] = ((Number(s[x]) || 0) * tot) / base;
          });
        else {
          OTHERX.forEach(function (x) {
            o[x] = 0;
          });
          o.rm = tot;
        }
      }
    }
    var as = qAssumed(s);
    Object.keys(as).forEach(function (k) {
      o[k] = as[k].v;
    });
    return o;
  }
  function quickResult(s) {
    var o = qOverrides(s);
    return safe(function () {
      return window.bkRunWith(o, function () {
        var s2 = bkLoad(),
          k = window.bkProFormaKit && bkProFormaKit.build(),
          r = bkMonthlyReturns();
        return (
          '<div class="gd-res" style="font-size:12px"><span>Levered IRR <b>' +
          (isFinite(r.irr) ? (r.irr * 100).toFixed(2) + '%' : '—') +
          '</b></span><span>Multiple <b>' +
          (isFinite(r.moic) ? r.moic.toFixed(2) + 'x' : '—') +
          '</b></span>' +
          bothDscr(s2, true).html +
          '</div>'
        );
      });
    }, '<span class="sub">Enter the price, units and rent to see a first answer.</span>');
  }
  window.bkGuideQuick = function () {
    window.bkGuideBlank('Acquisition');
    st.screen = 'quick';
    st.q = {};
    show();
  };
  window.bkGuideQ = function (k, v) {
    var n = qNum(v);
    if (n == null) {
      delete (st.q || {})[k];
    } else {
      st.q = st.q || {};
      var f = QL.filter(function (x) {
        return x[0] === k;
      })[0];
      st.q[k] = f && f[2] === 'pct' ? n / 100 : n;
    }
    var el = document.getElementById('gd-q-res');
    if (el) el.innerHTML = quickResult(bkLoad());
  };
  window.bkGuideQuickUse = function () {
    var s = bkLoad(),
      o = qOverrides(s),
      as = qAssumed(s);
    Object.keys(o).forEach(function (k) {
      s[k] = o[k];
    });
    var g = (s._guide = s._guide || { done: {}, skipped: {}, from: null, assumed: [], confirmed: {} });
    g.assumed = g.assumed || [];
    Object.keys(as).forEach(function (k) {
      if (g.assumed.indexOf(k) < 0) g.assumed.push(k);
    });
    bkSave(s);
    st.q = null;
    st.screen = '';
    st.step = null;
    show();
  };
  window.bkGuideQuickBack = function () {
    st.q = null;
    st.screen = 'start';
    show();
  };
  function quickScreen(s) {
    var rows = QL.map(function (f) {
      var v = qShow(s, f[0]),
        disp = f[2] === 'pct' ? (v * 100).toFixed(2) : v ? Math.round(v * 100) / 100 : '';
      return (
        '<label class="gd-q"><span>' +
        esc(f[1]) +
        '</span><span class="gd-qi">' +
        (f[3] ? f[3] + ' ' : '') +
        '<input type="text" inputmode="decimal" value="' +
        esc(disp) +
        '" oninput="bkGuideQ(\'' +
        f[0] +
        '\', this.value)">' +
        (f[2] === 'pct' ? ' %' : '') +
        '</span></label>'
      );
    }).join('');
    return (
      '<div class="gd"><div style="font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#12609f;font-weight:700">Quick start</div><h1>A first answer</h1><p class="sub">Nine numbers. Expenses are the deal\'s own per-unit lines: taxes, insurance and one total for the rest, which scales the other operating lines you already have. Nothing is saved until you press Use these.</p>' +
      '<style>.gd-q{display:flex;justify-content:space-between;gap:12px;align-items:center;padding:7px 0;border-bottom:1px solid var(--line,#e1e7ee)}.gd-qi{white-space:nowrap}.gd-qi input{width:130px;text-align:right;padding:6px 8px;border:1px solid var(--line,#c9d1dc);border-radius:5px}</style><div class="gd-card">' +
      rows +
      '</div>' +
      '<div class="gd-card"><b>The first answer</b><div id="gd-q-res" style="margin-top:8px">' +
      quickResult(s) +
      '</div>' +
      (function () {
        var as = qAssumed(s),
          ks = Object.keys(as);
        return ks.length
          ? '<p class="sub" style="margin:10px 0 0">Assumed until you change them in the standard steps: ' +
              ks
                .map(function (k) {
                  var v = as[k].v;
                  return (
                    esc(as[k].label.toLowerCase()) + ' ' + (v < 1 && k !== 'holdYears' ? (v * 100).toFixed(1) + '%' : v)
                  );
                })
                .join(', ') +
              '.</p>'
          : '';
      })() +
      '</div>' +
      '<div class="gd-act"><button type="button" class="gd-btn" onclick="bkGuideQuickUse()">Use these and carry on</button><button type="button" class="gd-btn link" onclick="bkGuideQuickBack()">Back</button></div></div>'
    );
  }
  function render() {
    var s = safe(function () {
        return bkLoad();
      }, null),
      hdr = { title: '', crumbs: '', desc: '', meta: {}, sidebar: '' };
    if (active() && s && st.screen === 'quick') {
      hdr.main = css() + quickScreen(s);
      return hdr;
    }
    if (!active() || !s || !String(s.dealId || '').trim() || st.screen === 'start') {
      hdr.main = css() + startScreen();
      return hdr;
    }
    var secs = sections(s),
      g = gstate(s);
    if (st.screen === 'where') {
      hdr.main = css() + whereScreen(secs, s, g);
      return hdr;
    }
    if (!st.step) {
      var ms = memGet('step');
      st.step =
        ms &&
        (ms === 'review' ||
          secs.some(function (x) {
            return x.id === ms;
          }))
          ? ms
          : firstOpen(secs, s, g);
    }
    if (st.step === 'review') {
      memSet('step', 'review');
      hdr.main = css() + reviewScreen(secs, s, g);
      return hdr;
    }
    var sec =
      secs.filter(function (x) {
        return x.id === st.step;
      })[0] || secs[0];
    st.step = sec.id;
    memSet('step', sec.id);
    hdr.main = css() + stepScreen(secs, sec, s, g);
    return hdr;
  }
  function show() {
    window.__bkFromGuide = null;
    if ((st.screen || '') + '|' + (st.step || '') !== lastKey) window.__bkFreshView = true;
    if (typeof showSheet === 'function') showSheet('Guide');
    paintToggle();
  } /* the header can be rebuilt under the Guide (a new deal redraws it): the switch is repainted so it never reads off while the Guide is open. A new step or screen: the shared re-render keeps no old scroll position (src/161) */
  window.bkGuideActive = function () {
    return prefOn();
  };
  /* Set the mode without moving the user: used when a project is opened in its own mode (src/240). */
  window.bkGuideSetMode = function (on) {
    setPref(!!on);
    if (!on) {
      document.documentElement.classList.remove('bk-guide');
      backPill();
    }
    paintToggle();
  };
  window.bkGuideOn = function () {
    st.walk = false;
    setPref(true);
    st.step = null;
    st.draft = {};
    st.checked = {};
    var has =
      active() &&
      safe(function () {
        var s = bkLoad();
        return (
          !!String(s.dealId || '').trim() &&
          (Number(s.purchasePrice) > 0 || Number(s.units) > 0 || String(s.name || '').trim())
        );
      }, false);
    st.screen = has ? 'where' : 'start';
    show();
    paintToggle();
  };
  window.bkGuideNew = function () {
    st.screen = 'start';
    st.draft = {};
    show();
  };
  window.bkGuideOff = function () {
    setPref(false);
    st.draft = {};
    document.documentElement.classList.remove('bk-guide');
    backPill();
    paintToggle();
    if (typeof showSheet === 'function') showSheet('Home');
  };
  window.bkGuideToggle = function () {
    if (prefOn()) bkGuideOff();
    else bkGuideOn();
  };
  window.bkGuideGo = function (id) {
    st.walk = false;
    st.draft = {};
    st.checked = {};
    st.step = id;
    st.screen = '';
    show();
  };
  window.bkGuideRefresh = function () {
    if (document.querySelector('#viewport .gd')) show();
  }; /* re-draw the open step, keeping the answers in progress (a suggestion that arrived late) */
  window.bkGuideDraft = function (k, raw) {
    var s = bkLoad(),
      sec = sections(s).filter(function (x) {
        return x.fields.some(function (fl) {
          return fl.k === k;
        });
      })[0];
    if (!sec) return;
    var fl = sec.fields.filter(function (x) {
        return x.k === k;
      })[0],
      v = fl.t === 'bool' ? !!raw : parse(fl, raw);
    if (v == null || (fl.t !== 'text' && fl.t !== 'bool' && !isFinite(v))) {
      delete st.draft[k];
    } else if (String(v) === String(s[k])) {
      delete st.draft[k];
    } else st.draft[k] = v;
    if (v != null && (fl.t === 'money' || fl.t === 'int')) {
      var box = document.getElementById('gdf-' + k);
      if (box && box.value !== fmt(fl, v)) box.value = fmt(fl, v);
    }
    if ((k === 'commercialArea' || k === 'commercialUnits') && hasComm(s) !== hasComm(Object.assign({}, s, st.draft))) {
      show();
      return;
    }
    if (SWITCH[k]) {
      show();
      return;
    } /* an answer that changes which questions apply (the rate structure, the repayment, the loan type's suggestions) re-draws the step */ /* commercial space added or removed: the commercial questions appear or go */
    refreshChanges(sec);
  };
  function rentRollNote(s) {
    var n = Array.isArray(s.rentRoll) ? s.rentRoll.length : 0;
    return (
      '<div style="padding:10px 0;border-top:1px solid var(--line,#eef2f6);font-size:11px;display:flex;gap:10px;align-items:center;flex-wrap:wrap"><span style="flex:1;min-width:200px">' +
      (n
        ? 'A rent roll of <b>' + n + ' units</b> is loaded.'
        : 'No unit-by-unit rent roll: revenue uses the average rent above.') +
      '</span><button type="button" class="gd-btn ghost" style="padding:6px 14px" onclick="bkGuideDetail(\'Import Rent Roll\')">' +
      (n ? 'Replace it' : 'Import a rent roll') +
      '</button></div>'
    );
  }
  function impact(sec) {
    var s = bkLoad(),
      keys = Object.keys(st.draft),
      el = document.getElementById('gd-imp');
    if (!el) return;
    var okB = canCalc(null),
      okA = keys.length ? canCalc(st.draft) : okB,
      base = okB ? irrWith({}) : null,
      alt = keys.length && okA ? irrWith(st.draft) : null;
    if (!okB && alt && isFinite(alt.irr)) {
      el.innerHTML =
        '<div class="gd-imp"><span>With your changes, levered IRR <b>' +
        pc(alt.irr, 1) +
        '</b> · multiple <b>' +
        alt.moic.toFixed(2) +
        'x</b></span></div>';
    } else if (!base || !isFinite(base.irr)) {
      el.innerHTML =
        '<div class="gd-imp wait"><span>The levered IRR shows here once the deal has what it needs to run: a price or budget, income and an exit.</span></div>';
    }
    if (!base || !isFinite(base.irr)) return;
    var ds = '<span>Levered IRR <b>' + pc(base.irr, 1) + '</b> · multiple <b>' + base.moic.toFixed(2) + 'x</b></span>';
    if (alt && isFinite(alt.irr) && Math.abs(alt.irr - base.irr) > 1e-6) {
      var dd = (alt.irr - base.irr) * 100;
      ds +=
        '<span>With your changes <b>' +
        pc(alt.irr, 1) +
        '</b> (' +
        (dd >= 0 ? '+' : '') +
        dd.toFixed(2) +
        ' points)</span>';
    }
    el.innerHTML = '<div class="gd-imp">' + ds + '</div>';
    var db = document.getElementById('gd-dbt');
    if (db && sec.id === 'debt') {
      var d = safe(function () {
        return window.bkRunWith(Object.assign({}, st.draft), function () {
          return bkDebt();
        });
      }, null);
      if (d && d.loan) {
        var bd =
          d.binding === 'DSCR'
            ? 'the lender DSCR requirement'
            : d.binding === 'LTC'
              ? 'cost'
              : d.binding === 'LTV'
                ? 'loan-to-value'
                : d.binding;
        db.innerHTML =
          '<div class="gd-dbt"><b>What the lender would actually give</b><br>Loan <b>' +
          money0(d.loan) +
          '</b> (' +
          pc(d.ltv, 1) +
          ' of price), sized by <b>' +
          esc(bd) +
          '</b>. At the loan-to-value alone it would be ' +
          money0(d.byLTV) +
          (d.byDSCR ? ', and the lender DSCR limit is ' + money0(d.byDSCR) : '') +
          '. Lender DSCR, year 1 (' +
          esc(bkDscrBasis('lender')) +
          ') ' +
          (d.dscr ? d.dscr.toFixed(2) + 'x' : '—') +
          ', equity needed <b>' +
          money0(d.equity) +
          '</b>.</div>';
      } else db.innerHTML = '';
    }
  }
  function refreshChanges(sec) {
    var s = bkLoad(),
      rows = changeList(s, sec),
      el = document.getElementById('gd-chg'),
      btn = document.getElementById('gd-next');
    impact(sec);
    if (sec.id === 'sources') paintSU(sec);
    if (el)
      el.innerHTML = rows.length
        ? '<div class="gd-chg"><b>You are about to change</b>' + rows.join('<br>') + '</div>'
        : '';
    if (btn)
      btn.textContent = rows.length
        ? 'Save ' + rows.length + ' change' + (rows.length === 1 ? '' : 's') + ' without confirming'
        : 'Continue without confirming';
    [].forEach.call(document.querySelectorAll('.gd-f input[type=text]'), function (i) {
      var k = (i.id || '').replace('gdf-', '');
      i.classList.toggle('chg', Object.prototype.hasOwnProperty.call(st.draft, k));
    });
  }
  var refreshChanges0 = refreshChanges;
  refreshChanges = function (sec) {
    refreshChanges0(sec);
    paintMsgs(sec);
    paintLive(sec);
  };
  window.bkGuideCheck = function (k, on) {
    if (on) st.checked[k] = 1;
    else delete st.checked[k];
  };
  window.bkGuideProp = function (k, v) {
    var s = bkLoad(),
      secs = sections(s),
      sec = secs.filter(function (x) {
        return x.fields.some(function (fl) {
          return fl.k === k;
        });
      })[0];
    if (!sec) return;
    st.step = sec.id;
    st.screen = '';
    st.draft = {};
    st.draft[k] = v;
    show();
    setTimeout(function () {
      refreshChanges(sec);
    }, 0);
  };
  window.bkGuideWhere = function () {
    st.walk = false;
    st.screen = 'where';
    st.draft = {};
    show();
  };
  window.bkGuideViewSource = function (page) {
    window.bkDocsList().then(function (a) {
      var o = a.filter(function (f) {
        return f.slot === 'om';
      })[0];
      if (!o) return;
      var u = URL.createObjectURL(o.blob) + '#page=' + page;
      window.open(u, '_blank');
    });
  };
  window.bkGuideUse = function (k) {
    var s = bkLoad(),
      sec = sections(s).filter(function (x) {
        return x.fields.some(function (fl) {
          return fl.k === k;
        });
      })[0];
    if (!sec) return;
    var fl = sec.fields.filter(function (x) {
        return x.k === k;
      })[0],
      sug = sugOf(fl, s);
    if (!sug) return;
    st.draft[k] = sug.v;
    show();
    setTimeout(function () {
      refreshChanges(sec);
    }, 0);
  };
  function apply(sec) {
    var s = bkLoad(),
      g = gstate(s),
      ch = st.draft,
      keys = Object.keys(ch);
    keys.forEach(function (k) {
      var im = s._imp && s._imp.fields && s._imp.fields[k];
      if (im && window.bkLearn)
        window.bkLearn.log({ kind: 'fix', field: k, was: s[k], now: ch[k], why: im.why, source: s._imp.source });
      s[k] = ch[k];
    });
    if ('vacancy' in ch) {
      s.occupancy = 1 - ch.vacancy;
      if (s.commercialVacancy != null) s.commercialVacancy = ch.vacancy;
    }
    sec.fields.forEach(function (fl) {
      if (g.assumed.indexOf(fl.k) >= 0 && (st.checked[fl.k] || fl.k in ch)) g.confirmed[fl.k] = 1;
    });
    sec.fields.forEach(function (fl) {
      if ((st.kept || {})[fl.k]) g.confirmed[fl.k] = 1;
    });
    st.kept = {};
    if (s._imp && s._imp.fields)
      sec.fields.forEach(function (fl) {
        if (st.checked[fl.k] || fl.k in ch) delete s._imp.fields[fl.k];
      });
    g.done[sec.id] = 1;
    delete g.skipped[sec.id];
    s._guide = { done: g.done, skipped: g.skipped, from: g.from, assumed: g.assumed, confirmed: g.confirmed };
    bkSave(s);
    st.draft = {};
    st.checked = {};
  }
  /* THE REVIEW DRIVES THE WALK: the steps that hold the deal's findings, in the review's own order (severity, then materiality), each step once. Only the order of the steps changes; every step asks the same questions in every depth. */
  function findingQueue(secs, s) {
    var q = safe(function () {
        return window.bkDealFindings(s, { measure: false });
      }, null),
      out = [];
    if (!q) return out;
    q.findings.forEach(function (f) {
      if (f.tier > 6 || f.kind === 'consequential') return;
      var sec = secs.filter(function (x) {
        return (
          (f.field &&
            x.fields.some(function (fl) {
              return fl.k === f.field;
            })) ||
          (f.fieldsOf &&
            f.fieldsOf.some(function (k) {
              return x.fields.some(function (fl) {
                return fl.k === k;
              });
            })) ||
          (f.advSec === x.id && !f.field)
        );
      })[0];
      if (sec && out.indexOf(sec.id) < 0) out.push(sec.id);
    });
    return out;
  }
  window.bkGuideFindings = function () {
    var s = bkLoad(),
      secs = sections(s),
      q = findingQueue(secs, s);
    st.walk = true;
    st.seen = {};
    st.draft = {};
    st.checked = {};
    st.screen = '';
    st.step = q[0] || 'review';
    show();
  };
  function nextId(secs, cur) {
    if (st.walk) {
      st.seen = st.seen || {};
      st.seen[cur] = 1;
      var q = findingQueue(secs, bkLoad()).filter(function (id) {
        return !st.seen[id];
      });
      return q[0] || 'review';
    }
    var i = secs.findIndex(function (x) {
      return x.id === cur;
    });
    return i + 1 < secs.length ? secs[i + 1].id : 'review';
  }
  /* what this input does: the same engine run on a copy with this figure nudged (up 10%, or 1 point for a rate); read-only */
  window.bkGuideWhat = function (k) {
    var el = document.getElementById('gdw-' + k);
    if (!el) return;
    var s = bkLoad(),
      fl = null;
    sections(s).forEach(function (sc) {
      sc.fields.forEach(function (x) {
        if (x.k === k) fl = x;
      });
    });
    var v = fl ? Number(cur(s, fl)) : NaN;
    if (!fl || fl.t === 'text' || fl.t === 'bool' || !(v > 0)) {
      el.textContent = '';
      return;
    }
    var up = fl.t === 'pct' ? v + 0.01 : v * 1.1,
      run = function (o) {
        return safe(function () {
          return window.bkRunWith(Object.assign({}, st.draft, o), function () {
            var m = bkMonthlyReturns(),
              d = bkDebt();
            return { irr: m.irr, dscr: d.dscr };
          });
        }, null);
      };
    var a = run({}),
      b = run(
        (function () {
          var o = {};
          o[k] = up;
          return o;
        })()
      );
    if (!a || !b || !isFinite(a.irr) || !isFinite(b.irr)) {
      el.textContent = '';
      return;
    }
    var to = fl.t === 'pct' ? (up * 100).toFixed(2) + '%' : fmt(fl, up);
    el.innerHTML =
      'What this does: if it were ' +
      esc(to) +
      ' (' +
      (fl.t === 'pct' ? 'up 1 point' : 'up 10%') +
      '), levered IRR goes from <b>' +
      pc(a.irr, 2) +
      '</b> to <b>' +
      pc(b.irr, 2) +
      '</b>' +
      (isFinite(a.dscr) && isFinite(b.dscr) && Math.abs(a.dscr - b.dscr) > 0.004
        ? " and the loan's DSCR from <b>" + a.dscr.toFixed(2) + 'x</b> to <b>' + b.dscr.toFixed(2) + 'x</b>'
        : '') +
      '. Nothing is changed.';
  };
  window.bkGuideOptHint = function (k, el) {
    var cp = CHOICE_COPY[k],
      h = el && el.closest('.gd-f') && el.closest('.gd-f').querySelector('.gd-mk');
    if (cp && h) h.textContent = cp.opts[el.value] || 'Pick the closest fit; you can change it later.';
  };
  window.bkGuideDepth = function (d) {
    if (d === 'quick') {
      window.bkGuideQuick();
      return;
    }
    st.depth = d;
    memSet('depth', d);
    st.draft = {};
    st.fi = 0;
    if (st.screen === 'quick') st.screen = '';
    show();
  };
  window.bkGuideQ2 = function (d) {
    st.fi = Math.max(0, (st.fi || 0) + d);
    show();
  };
  function depthPicker(inStep) {
    var d = depth();
    return (
      '<div class="gd-depth" role="group" aria-label="Depth">' +
      [
        ['quick', 'Quick', 'nine numbers'],
        ['standard', 'Standard', 'one question at a time'],
        ['full', 'Full', 'every figure at once']
      ]
        .filter(function (x) {
          return !(inStep && x[0] === 'quick');
        })
        .map(function (x) {
          return (
            '<button type="button" class="' +
            (d === x[0] ? 'on' : '') +
            '" onclick="bkGuideDepth(\'' +
            x[0] +
            '\')"><b>' +
            x[1] +
            '</b><span>' +
            x[2] +
            '</span></button>'
          );
        })
        .join('') +
      '</div>'
    );
  }
  window.bkGuideNext = function () {
    var s = bkLoad(),
      secs = sections(s),
      sec = secs.filter(function (x) {
        return x.id === st.step;
      })[0];
    if (!sec) return;
    var bad = errorsOf(sec, s);
    if (bad.length) {
      paintMsgs(sec);
      var first = document.getElementById('gdf-' + bad[0].k);
      if (first && first.focus) first.focus();
      return;
    }
    apply(sec);
    st.step = nextId(secs, sec.id);
    show();
  };
  /* one click confirms everything on the step: my assumptions count as checked, then the step is saved and the next one opens */
  window.bkGuideConfirm = function () {
    var s = bkLoad(),
      sec = sections(s).filter(function (x) {
        return x.id === st.step;
      })[0];
    if (sec) {
      var g = gstate(s);
      sec.fields.forEach(function (fl) {
        if (g.assumed.indexOf(fl.k) >= 0) st.checked[fl.k] = 1;
        st.kept = st.kept || {};
        if (!(fl.k in st.draft)) st.kept[fl.k] = 1;
      });
    }
    window.bkGuideNext();
  };
  window.bkGuideSkip = function () {
    var s = bkLoad(),
      secs = sections(s),
      sec = secs.filter(function (x) {
        return x.id === st.step;
      })[0];
    if (!sec) return;
    var g = gstate(s);
    g.skipped[sec.id] = 1;
    delete g.done[sec.id];
    s._guide = { done: g.done, skipped: g.skipped, from: g.from, assumed: g.assumed, confirmed: g.confirmed };
    bkSave(s);
    st.draft = {};
    st.step = nextId(secs, sec.id);
    show();
  };
  window.bkGuideBack = function () {
    var s = bkLoad(),
      secs = sections(s),
      i =
        st.step === 'review'
          ? secs.length
          : secs.findIndex(function (x) {
              return x.id === st.step;
            });
    st.draft = {};
    st.step = i > 0 ? secs[i - 1].id : secs[0].id;
    show();
  };
  /* open an input's real box from the review: the guide steps aside (with the way back) and the box is highlighted on its own page */
  window.bkGuideField = function (k) {
    document.documentElement.classList.remove('bk-guide');
    backPill();
    if (typeof window.bkInputsGo === 'function') window.bkInputsGo(k);
  };
  window.bkGuideResult = function (sheet) {
    document.documentElement.classList.remove('bk-guide');
    backPill();
    if (typeof window.bkOutputGo === 'function') window.bkOutputGo(sheet);
    else if (typeof showSheet === 'function') showSheet(sheet);
  }; /* an output from the directory, with the way back to the guide */
  window.bkGuideDetail = function (sheet) {
    document.documentElement.classList.remove('bk-guide');
    if (typeof showSheet === 'function') showSheet(sheet);
  };
  /* start the guide on the deal just created (from the new-analysis dialog): no second deal is made */
  window.bkGuideBegin = function () {
    setPref(true);
    st.screen = '';
    st.step = null;
    st.draft = {};
    st.checked = {};
    var s = bkLoad();
    s._guide = { done: {}, skipped: {}, from: null, assumed: [], confirmed: {} };
    bkSave(s);
    show();
    paintToggle();
  };
  window.bkGuideBlank = function (type) {
    st.screen = '';
    st.step = null;
    st.draft = {};
    if (typeof bkCreateNewDeal === 'function')
      bkCreateNewDeal(
        type === 'Development'
          ? { dealType: 'Development', name: '', location: '', closing: '1/1/2027' }
          : { dealType: 'Acquisition', name: '', location: '', closing: '1/1/2027' }
      );
    var s = bkLoad();
    s._guide = { done: {}, skipped: {}, from: null, assumed: [], confirmed: {} };
    if (!String(s.dealId || '').trim() || /^BK-002$/.test(String(s.dealId)))
      s.dealId = 'NEW-' + Date.now().toString(36).toUpperCase();
    bkSave(s);
    show();
  };
  window.bkGuideDoc = function (sheet) {
    window.__bkFromGuide = sheet;
    if (typeof showSheet === 'function') showSheet(sheet);
  }; /* the page opened from the Guide says what happens next (src/183) */
  /* a deal has just been created from a document: mark what came from it and what I assumed, then carry on in the guide */
  window.bkGuideAfterImport = function (label) {
    var s = bkLoad(),
      dev = /develop/i.test(String(s.dealType || '')),
      keys = [];
    sections(s).forEach(function (sec) {
      sec.fields.forEach(function (fl) {
        var v = s[fl.k];
        if (fl.t === 'text' ? String(v || '').trim() : Number(v) > 0) keys.push(fl.k);
      });
    });
    var assumed = dev
      ? [
          'predevMonths',
          'constructionMonths',
          'leaseupMonths',
          'exitCap',
          'holdYears',
          'rentGrowth',
          'opexGrowth',
          'saleCostPct',
          'conLTC',
          'conRate',
          'permRate',
          'permAmort'
        ]
      : [
          'exitCap',
          'holdYears',
          'closingCostsPct',
          'reserves',
          'rentGrowth',
          'opexGrowth',
          'saleCostPct',
          'acqLTV',
          'acqRate',
          'acqAmort',
          'acqOrigFee'
        ];
    assumed = assumed.filter(function (k) {
      return keys.indexOf(k) >= 0 || k === 'reserves';
    });
    keys = keys.filter(function (k) {
      return assumed.indexOf(k) < 0;
    });
    var L = window.__bkOMLast || {},
      pages = label === 'OM' && L.sources ? L.sources : null;
    window.__bkOMLast = null;
    s._guide = {
      done: {},
      skipped: {},
      from: { label: label, keys: keys, pages: pages },
      assumed: assumed,
      confirmed: {}
    };
    bkSave(s);
    st.step = null;
    st.draft = {};
    st.screen = '';
    var asked = window.__bkGuideNext;
    window.__bkGuideNext = false; /* "Guide me step by step" was ticked before choosing a document */
    if (asked) setPref(true);
    if (prefOn()) {
      show();
      paintToggle();
    } else if (typeof showSheet === 'function') showSheet('Home');
  };

  /* ------------------------------------------------------------ chrome: toggle, class, way back */
  function paintToggle() {
    var host = document.querySelector('.pl-searchwrap');
    if (!host) return;
    var b = document.getElementById('pl-guide-toggle');
    if (!b) {
      b = document.createElement('button');
      b.type = 'button';
      b.id = 'pl-guide-toggle';
      b.setAttribute('onclick', 'bkGuideToggle()');
      b.title = 'Step-by-step guide';
      host.insertBefore(b, host.firstChild);
    }
    var on = prefOn();
    b.className = on ? 'on' : '';
    b.innerHTML = '<i></i>Guide';
  }
  function backPill() {
    var p = document.getElementById('bk-guide-back'),
      cs = typeof currentSheet !== 'undefined' ? currentSheet : '';
    if (prefOn() && cs !== 'Guide' && active()) {
      if (!p) {
        p = document.createElement('button');
        p.id = 'bk-guide-back';
        p.type = 'button';
        p.textContent = '◀ Back to the guide';
        p.setAttribute('onclick', 'bkGuideGo(window.bkGuideStep ? bkGuideStep() : null)');
        document.body.appendChild(p);
      }
    } else if (p) p.remove();
  }
  window.bkGuideStep = function () {
    return st.step;
  };
  document.addEventListener(
    'keydown',
    function (e) {
      if (e.key !== 'Enter' || !e.target || !e.target.closest || !e.target.closest('.gd-f') || e.target.type !== 'text')
        return;
      e.preventDefault();
      var all = [].slice.call(document.querySelectorAll('.gd-f input[type=text]')),
        i = all.indexOf(e.target);
      e.target.blur();
      var nx = all[i + 1];
      if (nx) {
        nx.focus();
        nx.select();
      } else {
        var b = document.getElementById('gd-next');
        if (b) b.focus();
      }
    },
    true
  );
  var lastKey = '';
  /* a phone: one question to a screen (the step form stays whole on a wider window) */
  function phoneQ() {
    if ((window.innerWidth > 760 && depth() === 'full') || st.screen || !st.step || st.step === 'review') return;
    /* Standard walks the step one question at a time; Full shows every figure of the step at once (a phone is always one at a time) */ var fs =
      [].slice.call(document.querySelectorAll('#viewport .gd-card > .gd-f'));
    if (fs.length < 2) return;
    var i = Math.min(st.fi || 0, fs.length - 1);
    st.fi = i;
    fs.forEach(function (f, j) {
      f.style.display = j === i ? '' : 'none';
    });
    var bar = document.createElement('div');
    bar.className = 'gd-qbar';
    bar.innerHTML =
      '<span>Question ' +
      (i + 1) +
      ' of ' +
      fs.length +
      '</span><i style="width:' +
      Math.round(((i + 1) / fs.length) * 100) +
      '%"></i>' +
      (i > 0 ? '<button type="button" class="gd-btn link" onclick="bkGuideQ2(-1)">Previous</button>' : '') +
      (i < fs.length - 1 ? '<button type="button" class="gd-btn" onclick="bkGuideQ2(1)">Next question</button>' : '');
    fs[0].parentNode.insertBefore(bar, fs[0]);
    if (i < fs.length - 1) {
      var nb = document.getElementById('gd-next');
      if (nb) nb.style.display = 'none';
    }
  }
  function arrive() {
    var key = (st.screen || '') + '|' + (st.step || '');
    if (key === lastKey) return;
    lastKey = key;
    st.fi = 0;
    var h = document.querySelector('#viewport .gd h1');
    if (!h) return;
    window.scrollTo(0, 0);
    h.setAttribute('tabindex', '-1');
    try {
      h.focus({ preventScroll: true });
    } catch (e) {
      h.focus();
    }
  }
  var prev = window.showSheet;
  window.showSheet = function (sheet) {
    if (sheet === 'Home' && prefOn()) sheet = 'Guide'; /* while the guide is on it is the home page */
    var r = prev.call(this, sheet);
    safe(function () {
      document.documentElement.classList.toggle('bk-guide', sheet === 'Guide' && prefOn());
      backPill();
      paintToggle();
      if (sheet === 'Guide') {
        phoneQ();
        arrive();
        var sec = secOf(sections(bkLoad()), st.step);
        if (sec && document.getElementById('gd-imp'))
          setTimeout(function () {
            impact(sec);
          }, 0);
      } else lastKey = '';
    });
    return r;
  };
  try {
    showSheet = window.showSheet;
  } catch (e) {}
  document.addEventListener('DOMContentLoaded', paintToggle);
  var g0 = function () {
    return render();
  };
  if (typeof window.bkRegisterRenderer === 'function') window.bkRegisterRenderer('Guide', g0);
  else RENDERERS['Guide'] = g0;
  var oc = window.bkImportCreate;
  if (typeof oc === 'function' && !oc.__bkGuide) {
    window.bkImportCreate = function () {
      var r = oc.apply(this, arguments);
      safe(function () {
        window.bkGuideAfterImport('T-12');
      });
      return r;
    };
    window.bkImportCreate.__bkGuide = true;
  }
  safe(paintToggle);
})();
