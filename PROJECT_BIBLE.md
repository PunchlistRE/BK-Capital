# Project bible: what BK Capital is and must accomplish

Sources: the owner's statements in this project's sessions (marked *owner*), `ROADMAP.md`, and the code. Statements about the original Excel workbook are the owner's account; the workbook itself is **not in this repository** and was not inspected **[NOT VERIFIED here]**.

## Purpose
*Owner:* a broker or investor finds a deal, then builds a small Excel model to underwrite it, because a quoted IRR means nothing unless the model behind it is set up correctly. Over time those models become templates. BK Capital turns that process into a platform: enter a deal (or import its documents), the engine computes the same underwriting the Excel model did, every input can be checked, and the result is presented in a form a person without advanced Excel skills can read, print and send. The underlying accounting and financial principles do not change; the engine needs the optionality to take different inputs and the inputs must be checkable.

The Excel model is the origin of the math. It is not the user experience: it is dozens of pages of calculation that cannot be printed meaningfully (for example a lease cohort schedule). The product's value is the interface and the presentation on top of the engine.

Overarching rule (`ROADMAP.md`): **a deal must never look better than the quality of its information.** The platform says what the broker claims, what the documents say, what the model calculates, and what is missing.

## Users and workflow
Brokers, sponsors and investors underwriting commercial real estate. The journey, in the owner's words: sign in, see your projects, start a new analysis (acquisition, development, refinance, hold, valuation, comprehensive, portfolio, business), enter or import the deal, check required inputs, review results and findings, prepare a Draft or Final report (PDF), compare and decide.

## What must be true (product requirements)
1. **Numbers are trustworthy.** Independent reference models (`audit/*.py`) reproduce the engine; sources equal uses; PDFs equal the engine. See `ROADMAP.md` areas 1 to 10 and `docs/ENGINE_VALIDATION.md`.
2. **No silent defaults.** A populated field is not an approved assumption; defaults are named, sourced and confirmable; unsupported structures are flagged, never approximated.
3. **Inputs live where the model that uses them lives.** (*Owner:* an input for the waterfall belongs on the waterfall model, not on an unrelated page.)
4. **Presentation is part of the product.** Printed output is a designed summary, not a dump. Mobile works. Any browser works; most users use Chrome.
5. **Every defect gets a regression test; tests are never weakened.**
6. **Nothing leaves the browser without consent.** No real AI provider and no deal figures go outward without separate approval.

## Scope
In: underwriting, ingestion, reports, portfolio, review and sharing (Supabase). Out (for now): real AI providers on deal data, structures the model flags as unsupported (1031, ground/master lease: informational Model Checks only).

## Analyses (live)
valuation, acquisition, development, refinance, hold, comprehensive, portfolio, business **[VERIFIED: `BKReg.analyses()` live filter on `d8c0af0`]**. Each declares its fields, workflow, metrics, summary, reports and checks in the registry (`src/139a`-`139h`); the sidebar, Inputs index, completion status and Guide all derive from it.

## Related product
Punchlist (the owner's other website) is a separate product with no financial engine; BK Capital's engine-grade testing policy does not apply to it *(owner)*.
