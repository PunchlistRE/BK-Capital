# Decisions: established, with rationale. Do not change casually.

Format: decision; why; source; what would justify revisiting. "Owner" = stated by the owner in a session. Dates are 2026.

## Process
| # | Decision | Why | Source |
|---|---|---|---|
| P1 | No merging or deploying without the owner's approval; no PRs unless asked | Merging to `main` deploys production automatically | owner, repeatedly |
| P2 | No unrelated changes; separate visual fixes from calculation/validation changes | Keeps risk and review small; protects financial logic | owner, 12-05/12-06 |
| P3 | Report actual test results; never call work complete on assumption; keep open items open ("Safari alignment: keep open until tested") | The owner was misled by "done" claims before | owner |
| P4 | Never weaken or delete tests; update stale expectations with the reason written; identify the exact failing assertion first | Tests are the product's trust mechanism | `ROADMAP.md` standing rules |
| P5 | Do not update `audit/pdf_baseline/` without approval | Baselines encode approved PDF output | owner |
| P6 | Show a preview (desktop and phone) before building a design change; one page at a time | Several redesigns were rejected after being built | owner, 12-06 |
| P7 | Do not run the full regression locally for every small change; scope tests to the change; CI is the safety net | The owner was waiting on 30-minute runs | owner, 12-06; `ARCHITECTURE.md` section 3 |

## Product
| # | Decision | Why | Source |
|---|---|---|---|
| D1 | A deal must never look better than the quality of its information | Core promise | `ROADMAP.md` |
| D2 | No silent defaults; unsupported structures are flagged, never approximated | Trust | `ROADMAP.md` |
| D3 | An input lives on the page of the model that uses it | The owner should not hunt for an input on an unrelated page | owner, 12-06 (stated as principle; apply to new inputs) |
| D4 | The engine computes; pages only display; fixers are display-only | Single source of truth for numbers | architecture |
| D5 | No real AI provider and no deal figures leave the browser without separate approval | Confidentiality | `ROADMAP.md` |
| D6 | Calculations are not changed to accommodate labeling | Preserve methodology | `ROADMAP.md` |

| D7 | Cash Flow and Sources & Uses statements always show whole dollars; the type steps down to fit the widest figure (never thousands) | Owner request ("never thousands", 11 Nov); cf-whole integrated 12-07 | owner; PR #375 |
| D8 | One shared PDF/print style (`src/143z`) built on the design tokens; the Property CF sheet (own 6.5 pt statement layout) is excluded from it entirely (`:not(:has(.bk-pcf))` scope in `src/167`) | Consistent printed output without breaking Property CF's page count | owner approved 12-07; PR #376 |
| D9 | PDF baselines were updated to the intended output rather than preserving the old page counts | Credit Policy 2 pages (was 3). Property CF stays 7 pages: the first merged version printed 8 with a near-blank page and 0.8-3.7 pt overflow past the right margin (section 137 failed), so the shared style now stands down on the Property CF sheet | owner, 12-07; PR #376 and the follow-up fix |
| D10 | The Cash Flow Report has three levels of detail: Summary, By category (the report as it always was, and the default) and By tenant (each tenant under the line it feeds, from the lease schedule). Totals and lines are the same at every level. The Ties note is shown only when the tenant rows add up to the report's own line in every year; a group that does not add up is left as one line and named | The owner wanted the report more informative and interactive while preserving the calculations | owner, 12-07 |
| D11 | Engine-side lease changes (per-tenant vacancy attribution, separate renewal and re-let outcomes, exit-window NOI) are a separate project, documented in `docs/ENGINE_OPPORTUNITIES.md`; none is implemented | Reporting improvements first, then evaluate | owner, 12-07 |
| D12 | The compiled full property report holds only the pages this analysis's menus and Output directory offer (one rule, `bkNavReportOk` and `bkOutputShown`); the purchase checks (price, closing date, hold, exit cap) apply only to analyses that model a purchase (acquisition, comprehensive, development) | A report from an engine the analysis does not run printed empty or zero pages, and a refinance, hold or valuation deal was flagged FAIL for having no purchase | owner approved from before/after previews, 19 Dec 2026 |

