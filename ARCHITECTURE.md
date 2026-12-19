# Architecture, dependency map and test map

Verified on `main` = `d8c0af0` unless marked. Mechanics of the build and the load order: `src/README.md`.

## 1. Shape
- Static single-page app. `index.html` (about 4.7 MB) is built from 274 ordered parts in `src/` by `node build.js` using `src/manifest.json`. No framework, no bundler, no runtime npm dependencies. All code is global-scope browser JavaScript; pages render by building HTML strings into `#viewport`.
- **Load order is semantics.** A later part may wrap or override an earlier one (`window.bkRegisterRenderer('Home', ...)`, `RENDERERS[...]`). CSS cascade follows the same order. Older CSS uses `!important`: override with `html body #viewport ...` (add `:not(#x)` for an extra id of specificity).
- Backend: Supabase (auth gate `src/113`, adapter `src/040`, migrations in `docs/*.sql`). Hosting: Vercel (production from `main`).
- Rendering cycle: `showSheet(name)` -> `RENDERERS[name]()` returns `{title, crumbs, desc, meta, sidebar, main}` -> display passes (`bkDisplayPass`) run post-render fixers (field widths/alignment `188`, table cell tagging `109`/`111`, text align `249`, page status `243`).

## 2. Dependency map: subsystem -> parts -> guarding tests
Use it to scope work and tests. "Wider" means the change also needs the shared-layer suites in section 3.

