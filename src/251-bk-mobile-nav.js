/* PHONE NAVIGATION (<= 760px): the section tabs move to a fixed bottom bar, and the action row (New analysis, Import, Print / PDF, Summary, Full report) plus the Sheets
   list move into one "More" sheet opened from a button in the header. Every control here is a PROXY: it calls .click() on the original element, so each handler, permission
   rule and calculation is exactly the one the desktop uses. Nothing is re-implemented; on wider screens the bar and sheet are not shown. */
(function () {
  if (window.__bkMobileNav) return;
  window.__bkMobileNav = true;
  var CORE = [
    'inputs',
    'editor',
    'operations',
    'debt',
    'returns'
  ]; /* the five working sheets; every other section opens from More */
  function frame() {
    return document.querySelector('#viewport .sheet-frame.active') || document.querySelector('#viewport .sheet-frame');
  }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function label(el) {
    var c = el.cloneNode(true);
    [].forEach.call(c.querySelectorAll('.sw,.cur,.n'), function (x) {
      x.remove();
    });
    return (c.textContent || '').replace(/\s+/g, ' ').trim();
  }

  function build() {
    var f = frame(),
      bar = document.getElementById('bk-bottomnav');
    if (!f) {
      if (bar) bar.hidden = true;
      return;
    }
    var tabs = [].slice.call(f.querySelectorAll('.tabnav-primary .grp-btn[data-nav-tab]'));
    if (!bar) {
      bar = document.createElement('nav');
      bar.id = 'bk-bottomnav';
      bar.setAttribute('aria-label', 'Sections');
      document.body.appendChild(bar);
      bar.addEventListener('click', function (e) {
        var b = e.target.closest('button[data-i]');
        if (!b) return;
        var t = bar._tabs[+b.getAttribute('data-i')];
        if (t) t.click();
      });
    }
    bar.hidden = !tabs.length;
    var core = [],
      rest = [];
    tabs.forEach(function (t) {
      (CORE.indexOf(t.getAttribute('data-nav-tab')) >= 0 ? core : rest).push(t);
    });
    core.sort(function (a, b) {
      return CORE.indexOf(a.getAttribute('data-nav-tab')) - CORE.indexOf(b.getAttribute('data-nav-tab'));
    });
    bar._tabs = core;
    bar._rest = rest;
    var html =
      core
        .map(function (t, i) {
          var id = t.getAttribute('data-nav-tab'),
            on = t.classList.contains('on');
          return (
            '<button type="button" data-i="' +
            i +
            '"' +
            (on ? ' class="on" aria-current="page"' : '') +
            '><span>' +
            esc(label(t)) +
            '</span></button>'
          );
        })
        .join('') +
      (rest.length
        ? '<button type="button" data-bk-more-open="1" aria-haspopup="dialog"' +
          (rest.some(function (t) {
            return t.classList.contains('on');
          })
            ? ' class="on"'
            : '') +
          '><span>More</span></button>'
        : '');
    if (bar._html !== html) {
      bar.innerHTML = html;
      bar._html = html;
    }
    /* the "More" button sits in the flow row beside undo / redo */
    var right = f.querySelector('.bk-flow .bk-flow-right');
    if (right && !right.querySelector('[data-bk-more-open]')) {
      var m = document.createElement('button');
      m.type = 'button';
      m.className = 'bk-btn bk-more-open';
      m.setAttribute('data-bk-more-open', '1');
      m.setAttribute('aria-label', 'More actions');
      m.setAttribute('aria-haspopup', 'dialog');
      m.textContent = '⋯';
      right.appendChild(m);
    }
  }

  function openMore() {
    var f = frame();
    if (!f) return;
    closeMore();
    var items = [],
      bar = document.getElementById('bk-bottomnav');
    ((bar && bar._rest) || []).forEach(function (t) {
      items.push({ t: label(t), el: t, sec: 1 });
    });
    var menu = f.querySelector('.bk-flow .bk-menu-btn');
    if (menu) items.push({ t: 'All sheets', el: menu });
    [].forEach.call(f.querySelectorAll('.bk-ribbon .rb-cmds .rb-c'), function (c) {
      items.push({ t: label(c), el: c });
    });
    var o = document.createElement('div');
    o.id = 'bk-more-sheet';
    o.setAttribute('role', 'dialog');
    o.setAttribute('aria-modal', 'true');
    o.setAttribute('aria-label', 'More actions');
    o.innerHTML =
      '<div class="bk-more-scrim" data-bk-more-close="1"></div><div class="bk-more-panel"><div class="bk-more-grip"></div>' +
      items
        .map(function (it, i) {
          return (
            (it.sec && !(items[i - 1] && items[i - 1].sec) ? '<div class="bk-more-h">Sections</div>' : '') +
            (!it.sec && (i === 0 || items[i - 1].sec) ? '<div class="bk-more-h">Actions</div>' : '') +
            '<button type="button" data-i="' +
            i +
            '">' +
            esc(it.t) +
            '</button>'
          );
        })
        .join('') +
      '<button type="button" class="bk-more-cancel" data-bk-more-close="1">Close</button></div>';
    o._items = items;
    document.body.appendChild(o);
    o.addEventListener('click', function (e) {
      if (e.target.closest('[data-bk-more-close]')) {
        closeMore();
        return;
      }
      var b = e.target.closest('button[data-i]');
      if (!b) return;
      var it = o._items[+b.getAttribute('data-i')];
      closeMore();
      if (it && it.el) it.el.click();
    });
    var first = o.querySelector('button[data-i]');
    if (first) first.focus();
  }
  function closeMore() {
    var o = document.getElementById('bk-more-sheet');
    if (o) o.remove();
  }
  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-bk-more-open]')) openMore();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeMore();
  });

  var q = 0;
  function sched() {
    if (q) return;
    q = requestAnimationFrame(function () {
      q = 0;
      try {
        build();
      } catch (e) {}
    });
  }
  function start() {
    var v = document.getElementById('viewport');
    if (!v) {
      setTimeout(start, 200);
      return;
    }
    new MutationObserver(sched).observe(v, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class']
    });
    sched();
  }
  start();
})();
