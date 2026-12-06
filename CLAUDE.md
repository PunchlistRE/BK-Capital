# BK Capital: session startup briefing

Read this file fully (about 2 minutes). Then read only what your task needs, using the map below. Do not re-read the whole repository.

## What this is
BK Capital (Punchlist Capital) is a real-estate underwriting platform: a browser app that takes a deal (listing, OM, T-12, rent roll or manual entry), runs an independent financial model, tests assumptions and risks, and produces investor-grade reports and PDFs. It is the owner's Excel underwriting model turned into a usable product. The Excel model is the origin of the math, not the user experience. One committed file, `index.html`, built from `src/`; Supabase for sign-in and cloud save; Vercel hosts it, production deploys from `main`. (Full picture: `PROJECT_BIBLE.md`.)

## Start every session with these four steps
1. `git fetch origin && git log --oneline -5 origin/main` and `git status`. Open PRs: `gh api "repos/PunchlistRE/BK-Capital/pulls?state=open"`.
2. Read `PROJECT_STATE.md` (what is merged, what is broken, what is next, what is open). Read `DECISIONS.md` before changing anything it covers.
3. Use the **dependency map in `ARCHITECTURE.md`** to find the subsystem, its `src/` parts and its guarding tests. Read those parts only.
4. **Verify, do not trust:** if a document and the code disagree, find out which is right (run the command, read the code, render the page). Fix the document in the same change. Never edit code to match a stale document, and never trust a document over observed behavior.

## Hard rules (owner's standing instructions)
- Edit `src/`, never `index.html`. Run `node build.js` and commit both. `node build.js --check && node build.js --lint` must pass.
- Do not change calculations, labels or model logic while doing visual work. Visual fixes and calculation/validation changes are separate changes.
- No unrelated changes. No merging or deploying without the owner's approval. No PRs unless asked. Never push to `main`.
- Never weaken or delete a test. A stale expectation is updated with the reason written down. Name the exact failing assertion from CI before touching a test.
- Do not update PDF baselines (`audit/pdf_baseline/`) without approval.
- Report real results ("N checks, M failures"), not assumptions. Say what is not verified (Safari/WebKit is never verified here).
- Keep existing alignment conventions (numbers right; text, dates, choices left). Do not invent a design philosophy. Home is not redesigned. Show a preview before building any design change the owner has not specified exactly.
- An input belongs on the page of the model that uses it, where the owner expects it (see `DECISIONS.md`).
- Treat the owner's name and email as private.

## Testing: scope it to the change (the owner should not wait on a full regression for a small change)
- CI already runs a quick audit on every PR (about 5 to 10 minutes) and the full audit on `main` after merge. You do not need to run the full audit locally.
- Locally run: the build gate, then the suites that guard the subsystem you touched (see the map), then `phone_layout_test` and `visual_polish_test` for any UI change. Anything touching shared CSS, the table authority, the registry or the engines widens the scope; say so and run the wider set.
- A failure is only "yours" if it does not also fail on `main`: render or run the same check against `git show origin/main:index.html`.

## When you finish
Update `PROJECT_STATE.md` (merged PRs, results, open items) and any of `DECISIONS.md` / `ARCHITECTURE.md` / `DESIGN_SYSTEM.md` your change touched, in the same PR. Run `python3 audit/docs_check.py` (every file the documents name must exist).

## Document map
| File | Read when |
|---|---|
| `PROJECT_BIBLE.md` | what the product must do, for whom, and what is out of scope |
| `ARCHITECTURE.md` | where code lives, how systems connect, dependency map, test map |
| `DESIGN_SYSTEM.md` | any visual, layout or responsive change |
| `DECISIONS.md` | before changing behavior the owner has already decided |
| `PROJECT_STATE.md` | start of every session; end of every change |
| `AI_HANDOFF.md` | dated snapshot (2026-12-06) with full evidence; history, not the living state |
| `ROADMAP.md`, `docs/ENGINE_VALIDATION.md`, `audit/README.md`, `audit/OUTSTANDING.md` | engine validation plan, test inventory, open audit items |
