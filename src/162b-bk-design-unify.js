/* ONE DESIGN LANGUAGE, the parts CSS cannot do: each panel header (table caption, card head) and each top-nav tab gets the
   editor's letter icon, and the sidebar collapses to a strip of group letters (button in the rail, or the [ key; remembered). */
(function () {
  'use strict';
  var KEY = 'bk.railCollapsed',
    html = document.documentElement;
  function letter(t) {
    var m = /[A-Za-z0-9]/.exec(String(t || ''));
    return m ? m[0].toUpperCase() : '•';
  }
  function store(v) {
    try {
      if (v) localStorage.setItem(KEY, '1');
      else localStorage.removeItem(KEY);
    } catch (e) {}
  }
  function stored() {
    try {
      return localStorage.getItem(KEY) === '1';
    } catch (e) {
      return false;
    }
  }
  function setCollapsed(v) {
    html.classList.toggle('bk-rail-collapsed', !!v);
    store(v);
    var b = document.querySelector('.bk-rail-toggle');
    if (b) {
      b.textContent = v ? '›' : '‹';
      b.title = (v ? 'Expand' : 'Collapse') + ' the sidebar ([)';
      b.setAttribute('aria-expanded', v ? 'false' : 'true');
    }
  }
  window.bkRailCollapse = function (v) {
    setCollapsed(v === undefined ? !html.classList.contains('bk-rail-collapsed') : v);
  };
  function icons(root) {
    /* the letter is an attribute drawn by CSS (::before), so no text is added to the headers and nothing that reads them changes */
    [].forEach.call(
      root.querySelectorAll('table.fin > caption, .card-head, .bk-sx-card > .bk-sx-title, .pf-card > .t'),
      function (h) {
        if (h.hasAttribute('data-ic') || h.closest('.ae')) return;
        h.setAttribute('data-ic', letter(h.textContent));
      }
    );
    [].forEach.call(root.querySelectorAll('.tabnav-primary .grp-btn .sw'), function (sw) {
      if (!sw.hasAttribute('data-ic')) sw.setAttribute('data-ic', letter(sw.parentNode.textContent));
    });
  }
  /* EVERY PERCENTAGE IS SHOWN WITH TWO DECIMALS ("12%" and "12.0%" both read 12.00%). One rule for every sheet, chart label, input unit and the PDF summary. */
  function pct2(str) {
    return String(str).replace(/(?<![A-Za-z0-9_.])(\d[\d,]*)(\.\d+)?(\s?%)(?![\w])/g, function (m, i, d, pc) {
      if (d && d.length === 3) return m;
      var n = parseFloat(i.replace(/,/g, '') + (d || ''));
      if (!isFinite(n)) return m;
      var f = n.toFixed(2);
      if (i.indexOf(',') >= 0)
        f = f.replace(/^(\d+)/, function (x) {
          return x.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
        });
      return f + pc;
    });
  }
  window.bkPct2Text = pct2;
  window.bkPct2Html = function (html) {
    var inSkip = false;
    return String(html)
      .split(/(<[^>]*>)/)
      .map(function (seg) {
        if (seg.charAt(0) === '<') {
          var m = /^<\s*(\/?)\s*(style|script)\b/i.exec(seg);
          if (m) inSkip = !m[1];
          return seg;
        }
        return inSkip ? seg : pct2(seg);
      })
      .join('');
  };
  function pctDom(root) {
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null),
      n,
      hits = [];
    while ((n = w.nextNode())) {
      if (n.nodeValue.indexOf('%') < 0) continue;
      var pe = n.parentNode;
      if (!pe || /^(SCRIPT|STYLE|TEXTAREA|OPTION)$/.test(pe.tagName) || pe.isContentEditable) continue;
      hits.push(n);
    }
    hits.forEach(function (t) {
      var v = pct2(t.nodeValue);
      if (v !== t.nodeValue) t.nodeValue = v;
    });
    [].forEach.call(root.querySelectorAll('input[type=text],input[type=number],input:not([type])'), function (el) {
      if (document.activeElement === el) return;
      var v = el.value;
      if (!v) return;
      var unitPct =
        /%/.test(v) ||
        (el.parentNode &&
          [].some.call(el.parentNode.querySelectorAll(':scope > .bk-sfx'), function (x) {
            return x.textContent.trim() === '%';
          }));
      if (!unitPct) return;
      var nv = /%/.test(v) ? pct2(v) : /^-?\d+(\.\d+)?$/.test(v.trim()) ? parseFloat(v).toFixed(2) : v;
      if (nv !== v && el.type !== 'number') el.value = nv;
      else if (nv !== v && el.type === 'number') {
        el.value = nv;
      }
    });
  }
  /* plain analysis tables (class bk-stk) label every figure with its column heading, so the phone layout can stack them */
  /* EMPTY-STATE CONVENTION (display only - no value is changed): a dash is "no value entered / nothing in this period"; "Unavailable" is "cannot be calculated yet"; "N/A" is "does not apply to this deal"; a real zero is always shown as a number ($0, 0.00%). Each kind gets its own tint so they are never read as the same thing. */
  function emptyKinds(root) {
    [].forEach.call(root.querySelectorAll('td, .kv-v, .bk-snap td, .meta-strip .v'), function (c) {
      if (c.children.length) return;
      var t = (c.textContent || '').trim(),
        k = '';
      if (!t && c.matches('.meta-strip .v')) k = 'unset';
      else if (/^[-\u2013\u2014]$/.test(t)) k = 'blank';
      else if (/^n\/a$/i.test(t)) k = 'na';
      else if (/^(unavailable|not available)$/i.test(t)) k = 'unavail';
      if (k) {
        if (c.getAttribute('data-bk-v') !== k) c.setAttribute('data-bk-v', k);
      } else if (c.hasAttribute('data-bk-v')) c.removeAttribute('data-bk-v');
    });
  }
  /* status chips get a kind from their words, so INPUT (light blue), NOT APPLIED / N/A (grey) and the rest can be colored apart without touching the code that writes them */
  function chipKinds(root) {
    [].forEach.call(root.querySelectorAll('.status-chip'), function (c) {
      var t = (c.textContent || '').trim().toUpperCase(),
        k = '';
      if (t === 'INPUT') k = 'input';
      else if (/^(NOT APPLIED|N\/A|NOT APPLICABLE)$/.test(t)) k = 'na';
      else if (t === 'OPTIONAL') k = 'optional';
      if (k) {
        if (c.getAttribute('data-bk-chip') !== k) c.setAttribute('data-bk-chip', k);
      } else if (c.hasAttribute('data-bk-chip')) c.removeAttribute('data-bk-chip');
    });
  }
  /* a choice with nothing stored shows "Select..." instead of silently displaying its first option, so a cleared deal does not look filled in */
  function selectBlanks(root) {
    var st;
    try {
      st = bkLoad();
    } catch (e) {
      return;
    }
    if (!st) return;
    [].forEach.call(root.querySelectorAll('select[onchange]'), function (sel) {
      if (sel.getAttribute('data-bk-blank') === '1') return;
      var m = /(?:bkEdSet|bkSetField|bkSetConvention|bkIOToggleSet)\('([A-Za-z0-9_]+)'/.exec(
        sel.getAttribute('onchange') || ''
      );
      if (!m) return;
      var k = m[1];
      if (/^(dealType|scenarioCase|cv)/.test(k)) return;
      var v = st[k];
      if (!(v === '' || v == null)) return;
      if (
        [].some.call(sel.options, function (o) {
          return o.value === '';
        })
      ) {
        if (sel.value !== '') sel.value = '';
        return;
      }
      var o = document.createElement('option');
      o.value = '';
      o.textContent = 'Select...';
      sel.insertBefore(o, sel.firstChild);
      sel.value = '';
      sel.setAttribute('data-bk-blank', '1');
    });
  }
  function stkLabels(root) {
    [].forEach.call(root.querySelectorAll('table.bk-stk'), function (t) {
      var hr = t.tHead && t.tHead.rows[0];
      if (!hr) return;
      var hs = [].map.call(hr.cells, function (c) {
        var i = c.querySelector('input');
        return c.textContent.trim() || (i ? i.value : '');
      });
      [].forEach.call(t.tBodies, function (tb) {
        [].forEach.call(tb.rows, function (r) {
          var col = 0;
          [].forEach.call(r.cells, function (c) {
            if (c.colSpan === 1 && !c.hasAttribute('data-l') && hs[col]) c.setAttribute('data-l', hs[col]);
            col += c.colSpan;
          });
        });
      });
    });
  }
  /* a number cell is right-aligned, whatever column rule marked it left (set inline so no stylesheet order can undo it) */
  function numRight(root) {
    [].forEach.call(root.querySelectorAll('td[contenteditable="true"][data-bk-dl="1"]'), function (td) {
      td.removeAttribute('data-bk-dl');
      td.style.setProperty('text-align', 'right', 'important');
    }); /* a typed date is an editable value: right-aligned (the left rule is for dates that are read) */
    [].forEach.call(root.querySelectorAll('td.bk-a-num[data-bk-col="left"]'), function (td) {
      if (td.style.getPropertyValue('text-align') !== 'right') td.style.setProperty('text-align', 'right', 'important');
    });
  }
  /* an annual table (Year 1..5, Total) gets equal-width figure columns on a wide screen, so the columns of one table, and of the tables above and below it, share a rhythm */
  function yearCols(root) {
    [].forEach.call(root.querySelectorAll('table.fin:not(.bk-yrs):not([data-bk-yrs-no])'), function (t) {
      var h = t.tHead && t.tHead.rows[0];
      if (!h || h.cells.length < 4 || h.cells.length > 8) return;
      var ok = true;
      for (var i = 1; i < h.cells.length; i++) {
        if (!/^(year\s*\d+|y\d+|total|close|\d{4})$/i.test(h.cells[i].textContent.trim())) {
          ok = false;
          break;
        }
      }
      if (!ok) return;
      t.classList.add('bk-yrs');
      /* equal columns only when every figure still fits its column; otherwise the table keeps its natural widths */
      if (
        window.innerWidth >= 761 &&
        [].some.call(t.querySelectorAll('td,th'), function (c) {
          return c.scrollWidth > c.clientWidth + 1;
        })
      ) {
        t.classList.remove('bk-yrs');
        t.setAttribute('data-bk-yrs-no', '1');
      }
    });
  }
  /* a column that holds status chips is centred, header and cells alike */
  function chipCols(root) {
    [].forEach.call(root.querySelectorAll('table'), function (t) {
      var cols = {};
      [].forEach.call(t.rows, function (r) {
        [].forEach.call(r.cells, function (c) {
          if (c.tagName === 'TH' || c.colSpan !== 1) return;
          var k = c.cellIndex,
            o = cols[k] || (cols[k] = { chip: 0, other: 0 }),
            ch = c.querySelector('.status-chip'),
            tx = c.textContent.trim();
          if (!tx) return;
          if (ch && tx === ch.textContent.trim()) o.chip++;
          else o.other++;
        });
      });
      Object.keys(cols).forEach(function (k) {
        var o = cols[k];
        if (!o.chip || o.chip < 0.6 * (o.chip + o.other)) return;
        [].forEach.call(t.rows, function (r) {
          var c = r.cells[k];
          if (c && c.colSpan === 1) {
            c.classList.add('bk-col-chip');
            if (c.style.getPropertyValue('text-align') !== 'center')
              c.style.setProperty('text-align', 'center', 'important');
            if (c.tagName === 'TH') {
              c.classList.remove('bk-h-l', 'bk-h-r');
              c.classList.add('bk-h-c');
            }
          }
        });
      });
    });
  }
  /* a figure with a unit beside its box ("12.00 %"): the unit gets a fixed slot inside the cell, and every box in that column gets the same slot, so the figures end on one line and nothing spills across the column border */
  function sfxSlots(root) {
    var UNIT = /^\s*(%|x|bps|yrs?|years|mo|months|SF|psf|\$)\s*$/i;
    var tailOf = function (inp) {
      var out = [],
        n = inp.nextSibling;
      while (n) {
        if (
          n.nodeType === 1 &&
          (n.classList.contains('bk-sfx') ||
            /^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(n.tagName) ||
            n.querySelector('input,select,textarea,button'))
        )
          break;
        if (n.nodeType === 3 || n.nodeType === 1) out.push(n);
        n = n.nextSibling;
      }
      return out;
    };
    [].forEach.call(root.querySelectorAll('table.fin'), function (t) {
      var cols = {};
      [].forEach.call(t.rows, function (r) {
        [].forEach.call(r.cells, function (c) {
          if (c.colSpan !== 1 || c.tagName === 'TH') return;
          var ip = c.querySelector(':scope > input:not([type=checkbox]):not([type=radio])');
          if (!ip) return;
          if (
            c.querySelector(':scope > .bk-sfx') ||
            UNIT.test(
              tailOf(ip)
                .map(function (n) {
                  return n.textContent;
                })
                .join('')
            )
          )
            cols[c.cellIndex] = 1;
        });
      });
      Object.keys(cols).forEach(function (k) {
        [].forEach.call(t.rows, function (r) {
          var c = r.cells[k];
          if (!c || c.colSpan !== 1 || c.querySelector(':scope > .bk-sfx')) return;
          var inp = c.querySelector(':scope > input:not([type=checkbox]):not([type=radio])');
          if (!inp) return;
          var tail = tailOf(inp),
            txt = tail
              .map(function (n) {
                return n.textContent;
              })
              .join('');
          if (txt.trim() && !UNIT.test(txt)) return;
          tail.forEach(function (n) {
            n.parentNode.removeChild(n);
          });
          var sp = document.createElement('span');
          sp.className = 'bk-sfx';
          sp.textContent = txt.trim();
          c.appendChild(sp);
          c.classList.add('bk-has-sfx');
          inp.classList.add('bk-sfx-in');
        });
      });
    });
  }
  /* every column header takes the alignment of the cells under it: the dominant computed alignment of the column's body cells */
  /* ALIGNMENT RULES, one set for every table: the metric name on the left, a value (number, money, percent, multiple) on the right, a status chip in the middle, notes and units on the left.
   Columns that are already centered on purpose (heat grids, hurdle columns) are left alone; what is changed is a lone chip that is not centered and a value that is left aligned. */
  function colNum(t, i) {
    var n = 0,
      k = 0;
    [].forEach.call(t.rows, function (r) {
      var c = r.cells[i];
      if (!c || r.parentNode === t.tHead || c.colSpan !== 1) return;
      var x = c.textContent.replace(/\s+/g, ' ').trim();
      if (!x) return;
      k++;
      if (/^\(?[-\u2212+]?\$?\(?[\d,]+(\.\d+)?\)?\s?(%|x|bps|M|K|yrs?|years|mo|SF)?\)?$/i.test(x)) n++;
    });
    return k >= 2 && n / k >= 0.7;
  }
  function colChip(t, i) {
    var n = 0,
      k = 0;
    [].forEach.call(t.rows, function (r) {
      var c = r.cells[i];
      if (!c || r.parentNode === t.tHead || c.colSpan !== 1) return;
      if (!c.textContent.trim()) return;
      k++;
      if (c.querySelector('.status-chip')) n++;
    });
    return k >= 2 && n / k >= 0.5;
  }
  /* a column headed Units whose cells are sentences is Notes; a date is always left aligned; the Lease End and Assumptions text columns sit right, as the owner asked */
  function alignText(root) {
    var DATE =
      /^(\d{1,2}\/\d{1,2}\/\d{2,4}|\d{4}-\d{2}-\d{2}|[A-Z][a-z]{2,8}\.? \d{1,2},? \d{4}|[A-Z][a-z]{2} \d{4}|Dec-\d{4}|\d{1,2}\/\d{4})$/;
    [].forEach.call(root.querySelectorAll('table'), function (t) {
      if (t.classList.contains('bk-sx-heat')) return;
      var hr = t.tHead && t.tHead.rows.length ? t.tHead.rows[t.tHead.rows.length - 1] : null;
      [].forEach.call(t.rows, function (r) {
        if (r.parentNode === t.tHead) return;
        [].forEach.call(r.cells, function (c) {
          if (c.colSpan !== 1) return;
          var x = c.textContent.replace(/\s+/g, ' ').trim();
          if (
            x &&
            DATE.test(x) &&
            c.getAttribute('data-bk-dl') !== '1' &&
            c.getAttribute('contenteditable') !== 'true' &&
            !/^input/.test(c.getAttribute('data-bk-kind') || '')
          ) {
            /* a date you type is an editable value: right-aligned like every other (the left rule is for dates that are read) */ c.style.setProperty(
              'text-align',
              'left',
              'important'
            );
            c.setAttribute('data-bk-dl', '1');
            if (hr && hr.cells[c.cellIndex]) hr.cells[c.cellIndex].style.setProperty('text-align', 'left', 'important');
          }
        });
      });
      if (!hr) return;
      [].forEach.call(hr.cells, function (h, i) {
        var tx = h.textContent.replace(/\s+/g, ' ').trim();
        if (/^Units$/i.test(tx)) {
          var cells = [].filter
            .call(t.rows, function (r) {
              return r.parentNode !== t.tHead && r.cells[i];
            })
            .map(function (r) {
              return r.cells[i].textContent.trim();
            })
            .filter(Boolean);
          if (
            cells.length &&
            cells.filter(function (v) {
              return v.length > 13 || /\s\w+\s\w+/.test(v);
            }).length /
              cells.length >
              0.5
          )
            h.textContent = 'Notes';
        }
        if (/^(Lease End|Assumptions)$/i.test(tx)) {
          [].forEach.call(t.rows, function (r) {
            var c = r.cells[i];
            if (c && r.parentNode !== t.tHead && !DATE.test(c.textContent.trim()))
              c.style.setProperty('text-align', 'right', 'important');
          });
          h.style.setProperty('text-align', 'right', 'important');
        }
      });
    });
  }
  function alignRules(root) {
    var NUM = /^\(?[-\u2212+]?\$?\(?[\d,]+(\.\d+)?\)?\s?(%|x|bps|M|K|yrs?|years|mo|SF)?\)?$/i;
    [].forEach.call(root.querySelectorAll('table'), function (t) {
      if (t.classList.contains('bk-sx-heat')) return;
      [].forEach.call(t.rows, function (r) {
        [].forEach.call(r.cells, function (c) {
          if (c.tagName === 'TH' || c.colSpan !== 1 || !c.offsetWidth) return;
          var tx = c.textContent.replace(/\s+/g, ' ').trim();
          if (!tx) return;
          var ch = c.querySelector('.status-chip'),
            al = getComputedStyle(c).textAlign;
          if (c.cellIndex === 0 && !(ch && tx.length < 30)) return;
          if (ch && (tx === ch.textContent.replace(/\s+/g, ' ').trim() || tx.length < 30) && colChip(t, c.cellIndex)) {
            if (!/center/.test(al)) {
              c.classList.add('bk-col-chip');
              c.style.setProperty('text-align', 'center', 'important');
            }
          } else if (!ch && NUM.test(tx) && /left|start/.test(al) && colNum(t, c.cellIndex)) {
            c.style.setProperty('text-align', 'right', 'important');
          }
        });
      });
      /* a column header sits the way its figures sit */
      var hr = t.tHead && t.tHead.rows.length ? t.tHead.rows[t.tHead.rows.length - 1] : null;
      if (!hr) return;
      [].forEach.call(hr.cells, function (h, i) {
        if (i === 0 || h.colSpan !== 1) return;
        var body = [].filter.call(t.rows, function (r) {
          return r.parentNode !== t.tHead && r.cells[i] && r.cells[i].colSpan === 1 && r.cells[i].textContent.trim();
        });
        if (body.length < 2) return;
        var nums = body.filter(function (r) {
            var x = r.cells[i].textContent.replace(/\s+/g, ' ').trim();
            return NUM.test(x);
          }).length,
          want = nums / body.length > 0.7 ? 'right' : null;
        if (!want) return;
        var got = getComputedStyle(h).textAlign;
        if (!/right|end/.test(got) && /right|end/.test(getComputedStyle(body[0].cells[i]).textAlign))
          h.style.setProperty('text-align', 'right', 'important');
      });
    });
  }
  function alignHeads(root) {
    [].forEach.call(root.querySelectorAll('table.fin'), function (t) {
      var heads = [].filter.call(t.rows, function (r) {
        return (
          r.parentNode.tagName === 'THEAD' ||
          (r.cells.length &&
            [].every.call(r.cells, function (c) {
              return c.tagName === 'TH';
            }))
        );
      });
      if (!heads.length) return;
      var body = [].filter
        .call(t.rows, function (r) {
          return heads.indexOf(r) < 0 && r.cells.length > 1;
        })
        .slice(0, 14);
      if (!body.length) return;
      heads.forEach(function (hr) {
        [].forEach.call(hr.cells, function (th) {
          if (th.colSpan !== 1 || th.classList.contains('bk-col-chip')) return;
          var i = th.cellIndex,
            n = { l: 0, r: 0, c: 0 },
            tot = 0;
          body.forEach(function (r) {
            var td = r.cells[i];
            if (!td || td.colSpan !== 1 || (!td.textContent.trim() && !td.querySelector('input,select'))) return;
            var a = getComputedStyle(td).textAlign;
            tot++;
            if (a === 'right' || a === 'end') n.r++;
            else if (a === 'center') n.c++;
            else n.l++;
          });
          if (tot < 2) return;
          var k = n.r >= n.c && n.r >= n.l ? 'r' : n.c >= n.l ? 'c' : 'l';
          if (n[k] / tot < 0.6) return;
          ['bk-h-l', 'bk-h-r', 'bk-h-c'].forEach(function (c) {
            th.classList.remove(c);
          });
          th.classList.add('bk-h-' + k);
          /* the header's text starts or ends where the figures under it do: measure the cells' own ink edge and pad the header to it */
          if (k !== 'c') {
            var thr = th.getBoundingClientRect(),
              offs = [];
            if (thr.width > 0) {
              body.forEach(function (r) {
                var td = r.cells[i];
                if (!td || td.colSpan !== 1) return;
                var el = td.querySelector('input:not([type=checkbox]),select'),
                  edge = null;
                if (el) {
                  var er = el.getBoundingClientRect(),
                    cs = getComputedStyle(el);
                  if (
                    er.width > 0 &&
                    (cs.textAlign === (k === 'r' ? 'right' : 'left') || (cs.textAlign === 'start' && k === 'l'))
                  )
                    edge =
                      k === 'r'
                        ? er.right - (parseFloat(cs.paddingRight) || 0) - (parseFloat(cs.borderRightWidth) || 0)
                        : er.left + (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.borderLeftWidth) || 0);
                } else if (td.textContent.trim()) {
                  var rg = document.createRange();
                  rg.selectNodeContents(td);
                  var rr = rg.getBoundingClientRect();
                  if (rr.width > 0) edge = k === 'r' ? rr.right : rr.left;
                }
                if (edge != null) offs.push(k === 'r' ? thr.right - edge : edge - thr.left);
              });
              if (offs.length >= 2) {
                offs.sort(function (a, b) {
                  return a - b;
                });
                var m = offs[Math.floor(offs.length / 2)];
                if (isFinite(m) && m >= 0 && m < 160)
                  th.style.setProperty(
                    k === 'r' ? 'padding-right' : 'padding-left',
                    Math.max(2, Math.round(m)) + 'px',
                    'important'
                  );
              }
            }
          }
        });
      });
    });
  }
  function rail() {
    var r = document.getElementById('rail');
    if (!r) return;
    if (!r.querySelector('.bk-rail-toggle')) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'bk-rail-toggle';
      b.onclick = function () {
        window.bkRailCollapse();
      };
      r.insertBefore(b, r.firstChild);
      setCollapsed(html.classList.contains('bk-rail-collapsed'));
    }
    [].forEach.call(r.querySelectorAll('.rail-group'), function (g) {
      var lab = g.querySelector('.rail-group-label');
      if (!lab) return;
      g.classList.toggle('has-active', !!g.querySelector('.rail-item.active'));
      var it = g.querySelector('.rail-item'),
        name = (lab.querySelector('span') || lab).textContent;
      if (!lab.hasAttribute('data-ic')) {
        lab.setAttribute('data-ic', letter(name));
        lab.title = name;
        if (it) lab.style.setProperty('--rg-color', getComputedStyle(it).getPropertyValue('--gid-color') || '');
      }
      if (!lab.__bkRg) {
        lab.__bkRg = 1;
        /* collapsed: the group's letter opens the sidebar on that group */
        lab.addEventListener(
          'click',
          function (e) {
            if (!html.classList.contains('bk-rail-collapsed')) return;
            e.stopPropagation();
            e.preventDefault();
            setCollapsed(false);
            g.classList.remove('pl-collapsed');
            g.scrollIntoView({ block: 'nearest' });
          },
          true
        );
      }
    });
  }
  /* Every input, select and text area has a name a screen reader can say. Most sit in table rows where the row label and the column heading are plain text beside them, not linked to them:
   a control that has no name of its own is named "row label, column heading" (or by the label printed beside it in a form). Only the aria-label attribute is set, so nothing changes on screen,
   and a control that already has a label, aria-label, aria-labelledby or title is left alone. */
  function ctlText(t) {
    return String(t || '')
      .replace(/[\u24D8\u2139\u25B6\u25C0\u25B8\u25BE]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 70);
  }
  function ctlColHead(table, td) {
    var idx = 0;
    [].some.call(td.parentElement.cells, function (c) {
      if (c === td) return true;
      idx += c.colSpan || 1;
      return false;
    });
    var rows = table.tHead ? [].slice.call(table.tHead.rows) : [];
    if (!rows.length) {
      var r0 = table.rows[0];
      if (
        r0 &&
        r0.cells.length &&
        [].every.call(r0.cells, function (c) {
          return c.tagName === 'TH';
        })
      )
        rows = [r0];
    }
    for (var i = rows.length - 1; i >= 0; i--) {
      var pos = 0,
        hit = null;
      [].forEach.call(rows[i].cells, function (c) {
        var sp = c.colSpan || 1;
        if (idx >= pos && idx < pos + sp) hit = c;
        pos += sp;
      });
      if (hit && ctlText(hit.textContent)) return ctlText(hit.textContent);
    }
    return '';
  }
  function ctlName(e) {
    var td = e.closest('td,th'),
      table = td && td.closest('table');
    if (td && table) {
      var c0 = td.parentElement.cells[0],
        row = '',
        sub = '',
        head = ctlColHead(table, td);
      if (c0 && c0 !== td) {
        var cl = c0.cloneNode(true),
          subs = [].slice.call(cl.querySelectorAll('.bk-sub,.sub,small,.hint,.ae-hint,.dim,.muted'));
        sub = ctlText(
          subs
            .map(function (n) {
              return n.textContent;
            })
            .join(' ')
        );
        subs.forEach(function (n) {
          n.remove();
        });
        var bd = cl.querySelector('b,strong'),
          bt = bd ? ctlText(bd.textContent) : '';
        if (bt) {
          var rest = ctlText(cl.textContent.replace(bd.textContent, ''));
          row = bt;
          if (rest) sub = (sub ? sub + ' ' : '') + rest;
        } else row = ctlText(cl.textContent);
      }
      e.__bkSub = sub;
      if (row && head && head.toLowerCase() !== row.toLowerCase()) return row + ', ' + head;
      return row || head || '';
    }
    var box = e.closest('.ae-form > div'),
      lab =
        box && box.previousElementSibling && box.previousElementSibling.tagName === 'LABEL'
          ? box.previousElementSibling
          : null;
    if (!lab && e.parentElement) {
      lab = e.parentElement.querySelector(':scope > label');
      if (!lab && e.parentElement.previousElementSibling && e.parentElement.previousElementSibling.tagName === 'LABEL')
        lab = e.parentElement.previousElementSibling;
    }
    var t = lab ? ctlText(lab.textContent) : '';
    if (t) return e.type === 'range' ? t + ' (slider)' : t;
    return ctlText(e.getAttribute('placeholder') || e.getAttribute('name') || '');
  }
  function nameControls(v) {
    [].forEach.call(v.querySelectorAll('input:not([type=hidden]), select, textarea'), function (e) {
      var own =
        e.hasAttribute('aria-labelledby') ||
        e.getAttribute('title') ||
        e.closest('label') ||
        (e.id && document.querySelector('label[for="' + (window.CSS && CSS.escape ? CSS.escape(e.id) : e.id) + '"]')) ||
        (e.hasAttribute('aria-label') && !e.hasAttribute('data-bk-aria'));
      if (own) return;
      e.__bkSub = '';
      var n = ctlName(e);
      if (n) {
        if (e.getAttribute('aria-label') !== n) e.setAttribute('aria-label', n);
        e.setAttribute('data-bk-aria', '1');
        if (e.__bkSub) e.setAttribute('aria-description', e.__bkSub);
      }
    });
  }
  var queued = false;
  /* a cell filled with a heat color (sensitivity grids and the like) keeps type that reads on it: whichever of near-black or white has more contrast with the fill, whenever the
   theme's own type color would fall short (light type from the night palette on a pale or mid-tone fill) */
  function heatInk(v) {
    var lum = function (c) {
      var m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?/.exec(c);
      if (!m || (m[4] !== undefined && +m[4] < 0.5)) return null;
      var f = function (x) {
        x /= 255;
        return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
      };
      return 0.2126 * f(+m[1]) + 0.7152 * f(+m[2]) + 0.0722 * f(+m[3]);
    };
    var ratio = function (a, b) {
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    };
    [].forEach.call(v.querySelectorAll('td[style*="background"], th[style*="background"]'), function (td) {
      if (td.getAttribute('data-bk-heat')) {
        td.style.removeProperty('color');
        td.removeAttribute('data-bk-heat');
      }
      var cs = getComputedStyle(td),
        bl = lum(cs.backgroundColor),
        fl = lum(cs.color);
      if (bl == null || fl == null) return;
      if (ratio(bl, fl) < 3.2) {
        var dk = ratio(bl, 0.013),
          wh = ratio(bl, 1);
        td.style.setProperty('color', dk >= wh ? '#14202b' : '#ffffff', 'important');
        td.setAttribute('data-bk-heat', '1');
      }
    });
  }
  /* two-way sensitivity grids (first header holds "A \\ B"): centered cells with the same red-to-green fill as the heat map, scaled across the grid; the middle cell is neutral */
  function gridFill(root) {
    root.querySelectorAll('table.fin').forEach(function (t) {
      var h = t.querySelector('thead th');
      if (!h || !/\\/.test(h.textContent) || t.getAttribute('data-bk-gfill') === '1') return;
      var cells = [].slice.call(t.querySelectorAll('tbody td:not(:first-child)')),
        vals = cells.map(function (c) {
          var m = /-?\d+(?:\.\d+)?(?=%)/.exec(c.textContent);
          return m ? parseFloat(m[0]) : null;
        }),
        ok = vals.filter(function (x) {
          return x != null;
        });
      if (ok.length < 4) return;
      t.setAttribute('data-bk-gfill', '1');
      var mn = Math.min.apply(null, ok),
        mx = Math.max.apply(null, ok),
        srt = ok.slice().sort(function (a, b) {
          return a - b;
        }),
        mid = srt[Math.floor(srt.length / 2)];
      cells.forEach(function (c, i) {
        var x = vals[i];
        c.style.setProperty('text-align', 'center', 'important');
        if (x == null) return;
        var up = x >= mid,
          k = up ? (mx === mid ? 0 : (x - mid) / (mx - mid)) : mn === mid ? 0 : (mid - x) / (mid - mn);
        c.style.setProperty(
          'background',
          up
            ? 'rgba(70,160,110,' + (0.08 + 0.4 * k).toFixed(2) + ')'
            : 'rgba(205,85,70,' + (0.08 + 0.4 * k).toFixed(2) + ')',
          'important'
        );
      });
      t.querySelectorAll('thead th:not(:first-child)').forEach(function (th) {
        th.style.setProperty('text-align', 'center', 'important');
      });
    });
  }
  /* one-way sensitivity grids (first header "Assumption" or "Metric", rows Levered XIRR / MOIC, base in the middle column) and the Base case table (Downside / Base / Upside): the same red-to-green fill as the two-way grids, each row measured against its own base. Higher is better for both
   measures, so above base is green, below is red; the base itself and a row that does not move (the refinance grids today) stay uncolored. Fill only: no figure, label or alignment changes. */
  function oneWayFill(root) {
    root.querySelectorAll('table.fin').forEach(function (t) {
      if (t.getAttribute('data-bk-gfill') === '1') return;
      var h = t.querySelector('thead th'),
        hv = h ? h.textContent.trim() : '';
      if (hv !== 'Assumption' && hv !== 'Metric' && hv !== 'Case') return;
      var num = function (c) {
        var m = /-?\d+(?:\.\d+)?(?=[%x])/.exec(c.textContent);
        return m ? parseFloat(m[0]) : null;
      };
      var paint = function (c, x, base, mx, mn) {
        var up = x >= base,
          span = up ? mx - base : base - mn;
        if (x === base || !span) return;
        var k = Math.abs(x - base) / span;
        c.style.setProperty(
          'background',
          'rgba(' + (up ? '70,160,110' : '205,85,70') + ',' + (0.08 + 0.4 * k).toFixed(2) + ')',
          'important'
        );
      };
      var rows = [].slice.call(t.querySelectorAll('tbody tr')),
        done = false;
      if (hv === 'Case') {
        var base = rows.filter(function (r) {
          return /^Base$/i.test(r.cells[0].textContent.trim());
        })[0];
        if (!base) return;
        for (var ci = base.cells.length - 2; ci < base.cells.length; ci++) {
          var col = rows.map(function (r) {
              return r.cells[ci] ? num(r.cells[ci]) : null;
            }),
            b = num(base.cells[ci]);
          if (
            b == null ||
            col.some(function (x) {
              return x == null;
            })
          )
            continue;
          rows.forEach(function (r) {
            paint(r.cells[ci], num(r.cells[ci]), b, Math.max.apply(null, col), Math.min.apply(null, col));
          });
          done = true;
        }
      } else
        rows.forEach(function (r) {
          if (!/^Levered (XIRR|MOIC)/i.test(r.cells[0].textContent.trim())) return;
          var cs = [].slice.call(r.cells, 1),
            v = cs.map(num);
          if (
            v.length < 3 ||
            v.some(function (x) {
              return x == null;
            })
          )
            return;
          var b = v[Math.floor(v.length / 2)],
            mx = Math.max.apply(null, v),
            mn = Math.min.apply(null, v);
          cs.forEach(function (c, i) {
            paint(c, v[i], b, mx, mn);
          });
          done = true;
        });
      if (done) t.setAttribute('data-bk-gfill', '1');
    });
  }
  /* Scenario Drivers (Sensitivity): Downside and Upside headers carry the heat-map red and green, and a driver that is set (not 0.00) gets a thin bar of the same color on its input cell, so the rows in play stand out. The yellow input
   fill, the values and the Status labels are untouched (status labels are styled in src/209). Recomputed on every pass, so editing a value updates the bar. */
  function scenarioFill(root) {
    root.querySelectorAll('table.fin').forEach(function (t) {
      var ths = [].slice.call(t.querySelectorAll('thead th'));
      if (!ths.length || ths[0].textContent.trim() !== 'Driver') return;
      var txt = function (th) {
          return th.textContent.trim();
        },
        dn = ths.filter(function (x) {
          return txt(x) === 'Downside';
        })[0],
        up = ths.filter(function (x) {
          return txt(x) === 'Upside';
        })[0];
      if (!dn || !up) return;
      var RED = '205,85,70',
        GREEN = '70,160,110';
      dn.style.setProperty('background', 'rgba(' + RED + ',0.16)', 'important');
      up.style.setProperty('background', 'rgba(' + GREEN + ',0.20)', 'important');
      [
        [ths.indexOf(dn), RED],
        [ths.indexOf(up), GREEN]
      ].forEach(function (c) {
        [].forEach.call(t.querySelectorAll('tbody tr'), function (r) {
          var td = r.cells[c[0]],
            inp = td && td.querySelector('input');
          if (!inp) return;
          var v = parseFloat(String(inp.value).replace(/[^0-9.-]/g, ''));
          if (v) td.style.setProperty('box-shadow', 'inset 3px 0 0 rgba(' + c[1] + ',0.85)', 'important');
          else td.style.removeProperty('box-shadow');
        });
      });
    });
  }
  function run() {
    queued = false;
    var v = document.getElementById('viewport');
    if (v) {
      icons(v);
      emptyKinds(v);
      chipKinds(v);
      selectBlanks(v);
      chipCols(v);
      alignRules(v);
      alignText(v);
      gridFill(v);
      oneWayFill(v);
      scenarioFill(v);
      yearCols(v);
      numRight(v);
      stkLabels(v);
      sfxSlots(v);
      pctDom(v);
      alignHeads(v);
      heatInk(v);
      nameControls(v);
      setTimeout(function () {
        var w = document.getElementById('viewport');
        if (w) alignHeads(w);
      }, 450);
    }
    rail();
    var rl = document.getElementById('rail');
    if (rl) pctDom(rl);
    var ah = document.querySelector('.rail .bk-adv-head span');
    if (ah && ah.textContent.length > 14) {
      ah.title = ah.textContent;
      ah.textContent = 'Advanced';
    }
  }
  function later() {
    if (!queued) {
      queued = true;
      (window.requestAnimationFrame || setTimeout)(run);
    }
  }
  window.bkDesignRun = later;
  window.bkDesignRunNow =
    run; /* print preparation (src/167) re-runs the passes at once, under the layout it is about to measure */
  if (stored()) html.classList.add('bk-rail-collapsed');
  document.addEventListener('keydown', function (e) {
    if (e.key !== '[' || e.ctrlKey || e.metaKey || e.altKey) return;
    var t = e.target;
    if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
    window.bkRailCollapse();
  });
  /* The rail's groups fold: a click on a group name (its +/- box) opens or folds it (src/141), and the Advanced heading folds the advanced groups (src/124).
   An earlier rule swallowed these clicks in the capture phase to keep every group open; it is gone, so the tree's +/- boxes work again. */
  var rz;
  window.addEventListener('resize', function () {
    clearTimeout(rz);
    rz = setTimeout(function () {
      var w = document.getElementById('viewport');
      if (w) alignHeads(w);
    }, 200);
  });
  function start() {
    run();
    var mo = new MutationObserver(later);
    ['viewport', 'rail'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) mo.observe(el, { childList: true, subtree: true });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
