# Design system: governing visual and interaction rules

Sources: owner instructions in session, `docs/design-audit.md` (the product's recorded design decisions and the mistakes to avoid), `docs/design-system.html`, `src/007-style.css` (tokens), the code. **Check the code for current values**; where this document and the code disagree, investigate (see `CLAUDE.md`).

## Principles
1. **Restrained and consistent.** One look across the platform; not a mix of colored and neutral controls. The owner rejected colorful or gimmicky restyles of Home several times. Do not restyle without a preview and approval.
2. **Keep what exists.** Existing conventions are decisions (`docs/design-audit.md` section 2). Fix inconsistencies inside them; do not invent a new philosophy or token set.
3. **Institutional, dense, readable.** Financial-model look: clear hierarchy, quiet color, status shown with small marks rather than loud banners.
4. **Preview before building** anything the owner has not specified exactly; separate previews for desktop and phone; one page at a time.

## Alignment and numbers
- Inputs: every value a user types or picks is right-aligned on screen, on every page and at every width (text, numbers, dates, drop-downs, read-only value boxes, editable table cells). Owner decision, 17 December 2026; enforced last by `src/249`, over the older left rules in `src/110`, `src/189` (`data-bk-al`) and `src/250`. Printing is unchanged. On phones a drop-down in a stacked input table reads at the same size as the editable cells beside it (`src/250`, 17 December 2026). Outside inputs: numbers right-aligned; labels and text left-aligned; consistent financial formatting.
- Tables: columns sized by the cell authority (`--bk-cw`, `src/110`/`111`); table standard in `src/209`; value columns on input pages are one width (148 px on `bk-grid4` pages without drop-downs).

## Controls
- Form boxes on desktop: 266 px wide, 30 px high (`--bk-w-form`, `--bk-fh`), every box in a column the same width. Table input boxes 131 x 24 px on the four input-table pages. Benchmarks (85 px) and Sensitivity (89 px) input widths are intentionally unchanged.
- Touch targets 40 px on phones.
- Buttons: one solid primary style, secondary neutral; no extra colors for emphasis.
- Reports with a level of detail (the Cash Flow Report) use the shared `.bk-seg` segmented control for Summary / By category / By tenant, and the app's own drop-downs for "Report for" and "Show". The by-tenant rows are indented under the line they feed with a thin accent rule at the left and a light tint; open/shut marks are drawn in CSS so a copy or CSV carries labels only. The Ties note is a quiet strip with a green rule when everything adds up and an amber rule, naming the group and the amount, when it does not.

## Sidebar
- Dark slate in both themes. Group labels 10 px bold caps; page names 12.5 px; sub-captions 10.5 px (`src/252-bk-rail-size.css`). Pre-5-December sizing is the approved look; do not shrink it again.
- Status squares 9.3 px: completed `#1a9650`, in progress navy `#1f4f9f` (owner's choice; carries a light 1 px ring because navy on dark slate is under 3:1), needs review `#f5a81c`, not started `#848c95`, N/A dashed outline. Tokens `--ds-st-*` in `src/007`. The status tag beside a group name has no bullet, centered text.
- Keep the sidebar status tags and the amber step chips.

## Home
Leave it as it was. The open project's card (toolbar, photo, name) sits above the project list; project rows use fixed grid columns so status chips and bars line up.

## Responsive rules
- Breakpoints used in CSS: 760/761 px (phone/desktop), 720, 900 (drawer), 1399 for header tab width. Test at 1440, 1024 and 390 px.
- Phone: no sideways page scroll; a table that must scroll carries the "Scroll sideways" cue; ordinary input tables stack into cards (`bk-m-stack`): label first, value / status / action on one line below. The Inputs Index first column is 286 px wide on a 390 px phone.
- Drop-downs must show their longest label (phone form selects use 8 px side padding).
- Panel tab strips (`src/172`, sections with 4+ panels): one row, flat grey buttons with the active tab in the accent blue, no letter badges, scroll arrows on desktop when the row overflows (none on touch); names come from the panel caption and are never figures or "Panel N". Print shows every panel and no strip.
- Report statements (Sources & Uses at Closing, the valuation workspace): one statement table first; reconciliation detail and long definitions go in a closed section at the foot (open in print and PDF), not in description columns beside the numbers.
- Wide screens (Stage A, `src/253`, from 1913 px): the working area stops growing at 1640 px and sits centered beside the sidebar; the header bands stay full width and their contents line up with that column; report tables stop at 1400 px. No zoom or transform (the Guide measures real positions). Nothing changes below 1913 px. This is a first step of the responsive plan, not all of it: type size and density on large screens are being explored separately (a prototype, not a decision).
- Print is always the light theme on US Letter with no ink in the 0.2 in margin ring (`print_light_test`).

## Print and PDF
- One shared style for sheet prints and the report pack: `src/143z-bk-pdf-style.js` (`BK_PDF_STYLE(scope)`), colors and sizes from the design tokens; plain headers with one rule, no cell fills, tables fill the page width, text wraps. The Property CF sheet keeps its own print layout (6.5 pt statement type, months across) and is excluded from the shared style entirely (scope `#viewport:not(:has(.bk-pcf))` in `src/167`); `pcf_print_test` guards it (margin overflow, no near-blank page).
- Cash Flow and Sources & Uses statements: whole dollars always; type steps down to the widest figure, scrolls sideways only below 7 px.
- PDF output is checked by `audit/pdf_regression.js` (not part of the CI audit; run it by hand after any print change; baselines regenerate with `--update` and need the owner's approval).

## Color rules
- New color literals fail `design_tokens_test` (ratchet in `audit/design_tokens_baseline.json`). Reuse tokens and existing colors; change a token's value rather than adding a color.
- Contrast: symbols 3:1, strip text 4.5:1 (`verify_stage1_test`).

## Known gaps (not decided)
- Neutral styling for other desktop pages is to be revisited as one separate pass.
- A "BlackRock-model" polish pass was requested; it needs a specific proposed list approved first.
- Safari/WebKit rendering is unverified.
