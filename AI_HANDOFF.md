# AI handoff: BK Capital (Punchlist Capital underwriting platform)

## FINAL HANDOFF, 2026-12-07 (read this section first; the rest of this file is the 2026-12-06 snapshot)

**Start here:** `CLAUDE.md` (startup briefing) -> `PROJECT_STATE.md` -> `ARCHITECTURE.md` dependency map. Verify, do not trust: if a document and the code disagree, check which is right and fix the document.

**State [VERIFIED 2026-12-07]**
- `main` = `fcd80e4` (merge of #379). No old work is stranded: every branch with unique work was integrated or reviewed (record: `docs/BRANCH_CLEANUP.md`). Remaining old branch: `claude/valuation-wiring` (nothing to extract). 261 merged branches are still on the remote because the sandbox cannot delete them: the owner runs `docs/delete_merged_branches.sh` (tip SHAs recorded for restore); also delete `claude/pcf-print-fix`, `claude/branch-cleanup-script` and `claude/session-close` by hand (not in the script).
- Merged since the 12-06 snapshot: #373 docs, #374 Ask the Guide intents (test updated), #375 cf-whole + p1-1-nowrap + type-scale, #376 ds-reports + print-unify (shared PDF style 143z; PDF baselines updated with the owner's approval), then a follow-up fix after the full audit showed section 137 failing on Property CF (the shared style now stands down on that sheet; Property CF is 7 pages again).
- Full CI audit on `main`: **Pending, not verified.** Run **47742770900** on `fcd80e4` (queued behind run 47741279806 on `0b667bb`, in progress when this was written; neither had a result). Do not assume green or red: read the runs (`gh api "repos/PunchlistRE/BK-Capital/actions/runs?branch=main&per_page=5"`) and the failing sections in the job log. Completed runs for reference: `5bc9ab6` failed only section 95; `8a87e72` failed 95, 07 (input flow, passed 3 of 3 locally, treated as a timing flake: watch it) and 112 (fixed in #377); `bd8fa0a` failed 95, 112 (fixed) and 137 Property CF print (fixed in #379: the shared PDF style now stands down on that sheet, `pcf_print_test` 88/0). **Expected outstanding failure: section 95 only** (`table_standard_test`, 72 checks, 4 failures, "no column is crushed" at 390 px; the 10 columns are in `audit/OUTSTANDING.md`). Anything else failing is new. Targeted suites on `fcd80e4` were run locally and pass (list below); the full audit was deliberately not waited for at the owner's instruction.
- Known failing: only section 95 (`table_standard_test`, 4 assertions "no column is crushed" at 390 px; 10 columns listed in `audit/OUTSTANDING.md`). Deliberately deferred to one mobile table-standardization pass.
- Not verified: Safari/WebKit; the Guide confirm-and-apply path; large numbers in 131 px boxes, KPI grid on phones, Property editor sub-tab wrapping (reported earlier, not re-checked).

**Owner's working rules (full list in `CLAUDE.md` and `DECISIONS.md`):** edit `src/` not `index.html` and run `node build.js`; no unrelated changes; separate visual from calculation changes; never weaken a test; show previews before design changes; report real test counts; no merging or deploying without approval (the owner may say "merge"); never push to `main`; keep the owner's name and email private.

**Production [VERIFIED]:** Vercel deployment of `fcd80e4` state success (03:29 UTC 12-07).

**Needs the owner:** approve the Inputs tabs preview; decide about deleting `claude/valuation-wiring`; push the git tag `validation-baseline-2026-12` (on `eae16c7`; the sandbox cannot push tags); decide the CI section 131 timeout; approve a "polish" list.

**Next priorities:** mobile table-standardization pass; Inputs tabs then Overview tabs (previews first); Guide confirm-and-apply tests; PDF review items and Safari verification.

**Tooling limits:** `gh api` REST only (no GraphQL, no `gh pr`); no tag/refs API; no WebKit; foreground `sleep` blocked (use background loops with log files); some suites take 6-10 minutes (`guideask_test` 356 topics at 1.5 s each, `table_standard_test`, `table_fields_test`): run them in the background, never kill them early and call it a timeout.

---

> **This file is a dated snapshot with full evidence.** The living documents are `CLAUDE.md` (startup briefing), `PROJECT_STATE.md`, `ARCHITECTURE.md`, `DECISIONS.md`, `DESIGN_SYSTEM.md` and `PROJECT_BIBLE.md`; a new session reads those, not this file, unless it needs the evidence.

Written 2026-12-06 for the next AI (or engineer) taking over development. Read this first, then `ROADMAP.md`, `src/README.md` and `audit/README.md`.

**How to read this document.** Items marked **[VERIFIED]** were observed directly in this session (a command run, a CI log read, a screenshot taken) and the evidence is named. Items marked **[ASSUMPTION]** or **[NOT VERIFIED]** were not checked and must be confirmed before relying on them. Nothing here is guessed silently.

---

## 1. Status at a glance

| Item | Value |
|---|---|
| Repository | `PunchlistRE/BK-Capital` (GitHub), default branch `main` |
| `main` at the time of writing | `d8c0af0` "Merge pull request #372 from PunchlistRE/claude/inputs-phone-fix" **[VERIFIED: `git log origin/main`]** |
| Production (Vercel) | deployment of `d8c0af0`, state `success` **[VERIFIED: GitHub deployments API]**. Production deploys automatically from `main`. |
| Open PRs | none **[VERIFIED: pulls API, state=open]** after #371 and #372 merged |
| Production build | `node build.js --check` and `node build.js --lint` pass on `d8c0af0` (274 parts, 4,679,507 chars) **[VERIFIED]** |
| Full CI audit on `main` | see section 9 (results of the runs on `5c109bd` and `d8c0af0`) |

The site is a single static file, `index.html`, built from `src/`. There is no server of our own; cloud save and sign-in use Supabase (section 2).

---

## 2. Architecture and technology stack

- **One committed file, `index.html` (about 4.7 MB), built from 274 parts in `src/`.** `src/manifest.json` lists the parts in order with the exact opening and closing tags of each; `node build.js` concatenates them. **Edit `src/`, never `index.html`.** Always run `node build.js` and commit both. CI runs `node build.js --check` (committed `index.html` equals what `src/` builds) and `node build.js --lint` (every part compiles; every file in `src/` is in the manifest). **[VERIFIED]**
- **Load order is the architecture.** Parts are named `NNN-<id>.js|css|html`. Later scripts wrap and override earlier ones (for example `src/240-bk-hub.js` wraps the Home renderer from `src/140-bk-v29230-home.js`). CSS cascade follows the same order. Older rules often use `!important`; overriding them needs a prefix such as `html body #viewport ...` or `:not(#x)` to add specificity.
- **No framework, no bundler, no npm runtime dependencies.** Plain browser JavaScript on the global scope; rendering is string-building into `#viewport`. Fonts: Inter. **[VERIFIED: no package.json in the repo root]**
- **Backend:** Supabase (auth gate and cloud save), adapter in `src/040-bk-v297-supabase-adapter.js`, sign-in gate `src/113-bk-v30-auth-gate.js`; migrations in `docs/BK_Capital_V35_Documents_Migration.sql` and `docs/BK_Capital_V36_Sharing_Migration.sql`. **[VERIFIED: files exist; the live database schema was not inspected.]** Everything computes in the browser; deal figures do not leave it unless the user saves to the cloud. A standing rule says no real AI provider receives deal data without separate approval (`ROADMAP.md`, Standing rules).
- **Hosting:** Vercel, production from `main`. Preview deployments per branch. **[VERIFIED: deployments API shows Production and Preview entries.]** A free-tier deploy cap has blocked deploys before **[ASSUMPTION: from an earlier session; not re-checked]**.
- **Tests:** about 235 files in `audit/` (Node + Playwright/Chromium scripts and Python reference models), run in 168 sections by `audit/run_all.sh` / `audit/run_parallel.py`. See section 8.
- **Engine and registry.** Financial engines are plain functions in the global scope (monthly engine `src/029-bk-functional-v20-monthly-engine.js`, lease engine `025`, debt `046`/`080`/`190`/`214`, waterfall `045`/`205`, tax/depreciation `077`-`079`/`125`, valuation `202`/`203`, business `132`/`220`, hold `218`, portfolio `219`/`239`). The **analysis registry** (`src/139a`-`139h`, global `BKReg`) declares each analysis type: fields, workflow, metrics, summary, sections, reports, rules, checks. The sidebar, top tabs, Inputs index, completion status, Guide and checks all read from it. Eight analyses are live: valuation, acquisition, development, refinance, hold, comprehensive, portfolio, business **[VERIFIED: `BKReg.analyses()` filtered by `live`; each opens, its sidebar pages all have renderers and open without page errors]**.

---

## 3. Major features and how they work

1. **Home / hub (`src/240-bk-hub.js` wraps `src/140`).** Project list (`.hub-row`, fixed grid columns so every row's status chip and bar start at the same x), New analysis wizard (analysis type, Guided Autopilot vs Manual, name, documents or start). The open project's card (`.pl-toolbar` + `.pl-hero`) sits **above** the list; Next step, Review checklist, Go to and Notes follow below it (`splitCur`).
2. **Inputs.** Section editor (`src/153`/`154`: tabs Property, Market, Revenues, Expenses, Tenants, Investment, Valuation, each with sub-tabs, `.ae-form` label-and-value forms) and the **Inputs Index** (`src/221`/`222`: every input grouped with entered / needed status, optional and not-applicable folds, `bkInputsIndex()`).
3. **Field widths and alignment.** `src/188` sets `data-bk-w` (s/m/l/c) and, in forms, `data-bk-al` (l/r); `src/189` sizes by them (form boxes 266 px × 30 px on desktop; table value column 148 px on `bk-grid4` pages without drop-downs). Convention: **numbers right, text/dates/choices left.**
4. **Import and ingestion** (`src/137`, `139`, `183`, `185*`, `193`): OM, T-12, rent roll, listing PDFs read first; the user confirms what was found.
5. **Engines and statements:** monthly operating engine, lease engine, development schedule/draws/Gantt, debt structures (loan types, SOFR, mezzanine, preferred equity), waterfall, refinance, after-tax (MACRS), sensitivity, scenarios, reverse solve, deal optimizer, hold vs sell, portfolio and portfolio compare, business valuation.
6. **Guide** (`src/158`, `168`, `174`, `223`, `242*`): guided input walk (Quick/Standard/Full), confirm-and-apply (`bkGuideProp`), Ask the Guide (`bkAsk`, topic matching), deal findings (`bkDealFindings`, re-runs the engine on a copy to rank assumptions). The 12 Guide suites passed on `main` earlier this session **[VERIFIED at the time; not re-run on `d8c0af0` except `guide_types_test`, below]**.
7. **Reports and PDF** (`src/145` investor report `bkReportHTML()`, `155`/`156`, `167` print system, `195` report pack): investor PDF (13 pages), page PDFs, report preview overlay `#pl-report`; print uses `@page` margin boxes (logo, name, "Page X of Y"), Chromium 131+ assumed.
8. **Sidebar (`src/194-bk-nav.js`, `243-bk-pagestatus.js`, `252-bk-rail-size.css`).** Groups and pages come from the registry, filtered by analysis type. Status squares (completed green `#1a9650`, in progress navy `#1f4f9f`, needs review amber `#f5a81c`, not started grey `#848c95`, N/A dashed) are 9.3 px; text sizes are the pre-5-December sizes (page names 12.5 px).
9. **Mobile** (`src/250-bk-mobile-polish.css`, `251-bk-mobile-nav.js`, `108`): bottom bar and More sheet, stacked table rows (`bk-m-stack`), scrolling schedules (`bk-m-scroll`).
10. **Model Checks, Assumptions Inventory, Version History, Source Lineage, Storage Lifecycle, Data Export, Cloud Sync** (Model & Data group).

---

## 4. Recent changes (this session, all on `main`)

Merged PRs, in order (merge commits **[VERIFIED: GitHub]**):

| PR | Merge commit | Content |
|---|---|---|
| #366, #367, #368, #369 | (merged earlier in the session; `main` reached `25607d5`) | PDF report fixes (empty pages enlarged, phone preview toolbar, sparse pages), editor/table width work, Safari-width work |
| #370 | `f16699c` | Main audit fixes (desktop-only form flex width; 148 px table value column excludes tables with drop-downs; print footer logo clear of the margin ring; nav focus on phone; phone form drop-down padding; Depreciation Assumptions note on its own line at 390 px); Home: project card above the list, fixed row columns; form alignment (numbers right, text/dates/choices left); `audit/OUTSTANDING.md` |
| #371 | `5c109bd` | Sidebar: pre-5-December type sizes restored (`src/252`); status squares 7% smaller with new colors; status tag without bullet, text centered; `verify_stage1_test` now measures the navy square's light ring |
| #372 | `d8c0af0` | Inputs page on a phone: stacked card rows; first column 286 px wide (was collapsed to one letter) |

Why #372 existed: the Inputs Index tables were broken on a phone on `main` before today (crushed first column) **[VERIFIED: rendered `25607d5` and a pre-5-December build side by side]**. The commit that introduced it was **not identified** (not bisected).

---

## 5. Outstanding bugs and known test failures

Separate **existing** failures from **new** ones. Nothing below was introduced by this session's final merges as far as the evidence shows, but see the caveats.

1. **`table_standard_test`: "no column is crushed" at 390 px, 4 assertions (acquisition and development, light and night).** 10 crushed columns per deal, in tables outside the Depreciation Assumptions table that #370 fixed: Depreciation → Allocation Without Cost Segregation; Debt → Sizing Constraints / Construction Facility Sizing; Returns → Key Economics at Exit; Sponsor CF → Project Economics, Development-Deal Sponsor Fees; Reverse Solve → Solve A; IC Memo → Break-Even and Stress Cushions. Full list in `audit/OUTSTANDING.md`. The same check failed on `main` before this session's work (13 crushed columns). **[VERIFIED locally on `25607d5` and on the #370 branch; CI section 95 fails in the full audit on `f16699c` and `25607d5`.]** Plan: one dedicated mobile table-standardization pass; do not fix column by column.
2. **Section 131 "Guide every input" timed out at 1500 s in CI on `f16699c`** (it took 757 s on `25607d5`). Locally the section's command (`node audit/guide_types_test.js index.html`) takes 654 s on `25607d5` and 656 s on current `main`, both passing **[VERIFIED]**. Conclusion: **not a code regression; CI runner load** **[ASSUMPTION: the cause is runner contention]**. Consider raising the per-section timeout in `audit/run_parallel.py` or splitting the test.
3. **Ask the Guide (`claude/guide-ask-intents`, `343fd83`), unmerged:** `audit/guideask_test.js` 35 checks, **3 failures**: "how do I model NNN recoveries", "how do I change the preferred return", "how do I set the management fee" each return an extra "/ <second topic>" in the how-to title, so the expected topic title no longer matches **[VERIFIED: `/tmp/ga/guideask.log`, run on that branch]**. Fix the title format or the test (with the reason written down), then re-run. The confirm-and-apply flow (`bkGuideProp`) was **not tested** for this feature.
4. **Safari/WebKit is not verified.** No WebKit in the test environment. The Safari width fix for editor forms is unconfirmed; earlier screenshots from the owner showed edges aligned at one column but text alignment inconsistent before the alignment work. **[NOT VERIFIED]**
5. **Large numbers in the 131 px table input boxes**, **KPI grid alignment on phones**, **Property editor sub-tab wrapping on phones**: reported earlier, not re-checked after the merges. **[NOT VERIFIED]**
6. **PDF items still open (from the owner's list):** the Final Decision page (page 13) has empty space; Debt and Cash Flow pages not reviewed page by page; PDF rendering in Safari untested; `audit/pdf_baseline/` stores only investor pages p1-p6 of 13 (confirm comparisons are accurate; **do not update baselines without owner approval**); the phone report preview text is small (needs a mobile viewing experience, not a shrunken Letter page).
7. **The commit that broke the phone Inputs table was never identified** (see section 4).

---

## 6. Open PRs and unfinished work

**Open PRs: none** **[VERIFIED]**.

Unfinished work (not started or not merged):

- **Overview and Inputs sub-tabs (designed, owner approved the direction, NOT built).** Approved scope: Overview three tabs (Summary: project card, Next step, Review checklist; Projects: list and New analysis; Shortcuts & Detail: Go to, Certification and module detail, Model notes). Inputs group tabs generated from the analysis type: All, Property, Revenue, Expenses, Debt, Tax, Investors, Returns, each with the entered count ("Debt 8 of 17"); All must behave exactly like today's Inputs Index; keep the collapsible sections; do not duplicate the sidebar; usable on a phone (scrolling strip, no squeezed labels). The owner found the first preview "so busy": the revised preview removes the chip row (`.bk-ix-chips`), the status squares inside tabs, and uses a plain label with a light grey count. **The owner has not yet approved the simplified preview.** The owner requires **previews first, then implementation, each page separately**, then navigation, mobile-layout and input-validation tests. The previews were throwaway prototypes injected with Playwright (not in the repo).
- **Guide: three answer behaviors** (how-to steps, diagnosis, definitions): implemented on branch `claude/guide-ask-intents` (`343fd83`), **unmerged, 3 failing assertions** (section 5.3).
- **"Polish everything / BlackRock-model look":** the owner asked for it; it was held as too open-ended. A specific list should be proposed for approval, not started.
- **Desktop neutral styling:** the owner wants consistent, restrained styling across the platform, to be revisited separately; Home keeps its existing look ("Leave it as it was. No redesign."); sidebar tags and amber step chips stay for now.
- **Git tag `validation-baseline-2026-12`** (points to `eae16c7`, **[VERIFIED earlier]**) could not be pushed from this environment (the proxy blocks tag pushes). **The owner must run `git push origin validation-baseline-2026-12` from their own checkout** (or recreate it on `eae16c7`).
- Branches holding work not in `main` are listed in `docs/BRANCH_CLEANUP.md`.

---

## 7. Important files

| Path | Purpose |
|---|---|
| `build.js`, `src/manifest.json`, `src/README.md` | Build from parts; `--check`, `--lint` |
| `index.html` | The built, committed, deployed file (never edit by hand) |
| `src/139a`-`139h` | Analysis registry (`BKReg`) |
| `src/154-bk-v29380-editor.js`, `153-...css` | Section editor (`bkEdSub`, `bkEdGo`, `ae-*` classes) |
| `src/188-bk-field-widths.js`, `189-...css` | Field widths and form alignment |
| `src/110`/`111`, `108`, `209` | Table cell authority (`--bk-cw`), responsive table system (`bk-m-stack`), table standard |
| `src/221`/`222` | Inputs Index (and phone stacked rows) |
| `src/240-bk-hub.js` | Home hub, project list, new-analysis wizard, `splitCur` |
| `src/194-bk-nav.js`, `243-bk-pagestatus.js`, `252-bk-rail-size.css`, `251-bk-mobile-nav.js` | Sidebar, status squares, mobile nav |
| `src/167-bk-print.js`, `145-...report.js`, `195-...report-pack.js` | Print/PDF and investor report |
| `src/158`, `174`, `223` | Guide, Ask the Guide, deal findings |
| `src/007-style.css` | Design tokens (`--ds-*`, status colors `--ds-st-*`) |
| `audit/run_all.sh`, `audit/run_parallel.py`, `audit/README.md` | Audit sections and runner |
| `audit/OUTSTANDING.md` | Open audit items |
| `audit/pdf_baseline/`, `audit/pdf_regression.js` | PDF regression baselines (do not update without owner approval) |
| `audit/design_tokens_baseline.json` | Ratchet on distinct colors/tokens; new color literals fail `design_tokens_test` |
| `.github/workflows/audit.yml` | CI: quick audit on PRs (about 5 min), full audit on push to `main`, nightly, on demand |
| `ROADMAP.md`, `docs/ENGINE_VALIDATION.md`, `docs/VALIDATION_*.md`, `docs/design-audit.md`, `docs/design-system.html` | Roadmap, validation record, design decisions |
| `docs/BRANCH_CLEANUP.md` | Remote branch inventory and safe-to-delete lists |

---

## 8. Testing commands and validation procedure

- Build gate: `node build.js --check && node build.js --lint`
- Runner self-checks: `python3 audit/run_parallel.py --check && python3 audit/run_parallel.py --selftest`
- One suite: `node audit/<name>_test.js index.html` (prints `N checks, M failures`). Needs Playwright with Chromium (`PLAYWRIGHT_MODULE=<path>`, optional `CHROMIUM_PATH`), `poppler-utils` (print tests), and the Inter font (`fonts-inter`), or layout checks give false failures.
- Full audit: `python3 audit/run_parallel.py --workers 4 --logs all --out <dir>` (about 45 min in CI; 168 sections). Quick set: `--only "$QUICK"` (the `QUICK` pattern is in `audit/../.github/workflows/audit.yml`).
- **The PR quick audit does not include every section.** Notably `table_standard_test` (section 95) runs only in the full audit on `main`; a green PR does not prove it passes. Check the main run after merging.
- Suites most relevant to layout work: `phone_layout_test`, `visual_polish_test`, `table_standard_test`, `table_fields_test`, `table_invariance_test`, `field_widths_test`, `editor_test`, `nav_keyboard_test`, `print_light_test`, `verify_stage1_test`, `design_tokens_test`.
- **Procedure for any UI change:** edit `src/`, `node build.js`, screenshot desktop (1440) and phone (390) with Playwright, run the suites above, compare to `main` for anything that fails (a failure that also fails on `main` is pre-existing), and report exact check counts. Do not call work complete from an assumption.

---

## 9. Verified results for the consolidated `main` (`d8c0af0`)

Run locally against `index.html` built from `d8c0af0` **[VERIFIED]**:

| Suite | Result |
|---|---|
| `node build.js --check` / `--lint` | pass |
| `phone_layout_test` | 28 checks, 0 failures |
| `visual_polish_test` | 13 checks, 0 failures |
| `nav_keyboard_test` | 31 checks, 0 failures |
| `print_light_test` | 16 checks, 0 failures |
| `verify_stage1_test` | 36 checks, 0 failures |
| `design_tokens_test` | 6 checks, 0 failures |
| `field_widths_test` | 10 checks, 0 failures |
| `editor_test` | 23 checks, 0 failures |
| `table_fields_test` | 6 checks, 0 failures (286 s) |
| `table_invariance_test` | 8 checks, 0 failures (135 s). These two had been recorded as "timed out, unverified"; run with no tight time limit they complete and pass. |
| `table_standard_test` | 72 checks, **4 failures**: all "no column is crushed" at 390 px (section 5.1), identical to the pre-existing failures |
| `guide_types_test` (CI section 131) | 6 checks, 0 failures (656 s) |

Layout measurements on `d8c0af0` (Playwright, Chromium) **[VERIFIED]**: phone 390 px, Inputs Index Debt group first column **286 px**, no horizontal page overflow; desktop 1440 px, first column 413 px; Home: project card above the list on both, status chips at one x on every row (843 px desktop, 55 px phone); sidebar status squares 9.3 px, navy `rgb(31, 79, 159)`, page names 12.5 px; 0 page errors on both.

CI (GitHub Actions) **[VERIFIED from logs]**:
- `f16699c` (merge of #370): full audit **failed**: section 95 (Table standard, the known crushed columns) and section 131 (timeout 1500 s). All other sections passed.
- `25607d5` (earlier): failed 95, 128, 162, 163, 164; 128/162/163/164 were fixed by #370.
Run 47712272568 (`5c109bd`) was cancelled (superseded). Run 47713705993 (`d8c0af0`) was still in progress when this was written: **result not known**; check `gh api repos/PunchlistRE/BK-Capital/actions/runs/47713705993`.

---

## 10. Design standards and established decisions

- **Alignment:** numbers right-aligned; dates, text and choices left-aligned; consistent financial formatting. Do not invent a new alignment philosophy; the owner rejected that explicitly.
- **Home:** keep it as it is (no redesign). The active project card sits above the project list.
- **Sidebar:** pre-5-December sizing; keep the status tags and amber step chips; navy "In Progress" is the owner's choice (its light ring carries the contrast).
- **Styling direction:** restrained and neutral, consistent across the platform (not a mix of colored and neutral controls); owner rejected all colored/gimmicky Home restyles.
- **Safari/Chrome:** the product must work in any browser; most users use Chrome. Safari cannot be verified here; do not claim it.
- **Financial logic:** never change calculations, labels or model logic while doing visual work. Separate visual fixes from calculation or validation changes. A populated field is not an approved assumption; no silent defaults.
- **Tests:** never weaken or delete tests; if an expectation is stale, update it with the reason written down. Identify the exact failing assertion from CI before changing anything. Do not update PDF baselines without owner approval. `design_tokens_test` blocks new color literals: reuse existing tokens/colors.
- **Previews before implementation** for design changes the owner has not specified; the owner's patience for over-built, busy, or unrequested redesigns is zero.

---

## 11. Development workflow and restrictions

- Work on a branch; **do not push to `main` directly.** Open a PR only when asked. **Do not merge or deploy without the owner's approval**; merging to `main` triggers the Vercel production deploy automatically.
- This environment: `gh api` REST only (GraphQL refused; GitHub MCP retired); git tag pushes and the refs-API are blocked by the proxy; there is no WebKit; foreground `sleep` is blocked (use background `until` loops).
- Commit attribution used here: commits end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and a `Claude-Session:` line; PR bodies end with the "Generated with Claude Code" line and the session URL.
- Report actual test results, not assumptions. Do not merge incomplete, unverified or conflicting work to clear a list. The owner follows along on a phone/desktop app and values short, specific status.
- Treat the owner's name and email as private; do not put them in external requests.

---

## 12. Recommended next priorities

1. Watch the full audit on `main` (`d8c0af0`); decide on section 131's timeout (raise it or split the test) and confirm section 95's failure is only the known 4 assertions.
2. **Mobile table-standardization pass** for the 10 crushed columns (one pass, one standard, not column by column); target `table_standard_test` 0 failures.
3. (Done) `table_fields_test` and `table_invariance_test` were verified passing on `d8c0af0` (section 9).
4. **Inputs tabs, then Overview tabs** per section 6, previews first (the owner has not approved the simplified preview).
5. Fix `claude/guide-ask-intents` (3 assertions), test the confirm-and-apply flow, then PR it.
6. PDF items in section 5.6 (Final Decision page space, page-by-page Debt and Cash Flow review, phone preview).
7. Safari verification (needs a WebKit-capable environment or the owner's browser).
8. Ask the owner to push the `validation-baseline-2026-12` tag.
9. Propose a concrete, bounded "polish" list for approval.
10. Branch cleanup per `docs/BRANCH_CLEANUP.md` once the owner approves deleting the already-merged branches.
