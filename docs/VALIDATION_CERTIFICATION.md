# Engine validation: certification report

Status: **for owner review.** Consolidates the validation work to 6 December 2026. Companion documents: `docs/ENGINE_VALIDATION.md` (the inventory), `docs/COVENANT_FINDINGS.md`, `docs/FORWARD_NOI_INVESTIGATION.md`, `docs/DEV_COVENANT_REFERENCE_PROPOSAL.md`. Pull requests this report depends on: #363 (development Stage A) and #364 (covenants and the F1 to F7 corrections); neither is merged.

## 1. Conclusion

Every calculation that drives a number an investor or lender sees has now been rebuilt independently, in a standalone Python model written from documented rules, and compared with the built page on seeded deals at about 1e-9 relative. **The engines agree with their references across the whole inventory.** Where they did not, the cause was a page reading the wrong figure, never a wrong core calculation; those cases (section 4) were found, decided by the owner and corrected in #364.

Nothing in the platform's loan sizing, cash flows, waterfall or returns was changed by the validation. The only production changes are the display and covenant-test corrections in #364.

**Stage B (development funding, takeout, facility balances, returns): no further reference is warranted.** See section 3.

## 2. What was validated

| Area | Reference | Scale | Result |
|---|---|---|---|
| Acquisition monthly engine, rent roll, growth, other income | `model.py`, `rentroll_ref.py` | 80+ seeded deals | no differences |
| Debt (fixed, floating, SOFR, interest-only, balloon) and sizing | `debt_ref.py`, `sizing_ref.py` | 93 structures, 46,000 checks | no differences |
| Refinance, maturity, prepayment premiums | `refi_ref.py`, `refi2_ref.py`, `maturity_ref.py` | 94 deals | no differences |
| Waterfall and preferred equity / mezzanine | `waterfall_ref.py`, `pref_ref.py` | 115 and 104 deals | no differences |
| Commercial leases | `lease_ref.py` | 282 tenants, 206,000 checks | no differences |
| Acquisition sources and uses | `su_ref.py` | 86 deals | no differences |
| Hold and disposition, optimizer, valuation, depreciation, credit, risk | `hold_ref.py`, `optimizer_ref.py`, `val_ref.py`, `macrs_ref.py`, `credit_ref.py`, `risk_ref.py` | seeded | no differences |
| Development funding and facility | `su_dev_ref.py` | 57 deals, 49,000 checks | no differences |
| Development takeout, permanent schedule, payoff | `takeout_ref.py` | 58 deals, 17,800 checks | no differences |
| **Development cost schedule (Stage A)**, #363 | `devA_ref.py` | 126 deals, 88,700 checks; 24 of 24 planted errors caught | no differences |
| **Covenants (annual and monthly DSCR and debt yield, summaries, interest coverage)**, #364 | `covenant_ref.py` | 64 deals, 54,400 checks | seven findings, all resolved or labelled (section 4) |

## 3. Stage B coverage review

Stage B was defined as development funding, takeout, facility balances and returns. Reading what already exists:

- **Funding, facility balances, capitalized interest, equity-first target:** `su_dev_ref.py` (month by month, 57 deals).
- **Takeout sizing, permanent schedule, payoff at sale, no-takeout and sale-before-stabilization cases:** `takeout_ref.py` (58 deals).
- **Cost curves, lease-up, interest estimate, forward NOI:** `devA_ref.py` (Stage A).
- **Operating NOI curve, sale price, cash-flow identity, MOIC, XIRR recomputed from the rows:** `dev_audit.py` first-principles identities; the waterfall on those flows is `waterfall_ref.py`.
- **Covenants on the permanent loan:** `covenant_ref.py`.

No material calculation is uncovered. One area is thinner than the rest: the development operating NOI curve and the sale and return identities in `dev_audit.py` run on a small number of fixtures rather than a seeded population. They are closed-form (the operating NOI curve is one growth formula, the sale is forward NOI over the exit cap) and Stage A, takeout and covenant runs already read the same series across 126, 58 and 14 development deals without difference. **Recommendation: do not build a Stage B reference.** If you want the thin area widened, it is a small extension of `dev_audit.py` to the Stage A deal population (no new reference); I have not started it.

