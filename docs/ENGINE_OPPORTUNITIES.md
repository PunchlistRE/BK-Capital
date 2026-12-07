# Lease-engine opportunities and what they would be worth

Status: **proposal only (7 December 2026). Nothing here is implemented, and nothing here changes a calculation.** The owner placed engine-side changes in a separate project, to be evaluated after the reporting improvements (the Cash Flow Report levels of detail). This document records what was found while building that report, what each item would mean for the numbers, and how each could be validated. It is a decision aid, not a plan of record.

The Cash Flow Report's By tenant level (src/156) shows only what the engine already computes: each tenant's rent, recoveries, free rent, tenant improvements and leasing commissions from `bkAnnualCF().lease.byT`, with vacancy as one line and a Ties note that says so. The items below are the things that level cannot show because the engine does not produce them.

## How the engine treats a tenant at expiry today

`src/025-bk-v29400-lease-engine.js` runs every tenant as **one probability-weighted lease**: at expiry the rent, free rent, recoveries, tenant improvements and commissions are a blend of "renews" (weighted `p`) and "re-lets after downtime" (weighted `1 - p`). Vacancy is not kept per tenant: occupied space is priced, then the whole schedule is **grossed up to full occupancy** and the difference is booked as one vacancy figure for the schedule. Verified identities on five deal variants (credit loss on and off, general vacancy allowance on and off, mixed-use) and again on renewal probability 0% and 100%:

- Sum over tenants of (rent + recoveries) = Potential Base Rent and Recoveries - Retail + free rent + the grossed-up absorption and turnover vacancy
- Retail Effective Gross Revenue = sum over tenants - general vacancy allowance - credit loss

So the engine is internally consistent, and the Lease Audit Report and the Cash Flow Report By tenant level both tie to it to the dollar. The opportunities are about what the engine **can not say**, not about it being wrong.

## 1. Per-tenant vacancy and downtime attribution

**What is missing.** The Cash Flow Report cannot show "AB Real Estate: downtime, $X" because downtime is not a tenant line. It appears as the schedule-level Absorption and Turnover Vacancy, which appears twice in the report (added back inside Potential Base Rent and Recoveries - Retail, then deducted under General Vacancy). That is correct arithmetic and confusing to read: an investor sees vacancy shown as income and then taken away.

**Financial implication.** None on any total. This is attribution, not valuation: every figure already in the cash flow stays the same. The value is in what a reader can see: which tenant's expiry creates which vacancy, and how much of Year 1 vacancy is one tenant. That is what an investment committee asks first when one lease is 30% of the building.

**Approach.** Keep the engine's pricing. Record, per tenant and month, the area-weighted occupancy it already computes (`byT[i].occ`), and book vacancy as (1 - occupancy) x the tenant's in-place-or-market rent for that month, so the per-tenant vacancy rows sum to the schedule figure. The gross-up becomes a presentation of per-tenant rows rather than one line.

**Risk.** Low for the totals if the per-tenant rows are required to sum to the existing figure (a hard test, same style as the Ties). Medium for definition: vacant suites with no lease (V1 and V2 in the test deal) need a "tenant" to attach to.

**Validation.** The per-tenant rows must sum to the schedule vacancy in every year, in every one of the existing five deal variants, and the Lease Audit Report bridge must stay equal to the Cash Flow Report to the dollar.

## 2. Separate renewal and re-let outcomes (branching, not blending)

**What is missing.** A 65% renewal chance shows as 65% of the renewal rent and 35% of the re-let rent, in every month, so no month ever looks like "this tenant left". Probability weighting is a standard approach and is the right expected value, but it hides the two outcomes an underwriter reads separately: the tenant stays (renewal rent, small renewal costs) and the tenant leaves (downtime, new TI and commission, new free rent).

