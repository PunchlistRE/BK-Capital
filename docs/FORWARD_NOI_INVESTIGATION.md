# Forward NOI timing at stabilization: investigation

Status: **accepted by the owner as class M (6 December 2026). Both implementations preserved; no engine change.** The original Excel convention (`d_FwdNOI`) remains **unverified**: the workbook is not in the repository, and Stage A proceeds without it. Part of Development Stage A (`docs/DEV_COVENANT_REFERENCE_PROPOSAL.md`, section 3.6).

## What the code does

`bkDevForwardNOI` (`src/018`) sums months `stab + 1` to `stab + 12`, each at `baseNOI x (1 + g)^(opYear - 1) / 12`, with `opYear = ceil((month - stab + 1) / 12)`. Months `stab + 1` to `stab + 11` are in operating year 1 and month `stab + 12` is in year 2.

## Is it a genuine off-by-one? Evidence

1. **The monthly cash-flow engine uses the same expression** (`src/019`, `curveNOI` and `opYear`): operating year 1 is months `stab` to `stab + 11`, year 2 is `stab + 12` to `stab + 23`. Its comment (F12) says the exit value is "NOI of months H+1..H+12 on this same curve".
2. So the forward NOI at the takeout is **the next twelve months of the same monthly curve the cash flows use**: months `stab + 1` to `stab + 12`, where `stab + 12` is the first month of year 2. Read that way, the 11 / 1 split is the consequence of the curve's year boundary, not a miscount inside the forward NOI function.
3. The alternative reading, "forward NOI = the first operating year (months `stab` to `stab + 11`)", would change the window by one month, not the year indexing alone. That is a different convention (M), not a correction of an arithmetic slip.
4. The Excel workbook behind `d_FwdNOI` is **not in the repository**, so the workbook's convention could not be checked. The only workbook evidence is the code comment citing it.

**Classification on this evidence: M (methodology convention), consistent with the monthly engine. Not class E.** Not "reporting only": forward NOI feeds the permanent loan sizing (DSCR and debt yield on it, LTV on it over the cap rate).

## Size of the effect

The comparison runs the unmodified page against a scratch copy where only the forward NOI year index in `src/018` is changed to `ceil((month - stab) / 12)` (all twelve months in year 1). Nothing was changed in the repository. Fixture development deal, per-SF budget; stabilization month 38 unless noted.

| Scenario | Forward NOI as is | Alternative | Change | Permanent loan change | IRR change |
|---|---|---|---|---|---|
| Growth 0% | $2,111,999 | $2,111,999 | $0 | $0 | 0.00 bp |
| Growth 2% | $2,115,519 | $2,111,999 | -$3,520 (-0.17%) | -$36,000 | +1.16 bp |
| Growth 3% (fixture) | $2,117,279 | $2,111,999 | -$5,280 (-0.25%) | -$54,000 | +1.49 bp |
| Growth 5% | $2,120,799 | $2,111,999 | -$8,800 (-0.42%) | -$90,000 | +1.77 bp |
| 18-month construction, 3% (stab 38) | same as fixture | | -$5,280 | -$54,000 | +1.49 bp |
| 30-month construction, 3% (stab 50) | $2,117,279 | $2,111,999 | -$5,280 | -$54,000 | +1.64 bp |
| 42-month construction, 3% (stab 62) | $2,117,279 | $2,111,999 | -$5,280 | -$54,000 | +1.50 bp |
| 5% growth, high-LTV loan | $2,120,799 | $2,111,999 | -$8,800 | -$103,000 | +2.39 bp |
| 3% growth, DSCR-bound loan | $2,117,279 | $2,111,999 | -$5,280 | -$48,000 | +1.17 bp |
| 3% growth, LTV-bound loan | $2,117,279 | $2,111,999 | -$5,280 | -$56,000 | +1.59 bp |

The effect is one month of one year of growth: at most about 0.4% of forward NOI and about 0.4% of the permanent loan, and about 1 to 2.4 basis points of IRR. At zero growth there is no effect. The deal-level IRRs in the fixture are negative; only the differences are meaningful here.

## Recommendation (not an action)

Leave as is and record it as a methodology convention (M), unless the workbook shows a different convention. If the owner wants "first full operating year" instead, that is a methodology change requiring approval, and it should be made in both `src/018` and `src/019` together, so the sizing NOI and the cash flows stay on one curve.

`development_ref.py` will implement the engine's convention as written (documented as M) and report the alternative as a labelled sensitivity.
