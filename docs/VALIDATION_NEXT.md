# Validation: what is independent, what is not, and the next milestone

Status: **proposal for owner approval.** Nothing here changes a calculation, a baseline or a test. It records what the validation can honestly claim, what it cannot yet, and what must be decided before the two next references (development and covenants) can be called independent.

## 1. Three kinds of confidence, never one number

A section with 200,000 passing checks can still be thinly covered. From now on each section is described on three separate dimensions, and the validation matrix in `ENGINE_VALIDATION.md` should be read the same way.

| Dimension | Question | Evidence |
|---|---|---|
| **Calculation** | Does the arithmetic match a reference written from stated rules? | A reference model compared figure by figure; mutation tests that break the engine on purpose |
| **Logic coverage** | Have the material branches and assumptions been exercised, including the unconventional ones? | The list of covered and uncovered branches written in each reference's header and PR |
| **Output** | Do the pages, reports and investor figures communicate the result correctly? | Page figures rebuilt from deal data (not only from the engine), at displayed precision |

Current position (my judgment, 1 to 10; the evidence is in the matrix and the PRs):

| Section | Calculation | Logic coverage | Output |
|---|---|---|---|
| Debt schedule and sizing | 9 | 8 (covenants, lockout not covered) | 6 |
| Investor waterfall | 9 | 8 | 6 |
| Lease engine | 9 | 8 | 5 |
| Rent-roll operating model | 9 | 8 | 6 |
| Acquisition Sources & Uses | 9 | 8 | 8 (every table rebuilt) |
| Mezzanine and preferred equity | 9 | 9 (every treatment) | 7 |
| Refinance at maturity, prepayment premiums | 9 | 8 | 4 |
| Hold and disposition | 9 | 6 (acquisition only) | 7 |
| Deal optimizer | 8 | 5 (financing alternatives, combinations untested) | 7 |
| Development path | 6 | 5 | 5 |
| Development takeout | 8 | 7 | 4 |
| Covenant monitor | 2 | 2 | 2 |
| Investor summary and PDF | 4 | 4 | 5 (checked against the engine only) |

## 2. Development: what an independent reference can and cannot be

The facility loop, the commitment sizing, the fees, the budget totals and the takeout are now rebuilt from stated rules (`su_dev_ref.py`, `takeout_ref.py`). Two inputs are still the engine's own, and they are exactly the ones that compound:

1. **The monthly cost schedule** (the draw curves).
2. **The lease-up deficit and the forward NOI at stabilization.**

A reference that copies those rules from the code would validate the engine against itself. These rules exist today only in the code, so the owner must state them, or approve a written statement of them, before a reference can be independent. Each is listed below with where it comes from now and what I need.

| # | Rule as the code applies it | Source today | Needed from the owner |
|---|---|---|---|
| D1 | A hard-cost line spreads over the construction window as a straight line or an S-curve; the S-curve is the increments of a normal distribution centred on the window, with a spread of window / steepness, truncated and rescaled so the shares add to 1 | Code only (`bkCurveShare`). It uses an approximation of the normal CDF good to about 1e-7 | Confirm the curve family; say whether 1e-7 differences matter (a reference using the exact function will report them) |
| D2 | Soft cost without line items is split 28% pre-development, 62% construction (90% when there is no pre-development), 10% lease-up; the 10% lands in the closing month when there is no lease-up | Code only | State the split, or replace it |
| D3 | Any cost scheduled beyond the sale is funded no later than the sale month | Code comment (F13) | Confirm |
| D4 | The lease-up deficit is the shortfall of NOI after reserves from certificate of occupancy to stabilization, with occupancy rising in a straight line from the pre-leased share, fixed costs at full rate, revenue and the management fee scaling with occupancy | Code comment citing Excel `Development!C78` | Confirm the straight line; supply the workbook figures for a reference deal if the workbook is the authority |
| D5 | The interest estimate that sizes the commitment and the equity-first amount uses 70% of the months to stabilization (never fewer than 3), times utilization times the rate | Code only | This is a heuristic that decides how much equity goes in first. State it or replace it |
| D6 | Forward NOI at the takeout is the next twelve months of the operating curve, not the stabilization run rate | Code comment citing Excel `d_FwdNOI` | Confirm |
| D7 | Interest is capitalized only through stabilization and paid currently afterward | Code comment | Confirm |

Once D1 to D7 are confirmed or replaced, `development_ref.py` is written from that statement: monthly draws and cumulative funding, interest carry and capitalized interest, commitment availability, lease-up, forward NOI, takeout, equity contributions and distributions, IRR and multiple, with its own S-curve from `math.erf`. The development deals the hold analysis and optimizer skip would be covered by the same pass.

## 3. Covenants: most of what is asked for does not exist yet

The Covenant Monitor today tests two things, annually: the lender DSCR against a minimum and the debt yield against a minimum (blank means no covenant, by owner decision of November 2026). It has no loan-to-value covenant, minimum occupancy, minimum liquidity, reporting requirements, testing frequency or measurement dates, cure rights or periods, waivers, default status, or treatment after a refinance or maturity.

A reference cannot validate a rule that is not built, and building these is new financial functionality, which needs your approval as a methodology change. So this is a decision, not a test task:

1. **Validate what exists** (DSCR and debt yield, annual, on the lender NOI basis, blank means none): small, can start now.
2. **Decide which of the rest to build.** For each: the definition, the measurement date, the testing frequency and whether a breach is flagged or has consequences in the cash flow (cash sweep, default). The current lockout feature is flag-only; the same stance is the safe default.
3. Write `covenant_ref.py` against the approved definitions, separating **calculation** (is the ratio right) from **application** (is it tested on the right date, under the right loan, after a refinance).

## 4. Optimizer and investor-facing outputs

- **Optimizer financing alternatives:** test combinations (for example a bridge loan with a mezzanine loan and preferred equity), not only each alternative alone, against the references that now exist for each part. Each alternative is a scratch run of the engine, so the check is that the combined run equals the sum of its independently validated parts.
- **Investor summary and PDF:** rebuild the headline figures (sources and uses, loan terms, returns, distributions, sensitivity grid) from the deal inputs through the references, and compare the printed text, not only the on-screen figures.

## 5. Mutation testing is the standard

Every reference since the debt reference has been followed by deliberately broken copies of the engine (a changed rounding, a dropped fee, a swapped sign, a missing branch). A reference is accepted only if each mutation is caught. This stays the rule for the two next references: a pass on unmodified code proves little until the same suite fails on broken code.

## Decisions needed

1. Confirm or replace D1 to D7.
2. Covenants: validate what exists now, and say which additional covenants (if any) to build and how a breach should behave.
3. Approve the three-dimension classification above as the way sections are described.
