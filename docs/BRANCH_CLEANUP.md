# Remote branch inventory (2026-12-06, `main` = `d8c0af0`)

Method **[VERIFIED]**: `git fetch`, then for every remote branch other than `main`: (a) is its tip an ancestor of `origin/main`? (b) if not, does a merged PR exist whose head SHA equals the branch tip (a squash merge: the content is in `main`, the commits are not)? (c) otherwise it is listed below as "work not in main". Nothing was deleted. 258 branches in total.

| Class | Count | Meaning | Safe to delete? |
|---|---|---|---|
| A. Tip is an ancestor of `main` | 98 | fully merged by merge commit | yes (nothing unique) |
| B. Squash-merged: tip equals a merged PR's head | 152 | content is in `main` under a squash commit | yes, **[ASSUMPTION]** that nothing was pushed after the PR head (checked: tip SHA == PR head SHA) |
| C. Work not in `main` | 8 | see below | **no, not without the owner's decision** |

## C. Branches that hold work not in `main`

| Branch | Tip | What it holds | Notes |
|---|---|---|---|
| `claude/guide-ask-intents` | `343fd83` (2026-12-06) | Ask the Guide: how-to, diagnosis, definition answers | **Useful, unfinished.** `guideask_test` 35 checks, 3 failures (how-to title format). Not merged. |
| `claude/cf-whole` | `6b942d2` (2026-11-13) | Cash Flow print splitting, whole-dollar reports (WIP) | Parked WIP; may overlap the PDF work merged later. **[NOT VERIFIED whether superseded]** |
| `claude/ds-reports` | `863e80a` (2026-11-13) | Sheet PDFs/prints on one shared style from design tokens | No PR. Print system was later rebuilt (`src/167`). **[NOT VERIFIED whether superseded]** |
| `claude/print-unify` | `b8e6011` (2026-11-13) | One shared PDF/print style; includes a revert of PR #232 | No PR. Likely superseded. **[NOT VERIFIED]** |
| `claude/p1-1-nowrap` | `fead165` (2026-11-13) | "Text values wrap instead of overflowing" (Depreciation, Sources & Uses, Debt, IC Memo); baselines reverted pending owner approval | No PR. Owner approval of baselines was pending. **[NOT VERIFIED whether superseded]** |
| `claude/type-scale` | `4337816` (2026-12-05) | Fix for two audit failures from the type scale (phone brand name at 10 px; page polish expectation) | PR #342 merged earlier; this one commit is not matched by patch. **[NOT VERIFIED whether superseded: later sections 162-164 were fixed differently in #370]** |
| `claude/valuation-wiring` | `9aec2f1` (2026-11-05) | Property Valuation wired into the registry (314 commits, mostly merges from other branches) | Property Valuation shipped through other PRs (#275 and others). Almost certainly superseded. **[ASSUMPTION]** |
| `claude/rentroll-validation` | `2d0fcef` (2026-12-05) | a single merge commit ("Merge pull request #355") | `git cherry` shows no patch missing from `main`: nothing unique. Safe to delete **[VERIFIED by patch-id]** |

Before deleting any C branch, diff it against `main` (`git diff origin/main...origin/<branch>`).

## Commands (not run)

Delete a merged branch: `git push origin --delete <branch>` (or `gh api -X DELETE repos/PunchlistRE/BK-Capital/git/refs/heads/<branch>`; the refs API was blocked from the agent environment).

## A. Ancestor of `main` (98)

- claude/ai-explain
- claude/commercial-page
- claude/covenant-blank
- claude/covenant-validation
- claude/debt-refinements
- claude/debt-structure-validation
- claude/declutter
- claude/desktop-polish
- claude/dev-covenant-proposal
- claude/dev-stage-a
- claude/ds-foundation
- claude/e2e-polish-1
- claude/e2e-sweep-and-cleanup
- claude/engine-validation-inventory
- claude/fallback-labels
- claude/field-search
- claude/fit-all
- claude/fit-width
- claude/fix-main-after-342
- claude/fix-main-ui-test
- claude/fix-old-tests
- claude/fix-three-defects
- claude/footer-transparency
- claude/form-width-align
- claude/guide-2c
- claude/guide-card-fixes
- claude/guide-d
- claude/guide-finish
- claude/guide-lenses
- claude/guide-nav
- claude/guide-review
- claude/guide-start
- claude/guide-walkthrough
- claude/hold-optimizer-validation
- claude/home
- claude/hub-two-choices
- claude/inputs-index
- claude/inputs-phone-fix
- claude/kenyon-freeze
- claude/land-check
- claude/land-default
- claude/lease-validation
- claude/loan-sizing-rerecord
- claude/lockout-flag
- claude/lucid-sagan-9ylrg7
- claude/main-audit-fixes
- claude/main-green2
- claude/main-green3
- claude/mobile-polish
- claude/model-checks-1031-groundlease
- claude/model-checks-master-lease
- claude/model-defaults
- claude/om-freeze-clear
- claude/om-unit-statement
- claude/page-polish
- claude/pcf-print-argus
- claude/pdf-reports-2
- claude/pdf-style
- claude/pdf-summary
- claude/phase0-baselines
- claude/phase1-tables
- claude/phase2-controls
- claude/polish-a
- claude/polish-b
- claude/polish-batch-2b
- claude/polish-c
- claude/polish-pass
- claude/pref-reconcile
- claude/pref-treatments
- claude/pref-validation
- claude/print-y0
- claude/reconcile
- claude/reconcile2
- claude/recovery-guide-tables
- claude/register-tests
- claude/required-inputs
- claude/restore-main
- claude/roadmap-owner-plan
- claude/rollover-defaults
- claude/scenario-compare
- claude/sidebar-boxes
- claude/sidebar-restore
- claude/sources-uses-validation
- claude/status-markers
- claude/table-standard-sizing
- claude/tables-polish
- claude/takeout-refinance-validation
- claude/tax-defaults
- claude/tile-align
- claude/top-tabs-fit
- claude/ui-alignment-home
- claude/validation-certification
- claude/validation-next-plan
- claude/waterfall-validation
- claude/wf-hurdle-report
- claude/wf-pdf
- claude/wf-steps
- claude/zero-values

## B. Squash-merged, tip equals the merged PR head (152)

- claude/actuals (PR #156)
- claude/align-rules (PR #216)
- claude/analysis-registry (PR #86)
- claude/argus-devcf (PR #130)
- claude/argus-lease (PR #129)
- claude/argus-pages (PR #127)
- claude/argus-pv (PR #128)
- claude/argus-reports (PR #122)
- claude/argus-reports-2 (PR #141)
- claude/ask-width (PR #181)
- claude/banner (PR #157)
- claude/banner-glass (PR #188)
- claude/banner-order (PR #167)
- claude/business-analysis (PR #280)
- claude/capital-measure-names (PR #136)
- claude/capital-measures (PR #112)
- claude/chart-label-fix (PR #98)
- claude/ci-fast (PR #176)
- claude/ci-single-audit (PR #138)
- claude/collab (PR #168)
- claude/comprehensive (PR #278)
- claude/debt-structure (PR #272)
- claude/dev-debt-pages (PR #132)
- claude/dscr-names (PR #144)
- claude/emphasis-tiers (PR #135)
- claude/engine-decisions (PR #145)
- claude/equity-partners (PR #257)
- claude/field-widths (PR #118)
- claude/final-checks (PR #195)
- claude/final-fixes (PR #178)
- claude/final-polish (PR #186)
- claude/fit-home (PR #222)
- claude/fix-main-ci (PR #139)
- claude/footer-print (PR #194)
- claude/footer-transparent (PR #234)
- claude/full-width (PR #183)
- claude/funding-reconciliation (PR #111)
- claude/gd-align (PR #171)
- claude/guide-2 (PR #161)
- claude/guide-ask (PR #149)
- claude/guide-c (PR #221)
- claude/guide-cleanup (PR #217)
- claude/guide-depth (PR #150)
- claude/guide-fixes (PR #269)
- claude/guide-paths (PR #166)
- claude/guide-plus (PR #160)
- claude/guide-quick (PR #151)
- claude/guide-types (PR #175)
- claude/hdr-email (PR #170)
- claude/header-polish (PR #97)
- claude/hold-analysis (PR #277)
- claude/impl-all (PR #218)
- claude/impl-om (PR #219)
- claude/import-align (PR #254)
- claude/import-ferry-fix (PR #96)
- claude/import-review (PR #259)
- claude/inflation-clarity (PR #120)
- claude/ingest-core (PR #114)
- claude/ingestion-assessment (PR #115)
- claude/input-columns (PR #270)
- claude/inputs-cleanup (PR #101)
- claude/investor-pdf (PR #155)
- claude/kenyon-check (PR #266)
- claude/key-fill-blue (PR #123)
- claude/key-fill-gold (PR #125)
- claude/kpi-bar (PR #256)
- claude/lease-audit-v2 (PR #140)
- claude/lease-rollover (PR #146)
- claude/main-polish (PR #116)
- claude/margins (PR #172)
- claude/merge-nov06 (PR #143)
- claude/mezz-pref (PR #273)
- claude/nav-merge (PR #153)
- claude/navigation (PR #152)
- claude/one-import (PR #148)
- claude/one-page-summaries (PR #180)
- claude/optimizer (PR #274)
- claude/pack-editor (PR #211)
- claude/pack-rows (PR #213)
- claude/page-tabs (PR #134)
- claude/pdf-3 (PR #220)
- claude/pdf-align (PR #189)
- claude/pdf-align2 (PR #190)
- claude/pdf-holds (PR #198)
- claude/pdf-onepage (PR #206)
- claude/pdf-polish-3 (PR #201)
- claude/pdf-polish-4 (PR #202)
- claude/pdf-polish-5 (PR #203)
- claude/pdf-polish-6 (PR #204)
- claude/pdf-polish-7 (PR #205)
- claude/pdf-subtabs (PR #174)
- claude/phone-touch (PR #271)
- claude/photo-fit (PR #187)
- claude/photo-legend (PR #184)
- claude/polish-2 (PR #229)
- claude/polish-3 (PR #200)
- claude/polish-align (PR #163)
- claude/polish-align2 (PR #164)
- claude/polish-all (PR #173)
- claude/polish-everything (PR #185)
- claude/polish-phone (PR #165)
- claude/polish-review (PR #207)
- claude/polish-review-2 (PR #208)
- claude/portfolio-analysis (PR #279)
- claude/portfolio-cf (PR #260)
- claude/portfolio-consolidated-irr (PR #85)
- claude/portfolio-fit (PR #255)
- claude/price-caps (PR #258)
- claude/price-suggest (PR #250)
- claude/price-suggest-5 (PR #251)
- claude/price-units (PR #252)
- claude/property-valuation (PR #102)
- claude/qa-na (PR #131)
- claude/quick-fixes (PR #133)
- claude/refinance-analysis (PR #100)
- claude/registry-part2 (PR #99)
- claude/report-portfolio (PR #264)
- claude/report-rebuild (PR #249)
- claude/report-review (PR #265)
- claude/report-style (PR #117)
- claude/report-tables (PR #215)
- claude/reports-dev (PR #267)
- claude/reports-pdf (PR #154)
- claude/reserves (PR #162)
- claude/sens-colors (PR #210)
- claude/sens-redgreen (PR #212)
- claude/shared-loan-sizing (PR #113)
- claude/sharing (PR #169)
- claude/small2 (PR #177)
- claude/source-data (PR #261)
- claude/subtab-scroll (PR #126)
- claude/subtab-shape (PR #121)
- claude/subtabs (PR #158)
- claude/subtabs-cells (PR #263)
- claude/tab-spacing (PR #253)
- claude/test-fixes (PR #262)
- claude/toptabs (PR #159)
- claude/tornado-colors (PR #214)
- claude/units-split (PR #119)
- claude/val-engine (PR #191)
- claude/val-irr (PR #196)
- claude/val-target (PR #193)
- claude/val-workspace (PR #192)
- claude/valuation-model (PR #275)
- claude/valuation-wiring-on-main (PR #124)
- claude/value-add (PR #147)
- claude/verify-print (PR #182)
- claude/vigilant-mccarthy-cytqve (PR #1)
- claude/visual-polish (PR #137)
- claude/waterfall-guide (PR #209)
- claude/wf-report (PR #199)
- claude/width-final (PR #179)
