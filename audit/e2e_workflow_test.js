// End to end: every analysis, start to finish. For each of the eight analyses a deal is created the way the app creates one, every sheet the
// menu offers is opened (no page error, no NaN / undefined / Infinity / [object Object] on the page), the inputs tie, the analysis's own report
// opens with its sections, and the report printed to PDF carries the same headline figures as the screen. On the deals with cash flows each CSV
// export is built and its figures are compared with the engines the screens draw from and with the text on those screens.
// Each analysis is also checked for FUNCTION, not only for rendering: an independent calculation made here from the raw inputs (not read back from the engine) must equal the engine's figure, and
// that figure must be the one printed on the report. Valuation: NOI / cap rate, per unit, and the withholding gate. Refinance: the three lender tests and the rounded loan, and the loan's response to a
// stricter test. Hold: the sell-now proceeds and tax, and the hold case's IRR as the rate that discounts its own cash flows to zero. Portfolio: totals, loan-to-value and equity. Business: the discount
// factors and the enterprise value rebuilt from the cash flows.
//   node audit/e2e_workflow_test.js [index.html]
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'); const path = require('path'); const fs = require('fs'); const os = require('os'); const { execFileSync } = require('child_process');
const A = require(path.join(__dirname, 'deal.js')), DEV = require(path.join(__dirname, 'devdeal.js')), REFI = require(path.join(__dirname, 'refideal.js'));
const html = path.resolve(process.argv[2] || 'index.html');
let n = 0, fails = 0; const check = (name, ok, detail) => { n++; if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail !== undefined && !ok ? '  ' + String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 600) : '')); };
const BAD = /\bNaN\b|\bundefined\b|\bInfinity\b|\[object Object\]/;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bk-e2e-'));
const pdfText = (f) => { try { return execFileSync('pdftotext', ['-layout', f, '-'], { encoding: 'utf8' }); } catch (e) { return ''; } };

const SEED = {
  acquisition: (p) => p.evaluate(A => { bkCreateNewDeal(Object.assign({}, A, { analysisType: 'acquisition' })); }, A),
  development: (p) => p.evaluate(D => { bkCreateNewDeal(Object.assign({}, D, { analysisType: 'development' })); }, DEV),
  comprehensive: (p) => p.evaluate(A => { bkCreateNewDeal(Object.assign({}, A, { dealId: 'E2E-CU', analysisType: 'comprehensive' })); }, A),
  refinance: (p) => p.evaluate(R => { bkCreateNewDeal(R); }, REFI),
  valuation: (p) => p.evaluate(A => { bkCreateNewDeal({ name: 'ShorePointe', location: 'Stamford, CT', dealId: 'E2E-VAL', dealType: 'Acquisition', analysisType: 'valuation', blankStructure: true });
    const s = bkLoad(); ['units', 'avgRent', 'vacancy', 'taxes', 'insurance', 'utilities', 'rm', 'payroll', 'contract', 'ga', 'gsf', 'propertyType', 'mgmtPct'].forEach(k => { if (A[k] !== undefined) s[k] = A[k]; }); s.valCapRate = 0.055; s.valDate = '11/26/2026'; bkSave(s); }, A),   // mgmtPct is a required input of the shared expenses step: without it the report withholds results (checked below)
  hold: (p) => p.evaluate(A => { bkCreateNewDeal({ name: 'Maple Court', location: 'Stamford, CT', dealId: 'E2E-HOLD', dealType: 'Acquisition', analysisType: 'hold', blankStructure: true });
    const s = bkLoad(); ['units', 'avgRent', 'vacancy', 'taxes', 'insurance', 'utilities', 'rm', 'payroll', 'contract', 'ga', 'gsf', 'mgmtPct', 'propertyType'].forEach(k => { if (A[k] !== undefined) s[k] = A[k]; });
    Object.assign(s, { valDate: '1/1/2027', currentValue: 22000000, saleCostPct: 0.02, exLoanBalance: 11000000, exLoanRate: 0.045, exLoanAmort: 25, exLoanMaturity: '6/30/2033', exPrepay: 110000, holdYears: 5, rentGrowth: 0.03, opexGrowth: 0.03, exitCap: 0.06, holdTaxBasis: 15000000, holdAccumDep: 3000000, holdAnnualDep: 450000 }); bkSave(s); }, A),
  portfolio: (p) => p.evaluate(([A, R]) => { localStorage.removeItem(BK_PORTFOLIO_STORE);
    bkCreateNewDeal(A); bkPortfolioAddCurrent();
    bkCreateNewDeal(Object.assign({}, A, { dealId: 'ACQ-2', name: 'Harbor View', location: 'Boston, MA', purchasePrice: 14000000, avgRent: 1900, units: 60 })); bkPortfolioAddCurrent();
    bkCreateNewDeal(R); bkPortfolioAddCurrent();
    bkCreateNewDeal({ name: 'Core Fund I', dealId: 'E2E-PF', dealType: 'Acquisition', analysisType: 'portfolio', blankStructure: true }); }, [A, REFI]),
  business: (p) => p.evaluate(() => { bkCreateNewDeal({ name: 'Punchlist RE', dealId: 'E2E-BIZ', dealType: 'Acquisition', analysisType: 'business', blankStructure: true }); bkBizSeedPunchlist(); }),
};

