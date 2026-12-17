// The unit toggle on the Sources and Uses reports (owner-approved, December 2026): Totals ($), Dollars per unit, Dollars per GSF. One setting shared with the Cash Flow Report.
//   Display only: every dollar cell is the Totals value divided by the unit count (whole dollars) or the gross square feet (cents); percentages, the IRR rows and the figures themselves stay the engine's; the tie row still reads $0;
//   the header names the unit; the saved deal is unchanged. Acquisition and development.   node audit/report_unit_toggle_test.js index.html
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'); const path = require('path');
const A = require(path.join(__dirname, 'deal.js')), V = require(path.join(__dirname, 'devdeal.js'));
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  let checks = 0, fails = 0; const check = (n, ok, d) => { checks++; if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (d !== undefined ? '  [' + String(d).slice(0, 400) + ']' : '')); };
  const errs = [];
  for (const [name, deck] of [['acquisition', A], ['development', V]]) {
    const ctx = await b.newContext({ viewport: { width: 1300, height: 1000 } }), p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort()); await p.goto('file://' + path.resolve(process.argv[2])); await p.waitForTimeout(700);
    await p.evaluate((d) => { document.documentElement.classList.add('bk-auth-ok'); bkCreateNewDeal(d); }, deck);
    const read = async (mode) => { await p.evaluate((m) => { bkRpOpt('cfMode', m); }, mode); await p.evaluate(() => showSheet('Sources and Uses Report')); await p.waitForTimeout(900);
      return p.evaluate(() => { const t = document.querySelector('#rp-su'); if (!t) return null; const num = x => { x = x.trim(); const n = /^\(?\$[\d,]+(\.\d+)?\)?$/.test(x); if (!n) return null; const v = parseFloat(x.replace(/[$,()]/g, '')); return /^\(/.test(x) ? -v : v; };
        return { head: t.querySelector('thead tr:nth-child(2) th, thead tr:last-child th') && [...t.querySelectorAll('thead th')].map(h => h.innerText).filter(Boolean).join('|'), ctl: !!document.querySelector('.rp-bar select[onchange*="cfMode"]'),
          rows: [...t.querySelectorAll('tbody tr')].map(r => ({ l: r.children[0].innerText.trim(), cells: [...r.children].slice(1).map(c => c.innerText.trim()), $: [...r.children].slice(1).map(c => num(c.innerText)) })) }; }); };
    await read('total');   /* the first render of a development deal's reports logs its default changes into the deal's history, on main too; take the snapshot after it */
    const st = await p.evaluate(() => ({ u: bkLoad().units, g: bkLoad().gsf, j: JSON.stringify(bkLoad()) }));
    const T = await read('total'), U = await read('unit'), G = await read('gsf');
    check(name + ': the Show control is on the report', T && T.ctl && U.ctl && G.ctl);
    check(name + ': the header names the unit', /Dollars(?! per)/.test(T.head) && /Dollars per unit/.test(U.head) && /Dollars per GSF/.test(G.head), T.head + ' || ' + U.head + ' || ' + G.head);
    let badU = [], badG = [], pctBad = [], n$ = 0;
    T.rows.forEach((r, i) => { const ru = U.rows[i], rg = G.rows[i]; if (!ru || !rg || ru.l !== r.l) { badU.push('row mismatch ' + r.l); return; }
      r.cells.forEach((c, k) => { if (/%$/.test(c) || c === '' || c === '-') { if (ru.cells[k] !== c || rg.cells[k] !== c) pctBad.push(r.l + ':' + c + '/' + ru.cells[k] + '/' + rg.cells[k]); return; }
        if (r.$[k] == null) return; n$++; const eu = Math.round(r.$[k] / st.u), eg = Math.round(r.$[k] / st.g * 100) / 100;
        if (Math.abs(ru.$[k] - eu) > 1.01 + Math.abs(r.$[k] / st.u) * 0.0005) badU.push(r.l + ':' + r.$[k] + '->' + ru.$[k] + ' vs ' + eu); if (Math.abs(rg.$[k] - eg) > 0.011 + Math.abs(eg) * 0.0005) badG.push(r.l + ':' + r.$[k] + '->' + rg.$[k] + ' vs ' + eg); }); });
    check(name + ': per unit: every dollar cell is the total divided by ' + st.u + ' units (' + n$ + ' cells)', n$ > 20 && badU.length === 0, badU.slice(0, 3).join(' ; '));
    check(name + ': per GSF: every dollar cell is the total divided by ' + st.g + ' GSF, to the cent', badG.length === 0, badG.slice(0, 3).join(' ; '));
    check(name + ': percentages and IRR rows are identical in every mode', pctBad.length === 0, pctBad.slice(0, 3).join(' ; '));
    const tie = r => r.l === 'Total Sources less Total Uses'; const tt = [T, U, G].map(x => x.rows.find(tie)).filter(Boolean);
    check(name + ': the tie row reads $0 in every mode', tt.length === 3 && tt.every(r => r.$.every(v => v === null || Math.abs(v) < 0.01)), JSON.stringify(tt.map(r => r.cells)));
    const j2 = await p.evaluate(() => JSON.stringify(bkLoad())); check(name + ': the saved deal is unchanged', j2 === st.j);
    await ctx.close();
  }
  check('no page errors', errs.length === 0, errs.join('|'));
  console.log(checks + ' checks, ' + fails + ' failures'); await b.close(); process.exit(fails ? 1 : 0);
})();
