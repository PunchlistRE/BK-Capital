/* Statement tables on Operating Underwrite, Debt Schedule and Sponsor CF take the Cash Flow Report look (src/255, class pcf-st2), as the Property CF statements do (src/082).
   Only the line-item statements are tagged (a caption match); the metric, value and reconciliation tables keep their own style. Display only: the markup, rows, labels and figures are untouched
   except that a full-width section row is split into a label cell plus a spanning cell, so the ruled label column has no break. */
(function () {
  var SHEETS = ['Operating Underwrite', 'Debt Schedule', 'Sponsor CF'];
  var CAP = /Stabilized Operating Statement|Debt Schedule - Annual Summary|Annual Sponsor Cash Flow/;
  function tag(html) {
    if (typeof html !== 'string' || html.indexOf('<table') < 0) return html;
    return html.replace(
      /<table class="fin([^"]*)"([^>]*)>(<caption[^>]*>[\s\S]*?<\/caption>)([\s\S]*?<\/table>)/g,
      function (m, cls, attrs, cap, rest) {
        if (!CAP.test(cap) || /pcf-st2/.test(cls)) return m;
        rest = rest.replace(
          /(<tr class="section"><td[^>]*?) colspan="(\d+)"([^>]*>[\s\S]*?<\/td>)(<\/tr>)/g,
          function (mm, h, n, tail, c) {
            return h + tail + '<td colspan="' + (Number(n) - 1) + '"></td>' + c;
          }
        );
        return '<table class="fin' + cls + ' pcf-st2"' + attrs + '>' + cap + rest;
      }
    );
  }
  SHEETS.forEach(function (name) {
    var fn = window.RENDERERS && RENDERERS[name];
    if (typeof fn !== 'function' || fn.__bkStmtTag) return;
    var w = function () {
      var h = fn.apply(this, arguments);
      if (h && typeof h === 'object' && typeof h.main === 'string') h = Object.assign({}, h, { main: tag(h.main) });
      return h;
    };
    w.__bkStmtTag = true;
    w.__bkOriginal = fn.__bkOriginal || fn;
    RENDERERS[name] = w;
  });
})();
