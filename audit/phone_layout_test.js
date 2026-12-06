/* PHONE LAYOUT AND CONTROLS (polish group B). (1) No sheet is cut off at the right edge on a phone (the IC Memo cards were 12 px too wide). (2) No drop-down shows only part of its value: the words each select shows are
   measured in a plain select off screen (same font, padding and chevron) and must fit the box. (3) On a phone or tablet the controls a finger has to hit are at least 40 px high, and on a desktop with a mouse they are
   unchanged. (4) Whole-number and dollar-amount editor boxes bring up a number pad; percent boxes do not (the iPhone decimal pad has no minus key).
   Read-only: nothing here changes the app, a calculation or deal data.   node audit/phone_layout_test.js index.html */
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'); const path = require('path'); const A = require(path.join(__dirname, 'deal.js')), V = require(path.join(__dirname, 'devdeal.js'));
const HTML = path.resolve(process.argv[2] || 'index.html'), FIXED = Date.UTC(2026, 10, 13, 12, 0, 0);
let checks = 0, fails = 0; const check = (n, ok, d) => { checks++; if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (d !== undefined ? '  [' + String(d).slice(0, 300) + ']' : '')); };
async function open(b, deck, w, touch) { const ctx = await b.newContext({ viewport: { width: w, height: w <= 480 ? 844 : (w <= 1024 ? 1024 : 900) }, isMobile: w <= 480, hasTouch: !!touch }), p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr/, r => r.abort()); await p.addInitScript(F => { const D = Date; class FD extends D { constructor(...a) { if (a.length) super(...a); else super(F); } static now() { return F; } } window.Date = FD; }, FIXED);
  await p.goto('file://' + HTML); await p.waitForTimeout(700); await p.evaluate(d => { document.documentElement.classList.add('bk-auth-ok'); bkCreateNewDeal(d); }, deck); await p.waitForTimeout(500); return { ctx, p, errs }; }
