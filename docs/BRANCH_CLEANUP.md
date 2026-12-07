# Remote branch record (2026-12-07, `main` = `bd8fa0a`)

**Status: not yet deleted.** The agent sandbox cannot delete remote branches (the proxy blocks `git push --delete` and the refs API). Run `docs/delete_merged_branches.sh` on a machine with push rights; it removes the "Safe to delete" branches below and keeps `claude/valuation-wiring`. Branches created later in this work (`claude/integrate-cf-whole`, `claude/integrate-pdf`, `claude/final-handoff`, `claude/guide-ask-fix`, `claude/branch-cleanup-script`) are merged into `main` and are in the script too.

Final state of the branch review. Every branch was reviewed against `main`; work that was worth keeping is in `main`. Branches are listed with their last tip SHA so any of them can be restored (`git push origin <sha>:refs/heads/<branch>`; GitHub keeps the commits).

## Branches that held work not in `main`, and what happened
| Branch | Outcome |
|---|---|
| `claude/guide-ask-intents` | Merged with the test updated (3 how-do-I assertions now expect "How to: <topic>"), PR #374 `8a87e72`. guideask 35/0. |
| `claude/cf-whole` | Merged, PR #375 `9c2081f`: Cash Flow and Sources & Uses always show whole dollars (type steps down to the widest figure). Conflicts with the newer print code resolved; `dev_reports_test` reads thousands only when the page says so. |
| `claude/p1-1-nowrap` | Merged, PR #375: Waterfall Report text cells wrap; main's own table-text rule kept; instability evidence notes. |
| `claude/type-scale` | Merged by file copy in PR #375 (phone brand name at 10 px). |
| `claude/ds-reports` | Merged, PR #376 `bd8fa0a`: sheet PDFs and prints on one shared style (`src/143z`). The Property CF sheet is excluded from the shared style (it keeps its own 6.5 pt layout; section 137 caught the first version). PDF baselines updated with the owner's approval. |
| `claude/print-unify` | Merged, PR #376: the piecemeal print table rules in `src/167` were removed in favour of 143z. |
| `claude/valuation-wiring` | **Kept (not deleted).** No common ancestor with `main`; every one of its 1,812 function and window definitions already exists on `main`, and its registry still marks Business Valuation `live:false` (older state). Nothing to extract. Tip `9aec2f1179688cccd2c9b85a4b4f66c034a6f405`. Delete it when the owner agrees. |
| `claude/rentroll-validation` | Nothing unique (`git cherry`). Safe to delete. |

