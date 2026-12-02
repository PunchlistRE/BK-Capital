// GUIDE CARD, DEBT FIGURES: the debt service (monthly and annual) and the lender DSCR the card shows for a loan input are the certified model's own: the loan, the payment and the DSCR equal what the debt engine
// returns for that value, the payment equals the amortization formula, the DSCR is the deal's lender NOI over the year's debt service (NOI before reserves by default, NOI after reserves when the deal's lender
// basis says so), and after the value is entered the Debt page's own cells show the same figures. The coverage is named "Lender DSCR" (never a bare DSCR).
//   node audit/guide_debt_figures_test.js index.html
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'); const path = require('path');
const A = require(path.join(__dirname, 'deal.js'));

/* BK_STYLE=quick runs this test with the Guide set to Quick: the same checks must pass in either style */
if (process.env.BK_STYLE) { const _l = chromium.launch.bind(chromium); chromium.launch = async (o) => { const br = await _l(o); const nc = br.newContext.bind(br); br.newContext = async (...a) => { const c = await nc(...a); await c.addInitScript(v => { try { localStorage.setItem('bk-guide-style', v); } catch (e) {} }, process.env.BK_STYLE); return c; }; br.newPage = async (...a) => { const c = await br.newContext(...a); return c.newPage(); }; return br; }; }
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  let checks = 0; const bad = []; const check = (n, ok, d) => { checks++; if (!ok) bad.push(n + (d !== undefined ? '  [' + String(d).slice(0, 500) + ']' : '')); console.log((ok ? 'PASS ' : 'FAIL ') + n + (d !== undefined ? '  [' + String(d).slice(0, 500) + ']' : '')); };
  for (const basis of ['', 'after']) {
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort()); await p.goto('file://' + path.resolve(process.argv[2])); await p.waitForTimeout(700);
    await p.evaluate(([A, basis]) => { document.documentElement.classList.add('bk-auth-ok'); bkCreateNewDeal(A); const s = bkLoad(); s.lenderNoiBasis = basis; s.acqLTV = ''; bkSave(s); showSheet('Home'); bkAssistOn(); }, [A, basis]); await p.waitForFunction(() => document.getElementById('bk-spot') && document.getElementById('bk-as-card'), null, { timeout: 20000 }).catch(() => {}); await p.waitForTimeout(300);
    const label = basis ? 'NOI after reserves' : 'NOI before reserves';
    const rows = [];
    for (const v of ['40', '55', '60', '65', '70']) rows.push(await p.evaluate((v) => { const r = bkAssistReview('acqLTV', v); const x = bkReadScratch(() => { const s = bkLoad(); s.acqLTV = Number(v) / 100; bkSave(s); const d = bkDebt(), n = d.dscrNoi, r = s.acqRate / 12, N = s.acqAmort * 12, pm = d.loan * r / (1 - Math.pow(1 + r, -N)); return { loan: d.loan, pmt: d.pmt, dscr: d.dscr, noi: n, pmtF: pm, noiBefore: bkCalc().noi, res: Number(s.reserves) || 0, binding: d.binding }; }); return { v, card: r.after, x }; }, v));
    const bad1 = rows.filter(r => !(Math.abs(r.card.loan - r.x.loan) < 1 && Math.abs(r.card.pmt - r.x.pmt) < 0.01 && Math.abs(r.card.dscr - r.x.dscr) < 1e-9 && Math.abs(r.x.pmt - r.x.pmtF) < 0.5 && Math.abs(r.card.dscr - r.x.noi / (r.x.pmt * 12)) < 1e-6));
    check('lender basis "' + label + '": at 40%, 55%, 60%, 65% and 70% the card’s loan, monthly payment and lender DSCR equal the debt engine’s, the payment equals the amortization formula, and the DSCR is lender NOI over the year’s debt service', bad1.length === 0, JSON.stringify(bad1[0] || rows[3]));
    const nb = rows[3].x; const expectNoi = basis ? nb.noiBefore - nb.res : nb.noiBefore;
    check('lender basis "' + label + '": the NOI behind the DSCR is ' + (basis ? 'NOI after reserves (NOI minus the year’s replacement reserves)' : 'NOI before reserves'), Math.abs(nb.noi - expectNoi) < 1, JSON.stringify([nb.noi, expectNoi, nb.res]));
    /* the card text, then the page's own cells after the value is entered */
    await p.evaluate(() => bkAssistFocus('acqLTV')); await p.waitForTimeout(1200);
    const t = await p.evaluate(() => document.getElementById('bk-as-card').innerText.replace(/\s+/g, ' '));
    check('the card names the coverage "Lender DSCR" and shows the loan, the payment by the month and by the year', /Lender DSCR \d\.\d\dx/.test(t) && /\/mo/.test(t) && /\/yr/.test(t) && !/[^r] DSCR \d/.test(t.replace(/Lender DSCR/g, '')), t.slice(0, 300));
    await p.fill('#as-in', '65'); await p.click('#as-pri'); await p.waitForTimeout(700); await p.click('#as-pri'); await p.waitForTimeout(1500);
    await p.evaluate(() => showSheet('Investment')); await p.waitForTimeout(900);
    const page = await p.evaluate(() => { const g = re => { const tr = [...document.querySelectorAll('#viewport tr')].find(t => re.test(t.cells && t.cells[0] ? t.cells[0].textContent : '')); return tr ? tr.cells[1].textContent.trim() : null; }; const d = bkDebt(); return { loanCell: g(/^Loan$/), dscrCell: g(/Lender DSCR/), dscr: d.dscr, loan: d.loan }; });
    check('after the value is entered, the Debt page’s own Loan and Lender DSCR cells show the figures the card showed (65%)', Math.abs(parseFloat(String(page.dscrCell).replace(/[^0-9.]/g, '')) - rows[3].card.dscr) < 0.006 && Math.abs(Number(String(page.loanCell).replace(/[^0-9.]/g, '')) - rows[3].card.loan) < 1, JSON.stringify([page, rows[3].card]));
    check('no page errors', errs.length === 0, errs.join(' | ')); await p.close();
  }
  console.log('guide debt figures: ' + checks + ' checks, ' + bad.length + ' failures'); if (bad.length) { console.log('FAILED: ' + bad.join(' || ')); process.exit(1); } await b.close();
})();