(async () => {
  const b = await chromium.launch();
  for (const kind of Object.keys(SEED)) {
    const p = await b.newPage({ viewport: { width: 1440, height: 1000 } }); const errs = []; let at = '(load)';
    p.on('pageerror', e => errs.push(at + ': ' + e.message));
    await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort()); await p.goto('file://' + html); await p.waitForTimeout(700);
    await p.evaluate(() => document.documentElement.classList.add('bk-auth-ok'));
    at = 'seed'; await SEED[kind](p); await p.evaluate(() => showSheet('Home')); await p.waitForTimeout(200);
    const info = await p.evaluate(() => ({ type: bkLoad().analysisType, ready: (function(){ const a = BKReg.of(bkLoad()); try { return a.ready ? a.ready(bkLoad()) : null; } catch (e) { return 'threw ' + e.message; } })(), tie: bkAllInputsTie(),
      sheets: [...new Set([...document.querySelectorAll('#rail-groups [data-sheet]')].map(e => e.dataset.sheet))] }));
    check(kind + ': the deal is created as this analysis', info.type === kind, info.type);
    check(kind + ': ALL INPUTS TIE', info.tie.ok, info.tie.failed);
    const bad = [];
    for (const sh of info.sheets) {
      at = sh; await p.evaluate(sh => { try { showSheet(sh); } catch (e) { window.__e2eErr = sh + ': ' + e.message; } }, sh); await p.waitForTimeout(60);
      const t = await p.evaluate(() => { const v = document.getElementById('viewport'); return v ? v.innerText : ''; });
      const m = t.match(BAD); if (m) { const i = t.indexOf(m[0]); bad.push(sh + ': ...' + t.slice(Math.max(0, i - 80), i + 30).replace(/\s+/g, ' ') + '...'); }
      if (t.trim().length < 40) bad.push(sh + ': the page is (nearly) empty');
    }
    const thrown = await p.evaluate(() => window.__e2eErr || null);
    check(kind + ': every sheet in the menu opens with clean text (' + info.sheets.length + ' sheets)', !bad.length && !thrown, bad.concat(thrown ? [thrown] : []));
    at = 'report'; await p.evaluate(() => bkReportOpen()); await p.waitForTimeout(800);
    // an analysis with its own report opens it as a sheet; the acquisition-family summary opens as a paged overlay (#pl-report-frame)
    const rep = await p.evaluate(() => { const own = bkAnalysisReport && bkAnalysisReport(), f = document.getElementById('pl-report-frame');
      if (own) return { kind: 'sheet', sheet: currentSheet, own, secs: [...document.querySelectorAll('#viewport [data-section]')].map(e => e.getAttribute('data-section')), t: document.getElementById('viewport').innerText };
      const h = window.bkReportHTML(), d = new DOMParser().parseFromString(h, 'text/html');
      return { kind: 'overlay', sheet: 'PDF summary', overlay: !!f, html: h, secs: [...d.querySelectorAll('section.page')].map((e, i) => 'page' + (i + 1)), t: d.body.innerText || d.body.textContent }; });
    const m = rep.t.match(BAD);
    check(kind + ': the report opens (' + (rep.kind === 'sheet' ? rep.sheet : 'paged PDF summary') + ') with its sections, every check tying, clean text',
      (rep.kind === 'sheet' ? rep.own.sheet === rep.sheet && rep.secs.length >= 3 : rep.overlay && rep.secs.length >= 4) && !/Does not tie|Not calculated yet/.test(rep.t) && !m,
      { kind: rep.kind, sheet: rep.sheet, secs: rep.secs, bad: m && rep.t.slice(Math.max(0, rep.t.indexOf(m[0]) - 80), rep.t.indexOf(m[0]) + 20) });
    /* ---- function: an independent calculation from the raw inputs equals the engine, and is what the report prints ---- */
    const D = (v) => '$' + Math.round(v).toLocaleString('en-US');
    if (kind === 'valuation') {
      const f = await p.evaluate(async (A) => { const s = bkLoad(), n = (k) => Number(s[k]) || 0, out = {};
        const egi = n('units') * n('avgRent') * 12 * (1 - n('vacancy')) + n('units') * n('otherIncomePerUnit'), opex = ['taxes', 'insurance', 'utilities', 'rm', 'payroll', 'contract', 'ga', 'marketing', 'turnover'].reduce((a, k) => a + n(k), 0) + n('mgmtPct') * egi;
        out.egi = egi; out.noi = egi - opex; out.value = out.noi / n('valCapRate'); const v = bkValuation(s); out.engNoi = v.calc.noi; out.engValue = v.conclusion.value; out.engPerUnit = v.conclusion.perUnit; out.units = n('units');
        showSheet('Property Valuation Report'); out.text = document.getElementById('viewport').innerText.replace(/\s+/g, ' '); out.secs = document.querySelectorAll('#viewport [data-section]').length;
        s.valCapRate = 0.06; bkSave(s); out.engValue6 = bkValuation(bkLoad()).conclusion.value; showSheet('Property Valuation Report'); out.text6 = document.getElementById('viewport').innerText.replace(/\s+/g, ' ');
        const keep = bkLoad().mgmtPct; s.valCapRate = 0.055; s.mgmtPct = ''; bkSave(s); showSheet('Property Valuation Report'); out.gate = { withheld: /Results are withheld/.test(document.getElementById('viewport').innerText), secs: document.querySelectorAll('#viewport [data-section]').length, canCalc: bkDealReadiness().canCalculate };
        const g = bkLoad(); g.mgmtPct = keep; bkSave(g); showSheet('Property Valuation Report'); out.back = document.querySelectorAll('#viewport [data-section]').length; return out; }, A);
      check('valuation: net operating income rebuilt from the raw inputs equals the engine\'s (' + D(f.noi) + ')', Math.abs(f.noi - f.engNoi) < 0.5, [f.noi, f.engNoi]);
      check('valuation: value = NOI / cap rate (' + D(f.value) + ') equals the engine and is printed on the report, with the value per unit', Math.abs(f.value - f.engValue) < 0.5 && f.text.includes(D(f.engValue)) && f.text.includes(D(f.engPerUnit)) && Math.abs(f.engPerUnit - f.value / f.units) < 0.5, [f.value, f.engValue, f.engPerUnit]);
      check('valuation: a 6.00% cap rate changes the value to NOI / 6.00% and the report follows it', Math.abs(f.engValue6 - f.noi / 0.06) < 0.5 && f.text6.includes(D(f.noi / 0.06)), [f.engValue6, f.noi / 0.06]);   /* the old value may still appear: the sensitivity table lists the 5.50% row */
      check('valuation: with the management fee blank the report withholds its results (no sections, not calculable) and returns when it is entered again', f.gate.withheld && f.gate.secs === 0 && !f.gate.canCalc && f.back >= 3, f.gate);
    }
    if (kind === 'refinance') {
      const f = await p.evaluate(async () => { const s = bkLoad(), n = (k) => Number(s[k]) || 0; const size = () => { const r = bkRefinance(), m = r.main, noi = r.noi, value = noi / r.cap, i = m.rate / 12, N = m.amort * 12;
          const ltv = m.maxLTV * value, dscr = (noi / m.minDSCR / 12) * (1 - Math.pow(1 + i, -N)) / i, dy = noi / m.minDY, low = Math.min(ltv, dscr, dy);
          return { loan: Math.floor(low / 1000) * 1000, raw: low, which: low === ltv ? 'LTV' : low === dscr ? 'DSCR' : 'DY', eng: m.loan, engRaw: m.raw, minDSCR: m.minDSCR, ds1: m.ds1, noi }; };
        const o = {}; o.base = size(); showSheet('Refinance Report'); o.text = document.getElementById('viewport').innerText.replace(/\s+/g, ' ');
        s.lenderMinDSCR = 1.4; bkSave(s); o.strict = size(); s.lenderMinDSCR = 1.25; bkSave(s); o.back = bkRefinance().main.loan; return o; });
      check('refinance: the loan rebuilt from the three lender tests (loan-to-value, debt service coverage, debt yield; lowest, rounded down to $1,000) equals the engine\'s ' + D(f.base.eng) + ', and the report prints it', f.base.loan === f.base.eng && Math.abs(f.base.raw - f.base.engRaw) < 0.5 && f.text.includes(D(f.base.eng)), [f.base.loan, f.base.eng, f.base.which]);
      check('refinance: the first-year debt service on that loan holds the coverage the lender requires (NOI / debt service >= ' + f.base.minDSCR + ')', f.base.noi / f.base.ds1 >= f.base.minDSCR - 1e-6, [f.base.noi / f.base.ds1, f.base.minDSCR]);
      check('refinance: a stricter 1.40x test shrinks the loan to the independently sized amount, and the original loan comes back at 1.25x', f.strict.loan === f.strict.eng && f.strict.eng < f.base.eng && f.back === f.base.eng, [f.strict.loan, f.strict.eng, f.base.eng, f.back]);
    }
    if (kind === 'hold') {
      const f = await p.evaluate(async () => { const s = bkLoad(), n = (k) => Number(s[k]) || 0, h = bkHold(), o = {};
        const price = n('currentValue'), costs = price * n('saleCostPct'), payoff = n('exLoanBalance') + n('exPrepay'), adj = n('holdTaxBasis') - n('holdAccumDep'), gain = price - costs - adj, recap = Math.min(gain, n('holdAccumDep')) * 0.25, cg = (gain - Math.min(gain, n('holdAccumDep'))) * 0.20;
        o.net = price - costs - payoff - (recap + cg); o.eng = h.now.net; o.tax = recap + cg; o.engTax = h.now.tax;
        const f1 = h.hold.flows.map((x) => Number(x.v != null ? x.v : x.cf != null ? x.cf : x)); o.flows = f1.length; const npv = (r) => f1.reduce((a, c, t) => a + c / Math.pow(1 + r, t), 0); o.npvAtIrr = npv(h.hold.irr); o.irr = h.hold.irr; o.scale = Math.abs(f1[0]) || 1; o.npvAtHigher = npv(h.hold.irr + 0.02);
        showSheet('Hold vs Sell Report'); o.text = document.getElementById('viewport').innerText.replace(/\s+/g, ' '); o.irrTxt = (h.hold.irr * 100).toFixed(2) + '%'; o.call = h.call; return o; });
      check('hold: sell-now net proceeds rebuilt from the raw inputs (price, 2% costs, loan and prepayment, 25% recapture, 20% gain) = the engine\'s ' + D(f.eng) + ', and the report prints it', Math.abs(f.net - f.eng) < 0.5 && Math.abs(f.tax - f.engTax) < 0.5 && f.text.includes(D(f.eng)), [f.net, f.eng, f.tax, f.engTax]);
      check('hold: the hold case\'s IRR (' + f.irrTxt + ') is the rate that discounts its own cash flows to zero (not just a number on a page), and the report prints it', f.flows >= 2 && Math.abs(f.npvAtIrr) < f.scale * 1e-4 && f.npvAtHigher < 0 && f.text.includes(f.irrTxt), [f.npvAtIrr, f.npvAtHigher, f.irrTxt]);
    }
    if (kind === 'portfolio') {
      const f = await p.evaluate(async () => { const a = bkPortfolioAnalysis(), L = bkPortfolioLoad().map((x) => bkPortfolioMetricsFor(x)), o = {}; o.debt = L.reduce((q, m) => q + m.loan, 0); o.engDebt = a.debt; o.gav = a.gav; o.equity = a.equity; o.ltv = a.ltv; o.count = a.count; o.n = L.length;
        o.contrib = L.reduce((q, m) => q + m.contributed, 0); o.engContrib = a.C.contrib; showSheet('Portfolio Report'); o.text = document.getElementById('viewport').innerText.replace(/\s+/g, ' '); return o; });
      check('portfolio: debt is the sum of the holdings\' loans, equity = value - debt, loan-to-value = debt / value, and the report prints the value and the debt', f.count === f.n && f.n >= 2 && Math.abs(f.debt - f.engDebt) < 0.5 && Math.abs(f.equity - (f.gav - f.debt)) < 0.5 && Math.abs(f.ltv - f.debt / f.gav) < 1e-9 && f.text.includes(D(f.gav)) && f.text.includes(D(f.debt)), [f.debt, f.engDebt, f.gav, f.equity, f.ltv]);
      check('portfolio: the combined contributed equity is the sum of each holding\'s', Math.abs(f.contrib - f.engContrib) < 0.5, [f.contrib, f.engContrib]);
    }
    if (kind === 'business') {
      const f = await p.evaluate(async () => { const m = bkBizModel(), d = m.dcf, o = {}; let pv = 0, dfOk = true, fcfOk = true; d.rows.forEach((x, i) => { const df = 1 / Math.pow(1 + d.rate, i + 0.5); if (Math.abs(df - x.df) > 1e-9) dfOk = false; if (Math.abs(x.fcf - (x.ebitda - x.capex - x.nwc)) > 0.5) fcfOk = false; pv += x.fcf * df; });
        o.dfOk = dfOk; o.fcfOk = fcfOk; o.ev = pv + d.pvTV; o.engEv = d.ev; o.bear = m.cases.bear.ev; o.base = m.cases.base.ev; o.bull = m.cases.bull.ev; showSheet('Business Report'); o.text = document.getElementById('viewport').innerText.replace(/\s+/g, ' '); return o; });
      check('business: mid-year discount factors and free cash flow (EBITDA - capex - change in working capital) rebuilt year by year', f.dfOk && f.fcfOk, [f.dfOk, f.fcfOk]);
      check('business: enterprise value = discounted free cash flow + discounted terminal value, rebuilt here, equals the engine\'s ' + D(f.engEv) + ' and is printed on the report; bear < base < bull', Math.abs(f.ev - f.engEv) < 1 && f.text.includes(D(f.engEv)) && f.bear < f.base && f.base < f.bull, [f.ev, f.engEv, f.bear, f.base, f.bull]);
    }
    // the report printed: the headline money figures it shows are in the PDF
    const pdf = path.join(tmp, kind + '.pdf');
    if (rep.kind === 'overlay') { const q = await b.newPage(); await q.setContent(rep.html, { waitUntil: 'load' }); await q.pdf({ path: pdf, preferCSSPageSize: true, printBackground: true }); await q.close(); await p.evaluate(() => bkReportClose()); }
    else { await p.emulateMedia({ media: 'print' }); await p.pdf({ path: pdf, preferCSSPageSize: true, printBackground: true }); await p.emulateMedia({ media: 'screen' }); }
    const pt = pdfText(pdf).replace(/\s+/g, ' ');
    const money = [...new Set((rep.t.replace(/\s+/g, ' ').match(/\$\d{1,3}(,\d{3}){2,}/g) || []))].slice(0, 16);
    const missing = money.filter(x => pt.indexOf(x) < 0);
    check(kind + ': the report\'s PDF carries the figures the report shows (' + money.length + ' $ figures)', money.length >= 2 && missing.length === 0 && pt.length > 1500, { missing, chars: pt.length });
    if (/acquisition|development|comprehensive/.test(kind)) {
      at = 'exports';
      const ex = await p.evaluate(() => {
        // every dataset through the export registry, exactly as the Data Export page and the Full Deal zip build them
        const built = {}; const out = { list: BK_EXPORT_REGISTRY.map(r => { const d = bkExportSafeBuild(r); built[r.key] = d; return { key: r.key, available: d.available, note: d.note, rows: d.count, bad: d.available && /NaN|Infinity/.test(JSON.stringify(d.rows)) ? 1 : 0 }; }) };
        const a = bkAnnualCF(), mr = bkMonthlyReturns(), aex = built.annualcf, mex = built.monthlycf, dex = built.debt;
        const sum = (rows, i) => rows.filter(r => typeof r[0] === 'number').reduce((s, r) => s + (Number(r[i]) || 0), 0), val = (b, k) => { const r = b.rows.find(r => r[0] === k); return r ? r[1] : undefined; };
        // acquisition: the stabilized annual engine; development: the development cash flow by year (the monthly series summed), with its levered IRR
        out.annualNOI = !!aex && (/develop/i.test(bkLoad().dealType) ? Math.abs(sum(aex.rows, aex.headers.indexOf('Net Cash Flow')) - mr.rows.reduce((s, r) => s + r.cf, 0)) < 1 && Math.abs(val(aex, 'Levered IRR') - mr.irr) < 1e-12
          : Math.abs(aex.rows[0][3] - a.arr[0].noi) < 0.01 && Math.abs(val(aex, 'Unlevered IRR') - a.irr) < 1e-12);
        out.monthlyCF = !!mex && Math.abs(sum(mex.rows, mex.headers.indexOf('Net Cash Flow')) - mr.rows.reduce((s, r) => s + r.cf, 0)) < 1 && Math.abs(val(mex, 'Levered IRR') - mr.irr) < 1e-12;
        const fmt$ = v => '$' + Math.round(v).toLocaleString('en-US'), fmtP = (v, d) => (v * 100).toFixed(d) + '%';
        const v = typeof bkDevDebtView === 'function' ? bkDevDebtView() : null, d = bkDebt();
        // the loan the debt export leads with: the construction commitment on a development, the sized loan otherwise
        out.loanKey = v ? 'Construction Commitment' : 'Loan Amount'; out.loanVal = val(dex, out.loanKey); out.loanEngine = v ? v.commit : d.loan;
        out.debt = !!dex && Math.abs(out.loanVal - out.loanEngine) < 0.01 && (!v || Math.abs(val(dex, 'Permanent Loan') - (v.takeout ? v.permLoan : 0)) < 0.01);
        showSheet('Returns'); const rt = document.getElementById('viewport').innerText; out.irrOnScreen = { irr: fmtP(mr.irr, 2), shown: rt.indexOf(fmtP(mr.irr, 2)) >= 0 || rt.indexOf(fmtP(mr.irr, 1)) >= 0 };
        showSheet('Debt'); const dt = document.getElementById('viewport').innerText; showSheet('Debt Schedule'); const ds = document.getElementById('viewport').innerText;
        out.loanOnScreen = { loan: fmt$(out.loanEngine), shown: (dt + ds).indexOf(fmt$(out.loanEngine)) >= 0 };
        if (v && v.takeout) out.permOnScreen = { perm: fmt$(v.permLoan), shown: (dt + ds).indexOf(fmt$(v.permLoan)) >= 0 };
        out.zip = (function(){ try { return bkExportFullDealFiles().length; } catch (e) { return 'threw ' + e.message; } })();
        return out; });
      const unav = ex.list.filter(x => !x.available && !/Development deals only|no development|No rent roll|no investor|No investors|No registry investors/i.test(String(x.note || '')));
      check(kind + ': every CSV dataset builds (or says plainly why it does not apply)', unav.length === 0 && ex.list.every(x => !x.bad), unav.concat(ex.list.filter(x => x.bad)));
      check(kind + ': Annual CF export = the annual engine (' + (kind === 'development' ? 'development cash flow, levered IRR' : 'NOI, unlevered IRR') + ')', ex.annualNOI);
      check(kind + ': Monthly CF export = the monthly engine (sum of net cash flow, levered IRR)', ex.monthlyCF);
      check(kind + ': Debt Schedule export = the debt engine (' + ex.loanKey + (kind === 'development' ? ', permanent loan' : '') + ')', ex.debt, ex);
      check(kind + ': the levered IRR in the export is the one on the Returns page', ex.irrOnScreen.shown, ex.irrOnScreen);
      check(kind + ': the loan in the export is the one on the Debt pages', ex.loanOnScreen.shown && (!ex.permOnScreen || ex.permOnScreen.shown), [ex.loanOnScreen, ex.permOnScreen]);
      check(kind + ': the Full Deal export zips every available dataset', typeof ex.zip === 'number' && ex.zip === ex.list.filter(x => x.available).length, ex.zip);
    }
    if (/acquisition|development|comprehensive/.test(kind)) {   // one IRR, one figure: Home, the Returns page and the footer bar print the engine's levered IRR the same way
      const same = await p.evaluate(async () => { const f = () => { const k = document.getElementById('bk-kpibar'); return k ? (k.innerText.match(/LEVERED IRR\s*\n?\s*(-?[\d.]+%)/i) || [])[1] : null; }, pg = () => (document.getElementById('viewport').innerText.match(/LEVERED IRR\s*\n?\s*(-?[\d.]+%)/i) || [])[1];
        const eng = (bkMonthlyReturns().irr * 100).toFixed(2) + '%', o = { eng }; for (const sh of ['Home', 'Returns']) { showSheet(sh); await new Promise(r => setTimeout(r, 150)); o[sh] = pg(); o[sh + ' footer'] = f(); } return o; });
      check(kind + ': the levered IRR reads the same on Home, on Returns and in the footer bar (the engine\'s, to two decimals)', same.Home === same.eng && same.Returns === same.eng && same['Home footer'] === same.eng && same['Returns footer'] === same.eng, same); }
    check(kind + ': no page errors from start to finish', errs.length === 0, errs.slice(0, 3));
    await p.close();
  }
  console.log('end to end: ' + n + ' checks, ' + fails + ' failures'); await b.close(); process.exit(fails ? 1 : 0);
})();
