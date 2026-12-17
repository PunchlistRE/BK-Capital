# Project state (living document: update at the end of every change)

Last updated: 2026-12-07 against `main` = `955bde2` (docs-only commits on top of `fcd80e4`). Evidence is in `AI_HANDOFF.md` (final handoff section at the top).

## Now
| Item | Value |
|---|---|
| `main` | `fcd80e4` (merge of #379); the closing docs commit lands on top with `[skip ci]` (docs only, no audit or deploy for it) |
| Production | Vercel production deployment of `fcd80e4`, state **success** (created 03:29 UTC 12-07, read from the deployments API) |
| Open PRs | none |
| Build gate | `node build.js --check` and `--lint` pass |
| Full CI audit on `main` | **Pending, not verified.** Run **47742770900** on `fcd80e4` (queued behind run 47741279806 on `0b667bb`, in progress when this was written; neither had a result). Do not assume green or red: read the runs (`gh api "repos/PunchlistRE/BK-Capital/actions/runs?branch=main&per_page=5"`) and the failing sections in the job log. Completed runs for reference: `5bc9ab6` failed only section 95; `8a87e72` failed 95, 07 (input flow, passed 3 of 3 locally, treated as a timing flake: watch it) and 112 (fixed in #377); `bd8fa0a` failed 95, 112 (fixed) and 137 Property CF print (fixed in #379: the shared PDF style now stands down on that sheet, `pcf_print_test` 88/0). **Expected outstanding failure: section 95 only** (`table_standard_test`, 72 checks, 4 failures, "no column is crushed" at 390 px; the 10 columns are in `audit/OUTSTANDING.md`). Anything else failing is new. Targeted suites on `fcd80e4` were run locally and pass (list below); the full audit was deliberately not waited for at the owner's instruction. |

## This change (7 December 2026, branch `claude/lucid-sagan-9ylrg7`): Cash Flow Report levels of detail and the wide-screen workspace column
Owner direction: "Approve Stage A and the Cash Flow Report first", then "merge" (7 December). Two visual changes and one document, nothing else.
- **Cash Flow Report** (`src/156`, `src/206`, `src/254`): Level of detail control Summary / By category / By tenant, a "Report for" drop-down (the whole property, or one tenant's own cash flow), and a Ties note. **By category is the report as it was: the table is byte for byte the same as `main` on 9 deal variants** (retail with and without credit loss and general vacancy, mixed use, renewal 0% and 100%, no lease schedule, residential only). By tenant puts each tenant under the line it feeds (potential base rent and recoveries, free rent, general vacancy, tenant improvements, leasing commissions) from the same lease-schedule series the Lease Audit Report reads; a group is shown only when its rows add up to the report line in every year, and the Ties note says so (or names the group and the amount when it does not). No engine change, no calculation change. CSV at By category is identical to `main`; at By tenant it carries the tenant rows and labels only.
- **Workspace column, Stage A** (`src/253`): from 1913 px the working area stops at 1640 px and is centered; the bands stay full width and line up with it; report tables stop at 1400 px. No zoom. A first step, not the whole responsive plan. **Below 1913 px and on phone and tablet the pages are pixel-identical to `main`**: 0 differing pixels on Property CF, Expenses and Home at 1280, 1440, 1680, 1900, 768 and 390 px (the Cash Flow Report differs below 1913 only by the new Level control row, by design). Across all 113 sheets the only full-width children besides the title block and content grid are the view tabs and the "Compile full property report" row; both now align with the column.
- **Not implemented, documented only**: `docs/ENGINE_OPPORTUNITIES.md` (per-tenant vacancy attribution, separate renewal and re-let outcomes with measured sensitivity, exit-window NOI timing, "General Vacancy" naming). Type size on large screens is **still a prototype only** (`DECISIONS.md` G8).
- **Results (local, this build)**: By tenant ties on 7 lease variants, 306 checks 0 failures; interaction (open/shut, keyboard, CSV, one tenant, per unit) 16/0; `reports` 32/0, `lease_audit` 75/0, `lease` 29/0, `lease_fix` 36/0, `dev_cashflow` 115/0, `dev_reports` 16/0, `devleases` 15/0, `devschedule_report` 32/0, `print` 21/0, `print_parity` 11/0 against `main`, `design_tokens` 6/0, `layout` 31/0, `phone_layout` 28/0, `visual_polish` 13/0, `page_polish` 10/0, `polish` 15/0. `contrast_polish` 28 checks / 4 failures, **the same 4 failures on `main`** (Home, Debt, After-Tax, Returns); the new controls measured at 4.6:1 or better in light and dark.
- **Not verified**: Safari/WebKit; the Guide spotlight on the real build at 1913 px and wider (verified on the prototype at 2560 px; Stage A uses no transform, so the Guide's measured positions are real positions); reload persistence in a signed-in session.

## Unpushed (17 December 2026): print parity timing flake
The nightly of 16 December failed section 169 (print parity, 1 of 11), as the `main` push run of 7 December had once. The test prints each page twice and compares them; after fixed waits (1.5 s, 0.3 s) the page was not always settled on a loaded runner, so the same page printed a few pixels differently (Debt, Depreciation, Credit Policy, varying per run). Reproduced: 5 of 8 parallel local runs failed. The test now waits for fonts and for table header and chip positions to stop changing (20 s cap) before each print; assertions unchanged; 16 of 16 parallel runs pass. `run_all.sh` now logs the FAIL lines of this section instead of only the last line, so a future failure names its page. No `src/` change; the PDF baselines are untouched. Not yet seen in CI.

## Unpushed (17 December 2026): input_flow_test timing flake
The full audit on `main` (`83963eb`, run 49950798497) failed one section: 07 input flow, "Enter commits and keeps the page where it was" (1 of 17). Sections 81, 96 and 169 passed (the three fixed or added this week); 171 sections ok. The test used fixed 300 to 700 ms waits after each action; on a loaded runner the page had not settled. Reproduced: 5 of 8 parallel local runs failed some check (Enter, Arrow Up, Arrow Down, varying per run); the test now keeps each wait as a minimum and then waits until the page stops changing for 250 ms (15 s cap); assertions unchanged; 16 of 16 parallel runs pass. No `src/` change. Not yet seen in CI.

## Unpushed (17 December 2026): unit toggle on the Sources and Uses reports
The Show control (Totals ($), Dollars per unit, Dollars per GSF) that only the Cash Flow Report had is now also on both Sources and Uses reports (acquisition and development), one shared setting (`OPT.cfMode`, helpers `unitMode` / `unitCtl` in src/156). Display only: dollar cells are divided by the unit count (whole dollars) or the gross square feet (cents); percentages, the IRR rows and the tie row's check stay on the engine's values; the `$` symbol and parentheses for negatives are kept (owner decision). Guard: `audit/report_unit_toggle_test.js` (15 checks, 0 failures; registered in `run_all.sh`). Also run: `reports_test` 32/0, `dev_reports_test` 16/0, `phone_layout_test` 28/0, `visual_polish_test` 13/0. Not done: the other statement reports (Property CF, Operating, Debt, Sponsor CF) do not have the toggle yet; the first render of a development deal's reports writes a default-change `_history` entry into the deal (also on `main`, noted in the test). Not yet seen in CI.

## Unpushed (16 December 2026): table ratchet re-baselined and in CI
`table_ratchet_test` had 3 failures on `main` and was in no CI run. It last passed on 29 November (778 screen `!important`); stylesheets added since (250, 248, 222, 255, 235, 246, and growth in 210, 186, 189) took it to 1050, plus 2 status-label rules in `210` (7) and 2 rules on the old column-count classes (189, 250). Re-baselined at those values with the reason written in the test (owner decision), wired into `audit/run_all.sh` as section 96 and into the PR quick set. Proved: it passes 4/0 now and fails when a new `!important` or a column-count-class rule is added. No CSS changed. The cleanup that lowers the ceilings is a separate project.

## Unpushed (16 December 2026): registry_test timing flake
The nightly of 15 December failed section 81 (`registry_test`, 1 of 28): the "Guide me step by step" check read the page after a fixed 600 ms, before the walkthrough's stop card was drawn on a loaded runner. Reproduced locally with six parallel runs (4 of 12 failed); the test now waits for `#bk-wt-stop` (20 s cap) and the assertion is unchanged; 12 of 12 pass under the same load. The app was not at fault and no code in `src/` changed. Not yet seen in CI.

## Unpushed (12 December 2026): investor summary states the hurdle price
The acquisition investor summary (`investSummary`, src/145) now adds one sentence: the purchase price that earns exactly the policy hurdle with every other assumption as entered, and how far it is from the price in the case. Found by bisection on `bkRunScenario` (the engine on a scratch copy); omitted when no price in 0.4x to 2x of the case reaches the hurdle, for a draft, and for developments. No calculation changed and the saved deal is untouched. Guard: `audit/report_hurdle_price_test.js` (9 checks, 0 failures; registered in `run_all.sh`). `reports_test` 32/0, `print_test` 21/0. PDF baselines not touched or run; an acquisition investor PDF baseline may differ by this sentence and needs the owner's approval to update. Guide light-expense advice (src/158 `advice()`, shown as a finding): an entered repairs, payroll or contract line below $250, $300 or $150 a unit (acquisitions of 5+ units) is proposed at that floor, never applied; blanks stay the expected-input rule's. Guard: `audit/guide_light_expense_test.js` (9/0). The template defaults (e.g. contract services $139) can trigger it on an unedited deal.

## Unpushed on this branch (7 December 2026, after the 6 East Sidney underwriting run): report restyle and Guide expectations
Local commits, not pushed, not merged (the owner has not approved the Guide change for push).
- **Guide asks what the deal's facts call for**: retail/office suites on the property make the commercial vacancy `expected`; an LP/GP split with a preferred return makes the second hurdle and the LP share above the pref `expected` (`expectWhen` in `src/139a`, `hasCommercial` / `hasLpGp` in `src/139d`, `t2LP` `has` in `src/139b`). Nothing new is required; readiness is unchanged. New `audit/guide_expected_test.js`: 9 checks, 0 failures (3 fail on `main`, as expected).
- **Statement tables restyled to the Cash Flow Report style**: Property CF, Operating Underwrite, Debt Schedule, Sponsor CF and the PDF `.cft` tables (`src/145`, `src/144`, `src/255`, `src/256`, `src/082`). Phone label bug on Operating Underwrite fixed.
- **Report wording**: on a deal with commercial suites the per-unit figures and the "N-unit" summary say apartment (price per apartment, "24-apartment"), since they divide by the apartments only; a negative profit reads "a loss of $X" (summary) and "sums to $X of loss" (not "(($X) of profit"). `src/145` (`UN()`). Apartments-only deals read as before.
- **Not verified**: `guide_types_test` full run (first run was cut by a time limit; rerun in progress); Safari. Open, not fixed: "24-unit" per-unit labels count apartments only; a doubled parenthesis in "(($460,789) of profit". PDF baselines not updated (investor-acq-7y, investor-dev, sheet-waterfall-report, sheet-property-cf print parity need approval).

## Test status (local, on the final merged build, 2026-12-07)
Pass: `print_years` 27/0, `print` 21/0, `print_light` 16/0, `print_parity` 11/0, `reports` 32/0, `summary` 73/0, `dev_reports` 16/0, `sources_uses` 25/0, `design_tokens` 6/0, `phone_layout` 28/0, `visual_polish` 13/0, `page_polish` 10/0, `table_fields` 6/0, `table_invariance` 8/0, `field_widths` 10/0, `verify_stage1` 36/0, `waterfall_summary` 19/0, `pdf_regression` 11 checked / 0 changed, `pcf_print` 88/0, `scenarios` 45/0 (these on the final build `fcd80e4`). Earlier on `main`: `guideask` 35/0, `guide_quick` 17/0, `guide_types` 6/0, `guide_card` 27/0, `guide_findings` 15/0, `guide_nav` 19/0, `nav_keyboard` 31/0, `editor` 23/0, `hub` 15/0.
`table_standard` was 72 checks / 4 failures ("no column is crushed" at 390 px); fixed on the working branch (12 Dec): 72/0. `table_ratchet` 3 failures are identical on `main` and open (`audit/OUTSTANDING.md`).

## Recently merged (this and the previous session)
- #370 `f16699c` main audit fixes, Home card above list, form alignment. #371 `5c109bd` sidebar sizing/status colors. #372 `d8c0af0` Inputs stacked cards on a phone.
- #373 `5bc9ab6` docs: handoff and project knowledge system.
- #374 `8a87e72` Ask the Guide intents (how-to, diagnosis, definitions) with the test updated. The full audit on it then showed section 112 (Scenarios) failing for the same reason (a how-do-I question now answers as "How to: <topic>"): fixed in the final handoff PR (`scenarios_test` 45/0). Section 07 (input flow) failed once in CI and passed 3 of 3 locally (17/0): treated as a timing flake, watch it.
- #375 `9c2081f` cf-whole (whole-dollar Cash Flow and S&U), p1-1-nowrap (Waterfall Report wrapping), type-scale.
- #376 `bd8fa0a` ds-reports and print-unify (shared PDF style `src/143z`), PDF baselines updated. The full audit on it failed section 137 (`pcf_print_test`: 0.8-3.7 pt past the right margin and a near-blank page on Property CF): fixed afterwards by excluding the Property CF sheet from the shared style (Property CF back to 7 pages, baseline restored; `pcf_print_test` 88/0).

## Known bugs / open items
1. `table_ratchet_test`: 3 failures, identical on `main` (screen rules keyed on column-count classes, status-label styling outside src/209, `!important` count); `audit/OUTSTANDING.md`.
2. CI section 131 hit its 1500 s limit once; unconfirmed cause (runner load).
3. Safari/WebKit unverified.
4. Reported earlier, not re-checked: large numbers in 131 px table boxes; KPI grid on phones; Property editor sub-tab wrapping on phones.
5. PDF: Final Decision page (13) empty space; Debt and Cash Flow page-by-page review; Safari PDF; `pdf_regression` is not in the CI audit (run by hand after print changes); `audit/pdf_baseline/` stores page pictures for the first 6 pages of each output; phone report preview text is small.
6. The commit that broke the phone Inputs table was never identified.
7. 261 merged/obsolete remote branches are listed in `docs/BRANCH_CLEANUP.md` but **not yet deleted** (the sandbox cannot delete branches): the owner runs `docs/delete_merged_branches.sh`. `claude/valuation-wiring` is kept (nothing to extract; delete when the owner agrees).

## Unfinished work
- Overview and Inputs sub-tabs: approved direction (Overview: Summary / Projects / Shortcuts & Detail; Inputs: All + one tab per group with entered counts, generated from the analysis type, All identical to today). Simplified preview sent, **not yet approved**; previews first, one page at a time.
- Guide confirm-and-apply (`bkGuideProp`) from the Ask intents work is untested.
- "Polish" pass: needs a specific proposed list approved first.
- Git tag `validation-baseline-2026-12` (on `eae16c7`) must be pushed by the owner (`git push origin validation-baseline-2026-12`); the sandbox cannot push tags.

## Next priorities
1. Mobile table-standardization pass (clears section 95).
2. Inputs tabs, then Overview tabs (previews first).
3. Confirm-and-apply tests for the Guide.
4. PDF items above; Safari verification.

## How to update this file
Change the "Now" and "Recently merged" rows when you merge, move fixed items out of "Known bugs", record test counts with the date, and note any decision in `DECISIONS.md`.
