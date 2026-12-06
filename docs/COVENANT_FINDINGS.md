# Covenant validation: discrepancy report

Status: **corrections implemented on this branch (owner-approved F1 to F7); for review, not merged.** The original findings below are kept as written, then the resolution. Produced by `audit/covenant_run.js` and `audit/covenant_ref.py` (covenant reference, branch `claude/covenant-validation`). Nothing here is merged.

## Resolution (owner decisions applied)

Verified by the independent reference on the same 64 deals (54,440 checks, no unexplained differences) and by `audit/covenant_fix_test.js` (161 output assertions; against the pre-fix build 115 fail, across every finding F1 to F7, so the tests detect the defects).

| ID | Decision | What changed | Before | After |
|---|---|---|---|---|
| F6 | Fix the development NOI data path (calculation defect) | Development monthly rows now carry `noiBeforeReserves` (NOI plus the month's reserves, which grow at the opex rate; none for a user-entered stabilized NOI). `bkLenderNoi` therefore reads either basis. `src/019` | Fixture on the after basis: NOI $0, DSCR 0.00x, monthly WATCH 23. | After basis: annual DSCR 1.247x / 1.281x / 1.320x, monthly WATCH 0. |
| F2 | Correct to the permanent loan | QA coverage on a development deal is the lowest tested annual coverage of the permanent loan, absent before takeout. `src/082` | 7.98x (land loan) | 1.25x |
| F3 | Respect the lender NOI basis | Debt Yield at Close = lender-basis NOI / loan. `src/080` | 10.00% | 9.73% (after-reserves deal) |
| F4 | Show both, labelled | Financing Compare shows DSCR and stressed DSCR on the amortizing payment (sizing basis) and on the actual payment, plus both annual debt services. Sizing unchanged. `src/164` | 1.13x / 1.02x only | 1.13x / 1.02x (amortizing) and 1.30x / 1.17x (actual, interest-only) |
| F5 | Strict everywhere | The 0.0001 tolerance is removed from the annual tests. `src/026`, `src/190` | Minimum 0.00005 above actual: annual PASS, summary and monthly WATCH | FAIL / WATCH on all surfaces |
| F1 | Preserve both bases; label | The development Covenant Monitor states that the loan is sized on the forward 12 months and tested on each month, on the deal's lender NOI basis. `src/190` | unlabelled | labelled |
| F7 | Preserve both; label | Debt and QA coverage are labelled "year-1 underwriting NOI" (and the payment basis on the Debt page); the Covenant Monitor continues to say it tests the monthly cash flow. `src/080`, `src/082` | unlabelled | labelled |

**One effect to note (F6 and F1 together).** The development covenant previously tested NOI after reserves while its label and the loan sizing said "before reserves". It now tests the basis the deal selects, so on the default basis the development fixture's monthly WATCH months fall from 9 to 0 and its annual DSCR rises from 1.22x to 1.25x (as sized). This is the setting being honoured, not a change to the loan sizing, the cash flows or the returns, none of which moved.

Not changed: loan sizing, cash flows, waterfall, returns, forward NOI methodology.

---

## How to read this report

A page showing a different **legitimate metric** is not a defect. A page whose calculation does not do what it says is. Each finding is classed on that basis:

- **Implementation error:** the page computes something other than what it states or what its own source says it computes.
- **Methodology:** two legitimate metrics, or an inconsistent rule, needing an owner decision.
- **Definition / labelling:** the calculation is what the engine defines it to be, but the page does not say so.

What was independently reconstructed: the annual DSCR and debt yield, the covenant period summary, the monthly trailing-twelve test and its states, and interest coverage (acquisition: NOI from `rentroll_ref.py`, loan schedule from `debt_ref.py`, the lender sizing inputs as the engine's). For development deals the covenant **logic** is rebuilt; the monthly NOI, debt service and permanent balance series are the engine's (limit stated in the reference). 64 deals (50 acquisition, 14 development), 53,500 checks, no unexplained difference. Pages reconciled: Covenant Monitor (annual, period summary, monthly summary, monthly rows, interest coverage), Property CF, Debt, QA, Financing Compare. Pages that show covenant inputs only (Deal Underwrite, Audit Report) and Budget vs Actual (which tests the covenant on entered actuals; none are entered here) were inventoried, not reconciled. Investor-facing summaries and the PDF carry no covenant figure.

## Summary

| ID | Finding | Class | Recommended action |
|---|---|---|---|
| F6 | Development, lender basis "after reserves": the Covenant Monitor tests **zero** NOI | **Implementation error** | Fix (display and test only) |
| F2 | QA "Debt Service Coverage" on a development deal is the **land loan**, not the permanent loan | **Implementation error** | Fix (display only) |
| F3 | Debt page "Debt Yield at Close" ignores the after-reserves lender basis | **Implementation error** | Fix (display only) |
| F4 | Financing Compare shows DSCR on the amortizing payment for an interest-only loan | Definition / labelling | Show both, label each |
| F5 | Annual covenant test allows a 0.0001 tolerance; summary and monthly tests are strict | Methodology (inconsistent rule) | Owner decision, one rule |
| F1 | Development loan sized on forward NOI before reserves; covenant tests NOI after reserves | Methodology (legitimate difference) | Preserve; state both bases |
| F7 | Year-1 coverage on statement NOI (Debt, QA, Financing Compare) vs cash-flow NOI (Covenant Monitor) | Methodology (legitimate difference) | Preserve; label the basis |

## F6: Development covenant on the after-reserves basis tests zero NOI (new; not in the list you gave me)

- **Source:** `src/190-bk-dev-debt.js:21` (`noi: num(bkLenderNoi(r, s))`) reading `src/080-bk-v29111-debt-sizing-controls.js:32` (`bkLenderNoi`). The development monthly rows (`src/019-bk-functional-v12.js:52`) have no `noiBeforeReserves` field, so `bkLenderNoi` treats `row.noi` as the "before" figure, and on the "after" basis reads `row.after` / `row.noiAfter`, which are undefined, giving 0.
- **Current:** with `lenderNoiBasis = 'after'` the development fixture's first permanent month shows NOI **$0** against debt service $138,138; minimum DSCR **0.00x**, debt yield 0.00%; every tested year FAIL; 3 of 3 periods on WATCH.
- **Independently expected:** the cash-flow NOI the page says it tests (after reserves). On the default basis the same deal shows NOI **$172,250** a month, DSCR 1.22x, 1 of 3 periods on WATCH.
- **Impact:** a ratio and status error, not a cash error: the loan, the cash flows and the returns are unaffected. Any development deal on the after-reserves basis reads a total breach on the Covenant Monitor, its period summary and the monthly test.
- **Class:** implementation error.
- **Recommended correction:** read the development row's own NOI (which is after reserves) when the basis is "after", and add the reserves back when it is "before". Display and test only; no loan sizing change.

## F2: QA "Debt Service Coverage" on a development deal

- **Source:** `src/082-bk-wave1-exposure.js:676` (`band('Debt Service Coverage', d.dscr, 1.05, 3.00, ...)` with `d = bkDebt()`, the acquisition loan, which a development sizes off the land price).
- **Current:** development fixture, QA shows **7.98x** (reasonableness band "REVIEW", since it is above 3.00x).
- **Independently expected:** the coverage of the permanent loan the deal is financed with: **1.22x** minimum observed in the Covenant Monitor, 1.25x as sized.
- **Impact:** an over-statement of coverage by 6.5x on the QA page, and a false "REVIEW" flag. Twelve of the fourteen development deals tested show it; the other two have no permanent loan.
- **Class:** implementation error (wrong loan).
- **Recommended correction:** on a development deal read the permanent loan from `bkDevDebtView()`, or show N/A before the takeout. Display only.

## F3: Debt page "Debt Yield at Close" ignores the lender NOI basis

- **Source:** `src/080-bk-v29111-debt-sizing-controls.js:154-155` (`d.op.noi / d.loan`, NOI before reserves).
- **Current:** acquisition deal on the after-reserves basis: **10.00%** (NOI $1,306,349 before reserves over a $13,057,000 loan).
- **Independently expected:** lender-basis NOI, as the loan is sized on, over the loan: **9.73%** ($1,270,349 / $13,057,000), the figure Financing Compare shows for the same deal.
- **Impact:** 27 basis points here; up to 60 basis points on the random deals (15.81% against 15.21%). Six of 50 acquisition deals (those on the after basis).
- **Class:** implementation error (conflicts with the owner decision of one lender NOI basis).
- **Recommended correction:** divide `d.dscrNoi` (the lender-basis NOI) by the loan. Display only.

## F4: Financing Compare and interest-only loans

- **Source:** `src/164-bk-fincompare.js:100` and `:151` (reads `bkDebt().pmtAmortizing` and `dscrAmortizing`), defined at `src/047-bk-v2992-floating-rate-curve.js:140-143`.
- **What I verified:** the figure is not an arithmetic error. The engine defines `dscrAmortizing` as NOI over the **amortizing** payment, deliberately: the loan is sized on the amortizing constant, and the engine comment says so. The page labels the debt service row "(amortizing)", but the DSCR row beneath it does not, and the interest and fee totals on the same page come from the actual interest-only schedule.
- **Current:** interest-only deal, "Lender DSCR, base" **1.13x** (stressed **1.02x**).
- **Independently expected:** on the loan's actual payment, the Debt page and Covenant Monitor show **1.30x** (stressed about 1.17x). On the amortizing basis the reference reproduces 1.13x exactly.
- **Impact:** an interest-only alternative looks 0.17x weaker than its real coverage, and the Financing Compare sheet compares alternatives by structure. Ten of the deals tested (the interest-only ones).
- **Class:** definition / labelling, not wrong arithmetic; but your requirement applies: a page that compares interest-only financing should reflect that structure.
- **Recommended correction:** show the going-in DSCR on the actual payment beside the amortizing sizing DSCR, each labelled with its basis. No calculation change.

## F5: Annual versus monthly tolerance

- **Source:** annual `src/026-bk-functional-v17-covenant-sensitivity-reverse.js:42` and development `src/190-bk-dev-debt.js:62` pass a ratio down to minimum minus 0.0001; the period summary `src/082-bk-wave1-exposure.js:600,610` and monthly test `src/086-bk-wave3c-covenants-tax-investors.js:162,203` use a strict comparison.
- **Current:** constructed case with a debt-yield covenant 0.00005 above the loan's actual 9.834%: the annual table says **PASS**, while the period summary counts **1 period on WATCH** and the monthly test shows **1 month on WATCH**.
- **Independently expected:** one rule on every surface.
- **Impact:** a ratio within 0.0001 (0.01 percentage points of debt yield, 0.0001x of DSCR) of the minimum reads differently on the same page.
- **Class:** methodology (inconsistent rule).
- **Recommended correction:** one rule. I recommend strict (below the minimum is a breach everywhere), because a lender's covenant is a bright line; the alternative is the same stated tolerance on every surface. Your decision.

## F1: Development sizing basis against covenant basis

- **Source:** sizing `src/018-bk-functional-v09.js:327-350` (forward NOI, reserves removed only on the after basis); covenant `src/190-bk-dev-debt.js:21,62` (cash-flow NOI, after reserves, as the page states).
- **Current:** fixture: loan $21,762,000 sized to 1.25x on forward NOI **$2,117,279** (before reserves); tested at **1.22x** on NOI after the $45,000 of reserves, giving 1 period on WATCH.
- **Independently expected:** the same. These are different questions: the lender sizes on forward NOI, the covenant tests what the property earns after reserves.
- **Class:** methodology; legitimate difference, as you assessed. **Preserve both.**
- **Recommended:** state the basis on both pages, and note on the Covenant Monitor that a loan sized to its minimum on the before-reserves basis will read below it on the after-reserves test by about the reserves.

## F7: Statement NOI against cash-flow NOI for year 1

- **Source:** statement NOI on the Debt, QA and Financing Compare pages (`src/080:153`, `src/082:676`, `src/164:100`); cash flow on `src/026:36-40`.
- **Current:** under the legacy convention (rents growing from month 1): statement $1,305,197, cash flow $1,343,604, so DSCR 1.25x on the Debt page and 1.29x on the Covenant Monitor.
- **Class:** methodology; legitimate difference. Equal under the default convention. **Preserve; label each page's NOI basis.**

## Annual and monthly tests: what the comparison showed

- Annual Year n and monthly month 12n agree to the dollar in every acquisition deal tested (NOI, debt service, balance, ratios).
- The monthly test also flags **months inside a year** whose year-end test passes (21 deals; for example 17 months on an amortizing loan with a 10.5% covenant). This is by design (the page says the tests answer different questions), not a discrepancy.
- Minimum monthly lender DSCR across the acquisition deals: 0.66x (a falling-rents stress case). Monthly WATCH months across all deals: 1,028; annual breach years: 99.

## Mutation tests

Sixteen deliberate errors in copies of the built page, **all caught** (7 to 22,856 differences each): debt-yield tolerance widened (2), annual DSCR test direction (28), debt yield on the original loan (187), annual lender NOI basis ignored (78), a blank debt-yield test shown as a covenant result (21), trailing-twelve window of 11 months (22,856), covenant period of 6 months (934), monthly watch threshold (84), period-summary DSCR scaled (47), development debt yield not annualized (18), development DSCR scaled (46), development pre-takeout boundary (24), interest coverage on the payment (189), monthly balance before the payment (11,639), zero debt yield treated as a covenant (7), lender basis inverted (20,431). One planned mutation (a blank debt yield tested as a covenant) was an equivalent mutant: with no covenant the minimum is zero, so it changed nothing; it was replaced by a mutation of what the page shows. The five findings F2 to F6 are not hidden by the mutation run: they are registered by number and counted, and any difference that is not a registered finding fails the section.

## Decisions needed

1. F6, F2, F3: approve the display-only corrections (separate pull request, no baseline change beyond the corrected displays).
2. F4: approve showing both DSCRs with their bases.
3. F5: strict, or one stated tolerance.
4. F1, F7: confirm "preserve and label".
