/* PROJECT HUB. The starting point of BK Capital: every saved project with where it stands, the one to resume, and New Analysis.
   It replaces the front door of Home (src/140); the open project's overview stays under it. Presentation and routing only: it calls the existing analysis registry (BKReg), the new-deal creator (bkCreateNewDeal),
   the portfolio store (the saved projects), the readiness gate (bkDealReadiness) and the deal review (bkDealFindings), each on a scratch copy for a project that is not open, so nothing is calculated twice
   and nothing is written to a project by looking at it. A project's status is derived from its saved inputs every time it is drawn: it is never stored, so a changed price, rent roll or loan can never leave
   a stale "ready" behind.
   The project's saved mode (_guideMode: 'guide' = Guided Autopilot, 'manual' = Manual Underwriting) is chosen when it is created or switched here, and applied when it is opened. Turning the Guide on or off from the header never changes it:
   in a Manual project the header Guide is the on-demand assistant (src/242); in a Guided Autopilot project it pauses or resumes the autopilot. */
(function () {
  'use strict';
  if (typeof RENDERERS === 'undefined' || typeof RENDERERS['Home'] !== 'function' || typeof bkLoad !== 'function')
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
  function keyOf(d) {
    return String(d.dealId || d.name || 'untitled');
  }
  function active() {
    return typeof window.bkHasActiveDeal === 'function' ? !!window.bkHasActiveDeal() : true;
  }
  var RK = 'bk-hub-recent';
  function recent() {
    try {
      return JSON.parse(localStorage.getItem(RK) || '{}') || {};
    } catch (e) {
      return {};
    }
  }
  function touch(key) {
    try {
      var r = recent();
      r[key] = Date.now();
      localStorage.setItem(RK, JSON.stringify(r));
    } catch (e) {}
  }
  function ago(t) {
    if (!t) return '';
    var m = Math.round((Date.now() - t) / 60000);
    return m < 1
      ? 'just now'
      : m < 60
        ? m + ' min ago'
        : m < 1440
          ? Math.round(m / 60) + ' h ago'
          : Math.round(m / 1440) + ' d ago';
  }

  /* ---- where a project stands, from the existing gate and review (on a scratch copy when it is not the open project) */
  var memo = {};
  function runOn(snap, fn) {
    if (snap === null)
      return typeof window.bkReadScratch === 'function'
        ? safe(function () {
            return window.bkReadScratch(fn);
          }, null)
        : safe(fn, null);
    return typeof window.bkScenarioRun === 'function'
      ? safe(function () {
          return window.bkScenarioRun(snap, fn);
        }, null)
      : null;
  }
  function statusOf(snap) {
    var k = JSON.stringify(snap || bkLoad());
    if (memo[k]) return memo[k];
    var v = runOn(snap, function () {
      var s = bkLoad(),
        rd = safe(function () {
          return window.bkDealReadiness();
        }, null),
        q = safe(function () {
          return window.bkDealFindings(s, { measure: false });
        }, null);
      var cp =
          typeof window.bkCompletion === 'function'
            ? safe(function () {
                return window.bkCompletion();
              }, null)
            : null,
        g = q
          ? q.groups.filter(function (x) {
              return x.total;
            })
          : [],
        ent = g.reduce(function (a, x) {
          return a + x.entered;
        }, 0),
        tot = g.reduce(function (a, x) {
          return a + x.total;
        }, 0),
        look = q
          ? q.findings.filter(function (f) {
              return f.tier <= 4;
            }).length
          : 0;
      var can = !rd || rd.canCalculate !== false;
      return {
        can: can,
        look: look,
        pct: cp ? cp.progress.pct : tot ? Math.round((100 * ent) / tot) : 0,
        state: !can ? 'incomplete' : look ? 'review' : 'ready'
      };
    }) || { can: false, look: 0, pct: 0, state: 'incomplete' };
    memo[k] = v;
    return v;
  }
  var LAB = { incomplete: 'Incomplete', review: 'Needs review', ready: 'Ready for reporting' };

  function projects() {
    var cur = active()
        ? safe(function () {
            return bkLoad();
          }, null)
        : null,
      ck = cur ? keyOf(cur) : '',
      rec = recent(),
      L = (
        safe(function () {
          return window.bkPortfolioLoad();
        }, []) || []
      ).map(function (d) {
        return { key: keyOf(d), d: d, open: keyOf(d) === ck };
      });
    if (
      cur &&
      (cur.name || cur.dealId) &&
      !L.some(function (x) {
        return x.open;
      })
    )
      L.unshift({ key: ck, d: cur, open: true, unsaved: true });
    L.forEach(function (x) {
      x.snap = x.open ? null : x.d;
      x.st = statusOf(x.snap);
      x.t = x.open ? Date.now() : rec[x.key] || 0;
      x.mode =
        (x.open
          ? safe(function () {
              return window.bkGuideActive() ? 'guide' : 'manual';
            }, 'manual')
          : x.d._guideMode) || 'manual';
      x.an = safe(function () {
        var a = window.BKReg.of(x.d);
        return a ? a.name : x.d.dealType;
      }, x.d.dealType || '');
    });
    return L.sort(function (a, b) {
      return (b.open ? 1 : 0) - (a.open ? 1 : 0) || b.t - a.t;
    });
  }

  window.bkHubOpen = function (key, mode) {
    var cur = active()
      ? safe(function () {
          return bkLoad();
        }, null)
      : null;
    if (!cur || keyOf(cur) !== key) {
      if (cur && (cur.name || cur.dealId) && typeof window.bkPortfolioAddCurrent === 'function')
        safe(function () {
          window.bkPortfolioAddCurrent();
        });
      if (typeof window.bkPortfolioLoadActive === 'function') window.bkPortfolioLoadActive(key);
    }
    touch(key);
    var s = safe(function () {
        return bkLoad();
      }, {}),
      m = mode || s._guideMode || 'manual';
    setMode(m);
    if (m === 'guide' && typeof window.bkGuideOn === 'function') window.bkGuideOn();
    else if (typeof showSheet === 'function') showSheet('Deal Underwrite');
  };
  function setMode(m) {
    if (typeof window.bkGuideSetMode === 'function') window.bkGuideSetMode(m === 'guide');
    var s = safe(function () {
      return bkLoad();
    }, null);
    if (s && s._guideMode !== m) {
      s._guideMode = m;
      safe(function () {
        bkSave(s);
      });
    }
  }
  window.bkHubSetMode = function (key, m) {
    var cur = active()
      ? safe(function () {
          return bkLoad();
        }, null)
      : null;
    if (cur && keyOf(cur) === key) {
      setMode(m);
    } else {
      var L =
        safe(function () {
          return window.bkPortfolioLoad();
        }, []) || [];
      L.forEach(function (d) {
        if (keyOf(d) === key) d._guideMode = m;
      });
      safe(function () {
        bkPortfolioSave(L);
      });
    }
    if (typeof showSheet === 'function') showSheet('Home');
  };
  window.bkHubReview = function (key) {
    window.bkHubOpen(key, 'manual');
    setTimeout(function () {
      if (typeof showSheet === 'function') showSheet('Deal Review');
    }, 50);
  };

  /* ---- New Analysis: type, mode, name, how to begin */
  var W = { step: 1, a: null, mode: null, name: '' };
  function modal(html) {
    var m = document.getElementById('pl-modal');
    if (!m) {
      m = document.createElement('div');
      m.id = 'pl-modal';
      document.body.appendChild(m);
    }
    m.innerHTML = '<div class="box hub-w">' + html + '</div>';
    m.classList.add('open');
  }
  function close() {
    var m = document.getElementById('pl-modal');
    if (m) m.classList.remove('open');
  }
  function dots() {
    return (
      '<div class="hub-dots" aria-label="Step ' +
      W.step +
      ' of 4">' +
      [1, 2, 3, 4]
        .map(function (i) {
          return '<i class="' + (i === W.step ? 'on' : i < W.step ? 'done' : '') + '"></i>';
        })
        .join('') +
      '</div>'
    );
  }
  window.bkHubNew = function (aid) {
    W = { step: aid ? 2 : 1, a: aid || null, mode: null, name: '' };
    wiz();
  };
  window.bkHubStep = function (n) {
    var nm = document.getElementById('hub-nm');
    if (nm) W.name = nm.value.trim();
    W.step = n;
    wiz();
  };
  window.bkHubPick = function (k, v) {
    W[k] = v;
    if (k === 'a') W.step = 2;
    wiz();
  };
  function wiz() {
    var R = window.BKReg,
      list = R ? R.analyses() : [],
      a = W.a && R ? R.analysis(W.a) : null,
      h = '';
    if (W.step === 1) {
      h =
        '<h3>What are you analysing?</h3><p>Each analysis asks for what it needs and nothing else.</p><div class="hub-ans">' +
        list
          .map(function (x) {
            return (
              '<button type="button" class="hub-an' +
              (x.live ? '' : ' off') +
              '"' +
              (x.live ? " onclick=\"bkHubPick('a','" + x.id + '\')"' : ' disabled') +
              '><b>' +
              esc(x.name) +
              '</b><span>' +
              esc(x.q) +
              '</span>' +
              (x.live ? '' : '<em>In development</em>') +
              '</button>'
            );
          })
          .join('') +
        '</div>';
    } else if (W.step === 2) {
      h =
        '<h3>How do you want to work?</h3><p>' +
        (a ? esc(a.name) + '. ' : '') +
        'You can change this later, on this project only.</p><div class="hub-modes">' +
        [
          [
            'guide',
            'Guided Autopilot',
            'The guide asks for each input in order, checks as you go and tells you what is left.'
          ],
          [
            'manual',
            'Manual Underwriting',
            'Open the full model and work in any order. Complete Analysis checks what remains whenever you ask.'
          ]
        ]
          .map(function (m) {
            return (
              '<button type="button" class="hub-mode' +
              (W.mode === m[0] ? ' on' : '') +
              "\" onclick=\"bkHubPick('mode','" +
              m[0] +
              '\')"><b>' +
              m[1] +
              '</b><span>' +
              m[2] +
              '</span></button>'
            );
          })
          .join('') +
        '</div>' +
        '<div class="btns"><button type="button" class="pl-hbtn" onclick="bkHubStep(1)">Back</button><button type="button" class="pl-hbtn primary"' +
        (W.mode ? '' : ' disabled') +
        ' onclick="bkHubStep(3)">Next</button></div>';
    } else if (W.step === 3) {
      h =
        '<h3>Name the project</h3><p>A short name you will recognise, such as an address.</p><input type="text" id="hub-nm" class="left" placeholder="e.g. 14 Main Street" autocomplete="off" value="' +
        esc(W.name) +
        '"><div class="btns"><button type="button" class="pl-hbtn" onclick="bkHubStep(2)">Back</button><button type="button" class="pl-hbtn primary" onclick="bkHubStep(4)">Next</button></div>';
    } else {
      /* two choices: upload documents (the import page, which reads them first) or start the analysis (the first page: the guide or the inputs, as chosen) */
      h =
        '<h3>How do you want to begin?</h3><p>Anything you upload is read first; you confirm what it found before it is used.</p><div class="hub-docs"><button type="button" class="hub-doc" onclick="bkHubChoose(this,\'DOCS\')"><b>Upload documents</b><span>Offering memorandum, T-12, rent roll, listing summary or several at once.</span></button><button type="button" class="hub-doc manual" onclick="bkHubChoose(this,\'MANUAL\')"><b>Start analysis</b><span>Go to the first page and enter what you know.</span></button></div><div class="btns"><button type="button" class="pl-hbtn" onclick="bkHubStep(3)">Back</button></div>';
    }
    modal(dots() + h);
    var nm = document.getElementById('hub-nm');
    if (nm) {
      nm.focus();
      nm.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          bkHubStep(4);
        }
      });
    }
  }
  /* the chosen card is highlighted (and the other dimmed) for a moment before the project opens, so the choice is seen to register */
  function focusFirstEmpty() {
    var j = document.querySelector('.bk-req button[data-bk-jump-key]');
    if (!j) return;
    var k = j.getAttribute('data-bk-jump-key'),
      tr = document.querySelector('tr[data-bk-key="' + k + '"]'),
      f = tr && tr.querySelector('select,input,textarea');
    if (f) {
      try {
        f.scrollIntoView({ block: 'center' });
        f.focus();
      } catch (e) {}
    }
  }
  window.bkHubChoose = function (el, how) {
    if (W.chosen) return;
    W.chosen = how;
    var box = el.parentNode;
    if (box) {
      box.classList.add('picked');
      Array.prototype.forEach.call(box.querySelectorAll('.hub-doc'), function (b) {
        b.classList.toggle('on', b === el);
      });
    }
    var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTimeout(
      function () {
        W.chosen = null;
        window.bkHubCreate(how);
      },
      calm ? 60 : 420
    );
  };
  window.bkHubCreate = function (how) {
    var R = window.BKReg,
      a = (R && R.analysis(W.a)) || { id: 'acquisition', dealType: 'Acquisition', live: true },
      nm = W.name;
    if (active() && typeof window.bkPortfolioAddCurrent === 'function') {
      var c = safe(function () {
        return bkLoad();
      }, {});
      if (c.name || c.dealId)
        safe(function () {
          window.bkPortfolioAddCurrent();
        });
    } /* the open project is saved first: nothing is lost */
    var id = nm
      ? nm
          .replace(/[^A-Za-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
          .toUpperCase()
          .slice(0, 24)
      : 'NEW-' + Date.now().toString(36).toUpperCase();
    close();
    if (typeof bkCreateNewDeal === 'function')
      bkCreateNewDeal({ name: nm, dealId: id, dealType: a.dealType, analysisType: a.id, blankStructure: true });
    var mode = W.mode || 'manual';
    touch(id);
    setMode(mode);
    window.__bkGuideNext = mode === 'guide';
    /* Start analysis lands on the working page itself (sidebar and tabs in view), with the cursor in the first required input that is still empty. Guided Autopilot is the guide that sits alongside the page; it is not a separate screen, and the header Guide switch turns it on or off at any time. */
    if (how === 'MANUAL') {
      if (typeof showSheet === 'function') showSheet('Deal Underwrite');
      setTimeout(focusFirstEmpty, 400);
    } else if (typeof showSheet === 'function') showSheet('Import');
  };
  window.bkStartAnalysis = function (id) {
    var R = window.BKReg,
      a = R && R.analysis(id);
    if (!a || !a.live) return;
    window.bkHubNew(id);
  };
  window.bkNewDealDialog = function (id) {
    window.bkHubNew(id || null);
  };

  window.bkHubRow = function (e, k) {
    if (e && e.target && e.target.closest && e.target.closest('button,a,select,input')) return;
    window.bkHubOpen(k);
  };
  window.bkHubRowKey = function (e, k) {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      window.bkHubOpen(k);
    }
  };
  /* ---- the hub */
  function chip(st) {
    return '<span class="hub-chip ' + st.state + '">' + LAB[st.state] + '</span>';
  }
  function rowHtml(x, i) {
    var d = x.d,
      st = x.st,
      k = esc(x.key).replace(/'/g, '&#39;');
    /* the whole row opens the project (Resume for one that is open or incomplete, Open for the rest); the only control left in the action column is the quiet Findings link, and a chevron says the row is a link */
    var rev =
      st.state === 'review'
        ? '<button type="button" class="hub-sw hub-find" onclick="bkHubReview(\'' +
          k +
          '\')" title="Open the deal review: findings ranked by how much they move the result">Findings (' +
          st.look +
          ')</button>'
        : '';
    var verb = x.open || st.state === 'incomplete' ? 'Resume' : 'Open';
    return (
      '<div class="hub-row' +
      (x.open ? ' open' : '') +
      '" role="link" tabindex="0" aria-label="' +
      verb +
      ' ' +
      esc(d.name || d.dealId || 'Untitled').replace(/"/g, '&quot;') +
      '" onclick="bkHubRow(event,\'' +
      k +
      '\')" onkeydown="bkHubRowKey(event,\'' +
      k +
      '\')"><div class="hub-main"><b>' +
      esc(d.name || d.dealId || 'Untitled') +
      '</b><small>' +
      esc([x.an, d.location].filter(Boolean).join(' · ')) +
      (x.open ? ' · open now' : x.t ? ' · opened ' + ago(x.t) : '') +
      (x.unsaved ? ' · not yet saved to the portfolio' : '') +
      '</small></div>' +
      '<div class="hub-st">' +
      chip(st) +
      '<div class="hub-bar" title="' +
      st.pct +
      '% of the inputs entered"><i style="width:' +
      st.pct +
      '%"></i></div></div><div class="hub-md">' +
      (x.mode === 'guide' ? 'Guided Autopilot' : 'Manual') +
      '<button type="button" class="hub-sw" onclick="bkHubSetMode(\'' +
      k +
      "','" +
      (x.mode === 'guide' ? 'manual' : 'guide') +
      '\')">Switch to ' +
      (x.mode === 'guide' ? 'Manual' : 'Autopilot') +
      '</button></div><div class="hub-act">' +
      rev +
      '<span class="hub-go" aria-hidden="true">&#8250;</span></div></div>'
    );
  }
  function hubHtml(withDocs) {
    var L = projects(),
      first = !L.length;
    var docs = [
      ['Offering memorandum', 'Import'],
      ['T-12', 'Import'],
      ['Rent roll', 'Import'],
      ['Listing or source package', 'Import']
    ];
    var intro = first
      ? '<div class="hub-intro"><b>Welcome to BK Capital.</b> Pick the question you are answering, choose whether the guide leads or you do, then upload documents or enter what you know. Nothing is calculated until the required inputs are in, and every figure comes from the same model.</div>'
      : '';
    return (
      '<div class="hub"><div class="hub-top"><div><div class="hub-eye">BK Capital</div><h2>' +
      (first ? 'Start your first project' : 'Your projects') +
      '</h2></div><button type="button" class="hub-new" onclick="bkHubNew()">New analysis</button></div>' +
      intro +
      (L.length ? '<div class="hub-list">' + L.map(rowHtml).join('') + '</div>' : '') +
      (withDocs
        ? '<p class="hub-docs-l">Start from a document: ' +
          docs
            .map(function (d) {
              return (
                '<button type="button" class="hub-lnk" onclick="showSheet(\'' + d[1] + '\')">' + d[0] + '</button>'
              );
            })
            .join('<span aria-hidden="true"> · </span>') +
          '</p>'
        : '') +
      '</div>'
    );
  }
  var prev = RENDERERS['Home'];
  var home = function () {
    var o = prev.apply(this, arguments);
    if (!o || typeof o !== 'object') return o;
    var s = active()
        ? safe(function () {
            return bkLoad();
          }, null)
        : null,
      open = s && (s.name || s.dealId);
    /* no project open: the setup page's own analysis cards and document links stay exactly as they were, under the project list */
    if (!open)
      return Object.assign({}, o, {
        title: '',
        crumbs: '',
        desc: '',
        meta: {},
        sidebar: '',
        main: hubHtml(false) + dropSaved(String(o.main || ''), true)
      });
    return Object.assign({}, o, {
      title: '',
      crumbs: '',
      desc: '',
      meta: {},
      sidebar: '',
      main: splitCur(dropSaved(String(o.main || ''), false))
    });
  };
  /* the open project's own card (toolbar, photo and name) sits above the project list; the rest of its page (next step, checklist, shortcuts) follows the list */
  function splitCur(html) {
    var t = document.createElement('template');
    t.innerHTML = html;
    var h = t.content.querySelector('.pl-home'),
      hero = h && h.querySelector(':scope > .pl-hero');
    if (!h || !hero) return '<div class="hub-cur">' + html + '</div>' + hubHtml(false);
    var top = h.cloneNode(false),
      tb = h.querySelector(':scope > .pl-toolbar');
    if (tb) top.appendChild(tb);
    top.appendChild(hero);
    return (
      '<div class="hub-cur hub-cur-top">' +
      top.outerHTML +
      '</div>' +
      hubHtml(false) +
      '<div class="hub-cur hub-cur-rest">' +
      t.innerHTML +
      '</div>'
    );
  }
  /* the hub lists the saved projects (and carries the heading), so the overview's own "Saved deals" list and the setup hero are not repeated under it */
  function dropSaved(html, hero) {
    var t = document.createElement('template');
    t.innerHTML = html;
    var hs = t.content.querySelectorAll('.pl-h');
    Array.prototype.forEach.call(hs, function (h) {
      if (/^saved deals$/i.test((h.textContent || '').trim())) {
        var n = h.nextElementSibling;
        if (n && n.classList.contains('pl-deals')) n.remove();
        h.remove();
      }
    });
    if (hero) {
      var hh = t.content.querySelector('.pl-hero');
      if (hh) hh.remove();
    }
    return t.innerHTML;
  }
  if (typeof window.bkRegisterRenderer === 'function') window.bkRegisterRenderer('Home', home);
  else RENDERERS['Home'] = home;

  window.bkHubProjects = projects;

  var css = [
    '.hub{max-width:980px;margin:0 auto;padding:var(--ds-s4) var(--ds-s4) var(--ds-s5)}',
    '.hub-top{display:flex;align-items:flex-end;justify-content:space-between;gap:var(--ds-s4);margin-bottom:var(--ds-s4)}.hub-eye{font-size:var(--ds-t-xs);letter-spacing:.14em;text-transform:uppercase;color:var(--ds-accent);font-weight:700}.hub h2{margin:2px 0 0;font-size:var(--ds-t-xxl);line-height:1.15}',
    '#viewport .hub-new{font:inherit;font-size:var(--ds-t-m);font-weight:600;height:36px;padding:0 20px;border:1px solid var(--ds-btn-edge);border-radius:4px;background-color:var(--ds-btn-lo);background-image:linear-gradient(var(--ds-btn-hi),var(--ds-btn-lo));color:var(--bk-ctl-on-accent,#fff);box-shadow:inset 0 1px 0 rgba(255,255,255,.22),0 1px 2px rgba(15,35,65,.25);cursor:pointer}#viewport .hub-new:hover{background-image:linear-gradient(var(--ds-btn-hover-hi),var(--ds-btn-hover-lo))}',
    '.hub-intro{padding:var(--ds-s3) var(--ds-s4);border-radius:var(--ds-r3);background:var(--ds-band);margin-bottom:var(--ds-s4);line-height:1.5}',
    '.hub-list{border:1px solid color-mix(in srgb,currentColor 13%,transparent);border-radius:var(--ds-r3);overflow:hidden}',
    '.hub-row{display:grid;grid-template-columns:minmax(0,1fr) 150px 150px 210px;align-items:center;gap:var(--ds-s4);padding:var(--ds-s3) var(--ds-s4);border-top:1px solid color-mix(in srgb,currentColor 11%,transparent)}.hub-row:first-child{border-top:0}.hub-row.open{background:color-mix(in srgb,var(--ds-accent) 7%,transparent)}',
    '.hub-main b{display:block;font-size:var(--ds-t-m)}.hub-main small{display:block;font-size:var(--ds-t-s);opacity:.8;margin-top:2px}',
    '.hub-st{display:flex;flex-direction:column;gap:6px}.hub-chip{align-self:flex-start;font-size:var(--ds-t-xs);font-weight:700;padding:2px 10px;border-radius:var(--ds-r3);background:color-mix(in srgb,currentColor 9%,transparent)}.hub-chip.ready{color:var(--ds-pos);background:var(--ds-pos-soft)}.hub-chip.review{color:var(--ds-warn);background:color-mix(in srgb,var(--ds-warn) 14%,transparent)}.hub-chip.incomplete{color:var(--ds-neg);background:var(--ds-neg-soft)}',
    '.hub-bar{height:4px;border-radius:var(--ds-r1);background:color-mix(in srgb,currentColor 12%,transparent);overflow:hidden}.hub-bar i{display:block;height:100%;background:var(--ds-accent)}',
    '.hub-md{font-size:var(--ds-t-s);white-space:nowrap;display:flex;flex-direction:column;gap:2px;align-items:flex-start}#viewport .hub-sw{font:inherit;font-size:var(--ds-t-xs);border:0;background:none;color:var(--ds-btn-link);cursor:pointer;padding:0;font-weight:600;text-decoration:none;border-bottom:1px dotted currentColor}#viewport .hub-sw:hover{border-bottom-style:solid}.hub-act{display:flex;gap:var(--ds-s3);justify-content:flex-end;align-items:center}.hub-row{cursor:pointer}.hub-row:hover{background:color-mix(in srgb,var(--ds-accent) 5%,transparent)}.hub-row.open:hover{background:color-mix(in srgb,var(--ds-accent) 10%,transparent)}.hub-row:focus-visible{outline:2px solid var(--ds-accent);outline-offset:-2px}.hub-go{font-size:22px;line-height:1;opacity:.45;width:14px;text-align:center}.hub-row:hover .hub-go{opacity:.9}#viewport .hub-find{font-size:var(--ds-t-s)}',
    '#viewport .hub-b{font:inherit;font-size:var(--ds-t-s);font-weight:600;height:32px;padding:0 16px;border:1px solid var(--ds-btn2-edge);border-radius:4px;background-color:var(--ds-btn2-lo);background-image:linear-gradient(var(--ds-btn2-hi),var(--ds-btn2-lo));color:var(--ds-btn2-ink);box-shadow:inset 0 1px 0 var(--ds-btn2-hi),0 1px 1px rgba(15,35,65,.08);cursor:pointer;white-space:nowrap}#viewport .hub-b:hover{border-color:var(--ds-btn-link)}#viewport .hub-b.pri{background-color:var(--ds-btn-lo);background-image:linear-gradient(var(--ds-btn-hi),var(--ds-btn-lo));border-color:var(--ds-btn-edge);color:var(--bk-ctl-on-accent,#fff);box-shadow:inset 0 1px 0 rgba(255,255,255,.22),0 1px 2px rgba(15,35,65,.25)}#viewport .hub-b.pri:hover{background-image:linear-gradient(var(--ds-btn-hover-hi),var(--ds-btn-hover-lo))}',
    '.hub-docs-l{margin:var(--ds-s4) 2px 0;font-size:var(--ds-t-s)}#viewport .hub-lnk{font:inherit;border:0;background:none;color:var(--ds-accent);cursor:pointer;padding:0;text-decoration:underline}',
    '.hub-cur-top{margin-bottom:var(--ds-s4)}.hub-cur-rest{margin-top:var(--ds-s4)}',
    '.hub-cur-h{max-width:980px;margin:var(--ds-s5) auto var(--ds-s2);padding:0 var(--ds-s4);font-size:var(--ds-t-xs);letter-spacing:.12em;text-transform:uppercase;font-weight:700;opacity:.75}',
    '.hub-ans,.hub-modes,.hub-docs{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:var(--ds-s3);margin:var(--ds-s3) 0}.hub-modes,.hub-docs{grid-template-columns:repeat(2,minmax(0,1fr))}',
    '#viewport .hub-an,#viewport .hub-mode,#pl-modal .hub-an,#pl-modal .hub-mode,#pl-modal .hub-doc{font:inherit;text-align:left;padding:var(--ds-s3) var(--ds-s4);border:1px solid color-mix(in srgb,currentColor 18%,transparent);border-radius:var(--ds-r3);background:transparent;color:inherit;cursor:pointer;display:flex;flex-direction:column;gap:4px}',
    '.hub-an span,.hub-mode span,.hub-doc span{font-size:var(--ds-t-s);opacity:.8;line-height:1.4}.hub-an em{font-style:normal;font-size:var(--ds-t-xs);opacity:.7}.hub-an.off{opacity:.5;cursor:default}#pl-modal .hub-mode.on,#pl-modal .hub-doc.on{border-color:var(--ds-accent);background:color-mix(in srgb,var(--ds-accent) 9%,transparent);box-shadow:0 0 0 2px var(--ds-accent);animation:hub-pick .32s ease-out}#pl-modal .hub-docs.picked .hub-doc:not(.on){opacity:.45;transition:opacity .25s}#pl-modal .hub-doc,#pl-modal .hub-mode{transition:border-color .18s,background .18s,box-shadow .18s,opacity .25s}@keyframes hub-pick{0%{transform:scale(1);box-shadow:0 0 0 0 var(--ds-accent)}45%{transform:scale(1.025)}100%{transform:scale(1);box-shadow:0 0 0 2px var(--ds-accent)}}@media (prefers-reduced-motion:reduce){#pl-modal .hub-mode.on,#pl-modal .hub-doc.on{animation:none}#pl-modal .hub-doc,#pl-modal .hub-mode{transition:none}}',
    '#pl-modal .hub-w{width:min(640px,100%)}.hub-dots{display:flex;gap:6px;margin-bottom:var(--ds-s3)}.hub-dots i{width:22px;height:4px;border-radius:var(--ds-r1);background:color-mix(in srgb,currentColor 18%,transparent)}.hub-dots i.on{background:var(--ds-accent)}.hub-dots i.done{background:color-mix(in srgb,var(--ds-accent) 45%,transparent)}',
    '@media (max-width:720px){.hub-row{grid-template-columns:1fr auto}.hub-st,.hub-md{grid-column:1}.hub-act{grid-column:2;grid-row:1 / span 2;flex-direction:column}.hub-modes,.hub-docs{grid-template-columns:1fr}.hub-top{flex-direction:column;align-items:stretch}}'
  ].join('');
  var st = document.createElement('style');
  st.id = 'bk-hub-css';
  st.textContent = css;
  document.head.appendChild(st);
})();
