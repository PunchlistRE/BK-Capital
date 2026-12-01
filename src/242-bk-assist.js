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


/* ---- the stage light: one input is lit alone (a solo), a section's outstanding inputs are lit together (a group); the rest of the page is dimmed. Presentation only: the light has no pointer events, never touches the project, and goes out on a change, Esc, a click elsewhere or a new page. */
var SP = { els:[], raf:0, sheet:'' };
function spotEls(keys){ var v = document.getElementById('viewport'); if(!v) return []; var out = [];
  keys.forEach(function(k){ var K = k.charAt(0).toUpperCase() + k.slice(1), el = v.querySelector('#ae-' + k + ', [data-bk-key="' + k + '"], [onchange*="\'' + k + '\'"], [onchange*="Set' + K + '("]'); if(el && out.indexOf(el) < 0) out.push(el); });
  return out; }
function spotRect(){ var r = null; SP.els.forEach(function(e){ var b = e.getBoundingClientRect(); if(!b.width && !b.height) return; r = r ? { l:Math.min(r.l, b.left), t:Math.min(r.t, b.top), r:Math.max(r.r, b.right), b:Math.max(r.b, b.bottom) } : { l:b.left, t:b.top, r:b.right, b:b.bottom }; }); return r; }
function spotDraw(){ SP.raf = 0; var o = document.getElementById('bk-spot'); if(!o) return; var r = spotRect(); if(!r){ spotOff(); return; } var pad = SP.els.length > 1 ? 10 : 4;
  o.style.left = (r.l - pad) + 'px'; o.style.top = (r.t - pad) + 'px'; o.style.width = (r.r - r.l + 2 * pad) + 'px'; o.style.height = (r.b - r.t + 2 * pad) + 'px'; }
function spotQueue(){ if(!SP.raf && SP.els.length) SP.raf = (window.requestAnimationFrame || setTimeout)(spotDraw); }
function spotOff(){ SP.els = []; var o = document.getElementById('bk-spot'); if(o) o.remove(); document.documentElement.classList.remove('bk-spot-on', 'bk-spot-arm'); }
function spotOn(keys){ var els = spotEls(keys); if(!els.length) return false; SP.els = els; SP.sheet = safe(function(){ return currentSheet; }, '');
  var o = document.getElementById('bk-spot'); if(!o){ o = document.createElement('div'); o.id = 'bk-spot'; o.setAttribute('aria-hidden', 'true'); document.body.appendChild(o); }
  o.className = els.length > 1 ? 'grp' : 'solo'; document.documentElement.classList.add('bk-spot-on');
  try { els[0].scrollIntoView({ block:'center' }); } catch(e){} spotDraw(); return true; }
window.bkSpotlight = function(keys){ return spotOn([].concat(keys)); }; window.bkSpotlightOff = spotOff;
window.addEventListener('scroll', spotQueue, true); window.addEventListener('resize', spotQueue);
document.addEventListener('keydown', function(e){ if(e.key === 'Escape') spotOff(); });
document.addEventListener('change', function(e){ if(SP.els.some(function(x){ return x === e.target || x.contains(e.target); })) setTimeout(spotOff, 150); }, true);
document.addEventListener('pointerdown', function(e){ if(!SP.els.length) return; var t = e.target; if(SP.els.some(function(x){ return x === t || x.contains(t); }) || (t.closest && t.closest('.as'))) return; spotOff(); }, true);
setInterval(function(){ if(SP.els.length && safe(function(){ return currentSheet; }, '') !== SP.sheet) spotOff(); else if(SP.els.length) spotQueue(); }, 400);
function spotAfter(keys, delay){ document.documentElement.classList.add('bk-spot-arm'); setTimeout(function(){ if(!spotOn(keys)) setTimeout(function(){ spotOn(keys); }, 500); }, delay || 450); }

