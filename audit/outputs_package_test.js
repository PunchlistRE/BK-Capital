// Output directory by task (owner-approved layout, 17 Dec 2026). The directory opens on the job (Investor, Lender, Investment committee, Internal review), each a short ordered list of the same
// outputs the full list holds; the whole row opens the report; one "Compile this package" button builds the pack for exactly that list. "All reports" keeps the full list by question.
//   node audit/outputs_package_test.js index.html
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'); const path = require('path');
const A = require(path.join(__dirname, 'deal.js')), D = require(path.join(__dirname, 'devdeal.js'));
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  let checks = 0, fails = 0; const failed = []; const check = (n, ok, d) => { checks++; if (!ok) { fails++; failed.push(n.slice(0, 80)); } console.log((ok ? 'PASS ' : 'FAIL ') + n + (d !== undefined ? '  [' + String(d).slice(0, 1500) + ']' : '')); };
  const open = async (deal) => { const ctx = await b.newContext({ viewport: { width: 1300, height: 1000 } }), p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
    await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort()); await p.goto('file://' + path.resolve(process.argv[2])); await p.waitForTimeout(700);
    await p.evaluate((d) => { document.documentElement.classList.add('bk-auth-ok'); bkCreateNewDeal(d); }, deal); return p; };
  const p = await open(A);
  await p.evaluate(async () => { showSheet('Outputs Index'); await new Promise(r => setTimeout(r, 500)); });
  const before = await p.evaluate(() => JSON.stringify(bkLoad(), (k, v) => (k === '_hist' || k === '_guide') ? undefined : v));
  const pk = await p.evaluate(() => bkOutputPackages().map(x => ({ id: x.id, n: x.items.length, s: x.items.map(i => i.sheet) })));
  const all = await p.evaluate(() => bkOutputsIndex().flatMap(g => g.items.map(i => i.sheet)));
  check('the directory offers the packages that apply to this deal, each with at least two reports', pk.length >= 3 && pk.every(x => x.n >= 2), pk.map(x => x.id + ':' + x.n).join());
  check('every package report is also in the full list (nothing is a separate copy) and none is listed twice in a package', pk.every(x => x.s.every(s => all.includes(s)) && new Set(x.s).size === x.s.length));
  const first = await p.evaluate(async () => { bkOxPick(bkOutputPackages()[0].id); await new Promise(r => setTimeout(r, 400)); const v = document.getElementById('viewport'); return { tabs: [...v.querySelectorAll('.bk-ox-tabs a')].map(a => a.innerText), on: v.querySelector('.bk-ox-tabs a.on').innerText, rows: v.querySelectorAll('[data-bk-out]').length, buttons: [...v.querySelectorAll('button:not(.bk-sb-x)')].filter(b => b.offsetParent && b.closest('#viewport') && /ompile/.test(b.innerText)).map(b => b.innerText), nums: [...v.querySelectorAll('.bk-ox-n')].map(n => n.innerText).join() }; });
  check('a package tab lists its reports in order, with one Compile button (no page-wide full-report button above it) and no per-row Open buttons', first.rows === pk[0].n && first.buttons.length === 1 && /^Compile this package/.test(first.buttons[0]) && first.nums === pk[0].s.map((_, i) => i + 1).join() && first.tabs[first.tabs.length - 1] === 'All reports', JSON.stringify(first));
  const bad = [];
  for (const x of pk) for (const s of x.s) { const r = await p.evaluate(async ([id, s]) => { bkOxPick(id); await new Promise(r => setTimeout(r, 120)); const row = document.querySelector('[data-bk-out="' + s.replace(/"/g, '\\"') + '"]'); if (!row) return 'no row'; row.click(); await new Promise(r => setTimeout(r, 250)); return currentSheet === s ? '' : 'landed on ' + currentSheet; }, [x.id, s]); if (r) bad.push(x.id + '/' + s + ': ' + r); }
  check('clicking anywhere on a row opens that report, in every package', bad.length === 0, bad.join(' | '));
  const key = await p.evaluate(async () => { bkOxPick(bkOutputPackages()[0].id); await new Promise(r => setTimeout(r, 200)); const row = document.querySelector('.bk-ox-i'), s = row.getAttribute('data-bk-out'); row.focus(); row.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await new Promise(r => setTimeout(r, 250)); return currentSheet === s && row.getAttribute('tabindex') === '0'; });
  check('a row is reachable and opens from the keyboard (Tab to it, Enter)', key === true);
  const pack = await p.evaluate(async () => { const out = {}; for (const x of bkOutputPackages().filter(x => x.compile)) { bkOxPick(x.id); await new Promise(r => setTimeout(r, 200)); document.querySelector('.bk-ox-compile').click(); let t = 0; while (!document.getElementById('pl-pack') && t++ < 160) await new Promise(r => setTimeout(r, 250)); const f = document.getElementById('pl-pack-frame'); let w = 0; while (f && !(f.contentDocument && f.contentDocument.querySelector('.pk-toc tr')) && w++ < 80) await new Promise(r => setTimeout(r, 250)); const d = f && f.contentDocument ? f.contentDocument : document.implementation.createHTMLDocument(''); const toc = [...d.querySelectorAll('.pk-toc tr')].map(r => r.cells[0].textContent.trim()); out[x.id] = { title: d.title, crumb: (d.querySelector('.pk-crumb') || {}).textContent, toc, expect: bkOutputPackage(x.id).sheets.filter(bkPackHas).map(s => bkNavLabel(s)) }; bkPackClose(); } return out; });
  const ok = Object.entries(pack).every(([id, v]) => /package/.test(v.title) && /package/.test(v.crumb || '') && v.toc.length >= 4 && v.toc.every(t => v.expect.includes(t)) && v.toc.map(t => v.expect.indexOf(t)).every((x, i, a) => !i || x > a[i - 1]));
  check('Compile this package builds a pack titled for the package, containing its reports in order, leaving out only a page with nothing to show yet, as the full report does (' + Object.keys(pack).join(', ') + ')', ok && Object.keys(pack).length >= 2, Object.entries(pack).map(([k, v]) => k + " toc=" + v.toc.join("|") + " expect=" + v.expect.join("|")).join(" ;; "));
  const dev = await open(D); const dp = await dev.evaluate(() => bkOutputPackages().map(x => x.id));
  check('a development deal gets the same packages (its development outputs are under All reports)', dp.length >= 3, dp.join());
  const lead = await p.evaluate(async () => { bkOxPick('all'); await new Promise(r => setTimeout(r, 300)); return { n: document.querySelectorAll('.bk-ox-g [data-bk-out]').length, jump: document.querySelectorAll('.bk-ox-jump a').length }; });
  check('All reports keeps the full list by question, with its jump links', lead.n === all.length && lead.jump >= 6, JSON.stringify(lead));
  const after = await p.evaluate(() => JSON.stringify(bkLoad(), (k, v) => (k === '_hist' || k === '_guide') ? undefined : v));
  const diff = (a, b) => { const x = JSON.parse(a), y = JSON.parse(b); return Object.keys(Object.assign({}, x, y)).filter(k => JSON.stringify(x[k]) !== JSON.stringify(y[k])).join(); };
  const ref = await open(A); await ref.evaluate(async (l) => { showSheet('Outputs Index'); await new Promise(r => setTimeout(r, 500)); }); const r0 = await ref.evaluate(() => JSON.stringify(bkLoad(), (k, v) => (k === '_hist' || k === '_guide') ? undefined : v));
  await ref.evaluate(async (l) => { for (const s of l) { showSheet(s); await new Promise(r => setTimeout(r, 300)); } }, [...new Set(pk.flatMap(x => x.s))]);
  const r1 = await ref.evaluate(() => JSON.stringify(bkLoad(), (k, v) => (k === '_hist' || k === '_guide') ? undefined : v));
  check('the directory, its tabs and compile write exactly what opening the same reports directly writes (first-render defaults such as the tax rates), nothing of their own', diff(before, after) === diff(r0, r1), 'directory: ' + diff(before, after) + ' | direct: ' + diff(r0, r1));
  check('no page errors', p.errs.length === 0 && dev.errs.length === 0 && ref.errs.length === 0, p.errs.concat(dev.errs, ref.errs).join('|'));
  console.log('outputs package: ' + checks + ' checks, ' + fails + ' failures' + (fails ? ' -- failed: ' + failed.join(' || ') : '')); await b.close(); process.exit(fails ? 1 : 0);
})();
