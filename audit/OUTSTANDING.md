# Outstanding audit items (updated 2026-12-07, `main` = `bd8fa0a`)

Status: the only known failing section is 95 (`table_standard_test`, 72 checks, 4 failures, all "no column is crushed" at 390 px). It fails the same way on every `main` since 25607d5 and is tracked below; it is not new. `table_fields_test` (6/0) and `table_invariance_test` (8/0) were earlier recorded as unverified because of my own tool timeouts; they have since been run to completion and pass. Safari / WebKit remains unverified (no WebKit in the test environment).

## table_standard_test: "no column is crushed" at 390 px (acquisition and development, light and night)
The same failure on main (25607d5, 13 crushed columns per deal); 93f956d fixed Depreciation Assumptions, 10 remain.
Deferred to a dedicated mobile table-standardization pass. Do not fix one column at a time.

Acquisition deal:
- Depreciation / Allocation Without Cost Segregation: "(Residential)" needs 67, has 61
- Debt / Sizing Constraints - Which One: "Maximum" 52/48, "Sized" 30/8
- Returns / Key Economics at Exit: "Closing" 40/37
- Sponsor CF / Project Economics - unaffected: "Acquisition" 60/26
- Reverse Solve / Solve A: "REQUIRED" 55/47
- IC Memo / Break-Even and Stress Cushions: "stabilized" 51/4

Development deal:
- Depreciation / Allocation Without Cost Segregation: "(Residential)" 67/61
- Debt / Construction Facility Sizing: "Upfront" 41/8, "Loan-to-Stabilized-Value" 134/111, "CONSTRUCTION" 90/14, "Capitalized" 60/53
- Sponsor CF / Development-Deal Sponsor Fees: "Management" 70/35
- Sponsor CF / Sponsor Economics - on the current deal (entry truncated in the test output)

The test prints only the first entries; widen `agg.crushed.slice(0, 5)` to see all.