## Safe to delete (tip SHA, reason)
| Branch | Tip | Reason |
|---|---|---|
| `claude/actuals` | `63d9974235b7` | squash-merged: PR 156 head = tip |
| `claude/ai-explain` | `fd51308ecc0a` | ancestor of main |
| `claude/ai-handoff` | `3be765c05cd7` | ancestor of main |
| `claude/align-rules` | `df221888964e` | squash-merged: PR 216 head = tip |
| `claude/analysis-registry` | `e401997e5c62` | squash-merged: PR 86 head = tip |
| `claude/argus-devcf` | `061a2f7f8276` | squash-merged: PR 130 head = tip |
| `claude/argus-lease` | `ddf6b96afa37` | squash-merged: PR 129 head = tip |
| `claude/argus-pages` | `57386ace34cc` | squash-merged: PR 127 head = tip |
| `claude/argus-pv` | `58a821d0432a` | squash-merged: PR 128 head = tip |
| `claude/argus-reports` | `db1ed3f48e65` | squash-merged: PR 122 head = tip |
| `claude/argus-reports-2` | `91acfb7c15fc` | squash-merged: PR 141 head = tip |
| `claude/ask-width` | `d363bab8caff` | squash-merged: PR 181 head = tip |
| `claude/banner` | `0a830487579c` | squash-merged: PR 157 head = tip |
| `claude/banner-glass` | `57daf28ab198` | squash-merged: PR 188 head = tip |
| `claude/banner-order` | `27cd510dca9b` | squash-merged: PR 167 head = tip |
| `claude/business-analysis` | `02d98ba99ee7` | squash-merged: PR 280 head = tip |
| `claude/capital-measure-names` | `3097dbddf6c1` | squash-merged: PR 136 head = tip |
| `claude/capital-measures` | `a9f56cf7b8f6` | squash-merged: PR 112 head = tip |
| `claude/cf-whole` | `6b942d24a12a` | ancestor of main |
| `claude/chart-label-fix` | `1e07e8cade30` | squash-merged: PR 98 head = tip |
| `claude/ci-fast` | `b60de32e6ba7` | squash-merged: PR 176 head = tip |
| `claude/ci-single-audit` | `07f8f7bac820` | squash-merged: PR 138 head = tip |
| `claude/collab` | `59ff017c97d5` | squash-merged: PR 168 head = tip |
| `claude/commercial-page` | `9ab1f029bcf0` | ancestor of main |
| `claude/comprehensive` | `4120311aeb3a` | squash-merged: PR 278 head = tip |
| `claude/covenant-blank` | `7acd8c7aa274` | ancestor of main |
| `claude/covenant-validation` | `ed15a3fc9605` | ancestor of main |
| `claude/debt-refinements` | `6c3b210d2ada` | ancestor of main |
| `claude/debt-structure` | `72b14e7585d9` | squash-merged: PR 272 head = tip |
| `claude/debt-structure-validation` | `7cd85ae00f46` | ancestor of main |
| `claude/declutter` | `5f76cb694565` | ancestor of main |
| `claude/desktop-polish` | `e94deefdf009` | ancestor of main |
| `claude/dev-covenant-proposal` | `455108695d6b` | ancestor of main |
| `claude/dev-debt-pages` | `d1b8d7683e1c` | squash-merged: PR 132 head = tip |
| `claude/dev-stage-a` | `512ee43a11d2` | ancestor of main |
| `claude/ds-foundation` | `ececa1324294` | ancestor of main |
| `claude/ds-reports` | `863e80a49f3a` | ancestor of main |
| `claude/dscr-names` | `bd06327366dc` | squash-merged: PR 144 head = tip |
| `claude/e2e-polish-1` | `4cb4b9ddcb04` | ancestor of main |
| `claude/e2e-sweep-and-cleanup` | `46f9cd2f6de6` | ancestor of main |
| `claude/emphasis-tiers` | `f1cb73d704b9` | squash-merged: PR 135 head = tip |
| `claude/engine-decisions` | `2a7d6edac835` | squash-merged: PR 145 head = tip |
| `claude/engine-validation-inventory` | `c9a6e971241b` | ancestor of main |
| `claude/equity-partners` | `defbe61cc3a2` | squash-merged: PR 257 head = tip |
| `claude/fallback-labels` | `7d7117672a09` | ancestor of main |
| `claude/field-search` | `940431929aca` | ancestor of main |
| `claude/field-widths` | `850e4e470a72` | squash-merged: PR 118 head = tip |
| `claude/final-checks` | `6939905b4230` | squash-merged: PR 195 head = tip |
| `claude/final-fixes` | `b9654fad3272` | squash-merged: PR 178 head = tip |
| `claude/final-polish` | `9700ca75467a` | squash-merged: PR 186 head = tip |
| `claude/fit-all` | `77683d7caef8` | ancestor of main |
| `claude/fit-home` | `e20f124bad42` | squash-merged: PR 222 head = tip |
| `claude/fit-width` | `0dadf87c1cd6` | ancestor of main |
| `claude/fix-main-after-342` | `f843ef33b702` | ancestor of main |
| `claude/fix-main-ci` | `77f221d24f6c` | squash-merged: PR 139 head = tip |
| `claude/fix-main-ui-test` | `17b144359447` | ancestor of main |
| `claude/fix-old-tests` | `e937045808aa` | ancestor of main |
| `claude/fix-three-defects` | `2c18fa4ff9b3` | ancestor of main |
| `claude/footer-print` | `a030712f4219` | squash-merged: PR 194 head = tip |
| `claude/footer-transparency` | `f137bb0277dc` | ancestor of main |
| `claude/footer-transparent` | `eb570a69002c` | squash-merged: PR 234 head = tip |
| `claude/form-width-align` | `c1ae30ad2a01` | ancestor of main |
| `claude/full-width` | `dfd2ab099e10` | squash-merged: PR 183 head = tip |
| `claude/funding-reconciliation` | `cd14baa6723c` | squash-merged: PR 111 head = tip |
| `claude/gd-align` | `58331440bb0c` | squash-merged: PR 171 head = tip |
| `claude/guide-2` | `dec9d49d2360` | squash-merged: PR 161 head = tip |
| `claude/guide-2c` | `210fff22eb39` | ancestor of main |
| `claude/guide-ask` | `d8076c92ede3` | squash-merged: PR 149 head = tip |
| `claude/guide-ask-fix` | `963f3c53ed11` | ancestor of main |
| `claude/guide-ask-intents` | `343fd8316d5c` | ancestor of main |
| `claude/guide-c` | `bc52bb568feb` | squash-merged: PR 221 head = tip |
| `claude/guide-card-fixes` | `eeee2893332c` | ancestor of main |
| `claude/guide-cleanup` | `ed8135e1cb8a` | squash-merged: PR 217 head = tip |
| `claude/guide-d` | `5b579522af5f` | ancestor of main |
| `claude/guide-depth` | `89c73dee573a` | squash-merged: PR 150 head = tip |
| `claude/guide-finish` | `878070d3942f` | ancestor of main |
| `claude/guide-fixes` | `11504ed83bed` | squash-merged: PR 269 head = tip |
| `claude/guide-lenses` | `208b745779f9` | ancestor of main |
| `claude/guide-nav` | `fc137ce57e1f` | ancestor of main |
| `claude/guide-paths` | `71ff96a4b380` | squash-merged: PR 166 head = tip |
| `claude/guide-plus` | `686bc26de973` | squash-merged: PR 160 head = tip |
| `claude/guide-quick` | `0cf9abd4544c` | squash-merged: PR 151 head = tip |
| `claude/guide-review` | `5f35a186e7cf` | ancestor of main |
| `claude/guide-start` | `ec080a7b9bf2` | ancestor of main |
| `claude/guide-types` | `0417420fc08d` | squash-merged: PR 175 head = tip |
| `claude/guide-walkthrough` | `e7426569b1de` | ancestor of main |
| `claude/hdr-email` | `b0781044c0d2` | squash-merged: PR 170 head = tip |
| `claude/header-polish` | `189829d2eea5` | squash-merged: PR 97 head = tip |
| `claude/hold-analysis` | `361c9a6da901` | squash-merged: PR 277 head = tip |
| `claude/hold-optimizer-validation` | `6a45ef785556` | ancestor of main |
| `claude/home` | `dc58c8e0736e` | ancestor of main |
| `claude/hub-two-choices` | `4c81c6f0ec7e` | ancestor of main |
| `claude/impl-all` | `00ba84d5fbd9` | squash-merged: PR 218 head = tip |
| `claude/impl-om` | `8cc113168ff0` | squash-merged: PR 219 head = tip |
| `claude/import-align` | `e259a9888f10` | squash-merged: PR 254 head = tip |
| `claude/import-ferry-fix` | `3cd4100af9ed` | squash-merged: PR 96 head = tip |
| `claude/import-review` | `b6f9c2cf211b` | squash-merged: PR 259 head = tip |
| `claude/inflation-clarity` | `2fa8ea88fbb9` | squash-merged: PR 120 head = tip |
| `claude/ingest-core` | `17e0acbfdfcd` | squash-merged: PR 114 head = tip |
| `claude/ingestion-assessment` | `8e45da9bc41e` | squash-merged: PR 115 head = tip |
| `claude/input-columns` | `01299fe5d09c` | squash-merged: PR 270 head = tip |
| `claude/inputs-cleanup` | `e4fc468e4751` | squash-merged: PR 101 head = tip |
| `claude/inputs-index` | `3cef8cb9c5c4` | ancestor of main |
| `claude/inputs-phone-fix` | `d01e1b19e745` | ancestor of main |
| `claude/integrate-cf-whole` | `00379cd6e214` | ancestor of main |
| `claude/integrate-pdf` | `9ff44663b883` | ancestor of main |
| `claude/investor-pdf` | `a096d85edce8` | squash-merged: PR 155 head = tip |
| `claude/kenyon-check` | `fa5b0a4b926b` | squash-merged: PR 266 head = tip |
| `claude/kenyon-freeze` | `4a799f79338a` | ancestor of main |
| `claude/key-fill-blue` | `f9e8b7e6f97d` | squash-merged: PR 123 head = tip |
| `claude/key-fill-gold` | `fdd87b67116a` | squash-merged: PR 125 head = tip |
| `claude/kpi-bar` | `2aec3d348029` | squash-merged: PR 256 head = tip |
| `claude/land-check` | `9308f37f8a37` | ancestor of main |
| `claude/land-default` | `49690dabdebd` | ancestor of main |
| `claude/lease-audit-v2` | `4848cd2bffdc` | squash-merged: PR 140 head = tip |
| `claude/lease-rollover` | `b37494b6c7c6` | squash-merged: PR 146 head = tip |
| `claude/lease-validation` | `f42ade9a2ce5` | ancestor of main |
| `claude/loan-sizing-rerecord` | `ff2afc76cefc` | ancestor of main |
| `claude/lockout-flag` | `d2bc86df4ccb` | ancestor of main |
| `claude/lucid-sagan-9ylrg7` | `cbb037ebf112` | ancestor of main |
| `claude/main-audit-fixes` | `3c433686ec76` | ancestor of main |
| `claude/main-green2` | `e62070c7e659` | ancestor of main |
| `claude/main-green3` | `836989b1a8f0` | ancestor of main |
| `claude/main-polish` | `123a7f701b45` | squash-merged: PR 116 head = tip |
| `claude/margins` | `ec36d6473ea3` | squash-merged: PR 172 head = tip |
| `claude/merge-nov06` | `4b228336a670` | squash-merged: PR 143 head = tip |
| `claude/mezz-pref` | `17ad588f8b8e` | squash-merged: PR 273 head = tip |
| `claude/mobile-polish` | `287d3f2a134f` | ancestor of main |
| `claude/model-checks-1031-groundlease` | `16a3fa956e47` | ancestor of main |
| `claude/model-checks-master-lease` | `7e28a536bf2f` | ancestor of main |
| `claude/model-defaults` | `9f3d5f98316d` | ancestor of main |
| `claude/nav-merge` | `6dd652ef5df1` | squash-merged: PR 153 head = tip |
| `claude/navigation` | `e9134ced2047` | squash-merged: PR 152 head = tip |
| `claude/om-freeze-clear` | `2e99e678b836` | ancestor of main |
| `claude/om-unit-statement` | `9b3aefabd0ea` | ancestor of main |
| `claude/one-import` | `947097d710ce` | squash-merged: PR 148 head = tip |
| `claude/one-page-summaries` | `26b9a01611bb` | squash-merged: PR 180 head = tip |
| `claude/optimizer` | `149ec6ccfe92` | squash-merged: PR 274 head = tip |
| `claude/p1-1-nowrap` | `fead165fc339` | ancestor of main |
| `claude/pack-editor` | `37454c92e79c` | squash-merged: PR 211 head = tip |
| `claude/pack-rows` | `782b77456a3d` | squash-merged: PR 213 head = tip |
| `claude/page-polish` | `1600340178d3` | ancestor of main |
| `claude/page-tabs` | `5eea1c33966d` | squash-merged: PR 134 head = tip |
| `claude/pcf-print-argus` | `903fbd185f2e` | ancestor of main |
| `claude/pdf-3` | `ea83584ddd62` | squash-merged: PR 220 head = tip |
| `claude/pdf-align` | `ed5f844428bf` | squash-merged: PR 189 head = tip |
| `claude/pdf-align2` | `031d553e7c9b` | squash-merged: PR 190 head = tip |
| `claude/pdf-holds` | `8292ce83ad84` | squash-merged: PR 198 head = tip |
| `claude/pdf-onepage` | `81c097a78174` | squash-merged: PR 206 head = tip |
| `claude/pdf-polish-3` | `0076a64a4298` | squash-merged: PR 201 head = tip |
| `claude/pdf-polish-4` | `39f50186932c` | squash-merged: PR 202 head = tip |
| `claude/pdf-polish-5` | `d1640c2b99ec` | squash-merged: PR 203 head = tip |
| `claude/pdf-polish-6` | `28fe174b393c` | squash-merged: PR 204 head = tip |
| `claude/pdf-polish-7` | `5c407d504c76` | squash-merged: PR 205 head = tip |
| `claude/pdf-reports-2` | `8b0e11a35a38` | ancestor of main |
| `claude/pdf-style` | `c256a38e03dd` | ancestor of main |
| `claude/pdf-subtabs` | `85a8ab8993ce` | squash-merged: PR 174 head = tip |
| `claude/pdf-summary` | `cf18d6c99fa8` | ancestor of main |
| `claude/phase0-baselines` | `a58a3d579dbd` | ancestor of main |
| `claude/phase1-tables` | `b7deaa6e9726` | ancestor of main |
| `claude/phase2-controls` | `f149f98433f6` | ancestor of main |
| `claude/phone-touch` | `63496b2c75f5` | squash-merged: PR 271 head = tip |
| `claude/photo-fit` | `6090a804e479` | squash-merged: PR 187 head = tip |
| `claude/photo-legend` | `bc536f627416` | squash-merged: PR 184 head = tip |
| `claude/polish-2` | `fa97d3785733` | squash-merged: PR 276 head = tip |
| `claude/polish-3` | `47259003d600` | squash-merged: PR 200 head = tip |
| `claude/polish-a` | `4a37dcb11b7f` | ancestor of main |
| `claude/polish-align` | `904e604d0289` | squash-merged: PR 163 head = tip |
| `claude/polish-align2` | `8dd7c783a535` | squash-merged: PR 164 head = tip |
| `claude/polish-all` | `43a5be98163d` | squash-merged: PR 268 head = tip |
| `claude/polish-b` | `d975c9d2f972` | ancestor of main |
| `claude/polish-batch-2b` | `4112c190cb2e` | ancestor of main |
| `claude/polish-c` | `b2fb8bae12cc` | ancestor of main |
| `claude/polish-everything` | `ebd223b3fef5` | squash-merged: PR 185 head = tip |
| `claude/polish-pass` | `cc57a21f79f6` | ancestor of main |
| `claude/polish-phone` | `ca8635a9a64f` | squash-merged: PR 165 head = tip |
| `claude/polish-review` | `97dbe694d71f` | squash-merged: PR 207 head = tip |
| `claude/polish-review-2` | `fe465f9e1a10` | squash-merged: PR 208 head = tip |
| `claude/portfolio-analysis` | `5be9b9c3e2c4` | squash-merged: PR 279 head = tip |
| `claude/portfolio-cf` | `98ffa281f258` | squash-merged: PR 260 head = tip |
| `claude/portfolio-consolidated-irr` | `6fd921acb97a` | squash-merged: PR 85 head = tip |
| `claude/portfolio-fit` | `223325dbaf62` | squash-merged: PR 255 head = tip |
| `claude/pref-reconcile` | `7f270bf0f486` | ancestor of main |
| `claude/pref-treatments` | `773a31e2a735` | ancestor of main |
| `claude/pref-validation` | `4f5f3970060e` | ancestor of main |
| `claude/price-caps` | `cde705b6f17c` | squash-merged: PR 258 head = tip |
| `claude/price-suggest` | `c502b8010d1f` | squash-merged: PR 250 head = tip |
| `claude/price-suggest-5` | `742365fa1324` | squash-merged: PR 251 head = tip |
| `claude/price-units` | `ea268528c0c2` | squash-merged: PR 252 head = tip |
| `claude/print-unify` | `b8e60114ccfe` | ancestor of main |
| `claude/print-y0` | `100ddeb5dee3` | ancestor of main |
| `claude/property-valuation` | `1a696cabe6b5` | squash-merged: PR 102 head = tip |
| `claude/qa-na` | `8cb1c52e993d` | squash-merged: PR 131 head = tip |
| `claude/quick-fixes` | `9c4c3c5ec5d7` | squash-merged: PR 133 head = tip |
| `claude/reconcile` | `27135a83555f` | ancestor of main |
| `claude/reconcile2` | `a4967db7d8cb` | ancestor of main |
| `claude/recovery-guide-tables` | `def822ab0afe` | ancestor of main |
| `claude/refinance-analysis` | `2c1821c2b616` | squash-merged: PR 100 head = tip |
| `claude/register-tests` | `03f4b2ac22ed` | ancestor of main |
| `claude/registry-part2` | `0ff24a6df116` | squash-merged: PR 99 head = tip |
| `claude/rentroll-validation` | `2d0fcef16898` | reviewed: single merge commit, `git cherry` shows nothing missing from main |
| `claude/report-portfolio` | `ba22795bc3c0` | squash-merged: PR 264 head = tip |
| `claude/report-rebuild` | `f2029fceb3a2` | squash-merged: PR 249 head = tip |
| `claude/report-review` | `5fe74f9ae1a4` | squash-merged: PR 265 head = tip |
| `claude/report-style` | `afee566b8f00` | squash-merged: PR 117 head = tip |
| `claude/report-tables` | `58af74c2fdd7` | squash-merged: PR 215 head = tip |
| `claude/reports-dev` | `439f190cee30` | squash-merged: PR 267 head = tip |
| `claude/reports-pdf` | `cb86e4743bbd` | squash-merged: PR 154 head = tip |
| `claude/required-inputs` | `a90f86d61b90` | ancestor of main |
| `claude/reserves` | `78bdd5960482` | squash-merged: PR 162 head = tip |
| `claude/restore-main` | `b956dc4904f0` | ancestor of main |
| `claude/roadmap-owner-plan` | `bbbed27bbab7` | ancestor of main |
| `claude/rollover-defaults` | `d7df46b2453b` | ancestor of main |
| `claude/scenario-compare` | `136ef0c3171d` | ancestor of main |
| `claude/sens-colors` | `1511a1361bf4` | squash-merged: PR 210 head = tip |
| `claude/sens-redgreen` | `3a0fef02d488` | squash-merged: PR 212 head = tip |
| `claude/shared-loan-sizing` | `e032d10ea41a` | squash-merged: PR 113 head = tip |
| `claude/sharing` | `7d3ea1b1f8b0` | squash-merged: PR 169 head = tip |
| `claude/sidebar-boxes` | `1ccbd73d3ebf` | ancestor of main |
| `claude/sidebar-restore` | `3058ffc9c36b` | ancestor of main |
| `claude/small2` | `d723416cad91` | squash-merged: PR 177 head = tip |
| `claude/source-data` | `8619c70a1862` | squash-merged: PR 261 head = tip |
| `claude/sources-uses-validation` | `278f38671a31` | ancestor of main |
| `claude/status-markers` | `b667870b733a` | ancestor of main |
| `claude/subtab-scroll` | `0f43a82c6018` | squash-merged: PR 126 head = tip |
| `claude/subtab-shape` | `7f849ee0bcea` | squash-merged: PR 121 head = tip |
| `claude/subtabs` | `ed5dbb832cbe` | squash-merged: PR 158 head = tip |
| `claude/subtabs-cells` | `e2883e87f016` | squash-merged: PR 263 head = tip |
| `claude/tab-spacing` | `0d569d32b260` | squash-merged: PR 253 head = tip |
| `claude/table-standard-sizing` | `6011980d6842` | ancestor of main |
| `claude/tables-polish` | `6f9e8fc59006` | ancestor of main |
| `claude/takeout-refinance-validation` | `e8d2bb8e5a8c` | ancestor of main |
| `claude/tax-defaults` | `daa5da28e373` | ancestor of main |
| `claude/test-fixes` | `b40bdcdf05d3` | squash-merged: PR 262 head = tip |
| `claude/tile-align` | `c356e7eae655` | ancestor of main |
| `claude/top-tabs-fit` | `b46746816edf` | ancestor of main |
| `claude/toptabs` | `289d9ceed890` | squash-merged: PR 159 head = tip |
| `claude/tornado-colors` | `d6c3a65c7d4d` | squash-merged: PR 214 head = tip |
| `claude/type-scale` | `4337816f8f40` | integrated in #375 (src/182 and the page-polish test copied; merged as 00379cd) |
| `claude/ui-alignment-home` | `477b4887f605` | ancestor of main |
| `claude/units-split` | `a708781d9087` | squash-merged: PR 119 head = tip |
| `claude/val-engine` | `37d37239d403` | squash-merged: PR 191 head = tip |
| `claude/val-irr` | `d7dfdd2d87b0` | squash-merged: PR 196 head = tip |
| `claude/val-target` | `5ddefb092c11` | squash-merged: PR 193 head = tip |
| `claude/val-workspace` | `c6a91a67a855` | squash-merged: PR 192 head = tip |
| `claude/validation-certification` | `156bedc41530` | ancestor of main |
| `claude/validation-next-plan` | `255e5c3a6915` | ancestor of main |
| `claude/valuation-model` | `40267a026d1f` | squash-merged: PR 275 head = tip |
| `claude/valuation-wiring-on-main` | `f3f34d237f7f` | squash-merged: PR 124 head = tip |
| `claude/value-add` | `a3ac2fc83028` | squash-merged: PR 147 head = tip |
| `claude/verify-print` | `fbc836eddd06` | squash-merged: PR 182 head = tip |
| `claude/vigilant-mccarthy-cytqve` | `2643c9e4f00a` | squash-merged: PR 110 head = tip |
| `claude/visual-polish` | `a3e7a65feefd` | squash-merged: PR 137 head = tip |
| `claude/waterfall-guide` | `e934353000d4` | squash-merged: PR 209 head = tip |
| `claude/waterfall-validation` | `210fff923d4a` | ancestor of main |
| `claude/wf-hurdle-report` | `d2d2a7cc1f53` | ancestor of main |
| `claude/wf-pdf` | `48218b3733a7` | ancestor of main |
| `claude/wf-report` | `ff24e556d3d8` | squash-merged: PR 199 head = tip |
| `claude/wf-steps` | `b9b36f9c6572` | ancestor of main |
| `claude/width-final` | `5e462814ccfa` | squash-merged: PR 179 head = tip |
| `claude/zero-values` | `112a52514209` | ancestor of main |