/* ---- actions */
window.bkAssistOn = function(){ if(!active()) return; var o = stored(); o.on = true; o.paused = false; store(o); window.bkAssistNext(true); paintToggle(); paint(true); };
window.bkAssistOff = function(){ var o = stored(); o.on = false; o.paused = false; store(o); S.expect = null; paintToggle(); paint(true); };
window.bkAssistPause = function(){ var o = stored(); o.paused = true; store(o); paint(true); };
window.bkAssistResume = function(){ var o = stored(); o.paused = false; store(o); paint(true); };
window.bkAssistNext = function(auto){ var c = window.bkCompletion(), n = c.next; if(!n){ S.expect = null; paint(true); return; } S.expect = n.k; spotOff(); window.bkInputsGo(n.k); spotAfter([n.k]); setTimeout(function(){ paint(true); }, 350); };
window.bkAssistSkip = function(k){ note(function(a){ a.skipped[k] = true; }); window.bkAssistNext(); };
window.bkAssistUnskip = function(k){ note(function(a){ delete a.skipped[k]; }); paint(true); };
window.bkAssistUse = function(k){ var c = window.bkCompletion(); if(!c.next || c.next.k !== k || !c.next.suggest) return; var v = c.next.suggest.value;
  note(function(a, s){ s[k] = v; a.accepted[k] = { v:v, at:new Date().toISOString().slice(0, 10), from:c.next.suggest.from }; });
  /* accepting a suggestion is the user's confirmation: where the model keeps a default unconfirmed until then (the after-tax rates, the loan terms), it is confirmed through its own mechanism */
  if(window.BK_TAX_RATES && window.BK_TAX_RATES[k] && typeof window.bkTaxRateConfirm === 'function') safe(function(){ window.bkTaxRateConfirm(k); });
  else if(typeof window.bkModelDefaultStatus === 'function' && window.bkModelDefaultStatus(k) && typeof window.bkModelDefaultConfirm === 'function') safe(function(){ window.bkModelDefaultConfirm(k); });
  window.bkAssistNext(); };
window.bkAssistGo = function(k, sheet){ if(k) window.bkInputsGo(k); else if(sheet && typeof showSheet === 'function') showSheet(sheet); };
window.bkAssistSection = function(id){ var c = window.bkCompletion(), sec = c.sections.filter(function(x){ return x.id === id; })[0]; if(!sec) return; var m = sec.missing[0]; if(m){ spotOff(); window.bkInputsGo(m.k); spotAfter(sec.missing.map(function(x){ return x.k; }), 600); } else if(sec.sheet && typeof showSheet === 'function') showSheet(sec.sheet); };
window.bkAssistActive = isOn;


/* ---- after an import (OM, T-12): with Guide on in a Manual project, the user lands on the first outstanding input, lit, not on the step-by-step Guide pages. The step-by-step flow stays for a Guided Autopilot project, or when "Guide me step by step" was ticked before choosing the document. */
var gai = window.bkGuideAfterImport;
if(typeof gai === 'function') window.bkGuideAfterImport = function(label){
  var asked = !!window.__bkGuideNext, pref = '0'; try { pref = localStorage.getItem('bkcapital.guide.on'); } catch(e){}
  if(asked || mode() !== 'manual' || !(pref === '1' || isOn())) return gai.apply(this, arguments);
  try { localStorage.setItem('bkcapital.guide.on', '0'); } catch(e){}   /* the header Guide switch in a Manual project is this assistant, not the step-by-step pages */
  var r = gai.apply(this, arguments);
  setTimeout(function(){ var o = stored(); o.on = true; o.paused = false; store(o); window.bkAssistNext(true); paintToggle(); paint(true); }, 450);
  return r; };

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
  /* one compact line (about 44px): where the project stands, the next input, and the few actions; everything that explains is behind two small controls, closed until asked for */
  var left = '<b class="as-g">Guide</b><span class="as-pct">' + c.progress.entered + ' of ' + c.progress.total + ' inputs</span><span class="as-bar" role="progressbar" aria-valuenow="' + c.progress.pct + '" aria-valuemin="0" aria-valuemax="100"><i style="width:' + c.progress.pct + '%"></i></span><span class="as-sub">' + c.progress.sectionsDone + ' of ' + c.progress.sections + ' sections complete' + (c.counts.review ? ' · ' + c.counts.review + ' need review' : '') + '</span>';
  var mid, acts = '', why = '';
  if(!n){ mid = '<span class="as-now"><b>Nothing outstanding.</b>' + (c.skipped.length ? ' ' + c.skipped.length + ' skipped for now.' : '') + '</span>'; }
  else { var K = String(n.k), box = safe(function(){ return document.getElementById('viewport').querySelector('#ae-' + K + ', [data-bk-key="' + K + '"], [onchange*="\'' + K + '\'"]'); }, null), away = !box, sg = n.suggest, doc = n.document;
    mid = '<span class="as-now"><span class="as-k">Next input</span><span class="as-t"><b>' + esc(n.label) + '</b></span>' + (away ? '<span class="as-away">not on this page</span>' : '<span class="as-here">on this page</span>') + '</span>';
    acts = '<button type="button" class="pri" onclick="bkAssistNext()">' + (away ? 'Take me there' : 'Show me the box') + '</button>' + (sg ? '<button type="button" title="' + esc(sg.why || sg.from) + '" onclick="bkAssistUse(\'' + esc(n.k) + '\')">Use ' + esc(sg.text) + '</button>' : '') + '<button type="button" class="as-skip" onclick="bkAssistSkip(\'' + esc(n.k) + '\')">Skip</button>';
    why = '<details class="as-why-d"><summary>Why</summary><div class="as-pop">' + (n.sectionTitle ? '<p class="as-sec-t">' + esc(n.sectionTitle) + '</p>' : '') + (n.why ? '<p class="as-why">' + esc(n.why) + '</p>' : '') + (n.help && n.help !== n.why ? '<p class="as-help">' + esc(n.help) + '</p>' : '')
      + (sg && sg.why ? '<p class="as-help">' + esc(sg.why) + '</p>' : '') + (doc ? '<p class="as-doc">From your document: ' + esc(doc.note) + '</p>' : '') + '</div></details>'; }
  var all = '<details class="as-det"><summary>All sections</summary><div class="as-pop as-wide"><p class="as-where">' + where + '</p><div class="as-chips">' + chips(c) + '</div>' + detail(c) + '</div></details>';
  return '<div class="as-row"><div class="as-l">' + left + '</div><div class="as-m">' + mid + '</div><div class="as-r">' + acts + why + all + '<span class="as-btns"><button type="button" onclick="bkAssistPause()">Pause</button><button type="button" onclick="bkAssistOff()">Turn off</button></span></div></div><div class="as-loc">' + where + '</div>'; }
