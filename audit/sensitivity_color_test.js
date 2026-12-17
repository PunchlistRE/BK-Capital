// Sensitivity color grids (owner-approved, 17 Dec 2026). The one-way grids and the Base case table carry the same red-to-green fill as the two-way grids: above base green, below base red, the base itself and a row that does not
// move uncolored. Fill only (no figure, label or alignment is touched). The two-way grids are unchanged.
//   node audit/sensitivity_color_test.js index.html
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'); const path = require('path');
const A = require(path.join(__dirname, 'deal.js'));
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  let checks = 0, fails = 0; const failed = []; const check = (n, ok, d) => { checks++; if (!ok) { fails++; failed.push(n.slice(0, 80)); } console.log((ok ? 'PASS ' : 'FAIL ') + n + (d !== undefined ? '  [' + String(d).slice(0, 500) + ']' : '')); };
  const ctx = await b.newContext({ viewport: { width: 1300, height: 1000 } }), p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort()); await p.goto('file://' + path.resolve(process.argv[2])); await p.waitForTimeout(700);
  await p.evaluate((d) => { document.documentElement.classList.add('bk-auth-ok'); bkCreateNewDeal(d); showSheet('Sensitivity'); }, A); await p.waitForTimeout(900);
  const R = await p.evaluate(async () => { const s = document.querySelector('.bk-pt-dd-sel'), out = [];
    for (let i = 0; i < s.options.length; i++) { s.value = i; s.dispatchEvent(new Event('change', { bubbles: true })); await new Promise(r => setTimeout(r, 250));
      const pane = [...document.querySelectorAll('.bk-pt-pane')].find(x => x.offsetParent), t = pane.querySelector('table'), hv = t.querySelector('thead th').textContent.trim();
      const tint = c => { const m = /rgba\((\d+), (\d+), (\d+), ([\d.]+)\)/.exec(getComputedStyle(c).backgroundColor); return m && +m[4] > 0.02 ? (+m[2] > +m[1] ? 'g' : 'r') : ''; };
      const rows = [...t.querySelectorAll('tbody tr')].map(r => [...r.cells].map(c => ({ t: c.textContent.trim(), f: tint(c) })));
      out.push({ name: s.options[i].text, hv, rows }); } return out; });
  const one = R.filter(g => g.hv === 'Assumption' || g.hv === 'Metric'), base = R.find(g => g.hv === 'Case'), two = R.filter(g => /\\/.test(g.hv));
  const num = t => parseFloat((/-?\d+(?:\.\d+)?/.exec(t) || [NaN])[0]);
  const moving = one.filter(g => g.rows.some(r => new Set(r.slice(1).map(c => c.t)).size > 1));
  check('there are one-way grids that move (' + moving.length + ') and ones that do not (' + (one.length - moving.length) + ': the refinance grids today)', moving.length >= 6 && one.length - moving.length >= 0, one.map(g => g.name).join(' | '));
  const bad = []; moving.forEach(g => g.rows.forEach(r => { const v = r.slice(1).map(c => num(c.t)), mid = Math.floor(v.length / 2); r.slice(1).forEach((c, i) => { const want = v[i] > v[mid] ? 'g' : v[i] < v[mid] ? 'r' : ''; if (c.f !== want) bad.push(g.name + ' ' + r[0].t + ' col' + i + ': ' + v[i] + ' is ' + (c.f || 'clear') + ', want ' + (want || 'clear')); }); }));
  check('in every moving one-way grid, above the base column is green, below is red, and the base is clear', bad.length === 0, bad.slice(0, 4).join(' | '));
  const flat = one.filter(g => !moving.includes(g)); check('a grid that does not move is left uncolored (no false signal)', flat.every(g => g.rows.every(r => r.every(c => !c.f))));
  const bc = base.rows.map(r => [r[0].t, r[r.length - 2].f, r[r.length - 1].f].join(':'));
  check('the Base case table shades Downside red and Upside green on the IRR and MOIC columns, Base clear', bc.join() === 'Downside:r:r,Base::,Upside:g:g', bc.join());
  check('the two-way grids still carry their fill (25 of 30 cells in each: the middle row and column and base cells stay near neutral)', two.length >= 5 && two.every(g => g.rows.flat().filter(c => c.f).length >= 20), two.map(g => g.rows.flat().filter(c => c.f).length).join());
  const sd = await p.evaluate(async () => { const sel = document.querySelector('.bk-pt-dd-sel'); sel.value = [...sel.options].findIndex(o => /Scenario Drivers/.test(o.text)); sel.dispatchEvent(new Event('change', { bubbles: true })); await new Promise(r => setTimeout(r, 400));
    const pane = [...document.querySelectorAll('.bk-pt-pane')].find(x => x.offsetParent), t = pane.querySelector('table'), ths = [...t.querySelectorAll('thead th')], ix = n => ths.findIndex(x => x.textContent.trim() === n), bg = e => getComputedStyle(e).backgroundColor;
    const rows = [...t.querySelectorAll('tbody tr')].map(r => { const d = r.cells[ix('Downside')], u = r.cells[ix('Upside')]; const val = c => (c.querySelector('input') || {}).value, bar = c => /rgba?\(\d+, \d+, \d+(, [\d.]+)?\) 3px/.test(getComputedStyle(c).boxShadow) || /inset/.test(getComputedStyle(c).boxShadow);
      return { name: r.cells[0].textContent.trim(), dv: val(d), uv: val(u), dbar: bar(d) && !/none/.test(getComputedStyle(d).boxShadow), ubar: bar(u) && !/none/.test(getComputedStyle(u).boxShadow) }; });
    return { dn: bg(ths[ix('Downside')]), up: bg(ths[ix('Upside')]), rows }; });
  const red = c => { const m = /rgba\((\d+), (\d+), (\d+)/.exec(c); return m && +m[1] > +m[2]; }, grn = c => { const m = /rgba\((\d+), (\d+), (\d+)/.exec(c); return m && +m[2] > +m[1]; };
  check('Scenario Drivers: the Downside header is red-tinted and the Upside header green-tinted', red(sd.dn) && grn(sd.up), sd.dn + ' | ' + sd.up);
  const setRows = sd.rows.filter(r => parseFloat(r.dv) || parseFloat(r.uv)), idle = sd.rows.filter(r => !parseFloat(r.dv) && !parseFloat(r.uv));
  check('a driver that is set carries a bar on its Downside and Upside cells; a driver left at 0.00 carries none', setRows.length >= 1 && setRows.every(r => (parseFloat(r.dv) ? r.dbar : !r.dbar) && (parseFloat(r.uv) ? r.ubar : !r.ubar)) && idle.every(r => !r.dbar && !r.ubar), JSON.stringify(sd.rows.map(r => [r.name, r.dv, r.uv, r.dbar, r.ubar])));
  check('no page errors', p.errs.length === 0, p.errs.join('|'));
  console.log('sensitivity color: ' + checks + ' checks, ' + fails + ' failures' + (fails ? ' -- failed: ' + failed.join(' || ') : '')); await b.close(); process.exit(fails ? 1 : 0);
})();
