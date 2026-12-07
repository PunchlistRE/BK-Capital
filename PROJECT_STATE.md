# Project state (living document: update at the end of every change)

Last updated: 2026-12-07 against `main` = `fcd80e4`. Evidence is in `AI_HANDOFF.md` (final handoff section at the top).

## Now
| Item | Value |
|---|---|
| `main` | `fcd80e4` (merge of #379); the closing docs commit lands on top with `[skip ci]` (docs only, no audit or deploy for it) |
| Production | Vercel production deployment of `fcd80e4`, state **success** (created 03:29 UTC 12-07, read from the deployments API) |
| Open PRs | none |
| Build gate | `node build.js --check` and `--lint` pass |
| Full CI audit on `main` | **Pending, not verified.** Run **47742770900** on `fcd80e4` (queued behind run 47741279806 on `0b667bb`, in progress when this was written; neither had a result). Do not assume green or red: read the runs (`gh api "repos/PunchlistRE/BK-Capital/actions/runs?branch=main&per_page=5"`) and the failing sections in the job log. Completed runs for reference: `5bc9ab6` failed only section 95; `8a87e72` failed 95, 07 (input flow, passed 3 of 3 locally, treated as a timing flake: watch it) and 112 (fixed in #377); `bd8fa0a` failed 95, 112 (fixed) and 137 Property CF print (fixed in #379: the shared PDF style now stands down on that sheet, `pcf_print_test` 88/0). **Expected outstanding failure: section 95 only** (`table_standard_test`, 72 checks, 4 failures, "no column is crushed" at 390 px; the 10 columns are in `audit/OUTSTANDING.md`). Anything else failing is new. Targeted suites on `fcd80e4` were run locally and pass (list below); the full audit was deliberately not waited for at the owner's instruction. |

## Test status (local, on the final merged build, 2026-12-07)
Pass: `print_years` 27/0, `print` 21/0, `print_light` 16/0, `print_parity` 11/0, `reports` 32/0, `summary` 73/0, `dev_reports` 16/0, `sources_uses` 25/0, `design_tokens` 6/0, `phone_layout` 28/0, `visual_polish` 13/0, `page_polish` 10/0, `table_fields` 6/0, `table_invariance` 8/0, `field_widths` 10/0, `verify_stage1` 36/0, `waterfall_summary` 19/0, `pdf_regression` 11 checked / 0 changed, `pcf_print` 88/0, `scenarios` 45/0 (these on the final build `fcd80e4`). Earlier on `main`: `guideask` 35/0, `guide_quick` 17/0, `guide_types` 6/0, `guide_card` 27/0, `guide_findings` 15/0, `guide_nav` 19/0, `nav_keyboard` 31/0, `editor` 23/0, `hub` 15/0.
Fail (known, tracked in `audit/OUTSTANDING.md`): `table_standard` 72 checks / 4 failures, all "no column is crushed" at 390 px.

## Recently merged (this and the previous session)
- #370 `f16699c` main audit fixes, Home card above list, form alignment. #371 `5c109bd` sidebar sizing/status colors. #372 `d8c0af0` Inputs stacked cards on a phone.
- #373 `5bc9ab6` docs: handoff and project knowledge system.
- #374 `8a87e72` Ask the Guide intents (how-to, diagnosis, definitions) with the test updated. The full audit on it then showed section 112 (Scenarios) failing for the same reason (a how-do-I question now answers as "How to: <topic>"): fixed in the final handoff PR (`scenarios_test` 45/0). Section 07 (input flow) failed once in CI and passed 3 of 3 locally (17/0): treated as a timing flake, watch it.
- #375 `9c2081f` cf-whole (whole-dollar Cash Flow and S&U), p1-1-nowrap (Waterfall Report wrapping), type-scale.
- #376 `bd8fa0a` ds-reports and print-unify (shared PDF style `src/143z`), PDF baselines updated. The full audit on it failed section 137 (`pcf_print_test`: 0.8-3.7 pt past the right margin and a near-blank page on Property CF): fixed afterwards by excluding the Property CF sheet from the shared style (Property CF back to 7 pages, baseline restored; `pcf_print_test` 88/0).

## Known bugs / open items
1. 10 crushed columns at 390 px in other tables (`audit/OUTSTANDING.md`); plan: one mobile table-standardization pass.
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
