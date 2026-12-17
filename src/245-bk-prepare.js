/* COMPLETE ANALYSIS and PREPARE REPORT (Manual and Guided projects alike). One shared reading (bkCompletion, src/241) says what is missing, invalid or unconfirmed; "Mark complete" records the fingerprint of the
   assumptions and confirmations it was made from (_ready: an underscore key, never an assumption). The record is never trusted on its own: every screen re-reads the project, and the moment any assumption, document or
   confirmation changes the record no longer matches and the analysis is "changed since completion", so a Final report cannot be prepared from it. A report prepared from this page is stamped FINAL (only when the analysis
   is complete and current at that moment) or DRAFT (with the reason). Reports made from the toolbar are unchanged. Nothing here writes an input, a calculation or a finding. */
(function () {
  'use strict';
  if (
    typeof bkLoad !== 'function' ||
    typeof window.bkCompletion !== 'function' ||
    typeof RENDERERS === 'undefined' ||
    typeof RENDERERS['Home'] !== 'function'
  )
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
  function active() {
    return typeof window.bkHasActiveDeal === 'function' ? !!window.bkHasActiveDeal() : true;
  }
  function day(iso) {
    try {
      return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    } catch (e) {
      return '';
    }
  }

  /* ---- where the analysis stands, read fresh every time */
  function state() {
    var s =
        safe(function () {
          return bkLoad();
        }, {}) || {},
      c = window.bkCompletion(s),
      rec = s._ready || null;
    var open = c.missing.length + c.invalid.length + c.confirmations.length,
      ok = c.can !== false && open === 0,
      stale = window.bkReadinessStale(rec, s);
    var st = !rec ? 'none' : stale || !ok ? 'stale' : 'current';
    var why = !rec
      ? 'The analysis has not been marked complete.'
      : stale
        ? 'Assumptions or confirmations have changed since it was marked complete (' + day(rec.at) + ').'
        : !ok
          ? 'Inputs are outstanding again.'
          : '';
    return { c: c, s: s, rec: rec, open: open, ok: ok, st: st, why: why };
  }
  window.bkAnalysisState = function () {
    var x = state();
    return { status: x.st, complete: x.ok, outstanding: x.open, at: x.rec ? x.rec.at : null, reason: x.why };
  };
  window.bkAnalysisMarkComplete = function () {
    var x = state();
    if (!x.ok) return false;
    var s = bkLoad();
    s._ready = window.bkReadinessRecord(s);
    bkSave(s);
    refresh();
    return true;
  };
  window.bkAnalysisClear = function () {
    var s = bkLoad();
    delete s._ready;
    bkSave(s);
    refresh();
  };

  /* ---- the stamp on a prepared report */
  var STAMP = null;
  function setStamp(mode) {
    var x = state(),
      final = mode === 'Final' && x.st === 'current';
    STAMP = {
      mode: final ? 'Final' : 'Draft',
      at: x.rec ? x.rec.at : null,
      why: final ? '' : x.st === 'current' ? 'prepared as a draft' : x.why || 'inputs outstanding',
      t: Date.now()
    };
    return STAMP;
  }
  function stamp() {
    if (STAMP && Date.now() - STAMP.t > 90000) STAMP = null;
    return STAMP;
  }
  function bannerCss() {
    return '<style>.bk-stamp{font:700 10px/1.2 Inter,system-ui,sans-serif;letter-spacing:.14em;text-transform:uppercase;padding:3px 8px;border:1px solid currentColor}.bk-stamp.d{color:#b23a2c}.bk-stamp.f{color:#1F7A4C}.bk-stamp.fx{position:fixed;top:6px;right:10px;z-index:9;background:#fff}.bk-stamp.ix{display:inline-block;margin:6px 0 0}</style>';
  }
  window.bkStampHtml = function (html, inline) {
    var t = stamp();
    if (!t || typeof html !== 'string') return html;
    var txt = t.mode === 'Final' ? 'Final · analysis completed ' + day(t.at) : 'Draft · ' + t.why,
      cls = 'bk-stamp ' + (t.mode === 'Final' ? 'f' : 'd') + (inline ? ' ix' : ' fx');
    return html.replace(/<body[^>]*>/, function (m) {
      return m + bannerCss() + '<div class="' + cls + '">' + esc(txt) + '</div>';
    });
  };
  var rh = window.bkReportHTML;
  if (typeof rh === 'function')
    window.bkReportHTML = function () {
      return window.bkStampHtml(rh.apply(this, arguments), false);
    };

  /* ---- the page: a card on Home, and the dialog */
  var REPORTS = [
    [
      'Investor summary',
      'The investor PDF: dashboard, financial summary, credit and risk, final decision.',
      function () {
        return window.bkReportOpen();
      }
    ],
    [
      'Full report pack',
      'Every page of the analysis as one printable document.',
      function () {
        return window.bkPackOpen('full');
      }
    ],
    [
      'Waterfall summary',
      'The one-page equity waterfall summary.',
      function () {
        return window.bkWaterfallSummaryOpen();
      }
    ]
  ];
  window.bkPrepare = function (i, mode) {
    var r = REPORTS[i];
    if (!r) return;
    setStamp(mode);
    closeDlg();
    r[2]();
  };
  function chipOf(st) {
    return st === 'completed'
      ? ['Completed', 'pass']
      : st === 'started'
        ? ['In progress', 'info']
        : st === 'review'
          ? ['Needs review', 'warn']
          : st === 'na'
            ? ['N/A', '']
            : st === 'optional'
              ? ['Optional', '']
              : ['Not started', ''];
  }
  function body() {
    var x = state(),
      c = x.c,
      h = '';
    var banner =
      x.st === 'current'
        ? '<div class="bkp-b ok"><b>Complete and current.</b> Marked complete ' +
          esc(day(x.rec.at)) +
          '; the assumptions have not changed since.</div>'
        : x.st === 'stale'
          ? '<div class="bkp-b warn"><b>Changed since completion.</b> ' +
            esc(x.why) +
            ' Review and mark it complete again before preparing a Final report.</div>'
          : x.ok
            ? '<div class="bkp-b ok"><b>Ready to mark complete.</b> Every required input is entered and every default is confirmed.</div>'
            : '<div class="bkp-b warn"><b>' +
              x.open +
              ' item' +
              (x.open === 1 ? '' : 's') +
              ' to resolve</b> before this analysis can be marked complete.</div>';
    h +=
      banner +
      '<div class="bkp-s">' +
      c.sections
        .filter(function (s) {
          return s.status !== 'na';
        })
        .map(function (s) {
          var ch = chipOf(s.status);
          return (
            '<span class="bkp-c ' +
            ch[1] +
            '" title="' +
            esc(s.label || '') +
            '">' +
            esc(s.title) +
            ' · ' +
            ch[0] +
            '</span>'
          );
        })
        .join('') +
      '</div>';
    function list(title, rows) {
      return rows.length
        ? '<h4>' +
            title +
            ' (' +
            rows.length +
            ')</h4><ul>' +
            rows
              .slice(0, 6)
              .map(function (r) {
                return (
                  '<li><span>' +
                  esc(r[0]) +
                  '</span><button type="button" class="bk-btn" onclick="bkPrepareGo(' +
                  r[1] +
                  ')">Go</button></li>'
                );
              })
              .join('') +
            (rows.length > 6 ? '<li class="m">and ' + (rows.length - 6) + ' more</li>' : '') +
            '</ul>'
        : '';
    }
    var q = function (k) {
      return k ? "'" + esc(k) + "',null" : 'null,null';
    };
    h += list(
      'Missing inputs',
      c.missing.map(function (m) {
        return [m.label + ' · ' + m.step, q(m.k)];
      })
    );
    h += list(
      'Invalid or inconsistent',
      c.invalid.map(function (m) {
        return [
          m.message,
          m.fields && m.fields[0] ? "'" + esc(m.fields[0]) + "',null" : "null,'" + esc(m.sheet || '') + "'"
        ];
      })
    );
    h += list(
      'Defaults to confirm',
      c.confirmations.map(function (m) {
        return [m.label + (m.note ? ' · ' + m.note : ''), q(m.k)];
      })
    );
    h +=
      '<div class="bkp-a">' +
      (x.st === 'current'
        ? '<button type="button" class="bk-btn" onclick="bkAnalysisClear()">Reopen analysis</button>'
        : '<button type="button" class="bk-btn primary" ' +
          (x.ok ? '' : 'disabled title="Resolve the items above first"') +
          ' onclick="bkAnalysisMarkComplete()">Mark analysis complete</button>') +
      (x.open
        ? '<button type="button" class="bk-btn" onclick="bkPrepareGuide()">Continue with the Guide</button>'
        : '') +
      '</div>';
    h +=
      '<h3>Prepare report</h3><p class="bkp-n">' +
      (x.st === 'current'
        ? 'The analysis is complete and current, so reports can be prepared as Final.'
        : 'Reports are prepared as a Draft until the analysis is complete and current. A Draft says so on every page and why.') +
      '</p>' +
      REPORTS.map(function (r, i) {
        return (
          '<div class="bkp-r"><div><b>' +
          esc(r[0]) +
          '</b><span>' +
          esc(r[1]) +
          '</span></div><span class="bkp-c ' +
          (x.st === 'current' ? 'pass' : 'warn') +
          '">' +
          (x.st === 'current' ? 'Final available' : 'Draft') +
          '</span><button type="button" class="bk-btn" onclick="bkPrepare(' +
          i +
          ',\'Draft\')">Draft</button><button type="button" class="bk-btn primary" ' +
          (x.st === 'current' ? '' : 'disabled title="Mark the analysis complete first"') +
          ' onclick="bkPrepare(' +
          i +
          ",'Final')\">Final</button></div>"
        );
      }).join('');
    return h;
  }
  function dlg() {
    return document.getElementById('bkp');
  }
  function closeDlg() {
    var d = dlg();
    if (d) d.remove();
    document.documentElement.style.overflow = '';
  }
  window.bkPrepareGo = function (k, sheet) {
    closeDlg();
    if (k) window.bkInputsGo(k);
    else if (sheet && typeof showSheet === 'function') showSheet(sheet);
  };
  window.bkPrepareGuide = function () {
    closeDlg();
    if (typeof window.bkAssistOn === 'function') window.bkAssistOn();
  };
  window.bkPrepareOpen = function () {
    if (!active()) return;
    closeDlg();
    var d = document.createElement('div');
    d.id = 'bkp';
    d.setAttribute('role', 'dialog');
    d.setAttribute('aria-label', 'Complete analysis and prepare report');
    d.innerHTML =
      '<div class="bkp-bg" onclick="bkPrepareClose()"></div><div class="bkp-box"><div class="bkp-h"><b>Complete analysis</b><button type="button" class="bk-btn" onclick="bkPrepareClose()">Close</button></div><div class="bkp-body" id="bkp-body">' +
      body() +
      '</div></div>';
    document.body.appendChild(d);
    document.documentElement.style.overflow = 'hidden';
  };
  window.bkPrepareClose = closeDlg;
  function refresh() {
    var b = document.getElementById('bkp-body');
    if (b) b.innerHTML = body();
    var card = document.getElementById('bkp-card');
    if (card && typeof window.bkRefreshHome === 'function') safe(window.bkRefreshHome);
    else if (
      card &&
      typeof showSheet === 'function' &&
      safe(function () {
        return currentSheet;
      }, '') === 'Home'
    )
      safe(function () {
        showSheet('Home');
      });
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeDlg();
  });

  function cardHtml() {
    var x = state(),
      t =
        x.st === 'current'
          ? 'Complete · ' + day(x.rec.at)
          : x.st === 'stale'
            ? 'Changed since completion'
            : x.open
              ? x.open + ' to resolve'
              : 'Ready to mark complete',
      cls = x.st === 'current' ? 'ok' : x.st === 'stale' || x.open ? 'warn' : 'info';
    return (
      '<div class="bkp-card" id="bkp-card"><div><b>Complete analysis and prepare report</b><span>Check every required input and default, mark the analysis complete, then prepare Final or Draft reports.</span></div><span class="bkp-c ' +
      cls +
      '">' +
      esc(t) +
      '</span><button type="button" class="bk-btn primary" onclick="bkPrepareOpen()">Open</button></div>'
    );
  }
  /* the card on Home follows the project: it is re-read, not remembered */
  setInterval(function () {
    var c = document.getElementById('bkp-card');
    if (!c || !active()) return;
    var t = document.createElement('div');
    t.innerHTML = cardHtml();
    var n = t.firstChild;
    if (n && n.innerHTML !== c.innerHTML) c.innerHTML = n.innerHTML;
    var b = document.getElementById('bkp-body');
    if (b) {
      var h = body();
      if (b.innerHTML !== h) b.innerHTML = h;
    }
  }, 1000);
  var prev = RENDERERS['Home'];
  var home = function () {
    var o = prev.apply(this, arguments);
    if (!o || typeof o !== 'object' || !active()) return o;
    var s = safe(function () {
      return bkLoad();
    }, null);
    if (!(s && (s.name || s.dealId))) return o;
    return Object.assign({}, o, { main: cardHtml() + String(o.main || '') });
  };
  if (typeof window.bkRegisterRenderer === 'function') window.bkRegisterRenderer('Home', home);
  else RENDERERS['Home'] = home;

  var css = [
    '.bkp-box .bk-btn,.bkp-card .bk-btn{font:inherit;font-size:var(--ds-t-s);font-weight:600;height:30px;padding:0 14px;border:1px solid var(--bk-ctl-line);border-radius:var(--ds-r1);background:var(--surface);color:inherit;cursor:pointer}.bkp-box .bk-btn.primary,.bkp-card .bk-btn.primary{background:var(--ds-accent);border-color:var(--ds-accent);color:var(--ds-navtx)}.bkp-box .bk-btn:disabled{opacity:.4;cursor:not-allowed}',
    '.bkp-card{display:flex;align-items:center;gap:12px;flex-wrap:wrap;border:1px solid var(--ds-band);background:var(--ds-band);border-radius:var(--ds-r2);padding:var(--ds-s3) var(--ds-s4);margin:0 0 var(--ds-s4)}.bkp-card > div{flex:1 1 320px;min-width:0}.bkp-card b{display:block;font-size:var(--ds-t-m)}.bkp-card > div > span{font-size:var(--ds-t-s);opacity:.8}',
    '.bkp-c{--c:var(--ds-st-idle);display:inline-block;font-size:var(--ds-t-xs);font-weight:700;letter-spacing:.04em;padding:2px 9px;border-radius:var(--ds-r1);background:color-mix(in srgb,var(--c) 16%,transparent);box-shadow:inset 3px 0 0 var(--c);color:inherit;white-space:nowrap}.bkp-c.ok,.bkp-c.pass{--c:var(--ds-st-done)}.bkp-c.warn{--c:var(--ds-st-review)}.bkp-c.info{--c:var(--ds-st-start)}',
    '#bkp{position:fixed;inset:0;z-index:90000;display:flex;align-items:flex-start;justify-content:center;padding:6vh var(--ds-s4)}.bkp-bg{position:absolute;inset:0;background:color-mix(in srgb,var(--ds-scrim) 55%,transparent)}',
    '.bkp-box{position:relative;width:min(760px,100%);max-height:88vh;overflow:auto;background:var(--surface);color:inherit;border:1px solid var(--bk-ctl-line);border-radius:var(--ds-r3);box-shadow:0 18px 48px color-mix(in srgb,var(--ds-scrim) 40%,transparent)}',
    '.bkp-h{display:flex;justify-content:space-between;align-items:center;padding:var(--ds-s3) var(--ds-s4);border-bottom:1px solid var(--bk-ctl-line);position:sticky;top:0;background:var(--surface)}.bkp-h b{font-size:var(--ds-t-l)}.bkp-body{padding:var(--ds-s4)}',
    '.bkp-b{border-left:4px solid currentColor;padding:var(--ds-s3) var(--ds-s4);background:color-mix(in srgb,currentColor 7%,transparent);font-size:var(--ds-t-m)}.bkp-b.ok{color:var(--ds-st-done)}.bkp-b.warn{color:var(--ds-st-review)}.bkp-b > *{color:var(--text)}.bkp-b b{color:inherit}',
    '.bkp-s{display:flex;flex-wrap:wrap;gap:6px;margin:var(--ds-s3) 0}.bkp-body h3{margin:var(--ds-s4) 0 var(--ds-s1);font-size:var(--ds-t-m)}.bkp-body h4{margin:var(--ds-s3) 0 var(--ds-s1);font-size:var(--ds-t-s);text-transform:uppercase;letter-spacing:.08em;opacity:.75}',
    '.bkp-body ul{list-style:none;margin:0;padding:0}.bkp-body li{display:flex;justify-content:space-between;align-items:center;gap:12px;min-height:34px;border-top:1px solid color-mix(in srgb,currentColor 12%,transparent);font-size:var(--ds-t-s)}.bkp-body li.m{opacity:.7}',
    '.bkp-a{display:flex;gap:8px;flex-wrap:wrap;margin-top:var(--ds-s3)}.bkp-n{font-size:var(--ds-t-s);opacity:.8;margin:0 0 var(--ds-s2)}',
    '.bkp-r{display:grid;grid-template-columns:minmax(0,1fr) auto auto auto;gap:10px;align-items:center;min-height:52px;border-top:1px solid color-mix(in srgb,currentColor 12%,transparent)}.bkp-r div b{display:block;font-size:var(--ds-t-m)}.bkp-r div span{font-size:var(--ds-t-s);opacity:.75}',
    '@media (max-width:720px){.bkp-r{grid-template-columns:minmax(0,1fr) auto auto}.bkp-r .bkp-c{grid-column:1 / -1;justify-self:start}#bkp{padding:0}.bkp-box{max-height:100vh;height:100%;border-radius:0}}@media print{#bkp,.bkp-card{display:none !important}}'
  ].join('');
  var st = document.createElement('style');
  st.id = 'bk-prepare-css';
  st.textContent = css;
  document.head.appendChild(st);
})();
