# Proposal: independent development and covenant references

Status: **for owner review. Nothing is implemented.** No calculation, baseline or test changes. Follows `docs/VALIDATION_NEXT.md` (#359) and the owner decisions of 6 December 2026.

## 0. Decisions taken as given

- Development: the production conventions D1 to D7 are the **baseline**. They are not changed. The references recompute them independently.
- Covenants: validate the **existing annual DSCR and debt yield only**. No LTV, occupancy, liquidity, cure, waiver or default behaviour is introduced. The reference stays extensible.
- Confidence is reported on three separate scales: **calculation**, **logic coverage**, **output**.
- Neither reference may import or reuse production calculations in a way that makes the check circular.

## 1. Independence rules (both references)

1. Each reference is standalone Python. It never reads `src/`, never imports a production helper, and never calls the page to compute anything.
2. Its only inputs are the **deal inputs** (the JSON the runner writes before the engine runs). The engine's answers are read afterwards, for comparison only.
3. Pure maths is written fresh in the reference: payment, XIRR, and the normal curve from `math.erf` (the exact function, not the engine's approximation).
4. Existing audit references may be reused only where they are themselves independent of production and already mutation-tested: `model.py` (operating statement, XIRR), `debt_ref.py` (loan schedule), `rentroll_ref.py` (year-1 statement). Where one of them cannot cover a development deal, the figure is declared **taken from the engine**, listed in the report under "not independent", and checked separately.
5. Each reference ends with a report of what it did not cover.

## 2. Findings are classified, not just counted

Every difference the references report is placed in one class before anyone is asked to decide anything:

| Class | Meaning | Action |
|---|---|---|
| **E: implementation or arithmetic error** | The engine does not do what its own documented rule says (off-by-one, wrong sign, wrong month, dropped term) | Reported to the owner; fix only on approval |
| **M: methodology assumption** | The engine does what it says, but the rule is a modelling choice (D1 to D7) | Recorded as a stated assumption; no change |
| **T: tolerance** | A difference explained by a known numerical approximation, with a derived bound | Allowed only up to that bound; anything larger is class E |

The reference implements the **production rule as written** (D1 to D7), so a difference means the code departs from its own rule, not that the rule is disliked. Where an assumption merits a separate decision it is listed in section 5, never silently "fixed".

## 3. Development reference: `development_ref.py`

### 3.1 What it recomputes, from deal inputs only

| Area | Rule recomputed | Production convention covered |
|---|---|---|
| Cost curves | Straight line and S-curve shares per month for each line; S-curve = increments of a normal distribution centred on the window, spread = window / steepness, truncated and rescaled to sum to 1 | D1 |
| Soft-cost timing | 28% pre-development, 62% construction (90% with no pre-development), 10% lease-up; 10% lands in the closing month with no lease-up | D2 |
| Cost beyond the sale | Funded no later than the sale month | D3 |
| Lease-up | Occupancy path (straight line from the pre-leased share), fixed costs at full rate, revenue and management fee scaling with occupancy, deficit = shortfall after reserves from certificate of occupancy to stabilization | D4 |
| Interest estimate | 70% of months to stabilization (minimum 3) x utilization x rate | D5 |
| Forward NOI | Next twelve months of the operating curve, grown by operating year | D6 |
| Interest treatment | Capitalized through stabilization, paid currently afterward | D7 |
| Budget | Land, fees, pre-development, hard (per-SF or line items with own start, length and curve), contingency, soft, FF&E | already in `su_dev_ref.py`, re-derived here |
| Facility and funding | Commitment sizing, equity-first target, month-by-month draws, capitalized interest, reserves | already in `su_dev_ref.py`, re-derived here from the reference's own monthly costs rather than the engine's |
| Takeout and sale | Permanent loan from the reference's own forward NOI and facility balance, sale proceeds, payoff | extends `takeout_ref.py`, which today takes both from the engine |
| Returns | Monthly equity cash flow, XIRR, multiple, contributions, distributions | new for development |

### 3.2 The two limits of the existing references that this closes

`su_dev_ref.py` and `takeout_ref.py` take the monthly cost schedule, lease-up deficit, forward NOI and facility balance from the engine. The new reference computes all four itself, so the funding and takeout checks stop depending on engine inputs.

### 3.3 Handling the S-curve approximation (class T)

The engine uses a rational approximation of the normal CDF (Abramowitz and Stegun style, published absolute error about 1.5e-7). The reference uses `math.erf`.

- Property check, independent of the engine's code path: sample the engine's function across the range and confirm its error against `math.erf` stays within 1.5e-7.
- Comparison tolerance for S-curve shares: **5e-7 absolute**, derived from that bound (two CDF evaluations per share plus rescaling), not tuned. Everything downstream is compared at 1e-9 relative **after** the reference is also run once with the engine's approximation, to separate the approximation from real errors. A difference above the bound is class E.
- The report states the largest observed share difference and the largest dollar effect, so the owner can see what the approximation costs.

### 3.4 Test coverage (about 130 development deals)

- **Named (about 50):** construction 12, 18, 24, 36 months; pre-development 0 to 12; lease-up 0 (none), 3, 12, 24; pre-leased 0%, 25%, 60%; straight and S-curves at steepness 1, 3, 5, 7, 9; per-SF budget and line-item budget with mixed curves and offsets; soft cost with and without line items; the three 28/62/10 cases; cost scheduled beyond the sale; sale before stabilization; sale before the takeout; no takeout; commitment bound by LTC, LTV and a fixed amount; equity-first on and off; interest beyond the ceiling; reserves funded; mixed unit types.
- **Random (about 80):** seeded generator over all of the above.
- **Checks per deal (about 1,500):** each month's cost by class, cumulative cost, occupancy and deficit, facility balance, capitalized and current interest, equity contributions, forward NOI, permanent loan, sale proceeds, monthly equity cash flow, XIRR, multiple, and the rows shown on the Development, Draws, Sources & Uses and Returns pages.

### 3.5 Mutation tests (acceptance standard, at least 16)

Each is a deliberate error in a copy of the built page; all must be caught: S-curve sign and steepness, rescale dropped, curve start offset, 28/62/10 changed, 10% moved off the closing month, beyond-sale rule removed, lease-up first month, management fee not scaling, deficit including reserves, interest window 70% to 60%, minimum 3 months removed, capitalization past stabilization, forward NOI growth index, forward NOI reserve basis, pre-development carry dropped, FF&E per unit dropped.

### 3.6 Suspected findings already visible (not yet confirmed by a reference)

Reading `bkDevForwardNOI`: the operating year is `ceil((month - stab + 1) / 12)`, which puts months 1 to 11 after stabilization in year 1 and month 12 in year 2. If the documented rule is "twelve months at year-1 growth", this is a **class E** off-by-one worth about one-twelfth of one year of NOI growth. If the workbook (`d_FwdNOI`) does the same, it is **class M**. The reference will report it either way; I will not change it.

Also noted for the classification step (class M, no change): the lease-up path starts at the pre-leased share in month one, rather than one step in.

## 4. Covenant reference: `covenant_ref.py`

### 4.1 Scope (existing behaviour only)

- Lender DSCR against the minimum (`acqDSCR`, or the permanent minimum on a development deal), debt yield against the minimum debt yield. Blank debt-yield minimum means **no covenant** and the test reads "Not tested".
- Two tests that exist today and are both validated:
  - **Annual** (acquisition: year NOI over year payments and year-end balance; development: permanent loan only, takeout year on payment months only, debt yield annualized).
  - **Monthly trailing twelve** with its states (acquisition: PRE-STAB, RAMP, REPAID, PASS, WATCH; development: PRE-TAKEOUT, RAMP, REPAID, PASS, WATCH), covenant period rules and the minimums observed.
- The inherited 8% debt-yield default (labelled, applied until confirmed or cleared).
- Lender NOI on the deal's basis (before or after reserves).

### 4.2 Extensible structure

Covenants are **data rows**, not code paths: name, numerator, denominator, direction, measurement point, tolerance, blank-means-none rule. DSCR and debt yield are the first two rows. A future covenant is a new row plus its numerator and denominator definitions. The reference lists LTV, occupancy and liquidity as "not implemented in the engine, not tested", with no behaviour defined for them.

### 4.3 Independent inputs

NOI from `model.py` / `rentroll_ref.py` (acquisition) and the new development reference (development); loan schedule and balances from `debt_ref.py` and the development reference. Nothing is read from `bkAnnualCF`, `bkDebt`, `bkLenderNoi` or `bkDevDebtView`.

### 4.4 Test coverage (about 90 deals)

Acquisition: fully amortizing, interest-only, balloon, floating rate; sized exactly at the covenant, just inside and just outside; debt yield blank, set, and the saved 8%; NOI before and after reserves; short and long holds. Development: takeout at stabilization, no takeout, sale before takeout, takeout year partial. About 600 checks per deal covering every annual cell, every monthly row, the status chips and the sidebar summary.

### 4.5 Mutation tests (at least 12)

Tolerance changed, test direction flipped, wrong year-end balance, balance taken before payment, NOI basis swapped, blank treated as zero covenant, 8% default ignored, T12 window length, RAMP rule, covenant period rule, development takeout year not partial, debt yield not annualized.

## 5. The Covenant Monitor discrepancy

I could not find a record of a specific discrepancy in the docs or in this session's history, so I want to confirm which one you mean. What I did establish:

**Measured:** on acquisition deals (amortizing, interest-only, balloon, with and without a debt-yield minimum), the annual test at Year n and the monthly trailing-twelve test at month 12n agree to the dollar for NOI, debt service, balance, DSCR and debt yield (five configurations, five years each).

**By design, the two tests can still differ**, and the page says so:
1. **Tolerance.** The annual test passes a ratio within 0.0001 of the minimum; the monthly test is strict. A loan sized exactly to the covenant can read PASS annually and WATCH monthly if rounding lands just under. The reference will test deals sized at the boundary.
2. **Development takeout year.** Annual uses payment months only and annualizes the debt-yield NOI; monthly uses a full trailing twelve and shows RAMP until twelve payments exist.
3. **Debt-yield blank.** Annual reads "Not tested"; the monthly test treats blank as zero and never flags.
4. **Sizing equals covenant.** The DSCR minimum also sizes the loan, so at close the DSCR test is satisfied by construction (the page notes this).

If you meant a different discrepancy (for example one between the Covenant Monitor and the Debt page, or in a particular deal), tell me which and I will make it a named test case.

## 6. Confidence ratings before and after (three separate scales)

| Area | Calculation | Logic coverage | Output |
|---|---|---|---|
| Development cost schedule, lease-up, interest, forward NOI | 6 now; 9 target | 6 now; 8 target | 6 now; 8 target |
| Development facility, takeout, returns | 7 now; 9 target | 7 now; 8 target | 6 now; 8 target |
| Covenants (DSCR and debt yield) | 3 now; 9 target | 2 now; 8 target | 2 now; 8 target |
| Covenants not built (LTV and others) | not applicable | not built | not applicable |

Targets are reached only after the mutation tests catch every planted error. The reports will state the reached rating and what remains.

## 7. Delivery

One pull request per reference, in this order, each merged only on your approval:

1. `covenant_ref.py` (smaller, self-contained; also resolves the discrepancy question).
2. `development_ref.py`, in two stages if you prefer: stage A the cost curves, lease-up, interest and forward NOI; stage B funding, takeout and returns using stage A's outputs.

Each PR: reference, runner, new `run_all.sh` section, `ENGINE_VALIDATION.md` update, mutation results, a findings table with classes E, M and T. **No engine code is touched.** Any class E finding becomes a separate fix PR with your approval.

## 8. Decisions needed

1. Approve the independence rules (section 1), in particular reusing `model.py`, `debt_ref.py` and `rentroll_ref.py` as independent references.
2. Approve the finding classes E, M and T, and the derived S-curve tolerance of 5e-7.
3. Which Covenant Monitor discrepancy did you mean (section 5)?
4. Delivery order and whether development is split into stages A and B.
