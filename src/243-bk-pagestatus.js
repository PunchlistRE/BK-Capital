/* PAGE STATUS. A small symbol beside each input page in the sidebar, and a roll-up beside each group, from the one completion reading (bkCompletion, src/241): Completed, Started, Needs review, Not started,
   N/A. It shows for the open project only, on pages that ask for an input; a page that asks for none (a report, the portfolio) has no symbol. The reading is a function of the saved inputs alone and is
   re-read when they change, so a symbol can never keep saying Completed after an assumption it rested on has moved. Colour is never the only signal: each status has its own symbol and a label for screen readers. */
(function () {
  'use strict';
  if (typeof window.bkCompletion !== 'function') return;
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
  var LAB = {
    completed: 'Completed',
    started: 'In Progress',
    review: 'Needs Review',
    notstarted: 'Not Started',
    na: 'N/A'
  };
  var cache = { fp: '', pages: null };
  function pages() {
    var s = safe(function () {
      return bkLoad();
    }, null);
    if (!s) return null;
    var fp = window.bkFingerprint(s) + '|' + (s.dealType || '') + '|' + (s.analysisType || '');
    if (cache.fp === fp && cache.pages) return cache.pages;
    var c = safe(function () {
      return window.bkCompletion();
    }, null);
    cache = { fp: fp, pages: c ? c.pages : null };
    return cache.pages;
  }
  function roll(list) {
    return window.bkRollStatus(list);
  }
  function mark(st, tip) {
    var i = document.createElement('i');
    i.className = 'pg-st ' + st;
    i.setAttribute('role', 'img');
    i.setAttribute('aria-label', LAB[st]);
    i.title = tip || LAB[st];
    return i;
  }
  /* every box goes in one column at the right of the row, whatever the row is (a page, a group heading, a tab), so the column reads straight down the sidebar */
  function put(el, st, tip) {
    el.appendChild(mark(st, tip));
  }
  /* a section heading (a sidebar tab) says its status in words, centred between its title and its count: absolutely placed, so it can never change the row's height or width */
  function putText(el, st, tip) {
    var t = document.createElement('span');
    t.className = 'pg-tx ' + st;
    t.textContent = LAB[st];
    t.title = tip || LAB[st];
    el.appendChild(t);
  }
  function decorate() {
    var rail = document.getElementById('rail');
    if (!rail) return;
    var P = active() ? pages() : null;
    Array.prototype.forEach.call(rail.querySelectorAll('.pg-st, .pg-tx, .pg-legend'), function (e) {
      e.remove();
    });
    Array.prototype.forEach.call(rail.querySelectorAll('.rail-group-label[data-pg]'), function (e) {
      e.removeAttribute('data-pg');
    });
    if (!P) return;
    var any = false;
    Array.prototype.forEach.call(rail.querySelectorAll('.rail-group'), function (g) {
      var inGroup = [],
        subs = {},
        curSub = null;
      Array.prototype.forEach.call(g.children, function (el) {
        if (el.classList.contains('rail-sub')) {
          curSub = el;
          subs[curSub.textContent] = { el: el, sts: [] };
        } else if (el.classList.contains('rail-item')) {
          var q = P[el.dataset.sheet];
          if (q) {
            put(el, q.status, LAB[q.status] + (q.total ? ': ' + q.entered + ' of ' + q.total + ' inputs entered' : ''));
            inGroup.push(q.status);
            any = true;
            if (curSub) subs[curSub.textContent].sts.push(q.status);
          }
        }
      });
      var lab = g.querySelector('.rail-group-label'),
        r = roll(inGroup);
      if (lab && r) {
        putText(lab, r, 'This section: ' + LAB[r].toLowerCase());
        lab.setAttribute('data-pg', r);
        lab.setAttribute(
          'title',
          (lab.textContent
            .replace(LAB[r], '')
            .replace(/\d+\s*$/, '')
            .trim() || '') +
            ': ' +
            LAB[r]
        );
      }
    });
    if (any) {
      var lg = document.createElement('div');
      lg.className = 'pg-legend';
      lg.setAttribute('aria-label', 'Status key');
      lg.innerHTML = ['completed', 'started', 'review', 'notstarted', 'na']
        .map(function (k) {
          return '<span><i class="pg-st ' + k + '" aria-hidden="true"></i>' + LAB[k] + '</span>';
        })
        .join('');
      var first = rail.querySelector('.rail-group');
      if (first && first.parentNode) first.parentNode.insertBefore(lg, first);
      else rail.insertBefore(lg, rail.firstChild);
    }
  }
  var q = false;
  function later() {
    if (!q) {
      q = true;
      (window.requestAnimationFrame || setTimeout)(function () {
        q = false;
        var m = obs;
        if (m) m.disconnect();
        decorate();
        if (m) m.observe(document.getElementById('rail'), { childList: true, subtree: true });
      });
    }
  }
  var obs = null;
  function start() {
    var rail = document.getElementById('rail');
    if (!rail) return;
    obs = new MutationObserver(later);
    obs.observe(rail, { childList: true, subtree: true });
    later();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
  if (typeof window.bkOnDealChange === 'function')
    window.bkOnDealChange(later); /* any save of the project: a box, an import, the guide, a document */
  var css = [
    /* small solid boxes in one column at the right of each row, directly under the input-count badges (a heading's own box sits just left of its count). The vivid fills are the app's existing dark-theme status colours: the sidebar is dark in both themes, so they hold 4.5:1 or better against it and 3:1 against its selected row. */
    '.rail .rail-item,.rail .rail-sub,.rail .rail-group-label{position:relative}',
    '.pg-st{position:absolute;right:16px;top:50%;width:10px;height:10px;margin-top:-5px;border-radius:2px;box-sizing:border-box;font-style:normal;flex:0 0 auto}',
    /* a solid box per status in the sidebar's vivid colours (the legend at the top names them); n/a is a dashed outline */
    '.pg-st.completed{background:var(--ds-st-done)}.pg-st.started{background:var(--ds-st-start)}.pg-st.review{background:var(--ds-st-review)}.pg-st.notstarted{background:var(--ds-st-idle)}',
    '.pg-st.na{background:transparent;border:1.5px dashed var(--ds-st-idle)}',
    /* the section status as the app's own status pill (src/007 .status-chip: dot, small bold capitals, tinted fill, fully rounded), in the sidebar's vivid colours; absolute, so a row never grows */
    /* in the row, not over it: the heading is a flex row of title, status, count, so the status can never sit on the title or the count at any sidebar width (a long title shortens with an ellipsis instead) */
    '.rail .rail-group-label[data-pg] > span:first-child{order:0;flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.rail .rail-group-label[data-pg] > .grp-tag{order:2;flex:0 0 auto;margin-left:8px;min-width:28px;box-sizing:border-box;text-align:center}',
    '.pg-tx{order:1;position:static;margin-left:auto;flex:0 0 auto;display:inline-flex;align-items:center;gap:4px;font-size:9px;font-weight:700;letter-spacing:.05em;line-height:1;text-transform:uppercase;white-space:nowrap;width:92px;justify-content:center;box-sizing:border-box;padding:3px 0;border-radius:999px;pointer-events:none}',
    '.pg-tx::before{content:"";width:5px;height:5px;border-radius:50%;background:currentColor;flex:0 0 5px}',
    '.pg-tx.completed{color:var(--ds-st-done);background:color-mix(in srgb,var(--ds-st-done) 16%,transparent)}.pg-tx.started{color:var(--ds-st-start);background:color-mix(in srgb,var(--ds-st-start) 16%,transparent)}.pg-tx.review{color:var(--ds-st-review);background:color-mix(in srgb,var(--ds-st-review) 16%,transparent)}',
    '.pg-tx.notstarted,.pg-tx.na{color:var(--ds-st-idle);background:color-mix(in srgb,var(--ds-st-idle) 14%,transparent)}',
    /* collapsed sidebar: the group letter chips only, each with a small status dot; no page squares, pills or legend (the full rail has them) */
    'html.bk-rail-collapsed body #rail .rail-group .rail-item,html.bk-rail-collapsed body #rail .rail-group .rail-sub,html.bk-rail-collapsed #rail .pg-tx,html.bk-rail-collapsed #rail .pg-legend{display:none !important}',
    'html.bk-rail-collapsed .rail .rail-group-label{position:relative;height:28px;margin:0 auto}',
    'html.bk-rail-collapsed .rail .rail-group-label[data-pg]::after{content:"";display:block !important;position:absolute;top:-3px;right:-3px;width:10px;height:10px;border-radius:50%;box-sizing:border-box;border:1.5px solid transparent;background-clip:padding-box;opacity:1 !important}',
    'html.bk-rail-collapsed .rail .rail-group-label[data-pg="completed"]::after{background:var(--ds-st-done)}html.bk-rail-collapsed .rail .rail-group-label[data-pg="started"]::after{background:var(--ds-st-start)}html.bk-rail-collapsed .rail .rail-group-label[data-pg="review"]::after{background:var(--ds-st-review)}html.bk-rail-collapsed .rail .rail-group-label[data-pg="notstarted"]::after{background:var(--ds-st-idle)}html.bk-rail-collapsed .rail .rail-group-label[data-pg="na"]::after{background:transparent;border:1.5px dashed var(--ds-st-idle)}',
    '.pg-legend{display:grid;grid-template-columns:1fr 1fr;gap:var(--ds-s1) var(--ds-s2);margin:var(--ds-s2) var(--ds-s3);padding:var(--ds-s2) var(--ds-s3);border:1px solid color-mix(in srgb,currentColor 18%,transparent);border-radius:var(--ds-r2);font-size:var(--ds-t-xs);line-height:1.2}.rail .pg-legend,.rail .pg-legend span{color:inherit}',
    '.pg-legend::before{content:"Status";grid-column:1 / -1;font-size:var(--ds-t-xs);letter-spacing:.1em;text-transform:uppercase;font-weight:700;opacity:.85}.pg-legend span{display:flex;align-items:center;gap:var(--ds-s2)}.pg-legend .pg-st{position:static;margin:0;flex:0 0 10px}'
  ].join('');
  var st = document.createElement('style');
  st.id = 'bk-pagestatus-css';
  st.textContent = css;
  document.head.appendChild(st);
})();