| Subsystem | Parts in `src/` | Guarding suites (`node audit/<x>.js index.html`) |
|---|---|---|
| Registry (analyses, fields, workflows, checks) | `139a`-`139h`, `217`, `241` | `registry_test`, `registry2_test`, `required_inputs_test`, `required_status_test`, `inputs_index_test`, `blank_start_test` |
| Monthly/operating engine, leases | `022`, `025`, `029`, `117`, `173`, `231` | `suite_test.py`, `lease_test`, `lease_audit_test`, `lease_terms_test`, `rollover_defaults_test`, `noi_basis_test` |
| Debt, refinance, covenants | `046`-`048`, `080`, `131`, `183a`, `190`, `214`, `215` | `debt_structure_test`, `loan_sizing_test`, `refinance_test`, `debt_refinements_test`, `dscr_names_test`, `covenant_*_test` |
| Waterfall, investors, partners | `033`, `045`, `088`, `089`, `205`, `211` | `wfcheck_test`, `waterfall_summary_test`, `waterfall_hurdle_report_test`, `pref_equity_reconcile_test`, `sponsor_test` |
| Development (budget, schedule, draws, Gantt) | `034`, `084`, `170`, `171`, `173`, `177`, `190` | `dev_*_test`, `devgantt_test`, `budget_test`, `harbor_stage*_test` |
| Tax / depreciation | `077`-`079`, `125`, `126`, `226` | `macrs_tables_test.py`, `tax_defaults_test` |
| Valuation, hold, optimizer, business, portfolio | `085`, `202`, `203`, `204`, `216`, `218`-`220`, `239` | `valuation_*_test`, `hold_analysis_test`, `optimizer_test`, `business_analysis_test`, `portfolio_*_test` |
| Import / ingestion | `053`-`060`, `137`, `139`, `183`, `185*`, `193`, `213` | `import_*_test`, `om_*_test`, `intake_test`, `ingest_core_test`, `sheet_ingest_test` |
| Section editor (Property, Market, ... tabs) | `153`, `154`, `161`, `172` | `editor_test`, `editor_engine_test`, `subtabs_test`, `paneltabs_test` |
| Inputs index | `221`, `222` | `inputs_index_test`, `table_standard_test` |
| Home / hub / new analysis | `140`, `142`, `240`, `241` | `hub_test`, `cases_test` |
| Sidebar, tabs, mobile nav | `104`, `135`, `141`, `194`, `243`, `251`, `252` | `nav_keyboard_test`, `rail_toggle_test`, `verify_stage1_test`, `phone_layout_test` |
| Guide / Ask / findings | `158`, `168`, `174`, `223`, `242*` | `guide_*_test` (12), `guideask_test`, `assist_test` |
| Reports and print/PDF | `143z` (shared PDF/print style from the design tokens), `145`, `155`, `156` (the Cash Flow Report: `cashFlow(s, detail)` builds the three levels of detail, Summary / By category / By tenant; `tenantDetail`, `tenantCF` and `cfTieNote` read the lease schedule and add nothing to the engine), `167`, `187`, `195` (report pack; scope `pkg:<id>` compiles a directory package), `201`, `206` (adds the Year 0 section; skipped on the one-tenant view), `232` (Output directory: packages by task, `outputs_package_test`), `254` (Cash Flow Report level control, by-tenant rows and the Ties note), `257`/`258` (Sources & Uses at Closing statement above the reconciliation tables, which sit in a closed "Reconciliation and definitions" section that opens for print and PDF), `203`/`259` (Present Value Report valuation workspace: a short Calculation basis column, the long explanations in one "Definitions and notes" section) | `reports_test`, `print_test`, `print_light_test`, `print_years_test`, `print_parity_test`, `pdf_regression.js` (not in the CI audit; baselines in `audit/pdf_baseline/` were regenerated 2026-12-07 with the owner's approval, 11 outputs) |
| **Shared layout layer (wide blast radius)** | `007` (tokens), `108`, `109`-`111`, `162*`, `188`, `189`, `209`, `210`, `246`, `248`-`250`, `253` (workspace column, screens of 1913 px and wider only), `172` (panel tabs: one-row strip with scroll arrows; tab names from the panel caption, deduplicated) | `table_standard_test`, `table_fields_test`, `table_invariance_test`, `field_widths_test`, `visual_polish_test`, `phone_layout_test`, `design_tokens_test`, `page_polish_test` |

[ASSUMPTION] The part-to-suite pairs come from naming and from what each suite's header says, not from an automated trace. If a suite does not cover what a part does, say so and extend the table.

## 3. Test scoping policy (for the AI; CI policy is unchanged)
1. Always: `node build.js --check && node build.js --lint`.
2. Subsystem change: the suites for that subsystem (table above).
3. Any UI change: also `phone_layout_test` and `visual_polish_test`.
4. **Shared layout layer, registry, engines or tokens: wider set**: all the shared-layer suites plus `verify_stage1_test`, `nav_keyboard_test`, `print_light_test`, `editor_test`.
5. Compare any failure with the same check on `main` before calling it yours.
6. CI is the safety net: quick audit on every PR (about 5-10 min), full audit (168 sections, 45+ min) on every push to `main`, nightly. The quick set (`QUICK` in `.github/workflows/audit.yml`) does **not** include every section; for example `table_standard_test` runs only in the full audit, so check the `main` run after a merge.
7. *Proposal, not built, needs owner approval:* a script that maps changed files to this table and prints the suites to run. It must never replace the full audit on `main`.

## 4. Key interfaces
- `BKReg` (registry): `analyses()`, `analysis(id)`, fields, workflow, summary, checks. `bkCompletion()`, `bkInputsIndex()` read it.
- `bkLoad()` / `bkSave(s)`: the open deal's state object; `bkCreateNewDeal({name, dealId, dealType, analysisType, ...})`.
- `showSheet(name)`; `RENDERERS`; `bkEdSub(tab, sub)`, `bkEdGo(sheet, tab, sub)` (editor navigation).
- `bkFieldWidths()` (`188`), `bkDisplayPass(fn)` (`069`).
- Print: `src/167-bk-print.js` (`@page` margin boxes, `zoomStd()`); investor report: `bkReportHTML()` in `145`.
- Guide: `bkGuideProp(k, v)` (confirm-and-apply), `bkAsk(q)`, `bkDealFindings(s, {measure})`.

## 5. Where the math lives vs where it is shown
Engines are plain functions (section 2). Pages only display what the engines return; fixers never change values (display only). If a figure is wrong, fix the engine and its reference model in `audit/`, never the page. Independent Python reference models (`audit/model.py`, `*_ref.py`, `harbor/`) recompute the same numbers; a calculation change must update the reference with the reason recorded.

## 6. Environment limits (agent sandbox)
`gh api` REST only; tag pushes and the refs API are blocked; no WebKit; foreground `sleep` blocked. Chromium via Playwright is available.
