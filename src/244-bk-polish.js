/* LAYOUT POLISH (presentation only). Every tab in a row of section tabs has the same width, and that width is the widest label in the row, so no label is ever cut off ("Portfolio Anal...") and
   the tabs still line up as one even row. The width is set as a CSS variable on the row (--rb-w, read by src/194) and re-measured whenever the row is drawn or the fonts finish loading. */
(function(){
'use strict';
var busy = false;
function fit(){ if(busy) return; busy = true; try {
  Array.prototype.forEach.call(document.querySelectorAll('.rb-tabs'), function(row){ var tabs = [].slice.call(row.querySelectorAll('.rb-t')); if(!tabs.length) return;
    var prev = tabs.map(function(t){ return [t.style.width, t.style.minWidth, t.style.maxWidth, t.style.flex, t.style.overflow]; });
    tabs.forEach(function(t){ t.style.width = 'auto'; t.style.minWidth = '0'; t.style.maxWidth = 'none'; t.style.flex = '0 0 auto'; t.style.overflow = 'visible'; });
    var w = Math.ceil(Math.max.apply(null, tabs.map(function(t){ return t.scrollWidth; })) + 2);
    tabs.forEach(function(t, i){ t.style.width = prev[i][0]; t.style.minWidth = prev[i][1]; t.style.maxWidth = prev[i][2]; t.style.flex = prev[i][3]; t.style.overflow = prev[i][4]; });
    if(w > 0 && row.style.getPropertyValue('--rb-w') !== w + 'px') row.style.setProperty('--rb-w', w + 'px'); }); } finally { busy = false; } }
var q = false; function later(){ if(!q){ q = true; (window.requestAnimationFrame || setTimeout)(function(){ q = false; fit(); }); } }
function start(){ var host = document.getElementById('viewport') ? document.body : document.body; new MutationObserver(function(m){ if(busy) return; later(); }).observe(host, { childList:true, subtree:true }); later(); if(document.fonts && document.fonts.ready) document.fonts.ready.then(later); window.addEventListener('resize', later); }
if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
window.bkFitTabs = fit;
})();
