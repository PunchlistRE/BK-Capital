/* REVIEW BADGES (presentation only). The deal review (src/223) used to be one long page on the Guide. It now reads like this:
   - on the section a finding concerns (Debt, After-Tax, Returns, Operating Underwrite, Equity Waterfall, Development) a slim, closed row: a count and the first title;
     opened, one line per finding with Open, and a "Why" that holds the explanation, the measured effect and the ranking reason;
   - on the Guide's "Where this deal stands", a short summary: the count, a chip per section, the top three one-liners, and the whole review behind a closed "Full review".
   It reads window.bkDealFindings (no engine runs of its own, nothing written to the deal) and changes no finding, rule or ranking. */
(function () {
  'use strict';
  if (typeof bkLoad !== 'function' || typeof window.bkDealFindings !== 'function' || typeof RENDERERS === 'undefined')
    return;
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function safe(f, d) {
    try {
      var v = f();
      return v === undefined ? d : v;
    } catch (e) {
      return d;
    }
  }

  /* where each kind of finding lives: the finding's own page where it names one, else the page for its group */
  var HOME = {
    Debt: 'Debt',
    Tax: 'After-Tax',
    Returns: 'Returns',
    Exit: 'Returns',
    Revenue: 'Operating Underwrite',
    Expenses: 'Operating Underwrite',
    Property: 'Operating Underwrite',
    Basis: 'Operating Underwrite',
    Identity: 'Operating Underwrite',
    Operations: 'Operating Underwrite',
    Investors: 'Equity Waterfall',
    Equity: 'Equity Waterfall',
    Development: 'Development'
  };
  var SHEETS = {};
  Object.keys(HOME).forEach(function (g) {
    SHEETS[HOME[g]] = 1;
  });
  var CLS = { warning: ['Warning', 'w'], recommendation: ['Review', 'r'] };
  function homeOf(f) {
    return f.sheet && SHEETS[f.sheet] ? f.sheet : HOME[f.group] || null;
  }
  function look(s) {
    var q = safe(function () {
      return window.bkDealFindings(s || bkLoad(), { measure: false });
    }, null);
    return q
      ? q.findings.filter(function (f) {
          return f.tier <= 4;
        })
      : [];
  }
  /* a page that draws the model-defaults table already lists those defaults: its row does not repeat the finding that says so */
  function shownElsewhere(f, sheet) {
    return (
      /model\.defaults-unconfirmed/.test(String(f.rule || '')) &&
      !!(window.bkModelDefaultsPages && window.bkModelDefaultsPages[sheet])
    );
  }
  function openBtn(f) {
    return f.field
      ? '<button type="button" class="bk-rb-open" onclick="bkGuideField(\'' + esc(f.field) + '\')">Open</button>'
      : f.sheet && RENDERERS[f.sheet]
        ? '<button type="button" class="bk-rb-open" onclick="bkGuideDetail(\'' + esc(f.sheet) + '\')">Open</button>'
        : '';
  }
  function cap(t) {
    t = String(t || '');
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
  function row(f, why) {
    var c = CLS[f.cls] || ['Note', 'n'],
      more = [f.detail, f.impactText && cap(f.impactText) + '.', f.why].filter(Boolean).join(' ');
    return (
      '<div class="bk-rb-r"><div class="bk-rb-l"><i class="bk-rb-c ' +
      c[1] +
      '" role="img" aria-label="' +
      c[0] +
      '" title="' +
      c[0] +
      '"></i><span title="' +
      esc(f.title) +
      '">' +
      esc(f.title) +
      '</span>' +
      openBtn(f) +
      '</div>' +
      (why && more ? '<details class="bk-rb-why"><summary>Why</summary><p>' + esc(more) + '</p></details>' : '') +
      '</div>'
    );
  }
  function sig(list) {
    return list
      .map(function (f) {
        return f.id;
      })
      .join('|');
  }

  /* ---- on the section */
  function sectionHtml(sheet, s) {
    var L = look(s).filter(function (f) {
      return homeOf(f) === sheet && !shownElsewhere(f, sheet);
    });
    if (!L.length) return '';
    return (
      '<details class="bk-rb" data-sig="' +
      esc(sig(L)) +
      '"><summary><b>' +
      L.length +
      '</b><em class="bk-rb-t"> to look at</em><span>' +
      esc(L[0].title) +
      (L.length > 1 ? ' and ' + (L.length - 1) + ' more' : '') +
      '</span></summary>' +
      L.map(function (f) {
        return row(f, true);
      }).join('') +
      '</details>'
    );
  }
  window.bkReviewBadgeHtml = sectionHtml;
  var queued = false,
    force = false;
  function paint() {
    queued = false;
    var v = document.getElementById('viewport');
    if (!v) return;
    var cur = safe(function () {
        return currentSheet;
      }, ''),
      fr = v.querySelector('.sheet-frame'),
      has = v.querySelector('.bk-rb');
    if (!fr || !SHEETS[cur] || document.documentElement.classList.contains('bk-guide')) {
      if (has) has.remove();
      return;
    }
    if (has && has.getAttribute('data-sh') === cur && !force) return;
    force = false;
    var open = has && has.open;
    if (has) has.remove();
    var html = sectionHtml(cur);
    if (!html) return;
    var box = document.createElement('div');
    box.innerHTML = html;
    var el = box.firstChild;
    el.setAttribute('data-sh', cur);
    if (open) el.open = true;
    var tb = fr.querySelector('.title-block'),
      main = fr.querySelector('.main-col') || fr;
    if (tb && tb.nextSibling && tb.parentNode === main) main.insertBefore(el, tb.nextSibling);
    else main.insertBefore(el, main.firstChild);
  }
  function later() {
    if (!queued) {
      queued = true;
      (window.requestAnimationFrame || setTimeout)(paint);
    }
  }
  var tm = null;
  document.addEventListener(
    'change',
    function () {
      clearTimeout(tm);
      tm = setTimeout(function () {
        force = true;
        later();
      }, 400);
    },
    true
  );
  function start() {
    var vp = document.getElementById('viewport');
    if (vp) new MutationObserver(later).observe(vp, { childList: true, subtree: true });
    later();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();

  /* ---- on the Guide: the summary, with the whole review behind it */
  var full = window.bkReviewHtml;
  if (typeof full === 'function')
    window.bkReviewHtml = function (s) {
      s = s || bkLoad();
      var all = full(s);
      if (!all) return '';
      var L = look(s),
        by = {};
      L.forEach(function (f) {
        var h = homeOf(f);
        if (h) by[h] = (by[h] || 0) + 1;
      });
      var chips = Object.keys(by)
        .map(function (h) {
          return (
            '<button type="button" class="bk-rs-chip" onclick="bkGuideDetail(\'' +
            esc(h) +
            '\')">' +
            esc(h) +
            ' <b>' +
            by[h] +
            '</b></button>'
          );
        })
        .join('');
      return (
        '<div class="bk-rs"><div class="bk-rs-h"><b>Review</b>' +
        (L.length ? '<span class="bk-rs-n">' + L.length + ' to look at</span>' : '<span>Nothing to look at</span>') +
        '</div>' +
        (chips ? '<div class="bk-rs-chips">' + chips + '</div>' : '') +
        L.slice(0, 3)
          .map(function (f) {
            return row(f, false);
          })
          .join('') +
        '<details class="bk-rs-all" id="bk-rs-all"><summary>Full review</summary>' +
        all +
        '</details></div>'
      );
    };

  var LINE = 'color-mix(in srgb,currentColor 13%,transparent)',
    TINT = function (c, n) {
      return 'color-mix(in srgb,' + c + ' ' + n + '%,transparent)';
    };
  var css = [
    '.bk-rb,.bk-rs{border:1px solid ' +
      LINE +
      ';border-radius:var(--ds-r3);background:' +
      TINT('currentColor', 3) +
      ';margin:16px 0;font-size:var(--ds-t-m);line-height:1.4;overflow:hidden}',
    '#viewport .bk-rb > summary::before,#viewport .bk-rs-all > summary::before,#viewport .bk-rb-why > summary::before{content:"\\25B8";border:0;width:auto;height:auto;flex:0 0 auto;font:400 10px/1 inherit;opacity:.55;margin:0}',
    '#viewport .bk-rb[open] > summary::before,#viewport .bk-rs-all[open] > summary::before,#viewport .bk-rb-why[open] > summary::before{content:"\\25BE"}',
    '.bk-rb > summary{display:flex;align-items:center;gap:10px;padding:10px 16px;cursor:pointer;list-style:none;min-width:0}.bk-rb > summary::-webkit-details-marker{display:none}',
    '.bk-rb > summary b,.bk-rs-n{background:' +
      TINT('var(--ds-warn)', 14) +
      ';color:var(--ds-warn);font-weight:700;font-size:var(--ds-t-s);padding:1px 9px;border-radius:var(--ds-r3);white-space:nowrap}',
    '.bk-rb > summary .bk-rb-t{font-style:normal;white-space:nowrap;flex:0 0 auto;margin-left:-4px}',
    '.bk-rb > summary span{opacity:.85;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}',
    '.bk-rs-h{display:flex;align-items:center;gap:10px;padding:14px 16px 8px}.bk-rs-h b{font-size:var(--ds-t-xs);letter-spacing:.12em;text-transform:uppercase;opacity:.8;font-weight:700}',
    '.bk-rs-chips{display:flex;flex-wrap:wrap;gap:6px;padding:0 16px 12px}',
    '#viewport .bk-rs-chip{font:inherit;font-size:var(--ds-t-s);padding:3px 11px;border:0!important;border-radius:var(--ds-r3)!important;background:' +
      TINT('currentColor', 8) +
      '!important;color:inherit;cursor:pointer;box-shadow:none!important;min-height:0}#viewport .bk-rs-chip:hover{background:' +
      TINT('currentColor', 15) +
      '!important}.bk-rs-chip b{opacity:.6;margin-left:3px}',
    '.bk-rb-r{padding:9px 16px;border-top:1px solid ' +
      LINE +
      '}.bk-rb-l{display:flex;align-items:center;gap:10px;min-width:0}',
    '.bk-rb-l > span{flex:1;min-width:0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-weight:500}',
    '.bk-rb-c{flex:0 0 7px;width:7px;height:7px;border-radius:50%;display:inline-block}.bk-rb-c.w{background:var(--ds-neg)}.bk-rb-c.r{background:var(--ds-warn)}.bk-rb-c.n{background:' +
      TINT('currentColor', 40) +
      '}',
    '#viewport .bk-rb .bk-rb-open,#viewport .bk-rs .bk-rb-open{font-family:inherit;cursor:pointer;flex:0 0 auto;border:0!important;border-radius:var(--ds-r1)!important;background:transparent!important;box-shadow:none!important;color:var(--ds-accent);font-size:var(--ds-t-s);font-weight:600;padding:2px 6px;min-height:0}.bk-rb-open::after{content:" \\203A"}.bk-rb-open:hover{background:' +
      TINT('var(--ds-accent)', 10) +
      '!important}',
    '.bk-rb-why{margin:3px 0 0 17px}.bk-rb-why > summary{display:flex;align-items:center;gap:6px;font-size:var(--ds-t-s);opacity:.85;cursor:pointer;list-style:none}.bk-rb-why > summary::-webkit-details-marker{display:none}',
    '.bk-rb-why p{margin:4px 0 2px;font-size:var(--ds-t-s);opacity:.85;line-height:1.5;max-width:70ch}',
    '.bk-rs-all{border-top:1px solid ' +
      LINE +
      '}.bk-rs-all > summary{display:flex;align-items:center;gap:8px;padding:10px 16px;cursor:pointer;font-size:var(--ds-t-s);opacity:.85;list-style:none}.bk-rs-all > summary::-webkit-details-marker{display:none}',
    '.bk-rs-all > .bk-rv{margin:0;border:0;border-radius:0}'
  ].join('');
  var st = document.createElement('style');
  st.id = 'bk-rb-css';
  st.textContent = css;
  document.head.appendChild(st);
})();