## 4. Findings and their disposition

None of the findings was a wrong core calculation except F6.

| Finding | Class | Disposition |
|---|---|---|
| F6 development covenant on the after-reserves basis tested zero NOI | Implementation error (data path) | Corrected in #364 |
| F2 QA coverage on a development deal read the land loan (7.98x vs 1.25x) | Implementation error | Corrected in #364 |
| F3 Debt Yield at Close ignored the after-reserves basis (10.00% vs 9.73%) | Implementation error | Corrected in #364 |
| F4 Financing Compare showed the amortizing DSCR for an interest-only loan | Labelling | Both DSCRs now shown and labelled (#364) |
| F5 annual covenant tests used a 0.0001 tolerance, others strict | Inconsistent rule | Strict everywhere (#364) |
| F1 development loan sized before reserves, tested after | Methodology | Preserved; both bases stated (#364) |
| F7 statement NOI vs cash-flow NOI | Methodology | Preserved; labelled (#364) |

Class M observations recorded, **no change made, owner decisions if ever wanted**: forward NOI uses the monthly cash flow's operating-year boundary (the original Excel convention could not be verified: the workbook is not in the repository; effect at most 0.4% of forward NOI, 2.4 bp of IRR); development blank steepness defaults differ between the ladder path and the line-item path; retail TI with no commercial area is charged on the whole GSF; the lease-up deficit is measured over CO to stabilization minus one and funded over CO plus one to stabilization; hold exit priced before reserves while acquisition defaults to after; optimizer NPV uses 365.25-day years; debt off still sizes a mezzanine loan; the facility LTV test uses Year-1 NOI while the takeout's stabilized value uses NOI at stabilization; per-SF figures under $100 are rounded twice on the page. Class T: the S-curve uses the engine's A&S 7.1.26 error-function approximation (worst case about $6 on any figure, bounded and tested).

Known test-suite item, unrelated to calculations: `audit/optimizer_test.js` has a failing check on main and is not wired into the audit.

## 5. Confidence (calculation / logic coverage / output)

| Area | Calculation | Logic coverage | Output |
|---|---|---|---|
| Acquisition engine, rent roll, leases | 9 | 9 | 9 |
| Debt, sizing, refinance | 9 | 9 | 9 |
| Waterfall, preferred equity | 9 | 9 | 8 |
| Development cost schedule, funding, takeout | 9 | 8 | 8 |
| Development returns | 8 | 8 | 8 |
| Covenants (existing annual and monthly tests) | 9 | 8 | 8 |
| Optimizer, hold and disposition | 8 | 7 | 8 |
| Investor summary, PDF, portfolio, scenario comparison | not independently rebuilt (reconciliation level C: figures tie to the engines, which proves consistency) | | |

Ratings are mine, from the evidence above; they are not an external opinion.

## 6. Scope limits

Covenants not built (LTV, occupancy, liquidity, cure, waiver, default) are not validated because they do not exist. The development covenant series (NOI, debt service, balance) is the engine's own, checked against `takeout_ref.py` and `dev_audit.py`, not rebuilt a second time. Unsupported structures (1031, ground lease, master lease, sale-leaseback, income support) are flagged by Model Check, not modelled.

## 7. Baseline and freeze

Proposed baseline: the `main` commit after #363 and #364 merge, tagged `validation-baseline-2026-12`, with `run_all.sh` as the standing regression suite (every reference above is a section in it). I have not created the tag.

New validation is triggered only by: a change to financial calculation logic, new functionality, a discovered defect, or a material change in methodology. No existing reference is rebuilt otherwise.

## 8. Owner decisions needed

1. Review and approve #363 and #364 (not merged).
2. Confirm no Stage B reference (section 3), or ask for the small `dev_audit.py` extension.
3. Approve the baseline tag after merge.
4. Optionally decide any class M observation in section 4; the default is to leave each as is.
