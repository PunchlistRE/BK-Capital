/* GUIDED AUTOPILOT WALKTHROUGH. When a Guided Autopilot project starts (a document imported, Start analysis, a project resumed, the header Guide turned on), the Guide first walks the real
   working pages for a few seconds, lighting each input that is already entered (a value typed or read from a document) with its value, then stops at the next relevant input that still needs an
   answer and offers three choices: Continue from here (the on-demand Guide, src/242, on that input), Review what I've entered (a read-only list with a way to each input), or Continue manually.
   It is read-only: it opens pages and lights inputs, nothing else. It never writes a value, recalculates, resets progress or skipped inputs; the only thing it saves is the project's mode when the
   person picks Continue manually (_guideMode, bookkeeping, never part of the fingerprint). What counts as entered and what comes next are the shared completion reading (src/241) and the Inputs index
   (src/221): optional, not-applicable and conditional inputs that do not apply are never stopped on. A Manual project never sees the walkthrough. The step-by-step Guide pages (src/158) are unchanged
   and still reachable from the Guide sheet. */
(function () {
  'use strict';
  if (
    typeof RENDERERS === 'undefined' ||
    typeof window.bkCompletion !== 'function' ||
    typeof window.bkInputsIndex !== 'function' ||
    typeof window.bkInputsGo !== 'function' ||
    typeof window.bkSpotlight !== 'function'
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
  function load() {
    return (
      safe(function () {
        return bkLoad();
      }, {}) || {}
    );
  }
  function mode() {
    return load()._guideMode === 'guide' ? 'guide' : 'manual';
  }
  var ASKED = { required: 1, needed: 1, expected: 1 };
  var STEP_MS = 700,
    MAX_STOPS = 12,
    PER_SECTION = 2; /* 12 inputs at most, about 8 seconds */
  var WT = { run: 0, on: false, i: 0, list: [], open: false, view: 'choose' };

  /* ---- what is already entered, in the order of the workflow: relevant inputs only, a couple from each section so the walk covers the whole project in a few seconds */
  function enteredRows() {
    var rows =
      safe(function () {
        return window.bkInputsIndex().rows;
      }, []) || [];
    return rows.filter(function (r) {
      return (
        r.status === 'entered' &&
        ASKED[r.req] &&
        r.sheet &&
        RENDERERS[r.sheet] &&
        r.value != null &&
        String(r.value) !== ''
      );
    });
  }
  function walkList() {
    var by = {},
      out = [];
    enteredRows().forEach(function (r) {
      var g = r.stepId || r.step || '';
      by[g] = (by[g] || 0) + 1;
      if (by[g] <= PER_SECTION && out.length < MAX_STOPS) out.push(r);
    });
    return out;
  }
  function fromDoc(k) {
    var s = load(),
      g = s._guide && s._guide.from;
    return g && g.keys && g.keys.indexOf(k) > -1 ? g.label || 'document' : '';
  }

  /* ---- the strip across the top while the walk runs */
  function bar(r, i, n) {
    var b = document.getElementById('bk-wt-bar');
    if (!r) {
      if (b) b.remove();
      return;
    }
    if (!b) {
      b = document.createElement('div');
      b.id = 'bk-wt-bar';
      b.setAttribute('role', 'status');
      b.setAttribute('aria-live', 'polite');
      document.body.appendChild(b);
    }
    var src = fromDoc(r.k);
    b.innerHTML =
      '<span class="wt-cap">Guided Autopilot · reviewing what is already entered</span>' +
      '<span class="wt-now"><b>' +
      esc(r.label) +
      '</b> <span class="wt-val">' +
      esc(r.value) +
      '</span>' +
      (src ? ' <span class="wt-src">from the ' + esc(src) + '</span>' : '') +
      '</span>' +
      '<span class="wt-n">' +
      (i + 1) +
      ' of ' +
      n +
      '</span><button type="button" class="wt-skip" onclick="bkWalkSkip()">Skip review</button>' +
      '<i class="wt-prog" style="width:' +
      Math.round(((i + 1) / n) * 100) +
      '%"></i>';
  }

  /* bkInputsGo opens the step-by-step Guide for an input no page draws; during the walk nothing is opened that the person did not ask for */
  var gOn = window.bkGuideOn;
  window.bkGuideOn = function () {
    if (WT.on) return;
    return typeof gOn === 'function' ? gOn.apply(this, arguments) : undefined;
  };

  function light(k, tok, tries) {
    if (tok !== WT.run) return;
    if (window.bkSpotlight([k])) return;
    if ((tries || 0) < 6)
      setTimeout(function () {
        light(k, tok, (tries || 0) + 1);
      }, 120);
  }
  function stepWalk(tok) {
    if (tok !== WT.run) return;
    var r = WT.list[WT.i];
    if (!r) {
      finish(tok);
      return;
    }
    bar(r, WT.i, WT.list.length);
    window.bkInputsGo(r.k);
    setTimeout(function () {
      light(r.k, tok);
    }, 280);
    WT.i++;
    setTimeout(function () {
      stepWalk(tok);
    }, STEP_MS);
  }
  function finish(tok) {
    if (tok !== WT.run) return;
    WT.on = false;
    bar(null);
    stop();
  }

  /* ---- start: a Guided Autopilot project only */
  function halt() {
    WT.run++;
    WT.on = false;
    bar(null);
    closeStop();
    if (typeof window.bkSpotlightOff === 'function') window.bkSpotlightOff();
  }
  window.bkWalkStart = function () {
    if (!active()) return false;
    closeStop();
    safe(function () {
      localStorage.setItem('bkcapital.guide.on', '0');
      document.documentElement.classList.remove('bk-guide');
    });
    if (
      typeof window.bkAssistOff === 'function' &&
      safe(function () {
        return window.bkAssistActive();
      }, false)
    )
      window.bkAssistOff();
    var tok = ++WT.run;
    WT.on = true;
    WT.i = 0;
    WT.list = walkList();
    paintToggle();
    if (!WT.list.length) {
      finish(tok);
      return true;
    }
    stepWalk(tok);
    return true;
  };
  window.bkWalkSkip = function () {
    if (!WT.on) return;
    finish(WT.run);
  };
  window.bkWalkRunning = function () {
    return WT.on;
  };
  /* a click on the page or a key stops the walk where it is and goes straight to the choices; nothing the person does is blocked */
  document.addEventListener(
    'pointerdown',
    function (e) {
      if (!WT.on) return;
      var t = e.target;
      if (t && t.closest && t.closest('#bk-wt-bar')) return;
      finish(WT.run);
    },
    true
  );
  document.addEventListener(
    'keydown',
    function (e) {
      if (WT.on && (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ')) finish(WT.run);
    },
    true
  );

  /* ---- the stopping point: the next relevant unanswered input, lit, with three choices */
  function closeStop() {
    WT.open = false;
    var c = document.getElementById('bk-wt-stop');
    if (c) c.remove();
    document.documentElement.classList.remove('as-sheet-on');
  }
  /* the stopping point is the first relevant input that has no value (the completion reading's missing list, in workflow order, minus inputs skipped for now). A value already entered, typed or read from a document, is never stopped on, even when the review has a note about it: those notes stay in the review and on the Guide card. */
  function nextOpen() {
    var c = window.bkCompletion(),
      sk = (load()._assist || {}).skipped || {},
      m = (c.missing || []).filter(function (x) {
        return !sk[x.k] && x.sheet && RENDERERS[x.sheet];
      })[0];
    if (!m) return { c: c, n: null };
    var c2 = window.bkCompletion(undefined, m.k);
    return {
      c: c2,
      n: c2.next && c2.next.k === m.k ? c2.next : { k: m.k, label: m.label, sectionTitle: m.step, reason: '' }
    };
  }
  function stop() {
    var o = nextOpen(),
      n = o.n;
    WT.next = n ? n.k : null;
    WT.view = 'choose';
    WT.open = true;
    if (n) {
      window.bkInputsGo(n.k);
      setTimeout(function () {
        light(n.k, WT.run);
        paintStop();
      }, 300);
    } else {
      if (typeof window.bkSpotlightOff === 'function') window.bkSpotlightOff();
      if (typeof showSheet === 'function') showSheet('Deal Underwrite');
      setTimeout(paintStop, 200);
    }
    paintStop();
    paintToggle();
  }
  function plain(t) {
    t = String(t || '').replace(/^we[’']re (setting|asking) (this|for this) now because\s*/i, '');
    return t ? t.charAt(0).toUpperCase() + t.slice(1) : '';
  }
  function chooseHtml(c, n) {
    var pr = c.progress || {},
      pct = pr.total ? Math.round((100 * pr.entered) / pr.total) : 0,
      nE = enteredRows().length;
    var prog = pr.total
      ? '<div class="wt-pg"><i style="width:' +
        pct +
        '%"></i></div><p class="wt-cnt">' +
        pr.entered +
        ' of ' +
        pr.total +
        ' entered' +
        (c.missing.length ? '<span>' + c.missing.length + ' to answer</span>' : '') +
        '</p>'
      : '';
    var head = n
      ? '<div class="wt-next"><span>Next input' +
        (n.sectionTitle ? ' · ' + esc(n.sectionTitle) : '') +
        '</span><b>' +
        esc(n.label) +
        '</b>' +
        (plain(n.reason || n.why || n.help) ? '<p>' + esc(plain(n.reason || n.why || n.help)) + '</p>' : '') +
        '</div>'
      : '<div class="wt-next done"><span>All set</span><b>The analysis inputs are populated</b><p>Every input this analysis needs has a value' +
        (c.findings && c.findings.length
          ? '. The deal review has ' + c.findings.length + ' note' + (c.findings.length > 1 ? 's' : '') + ' to look at'
          : '') +
        '.</p></div>';
    return (
      prog +
      head +
      (n
        ? '<button type="button" class="wt-go" onclick="bkWalkContinue()">Continue from here<i aria-hidden="true">→</i></button>'
        : '') +
      '<div class="wt-two"><button type="button" onclick="bkWalkReview()">Review entered' +
      (nE ? ' (' + nE + ')' : '') +
      '</button><button type="button" onclick="bkWalkManual()">Continue manually</button></div>' +
      '<p class="wt-foot">Turn the Guide back on any time from the header.</p>'
    );
  }
  function reviewHtml() {
    var rows = enteredRows(),
      by = [],
      seen = {};
    rows.forEach(function (r) {
      var g = r.step || 'Other';
      if (!seen[g]) {
        seen[g] = { t: g, l: [] };
        by.push(seen[g]);
      }
      seen[g].l.push(r);
    });
    return (
      '<button type="button" class="as-lk wt-back" onclick="bkWalkChoose()">◀ Back to the choices</button><p class="as-t">What you have entered (' +
      rows.length +
      ')</p>' +
      (rows.length
        ? by
            .map(function (g) {
              return (
                '<h5 class="wt-h">' +
                esc(g.t) +
                '</h5><ul class="wt-l">' +
                g.l
                  .map(function (r) {
                    var src = fromDoc(r.k);
                    return (
                      '<li><button type="button" onclick="bkWalkGo(\'' +
                      esc(r.k) +
                      '\')"><span>' +
                      esc(r.label) +
                      (src ? ' <em>' + esc(src) + '</em>' : '') +
                      '</span><b>' +
                      esc(r.value) +
                      '</b></button></li>'
                    );
                  })
                  .join('') +
                '</ul>'
              );
            })
            .join('')
        : '<p class="as-reason">Nothing is entered yet.</p>')
    );
  }
  function paintStop() {
    if (!WT.open) return;
    var o = nextOpen(),
      c = o.c,
      el = document.getElementById('bk-wt-stop');
    if (!el) {
      el = document.createElement('div');
      el.id = 'bk-wt-stop';
      el.className = 'as as-card wt-card';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-label', 'Guided Autopilot');
      document.body.appendChild(el);
    }
    el.innerHTML =
      '<div class="as-hd"><span class="as-cap">Guided Autopilot</span><button type="button" class="as-x" title="Close" aria-label="Close" onclick="bkWalkClose()">×</button></div><div class="as-b">' +
      (WT.view === 'review' ? reviewHtml() : chooseHtml(c, o.n)) +
      '</div>';
    place(el);
  }
  function place(el) {
    var vw = window.innerWidth,
      vh = window.innerHeight,
      sp = document.getElementById('bk-spot'),
      r = sp ? sp.getBoundingClientRect() : null,
      W = 340,
      left = null,
      root = document.documentElement;
    var below = null;
    if (vw > 760) {
      if (r && r.width) {
        if (r.right + 60 + W <= vw - 12) left = r.right + 60;
        else if (r.left - W - 24 >= 12) left = r.left - W - 24;
        else {
          left = vw - W - 24;
          below = r;
        }
      } else left = vw - W - 24;
    } /* a wide input on a desktop: the card floats at the right, under the input (or over it when there is no room below) */
    if (left === null) {
      el.classList.add('as-sheet');
      el.style.left = el.style.top = '';
      var sh = el.offsetHeight;
      root.style.setProperty('--as-sheet-h', sh + 'px');
      root.classList.add('as-sheet-on');
      /* a phone: the sheet takes the bottom of the screen, so the lit input is scrolled into the space above it */
      if (r && r.height && (r.bottom > vh - sh - 12 || r.top < 70) && el.__for !== WT.next) {
        el.__for = WT.next;
        try {
          window.scrollBy(0, Math.round(r.top - Math.max(80, (vh - sh - r.height) / 2)));
        } catch (e) {}
      }
      return;
    }
    el.classList.remove('as-sheet');
    root.classList.remove('as-sheet-on');
    var H = el.offsetHeight || 320,
      fb = document.querySelector('.bk-flow'),
      top0 = (fb ? fb.getBoundingClientRect().bottom : 0) + 8;
    el.style.left = left + 'px';
    el.style.top =
      (below
        ? below.bottom + 12 + H <= vh - 12
          ? below.bottom + 12
          : Math.max(top0, below.top - H - 12)
        : Math.max(top0, Math.min(r && r.width ? r.top - 16 : top0, vh - H - 24))) + 'px';
    el.classList.toggle('as-left', !below && !!(r && r.width) && left < r.left);
    el.classList.toggle('wt-free', !!below);
  }
  window.addEventListener(
    'scroll',
    function () {
      var el = document.getElementById('bk-wt-stop');
      if (el && WT.open) place(el);
    },
    true
  );
  window.addEventListener('resize', function () {
    var el = document.getElementById('bk-wt-stop');
    if (el && WT.open) place(el);
  });

  /* ---- the three choices */
  window.bkWalkContinue = function () {
    var k = WT.next;
    closeStop();
    if (typeof window.bkAssistOn === 'function') window.bkAssistOn();
    if (k && typeof window.bkAssistFocus === 'function') window.bkAssistFocus(k);
    paintToggle();
  };
  window.bkWalkReview = function () {
    WT.view = 'review';
    paintStop();
  };
  window.bkWalkChoose = function () {
    WT.view = 'choose';
    if (WT.next) {
      window.bkInputsGo(WT.next);
      setTimeout(function () {
        light(WT.next, WT.run);
        paintStop();
      }, 300);
    }
    paintStop();
  };
  window.bkWalkGo = function (k) {
    window.bkInputsGo(k);
    setTimeout(function () {
      light(k, WT.run);
      var el = document.getElementById('bk-wt-stop');
      if (el) place(el);
    }, 300);
  };
  window.bkWalkManual = function () {
    WT.run++;
    WT.on = false;
    bar(null);
    closeStop();
    if (typeof window.bkSpotlightOff === 'function') window.bkSpotlightOff();
    if (typeof window.bkAssistOff === 'function')
      safe(function () {
        window.bkAssistOff();
      });
    var s = load();
    if (s && s._guideMode !== 'manual') {
      s._guideMode = 'manual';
      safe(function () {
        bkSave(s);
      });
    } /* the person's choice, remembered on this project: the header Guide turns it back on */
    safe(function () {
      localStorage.setItem('bkcapital.guide.on', '0');
    });
    paintToggle();
  };
  window.bkWalkClose = function () {
    closeStop();
    if (typeof window.bkSpotlightOff === 'function') window.bkSpotlightOff();
    paintToggle();
  };

  /* ---- the header switch: in a Guided Autopilot project it shows on while the walk, the choices or the Guide card are up */
  function guideUp() {
    return (
      WT.on ||
      WT.open ||
      safe(function () {
        return window.bkAssistActive();
      }, false)
    );
  }
  function paintToggle() {
    var b = document.getElementById('pl-guide-toggle');
    if (b && active() && mode() === 'guide') b.className = guideUp() ? 'on' : '';
  }
  setInterval(paintToggle, 400);
  new MutationObserver(function () {
    var b = document.getElementById('pl-guide-toggle');
    if (b && active() && mode() === 'guide' && guideUp() && b.className !== 'on') b.className = 'on';
  }).observe(document.documentElement, {
    subtree: true,
    attributes: true,
    attributeFilter: ['class'],
    childList: true
  });
  var tg = window.bkGuideToggle;
  window.bkGuideToggle = function () {
    if (active() && mode() === 'guide') {
      if (guideUp()) {
        WT.run++;
        WT.on = false;
        bar(null);
        closeStop();
        if (typeof window.bkSpotlightOff === 'function') window.bkSpotlightOff();
        if (typeof window.bkAssistOff === 'function')
          safe(function () {
            window.bkAssistOff();
          });
        safe(function () {
          localStorage.setItem('bkcapital.guide.on', '0');
        });
        paintToggle();
      } else window.bkWalkStart();
      return;
    }
    return typeof tg === 'function' ? tg.apply(this, arguments) : undefined;
  };

  /* ---- where a Guided Autopilot project starts */
  /* after a document is read into a new deal: the import's own bookkeeping (what came from the document) runs as before, then the walk instead of the step-by-step pages */
  var gai = window.bkGuideAfterImport;
  if (typeof gai === 'function')
    window.bkGuideAfterImport = function (label) {
      var asked = !!window.__bkGuideNext;
      if (!(asked || mode() === 'guide')) return gai.apply(this, arguments);
      window.__bkGuideNext = false;
      safe(function () {
        localStorage.setItem('bkcapital.guide.on', '0');
      });
      var s = load();
      if (s._guideMode !== 'guide') {
        s._guideMode = 'guide';
        safe(function () {
          bkSave(s);
        });
      }
      var r = gai.apply(this, arguments);
      setTimeout(window.bkWalkStart, 450);
      return r;
    };
  /* a project resumed from the hub in Guided Autopilot */
  var ho = window.bkHubOpen;
  if (typeof ho === 'function')
    window.bkHubOpen = function (key, m) {
      halt();
      var swap = window.bkGuideOn,
        hit = false;
      window.bkGuideOn = function () {
        hit = true;
        if (typeof showSheet === 'function') showSheet('Deal Underwrite');
      };
      try {
        ho.apply(this, arguments);
      } finally {
        window.bkGuideOn = swap;
      }
      if (hit) {
        safe(function () {
          localStorage.setItem('bkcapital.guide.on', '0');
        });
        setTimeout(window.bkWalkStart, 450);
      }
    };
  /* Start analysis on a new Guided Autopilot project: nothing is entered yet, so it goes straight to the first input */
  var hc = window.bkHubCreate;
  if (typeof hc === 'function')
    window.bkHubCreate = function (how) {
      halt();
      var r = hc.apply(this, arguments);
      if (how === 'MANUAL' && mode() === 'guide') {
        window.__bkGuideNext = false;
        safe(function () {
          localStorage.setItem('bkcapital.guide.on', '0');
        });
        setTimeout(window.bkWalkStart, 500);
      }
      return r;
    };

  var css = [
    /* the Guide's own accent: distinct from the blue of navigation and the green / amber / red of status */
    ':root{--ds-guide:#8a6212;--ds-guide-ink:#fff}@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--ds-guide:#d4a73c;--ds-guide-ink:var(--ds-navink)}}:root[data-theme="dark"]{--ds-guide:#d4a73c;--ds-guide-ink:var(--ds-navink)}',
    '#bk-wt-bar{position:fixed;z-index:96;left:50%;top:64px;transform:translateX(-50%);display:flex;align-items:center;gap:var(--ds-s3);max-width:calc(100vw - 24px);box-sizing:border-box;padding:10px 14px 12px;background:var(--surface);border:1px solid var(--bk-ctl-line);border-top:3px solid var(--ds-guide);border-radius:var(--ds-r1);box-shadow:0 10px 28px color-mix(in srgb,currentColor 18%,transparent);font-size:var(--ds-t-s);overflow:hidden}',
    '#bk-wt-bar .wt-cap{font-size:var(--ds-t-xs);font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--ds-guide);white-space:nowrap}',
    '#bk-wt-bar .wt-now{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#bk-wt-bar .wt-val{font-variant-numeric:tabular-nums;font-weight:600}',
    '#bk-wt-bar .wt-src{display:inline-block;padding:1px 8px;border-radius:999px;font-size:var(--ds-t-xs);font-weight:600;color:var(--ds-guide);background:color-mix(in srgb,var(--ds-guide) 12%,transparent)}',
    '#bk-wt-bar .wt-n{opacity:.65;white-space:nowrap;font-variant-numeric:tabular-nums}#bk-wt-bar .wt-skip{border:0;background:none;padding:0;color:inherit;font:inherit;text-decoration:underline;opacity:.75;cursor:pointer;white-space:nowrap}#bk-wt-bar .wt-skip:hover{opacity:1}',
    '#bk-wt-bar .wt-prog{position:absolute;left:0;bottom:0;height:3px;background:var(--ds-guide);transition:width .6s linear}',
    '@media (max-width:760px){#bk-wt-bar{top:auto;bottom:12px;flex-wrap:wrap;gap:4px var(--ds-s3);width:calc(100vw - 24px)}#bk-wt-bar .wt-cap{flex-basis:100%}#bk-wt-bar .wt-now{flex:1 1 100%}}',
    '@media (prefers-reduced-motion:reduce){#bk-wt-bar .wt-prog{transition:none}}@media print{#bk-wt-bar,#bk-wt-stop{display:none !important}}',
    '.wt-card{width:320px;border-left-color:var(--ds-guide)}.wt-card::before{border-right-color:var(--ds-guide) !important}.wt-card.as-left::before{border-left-color:var(--ds-guide) !important}',
    '.wt-pg{height:4px;border-radius:999px;background:color-mix(in srgb,currentColor 10%,transparent);overflow:hidden}.wt-pg i{display:block;height:100%;background:var(--ds-guide)}',
    '.wt-cnt{display:flex;justify-content:space-between;margin:6px 0 var(--ds-s4);font-size:var(--ds-t-xs);opacity:.7;font-variant-numeric:tabular-nums}',
    '.wt-next{margin:0 0 var(--ds-s4)}.wt-next span{display:block;font-size:var(--ds-t-xs);font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--ds-guide)}.wt-next b{display:block;margin:4px 0 0;font-size:var(--ds-t-l);line-height:1.3}.wt-next p{margin:6px 0 0;font-size:var(--ds-t-s);line-height:1.5;opacity:.75}.wt-next.done span{color:var(--ds-guide)}',
    '.wt-card .wt-go{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;height:42px;border:0;border-radius:var(--ds-r1);background:var(--ds-guide);color:var(--ds-guide-ink);font-size:var(--ds-t-m);font-weight:600}.wt-card .wt-go:hover{filter:brightness(1.08)}.wt-go i{font-style:normal}',
    '.wt-two{display:grid;grid-template-columns:1fr 1fr;gap:var(--ds-s2);margin-top:var(--ds-s2)}.wt-card .wt-two button{height:36px;padding:0 8px;border:1px solid var(--bk-ctl-line);border-radius:var(--ds-r1);background:var(--surface);color:inherit;font-size:var(--ds-t-s);font-weight:600;white-space:nowrap}.wt-card .wt-two button:hover{border-color:var(--ds-accent);color:var(--ds-accent)}',
    '.wt-foot{margin:var(--ds-s3) 0 0;font-size:var(--ds-t-xs);opacity:.55;text-align:center}.wt-back{margin:0 0 var(--ds-s3)}',
    '.wt-h{margin:var(--ds-s3) 0 4px;font-size:var(--ds-t-xs);letter-spacing:.08em;text-transform:uppercase;color:var(--ds-guide)}.wt-l{list-style:none;margin:0;padding:0}',
    '.wt-l button{display:flex;width:100%;justify-content:space-between;gap:var(--ds-s3);padding:6px 4px;border:0;border-bottom:1px solid color-mix(in srgb,currentColor 9%,transparent);background:none;color:inherit;font-size:var(--ds-t-s);text-align:left}.wt-l button:hover{background:color-mix(in srgb,var(--ds-accent) 6%,transparent)}',
    '.wt-l b{font-variant-numeric:tabular-nums;white-space:nowrap}.wt-l em{font-style:normal;font-size:var(--ds-t-xs);color:var(--ds-guide)}',
    '.wt-card.wt-free::before{display:none}.wt-card.as-sheet{max-height:62vh;border-top-color:var(--ds-guide)}.wt-card.as-sheet .as-b{padding:var(--ds-s3) var(--ds-s4)}'
  ].join('');
  var st = document.createElement('style');
  st.id = 'bk-walkthrough-css';
  st.textContent = css;
  document.head.appendChild(st);
})();
