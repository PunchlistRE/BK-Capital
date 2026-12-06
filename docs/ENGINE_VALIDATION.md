# Engine validation inventory

Milestone 7 of the owner's order of work (ROADMAP.md): comprehensive engine validation, and transaction-type coverage with unsupported structures flagged explicitly.

This document is the first step. It records, for every material output, **how it is verified today** and **where the gaps are**. It changes no calculation, no test and no baseline. Closing a gap is its own change, with its own pull request.

Status: draft of 5 December 2026. Levels come from reading each reference model and each test's header and checks. A row marked *(confirm)* has been classified from its header only and has not been read through.

## Evidence levels

| Level | Meaning |
|---|---|
| **A** | An independent reference model, written outside the app from the documented rules (not from the app's code), compared figure by figure. |
| **B** | An independent re-computation inside the test: a replay from first principles, an identity (NPV = 0 at the IRR, sources = uses), a brute-force scan or a hand-computed value. Not a separate model of the engine. |
| **C** | Reconciliation or regression only: one output is tied to another that the same engine produced, or to a stored value. Catches inconsistency and drift, not a wrong formula. |
| **D** | No check of the numbers found (flag-only or presentation). |

## Inventory

| # | Engine / output | Level | Independent reference | Tests | Gap |
|---|---|---|---|---|---|
| 1 | Acquisition monthly engine (flat average rent, fixed-rate amortizing debt) | A | `model.py` | `conventions` (every convention setting), deal book and T-12 tie-outs, golden results (`suite_test.py`) | `model.py`'s stated scope is that deal shape only; every other structure below is outside it |
| 2 | Development path (budget, draws, lease-up, takeout, returns) | A for the cost schedule (Stage A); B for the rest | `devA_ref.py` (126 seeded deals, 88,700 checks, no differences; Stage A: budget totals and cost ladders, draw curves, the 28 / 62 / 10 soft-cost split, cost beyond the sale, lease-up deficit, interest estimate, forward NOI); `dev_audit.py` (identities from first principles) | `dev_audit`, `dev_cashflow`, `budget`, `residual_curve` | Stage A covers the cost schedule with exact `math.erf` (the engine's approximation is checked against a derived bound, and a paired run holds everything downstream to 1e-9). Not covered until Stage B: the facility balances and draws, takeout and returns rebuilt from the reference's own schedule; unit-level lease-up, Gantt-linked line items and the contingency register. Owner-accepted conventions (class M): forward NOI uses the monthly cash flow's operating-year boundary (the original Excel convention remains unverified: the workbook is not in the repository). Hold and disposition on a development deal (see 16) |
| 3 | Depreciation, cost segregation, bonus, after-tax chain | A | `macrs_ref.py`, IRS Pub. 946 tables | `macrs_tables`, tax tests in the deal book | Sale tax treatments the model does not support are flagged only (1031) |
| 4 | Loan sizing (LTV, DSCR, debt yield) | A | `sizing_ref.py` | `loan_sizing`, `noi_basis` | None found |
| 5 | Refinance and recapitalisation | A | `refi_ref.py`, `refi2_ref.py`, `maturity_ref.py` (refinance at maturity, balloon equity, six prepayment premium types; 94 deals), `takeout_ref.py` (development takeout; 58 deals, 17,800 checks) | `refinance` | Refinance-and-hold is stated as unsupported in the ROADMAP |
| 6 | Credit layer: debt capacity, cushions, IC gate | A | `credit_ref.py` (drives `model.py`) | deal book | Inherits 1 |
| 7 | Property valuation (in-place, normalized, stabilized, comparables) | A | `val_ref.py` | `valuation` | None found |
| 8 | Business valuation and underwriting | A | `biz_ref.py` (tied to the source workbook) | `business_analysis` | None found |
| 9 | Probability-weighted returns | A | `risk_ref.py` (re-runs `model.py` per draw) | section 20 | Inherits 1 |
| 10 | Portfolio IRR | A | independent XIRR in Python | `portfolio_irr` | None found |
| 11 | Portfolio analysis and comparison (sums, states) | C | none | `portfolio_analysis`, `portfolio_compare` | Totals tie to the per-deal engine only |
| 12 | Investor waterfall (hurdle tiers, promote, catch-up) | A | `waterfall_ref.py` (115 seeded partnerships, 80,800 checks, no differences) | `wfcheck`, `waterfall_hurdle_report`, `waterfall_summary` | Reference covers IRR, multiple and combined hurdles, LP and legacy deal basis, catch-up, LP-only pref, capital calls, refinance and separate sale promotes, every tier and both XIRRs. Not covered: more than two partners, preferred equity (row 17). Observation: the multiple, combined and separate-promote bases always test on LP cash flows, whatever the hurdle convention |
| 13 | Valuation functions (PV, NPV, FV, break-even rate, maximum supportable price) | B | none | `valuation_engine` (hand-computed values, NPV = 0 at the IRR, brute-force price scan), `present_value`, `prebid`, `investment_target` | Adequate for the pure functions; the deal-level inputs are the engine's own |
| 14 | Commercial lease engine (rollover, recoveries, free rent, TI and commissions, CPI, stops, caps) | A | `lease_ref.py` (70 seeded tenant schedules, 282 tenants, 206,000 checks, no differences) | `lease`, `lease_fix`, `lease_terms`, `lease_audit` (tenant blocks tie to the engine's monthly series; leasing costs tie to the Cash Flow Report) | Reference covers rollover branches, steps and CPI with caps, free rent, TI and commissions, every recovery type, caps, base year, stops, gross-up and vacancy. Not covered: development-deal lease clock, blank-market defaults, percentage rent (not modeled) |
| 15 | Debt structure: floating rate, SOFR-based, interest-only periods, covenants, prepayment lockout (flag-only) | A for schedule, sizing and the existing covenant tests | `debt_ref.py` (93 structures, 46,000 checks, no differences); `covenant_ref.py` (64 deals, 53,500 checks, 16 mutations caught) | `debt_structure`, `debt_refinements`, `debt_lockout`, `covenant_blank` | Reference covers rate structures, resets, floors and caps, repayment styles, day count, extensions, fees and loan sizing. Refinance at maturity and prepayment premiums are covered by `maturity_ref.py` (94 deals, 63,600 checks, no differences). Covenants (annual and monthly DSCR and debt yield, existing behaviour only) are covered by `covenant_ref.py`; seven findings (three implementation errors, one labelling, one inconsistent rule, two legitimate differences) are recorded in `docs/COVENANT_FINDINGS.md`; the owner-approved corrections are applied and verified (54,440 checks; `covenant_fix_test.js`, 161 output assertions). Not covered: LTV, occupancy, liquidity, cure, waiver and default covenants (not built); Budget vs Actual's covenant on entered actuals |
| 16 | Hold and disposition (sell today vs hold) | A for acquisition deals | `hold_ref.py` (90 seeded deals, 11,000 checks, no differences; imports `rentroll_ref.py` for the year-1 statement) | `hold_analysis` | Reference covers the sell-year table, existing-loan balance and balloon at maturity (amortization 0 to 30 years, blank or odd maturity formats), tax on sale (recapture and capital gains), IRR, break-even exit cap, the sensitivity grid and the engine's checks. Not covered: development deals, ground-up hold, exits beyond the debt term with a refinance. Observation: the hold exit is priced on NOI before reserves, the acquisition engine defaults to after reserves (owner decision)|
| 17 | Mezzanine and preferred equity through cash flow and waterfall | A for sizing, the mezzanine schedule, the preferred ledger and the common equity's cash flow and returns | `pref_ref.py` (104 seeded deals, 56,600 checks, no differences) | `pref_equity_reconcile` (reads only), `capital_measures` | Reference covers sizing by amount, combined LTV or share of the need; mezzanine current pay, PIK, term inside the hold and payoff; the preferred ledger under every combination of shortfall treatment (accrue, compound, call) and redemption (proceeds, guarantee, contribution), minimum multiple and unconfirmed defaults; the common equity's monthly cash flow, XIRR, multiple and contributions; the ledger table on the page. The cash before the stack is the same deal run with the stack off. Not covered: development deals (the stack is acquisition-only), the waterfall splits of the common equity (see 12), refinance at maturity with a stack |
| 18 | Sources and uses, funding ledger, contributed equity | A for closing sources and uses and the construction facility; B for the rest | `su_ref.py` (86 acquisition deals, 8,000 checks) and `su_dev_ref.py` (57 development deals, 49,000 checks), no differences; `funding_scenarios` (180 configurations of identities) kept | `tie`, `sources_uses`, `funding_scenarios` | Acquisition reference covers senior sizing (LTV on price, value or the lesser; LTC; DSCR amortizing and interest only; debt yield; lender NOI basis), fees, mezzanine, preferred equity, rate cap, closing equity, every table on the page, per-unit and per-SF, and contributed equity against `model.py`. Development reference covers the budget totals (per-SF mode), commitment sizing, fees, equity-first target, the month-by-month funding loop, capitalized interest, interest beyond the limit, initial reserves and the page. Not covered: the draw curves and lease-up deficit (taken from the engine as given), post-closing capital calls on deals `model.py` cannot model, the takeout and refinance, per-partner splits. Observations (owner decisions): debt off still sizes a mezzanine loan; the facility's LTV test uses Year-1 NOI while the takeout's stabilized value uses NOI at stabilization; per-SF figures under $100 are rounded twice on the page |
| 19 | Deal optimizer and financing comparison | A for levers, solves, hurdle chips and page figures; C for financing alternatives and combinations | `optimizer_ref.py` (16 deals, 1,750 checks, no differences; measures re-derived from `model.py`) | `optimizer`, `fincompare` | Reference covers baseline, the lever definitions (price, rent, opex, hold, exit cap), the three solves against the IRR target, hurdle chips and the figures shown on the page. Not covered: financing alternatives, mezzanine and preferred equity variants, combinations and winners ranking, development deals. Skipped on purpose: IRR, multiple and chips where the hold exceeds the loan term (balloon inside the hold). Observations: NPV uses 365.25-day years while the IRR uses 365; the page garbled a negative NPV (display fix in this PR, no calculation change); `optimizer_test.js` has one failing check on main and is not wired into the audit |
| 20 | Scenario comparisons (what changed) | C | none | `scenarios` | By design: reconciles to the engine, adds no number |
| 21 | Rent-roll revenue, growth curves, miscellaneous income, dated capital items | A | `rentroll_ref.py` (80 seeded deals, 133,000 checks, no differences) | `editor_engine`, `import_rr`, `inflation`, `units` | Reference covers the year-1 statement and every monthly line, growth curves, other-income lines, concessions, rollover with TI and LC, renovation program, capital items, sale and unlevered return. Not covered: lease model (row 14), development deals |
| 22 | Investor summary and PDF figures, sensitivity grid | C | none | `summary`, `sensitivity_grid`, `zero_values`, `print_*` | Figures are checked against the engine, not recomputed |

Reconciliation across the whole chain (source, assumptions, property cash flow, debt, taxes, waterfall, returns, reports) is covered by `reconcile` at level C: every hand-off ties to the cent, which proves consistency, not correctness.

## Transaction-type coverage

| Type | Status |
|---|---|
| Acquisition (stabilized and value-add) | Supported; level A for the fixed-rate average-rent case, see 1 and 21 for the rest |
| Ground-up development | Supported; level A |
| Refinance and recapitalisation | Supported; level A |
| Property valuation, business valuation | Supported; level A |
| Hold and disposition, deal optimizer | Supported; level A for acquisition deals, C for financing alternatives |
| Portfolio | Supported; level C |
| 1031 exchange | Not supported. Informational Model Check flags possible applicability, never approximates (#347) |
| Ground lease, leasehold | Not supported. Informational Model Check (#347) |
| Master lease, sale-leaseback, income support | Not supported. Informational Model Check (#348) |
| Fixed loan sizing, reserve and contingency tracking, a 50% catch-up rate, LP-only preferred return | Stated as unsupported in the ROADMAP until built *(confirm each is still true)* |

Unconventional but legitimate structures must stay modelable: the Guide explains the methodology and requires confirmation. That rule applies to every gap below.

## Proposed order for closing gaps

Each is one change with its own pull request. In each, the reference model is written first, from the documented rules, then compared to the engine. A difference is a **finding reported to the owner**, not a test to loosen and not a number to change without approval.

1. **Debt structure** (15) *(done: `debt_ref.py`, and refinance at maturity and prepayment premiums in `maturity_ref.py`; covenants remain)*: floating and SOFR-reset schedules, interest-only periods, covenant tests. Highest dollar exposure, and the only large area where `model.py` has no say. Extend or add `debt_ref.py`.
2. **Investor waterfall** (12) *(done: `waterfall_ref.py`; preferred equity done in `pref_ref.py`)*: a full independent model (`waterfall_ref.py`): tiers, promote, catch-up, multiple partners, preferred equity (17) in the same pass.
3. **Commercial lease engine** (14) *(done: `lease_ref.py`)*: for rollover branches, recoveries, CPI, stops and caps, free rent, TI and commissions.
4. **Rent-roll revenue** (21) *(done: `rentroll_ref.py`)*: extend `model.py` beyond the average-rent case.
5. **Hold and disposition** (16) and the optimizer (19) *(done: `hold_ref.py`, `optimizer_ref.py`; financing alternatives and combinations remain)*: re-derive from the validated pieces.
6. **Sources and uses** (18) *(done: `su_ref.py`, `su_dev_ref.py`; the takeout in `takeout_ref.py`; capital calls remain)*: replace identities with an expected-value model for each funding configuration.

After each, the matrix above is updated and the regression test for any defect found is added with it.

## Method rules

- Never weaken or delete a test. Update a stale expectation with the reason written in.
- No calculation changes to fit a labelling; preserve the existing methodology.
- No baseline (golden) change without the owner's approval.
- The reference is written from the documented rule or the source workbook, never from the app's code, and it lives in `audit/` beside the others.
