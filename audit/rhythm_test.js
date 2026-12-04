// PAGE RHYTHM AND TIDY-UPS (src/246 + src/227): two-step vertical rhythm (12px between related blocks, 24px between sections) on every sheet; the "N to look at" row stays on one line; the pro-forma pages' "Print / save as PDF" sits in the
// title row beside "Color key" with its handler intact; the pro-forma callouts are one card with the same lines; with no project open the sidebar shows only its group headings and the step strip is hidden, and both come back with a project.
//   node audit/rhythm_test.js index.html
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'); const path = require('path');
const A = require(path.join(__dirname, 'deal.js'));
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  let checks = 0; const bad = []; const check = (n, ok, d) => { checks++; if (!ok) bad.push(n + (d !== undefined ? '  [' + String(d).slice(0, 500) + ']' : '')); console.log((ok ? 'PASS ' : 'FAIL ') + n + (d !== undefined ? '  [' + String(d).slice(0, 500) + ']' : '')); };
  const mk = async (w, h, scheme) => { const p = await b.newPage({ viewport: { width: w, height: h }, colorScheme: scheme || 'light' }); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); await p.route(/supabase\.co|vercel\.app|fonts\.g|cdn\.jsdelivr|newyorkfed/, r => r.abort()); await p.goto('file://' + path.resolve(process.argv[2])); await p.waitForTimeout(700); return p; };
  /* ---- the empty state */
  for (const [w, h, nm] of [[1440, 900, 'desktop'], [390, 844, 'phone']]) {
    const p = await mk(w, h); await p.evaluate(() => { document.documentElement.classList.add('bk-auth-ok'); showSheet('Home'); }); await p.waitForTimeout(1500);
    const e = await p.evaluate(() => { const vis = s => [...document.querySelectorAll(s)].filter(x => x.getClientRects().length).length; return { nodeal: document.documentElement.classList.contains('bk-nodeal'), subs: vis('.rail .rail-sub'), steps: vis('.bk-flow .bk-steps'), heads: [...document.querySelectorAll('.rail .rail-group-label')].length, cards: document.querySelectorAll('#viewport .pl-card, #viewport .pl-cards > *').length, newBtn: [...document.querySelectorAll('#viewport button')].some(x => /New analysis/.test(x.textContent) && x.getClientRects().length), docs: /Offering memorandum/.test(document.getElementById('viewport').innerText) }; });
    check(nm + ': with no project open the step strip is hidden and the sidebar shows no sub-pages, but keeps every group heading; New analysis, the project cards and the document links are all still there', e.nodeal && e.subs === 0 && e.steps === 0 && (nm === 'phone' || e.heads >= 8) && e.newBtn && e.docs, JSON.stringify(e));
    if (nm === 'desktop') { await p.evaluate((A) => { bkCreateNewDeal(A); showSheet('Returns'); }, A); await p.waitForTimeout(1800); const f = await p.evaluate(() => { const vis = s => [...document.querySelectorAll(s)].filter(x => x.getClientRects().length).length; return { nodeal: document.documentElement.classList.contains('bk-nodeal'), subs: vis('.rail .rail-sub'), steps: vis('.bk-flow .bk-steps') }; });
      check('desktop: opening a project brings the step strip and the sidebar’s sub-pages back', !f.nodeal && f.subs > 5 && f.steps === 1, JSON.stringify(f)); }
    check(nm + ': no page errors (empty state)', p.errs.length === 0, p.errs.join(' | ')); await p.close();
  }
  /* ---- Returns and the pro-forma pages */
  for (const [w, h, nm, scheme] of [[1440, 900, 'desktop', 'light'], [390, 844, 'phone', 'light'], [1440, 900, 'dark', 'dark']]) {
    const p = await mk(w, h, scheme); await p.evaluate(([A, sc]) => { document.documentElement.classList.add('bk-auth-ok'); if (sc === 'dark' && window.bkTheme) bkTheme.set('dark'); bkCreateNewDeal(A); showSheet('Returns'); }, [A, scheme]); await p.waitForTimeout(1800);
    const r = await p.evaluate(() => { const s = document.querySelector('.bk-rb > summary'), t = s && s.querySelector('.bk-rb-t'), ins = document.querySelector('.pf-ins'), lis = ins ? [...ins.children] : []; return { rbH: s ? Math.round(s.getBoundingClientRect().height) : null, tH: t ? Math.round(t.getBoundingClientRect().height) : null, text: s ? s.textContent.replace(/\s+/g, ' ').trim().slice(0, 40) : '', insB: ins ? getComputedStyle(ins).borderTopWidth : null, n: lis.length, liB: lis[1] ? getComputedStyle(lis[1]).borderTopWidth + '/' + getComputedStyle(lis[1]).borderLeftWidth : null, pdf: !!document.querySelector('.title-block .bk-key-wrap .pf-print'), bar: !!document.querySelector('.pf > .pf-bar'), key: !!document.querySelector('.title-block .bk-key-wrap button[data-bk-key-toggle]') }; });
    check(nm + ': the "N to look at" row stays on one line', r.rbH !== null && r.rbH <= 44 && r.tH <= 22 && /^1\s?to look at/.test(r.text), JSON.stringify(r));
    check(nm + ': the three callouts are one card with hairline dividers (same three lines), not separate boxes', r.insB === '1px' && r.n === 3 && r.liB === '1px/0px', JSON.stringify(r));
    check(nm + ': "Print / save as PDF" is in the title row beside "Color key" and the empty button row is gone', r.pdf && r.key && !r.bar, JSON.stringify(r));
    if (nm === 'desktop') { const pr = await p.evaluate(() => { let n = 0; const o = window.print; window.print = () => { n++; }; document.querySelector('.title-block .bk-key-wrap .pf-print').click(); window.print = o; return n; }); check('the moved button still prints (its handler is intact)', pr === 1, pr);
      const pf = await p.evaluate(async () => { const out = []; for (const s of Object.keys(RENDERERS)) { try { showSheet(s); } catch (e) { continue; } await new Promise(r => setTimeout(r, 350)); if (document.querySelector('#viewport .pf-print')) out.push(s + ':' + (!!document.querySelector('.title-block .bk-key-wrap .pf-print')) + (document.querySelector('.pf > .pf-bar') ? ':bar' : '')); } return out; });
      check('on every pro-forma page the button is in the title row and no empty button row is left (' + pf.length + ' pages)', pf.length >= 3 && pf.every(x => /:true$/.test(x)), pf.join(' ')); }
    check(nm + ': no page errors (Returns)', p.errs.length === 0, p.errs.join(' | ')); await p.close();
  }
  /* ---- the rhythm, every sheet */
  for (const [w, h, nm] of [[1440, 900, 'desktop'], [390, 844, 'phone']]) {
    const p = await mk(w, h); await p.evaluate((A) => { document.documentElement.classList.add('bk-auth-ok'); bkCreateNewDeal(A); }, A);
    const sheets = (await p.evaluate(() => Object.keys(RENDERERS))).filter(s => !/^(Home|Guide)$/.test(s)); const hist = {}, off = {};
    for (const sh of sheets) { await p.evaluate(s => { try { showSheet(s); } catch (e) {} }, sh); await p.waitForTimeout(350);
      const g = await p.evaluate(() => { const m = document.querySelector('#viewport .main-col'); if (!m) return []; const out = [], ok = k => k.getBoundingClientRect().height > 2 && getComputedStyle(k).position !== 'absolute' && getComputedStyle(k).display !== 'none' && getComputedStyle(k).visibility !== 'hidden';
        const scan = par => { const kids = [...par.children].filter(ok); for (let i = 0; i < kids.length - 1; i++) { const a = kids[i].getBoundingClientRect(), c = kids[i + 1].getBoundingClientRect(); const gap = Math.round(c.top - a.bottom); if (gap >= 0 && gap < 60 && c.left < a.right - 5 && Math.abs(c.left - a.left) < 30) out.push(gap); } };
        scan(m); m.querySelectorAll(':scope > .pf, :scope > .bk-pt-pane').forEach(scan); return out; });
      g.forEach(x => { hist[x] = (hist[x] || 0) + 1; if ([0, 4, 6, 10, 18, 20, 22].includes(x)) (off[x] = off[x] || []).push(sh); }); }
    const tot = Object.values(hist).reduce((a, c) => a + c, 0), main = (hist[12] || 0) + (hist[24] || 0);
    check(nm + ': across ' + sheets.length + ' sheets the vertical rhythm is 12px between related blocks and 24px between sections (' + main + ' of ' + tot + ' gaps), and none of the old 0, 4, 6, 10, 18, 20 or 22px gaps is left', tot > 150 && main / tot >= 0.93 && Object.keys(off).length === 0, JSON.stringify(hist) + ' ' + JSON.stringify(off).slice(0, 200));
    check(nm + ': no page errors (rhythm)', p.errs.length === 0, p.errs.join(' | ')); await p.close();
  }
  console.log('rhythm: ' + checks + ' checks, ' + bad.length + ' failures'); if (bad.length) { console.log('FAILED: ' + bad.join(' || ')); process.exit(1); } await b.close();
})();
