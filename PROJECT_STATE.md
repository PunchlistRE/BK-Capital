# Project state (living document: update at the end of every change)

Last updated: 2026-12-06 against `main` = `d8c0af0`. Evidence for every number is in `AI_HANDOFF.md` (dated snapshot).

## Now
| Item | Value |
|---|---|
| `main` | `d8c0af0` (merge of #372) |
| Production | Vercel deployment of `d8c0af0`, state success (production deploys from `main` automatically) |
| Open PRs | none at the time of writing (the docs PR that adds this file may be open) |
| Build gate | `node build.js --check` and `--lint` pass |
| Full CI audit on `main` | Run 47712272568 (`5c109bd`) was cancelled (superseded). Run 47713705993 (`d8c0af0`) was still in progress when this was written: **result not known**; check `gh api repos/PunchlistRE/BK-Capital/actions/runs/47713705993`. |

## Test status on `main` (local, 2026-12-06)
Pass: `phone_layout` 28/0, `visual_polish` 13/0, `nav_keyboard` 31/0, `print_light` 16/0, `verify_stage1` 36/0, `design_tokens` 6/0, `field_widths` 10/0, `editor` 23/0, `table_fields` 6/0, `table_invariance` 8/0, `guide_types` 6/0.
Fail (pre-existing, also on the previous `main`): `table_standard` 72 checks / 4 failures, all "no column is crushed" at 390 px.

## Recently merged
- #370 `f16699c`: main audit fixes, Home card above list, form alignment.
- #371 `5c109bd`: sidebar sizing and status colors.
- #372 `d8c0af0`: Inputs page stacked cards on a phone.
- Earlier this session: #366 to #369 (PDF reports, editor widths).

## Known bugs / open audit items
1. 10 crushed columns at 390 px in other tables (list in `audit/OUTSTANDING.md`). Plan: one mobile table pass.
2. CI section 131 hit its 1500 s limit once (runtime is 654-757 s locally and on the earlier run); likely runner load, unconfirmed.
3. Safari/WebKit unverified.
4. Reported earlier, not re-checked: large numbers in 131 px table boxes; KPI grid alignment on phones; Property editor sub-tab wrapping on phones.
5. PDF: Final Decision page (13) empty space; Debt and Cash Flow page-by-page review; Safari PDF; `audit/pdf_baseline/` covers investor pages p1-p6 of 13 only; phone report preview text is small.
6. The commit that broke the phone Inputs table was never identified.

## Unfinished work
- Overview and Inputs sub-tabs: approved direction (Overview: Summary / Projects / Shortcuts & Detail; Inputs: All + one tab per group with entered counts, generated from the analysis type, All identical to today). Simplified preview sent, **not yet approved**; previews first, one page at a time.
- Ask the Guide intents: branch `claude/guide-ask-intents` (`343fd83`), `guideask_test` 35 checks / 3 failures (how-to title format); confirm-and-apply untested; not merged.
- "Polish" pass: needs a specific proposed list approved first.
- Git tag `validation-baseline-2026-12` (on `eae16c7`) must be pushed by the owner (`git push origin validation-baseline-2026-12`).
- Branch cleanup awaits the owner's decision: `docs/BRANCH_CLEANUP.md`.

## Next priorities
1. Confirm the full audit on `main` is green apart from section 95's known 4 assertions; resolve the section 131 timeout.
2. Mobile table-standardization pass.
3. Inputs tabs, then Overview tabs (previews first).
4. Fix and merge the Guide intents.
5. PDF items above.
6. Safari verification; owner pushes the tag; approve branch cleanup.

## How to update this file
Change the "Now" and "Recently merged" rows when you merge, move fixed items out of "Known bugs", record test counts with the date, and note any decision in `DECISIONS.md`.
