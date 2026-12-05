// Page polish (owner, November 2026): one look across the analysis pages and a compact phone toolbar. Presentation only: no figure, label of a result or page changes.
//   tables outside the house table take its type (12 px, plain headers) on a desktop and right-align figures; every page but Home carries its one-line description; the snapshot says what sized the loan;
//   on a phone the toolbar is two rows (Sheets beside the steps; case, save status and undo on one row), the save status reads in full as "Local only" with the sentence in its tooltip, Undo is its arrow.
//   node audit/page_polish_test.js index.html
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'); const path = require('path');
const A = require(path.join(__dirname, 'deal.js'));
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  let checks = 0, fails = 0; const failed = []; const check = (n, ok, d) => { checks++; if (!ok) { fails++; failed.push(n.slice(0, 80)); } console.log((ok ? 'PASS ' : 'FAIL ') + n + (d !== undefined ? '  [' + String(d).slice(0, 400) + ']' : '')); };
  const open = async (w, h) => { const ctx = await b.newContext({ viewport: { width: w, height: h } }), p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
    await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort()); await p.goto('file://' + path.resolve(process.argv[2])); await p.waitForTimeout(700);
    await p.evaluate((d) => { document.documentElement.classList.add('bk-auth-ok'); bkCreateNewDeal(d); }, A); return p; };
  const p = await open(1400, 900);
  const before = await p.evaluate(() => JSON.stringify([bkMonthlyReturns().irr, bkDebt().loan, bkCalc().noi]));
  const tb = await p.evaluate(async () => { const o = {}; showSheet('Debt'); await new Promise(r => setTimeout(r, 400)); const hc = document.querySelector('#viewport table.fin[data-bk-fam] tbody td'); o.__house = hc ? getComputedStyle(hc).fontSize : null; for (const s of ['Financing Lab', 'Financing Compare', 'Pre-Offer Bid', 'Sensitivity', 'Investment Target', 'Equity Waterfall']) { showSheet(s); await new Promise(r => setTimeout(r, 400)); const v = document.getElementById('viewport'); const cells = [...v.querySelectorAll('table.bk-pt td, table.bk-pt th')]; o[s] = { n: cells.length, sizes: [...new Set(cells.map(c => getComputedStyle(c).fontSize))], left: [...v.querySelectorAll('table.bk-pt td.bk-pt-n:not(.bk-col-chip)')].filter(td => getComputedStyle(td).textAlign !== 'right').length }; } return o; });
  /* The house table's type is read from the house table itself (12px when this check was written; the type scale of #342 set body text, and with it the house table, to 11px).
     The requirement is unchanged: these tables take the house table's type, whatever that size is, and it must be one size, at least the scale's 10px floor. */
  const house = tb.__house; delete tb.__house;
  check('desktop: the analysis tables outside the house table take its type (' + house + ') and their figures are right-aligned, chip columns staying centred (Financing Lab, Financing Compare, Pre-Offer Bid, Sensitivity, Investment Target, Equity Waterfall)', !!house && parseFloat(house) >= 10 && Object.values(tb).every(x => x.n > 0 && x.sizes.join() === house && x.left === 0), JSON.stringify({ house, tb }));
  const desc = await p.evaluate(async () => { const out = [], sheets = []; GROUPS.forEach(g => { if (!g.hidden) g.sheets.forEach(s => { if (RENDERERS[s] && sheets.indexOf(s) < 0) sheets.push(s); }); }); for (const s of sheets) { if (s === 'Home') continue; showSheet(s); await new Promise(r => setTimeout(r, 120)); const tb = document.querySelector('.title-block'), d = tb && tb.querySelector('.desc'); if (!d || !d.textContent.trim()) out.push(s); } return { missing: out, n: sheets.length }; });
  check('every page but Home carries its one-line description under the title (' + desc.n + ' pages)', desc.missing.length === 0, desc.missing.join(', '));
  const loan = await p.evaluate(async () => { showSheet('Debt'); await new Promise(r => setTimeout(r, 500)); const r = [...document.querySelectorAll('.metric-row')].find(e => /^Loan/.test(e.innerText.trim())); return r ? r.innerText.replace(/\s+/g, ' ') : ''; });
  check('the Deal Snapshot says what sized the loan ("sized by Lender DSCR"), not a bare name beside the amount', /sized by /.test(loan), loan);
  const land = await p.evaluate(async () => { showSheet('Depreciation'); await new Promise(r => setTimeout(r, 600)); const bt = document.querySelector('button[onclick*="bkTaxRateConfirm(\'landValuePct\')"]'); if (!bt) return 'none'; const td = bt.closest('td'), a = bt.getBoundingClientRect(), c = td.getBoundingClientRect(); return a.right <= c.right + 1 && a.left >= c.left - 1 ? 'inside' : 'clipped'; });
  check('the land-allocation Confirm button sits inside its cell (it used to run past the table edge)', land === 'inside' || land === 'none', land);
  check('nothing calculated changes (IRR, loan, NOI)', (await p.evaluate(() => JSON.stringify([bkMonthlyReturns().irr, bkDebt().loan, bkCalc().noi]))) === before);

  /* the phone toolbar */
  const ph = await open(390, 844);
  const tl = await ph.evaluate(async () => { showSheet('Debt'); await new Promise(r => setTimeout(r, 2200)); const f = document.querySelector('.bk-flow'), rows = new Set([...f.querySelectorAll(':scope > .bk-menu-btn, :scope > .bk-steps, :scope > .bk-flow-right > *')].filter(e => e.offsetWidth).map(e => { const r = e.getBoundingClientRect(); return Math.round(r.top + r.height / 2); })); const sv = document.querySelector('.bk-save'), un = document.querySelector('[data-bk-undo]');
    const right = Math.max(...[...document.querySelectorAll('.bk-flow-right > *')].map(e => e.getBoundingClientRect().right)); return { rows: rows.size, save: sv.innerText.trim(), cut: sv.scrollWidth > sv.clientWidth + 1, tip: sv.title, undo: un.innerText.trim(), undoTip: un.title, right, W: innerWidth, ox: document.documentElement.scrollWidth - innerWidth }; });
  check('phone (390 px): the toolbar is two rows, Sheets beside the steps and the case switch, save status and undo on one', tl.rows <= 4 && tl.right <= tl.W && tl.ox === 0, JSON.stringify(tl));
  check('phone: the save status reads in full as "Local only" (not cut off), with its whole sentence in the tooltip; Undo is its arrow with "Undo" in the tooltip', tl.save === 'Local only' && !tl.cut && /sign in to save/.test(tl.tip) && tl.undo === '↶' && /Undo|Nothing to undo/.test(tl.undoTip), JSON.stringify(tl));
  const dk = await p.evaluate(() => { const sv = document.querySelector('.bk-save'), un = document.querySelector('[data-bk-undo]'); return { save: sv.innerText.replace(/\s+/g, ' ').trim(), undo: un.innerText.trim() }; });
  check('desktop is unchanged: the save status reads in full ("Local only - sign in to save") and Undo keeps its word', /^Local only . sign in to save$/.test(dk.save) && /Undo/.test(dk.undo), JSON.stringify(dk));
  const tick = await ph.evaluate(async () => { const sv = document.querySelector('.bk-save'), h0 = sv.innerHTML; await new Promise(r => setTimeout(r, 2300)); return h0 === document.querySelector('.bk-save').innerHTML; });
  check('the save status is redrawn only when the status changes (it used to be rewritten every second)', tick);
  check('no page errors', p.errs.length === 0 && ph.errs.length === 0, p.errs.concat(ph.errs).join('|'));
  console.log('page polish: ' + checks + ' checks, ' + fails + ' failures' + (fails ? ' -- failed: ' + failed.join(' || ') : '')); await b.close(); process.exit(fails ? 1 : 0);
})();
