/* ON-DEMAND GUIDE (assistant). In Manual Underwriting, turning the header Guide on makes BK Capital read the whole project (bkCompletion, src/241) and direct the user to the next most important
   outstanding input: it opens that input's own page and spotlights the real box, says what is needed and why, and offers the guide's own suggestion (or says what the uploaded document did and did not give).
   It is not a second questionnaire and holds no rules of its own: the boxes are the model's boxes, a value is saved by the page's own handler (or by Use suggestion, an explicit click that writes the value
   the registry suggests), and every status, validation and dependency is the shared completion reading, re-read after each change.
   What it never does: change the project's saved mode (Manual / Guided Autopilot), reset progress, answers, skipped inputs or review findings, or write anything but the answer the user accepted and its
   own bookkeeping (_assist: the inputs skipped for now and the suggestions accepted). The user can go anywhere, go back, pause or turn it off at any time; the strip always says where they are and what is outstanding. */
(function () {
  'use strict';
  if (
    typeof RENDERERS === 'undefined' ||
    typeof window.bkCompletion !== 'function' ||
    typeof window.bkInputsGo !== 'function'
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
  function dealKey() {
    var s =
      safe(function () {
        return bkLoad();
      }, {}) || {};
    return String(s.dealId || s.name || '');
  }
  var SK = function () {
    return 'bk-assist:' + dealKey();
  };
  function stored() {
    try {
      return JSON.parse(sessionStorage.getItem(SK()) || '{}') || {};
    } catch (e) {
      return {};
    }
  }
  function store(o) {
    try {
      sessionStorage.setItem(SK(), JSON.stringify(o));
    } catch (e) {}
  }
  var S = {
    expect: null,
    last: '',
    focus: null,
    seq: 0,
    brief: false,
    briefK: null
  }; /* brief: the card opens on where the deal stands, above its first question, each time the guide is turned on or resumed (owner, 19 Dec 2026) */ /* seq: a newer choice by the person cancels a step the guide had scheduled */
  function cmp() {
    return window.bkCompletion(undefined, S.focus);
  }
  /* the Guide's style: Guided (the reason in a sentence) or Quick (the reason in a few words). A preference of the person, kept in the browser across projects and sessions; it changes wording only: the data, the checks, the review, the conflicts and the walk are the same. */
  var STYLE_KEY = 'bk-guide-style';
  function styleNow() {
    try {
      return localStorage.getItem(STYLE_KEY) === 'quick' ? 'quick' : 'guided';
    } catch (e) {
      return 'guided';
    }
  }
  window.bkGuideStyle = function (v) {
    if (v === 'quick' || v === 'guided') {
      try {
        localStorage.setItem(STYLE_KEY, v);
      } catch (e) {}
      paint(true);
    }
    return styleNow();
  };
  /* Quick keeps every number: a suggestion's note becomes "typical a-b%" only when it states a range; otherwise the note is kept as it is */
  function quickNote(why) {
    var m = /(\d+(?:\.\d+)?)\s*%?\s*(?:to|\u2013|-|and)\s*(\d+(?:\.\d+)?)\s*%/i.exec(String(why || ''));
    return m ? 'typical ' + m[1] + '\u2013' + m[2] + '%' : String(why || '');
  }
  function isOn() {
    return active() && !!stored().on;
  }
  function isPaused() {
    return !!stored().paused;
  }
  function mode() {
    var s =
      safe(function () {
        return bkLoad();
      }, {}) || {};
    return s._guideMode === 'guide' ? 'guide' : 'manual';
  }

  /* ---- bookkeeping in the project (underscore: never counted as an assumption, never part of the fingerprint) */
  function note(fn) {
    var s = safe(function () {
      return bkLoad();
    }, null);
    if (!s) return;
    s._assist = s._assist || {};
    s._assist.skipped = s._assist.skipped || {};
    s._assist.accepted = s._assist.accepted || {};
    fn(s._assist, s);
    safe(function () {
      bkSave(s);
    });
  }

  /* ---- the stage light: one input is lit alone (a solo), a section's outstanding inputs are lit together (a group); the rest of the page is dimmed. Presentation only: the light has no pointer events, never touches the project, and goes out on a change, Esc, a click elsewhere or a new page. */
  var SP = { els: [], raf: 0, sheet: '' };
  /* an input can be on the page but hidden (a tab or group that is not the open one): open what holds it, and only count it as found once it can be seen */
  function reveal(el) {
    if (!el) return false;
    if (el.getClientRects().length) return true;
    try {
      var row = el.closest('tr') || el;
      if (typeof window.bkDuShowFor === 'function') window.bkDuShowFor(row);
      var pane = el.closest('.bk-pt-pane');
      if (pane && pane.classList.contains('bk-pt-hide') && pane.parentElement) {
        var bar = pane.parentElement.querySelector(':scope > .bk-pt-bar'),
          tab = bar && bar.querySelectorAll('.ae-tab')[Number(pane.getAttribute('data-i'))];
        if (tab) tab.click();
      }
      var d = el.closest('details');
      while (d) {
        d.open = true;
        d = d.parentElement && d.parentElement.closest ? d.parentElement.closest('details') : null;
      }
    } catch (e) {}
    return el.getClientRects().length > 0;
  }
  function spotEls(keys) {
    var v = document.getElementById('viewport');
    if (!v) return [];
    var out = [];
    keys.forEach(function (k) {
      var K = k.charAt(0).toUpperCase() + k.slice(1),
        el = v.querySelector(
          '#ae-' + k + ', [data-bk-key="' + k + '"], [onchange*="\'' + k + '\'"], [onchange*="Set' + K + '("]'
        );
      if (el && out.indexOf(el) < 0) out.push(el);
    });
    return out;
  }
  function spotRect() {
    var r = null;
    SP.els.forEach(function (e) {
      var b = e.getBoundingClientRect();
      if (!b.width && !b.height) return;
      r = r
        ? { l: Math.min(r.l, b.left), t: Math.min(r.t, b.top), r: Math.max(r.r, b.right), b: Math.max(r.b, b.bottom) }
        : { l: b.left, t: b.top, r: b.right, b: b.bottom };
    });
    return r;
  }
  function spotDraw() {
    SP.raf = 0;
    var o = document.getElementById('bk-spot');
    if (!o) return;
    var r = spotRect();
    if (!r) {
      spotOff();
      return;
    }
    var pad = SP.els.length > 1 ? 10 : 4;
    o.style.left = r.l - pad + 'px';
    o.style.top = r.t - pad + 'px';
    o.style.width = r.r - r.l + 2 * pad + 'px';
    o.style.height = r.b - r.t + 2 * pad + 'px';
    var d = dimEl();
    if (d) {
      var fb = document.querySelector('.bk-flow'),
        T = fb ? Math.max(0, Math.round(fb.getBoundingClientRect().bottom)) : 0,
        rl = document.querySelector('.rail'),
        L =
          rl && window.innerWidth > 900 && getComputedStyle(rl).display !== 'none'
            ? Math.max(0, Math.round(rl.getBoundingClientRect().right))
            : 0,
        W = window.innerWidth - L,
        H = window.innerHeight - T,
        hx = Math.round(r.l - pad - L),
        hy = Math.round(r.t - pad - T),
        hw = Math.round(r.r - r.l + 2 * pad),
        hh = Math.round(r.b - r.t + 2 * pad);
      d.style.top = T + 'px';
      d.style.left = L + 'px';
      d.style.clipPath =
        'path(evenodd, "M0 0H' + W + 'V' + H + 'H0Z M' + hx + ' ' + hy + 'h' + hw + 'v' + hh + 'h' + -hw + 'Z")';
    }
    placeCard();
  }
  function dimEl() {
    var d = document.getElementById('bk-dim');
    if (!d) {
      d = document.createElement('div');
      d.id = 'bk-dim';
      d.setAttribute('aria-hidden', 'true');
      document.body.appendChild(d);
    }
    return d;
  }
  function spotQueue() {
    if (!SP.raf && SP.els.length) SP.raf = (window.requestAnimationFrame || setTimeout)(spotDraw);
  }
  function spotOff() {
    SPT++;
    SP.els = [];
    var o = document.getElementById('bk-spot');
    if (o) o.remove();
    var dm = document.getElementById('bk-dim');
    if (dm) dm.remove();
    document.documentElement.classList.remove('bk-spot-on', 'bk-spot-arm');
  }
  function spotOn(keys) {
    var els = spotEls(keys).filter(reveal);
    if (!els.length) return false;
    SP.els = els;
    SP.sheet = safe(function () {
      return currentSheet;
    }, '');
    var o = document.getElementById('bk-spot');
    if (!o) {
      o = document.createElement('div');
      o.id = 'bk-spot';
      o.setAttribute('aria-hidden', 'true');
      document.body.appendChild(o);
    }
    o.className = els.length > 1 ? 'grp' : 'solo';
    document.documentElement.classList.add('bk-spot-on');
    try {
      els[0].scrollIntoView({ block: 'center' });
    } catch (e) {}
    spotDraw();
    return true;
  }
  window.bkSpotlight = function (keys) {
    return spotOn([].concat(keys));
  };
  window.bkSpotlightOff = spotOff;
  window.addEventListener('scroll', spotQueue, true);
  window.addEventListener('resize', spotQueue);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') spotOff();
  });
  document.addEventListener(
    'change',
    function (e) {
      if (
        SP.els.some(function (x) {
          return x === e.target || x.contains(e.target);
        })
      )
        setTimeout(spotOff, 150);
    },
    true
  );
  document.addEventListener(
    'pointerdown',
    function (e) {
      if (!SP.els.length) return;
      var t = e.target;
      if (
        SP.els.some(function (x) {
          return x === t || x.contains(t);
        }) ||
        (t.closest && t.closest('.as'))
      )
        return;
      spotOff();
    },
    true
  );
  setInterval(function () {
    if (
      SP.els.length &&
      safe(function () {
        return currentSheet;
      }, '') !== SP.sheet
    )
      spotOff();
    else if (SP.els.length) spotQueue();
  }, 400);
  /* the light comes on as soon as the input is on the page: the page may take a while to draw (a slow device, a long search across pages), so keep trying for about six seconds instead of twice; a newer light, Pause or Turn off cancels it */
  var SPT = 0;
  function spotAfter(keys, delay) {
    var tok = ++SPT,
      n = 0;
    document.documentElement.classList.add('bk-spot-arm');
    setTimeout(
      function tick() {
        if (tok !== SPT || !isOn() || isPaused()) return;
        if (spotOn(keys)) return;
        if (++n < 24) setTimeout(tick, 250);
      },
      Math.min(delay || 450, 450)
    );
  }

  /* ---- actions */
  window.bkAssistOn = function () {
    if (!active()) return;
    var o = stored();
    o.on = true;
    o.paused = false;
    store(o);
    S.brief = true;
    S.briefK = null;
    window.bkAssistNext(true);
    paintToggle();
    paint(true);
  };
  window.bkAssistOff = function () {
    var o = stored();
    o.on = false;
    o.paused = false;
    store(o);
    S.expect = null;
    S.focus = null;
    spotOff();
    paintToggle();
    paint(true);
  };
  window.bkAssistPause = function () {
    var o = stored();
    o.paused = true;
    store(o);
    spotOff();
    paint(true);
  };
  window.bkAssistResume = function () {
    var o = stored();
    o.paused = false;
    store(o);
    S.brief = true;
    S.briefK = null;
    paint(true);
    var c = cmp(),
      n = c.next;
    if (n) {
      CS = { k: null, phase: 'ask', val: '', init: '', rev: null, details: false };
      spotAfter([n.k], 100);
      setTimeout(function () {
        paint(true);
      }, 250);
    }
  };
  window.bkAssistNext = function (auto) {
    S.focus = null;
    var c = window.bkCompletion(),
      n = c.next;
    if (!n) {
      S.expect = null;
      paint(true);
      return;
    }
    S.expect = n.k;
    spotOff();
    window.bkInputsGo(n.k);
    spotAfter([n.k]);
    setTimeout(function () {
      paint(true);
    }, 350);
  };
  window.bkAssistSkip = function (k) {
    S.seq++;
    S.focus = null;
    note(function (a) {
      a.skipped[k] = true;
    });
    window.bkAssistNext();
  };
  window.bkAssistUnskip = function (k) {
    note(function (a) {
      delete a.skipped[k];
    });
    paint(true);
  };
  window.bkAssistUse = function (k) {
    var c = window.bkCompletion();
    if (!c.next || c.next.k !== k || !c.next.suggest) return;
    var v = c.next.suggest.value;
    note(function (a, s) {
      s[k] = v;
      a.accepted[k] = { v: v, at: new Date().toISOString().slice(0, 10), from: c.next.suggest.from };
    });
    /* accepting a suggestion is the user's confirmation: where the model keeps a default unconfirmed until then (the after-tax rates, the loan terms), it is confirmed through its own mechanism */
    if (window.BK_TAX_RATES && window.BK_TAX_RATES[k] && typeof window.bkTaxRateConfirm === 'function')
      safe(function () {
        window.bkTaxRateConfirm(k);
      });
    else if (
      typeof window.bkModelDefaultStatus === 'function' &&
      window.bkModelDefaultStatus(k) &&
      typeof window.bkModelDefaultConfirm === 'function'
    )
      safe(function () {
        window.bkModelDefaultConfirm(k);
      });
    window.bkAssistNext();
  };
  window.bkAssistFocus = function (k) {
    if (!k) return;
    S.seq++;
    S.focus = k;
    S.expect = k;
    CS = { k: null, phase: 'ask', val: '', init: '', rev: null, details: false };
    spotOff();
    window.bkInputsGo(k);
    spotAfter([k]);
    setTimeout(function () {
      paint(true);
    }, 350);
  };
  window.bkAssistGo = function (k, sheet) {
    if (k) window.bkAssistFocus(k);
    else if (sheet && typeof showSheet === 'function') showSheet(sheet);
  };
  window.bkAssistSection = function (id) {
    S.seq++;
    var c = window.bkCompletion(),
      sec = c.sections.filter(function (x) {
        return x.id === id;
      })[0];
    if (!sec) return;
    var m = sec.missing[0];
    if (m) {
      S.focus = m.k;
      S.expect = m.k;
      CS = { k: null, phase: 'ask', val: '', init: '', rev: null, details: false };
      spotOff();
      window.bkInputsGo(m.k);
      spotAfter(
        sec.missing.map(function (x) {
          return x.k;
        }),
        600
      );
      setTimeout(function () {
        paint(true);
      }, 650);
    } else if (sec.sheet && typeof showSheet === 'function') showSheet(sec.sheet);
  };
  window.bkAssistActive = isOn;
  window.bkAssistReview = function (k, val) {
    return reviewValue(k, String(val));
  }; /* the scratch-copy review of one entry (nothing is saved): used by the card and by the tests */

  /* ---- after an import (OM, T-12): with Guide on in a Manual project, the user lands on the first outstanding input, lit, not on the step-by-step Guide pages. The step-by-step flow stays for a Guided Autopilot project, or when "Guide me step by step" was ticked before choosing the document. */
  var gai = window.bkGuideAfterImport;
  if (typeof gai === 'function')
    window.bkGuideAfterImport = function (label) {
      var asked = !!window.__bkGuideNext,
        pref = '0';
      try {
        pref = localStorage.getItem('bkcapital.guide.on');
      } catch (e) {}
      if (asked || mode() !== 'manual' || !(pref === '1' || isOn())) return gai.apply(this, arguments);
      try {
        localStorage.setItem('bkcapital.guide.on', '0');
      } catch (e) {} /* the header Guide switch in a Manual project is this assistant, not the step-by-step pages */
      var r = gai.apply(this, arguments);
      setTimeout(function () {
        var o = stored();
        o.on = true;
        o.paused = false;
        store(o);
        window.bkAssistNext(true);
        paintToggle();
        paint(true);
      }, 450);
      return r;
    };

  /* ---- the header toggle: in a Manual project it is this assistant; in a Guided Autopilot project it is the autopilot's own pause / resume (the saved mode never changes) */
  var tg = window.bkGuideToggle;
  window.bkGuideToggle = function () {
    if (active() && mode() === 'manual') {
      if (isOn()) window.bkAssistOff();
      else window.bkAssistOn();
      return;
    }
    return typeof tg === 'function' ? tg.apply(this, arguments) : undefined;
  };
  function paintToggle() {
    var b = document.getElementById('pl-guide-toggle');
    if (b && active() && mode() === 'manual')
      b.className = isOn() || document.documentElement.classList.contains('bk-guide') ? 'on' : '';
  } /* the step-by-step Guide on screen counts as on, whatever the card's state */

  /* ---- the strip */
  var ST = { completed: '✓', started: '◐', review: '!', notstarted: '○', optional: '·', na: '–' };
  function chips(c) {
    return c.sections
      .map(function (x) {
        return (
          '<button type="button" class="as-sec ' +
          x.status +
          '" onclick="bkAssistSection(\'' +
          esc(x.id) +
          '\')" title="' +
          esc(x.label + (x.total ? ': ' + x.entered + ' of ' + x.total + ' entered' : '')) +
          '"><i>' +
          ST[x.status] +
          '</i>' +
          esc(x.title) +
          '</button>'
        );
      })
      .join('');
  }
  function item(label, btn) {
    return '<li><span>' + esc(label) + '</span>' + btn + '</li>';
  }
  function goBtn(k, sheet) {
    return (
      '<button type="button" class="as-go" onclick="bkAssistGo(' +
      (k ? "'" + esc(k) + "'" : 'null') +
      ',' +
      (sheet ? "'" + esc(sheet) + "'" : 'null') +
      ')">Go</button>'
    );
  }
  function detail(c) {
    var h = '';
    var sk = c.skipped.length
      ? '<h5>Skipped for now (' +
        c.skipped.length +
        ')</h5><ul>' +
        c.skipped
          .map(function (k) {
            var r = c.missing.filter(function (m) {
              return m.k === k;
            })[0];
            return item(
              r ? r.label : k,
              '<button type="button" class="as-go" onclick="bkAssistUnskip(\'' + esc(k) + '\')">Ask again</button>'
            );
          })
          .join('') +
        '</ul>'
      : '';
    h +=
      '<h5>Missing inputs (' +
      c.missing.length +
      ')</h5>' +
      (c.missing.length
        ? '<ul>' +
          c.missing
            .slice(0, 8)
            .map(function (m) {
              return item(m.label + ' · ' + m.step, goBtn(m.k));
            })
            .join('') +
          (c.missing.length > 8 ? '<li class="more">and ' + (c.missing.length - 8) + ' more</li>' : '') +
          '</ul>'
        : '<p>None.</p>');
    h +=
      '<h5>Invalid or inconsistent (' +
      c.invalid.length +
      ')</h5>' +
      (c.invalid.length
        ? '<ul>' +
          c.invalid
            .slice(0, 5)
            .map(function (m) {
              return item(m.message, goBtn(m.fields[0], m.sheet));
            })
            .join('') +
          '</ul>'
        : '<p>None.</p>');
    h +=
      '<h5>Defaults to confirm (' +
      c.confirmations.length +
      ')</h5>' +
      (c.confirmations.length
        ? '<ul>' +
          c.confirmations
            .slice(0, 6)
            .map(function (m) {
              return item(m.label + (m.note ? ' · ' + m.note : ''), goBtn(m.k));
            })
            .join('') +
          (c.confirmations.length > 6 ? '<li class="more">and ' + (c.confirmations.length - 6) + ' more</li>' : '') +
          '</ul>'
        : '<p>None.</p>');
    h +=
      '<h5>Review findings (' +
      c.findings.length +
      ')</h5>' +
      (c.findings.length
        ? '<ul>' +
          c.findings
            .slice(0, 6)
            .map(function (f) {
              return item(f.title, goBtn(f.field || (f.fieldsOf && f.fieldsOf[0]), f.sheet));
            })
            .join('') +
          (c.findings.length > 6 ? '<li class="more">and ' + (c.findings.length - 6) + ' more</li>' : '') +
          '</ul>'
        : '<p>None.</p>');
    return h + sk;
  }

  /* ---- the card: the Guide sits beside the input it is asking about (a bottom sheet on a phone). One obvious action; Next and Skip are quiet links; the rest is behind the menu. Nothing is saved until a value is confirmed. */
  var CS = { k: null, phase: 'ask', val: '', init: '', rev: null, details: false };
  function fieldOf(k) {
    return safe(function () {
      return window.BKReg.field(k);
    }, null);
  }
  function realEl(k) {
    var v = document.getElementById('viewport');
    return v
      ? safe(function () {
          var K = k.charAt(0).toUpperCase() + k.slice(1),
            e = v.querySelector(
              '#ae-' + k + ', [data-bk-key="' + k + '"], [onchange*="\'' + k + '\'"], [onchange*="Set' + K + '("]'
            );
          if (e && !/^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName))
            e = e.querySelector('input:not([type=hidden]),select,textarea,[contenteditable="true"]') || e;
          return e;
        }, null)
      : null;
  }
  function kindOf(k) {
    var f = fieldOf(k),
      el = realEl(k);
    if (f && f.kind === 'bool') return 'bool';
    if (el && el.tagName === 'SELECT') return 'choice';
    return (f && f.kind) || 'num';
  }
  function fmtM(v) {
    v = Number(v);
    if (!isFinite(v)) return '—';
    var a = Math.abs(v),
      sg = v < 0 ? '-' : '';
    return a >= 1e6
      ? sg + '$' + (a / 1e6).toFixed(a >= 1e7 ? 1 : 2).replace(/\.?0+$/, '') + 'M'
      : a >= 1e3
        ? sg + '$' + Math.round(a / 1e3) + 'K'
        : sg + '$' + Math.round(a);
  }
  function showVal(k, v) {
    var kd = kindOf(k);
    if (v == null || v === '') return '';
    if (kd === 'pct') return (Number(v) * 100).toFixed(2);
    if (kd === 'money' || kd === 'int') return String(Math.round(Number(v)));
    return String(v);
  }
  function dispVal(k, txt) {
    var kd = kindOf(k);
    if (txt === '' || txt == null) return '';
    if (kd === 'choice' || kd === 'bool') {
      var o = optionsOf(k).filter(function (x) {
        return String(x.v) === String(txt);
      })[0];
      return o ? o.t : String(txt);
    }
    if (kd === 'pct') return Number(txt).toFixed(2) + '%';
    if (kd === 'money') return '$' + Number(txt).toLocaleString('en-US', { maximumFractionDigits: 2 });
    return String(txt);
  }
  function parseVal(k, txt) {
    var kd = kindOf(k);
    if (kd === 'bool') return txt === true || String(txt) === 'true';
    var t = String(txt == null ? '' : txt).replace(/[$,%\s]/g, '');
    if (kd === 'choice' || kd === 'text' || kd === 'date') return String(txt == null ? '' : txt).trim();
    if (t === '' || !isFinite(Number(t))) return null;
    return kd === 'pct' ? Number(t) / 100 : kd === 'int' ? Math.round(Number(t)) : Number(t);
  }
  function unitOf(k) {
    var kd = kindOf(k);
    return kd === 'pct' ? '%' : kd === 'money' ? '$' : '';
  }
  function optionsOf(k) {
    var el = realEl(k);
    return el && el.tagName === 'SELECT'
      ? [].map.call(el.options, function (o) {
          return { v: o.value, t: o.text };
        })
      : [];
  }
  function curTxt(k) {
    var el = realEl(k);
    if (!el) return '';
    if ('value' in el) return String(el.value || '');
    if (el.isContentEditable) return String(el.textContent || '').replace(/[$,%\s]/g, '');
    return '';
  }
  /* the card's starting value: the guide's suggestion for an empty box, else what is there now (a model default, or a figure read from a document) */
  function initOf(n) {
    var cur = curTxt(n.k),
      blank = cur === '' || cur === '-' || (/^0(\.0+)?$/.test(cur) && n.kind === 'missing');
    if (n.suggest && (blank || !cur)) return { txt: showVal(n.k, n.suggest.value), from: 'suggest' };
    return { txt: cur, from: cur ? 'current' : 'none' };
  }
  function rangeOf(n) {
    var m = /\((\d+(?:\.\d+)?)% to (\d+(?:\.\d+)?)%[);]/.exec(String(n.why || ''));
    return m ? { lo: Number(m[1]), hi: Number(m[2]) } : null;
  }
  /* ---- the review: on a scratch copy of the project, so nothing is saved. A conflict that involves this input, or that this value newly causes, blocks confirming. */
  function snap() {
    var inv =
        safe(function () {
          return window.bkCompletion().invalid;
        }, []) || [],
      d =
        safe(function () {
          return bkDebt();
        }, {}) || {},
      m =
        safe(function () {
          return bkMonthlyReturns();
        }, {}) || {};
    return {
      inv: inv,
      loan: Number(d.loan),
      equity: Number(d.equity),
      dscr: Number(d.dscr),
      irr: Number(m.irr),
      pmt: Number(d.pmt),
      binding: String(d.binding || ''),
      rate: Number((bkLoad() || {}).acqRate),
      amort: Number((bkLoad() || {}).acqAmort)
    };
  }
  function dsOf(x) {
    if (!(x.rate > 0) || !(x.amort > 0))
      return (
        'Debt service and lender DSCR appear once the ' +
        (!(x.rate > 0) ? 'interest rate' : 'amortization') +
        ' is entered.'
      );
    return isFinite(x.pmt) && x.pmt > 0
      ? 'Debt service <b>' +
          fmtM(x.pmt) +
          '/mo</b> · <b>' +
          fmtM(x.pmt * 12) +
          '/yr</b>' +
          (isFinite(x.dscr) ? ' · Lender DSCR <b>' + x.dscr.toFixed(2) + 'x</b>' : '')
      : '';
  }
  function debtSnap(k, txt) {
    var v = parseVal(k, txt);
    if (v === null) return null;
    return safe(function () {
      return window.bkReadScratch(function () {
        var s = bkLoad();
        s[k] = v;
        bkSave(s);
        var d = bkDebt();
        return {
          loan: Number(d.loan),
          pmt: Number(d.pmt),
          dscr: Number(d.dscr),
          binding: String(d.binding || ''),
          rate: Number(s.acqRate),
          amort: Number(s.acqAmort)
        };
      });
    }, null);
  }
  function dsLine(k, txt) {
    var x = debtSnap(k, txt);
    if (!x) return '';
    var l = dsOf(x);
    return l
      ? 'At ' +
          (dispVal(k, txt) || txt) +
          ': loan <b>' +
          fmtM(x.loan) +
          '</b> · ' +
          l.replace(/^Debt service/, 'debt service')
      : '';
  }
  var DEBTIN = {
    acqLTV: 1,
    acqLTC: 1,
    acqRate: 1,
    acqAmort: 1,
    acqMinDSCR: 1,
    acqDSCR: 1,
    acqOrigFee: 1,
    acqIO: 1,
    minDSCR: 1,
    lenderDSCR: 1,
    minDebtYield: 1
  };
  function isDebtIn(n) {
    return n && ((n.section === 'debt' && kindOf(n.k) !== 'choice') || DEBTIN[n.k]) && kindOf(n.k) !== 'choice';
  }
  function reviewValue(k, val) {
    var kd = kindOf(k),
      v = parseVal(k, val),
      out = { v: v, txt: val, blocked: false, problems: [], range: null, impact: null };
    if (kd !== 'choice' && kd !== 'bool' && kd !== 'text' && kd !== 'date') {
      if (v === null) {
        out.blocked = true;
        out.problems.push({ what: 'There is no number to check.', why: 'Enter a figure in the box.', fix: [] });
        return out;
      }
      if (kd === 'pct' && (v < 0 || v > 1)) {
        out.blocked = true;
        out.problems.push({
          what: 'A percentage has to be between 0% and 100%.',
          why: 'The model reads this box as a share, so a value outside that range cannot be right.',
          fix: []
        });
        return out;
      }
      if ((kd === 'money' || kd === 'int') && v < 0) {
        out.blocked = true;
        out.problems.push({
          what: 'This cannot be negative.',
          why: 'An amount below zero would reverse what the input means.',
          fix: []
        });
        return out;
      }
    }
    var r = safe(function () {
      return window.bkReadScratch(function () {
        var b = snap(),
          s = bkLoad();
        s[k] = v;
        bkSave(s);
        var a = snap();
        return { b: b, a: a };
      });
    }, null);
    if (!r) return out;
    out.after = r.a;
    out.before = r.b;
    var ids = {};
    r.b.inv.forEach(function (x) {
      ids[x.id] = 1;
    });
    r.a.inv.forEach(function (x) {
      if ((x.fields || []).indexOf(k) >= 0 || !ids[x.id])
        out.problems.push({
          what: x.message,
          why: x.why,
          fix: (x.fields || []).filter(function (f) {
            return f !== k;
          }),
          sheet: x.sheet
        });
    });
    out.blocked = out.problems.length > 0;
    var n = cmp().next,
      rg = n && n.k === k ? rangeOf(n) : null;
    if (rg && kd === 'pct') {
      var pv = v * 100;
      out.range = { lo: rg.lo, hi: rg.hi, within: pv >= rg.lo && pv <= rg.hi };
    }
    /* the impact is shown only when it moves something that matters */
    var A = r.a,
      B = r.b,
      rel = function (x, y) {
        return isFinite(x) && isFinite(y) && Math.abs(x - y) > Math.max(1, Math.abs(y) * 0.01);
      };
    var rows = [];
    if (rel(A.loan, B.loan)) rows.push(['Loan', fmtM(B.loan), fmtM(A.loan)]);
    if (rel(A.equity, B.equity)) rows.push(['Equity required', fmtM(B.equity), fmtM(A.equity)]);
    if (isFinite(A.irr) && isFinite(B.irr) && Math.abs(A.irr - B.irr) >= 0.001)
      rows.push(['Levered IRR', (B.irr * 100).toFixed(2) + '%', (A.irr * 100).toFixed(2) + '%']);
    if (isFinite(A.dscr) && isFinite(B.dscr) && Math.abs(A.dscr - B.dscr) >= 0.02)
      rows.push(['Lender DSCR', B.dscr.toFixed(2) + 'x', A.dscr.toFixed(2) + 'x']);
    if (rows.length) {
      var s1 = '';
      if (rel(A.loan, B.loan) && rel(A.equity, B.equity))
        s1 =
          (A.loan > B.loan ? 'Raises' : 'Lowers') +
          ' the loan from <b>' +
          fmtM(B.loan) +
          '</b> to <b>' +
          fmtM(A.loan) +
          '</b> and ' +
          (A.equity < B.equity ? 'lowers' : 'raises') +
          ' the equity you need by <b>' +
          fmtM(Math.abs(A.equity - B.equity)) +
          '</b>.';
      else
        s1 =
          'Moves the ' +
          rows[0][0].toLowerCase().replace('lender dscr', 'lender DSCR').replace('levered irr', 'levered IRR') +
          ' from <b>' +
          rows[0][1] +
          '</b> to <b>' +
          rows[0][2] +
          '</b>.';
      out.impact = { line: s1, rows: rows };
    }
    if (!out.impact && /^(acqLTV|acqLTC)$/.test(k) && !(Math.abs(A.loan - B.loan) > 1) && /DSCR|Yield/i.test(A.binding))
      out.note =
        'This isn\u2019t what limits the loan on this deal right now: it is held down by the lender ' +
        (/DSCR/i.test(A.binding) ? 'DSCR' : 'debt yield') +
        ' test, so changing it moves nothing yet.';
    out.ds = isDebtIn({ k: k, section: 'debt' }) ? dsOf(A) : '';
    return out;
  }
  function labelOf(k) {
    var f = fieldOf(k);
    return (f && f.label) || k;
  }
  /* ---- applying a value: through the page's own box where there is one (so its handler, undo and recalculation all run), else straight into the project */
  function applyValue(k, v, txt) {
    var el = realEl(k);
    if (el && !('value' in el) && el.isContentEditable) {
      var tr = el.closest('tr'),
        fm = tr && tr.getAttribute('data-bk-fmt');
      el.focus();
      el.textContent = fm === 'pct' ? String(txt) + '%' : String(txt);
      el.blur();
      return true;
    }
    if (el && 'value' in el) {
      el.focus && el.focus();
      el.value = el.tagName === 'SELECT' ? String(txt) : kindOf(k) === 'pct' ? String(Number(txt)) : String(txt);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }
    note(function (a, s) {
      s[k] = v;
    });
    return true;
  }
  function confirmIt(k) {
    if (window.BK_TAX_RATES && window.BK_TAX_RATES[k] && typeof window.bkTaxRateConfirm === 'function')
      safe(function () {
        window.bkTaxRateConfirm(k);
      });
    else if (
      typeof window.bkModelDefaultStatus === 'function' &&
      window.bkModelDefaultStatus(k) &&
      typeof window.bkModelDefaultConfirm === 'function'
    )
      safe(function () {
        window.bkModelDefaultConfirm(k);
      });
  }
  /* the closing line says only what is true: what is entered, and what is still open (skipped, or a model default nobody has confirmed) */
  function doneText(c) {
    var conf = (c.confirmations || []).length,
      sk = c.skipped.length,
      miss = (c.missing || []).length,
      out = miss
        ? miss + ' required input' + (miss === 1 ? ' is' : 's are') + ' still blank'
        : 'Every required input is entered';
    var open = [];
    if (sk) open.push(sk + ' skipped for now');
    if (conf) open.push(conf + ' model default' + (conf === 1 ? '' : 's') + ' not yet confirmed');
    return (
      out +
      (open.length ? '; ' + open.join(' and ') + ' (see the list under \u22ef).' : ' and every default is confirmed.')
    );
  }
  function commit(n, txt, from) {
    var k = n.k,
      v = parseVal(k, txt);
    S.expect = null;
    S.focus = null;
    spotOff();
    applyValue(k, v, txt);
    confirmIt(k);
    note(function (a) {
      a.accepted[k] = { v: v, at: new Date().toISOString().slice(0, 10), from: from };
      if (a.later) delete a.later[k];
    });
    CS = { k: null, phase: 'ask', val: '', init: '', rev: null, details: false };
    var my = ++S.seq;
    setTimeout(function () {
      if (S.seq === my) window.bkAssistNext();
    }, 350);
  }
  window.bkAssistPrimary = function () {
    var c = cmp(),
      n = c.next;
    if (!n) return;
    var inp = document.getElementById('as-in'),
      txt = inp ? inp.value : CS.val,
      changed = String(txt) !== String(CS.init);
    if (CS.phase === 'review') {
      if (CS.rev && !CS.rev.blocked) commit(n, CS.rev.txt, 'entered');
      return;
    }
    var r = reviewValue(n.k, txt);
    CS.val = txt;
    CS.rev = r;
    if (r.blocked || changed) {
      CS.phase = 'review';
      paint(true);
      return;
    }
    commit(n, txt, n.suggest ? 'suggestion' : 'confirmed');
  };
  window.bkAssistEdit = function () {
    CS.phase = 'ask';
    CS.rev = null;
    paint(true);
  };
  window.bkAssistReset = function () {
    CS.val = CS.init;
    CS.phase = 'ask';
    CS.rev = null;
    paint(true);
  };
  window.bkAssistLater = function (k) {
    S.seq++;
    S.focus = null;
    note(function (a) {
      a.later = a.later || {};
      a.later[k] = Date.now();
    });
    /* put off: asked again once everything else has been, the longest-deferred first */ CS = {
      k: null,
      phase: 'ask',
      val: '',
      init: '',
      rev: null,
      details: false
    };
    window.bkAssistNext();
  };
  window.bkAssistDetails = function () {
    CS.details = !CS.details;
    paint(true);
  };
  window.bkAssistFix = function (k, sheet) {
    if (k) return window.bkAssistFocus(k);
    spotOff();
    CS = { k: null, phase: 'ask', val: '', init: '', rev: null, details: false };
    if (sheet) showSheet(sheet);
  };
  window.bkAssistLive = function () {
    var inp = document.getElementById('as-in'),
      b = document.getElementById('as-pri');
    if (!inp || !b) return;
    CS.val = inp.value;
    var ch = String(inp.value) !== String(CS.init),
      n = cmp().next;
    if (!n) return;
    var shown = dispVal(n.k, inp.value) || inp.value;
    b.textContent = !inp.value
      ? 'Enter a value'
      : ch
        ? 'Review ' + shown
        : (CS.from === 'suggest' ? 'Use ' : 'Confirm ') + shown;
    b.disabled = !inp.value;
    var rs = document.getElementById('as-reset');
    if (rs) rs.hidden = !ch;
    var dsEl = document.getElementById('as-ds');
    if (dsEl) {
      clearTimeout(CS.dt);
      CS.dt = setTimeout(function () {
        var e2 = document.getElementById('as-ds'),
          i2 = document.getElementById('as-in');
        if (e2 && i2) e2.innerHTML = dsLine(n.k, i2.value);
      }, 250);
    }
  };
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target && e.target.id === 'as-in') {
      e.preventDefault();
      window.bkAssistPrimary();
    }
  });
  function menuHtml(c) {
    var cur = safe(function () {
        return currentSheet;
      }, ''),
      here = c.sections.filter(function (x) {
        return x.sheet === cur;
      }),
      outstanding = here.reduce(function (t, x) {
        return t + x.missing.length;
      }, 0);
    var where =
      'You are on <b>' +
      esc(cur) +
      '</b>' +
      (here.length
        ? ' (' +
          here
            .map(function (x) {
              return esc(x.title);
            })
            .join(', ') +
          ')' +
          (outstanding ? ': ' + outstanding + ' outstanding here' : ': nothing outstanding here')
        : '') +
      '.';
    var sty = styleNow(),
      swt =
        '<div class="as-sty"><span class="as-sty-l">Guide style</span><span class="as-seg" role="group" aria-label="Guide style"><button type="button" aria-pressed="' +
        (sty === 'guided') +
        '" onclick="bkGuideStyle(\'guided\')">Guided</button><button type="button" aria-pressed="' +
        (sty === 'quick') +
        '" onclick="bkGuideStyle(\'quick\')">Quick</button></span><p>Guided explains why each input matters. Quick keeps it short. Checks, conflicts and numbers are identical.</p></div>';
    return (
      '<details class="as-det"><summary title="More options" aria-label="More options">⋯</summary><div class="as-pop">' +
      swt +
      '<p class="as-where">' +
      where +
      '</p><p class="as-prog">' +
      c.progress.entered +
      ' of ' +
      c.progress.total +
      ' inputs · ' +
      c.counts.completed +
      ' of ' +
      c.sections.filter(function (x) {
        return x.status !== 'na';
      }).length +
      ' sections complete</p><div class="as-chips">' +
      chips(c) +
      '</div>' +
      detail(c) +
      '<span class="as-btns"><button type="button" onclick="bkAssistPause()">Pause the guide</button><button type="button" onclick="bkAssistOff()">Turn off</button></span></div></details>'
    );
  }
  /* WHERE THE DEAL STANDS: inputs entered, sections complete, the headline figures (the Deal Snapshot's own, bkHeadline in src/124) once the model
     can calculate, and what is open. Read only; shown above the first question after the guide is turned on or resumed, gone once that question is passed. */
  function briefHtml(c) {
    var pr = c.progress || {},
      h = safe(function () {
        return c.can && typeof window.bkHeadline === 'function' ? window.bkHeadline() : null;
      }, null),
      pc = function (v) {
        v = Number(v);
        return isFinite(v) ? (v * 100).toFixed(2) + '%' : '—';
      },
      xx = function (v) {
        v = Number(v);
        return isFinite(v) && v > 0 ? v.toFixed(2) + 'x' : '—';
      };
    var fig = h
      ? '<table class="as-bf"><tr><td>Levered IRR</td><td>' +
        pc(h.levIRR) +
        '</td><td>Multiple</td><td>' +
        xx(h.levMOIC) +
        '</td></tr><tr><td>DSCR</td><td>' +
        xx(h.dscr) +
        '</td><td>Loan</td><td>' +
        fmtM(h.loan) +
        '</td></tr><tr><td>Equity</td><td>' +
        fmtM(h.tce) +
        '</td><td>NOI</td><td>' +
        fmtM(h.noi) +
        '</td></tr></table>'
      : '<p class="as-bn">Returns appear once the inputs the model needs are in.</p>';
    var open = [],
      nI = (c.invalid || []).length,
      nC = (c.confirmations || []).length,
      nW = (c.warnings || []).length;
    if (nI) open.push(nI + (nI === 1 ? ' conflict' : ' conflicts'));
    if (nW) open.push(nW + (nW === 1 ? ' warning' : ' warnings'));
    if (nC) open.push(nC + ' to confirm');
    var by = { completed: [], started: [], review: [], notstarted: [] };
    (c.sections || []).forEach(function (x) {
      if (by[x.status]) by[x.status].push(x.title);
    });
    /* one line: the sections still to finish (complete ones are counted in the progress line above) */
    var rest = by.started.concat(by.review, by.notstarted),
      st = rest.length ? '<b>Still to finish:</b> ' + esc(rest.join(' · ')) : '';
    return (
      '<div class="as-brief"><div class="as-bh">Where the deal stands</div><div class="as-bp"><span>' +
      (pr.entered || 0) +
      ' of ' +
      (pr.total || 0) +
      ' inputs · ' +
      (pr.sectionsDone || 0) +
      ' of ' +
      (pr.sections || 0) +
      ' sections complete</span><i><i style="width:' +
      Math.max(0, Math.min(100, pr.pct || 0)) +
      '%"></i></i></div>' +
      fig +
      (st ? '<p class="as-bs">' + st + '</p>' : '') +
      '<p class="as-bo">' +
      (open.length ? 'Open: ' + esc(open.join(' · ')) : 'Nothing open: no conflicts or warnings.') +
      '</p>' +
      (c.next ? '<div class="as-bnx">Next input</div>' : '') +
      '</div>'
    );
  }
  function cardHtml(c) {
    var n = c.next,
      head,
      body;
    /* the summary stays until the first question it opened on is passed */
    if (S.brief) {
      if (S.briefK === null) S.briefK = n ? n.k : '';
      else if ((n ? n.k : '') !== S.briefK || CS.phase === 'review') S.brief = false;
    }
    var bf = S.brief ? briefHtml(c) : '';
    if (!n) {
      head = '<span class="as-cap">GUIDE</span>';
      body =
        '<div class="as-b"><h3 class="as-t"><b>Nothing outstanding</b></h3><p class="as-reason">' +
        doneText(c) +
        '</p></div>';
      return (
        '<div class="as-hd">' +
        head +
        menuHtml(c) +
        '<button type="button" class="as-x" title="Pause the guide" aria-label="Pause the guide" onclick="bkAssistPause()">✕</button></div>' +
        bf +
        body
      );
    }
    if (CS.k !== n.k) {
      var ini = initOf(n);
      CS = { k: n.k, phase: 'ask', val: ini.txt, init: ini.txt, from: ini.from, rev: null, details: false };
    }
    var pos = n.position ? ' · ' + n.position.index + ' of ' + n.position.total : '';
    head = '<span class="as-cap">GUIDE · ' + esc(n.sectionTitle || '') + pos + '</span>';
    var bar =
      '<div class="as-hd">' +
      head +
      menuHtml(c) +
      '<button type="button" class="as-x" title="Pause the guide" aria-label="Pause the guide" onclick="bkAssistPause()">✕</button></div>' +
      bf;
    var kd = kindOf(n.k),
      unit = unitOf(n.k),
      sg = n.suggest,
      doc = n.document;
    if (CS.phase === 'review' && CS.rev) {
      var r = CS.rev,
        shown = dispVal(n.k, r.txt) || r.txt,
        h = '<div class="as-b"><h3 class="as-t"><b>' + esc(n.label) + '</b> · ' + esc(shown) + '</h3>';
      if (r.blocked) {
        var pr = r.problems[0];
        h +=
          '<div class="as-bad"><b>' +
          (/^This conflicts|conflict/i.test(pr.what)
            ? 'This conflicts with another input.'
            : 'This can’t be used yet.') +
          '</b><p>' +
          esc(pr.what) +
          '</p>' +
          (pr.why ? '<p class="as-why2">' + esc(pr.why) + '</p>' : '') +
          '<div class="as-fix"><button type="button" class="as-lk" onclick="bkAssistEdit()">Change this value</button>' +
          (pr.fix || [])
            .slice(0, 2)
            .map(function (f) {
              return (
                '<button type="button" class="as-lk" onclick="bkAssistFix(\'' +
                esc(f) +
                '\')">Review ' +
                esc(labelOf(f)) +
                '</button>'
              );
            })
            .join('') +
          '</div></div><button type="button" class="as-pri" disabled>Resolve to continue</button><div class="as-lks"><button type="button" class="as-lk" onclick="bkAssistEdit()">Edit</button></div></div>';
        return bar + h;
      }
      h += r.range
        ? '<div class="as-st ' +
          (r.range.within ? 'ok' : 'warn') +
          '">' +
          (r.range.within
            ? '✓ Within the typical range (' + r.range.lo + '%–' + r.range.hi + '%)'
            : 'Outside the typical range (' + r.range.lo + '%–' + r.range.hi + '%). You can still confirm it.') +
          '</div>'
        : '<div class="as-st ok">✓ No conflicts with the rest of the deal</div>';
      if (r.note) h += '<p class="as-imp">' + esc(r.note) + '</p>';
      if (r.ds) h += '<p class="as-ds">' + r.ds + '</p>';
      if (r.impact) {
        h +=
          '<p class="as-imp">' +
          r.impact.line +
          '</p><div class="as-lks as-lks1"><button type="button" class="as-lk" onclick="bkAssistDetails()">' +
          (CS.details ? 'Hide details ▴' : 'Show details ▾') +
          '</button></div>';
        if (CS.details)
          h +=
            '<table class="as-dt"><tr><th></th><th>Before</th><th>After</th></tr>' +
            r.impact.rows
              .map(function (x) {
                return '<tr><td>' + esc(x[0]) + '</td><td>' + esc(x[1]) + '</td><td>' + esc(x[2]) + '</td></tr>';
              })
              .join('') +
            '</table>';
      }
      return (
        bar +
        h +
        '<button type="button" class="as-pri" id="as-pri" onclick="bkAssistPrimary()">Confirm ' +
        esc(shown) +
        '</button><div class="as-lks"><button type="button" class="as-lk" onclick="bkAssistEdit()">Edit</button></div></div>'
      );
    }
    var qk = styleNow() === 'quick',
      cap =
        sg && CS.from === 'suggest'
          ? 'Suggested · ' + (qk ? quickNote(sg.why) : sg.why || '')
          : doc && CS.from === 'current'
            ? 'From your document · ' + doc.note
            : CS.from === 'current'
              ? 'Model default · not yet confirmed'
              : n.help || '',
      changed = String(CS.val) !== String(CS.init);
    shown = dispVal(n.k, CS.val) || CS.val;
    var ctl;
    if (kd === 'choice' || kd === 'bool') {
      var opts = optionsOf(n.k);
      ctl =
        '<select id="as-in" class="as-in" oninput="bkAssistLive()" onchange="bkAssistLive()">' +
        opts
          .map(function (o) {
            return (
              '<option value="' +
              esc(o.v) +
              '"' +
              (String(o.v) === String(CS.val) ? ' selected' : '') +
              '>' +
              esc(o.t) +
              '</option>'
            );
          })
          .join('') +
        '</select>';
    } else
      ctl =
        (unit === '$' ? '<span class="as-u">$</span>' : '') +
        '<input id="as-in" class="as-in" type="text" inputmode="decimal" autocomplete="off" value="' +
        esc(CS.val) +
        '" oninput="bkAssistLive()" aria-label="' +
        esc(n.label) +
        '">' +
        (unit === '%' ? '<span class="as-u">%</span>' : '');
    var dsl = isDebtIn(n) && CS.val ? dsLine(n.k, CS.val) : '';
    var lab = !CS.val
      ? 'Enter a value'
      : changed
        ? 'Review ' + shown
        : (CS.from === 'suggest' ? 'Use ' : 'Confirm ') + shown;
    return (
      bar +
      '<div class="as-b"><h3 class="as-t"><b>' +
      esc(n.label) +
      '</b></h3>' +
      ((qk ? n.shortReason || n.reason : n.reason)
        ? '<p class="as-reason">' + esc(qk ? n.shortReason || n.reason : n.reason) + '</p>'
        : '') +
      '<div class="as-f"><div class="as-r2">' +
      ctl +
      '</div>' +
      (cap ? '<div class="as-cap2">' + esc(cap) + '</div>' : '') +
      (isDebtIn(n) ? '<div class="as-ds" id="as-ds">' + dsl + '</div>' : '') +
      '</div>' +
      '<button type="button" class="as-pri" id="as-pri" onclick="bkAssistPrimary()"' +
      (CS.val ? '' : ' disabled') +
      '>' +
      esc(lab) +
      '</button><div class="as-lks"><button type="button" class="as-lk" onclick="bkAssistLater(\'' +
      esc(n.k) +
      '\')">Next</button><button type="button" class="as-lk" onclick="bkAssistSkip(\'' +
      esc(n.k) +
      '\')">Skip for now</button><button type="button" class="as-lk" id="as-reset" onclick="bkAssistReset()"' +
      (changed ? '' : ' hidden') +
      '>Reset</button></div></div>'
    );
  }
  function pausedHtml(c) {
    return (
      '<div class="as-pz"><b>Guide paused</b><span>' +
      c.progress.entered +
      ' of ' +
      c.progress.total +
      ' inputs</span><button type="button" class="as-pri as-pri-s" onclick="bkAssistResume()">Resume</button><button type="button" class="as-lk" onclick="bkAssistOff()">Turn off</button></div>'
    );
  }
  /* where the card sits: to the right of the lit input (or to its left, or docked) on a wide screen; a bottom sheet on a phone */
  function placeCard() {
    var el = document.getElementById('bk-as-card');
    if (!el) return;
    var vw = window.innerWidth,
      vh = window.innerHeight,
      root = document.documentElement;
    if (el.classList.contains('paused')) {
      el.style.left = el.style.top = '';
      el.classList.toggle('as-sheet', vw <= 760);
      root.classList.remove('as-sheet-on');
      return;
    }
    var r = spotRect(),
      W = 320,
      bar = document.getElementById('bk-kpibar'),
      barOpen = bar && vw > 900 && getComputedStyle(bar).display !== 'none' && !bar.classList.contains('bk-away'),
      bot = vh - (barOpen ? (bar.offsetHeight || 92) + 36 : 40),
      fb = document.querySelector('.bk-flow'),
      top0 = (fb ? fb.getBoundingClientRect().bottom : 0) + 8,
      left = null;
    /* beside the lit input when there is room on its right or left; otherwise (a phone, a narrow tablet, a wide group) a bottom sheet */
    if (vw > 760 && r) {
      if (r.r + 150 + W <= vw - 12) left = r.r + 150;
      else if (r.l - W - 24 >= 12) left = r.l - W - 24;
    } else if (vw > 760 && !r) {
      left = Math.max(12, vw - W - 24);
    }
    if (left === null) {
      el.classList.add('as-sheet');
      el.style.left = el.style.top = '';
      var sh = el.offsetHeight;
      root.style.setProperty('--as-sheet-h', sh + 'px');
      root.classList.add('as-sheet-on');
      if (r && r.b > vh - sh - 8 && !el.__scrolled) {
        el.__scrolled = true;
        try {
          window.scrollBy(0, Math.round(r.b - (vh - sh - 24)));
        } catch (e) {}
      }
      return;
    }
    el.classList.remove('as-sheet');
    root.classList.remove('as-sheet-on');
    /* a short screen: the opening summary keeps its progress and open lines and drops the figures and section list; if the card is still
       taller than the room above the bar, it scrolls inside itself rather than cover the bar */
    el.classList.remove('as-tight');
    el.style.maxHeight = '';
    var room = Math.max(200, bot - top0);
    if (el.offsetHeight > room && el.querySelector('.as-brief')) el.classList.add('as-tight');
    if (el.offsetHeight > room) el.style.maxHeight = room + 'px';
    var H = el.offsetHeight || 260,
      top = r ? Math.min(Math.max(top0, r.t - 16), Math.max(top0, bot - H)) : Math.max(top0, bot - H);
    el.style.left = left + 'px';
    el.style.top = top + 'px';
    el.classList.toggle('as-left', !!r && left < r.l);
  }

  var queued = false;
  function paint(force) {
    queued = false;
    var v = document.getElementById('viewport');
    paintToggle();
    var old = document.getElementById('bk-as-card'),
      fr = v && v.querySelector('.sheet-frame'),
      cur = safe(function () {
        return currentSheet;
      }, '');
    if (!v || !fr || !isOn() || cur === 'Home' || cur === 'Guide') {
      if (old) old.remove();
      document.documentElement.classList.remove('as-sheet-on');
      return;
    }
    var c = cmp(),
      key = [
        cur,
        c.fingerprint,
        JSON.stringify(c.skipped),
        isPaused(),
        c.next && c.next.k,
        S.focus,
        CS.phase,
        CS.details,
        styleNow(),
        S.brief
      ].join('|');
    if (old && old.getAttribute('data-k') === key && !force) {
      placeCard();
      return;
    }
    var open = old && old.querySelector('.as-det') && old.querySelector('.as-det').open,
      kept = document.activeElement && document.activeElement.id === 'as-in' ? document.activeElement.value : null;
    if (old) old.remove();
    var el = document.createElement('div');
    el.id = 'bk-as-card';
    el.className = 'as as-card' + (isPaused() ? ' paused' : '');
    el.setAttribute('data-k', key);
    el.setAttribute('role', 'region');
    el.setAttribute('aria-label', 'Guide');
    el.innerHTML = isPaused() ? pausedHtml(c) : cardHtml(c);
    if (open && el.querySelector('.as-det')) el.querySelector('.as-det').open = true;
    document.body.appendChild(el);
    placeCard();
    if (!isPaused() && c.next && CS.phase === 'ask') {
      var inp = document.getElementById('as-in');
      if (inp && kept == null && !SP.els.length) {
        /* the light comes on after the page has drawn */
      }
    }
  }
  function later() {
    if (!queued) {
      queued = true;
      (window.requestAnimationFrame || setTimeout)(function () {
        paint(false);
      });
    }
  }

  /* an accepted answer: after the page's own handler has saved it, re-read the whole project; when the input the guide asked for is answered, go to what comes next */
  var tm = null;
  function settle() {
    if (!isOn()) return;
    clearTimeout(tm);
    tm = setTimeout(function () {
      if (S.focus) {
        paint(true);
        return;
      }
      var c = window.bkCompletion();
      if (
        !isPaused() &&
        S.expect &&
        !c.missing.some(function (m) {
          return m.k === S.expect;
        }) &&
        !(c.next && c.next.k === S.expect)
      ) {
        S.expect = null;
        if (c.next) {
          S.expect = c.next.k;
          window.bkInputsGo(c.next.k);
        }
      }
      paint(true);
    }, 400);
  }
  document.addEventListener(
    'change',
    function (e) {
      if (e.target && e.target.closest && e.target.closest('#bk-as-card')) return;
      settle();
    },
    true
  ); /* typing in the card\u2019s own box is not an answer on the page */
  function start() {
    var vp = document.getElementById('viewport');
    if (vp) new MutationObserver(later).observe(vp, { childList: true, subtree: true });
    later();
    if (typeof window.bkOnDealChange === 'function') window.bkOnDealChange(settle);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
  /* opening or creating a project: the assistant starts off for it (a session choice, not a saved one) */
  ['bkHubOpen', 'bkHubCreate'].forEach(function (n) {
    var f = window[n];
    if (typeof f !== 'function') return;
    window[n] = function () {
      var k = dealKey();
      var r = f.apply(this, arguments);
      S.expect = null;
      return r;
    };
  });

  var css = [
    '#bk-spot{position:fixed;z-index:13;pointer-events:none;border-radius:var(--ds-r3);border:2px solid var(--ds-warn);box-shadow:0 0 18px color-mix(in srgb,var(--ds-warn) 70%,transparent);animation:bkSpotIn .35s ease-out}#bk-dim{position:fixed;left:0;right:0;bottom:0;z-index:13;pointer-events:none;background:color-mix(in srgb,var(--ds-scrim) 62%,transparent);animation:bkSpotIn .35s ease-out}@keyframes bkSpotIn{from{opacity:0}to{opacity:1}}',
    'html.bk-spot-arm .bk-ask-flash{outline:0 !important;animation:none !important}',
    '@media (prefers-reduced-motion:reduce){#bk-spot{animation:none}}@media print{#bk-spot,#bk-dim,.as-card{display:none !important}}',
    /* the card: beside the input on a wide screen, a bottom sheet on a phone */
    '.as-card{position:fixed;z-index:14;width:320px;max-width:calc(100vw - 24px);box-sizing:border-box;background:var(--surface);color:inherit;border:1px solid var(--bk-ctl-line);border-left:3px solid var(--ds-accent);box-shadow:0 10px 28px color-mix(in srgb,var(--ds-scrim) 28%,transparent);font-size:var(--ds-t-m);line-height:1.5}',
    '.as-card button{font:inherit;cursor:pointer}.as-hd{display:flex;align-items:center;gap:var(--ds-s3);padding:var(--ds-s2) var(--ds-s3);border-bottom:1px solid color-mix(in srgb,currentColor 9%,transparent)}.as-cap{flex:1;min-width:0;font-size:var(--ds-t-xs);font-weight:600;letter-spacing:.06em;line-height:1.35;text-transform:uppercase;opacity:.7;overflow-wrap:anywhere}',
    '.as-x{border:0;background:none;color:inherit;opacity:.55;font-size:var(--ds-t-m);padding:2px 4px}.as-x:hover{opacity:1}.as-det > summary{list-style:none;cursor:pointer;opacity:.65;font-size:var(--ds-t-l);line-height:1;padding:0 4px}.as-det > summary::-webkit-details-marker{display:none}.as-det > summary:hover{opacity:1}',
    '.as-det[open]{position:static}.as-pop{position:absolute;left:0;right:0;top:100%;max-height:60vh;overflow:auto;padding:var(--ds-s3) var(--ds-s4);background:var(--surface);border:1px solid var(--bk-ctl-line);border-top:0;box-shadow:0 12px 24px color-mix(in srgb,var(--ds-scrim) 22%,transparent);font-size:var(--ds-t-s)}.as-pop p{margin:0 0 var(--ds-s2);line-height:1.5}.as-where,.as-prog{opacity:.85}',
    '.as-b{padding:var(--ds-s4)}.as-t{margin:0 0 var(--ds-s1);font-size:var(--ds-t-l);font-weight:600;line-height:1.3}.as-reason{margin:0 0 var(--ds-s4);opacity:.75;font-size:var(--ds-t-m)}',
    '.as-f{margin:0 0 var(--ds-s4)}.as-r2{display:flex;align-items:center;gap:var(--ds-s2)}.as-in{height:40px;width:150px;box-sizing:border-box;padding:0 12px;border:1px solid var(--bk-ctl-line);border-radius:var(--ds-r1);background:var(--surface);color:inherit;font:inherit;font-size:var(--ds-t-l);font-weight:600;text-align:right}select.as-in{width:100%;text-align:left}.as-in:focus{outline:0;border-color:var(--ds-accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--ds-accent) 18%,transparent)}.as-u{opacity:.65}',
    '.as-cap2{margin-top:6px;font-size:var(--ds-t-s);opacity:.7}.as-ds{margin-top:6px;font-size:var(--ds-t-s);line-height:1.5}.as-ds:empty{display:none}p.as-ds{margin:0 0 var(--ds-s3)}',
    '.as-pri{display:block;width:100%;height:40px;border:0;border-radius:var(--ds-r1);background:var(--ds-accent);color:var(--ds-navtx);font-size:var(--ds-t-m);font-weight:600}.as-pri:disabled{opacity:.4;cursor:not-allowed}.as-pri-s{width:auto;height:30px;padding:0 var(--ds-s4)}',
    '.as-lks{display:flex;flex-wrap:wrap;gap:var(--ds-s4);margin-top:var(--ds-s3)}.as-lks1{margin:0 0 var(--ds-s4)}.as-lk{border:0;background:none;padding:0;color:inherit;opacity:.7;font-size:var(--ds-t-s);text-decoration:underline}.as-lk:hover{opacity:1}.as-lk[hidden]{display:none}',
    '.as-st{margin:var(--ds-s2) 0 var(--ds-s3);font-size:var(--ds-t-m)}.as-st.ok{color:var(--ds-pos);font-weight:600}.as-st.warn{color:var(--ds-warn);font-weight:600}.as-imp{margin:0 0 var(--ds-s1);line-height:1.5}',
    '.as-dt{width:100%;border-collapse:collapse;font-size:var(--ds-t-s);margin:0 0 var(--ds-s4)}.as-dt th,.as-dt td{padding:5px 0;text-align:right;border-bottom:1px solid color-mix(in srgb,currentColor 10%,transparent)}.as-dt th:first-child,.as-dt td:first-child{text-align:left}.as-dt th{font-weight:600;opacity:.7}',
    '.as-bad{margin:var(--ds-s2) 0 var(--ds-s4);padding:var(--ds-s3);border-left:3px solid var(--ds-neg);background:color-mix(in srgb,var(--ds-neg) 9%,transparent)}.as-bad > b{color:var(--ds-neg)}.as-bad p{margin:var(--ds-s1) 0 var(--ds-s2);font-size:var(--ds-t-m)}.as-why2{opacity:.8}.as-fix{display:flex;flex-direction:column;align-items:flex-start;gap:var(--ds-s1)}.as-fix .as-lk{color:var(--ds-accent);opacity:1}',
    '.as-chips{display:flex;flex-wrap:wrap;gap:6px;margin:var(--ds-s2) 0}.as-card .as-sec{height:24px;padding:0 11px;border:0;border-radius:var(--ds-r3);background:color-mix(in srgb,currentColor 8%,transparent);color:inherit;font-size:var(--ds-t-s)}.as-sec i{font-style:normal;margin-right:6px;font-weight:700}.as-sec.completed i{color:var(--ds-pos)}.as-sec.review i{color:var(--ds-warn)}.as-sec.started i{color:var(--ds-accent)}',
    '.as-sty{margin:0 0 var(--ds-s3);padding-bottom:var(--ds-s3);border-bottom:1px solid color-mix(in srgb,currentColor 12%,transparent)}.as-sty-l{display:block;font-size:var(--ds-t-xs);letter-spacing:.1em;text-transform:uppercase;opacity:.65;margin-bottom:var(--ds-s1)}.as-seg{display:inline-flex;border:1px solid var(--bk-ctl-line)}.as-seg button{border:0;background:transparent;color:inherit;padding:5px var(--ds-s4);font-size:var(--ds-t-s)}.as-seg button[aria-pressed="true"]{background:var(--ds-accent);color:var(--ds-navtx);font-weight:600}.as-sty p{margin:var(--ds-s1) 0 0;opacity:.75}',
    '.as-pop h5{margin:var(--ds-s3) 0 2px;font-size:var(--ds-t-xs);letter-spacing:.08em;text-transform:uppercase;opacity:.8}.as-pop ul{list-style:none;margin:0;padding:0}.as-pop li{display:flex;justify-content:space-between;gap:var(--ds-s3);padding:3px 0;border-top:1px solid color-mix(in srgb,currentColor 8%,transparent)}.as-pop li.more{opacity:.7}.as-go{border:0;background:none;color:var(--ds-accent);font-weight:600;text-decoration:underline;padding:0 6px}.as-btns{display:flex;gap:var(--ds-s4);margin-top:var(--ds-s3)}.as-btns button{border:0;background:none;color:inherit;text-decoration:underline;padding:0;opacity:.75}',
    '.as-card.paused{width:auto;right:16px;left:auto !important;top:auto !important;bottom:60px;border-left-width:1px;border-top:3px solid var(--ds-accent)}.as-pz{display:flex;align-items:center;gap:var(--ds-s3);padding:var(--ds-s2) var(--ds-s3);font-size:var(--ds-t-s)}.as-pz span{opacity:.7}',
    /* where the deal stands: a compact report block above the first question */
    '.as-brief{padding:var(--ds-s3) var(--ds-s4) 0;font-size:var(--ds-t-s);line-height:1.45}.as-bh{font-size:var(--ds-t-xs);font-weight:700;letter-spacing:.08em;text-transform:uppercase;margin:0 0 var(--ds-s2)}',
    '.as-bp span{display:block;font-weight:600}.as-bp > i{display:block;height:4px;margin:6px 0 var(--ds-s3);background:color-mix(in srgb,currentColor 12%,transparent);border-radius:2px;overflow:hidden}.as-bp > i > i{display:block;height:100%;background:var(--ds-accent)}',
    '.as-bf{width:100%;border-collapse:collapse;margin:0 0 var(--ds-s2);font-variant-numeric:tabular-nums}.as-bf td{padding:3px 0;border-bottom:1px solid color-mix(in srgb,currentColor 9%,transparent)}.as-bf td:nth-child(odd){opacity:.7;padding-right:6px}.as-bf td:nth-child(even){text-align:right;font-weight:600;padding-right:12px}.as-bf td:last-child{padding-right:0}',
    '.as-bn,.as-bs,.as-bo{margin:0 0 var(--ds-s2)}.as-bs{opacity:.85}.as-bo{font-weight:600}.as-bnx{margin:var(--ds-s3) calc(-1 * var(--ds-s4)) 0;padding:var(--ds-s2) var(--ds-s4) 0;border-top:1px solid color-mix(in srgb,currentColor 12%,transparent);font-size:var(--ds-t-xs);font-weight:700;letter-spacing:.08em;text-transform:uppercase;opacity:.7}',
    '.as-brief + .as-b{padding-top:var(--ds-s2)}',
    '.as-card.as-tight .as-bf,.as-card.as-tight .as-bs{display:none}.as-card:not(.as-sheet)[style*="max-height"]{overflow:auto}',
    'html.as-sheet-on body{padding-bottom:calc(var(--as-sheet-h, 0px) + 16px) !important}',
    '.as-card.as-sheet{left:0 !important;right:0 !important;top:auto !important;bottom:0 !important;width:auto;max-width:none;max-height:72vh;overflow:auto;border-left:0;border-top:3px solid var(--ds-accent);z-index:95}.as-card.as-sheet.paused{left:auto !important;right:12px !important;bottom:12px !important}',
    '.as-card::before{content:"";position:absolute;left:-9px;top:20px;border:7px solid transparent;border-right-color:var(--ds-accent);border-left:0}.as-card.as-left::before{left:auto;right:-9px;border:7px solid transparent;border-left-color:var(--ds-accent);border-right:0}.as-card.as-sheet::before,.as-card.paused::before{display:none}'
  ].join('');
  var st = document.createElement('style');
  st.id = 'bk-assist-css';
  st.textContent = css;
  document.head.appendChild(st);
})();
