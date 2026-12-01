/* COMPLETION. One reading of a project's whole underwriting, for every user and every screen: what the project's analysis asks for, which sections are Completed, Started, Needs review, Not started or N/A,
   what is missing, invalid or unresolved, what is conditional, and what to do next. The Project hub, the on-demand Guide (src/242) and, in the next stage, Complete Analysis / Prepare Report all call this
   one function; there is no second set of rules.
   It reads only what already exists and adds no rule of its own: the registry's workflow and requirements (BKReg), the Inputs index (src/221: each input once, with its state for this project, the model
   defaults still unconfirmed), the deal review (src/223: ranked findings, each naming its rule), the Model Checks (bkConflicts) and the readiness gate (bkDealReadiness). Nothing is written, and the result
   is a function of the saved inputs alone: it is never stored, so it cannot go stale. `fingerprint` names the exact inputs it was read from (stored work such as a prepared draft compares against it).
   Next input, in order: a required input, then each review finding that names an input (the review's own ranking: Model Check errors, inputs needed for investment-readiness, expected inputs, warnings),
   leaving out inputs the user has skipped for now (_assist.skipped, which is never cleared by this module). */
(function(){
'use strict';
if(typeof bkLoad !== 'function' || !window.BKReg || typeof window.bkInputsIndex !== 'function') return;
function safe(f, d){ try { var v = f(); return v === undefined ? d : v; } catch(e){ return d; } }
function hash(str){ var h = 5381; for(var i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
/* the inputs the project's own analysis reads: underscore keys are bookkeeping (history, guide state, scenarios) and are not assumptions */
/* The inputs and the confirmations a reading depends on: every assumption (the keys without an underscore) and the user's confirmations (the model defaults and tax rates confirmed, the Model Checks acknowledged, the document import's confidence flags). Bookkeeping (history, guide and assistant state, scenarios) is not part of it. */
var CONFIRMS = ['_defaultsConfirmed', '_taxConfirmed', '_ack', '_imp'];
window.bkFingerprint = function(s){ s = s || bkLoad(); var o = {}; Object.keys(s).sort().forEach(function(k){ if(k.charAt(0) !== '_' || CONFIRMS.indexOf(k) > -1) o[k] = s[k]; }); return hash(JSON.stringify(o)); };
var ASKED = { required:1, needed:1, expected:1 };
var LABEL = { completed:'Completed', started:'Started', review:'Needs review', notstarted:'Not started', na:'N/A' };

window.bkCompletion = function(s){
  s = s || bkLoad(); var R = window.BKReg, a = R.of(s), ix = window.bkInputsIndex(), rows = ix.rows || [], steps = R.workflow(a.id) || [];
  var q = safe(function(){ return window.bkDealFindings(s, { measure:false }); }, { findings:[] }), F = q.findings || [];
  var cf = safe(function(){ return window.bkConflicts(); }, []) || [], rd = safe(function(){ return window.bkDealReadiness(); }, null);
  var skipped = (s._assist && s._assist.skipped) || {}, byStep = {};
  rows.forEach(function(r){ (byStep[r.stepId] = byStep[r.stepId] || []).push(r); });
  var fieldStep = {}; rows.forEach(function(r){ fieldStep[r.k] = r.stepId; });
  var fStep = function(f){ return (f.field && fieldStep[f.field]) || (f.fieldsOf && f.fieldsOf.map(function(k){ return fieldStep[k]; }).filter(Boolean)[0]) || null; };
  var secs = [];
  steps.forEach(function(st){
    var rs = byStep[st.id] || []; if(!rs.length) return;   /* a step that asks for no input (the review, the decision page) is not an input section */
    var on = typeof st.when !== 'function' || safe(function(){ return !!st.when(s); }, true);
    var asked = rs.filter(function(r){ return ASKED[r.req] && r.status !== 'na'; }), entered = asked.filter(function(r){ return r.present && r.status !== 'incomplete'; });
    var miss = asked.filter(function(r){ return !(r.present && r.status !== 'incomplete'); });
    var flags = F.filter(function(f){ return f.tier <= 4 && fStep(f) === st.id; }), defaults = rs.filter(function(r){ return r.modelDefault && r.status !== 'na'; });
    var low = rs.filter(function(r){ return s._imp && s._imp.fields && s._imp.fields[r.k] && r.present; });
    var status = !on || !asked.length ? 'na' : !entered.length && asked.length ? 'notstarted' : miss.length ? 'started' : (flags.length || defaults.length || low.length) ? 'review' : 'completed';
    secs.push({ id:st.id, title:st.title, sheet:st.sheet, status:status, label:LABEL[status], entered:entered.length, total:asked.length, missing:miss.map(function(r){ return { k:r.k, label:r.label, status:r.status }; }),
      review:flags.length + defaults.length + low.length, flags:flags.map(function(f){ return { id:f.id, title:f.title, cls:f.cls, tier:f.tier }; }) });
  });
  /* the same reading by page (the sheet an input is drawn on): the sidebar's status symbols. A page with no input to answer has no entry. */
  var pg = {};
  rows.forEach(function(r){ var t = safe(function(){ return window.bkInputTargetOf(r); }, null), sh = t && t.sheet; if(!sh) return; var o = pg[sh] = pg[sh] || { rows:[] }; o.rows.push(r); });
  var pages = {}; Object.keys(pg).forEach(function(sh){ var rs = pg[sh].rows, asked = rs.filter(function(r){ return ASKED[r.req] && r.status !== 'na'; }), ent = asked.filter(function(r){ return r.present && r.status !== 'incomplete'; });
    var flagged = rs.some(function(r){ return r.status !== 'na' && (r.modelDefault || (s._imp && s._imp.fields && s._imp.fields[r.k] && r.present)); }) || F.some(function(f){ return f.tier <= 4 && ((f.field && rs.some(function(r){ return r.k === f.field; })) || (!f.field && f.sheet === sh)); });
    /* nothing asked: N/A when every input here is not used by this project; a page whose inputs are only optional carries no status */
    if(!asked.length && rs.some(function(r){ return r.status !== 'na'; })) return;
    var status = !asked.length ? 'na' : !ent.length ? 'notstarted' : ent.length < asked.length ? 'started' : flagged ? 'review' : 'completed'; pages[sh] = { status:status, label:LABEL[status], entered:ent.length, total:asked.length }; });
  var applicable = secs.filter(function(x){ return x.status !== 'na'; }), ent = applicable.reduce(function(t, x){ return t + x.entered; }, 0), tot = applicable.reduce(function(t, x){ return t + x.total; }, 0);
  var done = applicable.filter(function(x){ return x.status === 'completed'; }).length;
  var count = function(st){ return secs.filter(function(x){ return x.status === st; }).length; };
  var missing = rows.filter(function(r){ return ASKED[r.req] && r.status !== 'na' && !(r.present && r.status !== 'incomplete'); }).map(function(r){ return { k:r.k, label:r.label, req:r.req, step:r.step, stepId:r.stepId, sheet:r.sheet }; });
  var invalid = cf.filter(function(c){ return c.level === 'ERROR' && !c.acknowledged; }).map(function(c){ return { id:c.id, message:c.message, sheet:c.sheet, fields:c.fields || [] }; });
  var warnings = cf.filter(function(c){ return c.level === 'WARN' && !c.acknowledged; }).map(function(c){ return { id:c.id, message:c.message, sheet:c.sheet }; });
  var confirm = rows.filter(function(r){ return r.modelDefault && r.status !== 'na'; }).map(function(r){ return { k:r.k, label:r.label, note:r.note }; });
  var conditional = rows.filter(function(r){ return r.depends && ASKED[r.req] && r.status !== 'na' && !r.present; }).map(function(r){ return { k:r.k, label:r.label, why:'Asked because of what is entered elsewhere on this project.' }; });
  /* the next input: the review's own ranking, restricted to findings that name an input a person can fill in or confirm, minus what was skipped for now */
  var next = null, why = function(f, r){ return (f && f.detail) || (r && r.help) || ''; };
  /* within a tier, the project's own order: the workflow's steps, then the order of the inputs in each step (the review's debt-and-tax-first ranking is for its list, not for walking a project) */
  var stepAt = {}, rowAt = {}; steps.forEach(function(st, i){ stepAt[st.id] = i; }); rows.forEach(function(r, i){ rowAt[r.k] = i; });
  var ordered = F.filter(function(f){ return f.tier <= 4; }).slice().sort(function(x, y){ if(x.tier !== y.tier) return x.tier - y.tier; var kx = x.field || (x.fieldsOf && x.fieldsOf[0]), ky = y.field || (y.fieldsOf && y.fieldsOf[0]);
    var sx = stepAt[fStep(x)] == null ? 99 : stepAt[fStep(x)], sy = stepAt[fStep(y)] == null ? 99 : stepAt[fStep(y)]; if(sx !== sy) return sx - sy; return (rowAt[kx] == null ? 999 : rowAt[kx]) - (rowAt[ky] == null ? 999 : rowAt[ky]); });
  for(var i = 0; i < ordered.length && !next; i++){ var f = ordered[i]; var k = f.field || (f.fieldsOf && f.fieldsOf[0]); if(!k || skipped[k]) continue; var r = rows.filter(function(x){ return x.k === k; })[0]; if(!r) continue;
    next = { k:k, label:r.label, section:fStep(f), sectionTitle:(secs.filter(function(x){ return x.id === fStep(f); })[0] || {}).title || r.step, sheet:r.sheet, tier:f.tier, finding:f.title, why:why(f, r), help:r.help || '', kind:f.kind }; }
  var sg = next ? safe(function(){ var fl = R.field(next.k); return fl && typeof fl.sug === 'function' ? fl.sug(s) : null; }, null) : null;
  if(next && sg && sg.v != null) next.suggest = { value:sg.v, text:safe(function(){ return window.bkKindFmt(R.field(next.k), sg.v); }, String(sg.v)), why:sg.why || '', from:'the guide\'s own suggestion' };
  if(next && s._imp){ var im = s._imp.fields && s._imp.fields[next.k]; next.document = im ? { source:s._imp.source, note:im.why || 'read from the document with low confidence; confirm it', level:im.l } : { source:s._imp.source, note:'The document on file (' + s._imp.source + ') did not give a value for this.' }; }
  var skippedList = Object.keys(skipped).filter(function(k){ return skipped[k]; });
  return { analysis:a.id, analysisName:a.name, dealType:s.dealType, sections:secs, counts:{ completed:count('completed'), started:count('started'), review:count('review'), notstarted:count('notstarted'), na:count('na'), applicable:applicable.length },
    progress:{ entered:ent, total:tot, pct:tot ? Math.round(100 * ent / tot) : 0, sectionsDone:done, sections:applicable.length },
    pages:pages, missing:missing, invalid:invalid, warnings:warnings, confirmations:confirm, conditional:conditional, findings:F.filter(function(f){ return f.tier <= 4; }), skipped:skippedList,
    can:!rd || rd.canCalculate !== false, readiness:rd, next:next, fingerprint:window.bkFingerprint(s) };
};
/* the same reading for a saved project that is not open: on a scratch copy of its inputs, nothing written */
window.bkCompletionFor = function(snap){ if(!snap) return window.bkCompletion(); return typeof window.bkScenarioRun === 'function' ? window.bkScenarioRun(snap, function(){ return window.bkCompletion(); }) : null; };
window.BK_COMPLETION_LABELS = LABEL;
})();
