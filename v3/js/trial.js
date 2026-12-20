/* Insights version 3: the Pro trial block, and the demand rows for "Demand for what you quote".
   Usage counts and demand ranges are invented for the prototype; the invitation count is computed from the data. */
(function () {
  "use strict";
  var NX = window.NX;
  var M = window.PROTO_MODEL;
  var I = window.PROTO_INSIGHTS;
  var U = window.PROTO_UI;
  var D = M.D;
  var esc = U.esc; var count = U.count;
  var WHO = D.meta.profile;

  // ── The trial ──────────────────────────────────────────────────────────────────────────────
  var TRIAL_START = "2026-12-17";
  var TRIAL_END = "2027-01-10";
  /** Invented use of Insights during the trial, per profile: parts looked up, lost quotes opened. Whole trial = after. */
  // exports: closed requests exported from the Inbox (people used it more than Insights during the trial)
  var USE = {
    tiny: { during: { lookups: 0, lost: 0, exports: 0 }, after: { lookups: 0, lost: 0, exports: 0 } },
    small: { during: { lookups: 1, lost: 0, exports: 0 }, after: { lookups: 3, lost: 1, exports: 1 } },
    medium: { during: { lookups: 3, lost: 2, exports: 1 }, after: { lookups: 7, lost: 5, exports: 3 } },
    regular: { during: { lookups: 6, lost: 4, exports: 2 }, after: { lookups: 15, lost: 11, exports: 5 } },
    big: { during: { lookups: 9, lost: 12, exports: 3 }, after: { lookups: 26, lost: 34, exports: 8 } },
    large: { during: { lookups: 14, lost: 18, exports: 4 }, after: { lookups: 41, lost: 57, exports: 11 } },
  };
  /** The days the trial covers in this data set: from the start to yesterday, or the last 25 days for the ended trial. */
  function trialWindow(after) {
    var to = M.SNAPSHOT;
    var from = after || to < TRIAL_START || to > TRIAL_END ? M.shiftIso(to, -24) : TRIAL_START;
    return { from: from, to: to };
  }
  /** Invitations that arrived in the window with a part the supplier had quoted before. */
  function knownInWindow(w) {
    return D.requests.filter(function (r) {
      if (r.invited < w.from || r.invited > w.to) { return false; }
      return r.lines.some(function (l) { return l.part && I.lastQuoteBefore(l.part, r.invited); });
    });
  }
  function facts(after) {
    var use = (USE[WHO] || USE.regular)[after ? "after" : "during"];
    var lostN = I.totals(I.scope({ buyer: null, mfr: null, cat: null, loc: null }, I.EVER).views).lost.length;
    var known = knownInWindow(trialWindow(after)).length;
    var out = [];
    if (use.lookups) { out.push({ k: "lookups", n: use.lookups, text: use.lookups === 1 ? "You looked up 1 part and saw what you quoted before." : "You looked up " + count(use.lookups) + " parts and saw what you quoted before." }); }
    if (known && I.REL === 2) { out.push({ k: "known", n: known, text: known === 1 ? "1 of your invitations had a part you'd quoted before, with your last price next to it." : count(known) + " of your invitations had parts you'd quoted before, with your last price next to them." }); }
    if (use.exports) { out.push({ k: "exports", n: use.exports, text: use.exports === 1 ? "You exported your closed requests once." : use.exports === 2 ? "You exported your closed requests twice." : "You exported your closed requests " + count(use.exports) + " times." }); }
    var opened = Math.min(use.lost, lostN);
    if (opened) { out.push({ k: "lost", n: opened, text: opened === 1 ? "You opened 1 lost quote to see what was different in it." : "You opened " + count(opened) + " lost quotes to see what was different in them." }); }
    return out;
  }
  NX.trialFacts = facts;
  NX.trialEnd = "January 10";
  function trialBlock(after) {
    var list = facts(after);
    if (!list.length) { return ""; }
    var items = '<ul class="nx-trial-facts">' + list.map(function (x) { return '<li data-fact="' + x.k + '">' + esc(x.text) + "</li>"; }).join("") + "</ul>";
    if (!after) {
      return '<section class="rc-adv-card nx-block nx-trial" id="trial" aria-labelledby="trial-title"><div class="nx-block-head"><h3 class="nx-block-title" id="trial-title">What you got from the trial</h3></div><p class="nx-note">Since your Pro trial started on December 17.</p>' + items + "</section>";
    }
    return '<section class="rc-adv-card nx-block nx-trial is-ended" id="trial" aria-labelledby="trial-title"><div class="nx-block-head"><h3 class="nx-block-title" id="trial-title">What you got from the Pro trial</h3></div>' +
      '<p class="nx-intro">Your trial ended on January 10. On Free you keep your results, won quotes and invitations.</p>' + items +
      '<p class="nx-lock-price">' + esc(NX.priceLine()) + '</p><div class="nx-finding-actions"><button type="button" class="rc-adv-button nx-action" data-act="plans">See plans</button><button type="button" class="rc-adv-link-button" data-act="trial-close">Close</button></div></section>';
  }
  NX.blocks.trial = function () { return NX.ctx.plan === "trial" ? trialBlock(false) : ""; };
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
