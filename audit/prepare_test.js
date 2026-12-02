// COMPLETE ANALYSIS and PREPARE REPORT (src/245): one shared reading decides whether an analysis can be marked complete; the mark is never trusted (any later change to an assumption or a confirmation makes it stale);
// a report prepared from the page is Final only while the analysis is complete and current, otherwise a Draft that says why; reports made any other way are untouched; nothing is written but the _ready record.
//   node audit/prepare_test.js index.html
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'); const path = require('path');
const A = require(path.join(__dirname, 'deal.js'));
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  let checks = 0; const bad = []; const check = (n, ok, d) => { checks++; if (!ok) bad.push(n + (d !== undefined ? '  [' + String(d).slice(0, 300) + ']' : '')); console.log((ok ? 'PASS ' : 'FAIL ') + n + (d !== undefined ? '  [' + String(d).slice(0, 300) + ']' : '')); };
  const p = await b.newPage({ viewport: { width: 1280, height: 900 } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort()); await p.goto('file://' + path.resolve(process.argv[2])); await p.waitForTimeout(700);
  await p.evaluate((A) => { document.documentElement.classList.add('bk-auth-ok'); bkCreateNewDeal(A); showSheet('Home'); }, A); await p.waitForTimeout(1200);
  check('Home shows the Complete analysis card for the open project', await p.evaluate(() => !!document.getElementById('bkp-card')));
  const s0 = await p.evaluate(() => ({ st: bkAnalysisState(), fp: bkFingerprint(), mark: bkAnalysisMarkComplete(), plain: !/bk-stamp/.test(bkReportHTML()) }));
  check('with inputs outstanding it cannot be marked complete, and a report made the usual way carries no stamp', s0.st.status === 'none' && !s0.st.complete && s0.st.outstanding > 0 && s0.mark === false && s0.plain, JSON.stringify(s0));
  const d0 = await p.evaluate(() => { bkPrepareOpen(); const r = [...document.querySelectorAll('#bkp .bkp-r button.primary')].map(x => x.disabled); bkPrepareClose(); return r; });
  check('Final is disabled for every report while the analysis is not complete', d0.length === 3 && d0.every(Boolean), JSON.stringify(d0));
  await p.evaluate(() => { const D = { taxRate: 0.37, depRecaptureRate: 0.25, capGainsRate: 0.2, landValuePct: 0.2 };
    for (let i = 0; i < 80; i++) { const c = bkCompletion(), cf = c.confirmations[0]; if (cf) { if (window.BK_TAX_RATES && BK_TAX_RATES[cf.k]) bkTaxRateConfirm(cf.k); else bkModelDefaultConfirm(cf.k); continue; }
      if (c.missing.length) { const m = c.missing[0], s = bkLoad(); s[m.k] = D[m.k] !== undefined ? D[m.k] : 1; bkSave(s); if (window.BK_TAX_RATES && BK_TAX_RATES[m.k]) bkTaxRateConfirm(m.k); continue; } break; } });
  const r1 = await p.evaluate(() => { const before = bkFingerprint(), ok = bkAnalysisMarkComplete(), after = bkFingerprint(); return { ok, same: before === after, st: bkAnalysisState() }; });
  check('with every input entered and every default confirmed it is marked complete and current; marking changes no assumption', r1.ok && r1.same && r1.st.status === 'current', JSON.stringify(r1));
  const f1 = await p.evaluate(() => { const d = [...(function(){ bkPrepareOpen(); const r = [...document.querySelectorAll('#bkp .bkp-r button.primary')].map(x => x.disabled); bkPrepareClose(); return r; })()]; window.bkPrepare; return d; });
  check('Final is available for every report while it is current', f1.length === 3 && f1.every(x => !x), JSON.stringify(f1));
  const html1 = await p.evaluate(() => { const orig = window.bkReportOpen; let got = null; window.bkReportOpen = function(){ got = bkReportHTML(); }; bkPrepare(0, 'Final'); window.bkReportOpen = orig; return got; });
  check('a Final report is stamped Final with the completion date on every page', /bk-stamp f fx/.test(html1 || '') && /Final · analysis completed/.test(html1 || ''), (html1 || '').slice(0, 0));
  const html2 = await p.evaluate(() => { const orig = window.bkReportOpen; let got = null; window.bkReportOpen = function(){ got = bkReportHTML(); }; bkPrepare(0, 'Draft'); window.bkReportOpen = orig; return got; });
  check('a Draft report is stamped Draft even when the analysis is complete', /bk-stamp d fx/.test(html2 || '') && /Draft · prepared as a draft/.test(html2 || ''));
  const st2 = await p.evaluate(() => { const s = bkLoad(); s.exitCap = Number(s.exitCap) + 0.005; bkSave(s); return bkAnalysisState(); });
  check('changing an assumption after completion makes it "changed since completion" at once', st2.status === 'stale' && /changed/i.test(st2.reason), JSON.stringify(st2));
  const html3 = await p.evaluate(() => { const orig = window.bkReportOpen; let got = null; window.bkReportOpen = function(){ got = bkReportHTML(); }; bkPrepare(0, 'Final'); window.bkReportOpen = orig; return got; });
  check('asking for Final on a stale analysis gives a Draft that says why (a stale record is never trusted)', /bk-stamp d fx/.test(html3 || '') && /Draft · Assumptions or confirmations have changed/.test(html3 || ''));
  const st3 = await p.evaluate(() => { const s = bkLoad(); s.exitCap = Number(s.exitCap) - 0.005; bkSave(s); return bkAnalysisState(); });
  check('putting the assumption back to what was completed makes the record match again (the reading is redone from the saved project each time)', st3.status === 'current', JSON.stringify(st3));
  const ph = await b.newPage({ viewport: { width: 390, height: 844 } }); await ph.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort()); await ph.goto('file://' + path.resolve(process.argv[2])); await ph.waitForTimeout(700);
  await ph.evaluate((A) => { document.documentElement.classList.add('bk-auth-ok'); bkCreateNewDeal(A); showSheet('Home'); bkPrepareOpen(); }, A); await ph.waitForTimeout(500);
  const pm = await ph.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, box: Math.round(document.querySelector('.bkp-box').getBoundingClientRect().right) }));
  check('on a phone the dialog fits the screen and nothing scrolls sideways', pm.sw <= pm.iw + 1 && pm.box <= pm.iw + 1, JSON.stringify(pm));
  check('no page errors', errs.length === 0, errs.join(' | '));
  console.log('prepare: ' + checks + ' checks, ' + bad.length + ' failures'); if (bad.length) { console.log('FAILED: ' + bad.join(' || ')); process.exit(1); } await b.close();
})();
