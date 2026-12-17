/* DEAL REVIEW (1.8, local part): comments on the deal and an IC approval step, each action recorded with who and when and a snapshot of the headline figures at that moment. Stored on the deal (s._collab), so it goes
   wherever the deal goes (cloud sync included). The change log of every input is Version History (already there). Sharing with roles needs the cloud tables: the page shows the roles and the draft migration
   (docs/BK_Capital_V36_Sharing_Migration.sql, approved by the owner; it is run by hand in the Supabase SQL editor, never by the app). Until it has been run the page says so; every signed-in user of the deal can act, and the actor is recorded. */
(function () {
  'use strict';
  if (typeof RENDERERS === 'undefined' || typeof bkLoad !== 'function') return;
  function safe(f, d) {
    try {
      var v = f();
      return v === undefined ? d : v;
    } catch (e) {
      return d;
    }
  }
  function esc(t) {
    return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function who() {
    var u = safe(function () {
      return window.bkAuthUser ? window.bkAuthUser() : null;
    }, null);
    return (u && u.email) || 'You (not signed in)';
  }
  function now() {
    return new Date().toISOString();
  }
  function when(t) {
    try {
      return new Date(t).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit'
      });
    } catch (e) {
      return t;
    }
  }
  function col(s) {
    var c = (s._collab = s._collab || {});
    c.comments = c.comments || [];
    c.events = c.events || [];
    c.status = c.status || 'Draft';
    return c;
  }
  function snap() {
    return safe(function () {
      var m = bkMonthlyReturns(),
        g = bkDealGate();
      return { irr: m.irr, moic: m.moic, verdict: g && g.verdict };
    }, {});
  }
  function put(c) {
    var s = bkLoad();
    s._collab = c;
    bkSave(s);
    if (typeof showSheet === 'function') showSheet('Deal Review');
  }
  window.bkCollabComment = function () {
    var t = document.getElementById('bk-cm-text'),
      a = document.getElementById('bk-cm-about');
    if (!t || !String(t.value).trim()) return;
    var s = bkLoad(),
      c = col(s);
    c.comments.push({
      id: Date.now().toString(36),
      by: who(),
      at: now(),
      text: String(t.value).trim().slice(0, 2000),
      about: a ? a.value : '',
      resolved: false
    });
    put(c);
  };
  window.bkCollabResolve = function (id) {
    var s = bkLoad(),
      c = col(s);
    c.comments.forEach(function (m) {
      if (m.id === id) {
        m.resolved = !m.resolved;
        m.resolvedBy = m.resolved ? who() : null;
      }
    });
    put(c);
  };
  window.bkCollabAct = function (act) {
    var s = bkLoad(),
      c = col(s),
      note = (document.getElementById('bk-ic-note') || {}).value || '';
    var next = { submit: 'Submitted for IC', approve: 'Approved', return: 'Returned for changes', reopen: 'Draft' }[
      act
    ];
    if (!next) return;
    if (act === 'return' && !String(note).trim()) {
      alert('Say what needs to change before returning the deal.');
      return;
    }
    c.events.push({ at: now(), by: who(), action: next, note: String(note).trim().slice(0, 1000), snap: snap() });
    c.status = next;
    put(c);
  };
  /* sharing: the deal's cloud row and its deal_shares rows (the table comes from the V36 migration) */
  function dealRow() {
    var code = (bkLoad() || {}).dealId;
    var f = window.bkFindDealByCode || (typeof bkFindDealByCode === 'function' ? bkFindDealByCode : null);
    if (!f || !code) return Promise.resolve(null);
    return f(code);
  }
  function sharesBox(html) {
    var e = document.getElementById('bk-shares');
    if (e) e.innerHTML = html;
  }
  function noTable(e) {
    return /deal_shares|PGRST20|404|relation|schema cache/i.test(
      String(e && (e.message || e.code || e)) + ' ' + (e && e.status)
    );
  }
  window.bkShareLoad = function () {
    if (typeof window.bkSb !== 'function' || !(window.bkAuthSignedIn && window.bkAuthSignedIn())) {
      sharesBox(
        '<div class="note-flag"><span>&#9432;</span><div>Sign in to share this deal. Sharing works through the cloud copy of the deal.</div></div>'
      );
      return;
    }
    dealRow()
      .then(function (d) {
        if (!d) {
          sharesBox(
            '<div class="note-flag"><span>&#9432;</span><div>This deal is not in the cloud yet. Save it to the cloud (Cloud Sync), then share it.</div></div>'
          );
          return;
        }
        return window
          .bkSb(
            'deal_shares?deal_id=eq.' +
              encodeURIComponent(d.id) +
              '&select=id,shared_with_email,role,created_at&order=created_at.asc'
          )
          .then(function (rows) {
            rows = rows || [];
            sharesBox(
              (rows.length
                ? '<table class="fin"><thead><tr><th class="rowlabel-h">Shared with</th><th style="text-align:left">Role</th><th></th></tr></thead><tbody>' +
                  rows
                    .map(function (r) {
                      return (
                        '<tr><td class="rowlabel">' +
                        esc(r.shared_with_email) +
                        '</td><td data-bk-align="text">' +
                        esc(r.role) +
                        '</td><td><button type="button" class="bk-btn" onclick="bkShareRemove(\'' +
                        r.id +
                        '\')">Remove</button></td></tr>'
                      );
                    })
                    .join('') +
                  '</tbody></table>'
                : '<p class="dim" style="margin:0 0 8px">Not shared with anyone yet.</p>') +
                '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><input id="bk-sh-email" type="email" placeholder="Email address" style="flex:1;min-width:220px"><select id="bk-sh-role"><option value="viewer">Viewer</option><option value="commenter">Commenter</option><option value="editor">Editor</option></select><button type="button" class="bk-btn" onclick="bkShareInvite()">Share</button></div><p class="dim" style="font-size:11px;margin:6px 0 0">The person signs in with this email to see the deal. You stay the owner.</p>'
            );
          });
      })
      .catch(function (e) {
        sharesBox(
          noTable(e)
            ? '<div class="note-flag"><span>&#9432;</span><div>Sharing is not switched on in this database yet. Run <code>docs/BK_Capital_V36_Sharing_Migration.sql</code> once in the Supabase SQL editor, then reload.</div></div>'
            : '<div class="note-flag"><span>&#9888;</span><div>Could not read the sharing list: ' +
                esc((e && e.message) || e) +
                '</div></div>'
        );
      });
  };
  window.bkShareInvite = function () {
    var em = String((document.getElementById('bk-sh-email') || {}).value || '')
        .trim()
        .toLowerCase(),
      role = (document.getElementById('bk-sh-role') || {}).value || 'viewer';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) {
      alert('Enter a valid email address.');
      return;
    }
    dealRow()
      .then(function (d) {
        if (!d) return;
        return window.bkSb('deal_shares?on_conflict=deal_id,shared_with_email', {
          method: 'POST',
          prefer: 'resolution=merge-duplicates,return=minimal',
          body: { deal_id: d.id, shared_with_email: em, role: role }
        });
      })
      .then(
        function () {
          window.bkShareLoad();
        },
        function (e) {
          alert('Could not share: ' + ((e && e.message) || e));
        }
      );
  };
  window.bkShareRemove = function (id) {
    if (!confirm('Stop sharing this deal with this person?')) return;
    window.bkSb('deal_shares?id=eq.' + encodeURIComponent(id), { method: 'DELETE' }).then(
      function () {
        window.bkShareLoad();
      },
      function (e) {
        alert('Could not remove: ' + ((e && e.message) || e));
      }
    );
  };
  var ROLES = [
    ['Owner', 'Everything, including who the deal is shared with.'],
    ['Editor', 'Changes inputs, comments, submits for IC.'],
    ['Commenter', 'Reads everything and comments.'],
    ['Viewer', 'Reads only.']
  ];
  RENDERERS['Deal Review'] = function () {
    var s = bkLoad() || {},
      c = col(JSON.parse(JSON.stringify(s))),
      o = {
        title: 'Deal Review',
        crumbs: 'Credit & IC',
        desc: 'Comments on the deal and the IC approval step, each recorded with who and when.',
        meta: {
          Property: s.name || '',
          'IC status': c.status,
          'Open comments': String(
            c.comments.filter(function (m) {
              return !m.resolved;
            }).length
          )
        },
        sidebar: ''
      };
    var cls = c.status === 'Approved' ? 'pass' : c.status === 'Returned for changes' ? 'fail' : '',
      btn = function (a, t, ghost) {
        return '<button type="button" class="bk-btn" onclick="bkCollabAct(\'' + a + '\')">' + t + '</button>';
      };
    var acts =
      c.status === 'Draft'
        ? btn('submit', 'Submit for IC')
        : c.status === 'Submitted for IC'
          ? btn('approve', 'Approve') + btn('return', 'Return for changes')
          : btn('reopen', 'Reopen as draft');
    var main =
      '<div class="tbl-wrap"><div class="card-head">IC status</div><div style="padding:12px 14px"><div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap"><span class="status-chip ' +
      cls +
      '">' +
      esc(c.status.toUpperCase()) +
      '</span><span style="flex:1"></span>' +
      acts +
      '</div>' +
      (c.status === 'Submitted for IC' || c.status === 'Draft'
        ? '<input id="bk-ic-note" type="text" maxlength="1000" placeholder="' +
          (c.status === 'Draft' ? 'Note to the committee (optional)' : 'Note (required to return)') +
          '" style="width:100%;margin-top:10px">'
        : '') +
      '</div></div>';
    var abouts = ['Whole deal', 'Property', 'Operations', 'Debt', 'Returns', 'Credit & IC', 'Reports']
      .map(function (a) {
        return '<option>' + a + '</option>';
      })
      .join('');
    main +=
      '<div class="tbl-wrap" style="margin-top:16px"><div class="card-head">Comments</div><div style="padding:12px 14px"><div style="display:flex;gap:8px;flex-wrap:wrap"><select id="bk-cm-about" aria-label="Comment about">' +
      abouts +
      '</select><input id="bk-cm-text" type="text" maxlength="2000" placeholder="Add a comment" style="flex:1;min-width:200px"><button type="button" class="bk-btn" onclick="bkCollabComment()">Comment</button></div>' +
      (c.comments.length
        ? '<table class="fin" style="margin-top:10px"><thead><tr><th class="rowlabel-h">Who and when</th><th style="text-align:left">About</th><th style="text-align:left">Comment</th><th></th></tr></thead><tbody>' +
          c.comments
            .slice()
            .reverse()
            .map(function (m) {
              return (
                '<tr' +
                (m.resolved ? ' style="opacity:.55"' : '') +
                '><td class="rowlabel">' +
                esc(m.by) +
                '<span class="dim" style="display:block;font-size:11px">' +
                esc(when(m.at)) +
                '</span></td><td data-bk-align="text">' +
                esc(m.about) +
                '</td><td data-bk-align="text" style="white-space:normal">' +
                esc(m.text) +
                '</td><td><button type="button" class="bk-btn" onclick="bkCollabResolve(\'' +
                m.id +
                '\')">' +
                (m.resolved ? 'Reopen' : 'Resolve') +
                '</button></td></tr>'
              );
            })
            .join('') +
          '</tbody></table>'
        : '<p class="dim" style="margin:10px 0 0">No comments yet.</p>') +
      '</div></div>';
    var P = function (v) {
      return isFinite(v) ? (v * 100).toFixed(2) + '%' : '—';
    };
    main +=
      '<div class="tbl-wrap" style="margin-top:16px"><div class="card-head">Approval history</div><div style="padding:12px 14px">' +
      (c.events.length
        ? '<table class="fin"><thead><tr><th class="rowlabel-h">Who and when</th><th style="text-align:left">Action</th><th>Levered IRR then</th><th style="text-align:left">Credit gate then</th><th style="text-align:left">Note</th></tr></thead><tbody>' +
          c.events
            .slice()
            .reverse()
            .map(function (e) {
              var sn = e.snap || {};
              return (
                '<tr><td class="rowlabel">' +
                esc(e.by) +
                '<span class="dim" style="display:block;font-size:11px">' +
                esc(when(e.at)) +
                '</span></td><td data-bk-align="text">' +
                esc(e.action) +
                '</td><td>' +
                P(sn.irr) +
                '</td><td data-bk-align="text">' +
                esc(sn.verdict || '—') +
                '</td><td data-bk-align="text" style="white-space:normal">' +
                esc(e.note || '') +
                '</td></tr>'
              );
            })
            .join('') +
          '</tbody></table>'
        : '<p class="dim" style="margin:0">Nothing submitted yet.</p>') +
      '</div></div>';
    main +=
      '<div class="tbl-wrap" style="margin-top:16px"><div class="card-head">Sharing</div><div style="padding:12px 14px"><table class="fin"><thead><tr><th class="rowlabel-h">Role</th><th style="text-align:left">Can</th></tr></thead><tbody>' +
      ROLES.map(function (r) {
        return '<tr><td class="rowlabel">' + r[0] + '</td><td data-bk-align="text">' + r[1] + '</td></tr>';
      }).join('') +
      '</tbody></table>' +
      '<div id="bk-shares" style="margin-top:12px"><span class="dim">Loading who this deal is shared with\u2026</span></div></div></div>';
    setTimeout(window.bkShareLoad, 60);
    o.main = main;
    return o;
  };
})();