function pausedHtml(c){ return '<div class="as-row"><div class="as-l"><b class="as-g">Guide paused</b><span class="as-pct">' + c.progress.entered + ' of ' + c.progress.total + ' inputs</span></div><div class="as-r"><span class="as-btns"><button type="button" class="pri" onclick="bkAssistResume()">Resume</button><button type="button" onclick="bkAssistOff()">Turn off</button></span></div></div>'; }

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
  '#bk-spot{position:fixed;z-index:13;pointer-events:none;border-radius:var(--ds-r3);border:2px solid var(--ds-warn);box-shadow:0 0 0 100vmax color-mix(in srgb,var(--ds-scrim) 62%,transparent),0 0 18px color-mix(in srgb,var(--ds-warn) 70%,transparent);animation:bkSpotIn .35s ease-out}@keyframes bkSpotIn{from{opacity:0}to{opacity:1}}',
  'html.bk-spot-arm .bk-ask-flash{outline:0 !important;animation:none !important}',
  '@media (prefers-reduced-motion:reduce){#bk-spot{animation:none}}@media print{#bk-spot{display:none !important}}',
  /* compact bar: one line of about 44px; the explanations are small controls that open a panel below it, so the Guide never covers the page it is helping with */
  '.as{position:sticky;z-index:14;background-color:var(--surface);border:1px solid color-mix(in srgb,var(--ds-accent) 40%,transparent);border-left:3px solid var(--ds-accent);border-radius:var(--ds-r3);background-image:linear-gradient(color-mix(in srgb,var(--ds-accent) 6%,transparent),color-mix(in srgb,var(--ds-accent) 6%,transparent));margin:var(--ds-s2) 0;font-size:var(--ds-t-s);line-height:1.3;box-shadow:0 2px 8px color-mix(in srgb,currentColor 12%,transparent)}',
  '.as-row{display:flex;align-items:center;flex-wrap:wrap;gap:var(--ds-s2) var(--ds-s4);padding:var(--ds-s2) var(--ds-s3);min-height:44px;box-sizing:border-box}.as-l,.as-m,.as-r{display:flex;align-items:center;gap:var(--ds-s3);min-width:0}.as-m{flex:1 1 220px}.as-r{margin-left:auto;gap:var(--ds-s2);flex-wrap:wrap;justify-content:flex-end}',
  '.as-g{font-size:var(--ds-t-xs);letter-spacing:.12em;text-transform:uppercase;color:var(--ds-accent)}.as-pct{font-weight:700;white-space:nowrap}.as-sub{white-space:nowrap;opacity:.85}.as-bar{flex:0 0 90px;height:5px;border-radius:var(--ds-r1);background:color-mix(in srgb,currentColor 14%,transparent);overflow:hidden}.as-bar i{display:block;height:100%;background:var(--ds-accent)}',
  '.as-now{display:flex;align-items:baseline;gap:var(--ds-s2);min-width:0}.as-k{font-size:var(--ds-t-xs);letter-spacing:.1em;text-transform:uppercase;opacity:.8;white-space:nowrap}.as-t{font-size:var(--ds-t-m);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.as-away{color:var(--ds-warn);white-space:nowrap}.as-here{color:var(--ds-pos);white-space:nowrap}',
  '#viewport .as button{font:inherit;font-size:var(--ds-t-s);cursor:pointer;height:26px;box-sizing:border-box;padding:0 12px;border:1px solid color-mix(in srgb,currentColor 25%,transparent);border-radius:var(--ds-r2);background:transparent;color:inherit;white-space:nowrap}#viewport .as button.pri{background:var(--ds-accent);border-color:var(--ds-accent);color:var(--surface);font-weight:600}#viewport .as button.as-skip{border-color:transparent;text-decoration:underline}',
  '.as details{position:relative}.as details > summary{display:inline-flex;align-items:center;height:26px;box-sizing:border-box;padding:0 12px;border:1px solid color-mix(in srgb,currentColor 25%,transparent);border-radius:var(--ds-r2);cursor:pointer;list-style:none;white-space:nowrap}.as details > summary::-webkit-details-marker{display:none}.as details > summary::after{content:"\\25BE";margin-left:6px;font-size:10px;opacity:.7}.as details[open] > summary{background:color-mix(in srgb,var(--ds-accent) 12%,transparent)}.as details[open] > summary::after{content:"\\25B4"}',
  '.as-pop{position:absolute;right:0;top:calc(100% + 6px);z-index:15;width:min(520px,86vw);max-height:60vh;overflow:auto;padding:var(--ds-s3) var(--ds-s4);background:var(--surface);border:1px solid color-mix(in srgb,currentColor 20%,transparent);border-radius:var(--ds-r3);box-shadow:0 8px 24px color-mix(in srgb,currentColor 18%,transparent);font-size:var(--ds-t-s)}.as-pop.as-wide{width:min(720px,92vw)}',
  '.as-pop p{margin:0 0 var(--ds-s2);line-height:1.5}.as-sec-t{font-size:var(--ds-t-xs);letter-spacing:.1em;text-transform:uppercase;opacity:.8}.as-doc,.as-help{opacity:.9}.as-where{opacity:.9}',
  '.as-loc{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}',
  '.as-chips{display:flex;flex-wrap:wrap;gap:6px;margin:var(--ds-s2) 0}#viewport .as-sec{height:24px;padding:0 11px;border:0;border-radius:var(--ds-r3);background:color-mix(in srgb,currentColor 8%,transparent);color:inherit}#viewport .as-sec i{font-style:normal;margin-right:6px;font-weight:700}#viewport .as-sec.completed i{color:var(--ds-pos)}#viewport .as-sec.review i{color:var(--ds-warn)}#viewport .as-sec.started i{color:var(--ds-accent)}#viewport .as-sec.na,#viewport .as-sec.optional{opacity:.6}',
  '.as-pop h5{margin:var(--ds-s3) 0 2px;font-size:var(--ds-t-xs);letter-spacing:.08em;text-transform:uppercase;opacity:.8}.as-pop ul{list-style:none;margin:0;padding:0}.as-pop li{display:flex;justify-content:space-between;gap:var(--ds-s3);padding:3px 0;border-top:1px solid color-mix(in srgb,currentColor 8%,transparent)}.as-pop li.more{opacity:.7}',
  '#viewport .as-go{height:auto !important;padding:0 10px !important;border:0 !important;background:none !important;color:var(--ds-accent) !important;font-weight:600;text-decoration:underline}',
  '.as.paused{background-image:none}.as.paused .as-row{min-height:36px}',
  '@media (max-width:720px){.as{position:static !important}.as-sub{display:none}.as-m{flex-basis:100%}.as-r{margin-left:0;justify-content:flex-start}.as-pop{position:static;width:auto;max-height:none;margin-top:var(--ds-s2);box-shadow:none}.as details{position:static}}'
].join('');
var st = document.createElement('style'); st.id = 'bk-assist-css'; st.textContent = css; document.head.appendChild(st);
})();