## Design (details in `DESIGN_SYSTEM.md`)
| # | Decision | Why | Source |
|---|---|---|---|
| G1 | Home is not redesigned; the open project card sits above the list | Every restyle attempt was rejected; the owner liked the card on top | owner, 12-06 |
| G2 | Numbers right; text, dates, choices left; do not change this convention | An attempt to change it angered the owner | owner, 12-06 |
| G3 | Sidebar keeps pre-5-December sizing; status squares dark green / navy / amber / darker grey, 9.3 px; keep sidebar tags and amber step chips | Owner preference after comparing screenshots | owner, 12-06 |
| G4 | Navy "In Progress" stays navy despite low contrast; its light ring is what the 3:1 test measures | Owner: fits the institutional look | owner, 12-06; PR #371 |
| G5 | Restrained, consistent styling platform-wide (revisit as a separate pass) | Mixed colored/neutral controls rejected | owner, 12-05 |
| G6 | The product must work in every browser; Chrome is the main one | Most users use Chrome | owner, 12-06 |
| G7 | Wide screens: cap the working area at 1640 px and center it (Stage A), no zoom, from 1913 px only; the bands stay full width and align to the column. It is the first step of the responsive plan, not the whole of it | The app was drawn for about 1440 px and stretched on ultrawide screens; zoom breaks the Guide's geometry | owner, 12-07 ("a first step, not the entire responsive design solution") |
| G8 | Larger type on large screens is explored by prototype first; the 286 font-size declarations are not migrated until the direction is approved | Do not let the interface become oversized or lose density | owner, 12-07 |

- **Inputs are right-aligned, all of them** (owner, 17 December 2026): every input on screen reads right, including text fields, dates and drop-downs, on desktop and phone. This replaces the earlier "text, dates and choices left" rule for inputs. Printing is unchanged.

## Technical
| # | Decision | Why |
|---|---|---|
| T1 | One built `index.html` from `src/` parts; commit the build | Simple deploy; CI checks the build is current |
| T2 | Overrides use higher specificity, not edits to old rules, unless the rule is wrong | Many older `!important` rules; load order is semantics |
| T3 | Desktop-only layout rules are scoped with `@media (min-width:761px)` | An unscoped `flex:0 0 266px` once leaked onto phones and broke the audit |
| T4 | A table with drop-downs is excluded from the 148 px value-column rule | The rule leaked onto the Depreciation tables |
| T5 | Edits in `src/252-bk-rail-size.css` only set sizes/colors; sidebar structure comes from the registry | Keeps sidebar faithful to the engine's groups |
| T6 | An optional input is `expected` in the Guide when the deal's own facts call for it (`expectWhen`): retail suites, an LP/GP split with a pref | A blank commercial vacancy or blank promote tiers silently changes returns; never required, so readiness is unchanged |

## Open, undecided
- The mobile table-standardization pass for 10 crushed columns (`audit/OUTSTANDING.md`).
- Inputs and Overview sub-tabs: direction approved, the simplified Inputs preview not yet approved (`PROJECT_STATE.md`).
- Type size and density on large screens (prototype only; see G8).
- Whether to act on the engine-side items in `docs/ENGINE_OPPORTUNITIES.md` and in what order.
- Which purchase-loan pages a refinance, hold or valuation analysis should show (Property CF still shows purchase figures such as coverage 99.00x and loan $0; on a refinance deal Financing Lab and Financing Compare are mostly blank, Compare shows an all-in cost of debt of 450.00%).
- Whether to raise the CI per-section timeout for section 131 (it passed on the latest runs; unconfirmed cause of the earlier timeout).