**Financial implication (measured).** Measured on the audit fixture (Enterprise Tower: 5-year hold, four leased tenants and two vacant suites, 6 months' downtime, TI $30 new / $10 renewal, commission 6% new / 3% renewal), levered IRR on this fixture is negative at every setting (its price is not tuned to this schedule), so read the spread, not the level:

| Renewal probability | Year 1 NOI | 5-year NOI | Total TI + commissions | Gross sale price | Levered IRR |
|---|---|---|---|---|---|
| 0% (every tenant leaves) | $409,421 | $4,033,399 | $1,263,475 | $7,845,376 | -26.06% |
| 35% | $469,662 | $3,904,197 | $895,007 | $9,577,241 | -22.51% |
| **65% (the deal's setting)** | **$521,297** | **$3,793,451** | **$579,177** | **$11,157,751** | **-19.52%** |
| 100% (every tenant stays) | $581,538 | $3,664,247 | $210,710 | $13,113,743 | -16.06% |

Read this way, the probability is one of the largest single drivers in a lease-heavy deal: moving it from 0% to 100% moves the sale price by $5.27M (+67%) and the IRR by about 10 points, while five-year NOI moves the other way by 9% (this fixture's market rent is above in-place rent, so a leaving tenant is re-let higher after downtime). A single blended case shows none of that range.

**Approach.** Do not replace the probability-weighted case. Add two scenario views the engine can run with the same inputs: "all renew" and "all re-let" (p = 1 and p = 0 per tenant, the same engine, only the probability overridden), and show them as bounds beside the expected case: Year 1 to Year N NOI, leasing costs and exit value for each. The per-tenant tool to flip a single tenant's outcome is a later step.

**Risk.** Low to run (it is the existing engine called with overrides; `ov.renewalProbability` is already supported per tenant: `src/025` line 60). Medium to present: three cases need a clear name and place so the expected case stays the headline.

**Validation.** The p = 0% and p = 100% runs already tie in the way described above; add them as fixtures with independent reference numbers (`audit/lease_ref.py`).

## 3. Downtime timing and the exit value

**Observation, not yet a finding.** The sale price is the next-12-month NOI (months H+1 to H+12 of the same monthly curve, `src/019`) divided by the exit cap rate. When leases roll inside that window, the price moves with the **timing** of the roll, not only with its economics. On the test deal at a 65% renewal chance:

| Downtime (months) | 5-year NOI | Gross sale price | Levered IRR |
|---|---|---|---|
| 0 | $4,160,905 | $14,894,200 | -14.36% |
| 3 | $3,969,955 | $12,697,506 | -17.66% |
| 6 | $3,793,451 | $11,157,751 | -19.52% |
| 9 | $3,601,911 | $10,405,358 | -19.50% |
| 12 | $3,461,427 | $11,279,415 | -17.34% |

Five-year NOI falls steadily with downtime, as it should. The sale price does not: it falls to 9 months and then rises at 12, so a longer downtime produces a higher exit value than a shorter one, and a higher IRR. A possible explanation (not verified) is that the capitalized window contains leases rolling and free rent stepping in and out, so the price follows the timing of those events rather than the downtime being worth more. It may be what a reviewer should expect from capitalizing a lumpy year; it is also what a reader will not expect, and it moves the sale price by about $4.5M across the range.

**Financial implication.** Potentially large: exit value is the biggest single number in a levered return. Institutional practice is usually to capitalize a normalized (stabilized) forward NOI, with free rent and downtime adjusted, rather than the next 12 literal months. `docs/FORWARD_NOI_INVESTIGATION.md` records the owner's decision (class M, both implementations preserved) for the development takeout; this item is the acquisition exit and has not been decided.

**Next step if wanted.** Establish what the Excel model does (the workbook is not in the repository) before anything is changed. Then decide: keep (document it, and show the exit-window NOI so the reader can see what was capitalized), or add a normalized-NOI option.

## 4. "General Vacancy" is three things under one name

**What the report does.** The Cash Flow Report's General Vacancy line is residential vacancy + retail absorption and turnover vacancy + the general vacancy allowance above the schedule, less retail free rent and credit loss, which the report shows on their own lines. The Lease Audit Report names the retail parts separately (Absorption and Turnover Vacancy, General Vacancy Allowance, Credit Loss). The two reports are consistent, but a reader who sees "General Vacancy" in one and "Absorption and Turnover Vacancy" plus "General Vacancy Allowance" in the other has to be told they are the same money.

**Financial implication.** None on any number. The By tenant level of the Cash Flow Report now shows the parts under the line when a lease schedule is on. A label change (or the same split under the line in the default By category view) is a reporting change the owner can decide on separately; it was left alone here because labels are the owner's and the default By category view must stay exactly as it was.

## 5. One finding to look at separately: Mixed Use with a commercial area only

While testing the variants, a Mixed Use deal with a commercial area and no residential units was observed to be marked "Missing: Units" on Property CF. That is a readiness question rather than an engine one; it has not been re-verified or investigated, and is recorded here only so it is not lost.

## Suggested order, if the owner wants to proceed

1. Item 2 first: it is the cheapest (the engine already supports the override), the most informative (the table above), and changes no existing figure.
2. Item 1 next: attribution with a hard sum-to-the-schedule test; no total changes.
3. Item 3 only after checking the Excel model's convention; it is the one that can move headline returns.
4. Item 4 is a labelling decision for the owner.

Every item would carry its own validation against `audit/lease_ref.py` and the existing five-variant tie fixtures before anything reaches the main build, and none will be started without the owner's go-ahead.