const sheetsOf = p => p.evaluate(() => { const o = []; document.querySelectorAll('.rail [data-sheet]').forEach(e => { const s = e.getAttribute('data-sheet'); if (s && o.indexOf(s) < 0) o.push(s); }); return o; });
(async () => { const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
 for (const [dn, deck] of [['acquisition', A], ['development', V]]) {
  /* 1 + 2: every sheet at the phone width (clipped content) and desktop + phone (truncated drop-downs) */
  for (const w of [390, 1440]) { const { ctx, p, errs } = await open(b, deck, w, w <= 768); const sheets = await sheetsOf(p), clip = [], trunc = []; let nsel = 0;
   for (const s of sheets) { await p.evaluate(x => showSheet(x), s); await p.waitForTimeout(430);
    const r = await p.evaluate(() => { const vp = document.getElementById('viewport'), vis = e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; }, clip = [];
      [].slice.call(vp.querySelectorAll('*')).forEach(e => { if (!vis(e) || /^(path|g|svg|tspan|text|circle|rect|line|use|stop|defs|polyline)$/i.test(e.tagName)) return; const r = e.getBoundingClientRect(); let n = e.parentElement;
       while (n && n !== document.documentElement) { const cs = getComputedStyle(n); if (/(hidden|clip)/.test(cs.overflowX) && !/(auto|scroll)/.test(cs.overflowX)) { const pr = n.getBoundingClientRect(); if (r.right > pr.right + 2 && pr.width > 0) { clip.push(e.tagName.toLowerCase() + '.' + String(e.className).slice(0, 20) + ' +' + Math.round(r.right - pr.right) + 'px'); break; } } if (/(auto|scroll)/.test(cs.overflowX)) break; n = n.parentElement; } });
      const trunc = []; let n = 0; [].slice.call(vp.querySelectorAll('select')).forEach(e => { const r = e.getBoundingClientRect(); if (r.width < 10 || !e.options[e.selectedIndex]) return; n++; const txt = e.options[e.selectedIndex].text; if (!txt) return; const cs = getComputedStyle(e);
       const t = document.createElement('select'); t.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden;width:auto;min-width:0;max-width:none;box-sizing:' + cs.boxSizing + ';font:' + cs.font + ';letter-spacing:' + cs.letterSpacing + ';padding:' + cs.padding + ';border:' + cs.border + ';text-transform:' + cs.textTransform + ';appearance:' + cs.appearance + ';-webkit-appearance:' + cs.webkitAppearance + ';background-image:' + cs.backgroundImage + ';background-repeat:no-repeat;background-position:' + cs.backgroundPosition + ';background-size:' + cs.backgroundSize;
       const o = document.createElement('option'); o.textContent = txt; t.appendChild(o); document.body.appendChild(t); const need = t.getBoundingClientRect().width; t.remove(); if (need > r.width + 1.5) trunc.push('"' + txt.slice(0, 40) + '" needs ' + Math.round(need) + ' has ' + Math.round(r.width)); });
      return { clip: clip.slice(0, 2), trunc, n }; }); nsel += r.n; if (r.clip.length) clip.push(s + ': ' + r.clip[0]); r.trunc.forEach(x => trunc.push(s + ': ' + x)); }
   if (w === 390) check(dn + ' ' + w + ' px: no sheet has content cut off at the right edge (' + sheets.length + ' sheets)', clip.length === 0, clip.slice(0, 3).join(' ; '));
   check(dn + ' ' + w + ' px: no drop-down shows only part of its value (' + nsel + ' drop-downs)', trunc.length === 0, trunc.slice(0, 3).join(' ; '));
   check(dn + ' ' + w + ' px: no page errors', errs.length === 0, errs.join(' | ')); await ctx.close(); }
  /* 3: touch targets */
  const SEL = '.nav-chev, .pl-search, #pl-guide-toggle, .bk-menu-btn, .bk-case button, .bk-step';
  for (const w of [390, 768]) { const { ctx, p } = await open(b, deck, w, true); const bad = [];
   for (const s of ['Home', 'Property', 'Debt', 'Property CF']) { await p.evaluate(x => showSheet(x), s); await p.waitForTimeout(450);
    const r = await p.evaluate(sel => [].slice.call(document.querySelectorAll(sel)).filter(e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && !e.closest('table'); }).filter(e => e.getBoundingClientRect().height < 39.5).map(e => e.tagName.toLowerCase() + '.' + String(e.className).trim().split(/\s+/)[0] + ' h' + Math.round(e.getBoundingClientRect().height)), SEL); r.forEach(x => bad.push(s + ': ' + x)); }
   check(dn + ' ' + w + ' px: the tab arrows, menu, header, case, undo and step buttons are at least 40 px high', bad.length === 0, bad.slice(0, 4).join(' ; ')); await ctx.close(); }
  { const { ctx, p } = await open(b, deck, 390, true); await p.evaluate(() => showSheet('Home')); await p.waitForTimeout(450);
   /* on a phone the section tabs are a fixed bottom bar and the labelled action row is the More sheet (each entry proxies the original control): both must be real tap targets, nothing clipped, and the header stays within its ceiling */
   const rb = await p.evaluate(() => { const bar = document.getElementById('bk-bottomnav'); const bb = bar ? [].slice.call(bar.querySelectorAll('button')) : [];
     return { ribbon: Math.round(document.querySelector('.bk-ribbon').getBoundingClientRect().height), bar: bb.map(e => Math.round(e.getBoundingClientRect().height)), clipped: bb.filter(e => { const s = e.querySelector('span'); return s && s.scrollWidth > s.clientWidth + 1; }).map(e => e.innerText.trim()), labels: bb.map(e => e.innerText.trim().replace(/^\S+\s*/, '')) }; });
   check(dn + ' 390 px: the bottom section bar has at least five buttons, each at least 44 px high, with no clipped label, and the ribbon stays within its 96 px ceiling', rb.bar.length >= 5 && Math.min.apply(null, rb.bar) >= 44 && rb.clipped.length === 0 && rb.ribbon <= 96, JSON.stringify(rb));
   await p.click('[data-bk-more-open]'); await p.waitForTimeout(250);
   const mo = await p.evaluate(() => { const bs = [].slice.call(document.querySelectorAll('#bk-more-sheet button[data-i]')); return { h: bs.map(e => Math.round(e.getBoundingClientRect().height)), t: bs.map(e => e.innerText.trim()) }; });
   check(dn + ' 390 px: the More sheet holds New analysis, Import, Print / PDF, Summary and Full report as 44 px targets', ['New analysis', 'Import', 'Print / PDF', 'Summary', 'Full report'].every(x => mo.t.indexOf(x) >= 0) && Math.min.apply(null, mo.h) >= 44, JSON.stringify(mo));
   await ctx.close(); }
  { const { ctx, p } = await open(b, deck, 390, true); const tall = [];
   for (const s of ['Home', 'Property', 'Debt']) { await p.evaluate(x => showSheet(x), s); await p.waitForTimeout(450);
    const r = await p.evaluate(() => [].slice.call(document.querySelectorAll('.bk-ribbon .rb-t, .ae-tab, .bkv-b')).filter(e => e.getBoundingClientRect().width > 0 && !e.closest('table')).filter(e => e.getBoundingClientRect().height > 34).map(e => e.tagName.toLowerCase() + '.' + String(e.className).trim().split(/\s+/)[0] + ' h' + Math.round(e.getBoundingClientRect().height))); r.forEach(x => tall.push(s + ': ' + x)); }
   check(dn + ' 390 px: the section page tabs, editor tabs and view tabs keep their established height (not raised to 40 px)', tall.length === 0, tall.slice(0, 4).join(' ; ')); await ctx.close(); }
  { const { ctx, p } = await open(b, deck, 1440, false); const ws = new Set();
   for (const s of ['Valuation', 'Property', 'Investment', 'Revenues', 'Expenses']) { await p.evaluate(x => showSheet(x), s); await p.waitForTimeout(450); (await p.evaluate(() => [].slice.call(document.querySelectorAll('#viewport .ae-form select')).filter(e => e.getBoundingClientRect().width > 0).map(e => Math.round(e.getBoundingClientRect().width)))).forEach(w => ws.add(w)); }
   check(dn + ' 1440 px: every drop-down in a form is the one standard width, 266 px', ws.size === 1 && ws.has(266), [...ws].join()); await ctx.close(); }
  /* text, amount and choice boxes in a form are the same width as its drop-downs, so their right edges line up */
  { const { ctx, p } = await open(b, deck, 1440, false); const off = []; let n = 0;
   for (const s of ['Valuation', 'Property', 'Investment', 'Revenues', 'Expenses']) { await p.evaluate(x => showSheet(x), s); await p.waitForTimeout(450);
    const r = await p.evaluate(() => [].slice.call(document.querySelectorAll('#viewport .ae-form input[data-bk-w]:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=date]), #viewport .ae-form select[data-bk-w], #viewport .ae-form span.ae-ro[data-bk-w]')).filter(e => e.getBoundingClientRect().width > 0).map(e => Math.round(e.getBoundingClientRect().width)));
    r.forEach(x => { n++; if (x !== 266) off.push(s + ' ' + x); }); }
   check(dn + ' 1440 px: every box in a form (inputs and drop-downs) is 266 px wide, so the right edges line up (' + n + ' boxes)', n > 0 && off.length === 0, off.slice(0, 4).join(' ; ')); await ctx.close(); }
  { const { ctx, p } = await open(b, deck, 1440, false); const h = await p.evaluate(() => { const e = document.querySelector('.pl-search'), g = document.querySelector('#pl-guide-toggle'); return { search: Math.round(e.getBoundingClientRect().height), guide: Math.round(g.getBoundingClientRect().height) }; });
   check(dn + ' 1440 px with a mouse: header buttons keep their desktop height (under 36 px)', h.search < 36 && h.guide < 36, JSON.stringify(h)); await ctx.close(); }
  /* 4: input modes */
  { const { ctx, p } = await open(b, deck, 390, true); const wrong = []; let seen = 0;
   for (const s of ['Property', 'Revenues', 'Expenses', 'Investment', 'Valuation']) { await p.evaluate(x => showSheet(x), s); await p.waitForTimeout(450);
    const r = await p.evaluate(() => [].slice.call(document.querySelectorAll('#viewport input.ae-in')).filter(e => e.getBoundingClientRect().width > 0).map(e => { const m = /bkEdSet\('[^']*','(pct|int|num|text|month)'/.exec(e.getAttribute('onchange') || ''); return { id: e.id, kind: m && m[1], im: e.getAttribute('inputmode') }; }));
    r.forEach(x => { if (!x.kind) return; seen++; const want = x.kind === 'int' ? 'numeric' : x.kind === 'num' ? 'decimal' : null; if ((x.im || null) !== want) wrong.push(s + ' ' + x.id + ' (' + x.kind + ') has ' + x.im); }); }
   check(dn + ': whole-number boxes get the numeric pad, amount boxes the decimal pad, percent and text boxes neither (' + seen + ' boxes)', seen > 0 && wrong.length === 0, wrong.slice(0, 3).join(' ; ')); await ctx.close(); } }
 console.log('phone layout: ' + checks + ' checks, ' + fails + ' failures'); await b.close(); process.exit(fails ? 1 : 0); })();
