/* ON-DEMAND GUIDE (assistant). In Manual Underwriting, turning the header Guide on makes BK Capital read the whole project (bkCompletion, src/241) and direct the user to the next most important
   outstanding input: it opens that input's own page and spotlights the real box, says what is needed and why, and offers the guide's own suggestion (or says what the uploaded document did and did not give).
   It is not a second questionnaire and holds no rules of its own: the boxes are the model's boxes, a value is saved by the page's own handler (or by Use suggestion, an explicit click that writes the value
   the registry suggests), and every status, validation and dependency is the shared completion reading, re-read after each change.
   What it never does: change the project's saved mode (Manual / Guided Autopilot), reset progress, answers, skipped inputs or review findings, or write anything but the answer the user accepted and its
   own bookkeeping (_assist: the inputs skipped for now and the suggestions accepted). The user can go anywhere, go back, pause or turn it off at any time; the strip always says where they are and what is outstanding. */
(function(){
'use strict';
if(typeof RENDERERS === 'undefined' || typeof window.bkCompletion !== 'function' || typeof window.bkInputsGo !== 'function') return;
function esc(v){ return String(v == null ? '' : v).replace(/[&<>"]/g, function(c){ return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]; }); }
function safe(f, d){ try { var v = f(); return v === undefined ? d : v; } catch(e){ return d; } }
function active(){ return typeof window.bkHasActiveDeal === 'function' ? !!window.bkHasActiveDeal() : true; }
function dealKey(){ var s = safe(function(){ return bkLoad(); }, {}) || {}; return String(s.dealId || s.name || ''); }
var SK = function(){ return 'bk-assist:' + dealKey(); };
function stored(){ try { return JSON.parse(sessionStorage.getItem(SK()) || '{}') || {}; } catch(e){ return {}; } }
function store(o){ try { sessionStorage.setItem(SK(), JSON.stringify(o)); } catch(e){} }
var S = { expect:null, last:'' };
function isOn(){ return active() && !!stored().on; }
function isPaused(){ return !!stored().paused; }
function mode(){ var s = safe(function(){ return bkLoad(); }, {}) || {}; return s._guideMode === 'guide' ? 'guide' : 'manual'; }

/* ---- bookkeeping in the project (underscore: never counted as an assumption, never part of the fingerprint) */
function note(fn){ var s = safe(function(){ return bkLoad(); }, null); if(!s) return; s._assist = s._assist || {}; s._assist.skipped = s._assist.skipped || {}; s._assist.accepted = s._assist.accepted || {}; fn(s._assist, s); safe(function(){ bkSave(s); }); }

/* ---- actions */
window.bkAssistOn = function(){ if(!active()) return; var o = stored(); o.on = true; o.paused = false; store(o); window.bkAssistNext(true); paintToggle(); paint(true); };
window.bkAssistOff = function(){ var o = stored(); o.on = false; o.paused = false; store(o); S.expect = null; paintToggle(); paint(true); };
window.bkAssistPause = function(){ var o = stored(); o.paused = true; store(o); paint(true); };
window.bkAssistResume = function(){ var o = stored(); o.paused = false; store(o); paint(true); };
window.bkAssistNext = function(auto){ var c = window.bkCompletion(), n = c.next; if(!n){ S.expect = null; paint(true); return; } S.expect = n.k; window.bkInputsGo(n.k); setTimeout(function(){ paint(true); }, 350); };
window.bkAssistSkip = function(k){ note(function(a){ a.skipped[k] = true; }); window.bkAssistNext(); };
window.bkAssistUnskip = function(k){ note(function(a){ delete a.skipped[k]; }); paint(true); };
window.bkAssistUse = function(k){ var c = window.bkCompletion(); if(!c.next || c.next.k !== k || !c.next.suggest) return; var v = c.next.suggest.value;
  note(function(a, s){ s[k] = v; a.accepted[k] = { v:v, at:new Date().toISOString().slice(0, 10), from:c.next.suggest.from }; });
  /* accepting a suggestion is the user's confirmation: where the model keeps a default unconfirmed until then (the after-tax rates, the loan terms), it is confirmed through its own mechanism */
  if(window.BK_TAX_RATES && window.BK_TAX_RATES[k] && typeof window.bkTaxRateConfirm === 'function') safe(function(){ window.bkTaxRateConfirm(k); });
  else if(typeof window.bkModelDefaultStatus === 'function' && window.bkModelDefaultStatus(k) && typeof window.bkModelDefaultConfirm === 'function') safe(function(){ window.bkModelDefaultConfirm(k); });
  window.bkAssistNext(); };
window.bkAssistGo = function(k, sheet){ if(k) window.bkInputsGo(k); else if(sheet && typeof showSheet === 'function') showSheet(sheet); };
window.bkAssistSection = function(id){ var c = window.bkCompletion(), sec = c.sections.filter(function(x){ return x.id === id; })[0]; if(!sec) return; var m = sec.missing[0]; if(m) window.bkInputsGo(m.k); else if(sec.sheet && typeof showSheet === 'function') showSheet(sec.sheet); };
window.bkAssistActive = isOn;

/* ---- the header toggle: in a Manual project it is this assistant; in a Guided Autopilot project it is the autopilot's own pause / resume (the saved mode never changes) */
var tg = window.bkGuideToggle;
window.bkGuideToggle = function(){ if(active() && mode() === 'manual'){ if(isOn()) window.bkAssistOff(); else window.bkAssistOn(); return; } return typeof tg === 'function' ? tg.apply(this, arguments) : undefined; };
function paintToggle(){ var b = document.getElementById('pl-guide-toggle'); if(b && active() && mode() === 'manual') b.className = isOn() ? 'on' : ''; }

/* ---- the strip */
var ST = { completed:'✓', started:'◐', review:'!', notstarted:'○', optional:'·', na:'–' };
function chips(c){ return c.sections.map(function(x){ return '<button type="button" class="as-sec ' + x.status + '" onclick="bkAssistSection(\'' + esc(x.id) + '\')" title="' + esc(x.label + (x.total ? ': ' + x.entered + ' of ' + x.total + ' entered' : '')) + '"><i>' + ST[x.status] + '</i>' + esc(x.title) + '</button>'; }).join(''); }
function item(label, btn){ return '<li><span>' + esc(label) + '</span>' + btn + '</li>'; }
function goBtn(k, sheet){ return '<button type="button" class="as-go" onclick="bkAssistGo(' + (k ? '\'' + esc(k) + '\'' : 'null') + ',' + (sheet ? '\'' + esc(sheet) + '\'' : 'null') + ')">Go</button>'; }
function detail(c){ var h = '';
  var sk = c.skipped.length ? '<h5>Skipped for now (' + c.skipped.length + ')</h5><ul>' + c.skipped.map(function(k){ var r = c.missing.filter(function(m){ return m.k === k; })[0]; return item(r ? r.label : k, '<button type="button" class="as-go" onclick="bkAssistUnskip(\'' + esc(k) + '\')">Ask again</button>'); }).join('') + '</ul>' : '';
  h += '<h5>Missing inputs (' + c.missing.length + ')</h5>' + (c.missing.length ? '<ul>' + c.missing.slice(0, 8).map(function(m){ return item(m.label + ' · ' + m.step, goBtn(m.k)); }).join('') + (c.missing.length > 8 ? '<li class="more">and ' + (c.missing.length - 8) + ' more</li>' : '') + '</ul>' : '<p>None.</p>');
  h += '<h5>Invalid or inconsistent (' + c.invalid.length + ')</h5>' + (c.invalid.length ? '<ul>' + c.invalid.slice(0, 5).map(function(m){ return item(m.message, goBtn(m.fields[0], m.sheet)); }).join('') + '</ul>' : '<p>None.</p>');
  h += '<h5>Defaults to confirm (' + c.confirmations.length + ')</h5>' + (c.confirmations.length ? '<ul>' + c.confirmations.slice(0, 6).map(function(m){ return item(m.label + (m.note ? ' · ' + m.note : ''), goBtn(m.k)); }).join('') + (c.confirmations.length > 6 ? '<li class="more">and ' + (c.confirmations.length - 6) + ' more</li>' : '') + '</ul>' : '<p>None.</p>');
  h += '<h5>Review findings (' + c.findings.length + ')</h5>' + (c.findings.length ? '<ul>' + c.findings.slice(0, 6).map(function(f){ return item(f.title, goBtn(f.field || (f.fieldsOf && f.fieldsOf[0]), f.sheet)); }).join('') + (c.findings.length > 6 ? '<li class="more">and ' + (c.findings.length - 6) + ' more</li>' : '') + '</ul>' : '<p>None.</p>');
  return h + sk; }
function stripHtml(c){
  var cur = safe(function(){ return currentSheet; }, ''), n = c.next, here = c.sections.filter(function(x){ return x.sheet === cur; }), outstanding = here.reduce(function(t, x){ return t + x.missing.length; }, 0);
  var where = 'You are on <b>' + esc(cur) + '</b>' + (here.length ? ' (' + here.map(function(x){ return esc(x.title); }).join(', ') + ')' + (outstanding ? ': ' + outstanding + ' outstanding here' : ': nothing outstanding here') : '') + '.';
  var head = '<div class="as-h"><b>Guide</b><span class="as-pct">' + c.progress.entered + ' of ' + c.progress.total + ' inputs</span><span class="as-sub">' + c.progress.sectionsDone + ' of ' + c.progress.sections + ' sections complete · ' + c.counts.review + ' need review</span><div class="as-bar" role="progressbar" aria-valuenow="' + c.progress.pct + '" aria-valuemin="0" aria-valuemax="100"><i style="width:' + c.progress.pct + '%"></i></div>'
    + '<span class="as-btns"><button type="button" onclick="bkAssistPause()">Pause</button><button type="button" onclick="bkAssistOff()">Turn off</button></span></div>';
  var body;
  if(!n){ body = '<div class="as-next"><b>Nothing outstanding.</b> ' + (c.skipped.length ? c.skipped.length + ' skipped for now (below). ' : '') + 'The inputs are in and no review item is open. ' + where + '</div>'; }
  else { var K = String(n.k), box = safe(function(){ return document.getElementById('viewport').querySelector('#ae-' + K + ', [data-bk-key="' + K + '"], [onchange*="\'' + K + '\'"]'); }, null), away = !box, sg = n.suggest, doc = n.document;
    body = '<div class="as-next"><div class="as-k">Next input · ' + esc(n.sectionTitle || '') + '</div><div class="as-t"><b>' + esc(n.label) + '</b>' + (away ? ' <span class="as-away">not on this page</span>' : ' <span class="as-here">on this page</span>') + '</div>'
      + (n.why ? '<p class="as-why">' + esc(n.why) + '</p>' : '') + (n.help && n.help !== n.why ? '<p class="as-help">' + esc(n.help) + '</p>' : '')
      + (doc ? '<p class="as-doc">From your document: ' + esc(doc.note) + '</p>' : '')
      + '<div class="as-acts"><button type="button" class="pri" onclick="bkAssistNext()">' + (away ? 'Take me there' : 'Show me the box') + '</button>' + (sg ? '<button type="button" onclick="bkAssistUse(\'' + esc(n.k) + '\')">Use ' + esc(sg.text) + '</button><span class="as-sug">' + esc(sg.why || sg.from) + '</span>' : '') + '<button type="button" class="as-skip" onclick="bkAssistSkip(\'' + esc(n.k) + '\')">Skip for now</button></div></div>'; }
  return head + body + '<div class="as-where">' + where + '</div><details class="as-det"><summary>All sections and what is outstanding</summary><div class="as-chips">' + chips(c) + '</div>' + detail(c) + '</details>'; }
function pausedHtml(c){ return '<div class="as-h"><b>Guide paused</b><span class="as-pct">' + c.progress.entered + ' of ' + c.progress.total + ' inputs</span><span class="as-btns"><button type="button" onclick="bkAssistResume()">Resume</button><button type="button" onclick="bkAssistOff()">Turn off</button></span></div>'; }

var queued = false;
function paint(force){ queued = false; var v = document.getElementById('viewport'); if(!v) return; paintToggle(); var old = v.querySelector('.as'), fr = v.querySelector('.sheet-frame'), cur = safe(function(){ return currentSheet; }, '');
  if(!fr || !isOn() || cur === 'Home' || cur === 'Guide'){ if(old) old.remove(); return; }
  var c = window.bkCompletion(), key = [cur, c.fingerprint, JSON.stringify(c.skipped), isPaused(), c.next && c.next.k].join('|');
  if(old && old.getAttribute('data-k') === key && !force) return; var open = old && old.querySelector('.as-det') && old.querySelector('.as-det').open; if(old) old.remove();
  var el = document.createElement('div'); el.className = 'as' + (isPaused() ? ' paused' : ''); el.setAttribute('data-k', key); el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'Guide'); el.innerHTML = isPaused() ? pausedHtml(c) : stripHtml(c);
  if(open && el.querySelector('.as-det')) el.querySelector('.as-det').open = true;
  var fb = document.querySelector('.bk-flow'); el.style.top = (fb ? fb.offsetHeight : 0) + 'px';
  var tb = fr.querySelector('.title-block'), main = fr.querySelector('.main-col') || fr; if(tb && tb.nextSibling && tb.parentNode === main) main.insertBefore(el, tb.nextSibling); else main.insertBefore(el, main.firstChild); }
function later(){ if(!queued){ queued = true; (window.requestAnimationFrame || setTimeout)(function(){ paint(false); }); } }
/* an accepted answer: after the page's own handler has saved it, re-read the whole project; when the input the guide asked for is answered, go to what comes next */
var tm = null;
function settle(){ if(!isOn()) return; clearTimeout(tm); tm = setTimeout(function(){ var c = window.bkCompletion();
  if(!isPaused() && S.expect && !c.missing.some(function(m){ return m.k === S.expect; }) && !(c.next && c.next.k === S.expect)){ S.expect = null; if(c.next){ S.expect = c.next.k; window.bkInputsGo(c.next.k); } }
  paint(true); }, 400); }
document.addEventListener('change', settle, true);
function start(){ var vp = document.getElementById('viewport'); if(vp) new MutationObserver(later).observe(vp, { childList:true, subtree:true }); later(); if(typeof window.bkOnDealChange === 'function') window.bkOnDealChange(settle); }
if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
/* opening or creating a project: the assistant starts off for it (a session choice, not a saved one) */
['bkHubOpen', 'bkHubCreate'].forEach(function(n){ var f = window[n]; if(typeof f !== 'function') return; window[n] = function(){ var k = dealKey(); var r = f.apply(this, arguments); S.expect = null; return r; }; });

var css = [
  '.as{position:sticky;z-index:14;background-color:var(--surface);border:1px solid color-mix(in srgb,var(--ds-accent) 40%,transparent);border-left:3px solid var(--ds-accent);border-radius:var(--ds-r3);background-image:linear-gradient(color-mix(in srgb,var(--ds-accent) 6%,transparent),color-mix(in srgb,var(--ds-accent) 6%,transparent));margin:var(--ds-s3) 0;font-size:var(--ds-t-m);line-height:1.45;box-shadow:0 2px 8px color-mix(in srgb,currentColor 12%,transparent)}',
  '.as-h{display:flex;align-items:center;flex-wrap:wrap;gap:var(--ds-s3);padding:var(--ds-s2) var(--ds-s4)}.as-h > b{font-size:var(--ds-t-xs);letter-spacing:.12em;text-transform:uppercase;color:var(--ds-accent)}.as-pct{font-weight:700}.as-sub{font-size:var(--ds-t-s);opacity:.85}',
  '.as-bar{flex:1 1 120px;min-width:90px;height:5px;border-radius:var(--ds-r1);background:color-mix(in srgb,currentColor 14%,transparent);overflow:hidden}.as-bar i{display:block;height:100%;background:var(--ds-accent)}',
  '.as-btns{margin-left:auto;display:flex;gap:var(--ds-s2)}#viewport .as button{font:inherit;font-size:var(--ds-t-s);cursor:pointer}#viewport .as-btns button{padding:3px 12px;border:1px solid color-mix(in srgb,currentColor 22%,transparent);border-radius:var(--ds-r3);background:transparent;color:inherit}',
  '.as-next{padding:var(--ds-s2) var(--ds-s4) var(--ds-s3);border-top:1px solid color-mix(in srgb,currentColor 11%,transparent)}.as-k{font-size:var(--ds-t-xs);letter-spacing:.1em;text-transform:uppercase;opacity:.8}.as-t{font-size:var(--ds-t-l);margin-top:2px}.as-away{font-size:var(--ds-t-s);color:var(--ds-warn)}.as-here{font-size:var(--ds-t-s);color:var(--ds-pos)}',
  '.as-why,.as-help,.as-doc{margin:var(--ds-s2) 0 0;font-size:var(--ds-t-s);max-width:80ch}.as-help,.as-doc{opacity:.85}.as-acts{display:flex;flex-wrap:wrap;align-items:center;gap:var(--ds-s2);margin-top:var(--ds-s3)}',
  '#viewport .as-acts button{padding:6px 14px;border:1px solid color-mix(in srgb,currentColor 25%,transparent);border-radius:var(--ds-r2);background:transparent;color:inherit;font-weight:600}#viewport .as-acts button.pri{background:var(--ds-accent);border-color:var(--ds-accent);color:var(--surface)}#viewport .as-acts button.as-skip{border-color:transparent;font-weight:400;text-decoration:underline}.as-sug{font-size:var(--ds-t-xs);opacity:.85;max-width:44ch}',
  '.as-where{padding:0 var(--ds-s4) var(--ds-s2);font-size:var(--ds-t-s);opacity:.85}.as-det{border-top:1px solid color-mix(in srgb,currentColor 11%,transparent)}.as-det > summary{padding:var(--ds-s2) var(--ds-s4);cursor:pointer;font-size:var(--ds-t-s)}',
  '.as-chips{display:flex;flex-wrap:wrap;gap:6px;padding:0 var(--ds-s4) var(--ds-s2)}#viewport .as-sec{padding:3px 11px;border:0;border-radius:var(--ds-r3);background:color-mix(in srgb,currentColor 8%,transparent);color:inherit}#viewport .as-sec i{font-style:normal;margin-right:6px;font-weight:700}#viewport .as-sec.completed i{color:var(--ds-pos)}#viewport .as-sec.review i{color:var(--ds-warn)}#viewport .as-sec.started i{color:var(--ds-accent)}#viewport .as-sec.na,#viewport .as-sec.optional{opacity:.6}',
  '.as-det h5{margin:var(--ds-s3) var(--ds-s4) 2px;font-size:var(--ds-t-xs);letter-spacing:.08em;text-transform:uppercase;opacity:.8}.as-det p{margin:0 var(--ds-s4);font-size:var(--ds-t-s);opacity:.8}.as-det ul{list-style:none;margin:0;padding:0 var(--ds-s4)}.as-det li{display:flex;justify-content:space-between;gap:var(--ds-s3);padding:3px 0;font-size:var(--ds-t-s);border-top:1px solid color-mix(in srgb,currentColor 8%,transparent)}.as-det li.more{opacity:.7}',
  '#viewport .as-go{padding:0 10px;border:0;background:none;color:var(--ds-accent);font-weight:600;text-decoration:underline;cursor:pointer}',
  '.as.paused{background-image:none}@media (max-width:720px){.as{position:static!important}.as-btns{margin-left:0}.as-sub{display:none}}'
].join('');
var st = document.createElement('style'); st.id = 'bk-assist-css'; st.textContent = css; document.head.appendChild(st);
})();
