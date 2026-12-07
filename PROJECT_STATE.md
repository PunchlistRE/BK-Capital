# Project state (living document: update at the end of every change)

Last updated: 2026-12-07 against `main` = `bd8fa0a` (plus the docs PR that carries this file). Evidence is in `AI_HANDOFF.md` (final handoff section at the top).

## Now
| Item | Value |
|---|---|
| `main` | `bd8fa0a` (merge of #376); this docs change lands on top |
| Production | Vercel production deployment created for `bd8fa0a` at 02:25 UTC 12-07 (state verified below if filled) |
| Open PRs | none except the docs PR that adds this file, if still open |
| Build gate | `node build.js --check` and `--lint` pass |
| Full CI audit on `main` | Latest completed runs: `5bc9ab6` failed only section 95 (known); `8a87e72` failed 95, 07 (input flow, passes 3/3 locally, treated as a flake) and 112 (Scenarios, fixed by this change). Run 47735464945 on `bd8fa0a` was still in progress at 03:15 UTC 12-07: **result not known**; the run on the merge commit of this docs change follows it. Check `gh api "repos/PunchlistRE/BK-Capital/actions/runs?branch=main&per_page=3"` and read any failing section before assuming it is the known 95. |

## Test status (local, on the final merged build, 2026-12-07)
Pass: `print_years` 27/0, `print` 21/0, `print_light` 16/0, `print_parity` 11/0, `reports` 32/0, `summary` 73/0, `dev_reports` 16/0, `sources_uses` 25/0, `design_tokens` 6/0, `phone_layout` 28/0, `visual_polish` 13/0, `page_polish` 10/0, `table_fields` 6/0, `table_invariance` 8/0, `field_widths` 10/0, `verify_stage1` 36/0, `waterfall_summary` 19/0, `pdf_regression` 11 checked / 0 changed. Earlier on `main`: `guideask` 35/0, `guide_quick` 17/0, `guide_types` 6/0, `guide_card` 27/0, `guide_findings` 15/0, `guide_nav` 19/0, `nav_keyboard` 31/0, `editor` 23/0, `hub` 15/0.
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
