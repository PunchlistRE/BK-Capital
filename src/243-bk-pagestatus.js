/* PAGE STATUS. A small symbol beside each input page in the sidebar, and a roll-up beside each group, from the one completion reading (bkCompletion, src/241): Completed, Started, Needs review, Not started,
   N/A. It shows for the open project only, on pages that ask for an input; a page that asks for none (a report, the portfolio) has no symbol. The reading is a function of the saved inputs alone and is
   re-read when they change, so a symbol can never keep saying Completed after an assumption it rested on has moved. Colour is never the only signal: each status has its own symbol and a label for screen readers. */
(function(){
'use strict';
if(typeof window.bkCompletion !== 'function') return;
function safe(f, d){ try { var v = f(); return v === undefined ? d : v; } catch(e){ return d; } }
function active(){ return typeof window.bkHasActiveDeal === 'function' ? !!window.bkHasActiveDeal() : true; }
var SYM = { completed:'✓', started:'◐', review:'!', notstarted:'○', na:'–' }, LAB = { completed:'Completed', started:'Started', review:'Needs review', notstarted:'Not started', na:'N/A' };
var cache = { fp:'', pages:null };
function pages(){ var s = safe(function(){ return bkLoad(); }, null); if(!s) return null; var fp = window.bkFingerprint(s) + '|' + (s.dealType || '') + '|' + (s.analysisType || ''); if(cache.fp === fp && cache.pages) return cache.pages; var c = safe(function(){ return window.bkCompletion(); }, null); cache = { fp:fp, pages:c ? c.pages : null }; return cache.pages; }
function roll(list){ var l = list.filter(function(x){ return x && x !== 'none'; }); if(!l.length) return null; var real = l.filter(function(x){ return x !== 'na'; }); if(!real.length) return 'na';
  if(real.indexOf('review') > -1) return 'review'; if(real.every(function(x){ return x === 'completed'; })) return 'completed'; if(real.every(function(x){ return x === 'notstarted'; })) return 'notstarted'; return 'started'; }
function mark(st, tip){ var i = document.createElement('i'); i.className = 'pg-st ' + st; i.setAttribute('role', 'img'); i.setAttribute('aria-label', LAB[st]); i.title = tip || LAB[st]; if(st === 'completed' || st === 'review' || st === 'na') i.textContent = SYM[st]; return i; }
function decorate(){ var rail = document.getElementById('rail'); if(!rail) return; var P = active() ? pages() : null;
  Array.prototype.forEach.call(rail.querySelectorAll('.pg-st, .pg-legend'), function(e){ e.remove(); }); if(!P) return;
  var any = false;
  Array.prototype.forEach.call(rail.querySelectorAll('.rail-group'), function(g){ var inGroup = [], subs = {}, curSub = null;
    Array.prototype.forEach.call(g.children, function(el){ if(el.classList.contains('rail-sub')){ curSub = el; subs[curSub.textContent] = { el:el, sts:[] }; }
      else if(el.classList.contains('rail-item')){ var q = P[el.dataset.sheet]; if(q){ var nm = el.querySelector('.name'); (nm || el).appendChild(mark(q.status, LAB[q.status] + (q.total ? ': ' + q.entered + ' of ' + q.total + ' inputs entered' : ''))); inGroup.push(q.status); any = true; if(curSub) subs[curSub.textContent].sts.push(q.status); } } });
    Object.keys(subs).forEach(function(k){ var r = roll(subs[k].sts); if(r) subs[k].el.appendChild(mark(r, 'This group: ' + LAB[r].toLowerCase())); });
    var lab = g.querySelector('.rail-group-label'), r = roll(inGroup); if(lab && r){ var tag = lab.querySelector('.grp-tag'); lab.insertBefore(mark(r, 'This tab: ' + LAB[r].toLowerCase()), tag || null); } });
  if(any){ var lg = document.createElement('div'); lg.className = 'pg-legend'; lg.setAttribute('aria-label', 'Status key'); lg.innerHTML = ['completed', 'review', 'started', 'notstarted', 'na'].map(function(k){ return '<span><i class="pg-st ' + k + '" aria-hidden="true">' + (k === 'started' || k === 'notstarted' ? '' : SYM[k]) + '</i>' + LAB[k] + '</span>'; }).join(''); var foot = rail.querySelector('.rail-foot'); if(foot) rail.insertBefore(lg, foot); else rail.appendChild(lg); } }
var q = false; function later(){ if(!q){ q = true; (window.requestAnimationFrame || setTimeout)(function(){ q = false; var m = obs; if(m) m.disconnect(); decorate(); if(m) m.observe(document.getElementById('rail'), { childList:true, subtree:true }); }); } }
var obs = null;
function start(){ var rail = document.getElementById('rail'); if(!rail) return; obs = new MutationObserver(later); obs.observe(rail, { childList:true, subtree:true }); later(); }
if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
var ch = null; document.addEventListener('change', function(){ clearTimeout(ch); ch = setTimeout(later, 500); }, true);
var css = [
  '.pg-st{display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;margin-left:var(--ds-s2);border-radius:var(--ds-r1);font-style:normal;font-size:var(--ds-t-xs);font-weight:700;line-height:1;vertical-align:middle;flex:0 0 auto}',
  '.pg-st.completed{background:var(--ds-pos-soft);color:var(--ds-pos)}.pg-st.review{background:color-mix(in srgb,var(--ds-warn) 20%,var(--surface));color:var(--ds-warn)}.pg-st.started{background:var(--ds-accent-soft);color:var(--ds-accent)}',
  '.pg-st.started::before,.pg-st.notstarted::before{content:"";width:9px;height:9px;border-radius:50%;box-sizing:border-box}.pg-st.started::before{background:linear-gradient(90deg,var(--ds-accent) 50%,transparent 50%);box-shadow:inset 0 0 0 1.5px var(--ds-accent)}',
  '.pg-st.notstarted{background:transparent}.pg-st.notstarted::before{box-shadow:inset 0 0 0 1.5px var(--rail-ink-dim)}.pg-st.na{color:var(--rail-ink-dim);opacity:.8}',
  '.rail-sub .pg-st,.rail-group-label .pg-st{margin-left:var(--ds-s2)}.rail-group-label .pg-st{margin-right:auto}',
  '.pg-legend{display:flex;flex-wrap:wrap;gap:var(--ds-s2) var(--ds-s3);padding:var(--ds-s3) var(--ds-s4);margin-top:var(--ds-s3);border-top:1px solid var(--rail-ink-dim);font-size:var(--ds-t-xs);color:var(--rail-ink)}.pg-legend span{display:inline-flex;align-items:center;gap:4px}.pg-legend .pg-st{margin:0;width:14px;height:14px}'
].join('');
var st = document.createElement('style'); st.id = 'bk-pagestatus-css'; st.textContent = css; document.head.appendChild(st);
})();
