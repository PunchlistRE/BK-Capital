# Proposal: independent development and covenant references

Status: **approved with conditions on 6 December 2026 (section 9). Nothing is implemented yet.** No calculation, baseline or test changes. Follows `docs/VALIDATION_NEXT.md` (#359) and the owner decisions of 6 December 2026.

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
6. **Provenance of every reused reference is recorded** in the reference's report (condition set by the owner). Reuse is allowed only for calculations that are themselves independent of the production engine.

| Reused file | Written | Built from | Imports | Independent of production? | Limits that matter here |
|---|---|---|---|---|---|
| `audit/model.py` | before the validation milestone; last changed 27 Nov 2026 (refinance NOI basis) | documented conventions, "rather than the app's code" | `math`, `calendar`, `datetime` only | Yes. Mutation-tested through `conventions_test.py` | Flat average-rent acquisition deals only; development is out of scope, so it supplies pure helpers (XIRR, statement arithmetic) only |
| `audit/debt_ref.py` | 5 Dec 2026 | rules documented in `src/047`'s header and the debt page; given loan terms and lender-test inputs, "nothing the engine computed about the schedule" | `json`, `math`, `sys` | Yes. 93 structures, 46,000 checks, mutation-tested | Takes the lender NOI, value and basis as inputs |
| `audit/rentroll_ref.py` | 5 Dec 2026 (#354) | documented rules (`src/021`, `022`, `024`, `029`) and the inputs | `json`, `math`, `sys`, `datetime` | Yes. 133,000 checks, mutation-tested | Rent-roll acquisition deals; development deals not covered |

Two cautions recorded now: (a) none of these three reproduces a development deal's operating curve, so for development the stabilized operating inputs are rebuilt inside `development_ref.py` from the deal inputs; where that is not possible they are declared engine-supplied and checked separately; (b) a reused reference whose own checks start to depend on a production figure (for example a lender NOI read from the page) is treated as engine-supplied for that figure, and reported as such.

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

### 3.3 The S-curve approximation: derivation, and what it does not excuse (class T)

**The engine's function.** `bkErf` is a five-term rational approximation of the error function (Abramowitz and Stegun 7.1.26: `erf(x) ~ 1 - (a1 t + ... + a5 t^5) e^(-x^2)`, `t = 1/(1+p x)`, applied by odd symmetry). Published bound for x >= 0: |erf error| <= 1.5e-7. The normal CDF is `Phi(z) = (1 + erf(z/sqrt 2)) / 2`, so **|Phi error| <= delta = 7.5e-8**.

**Input domain.** For a line with window length `L` and steepness `d`, `sigma = L/d`, and the argument of every CDF evaluation is `z_k = (k - L/2)/sigma = d (k - L/2)/L`. Hence `|z| <= d/2`: at most 0.5 for d = 1 and 4.5 for d = 9, regardless of `L`. The domain is bounded and the 1.5e-7 bound holds across it.

**Propagation into one share.** `share_k = (Phi(z_k) - Phi(z_{k-1})) / den`, `den = 1 - 2 Phi(-d/2)`.
- Numerator error <= 2 delta = 1.5e-7. Denominator error <= 2 delta = 1.5e-7.
- `den` is 0.383 at d = 1, 0.683 at d = 2, 0.866 at d = 3, 0.988 at d = 5 and about 1 at d >= 7.
- Share error <= (2 delta + share x 2 delta) / den = **1.5e-7 (1 + share) / den**.
- Worst realistic case (d = 1, share <= 0.2): 4.7e-7. For d >= 3 the bound is under 2.1e-7. Only a window of a few months at d = 1, where one share is large, can exceed 5e-7 (up to 7.8e-7 at share = 1).
- **Consequence:** the provisional 5e-7 is adequate for the shapes in use but is not a universal constant. The reference therefore uses the **per-line bound `1.5e-7 (1 + share) / den`**, computed from the line's own `L` and `d`, with 5e-7 as the reported summary figure.

**Cumulative and dollar effect.** Cumulative share through month k is `(Phi(z_k) - Phi(z_0)) / den`: the sum telescopes, so errors do not accumulate over months; the cumulative bound equals the single-share bound. The dollar effect of a line is its total x the share bound.

**What the tolerance does not excuse.** The reference is run in **two modes**:
1. *Exact:* `math.erf`. The cost schedule is compared with the engine's within the derived bound above. Nothing else is given a tolerance for the approximation.
2. *Paired:* the reference is fed the engine's own shares for that run and everything downstream (cumulative cost, facility draws, interest, balances, forward NOI, equity flows, XIRR, multiple, page figures) is compared at the ordinary 1e-9 relative tolerance. So the approximation cannot hide a downstream error, and a downstream difference is never classed T.

The report prints, per deal: largest share difference against its bound, largest dollar effect, and the downstream differences found in paired mode (expected: none). Property test: sample the engine's function across `[-6.4, 6.4]` and confirm its error stays within 1.5e-7.

### 3.4 Test coverage (about 130 development deals)

- **Named (about 50):** construction 12, 18, 24, 36 months; pre-development 0 to 12; lease-up 0 (none), 3, 12, 24; pre-leased 0%, 25%, 60%; straight and S-curves at steepness 1, 3, 5, 7, 9; per-SF budget and line-item budget with mixed curves and offsets; soft cost with and without line items; the three 28/62/10 cases; cost scheduled beyond the sale; sale before stabilization; sale before the takeout; no takeout; commitment bound by LTC, LTV and a fixed amount; equity-first on and off; interest beyond the ceiling; reserves funded; mixed unit types.
- **Random (about 80):** seeded generator over all of the above.
- **Checks per deal (about 1,500):** each month's cost by class, cumulative cost, occupancy and deficit, facility balance, capitalized and current interest, equity contributions, forward NOI, permanent loan, sale proceeds, monthly equity cash flow, XIRR, multiple, and the rows shown on the Development, Draws, Sources & Uses and Returns pages.

### 3.5 Mutation tests (acceptance standard, at least 16)

Each is a deliberate error in a copy of the built page; all must be caught: S-curve sign and steepness, rescale dropped, curve start offset, 28/62/10 changed, 10% moved off the closing month, beyond-sale rule removed, lease-up first month, management fee not scaling, deficit including reserves, interest window 70% to 60%, minimum 3 months removed, capitalization past stabilization, forward NOI growth index, forward NOI reserve basis, pre-development carry dropped, FF&E per unit dropped.

### 3.6 Forward NOI timing: an investigation, not a verdict

**Observed in the code.** `bkDevForwardNOI` sums months `stab + 1` to `stab + 12`, with operating year `ceil((month - stab + 1) / 12)`. That puts months 1 to 11 after stabilization in year 1 and month 12 in year 2 (growth `(1 + g)` on one month in twelve).

**The owner's questions, and how each is answered.** Is it (a) a genuine off-by-one, (b) an intentional convention, or (c) a difference only in reporting periods? I will not assume (a). Steps, in order:
1. **Establish the intended convention** from the sources that exist: the code comment citing Excel `d_FwdNOI`, the workbook's own formula if it is available in the repository, the documentation of the takeout, and how the acquisition engine treats the year after stabilization. Report what each says, including where they disagree or are silent.
2. **Define the candidate conventions explicitly:** (i) twelve months all at year-1 growth (`ceil((month - stab) / 12)`); (ii) the engine's as-written split 11 / 1; (iii) growth applied monthly (`(1 + g)^((month - stab)/12)`); (iv) the stabilization month counted as month 1 of year 1.
3. **Compute the expected result independently** under each in `development_ref.py` (no engine code), and compare with the engine.
4. **Quantify the impact** across at least eight development scenarios (growth 0%, 2%, 3%, 5%; NOI small and large; stabilization month 18, 30, 42; with and without a takeout): forward NOI in dollars and percent, the permanent loan size where DSCR or debt yield binds, takeout proceeds or shortfall, equity required, XIRR and multiple. Where the permanent loan is sized by LTV on forward NOI / cap, or by DSCR on forward NOI, the effect on the loan, and through it on returns, is shown separately from the effect on the displayed NOI.
5. **Classify:** E (departs from the documented intent), M (a stated or workbook convention), or "reporting only" (a figure that does not feed any sizing or return). The result is a table, with the dollar and return impact, for the owner's decision.

**No change will be made** to this or any other rule without approval. Also recorded as class M with no change: the lease-up path starts at the pre-leased share in month one.

## 4. Covenant reference: `covenant_ref.py`

### 4.1 Scope (existing behaviour only)

- Lender DSCR against the minimum (`acqDSCR`, or the permanent minimum on a development deal), debt yield against the minimum debt yield. Blank debt-yield minimum means **no covenant** and the test reads "Not tested".
- Two tests that exist today and are both validated:
  - **Annual** (acquisition: year NOI over year payments and year-end balance; development: permanent loan only, takeout year on payment months only, debt yield annualized).
  - **Monthly trailing twelve** with its states (acquisition: PRE-STAB, RAMP, REPAID, PASS, WATCH; development: PRE-TAKEOUT, RAMP, REPAID, PASS, WATCH), covenant period rules and the minimums observed.
- The inherited 8% debt-yield default (labelled, applied until confirmed or cleared).
- Lender NOI on the deal's basis (before or after reserves).

### 4.1a What the covenant reference reports (no preconceived finding)

The earlier suspected figures (1.229x, 16 WATCH months) are **withdrawn as evidence**: their origin cannot be substantiated and they are not to be chased. Instead, for every deal the reference independently reports, and the report prints in one table:

1. **Minimum DSCR** (annual, and monthly trailing twelve inside the covenant period).
2. **Number of WATCH periods** (the engine's monthly state).
3. **Number of BREACH periods.** The engine has no state of that name; the reference reports the annual test's FAIL years as breaches and the monthly WATCH months separately, and says so.
4. **Annual versus monthly results** side by side at each year end (ratio, pass or fail, state).
5. **Any difference between the Covenant Monitor and the other places the same figures appear** (the Debt page, the Returns and summary pages, and the audit's own covenant tests). "QA outputs" is taken to mean those other outputs; tell me if a separate QA artifact is meant.

The discrepancies that exist are whatever this table shows.

### 4.2 Extensible structure

Covenants are **data rows**, not code paths: name, numerator, denominator, direction, measurement point, tolerance, blank-means-none rule. DSCR and debt yield are the first two rows. A future covenant is a new row plus its numerator and denominator definitions. The reference lists LTV, occupancy and liquidity as "not implemented in the engine, not tested", with no behaviour defined for them.

### 4.3 Independent inputs

NOI from `model.py` / `rentroll_ref.py` (acquisition) and the new development reference (development); loan schedule and balances from `debt_ref.py` and the development reference. Nothing is read from `bkAnnualCF`, `bkDebt`, `bkLenderNoi` or `bkDevDebtView`.

### 4.4 Test coverage (about 90 deals)

Acquisition: fully amortizing, interest-only, balloon, floating rate; sized exactly at the covenant, just inside and just outside; debt yield blank, set, and the saved 8%; NOI before and after reserves; short and long holds. Development: takeout at stabilization, no takeout, sale before takeout, takeout year partial. About 600 checks per deal covering every annual cell, every monthly row, the status chips and the sidebar summary.

### 4.5 Mutation tests (at least 12)

Tolerance changed, test direction flipped, wrong year-end balance, balance taken before payment, NOI basis swapped, blank treated as zero covenant, 8% default ignored, T12 window length, RAMP rule, covenant period rule, development takeout year not partial, debt yield not annualized.

## 5. The Covenant Monitor discrepancy

The figures quoted earlier (1.229x minimum DSCR, 16 WATCH months, zero WATCH months in a QA narrative) have no substantiated source and are not treated as a finding. The covenant reference answers the question from first principles (section 4.1a). The only measurement made so far: on five acquisition configurations the annual test at year n and the monthly test at month 12n agree to the dollar. The by-design differences listed in the page's own note (annual tolerance of 0.0001 against a strict monthly test; the development takeout year; blank debt yield; DSCR satisfied by construction at close) are test cases, not conclusions.

## 6. Confidence ratings before and after (three separate scales)

| Area | Calculation | Logic coverage | Output |
|---|---|---|---|
| Development cost schedule, lease-up, interest, forward NOI | 6 now; 9 target | 6 now; 8 target | 6 now; 8 target |
| Development facility, takeout, returns | 7 now; 9 target | 7 now; 8 target | 6 now; 8 target |
| Covenants (DSCR and debt yield) | 3 now; 9 target | 2 now; 8 target | 2 now; 8 target |
| Covenants not built (LTV and others) | not applicable | not built | not applicable |

Targets are reached only after the mutation tests catch every planted error. The reports will state the reached rating and what remains.

## 7. Delivery (order set by the owner)

| Order | Deliverable | Priority |
|---|---|---|
| 1 | Development Stage A: cost curves, lease-up, interest, forward NOI | Highest |
| 2 | Covenant reference: annual DSCR, debt yield, monthly trailing twelve and state transitions | High |
| 3 | Development Stage B: funding, takeout, facility balances, returns | High |

Stage A goes first because the draw curves are the largest unresolved validation exposure. Each stage is its own pull request: reference, runner, new `run_all.sh` section, `ENGINE_VALIDATION.md` update, mutation results, and a findings table by class E, M and T. **No engine code is touched.** Any class E finding becomes a separate fix PR on approval. Nothing merges without approval.

## 8. Decisions taken (6 December 2026)

1. Independence rules approved, with one condition: document provenance of each reused reference (section 1, item 6).
2. Classes E, M and T approved. The 5e-7 tolerance is **provisional**; the derivation, input domain and error propagation are in section 3.3, and the approximation never exempts downstream calculations.
3. Covenant discrepancy: withdrawn as a finding; the reference reports what exists (section 4.1a).
4. Delivery order: Stage A, covenants, Stage B (section 7).
5. Forward NOI timing: investigate under section 3.6; no fix without approval.

## 9. Open items

- Confirm the meaning of "QA outputs" in section 4.1a (taken as the other places the same covenant figures appear).
- The workbook behind Excel `d_FwdNOI` is needed for step 1 of section 3.6 if it is not in the repository.
