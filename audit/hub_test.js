// PROJECT HUB (src/240): the starting point. Saved projects with a status derived from the existing readiness gate and deal review, resume/open/review, per-project Guide mode,
// and the New Analysis walk-through. Looking at the hub writes nothing; a status is never stored, so a changed input changes it at once.
//   node audit/hub_test.js index.html
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'); const path = require('path');
const A = require(path.join(__dirname, 'deal.js')), D = require(path.join(__dirname, 'devdeal.js'));
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  let checks = 0; const bad = []; const check = (n, ok, d) => { checks++; if (!ok) bad.push(n + (d !== undefined ? '  [' + String(d).slice(0, 300) + ']' : '')); console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && d !== undefined ? '  [' + String(d).slice(0, 300) + ']' : '')); };
  const p = await b.newPage({ viewport: { width: 1280, height: 1000 } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort()); await p.goto('file://' + path.resolve(process.argv[2])); await p.waitForTimeout(700);
  /* 1. a first-time user: the introduction, the eight analyses as they exist, one line of document imports, no project list */
  await p.evaluate(() => { document.documentElement.classList.add('bk-auth-ok'); showSheet('Home'); }); await p.waitForTimeout(600);
  const f = await p.evaluate(() => ({ hub: !!document.querySelector('.hub'), intro: /Welcome to BK Capital/.test(document.querySelector('.hub').innerText), btn: /New analysis/.test(document.querySelector('.hub-new').textContent), cards: document.querySelectorAll('.pl-an').length, rows: document.querySelectorAll('.hub-row').length }));
  check('a first-time user sees the introduction, New analysis, the eight existing analysis cards and no project rows', f.hub && f.intro && f.btn && f.cards === 8 && f.rows === 0, JSON.stringify(f));
  /* 2. returning user: saved projects with status */
  await p.evaluate(([A, D]) => { const save = (d, x) => { bkCreateNewDeal(d); bkSave(Object.assign(bkLoad(), d, x)); bkPortfolioAddCurrent(); };
    save(A, { dealId: 'one', name: 'One', _guideMode: 'guide' }); save(A, { dealId: 'two', name: 'Two', _guideMode: 'manual', purchasePrice: undefined }); save(D, { dealId: 'dev', name: 'Dev' });
    bkCreateNewDeal({ name: 'Blank', dealId: 'BLANK', dealType: 'Acquisition', analysisType: 'acquisition', blankStructure: true }); showSheet('Home'); }, [A, D]); await p.waitForTimeout(1500);
  const rows = await p.evaluate(() => bkHubProjects().map(x => ({ n: x.d.name, st: x.st.state, mode: x.mode, open: !!x.open })));
  check('every saved project and the open one is listed, the open one first', rows.length === 4 && rows[0].n === 'Blank' && rows[0].open, JSON.stringify(rows));
  check('the open blank project is Incomplete and a project missing its price is not Ready', rows[0].st === 'incomplete' && rows.find(r => r.n === 'Two').st !== 'ready', JSON.stringify(rows));
  const ind = await p.evaluate(() => bkHubProjects().map(x => { const snap = x.open ? bkLoad() : x.d; return bkScenarioRun(snap, () => { const rd = bkDealReadiness(), q = bkDealFindings(bkLoad(), { measure: false }), look = q.findings.filter(f => f.tier <= 4).length; return (rd && rd.canCalculate === false ? 'incomplete' : look ? 'review' : 'ready') === x.st.state; }); }));
  check('each status equals the existing readiness gate and deal review run independently on that project', ind.every(Boolean), JSON.stringify(ind));
  check('each project keeps its own Guide mode (Guided / Manual)', rows.find(r => r.n === 'One').mode === 'guide' && rows.find(r => r.n === 'Two').mode === 'manual');
  const before = await p.evaluate(() => JSON.stringify([bkPortfolioLoad(), bkLoad()]));
  await p.evaluate(() => { showSheet('Home'); }); await p.waitForTimeout(500);
  check('drawing the hub writes nothing to the deal or the portfolio', (await p.evaluate(() => JSON.stringify([bkPortfolioLoad(), bkLoad()]))) === before);
  /* 3. a status is never stored: change an input on the open project and the hub follows */
  const live = await p.evaluate(async (A) => { bkCreateNewDeal(A); bkSave(Object.assign(bkLoad(), A, { dealId: 'LIVE', name: 'Live' })); showSheet('Home'); await new Promise(r => setTimeout(r, 400));
    const s1 = bkHubProjects().find(x => x.d.name === 'Live').st.state; const s = bkLoad(); const price = s.purchasePrice; s.purchasePrice = ''; bkSave(s); await new Promise(r => setTimeout(r, 100)); const s2 = bkHubProjects().find(x => x.d.name === 'Live').st.state;
    const s3 = bkLoad(); s3.purchasePrice = price; bkSave(s3); const s4 = bkHubProjects().find(x => x.d.name === 'Live').st.state; return { s1, s2, s4 }; }, A);
  check('removing the price makes the open project Incomplete at once, and putting it back restores the earlier status (nothing is remembered as ready)', live.s2 === 'incomplete' && live.s1 !== 'incomplete' && live.s4 === live.s1, JSON.stringify(live));
  /* 4. opening a project: the open one is saved first, its own mode applies */
  const op = await p.evaluate(async () => { const n0 = bkPortfolioLoad().length; bkHubOpen('one'); await new Promise(r => setTimeout(r, 900)); const a = { name: bkLoad().name, mode: bkLoad()._guideMode, steps: bkGuideActive(), walk: !!(document.getElementById('bk-wt-bar') || document.getElementById('bk-wt-stop')), saved: bkPortfolioLoad().some(d => d.dealId === 'LIVE'), sheet: currentSheet };
    bkHubOpen('two'); await new Promise(r => setTimeout(r, 900)); return { a, b: { name: bkLoad().name, guide: bkGuideActive(), walk: !!(document.getElementById('bk-wt-bar') || document.getElementById('bk-wt-stop')), sheet: currentSheet } }; });
  /* updated with the Guided Autopilot walkthrough (src/242b): a Guided project resumed from the hub starts the walkthrough on the working pages, not the step-by-step Guide pages (so the step-pages mode is off while it runs), and opening the next project ends the walk */
  check('opening a project saves the open one first, then opens it in its own mode (Guided starts the walkthrough, never the step-by-step pages; Manual opens the model with no walkthrough)', op.a.name === 'One' && op.a.mode === 'guide' && op.a.walk && op.a.steps === false && op.a.saved && op.b.name === 'Two' && op.b.guide === false && op.b.walk === false && op.b.sheet === 'Deal Underwrite', JSON.stringify(op));
  const tg = await p.evaluate(async () => { bkHubOpen('one'); await new Promise(r => setTimeout(r, 700)); bkGuideToggle(); await new Promise(r => setTimeout(r, 300)); const off = bkLoad()._guideMode; bkGuideToggle(); await new Promise(r => setTimeout(r, 300)); return { off, other: bkPortfolioLoad().find(d => d.dealId === 'two')._guideMode }; });
  check('the header Guide toggle never changes a project\'s saved mode (Autopilot stays Autopilot when paused)', tg.off === 'guide' && tg.other === 'manual', JSON.stringify(tg));
  /* 5. New Analysis */
  const wz = await p.evaluate(async () => { const out = []; const t = () => document.getElementById('pl-modal').querySelector('h3').textContent; bkHubNew(); out.push(t()); out.push(document.querySelectorAll('#pl-modal .hub-an').length);
    bkHubPick('a', 'development'); out.push(t()); out.push(document.querySelector('#pl-modal button.primary').disabled); bkHubPick('mode', 'guide'); out.push(document.querySelector('#pl-modal button.primary').disabled); bkHubStep(3); out.push(t()); document.getElementById('hub-nm').value = 'Wizard Tower'; bkHubStep(4); out.push(t()); out.push([...document.querySelectorAll('#pl-modal .hub-doc')].map(x => x.querySelector('b').textContent).join('|'));
    const n0 = bkPortfolioLoad().length; bkHubCreate('MANUAL'); await new Promise(r => setTimeout(r, 700)); return { out, name: bkLoad().name, dt: bkLoad().dealType, at: bkLoad().analysisType, mode: bkLoad()._guideMode, sheet: currentSheet, walk: !!(document.getElementById('bk-wt-bar') || document.getElementById('bk-wt-stop')), closed: !document.getElementById('pl-modal').classList.contains('open'), saved: bkPortfolioLoad().length >= n0 }; });
  check('New Analysis: the analysis, how to work (nothing preselected), a name, then how to begin with two choices: upload documents or start the analysis (owner decision, December 2026; the six document buttons all led to the same import page)',
    wz.out[0] === 'What are you analysing?' && wz.out[1] === 8 && wz.out[2] === 'How do you want to work?' && wz.out[3] === true && wz.out[4] === false && wz.out[5] === 'Name the project' && wz.out[6] === 'How do you want to begin?' && wz.out[7] === 'Upload documents|Start analysis', JSON.stringify(wz.out));
  check('creating it makes a project of that existing analysis and deal type, in the chosen mode, lands on the inputs page (Manual: the first page; Guided Autopilot: the walkthrough goes straight to the first input page, src/242b), and saved the previous project', wz.name === 'Wizard Tower' && wz.at === 'development' && wz.dt === 'Development' && wz.mode === 'guide' && (wz.sheet === 'Deal Underwrite' || (wz.walk && !/^(Home|Import|Guide)$/.test(wz.sheet))) && wz.closed && wz.saved, JSON.stringify(wz));
  const dc = await p.evaluate(async () => { bkHubNew('acquisition'); bkHubPick('mode', 'manual'); bkHubStep(3); document.getElementById('hub-nm').value = 'From Docs'; bkHubStep(4); bkHubCreate('OM'); await new Promise(r => setTimeout(r, 700)); return { name: bkLoad().name, mode: bkLoad()._guideMode, sheet: currentSheet }; });
  check('choosing a document option creates the project and opens the existing import, in Manual', dc.name === 'From Docs' && dc.mode === 'manual' && dc.sheet === 'Import', JSON.stringify(dc));
  /* 6. the hub is always reachable and returning to it loses nothing */
  const rt = await p.evaluate(async () => { const before = JSON.stringify(bkLoad()); showSheet('Deal Underwrite'); await new Promise(r => setTimeout(r, 300)); showSheet('Home'); await new Promise(r => setTimeout(r, 500)); return { same: JSON.stringify(bkLoad()) === before, hub: !!document.querySelector('.hub'), cur: /From Docs/i.test((document.querySelector('.hub-cur .pl-hero h2') || {}).textContent || '') }; });
  check('returning to the hub from an open project loses nothing and keeps the open project\'s own overview under it', rt.same && rt.hub && rt.cur, JSON.stringify(rt));
  /* the two choices: the chosen card is highlighted at once (the other dimmed), then the project opens: upload goes to the import page, start analysis to the first page */
  const ch = await p.evaluate(async () => { const out = {}; for (const [how, nm] of [['DOCS', 'Choice Docs'], ['MANUAL', 'Choice Start']]) {
      bkHubNew('acquisition'); bkHubPick('mode', 'manual'); bkHubStep(3); document.getElementById('hub-nm').value = nm; bkHubStep(4);
      const btns = [...document.querySelectorAll('#pl-modal .hub-doc')]; const btn = btns[how === 'DOCS' ? 0 : 1]; btn.click();
      const hi = btn.classList.contains('on') && !btns[how === 'DOCS' ? 1 : 0].classList.contains('on') && !!document.querySelector('#pl-modal .hub-docs.picked');
      await new Promise(r => setTimeout(r, 900)); out[how] = { hi, name: bkLoad().name, sheet: currentSheet, closed: !document.getElementById('pl-modal').classList.contains('open') }; } return out; });
  check('choosing upload or start analysis highlights the chosen card at once, then opens the project: upload on the import page, start analysis on the first page', ch.DOCS.hi && ch.MANUAL.hi && ch.DOCS.name === 'Choice Docs' && ch.DOCS.sheet === 'Import' && ch.MANUAL.name === 'Choice Start' && ch.MANUAL.sheet === 'Deal Underwrite' && ch.DOCS.closed && ch.MANUAL.closed, JSON.stringify(ch));
  check('no page errors', errs.length === 0, errs.join(' | '));
  console.log('hub: ' + checks + ' checks, ' + bad.length + ' failures'); if (bad.length) { console.log('FAILED: ' + bad.join(' || ')); process.exit(1); } await b.close();
})();
