/* Insights, final mockup: "What Pro shows you" (trial, and Free after the trial), and the demand rows for
   "Demand for what you quote" (release 2). Demand ranges are invented; everything else is counted from the data. */
(function () {
  "use strict";
  var NX = window.NX;
  var M = window.PROTO_MODEL;
  var I = window.PROTO_INSIGHTS;
  var U = window.PROTO_UI;
  var D = M.D;
  var esc = U.esc; var count = U.count;
  var WHO = D.meta.profile;

  // ── The trial: what Pro shows this supplier, counted from its own data (no usage counting, no sample data) ──
  var TRIAL_END = "January 10";
  NX.trialEnd = TRIAL_END;
  /** Pro lines, each only when not zero; free lines only after the trial. */
  function lines() {
    var c = NX.ctx;
    var t = I.totals(c.sc.views);
    var pro = [];
    var rep = I.repeatParts().length;
    var above = M.hasAnyUsual() ? I.aboveParts(c.sc.views).length : 0;
    if (rep) { pro.push({ k: "repeats", text: rep === 1 ? "Prices for 1 part you've quoted more than once" : "Prices for " + count(rep) + " parts you've quoted more than once", href: NX.blockHref("repeats", { at: "repeats" }) }); }
    // on Free the price card below shows one of these parts in full
    var shownBelow = c.plan === "free" && NX.openKind === "price" ? (above === 1 ? " \u00b7 shown below" : " \u00b7 1 of " + count(above) + " shown below") : "";
    if (above) { pro.push({ k: "above", n: above, text: (above === 1 ? "1 part you quoted above your usual price and lost" : count(above) + " parts you quoted above your usual price and lost") + shownBelow, href: NX.blockHref("b8", { at: "b8" }) }); }
    if (!I.starter() && t.quoted) {
      var nCat = I.rows(c.sc, "category").filter(function (r) { return !r.unknown; }).length;
      var nMfr = I.rows(c.sc, "manufacturer").filter(function (r) { return !r.unknown; }).length;
      var bits = [];
      if (nCat) { bits.push(nCat === 1 ? "1 category" : count(nCat) + " categories"); }
      if (nMfr) { bits.push(nMfr === 1 ? "1 manufacturer" : count(nMfr) + " manufacturers"); }
      if (bits.length) { pro.push({ k: "results", text: "Results in " + bits.join(" and "), href: NX.blockHref("b4", { at: "b4" }) }); }
    }
    if (window.PROTO_FLAG("lost") && t.lost.length) { pro.push({ k: "lost", text: t.lost.length === 1 ? "1 lost quote, with what was different in it" : count(t.lost.length) + " lost quotes, with what was different in each", href: NX.lostHref({}) }); }
    var free = [];
    if (t.quoted) { free.push({ k: "own", text: "Your results: " + count(t.won.length) + " won, " + count(t.lost.length) + " not won, " + count(t.pending.length) + " waiting for a decision" }); }
    return { pro: pro, free: free };
  }
  NX.trialLines = lines;
  /** One real row from the supplier's own data: the first part of the "above your usual price and lost" list when there is
      one (the same part the card below shows), else the part it quoted most often; last unit price and result. */
  function example() {
    var ab = M.hasAnyUsual() ? I.aboveParts(NX.ctx.sc.views) : [];
    var p = ab.length ? I.partStats(ab[0].key) : I.examplePart();
    if (!p || !p.last) { return ""; }
    var i = p.info;
    return '<div class="nx-trial-example" id="trial-example"><p class="nx-note">One of your parts, as Pro shows it:</p>' +
      '<div class="rc-adv-ex-table-wrap nx-table-wrap"><table class="rc-adv-ex-table nx-table"><thead><tr><th scope="col">Part</th><th scope="col">Item</th><th scope="col" class="is-numeric">Quotes</th><th scope="col" class="is-numeric">Last unit price</th><th scope="col">Sent</th><th scope="col">Result</th></tr></thead><tbody>' +
      '<tr><th scope="row"><span class="nx-ex-id">' + esc(i.part_number || i.item) + '</span></th><td class="nx-wrap">' + esc(i.item) + '</td><td class="is-numeric">' + count(p.count) + '</td><td class="is-numeric">' + U.unit(p.last.price) + "</td><td>" + U.date(p.last.v.day) + "</td><td>" + esc(NX.labels.RESULT[p.last.result]) + "</td></tr></tbody></table></div>" + (ab.length ? '<p class="nx-note nx-split">' + esc(NX.splitText(ab[0].split)) + ".</p>" : "") + "</div>";
  }
  function trialBlock(after) {
    var x = lines();
    if (!x.pro.length) { return ""; }
    if (!after) {
      var items = '<ul class="nx-trial-facts">' + x.pro.map(function (l) { return '<li data-fact="' + l.k + '"><a class="rc-adv-ex-link" href="' + U.attr(l.href) + '">' + esc(l.text) + "</a></li>"; }).join("") + "</ul>";
      return '<section class="rc-adv-card nx-block nx-trial" id="trial" aria-labelledby="trial-title"><div class="nx-block-head"><h3 class="nx-block-title" id="trial-title">What Pro shows you</h3></div><p class="nx-note">Counted from your own quotes.</p>' + items + "</section>";
    }
    var row = function (l, tag) { return '<li data-fact="' + l.k + '"><span class="rc-tag kind nx-tag nx-tag-' + (tag === "Now locked" ? "locked" : "free") + '">' + tag + "</span> " + esc(l.text) + "</li>"; };
    var list = '<ul class="nx-trial-facts is-tagged">' + x.pro.map(function (l) { return row(l, "Now locked"); }).join("") + x.free.map(function (l) { return row(l, "Still free"); }).join("") + "</ul>";
    return '<section class="rc-adv-card nx-block nx-trial is-ended" id="trial" aria-labelledby="trial-title"><div class="nx-block-head"><h3 class="nx-block-title" id="trial-title">What Pro shows you</h3></div>' +
      '<p class="nx-intro">Your Pro trial ended on January 10. Your results stay free.</p>' + list + example() +
      '<p class="nx-lock-price">' + esc(NX.priceLine()) + '</p><div class="nx-finding-actions"><button type="button" class="rc-adv-button nx-action" data-act="plans">See plans</button><button type="button" class="rc-adv-link-button" data-act="trial-close">Close</button></div></section>';
  }
  NX.blocks.trial = function () { return NX.ctx.plan === "trial" && !NX.ctx.loading ? trialBlock(false) : ""; };
  NX.blocks["trial-top"] = function () { return NX.ctx.plan === "free" && NX.afterTrial && !NX.trialClosed ? trialBlock(true) : ""; };

  // ── Demand ranges for the supplier's keywords (invented) ───────────────────────────────────
  // Requests from several buyers that mention a keyword, past 12 months. A keyword shows only with 3+ buyers;
  // the share of keywords that reach 3 buyers grows with the supplier's size. Ranges start above the supplier's own invitations.
  var BINS = [[10, 25], [25, 50], [50, 100], [100, 250], [250, 500], [500, 1000], [1000, 2500], [2500, 5000]];
  var REACH = { tiny: 0, small: 0, medium: 0.3, regular: 0.45, big: 0.8, large: 0.85 };
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 100000) / 100000; }
  var table = {};
  I.keywords().slice(0, 12).forEach(function (k, i) {
    var u = hash(WHO + "|" + k.kw);
    var reach = REACH[WHO] || 0;
    var buyers = u < reach || (i === 0 && reach > 0) ? 3 + Math.floor(hash(k.kw + "|b") * 9) : 1 + Math.floor(hash(k.kw + "|b") * 2);
    var want = Math.max(12, k.invited.length * (3 + hash(k.kw + "|m") * 8));
    var bin = BINS.find(function (b) { return b[0] >= want; }) || BINS[BINS.length - 1];
    table[k.kw] = { buyers: buyers, low: bin[0], high: bin[1], posted: count(bin[0]) + "\u2013" + count(bin[1]) };
  });
  window.PROTO_DEMAND = {};
  window.PROTO_DEMAND[WHO] = table;
})();
