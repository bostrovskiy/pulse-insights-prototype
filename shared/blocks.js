/* Insights: the blocks. Each block renders from the current context (NX.ctx) and returns HTML. */
(function () {
  "use strict";
  var NX = window.NX = window.NX || {};
  var M = window.PROTO_MODEL;
  var I = window.PROTO_INSIGHTS;
  var U = window.PROTO_UI;
  var MK = window.PROTO_MARKET;
  var D = M.D;
  var esc = U.esc; var attr = U.attr; var count = U.count; var usd = U.usd; var unit = U.unit; var NO = U.NO_VALUE;

  var GROUP_TITLE = { lines: "Some items had no price", pricing: "Price above your usual", lead: "Delivery later than requested", other: "Nothing stands out" };
  var GROUP_BODY = {
    lines: "At least one requested item had no price in your quote.",
    pricing: "At least one part was priced above your own usual price for it.",
    lead: "Your promised delivery was later than the date the buyer asked for.",
    other: "Complete, at your usual price and on time. We can't tell what decided these.",
  };
  var GROUP_SUGGEST = {
    lines: "Price every item, or mark the ones you can't supply.",
    pricing: "Check the price on these parts before you quote them again.",
    lead: "Check stock and delivery before you quote these parts.",
    other: "You could ask the buyer for feedback on these.",
  };
  var GROUP_Q = { lines: "some items had no price", pricing: "price above your usual", lead: "delivery later than requested", other: "nothing stands out" };
  var DELIVERY_LABEL = { on_time: "On time", late_1_7: "1\u20137 days late", late_8_plus: "8+ days late", no_date: "No delivery date given", lead_missing: "Your quote had no delivery time" };
  var PRICE_LABEL = { below: "Below usual", same: "Same as usual", above_0_10: "Up to 10% above", above_10_plus: "More than 10% above", no_history: "No earlier price" };
  var QUARTER_LABEL = { first: "First quarter of the bidding time", second: "Second quarter", third: "Third quarter", last: "Last quarter of the bidding time" };
  var DIM_LABEL = { buyer: "Buyer", manufacturer: "Manufacturer", category: "Category", part: "Part", location: "Location" };
  var DIM_PLURAL = { buyer: "buyer", manufacturer: "manufacturer", category: "category", part: "part", location: "location" };
  var TOPIC = { lines: "Items without a price", delivery: "Delivery dates", price: "Your price against your usual", buyer: "Your weakest buyer", strong: "Where you win most", early: "How early you quote", market: "Prices by category" };
  var RESULT = { won: "Won", partial: "Partly won", lost: "Not won", pending: "Waiting for a decision", no_answer: "No answer", declined: "Declined", canceled: "Canceled by the buyer", open: "Open" };

  function ctx() { return NX.ctx; }
  function plural(n, one, other) { return count(n) + " " + (n === 1 ? one : other); }
  function pct(a, b) { return Math.round((a / b) * 100) + "%"; }
  function rateCell(won, closed) { return closed < 5 ? '<span class="nx-muted">Too few to rate</span>' : "<strong>" + pct(won, closed) + "</strong>"; }

  // ── Links ──────────────────────────────────────────────────────────────────────────────────
  var FREE_LISTS = { w: true, inv: true, na: true, dec: true };
  function listAllowed(spec) { return ctx().plan !== "free" || !!FREE_LISTS[String(spec).split("~")[0]]; }
  NX.listAllowed = function (spec, plan) { return plan !== "free" || !!FREE_LISTS[String(spec).split("~")[0]]; };
  function listLink(spec, text, label, lin) {
    if (!listAllowed(spec)) { return text; }
    return '<a class="rc-adv-ex-link nx-num" href="' + attr(NX.listHref(spec, lin)) + '" data-list="' + attr(spec) + '"' + (label ? ' aria-label="' + attr(label) + '"' : "") + ">" + text + "</a>";
  }
  function numLink(n, spec, label, lin) { return n > 0 ? listLink(spec, count(n), label, lin) : count(n); }
  function wonOf(won, closed, spec, label, lin) {
    var text = count(won) + " of " + count(closed);
    return closed > 0 ? listLink(spec, text, label, lin) : text;
  }
  function cardLink(dim, key, text, cls) {
    return '<a class="rc-adv-ex-link ' + (cls || "") + '" href="' + attr(NX.cardHref(dim, key)) + '">' + text + "</a>";
  }
  function partCellHtml(key) {
    var i = I.info(key);
    return cardLink("part", key, esc(i.part_number || i.item), "is-strong");
  }

  // ── Block frame ────────────────────────────────────────────────────────────────────────────
  function frame(id, title, notes, body, opts) {
    opts = opts || {};
    var noteHtml = (notes || []).filter(Boolean).map(function (n) { return '<p class="nx-note">' + n + "</p>"; }).join("");
    return '<section class="rc-adv-card rc-adv-ex nx-block' + (opts.cls ? " " + opts.cls : "") + '" id="' + id + '" aria-labelledby="' + id + '-title"><div class="nx-block-head"><h3 class="nx-block-title" id="' + id + '-title">' + title + "</h3>" +
      (opts.side || "") + "</div>" + noteHtml + body + "</section>";
  }
  function evidence(x) {
    var c = ctx();
    if (x.rule === "noanswer") { return "Out of " + plural(x.base, "invitation", "invitations") + " that closed, " + c.periodText + "."; }
    if (x.rule === "market") { return "Built from closed requests at least 6 months old, from several buyers."; }
    return "Based on " + plural(x.base, "closed quote", "closed quotes") + ", " + c.periodText + ".";
  }
  function findingText(x) {
    switch (x.rule) {
      case "lines": return count(x.n) + " of " + count(x.lost) + " lost quotes had items without a price.";
      case "delivery": return "You won " + count(x.a) + " of " + count(x.b) + " quotes that met the requested date, and " + count(x.c) + " of " + count(x.d) + " that didn't.";
      case "price": return "You won " + count(x.a) + " of " + count(x.b) + " quotes at or below your usual price, and " + count(x.c) + " of " + count(x.d) + " priced more than 10% above it.";
      case "buyer": return "You won " + count(x.a) + " of " + count(x.b) + " closed quotes with " + esc(x.name) + ".";
      case "strong": return "You win most often in " + esc(x.name) + ": " + count(x.a) + " of " + count(x.b) + ".";
      case "early": return "You won " + count(x.a) + " of " + count(x.b) + " quotes sent in the first quarter of the bidding time, and " + count(x.c) + " of " + count(x.d) + " sent in the last.";
      case "noanswer": return x.n === 1 ? "1 invitation closed without an answer." : count(x.n) + " invitations closed without an answer.";
      case "market": return "In " + esc(x.name) + ", about " + x.x + "% of your quotes were in the highest third of prices.";
      default: return "";
    }
  }
  function suggestion(x) {
    switch (x.rule) {
      case "lines": return GROUP_SUGGEST.lines;
      case "delivery": return "Check stock and delivery before you quote these parts.";
      case "price": return "Check the price on these " + (x.k === 1 ? "part" : count(x.k) + " parts") + " before you quote them again.";
      case "buyer": return "See what those quotes have in common before you quote the next one.";
      case "strong": return "Put these requests first.";
      case "early": return "Start with requests that have just arrived.";
      case "noanswer": return "Decline the ones you won't quote, so buyers know.";
      case "market": return "See whether you can sharpen your price here.";
      default: return "";
    }
  }
  function findingAction(x, lin) {
    var b = function (href, text, extra) { return '<a class="rc-adv-button nx-action" href="' + attr(href) + '"' + (extra || "") + ">" + text + "</a>"; };
    switch (x.rule) {
      case "lines": return b(NX.listHref("g~lines", lin), "See these quotes", ' data-list="g~lines"');
      case "delivery": return b(NX.blockHref("b5", { open: "lead", at: "b5-lead" }), "See these parts");
      case "price": return b(NX.blockHref("b8", { at: "b8-parts" }), "See these parts");
      case "buyer": return b(NX.cardHref("buyer", x.key), "Open " + esc(x.name));
      case "strong": return b(NX.outHref("open", { cat: x.key }), "See open requests");
      case "early": return b(NX.outHref("new", {}), "See new requests");
      case "noanswer": return b(NX.outHref("invitations", {}), "See open invitations");
      case "market": return b(NX.blockHref("b9", { at: "b9-" + x.key }), "Compare your prices");
      default: return "";
    }
  }
  function detailsHref(x) {
    switch (x.rule) {
      case "lines": return NX.blockHref("b5", { open: "lines", at: "b5-lines" });
      case "delivery": return NX.blockHref("b6", { at: "b6" });
      case "price": return NX.blockHref("b8", { at: "b8" });
      case "buyer": return NX.breakdownHref("buyer");
      case "strong": return NX.breakdownHref("category");
      case "early": return NX.blockHref("b7", { at: "b7" });
      case "noanswer": return NX.blockHref("b12", { at: "b12" });
      case "market": return NX.blockHref("b9", { at: "b9" });
      default: return null;
    }
  }
  function findingItem(x, opts) {
    opts = opts || {};
    var details = opts.details ? detailsHref(x) : null;
    return '<li class="nx-finding"><p class="nx-finding-text">' + findingText(x) + '</p><p class="nx-finding-evidence">' + esc(evidence(x)) + "</p>" +
      '<p class="nx-finding-suggest">' + esc(suggestion(x)) + '</p><div class="nx-finding-actions">' + findingAction(x, opts.lin) +
      (details ? '<a class="rc-adv-link-button nx-details" href="' + attr(details) + '">See details</a>' : "") + "</div></li>";
  }

  // ── B0. What to look at first ─────────────────────────────────────────────────────────────
  function b0() {
    var c = ctx();
    var all = I.findings(c.sc, { market: true }).list;
    var closed = I.totals(c.sc.views).closed.length;
    var body;
    if (c.plan === "free") {
      var open = all.filter(function (x) { return x.rule === "noanswer"; }).slice(0, 1);
      var locked = all.filter(function (x) { return x.rule !== "noanswer"; }).slice(0, 3);
      body = (open.length ? '<ol class="nx-findings">' + open.map(function (x) { return findingItem(x, { details: true }); }).join("") + "</ol>" : '<p class="nx-quiet">No clear pattern in these ' + count(closed) + " quotes yet.</p>") +
        (locked.length ? '<div class="nx-locked-topics"><p><strong>Pro shows ' + (locked.length === 1 ? "one more finding" : count(locked.length) + " more findings") + ":</strong> " + locked.map(function (x) { return esc(TOPIC[x.rule]); }).join(" \u00b7 ") + '.</p><button type="button" class="rc-adv-button" data-act="plans">See Pro plans</button></div>' : "");
    } else {
      var top = all.slice(0, 3);
      body = top.length ? '<ol class="nx-findings">' + top.map(function (x) { return findingItem(x, { details: true }); }).join("") + "</ol>"
        : '<p class="nx-quiet">No clear pattern in these ' + count(closed) + " quotes yet.</p>";
    }
    return frame("b0", "What to look at first", [], body, { cls: "nx-b0" });
  }

  // ── B1. Headline ──────────────────────────────────────────────────────────────────────────
  function b1() {
    var c = ctx();
    var t = I.totals(c.sc.views);
    var fn = I.funnel(c.sc);
    var html;
    if (t.closed.length < 5) {
      html = '<p class="nx-headline">' + (t.quoted === 1 ? "You've sent 1 quote through Pulse so far." : "You've sent " + count(t.quoted) + " quotes through Pulse so far.") + '</p><p class="nx-subline">Win rates appear here after 5 closed quotes.</p>';
    } else {
      html = '<p class="nx-headline">You won ' + wonOf(t.won.length, t.closed.length, "c", "Closed quotes: " + count(t.closed.length)) + " closed quotes.</p>";
      if (c.plan === "free") {
        if (fn.noAnswer.length) { html += '<p class="nx-subline">' + (fn.noAnswer.length === 1 ? "1 invitation closed" : count(fn.noAnswer.length) + " invitations closed") + " without an answer. " + listLink("na", "See them", "See the invitations closed without an answer") + "</p>"; }
      } else if (!c.sc.f.buyer) {
        var rated = I.rows(c.sc, "buyer").filter(function (r) { return r.closed >= 5; }).sort(function (a, b) { return a.rate - b.rate || b.closed - a.closed; });
        if (rated.length) {
          var w = rated[0];
          html += '<p class="nx-subline">Lowest win rate: ' + cardLink("buyer", w.key, esc(w.name)) + ", " + count(w.won) + " of " + count(w.closed) + ".</p>";
        }
      }
    }
    return '<section class="nx-b1" id="b1" aria-label="Summary">' + html + "</section>";
  }

  // ── B2. Numbers ───────────────────────────────────────────────────────────────────────────
  function b2() {
    var c = ctx();
    var t = I.totals(c.sc.views);
    var fn = I.funnel(c.sc);
    var thin = t.closed.length < 5;
    var cell = function (key, label, value, caption) {
      return '<div class="rc-adv-kpi-cell"><div class="rc-adv-kpi" data-kpi="' + key + '"><span class="rc-adv-kpi-label">' + label + '</span><span class="rc-adv-kpi-value">' + value + '</span><span class="rc-adv-kpi-caption"><span class="rc-adv-kpi-caption-text">' + caption + "</span></span></div></div>";
    };
    var big = function (n, spec, label) { return n > 0 && listAllowed(spec) ? '<a class="rc-adv-kpi-link" href="' + attr(NX.listHref(spec)) + '" data-list="' + spec + '" aria-label="' + attr(label) + '">' + count(n) + "</a>" : "<span>" + count(n) + "</span>"; };
    var html = '<div class="rc-adv-kpi-strip nx-kpis" id="b2">' +
      cell("invitations", "Invitations", big(fn.invitations.length, "inv", count(fn.invitations.length) + " invitations, see the list"), esc(plural(fn.noAnswer.length, "without an answer", "without an answer"))) +
      cell("quoted", "Quoted", big(t.quoted, "q", count(t.quoted) + " quoted requests, see the list"), esc(count(t.pending.length) + " waiting for a decision")) +
      cell("won", "Won", big(t.won.length, "w", count(t.won.length) + " won quotes, see the list"), esc(count(t.lost.length) + " not won")) +
      cell("win_rate", "Win rate", "<span>" + (thin ? NO : pct(t.won.length, t.closed.length)) + "</span>", esc(thin ? "Shown after 5 closed quotes" : "of " + count(t.closed.length) + " closed"));
    if (!(thin && t.value === 0)) {
      html += cell("value", "Awarded value", t.won.length ? '<a class="rc-adv-kpi-link" href="' + attr(NX.listHref("w")) + '" data-list="w" aria-label="' + attr(usd(t.value) + " awarded, see the won quotes") + '">' + usd(t.value) + "</a>" : "<span>" + usd(0) + "</span>", "your awarded lines");
    }
    return html + "</div>";
  }

  // ── B3. Results over time ─────────────────────────────────────────────────────────────────
  function series(views, w) {
    var weeks = (Date.parse(w.to) - Date.parse(w.from)) / 86400000 <= 120;
    var keyOf = function (day) { return weeks ? M.mondayOf(day) : day.slice(0, 7); };
    var keys = [];
    var cur = weeks ? M.mondayOf(w.from) : w.from.slice(0, 7);
    var guard = 0;
    while ((weeks ? cur <= w.to : cur <= w.to.slice(0, 7)) && guard < 400) {
      keys.push(cur);
      if (weeks) { cur = M.shiftIso(cur, 7); } else { var y = Number(cur.slice(0, 4)); var mo = Number(cur.slice(5, 7)) + 1; if (mo > 12) { mo = 1; y += 1; } cur = y + "-" + (mo < 10 ? "0" : "") + mo; }
      guard += 1;
    }
    var b = {};
    keys.forEach(function (k) { b[k] = { key: k, won: 0, lost: 0, pending: 0, vw: 0, vl: 0, vp: 0 }; });
    views.forEach(function (v) {
      var x = b[keyOf(v.day)];
      if (!x) { return; }
      if (v.decision === "won") { x.won += 1; x.vw += v.value; x.vl += Math.max(0, v.bid - v.value); }
      else if (v.decision === "lost") { x.lost += 1; x.vl += v.bid; }
      else { x.pending += 1; x.vp += v.bid; }
    });
    return { weeks: weeks, rows: keys.map(function (k) { return b[k]; }) };
  }
  function b3() {
    var c = ctx();
    if (!c.sc.views.length) { return frame("b3", "Results over time", [], '<p class="nx-quiet">No quotes in this period.</p>'); }
    var value = c.params.m === "value";
    var s = series(c.sc.views, c.w);
    var tot = function (x) { return value ? x.vw + x.vl + x.vp : x.won + x.lost + x.pending; };
    var max = Math.max.apply(null, s.rows.map(tot).concat([1]));
    var h = function (v) { return Math.round((v / max) * 150) + "px"; };
    var fmt = function (n) { return value ? usd(n) : count(n); };
    var seg = '<div class="rc-insights-segmented" role="group" aria-label="Show requests or value">' + [["requests", "Requests"], ["value", "Value"]].map(function (it) {
      var on = (value ? "value" : "requests") === it[0];
      return '<button type="button" class="rc-insights-segment' + (on ? " is-active" : "") + '" aria-pressed="' + on + '" data-act="measure" data-value="' + it[0] + '">' + it[1] + "</button>";
    }).join("") + "</div>";
    var legend = '<div class="rc-adv-legend"><span class="rc-adv-legend-item"><span aria-hidden="true" class="rc-adv-swatch is-awarded"></span>Won</span><span class="rc-adv-legend-item"><span aria-hidden="true" class="rc-adv-swatch is-not-awarded"></span>Not won</span><span class="rc-adv-legend-item"><span aria-hidden="true" class="rc-adv-swatch is-pending"></span>Waiting for a decision</span><span class="nx-muted">By the ' + (s.weeks ? "week" : "month") + " you quoted</span></div>";
    var label = function (x) { return s.weeks ? U.dateShort(x.key) : U.MONTHS[Number(x.key.slice(5, 7)) - 1]; };
    var cols = s.rows.map(function (x) {
      var n = x.won + x.lost + x.pending;
      var desc = (s.weeks ? "Week of " + U.date(x.key) : U.MONTHS_LONG[Number(x.key.slice(5, 7)) - 1] + " " + x.key.slice(0, 4)) + ": " + fmt(value ? x.vw : x.won) + " won, " + fmt(value ? x.vl : x.lost) + " not won, " + fmt(value ? x.vp : x.pending) + " waiting";
      var spec = (s.weeks ? "wk~" : "mo~") + x.key;
      var total = n > 0 && listAllowed(spec) ? '<a class="rc-adv-week-total nx-week-link" href="' + attr(NX.listHref(spec)) + '" data-list="' + spec + '" aria-label="' + attr(desc + ". See these quotes") + '">' + fmt(tot(x)) + "</a>" : '<span class="rc-adv-week-total">' + fmt(tot(x)) + "</span>";
      return '<div class="rc-adv-week" title="' + attr(desc) + '">' + total + '<span class="rc-adv-week-seg is-pending" style="height: ' + h(value ? x.vp : x.pending) + ';"></span><span class="rc-adv-week-seg is-not-awarded" style="height: ' + h(value ? x.vl : x.lost) + ';"></span><span class="rc-adv-week-seg is-awarded" style="height: ' + h(value ? x.vw : x.won) + ';"></span></div>';
    }).join("");
    var chart = '<div class="rc-adv-scroll-x"><div class="rc-adv-week-chart" role="group" aria-label="Results by ' + (s.weeks ? "week" : "month") + '" style="min-width: ' + Math.max(520, s.rows.length * 44) + 'px;"><div class="rc-adv-week-columns">' + cols + '</div><div class="rc-adv-week-labels" aria-hidden="true">' + s.rows.map(function (x) { return '<span class="rc-adv-week-label">' + label(x) + "</span>"; }).join("") + "</div></div></div>";
    return frame("b3", "Results over time", [], '<div class="rc-adv-outcomes-controls">' + legend + '<div class="rc-adv-outcomes-actions">' + seg + "</div></div>" + chart +
      (value ? '<p class="nx-note">US dollars. When a buyer awards only some of your lines, the rest count as not won.</p>' : ""));
  }

  // ── Tables ────────────────────────────────────────────────────────────────────────────────
  function sortHead(table, key, label, numeric) {
    var sort = NX.sortOf(table);
    return U.sortHeader(table, key, label, numeric, sort);
  }
  function tableWrap(inner, cls) { return '<div class="rc-adv-ex-table-wrap nx-table-wrap' + (cls ? " " + cls : "") + '">' + inner + "</div>"; }

  // ── B4. Breakdown ─────────────────────────────────────────────────────────────────────────
  var B4_GET = {
    name: function (r) { return r.name; }, quoted: function (r) { return r.quoted; }, won: function (r) { return r.won * 10000 + r.closed; },
    rate: function (r) { return r.closed >= 5 ? r.rate : null; }, value: function (r) { return r.won ? r.value : null; },
    posted: function (r) { return r.demand && r.demand.enough ? I.rangeLow(r.demand.posted) : null; }, invited: function (r) { return r.demand ? r.demand.invited.length : null; },
  };
  function showBy(param, current, label) {
    var dims = ["buyer", "manufacturer", "category", "part", "location"];
    return '<div class="nx-showby"><span class="nx-showby-label" id="showby-' + param + '">' + (label || "Show by") + '</span><div class="rc-insights-segmented" role="group" aria-labelledby="showby-' + param + '">' + dims.map(function (d) {
      var on = d === current;
      return '<button type="button" class="rc-insights-segment' + (on ? " is-active" : "") + '" aria-pressed="' + on + '" data-act="showby" data-value="' + d + '">' + DIM_LABEL[d] + "</button>";
    }).join("") + "</div></div>";
  }
  function extremesLine(list) {
    var e = I.extremes(list);
    if (!e) { return '<p class="nx-lead">Too few closed quotes to compare yet.</p>'; }
    var link = function (r) { return r.dim === "part" ? partCellHtml(r.key) : cardLink(r.dim, r.key, esc(r.name)); };
    return '<p class="nx-lead">Strongest: ' + link(e.best) + ", " + count(e.best.won) + " of " + count(e.best.closed) + "." +
      (e.worst ? " Weakest: " + link(e.worst) + ", " + count(e.worst.won) + " of " + count(e.worst.closed) + "." : "") + "</p>";
  }
  function b4(dim, opts) {
    opts = opts || {};
    var c = ctx();
    var list = I.rows(c.sc, dim);
    var withDemand = !!opts.demand;
    var dem = {};
    if (withDemand) { I.demand(c.f).forEach(function (d) { dem[d.key] = d; }); }
    list.forEach(function (r) { r.demand = withDemand ? dem[r.key] || null : null; });
    var table = "b4-" + dim;
    var sort = NX.sortOf(table, { key: "quoted", dir: "desc" });
    var named = U.sortRows(list.filter(function (r) { return !r.unknown; }), sort, B4_GET).concat(list.filter(function (r) { return r.unknown; }));
    var head = "<tr>" + sortHead(table, "name", DIM_LABEL[dim], false) + sortHead(table, "quoted", "Quoted", true) + sortHead(table, "won", "Won / closed", true) + sortHead(table, "rate", "Win rate", true) + sortHead(table, "value", "Awarded value", true) +
      (withDemand ? sortHead(table, "posted", "Requests posted", true) + sortHead(table, "invited", "You were invited to", true) : "") + "</tr>";
    var body = named.map(function (r) {
      var nm = r.name;
      var nameCell = r.unknown ? '<span class="nx-muted">' + esc(nm) + "</span>" : dim === "part" ? partCellHtml(r.key) + '<span class="nx-cell-sub">' + esc(I.info(r.key).item) + "</span>" : cardLink(dim, r.key, esc(nm));
      var demCells = "";
      if (withDemand) {
        var d = r.demand;
        demCells = !d ? '<td class="is-numeric">' + NO + '</td><td class="is-numeric">' + NO + "</td>"
          : '<td class="is-numeric">' + (d.enough ? esc(d.posted) : '<span class="nx-muted">Not enough buyers to show.</span>') + '</td><td class="is-numeric">' + numLink(d.invited.length, "b11~" + d.key + "~inv", "Invitations in " + d.name + ", past 12 months") + "</td>";
      }
      return '<tr><th scope="row">' + nameCell + '</th><td class="is-numeric">' + numLink(r.quoted, "e~" + dim + "~" + r.key + "~q", "Quoted requests, " + nm) +
        '</td><td class="is-numeric">' + wonOf(r.won, r.closed, "e~" + dim + "~" + r.key + "~c", "Closed quotes, " + nm) + '</td><td class="is-numeric">' + rateCell(r.won, r.closed) +
        '</td><td class="is-numeric">' + (r.won ? listLink("e~" + dim + "~" + r.key + "~w", usd(r.value), "Won quotes, " + nm) : NO) + "</td>" + demCells + "</tr>";
    }).join("");
    var notes = [];
    if (dim === "manufacturer" || dim === "category" || dim === "part") { notes.push("A quote with several " + (dim === "part" ? "parts" : dim === "manufacturer" ? "manufacturers" : "categories") + " counts in each of their rows. Won and awarded value count only your awarded lines in that row."); }
    if (withDemand) { notes.push("Requests posted and You were invited to: closed requests from several buyers over the past 12 months, shown as ranges. These two columns ignore the period and the filters."); }
    var title = opts.title || "Results by " + DIM_PLURAL[dim];
    var side = opts.switcher ? showBy("by", dim) : "";
    var content = list.length ? extremesLine(list) + tableWrap('<table class="rc-adv-ex-table is-wide nx-table nx-sticky"><thead>' + head + "</thead><tbody>" + body + "</tbody></table>") : '<p class="nx-quiet">No quotes with these filters.</p>';
    return frame("b4", title, [], '<div class="rc-adv-ex">' + content + "</div>" + notes.map(function (n) { return '<p class="nx-note">' + esc(n) + "</p>"; }).join(""), { side: side, cls: "nx-b4" });
  }

  // ── B5. What your lost quotes have in common ──────────────────────────────────────────────
  function stoodOut(v, g) {
    if (g === "lines") { var n = v.lines.filter(function (l) { return l.price === null; }).length; return n === 1 ? "1 item without a price" : count(n) + " items without a price"; }
    if (g === "pricing") {
      var top = v.ratios.slice().sort(function (a, b) { return b.ratio - a.ratio; })[0];
      return esc(I.partLabel(top.key)) + " " + U.vsUsual(top.ratio - 1) + " over your usual";
    }
    if (g === "lead") { return "Delivery " + plural(v.late, "day", "days") + " later than requested"; }
    return "Complete, usual price, on time";
  }
  // ── The supplier's own quote, opened in place under a request row ─────────────────────────
  NX.rowOpen = NX.rowOpen || {};
  function lineResult(r, f, ql) {
    if (r.status !== "quoted" || !r.quote) { return RESULT[r.status] || r.status; }
    if (!ql || ql.price === null) { return "Not quoted"; }
    if (f.decision === "pending") { return "Waiting for a decision"; }
    return f.decision === "won" && f.lineAwarded(ql) ? "Won" : "Not won";
  }
  function quoteDetail(r) {
    var q = r.quote && r.status !== "canceled" ? r.quote : (r.quote || null);
    var f = r.quote && r.status === "quoted" ? M.facts(r) : null;
    var rows = r.lines.map(function (req) {
      var k = I.keyOf(req);
      var i = I.info(k);
      var ql = q ? q.lines.find(function (l) { return I.keyOf(l) === k; }) : null;
      var priced = ql && ql.price !== null;
      var promised = priced && ql.lead !== null && ql.lead !== undefined ? U.date(M.shiftIso(q.submitted.slice(0, 10), ql.lead)) + '<span class="nx-cell-sub">' + plural(ql.lead, "day", "days") + "</span>" : NO;
      return '<tr><th scope="row">' + (i.part_number ? esc(i.part_number) : '<span class="nx-muted">No part number</span>') + "</th><td>" + esc(i.item) + '</td><td class="is-numeric">' + count(req.qty) + " " + esc(i.uom || "EA") +
        '</td><td class="is-numeric">' + (priced ? unit(ql.price) : q ? '<span class="nx-muted">Not priced</span>' : NO) + "</td><td>" + promised + "</td><td>" + (r.requested_delivery ? U.date(r.requested_delivery) : '<span class="nx-muted">Not given</span>') + "</td><td>" + esc(lineResult(r, f, ql)) + "</td></tr>";
    }).join("");
    var intro = q ? "Your quote" + (r.quote.submitted ? ", sent " + U.date(r.quote.submitted.slice(0, 10)) : "") + "." : "You didn't send a quote. Requested items:";
    return '<div class="nx-detail"><p class="nx-detail-intro">' + esc(intro) + '</p><div class="nx-detail-scroll"><table class="nx-detail-table"><thead><tr><th scope="col">Part</th><th scope="col">Item</th><th scope="col" class="is-numeric">Quantity</th><th scope="col" class="is-numeric">Unit price</th><th scope="col">Promised delivery</th><th scope="col">Requested date</th><th scope="col">Result</th></tr></thead><tbody>' + rows + "</tbody></table></div></div>";
  }
  function rowToggle(r, scopeKey) {
    var key = scopeKey + ":" + r.id;
    var open = !!NX.rowOpen[key];
    return '<button type="button" class="nx-row-toggle" data-act="row" data-value="' + attr(key) + '" aria-expanded="' + open + '" aria-controls="d-' + attr(key.replace(/[^a-z0-9]/gi, "-")) + '"><span class="nx-row-glyph" aria-hidden="true">' + (open ? "\u25be" : "\u25b8") + '</span><span class="nx-req-id">' + esc(r.buyer_rfq) + '</span><span class="rc-adv-sr-only">, ' + (open ? "hide" : "show") + " your quote</span></button>";
  }
  function detailRow(r, scopeKey, cols) {
    var key = scopeKey + ":" + r.id;
    if (!NX.rowOpen[key]) { return ""; }
    return '<tr class="nx-detail-row" id="d-' + attr(key.replace(/[^a-z0-9]/gi, "-")) + '"><td colspan="' + cols + '">' + quoteDetail(r) + "</td></tr>";
  }
  NX.rowToggle = rowToggle;
  NX.detailRow = detailRow;

  function shortTable(list, g) {
    var rows = list.slice().sort(function (a, b) { return a.r.quote.decided < b.r.quote.decided ? 1 : -1; }).slice(0, 5);
    return tableWrap('<table class="rc-adv-ex-table nx-table nx-sticky"><thead><tr><th scope="col">Request</th><th scope="col">Closed</th><th scope="col">Buyer</th><th scope="col">What stood out</th></tr></thead><tbody>' +
      rows.map(function (v) {
        var sk = "g-" + g;
        return '<tr><th scope="row">' + rowToggle(v.r, sk) + '<span class="nx-cell-sub">' + esc(v.r.title) + "</span></th><td>" + U.date(v.r.quote.decided) + "</td><td>" + esc(I.name("buyer", v.r.buyer)) + "</td><td>" + stoodOut(v, g) + "</td></tr>" + detailRow(v.r, sk, 4);
      }).join("") + "</tbody></table>", "is-bare");
  }
  function b5(opts) {
    opts = opts || {};
    var c = ctx();
    var g = I.groups(c.sc.views);
    var lost = g.lost.length;
    var openSet = (c.params.open || "").split(",");
    var lin = opts.lin;
    var intro = "Buyers rarely give a reason. We compare each lost quote with the request and with your own earlier quotes. Each quote is counted once, in the first group that fits.";
    if (!lost) {
      return frame("b5", "What your lost quotes have in common", [], '<p class="nx-intro">' + esc(intro) + '</p><p class="nx-quiet">No lost quotes ' + (c.card ? "here " : "") + "in this period.</p>");
    }
    var rows = I.GROUPS.map(function (key) {
      var list = g[key];
      var n = list.length;
      var open = openSet.indexOf(key) >= 0 && n > 0;
      var id = "b5-" + key;
      var bar = '<span class="nx-bar" aria-hidden="true"><span class="nx-bar-fill" style="width: ' + Math.round((n / lost) * 100) + '%;"></span></span>';
      var head = n > 0
        ? '<button type="button" class="nx-group-toggle" aria-expanded="' + open + '" aria-controls="' + id + '-body" data-act="group" data-group="' + key + '"><span class="nx-group-glyph" aria-hidden="true">' + (open ? "\u25be" : "\u25b8") + '</span><span class="nx-group-name">' + GROUP_TITLE[key] + '</span><span class="nx-group-count">' + count(n) + " of " + count(lost) + " lost quotes</span>" + bar + "</button>"
        : '<div class="nx-group-toggle is-empty"><span class="nx-group-glyph" aria-hidden="true"></span><span class="nx-group-name">' + GROUP_TITLE[key] + '</span><span class="nx-group-count">0 of ' + count(lost) + " lost quotes</span>" + bar + "</div>";
      var body = open ? '<div class="nx-group-body" id="' + id + '-body"><p>' + esc(GROUP_BODY[key]) + '</p><p class="nx-finding-suggest">' + esc(GROUP_SUGGEST[key]) + "</p>" + shortTable(list, key) +
        '<div><a class="rc-adv-button" href="' + attr(NX.listHref("g~" + key, lin)) + '" data-list="g~' + key + '">Open all ' + plural(n, "request", "requests") + "</a></div></div>" : "";
      return '<li class="nx-group' + (open ? " is-open" : "") + '" id="' + id + '">' + head + body + "</li>";
    }).join("");
    return frame("b5", "What your lost quotes have in common", [], '<p class="nx-intro">' + esc(intro) + '</p><ul class="nx-groups">' + rows + '</ul><p class="nx-note">Fairmarkit doesn\'t share other suppliers\' prices.</p>');
  }

  // ── Where it happens ──────────────────────────────────────────────────────────────────────
  function where() {
    var c = ctx();
    var dim = c.params.by || "buyer";
    var list = I.rows(c.sc, dim).map(function (r) { var g = I.groups(r.views); r.g = g; return r; }).filter(function (r) { return r.g.lost.length > 0; });
    list.sort(function (a, b) { return (a.unknown - b.unknown) || b.g.lost.length - a.g.lost.length || a.name.localeCompare(b.name); });
    var head = '<tr><th scope="col">' + DIM_LABEL[dim] + '</th><th scope="col" class="is-numeric">Lost quotes</th>' + I.GROUPS.map(function (k) { return '<th scope="col" class="is-numeric">' + GROUP_TITLE[k] + "</th>"; }).join("") + "</tr>";
    var body = list.map(function (r) {
      var nm = r.unknown ? '<span class="nx-muted">' + esc(r.name) + "</span>" : dim === "part" ? partCellHtml(r.key) : cardLink(dim, r.key, esc(r.name));
      return '<tr><th scope="row">' + nm + '</th><td class="is-numeric">' + numLink(r.g.lost.length, "eg~" + dim + "~" + r.key + "~lost", "Lost quotes, " + r.name) + "</td>" +
        I.GROUPS.map(function (k) { return '<td class="is-numeric">' + numLink(r.g[k].length, "eg~" + dim + "~" + r.key + "~" + k, "Lost quotes, " + r.name + ", " + GROUP_Q[k]) + "</td>"; }).join("") + "</tr>";
    }).join("");
    var notes = dim === "manufacturer" || dim === "category" || dim === "part" ? ["A quote with several " + (dim === "part" ? "parts" : dim === "manufacturer" ? "manufacturers" : "categories") + " counts in each of their rows, judged on that row's items only."] : [];
    var content = list.length ? tableWrap('<table class="rc-adv-ex-table is-wide nx-table nx-sticky"><thead>' + head + "</thead><tbody>" + body + "</tbody></table>") : '<p class="nx-quiet">No lost quotes with these filters.</p>';
    return frame("where", "Where it happens", [], '<div class="rc-adv-ex">' + content + "</div>" + notes.map(function (n) { return '<p class="nx-note">' + esc(n) + "</p>"; }).join(""), { side: showBy("by", dim) });
  }

  // ── Bucket table (B6, B7, B8) ─────────────────────────────────────────────────────────────
  function bucketTable(rows, labels, specPrefix, colLabel, lin) {
    return tableWrap('<table class="rc-adv-ex-table nx-table nx-sticky"><thead><tr><th scope="col">' + colLabel + '</th><th scope="col" class="is-numeric">Won / closed</th><th scope="col">Win rate</th></tr></thead><tbody>' +
      rows.map(function (b) {
        var r = b.closed >= 5 ? Math.round((b.won / b.closed) * 100) : null;
        var rateHtml = r === null ? '<span class="nx-muted">' + (b.closed ? "Too few to rate" : NO) + "</span>" : '<span class="rc-adv-ex-rate"><span class="rc-adv-ex-rate-track" aria-hidden="true"><span class="rc-adv-ex-rate-fill" style="width: ' + r + '%;"></span></span><strong>' + r + "%</strong></span>";
        return '<tr><th scope="row">' + esc(labels[b.bucket]) + '</th><td class="is-numeric">' + wonOf(b.won, b.closed, specPrefix + b.bucket, "Closed quotes, " + labels[b.bucket], lin) + "</td><td>" + rateHtml + "</td></tr>";
      }).join("") + "</tbody></table>", "is-bare");
  }

  // ── B6. Win rate by promised delivery ─────────────────────────────────────────────────────
  function b6(opts) {
    opts = opts || {};
    var c = ctx();
    var rows = I.delivery(c.sc.views).filter(function (b) { return b.bucket !== "lead_missing" || b.closed > 0; });
    var x = I.findingOf(c.sc, "delivery", { exclude: { buyer: true, strong: true } });
    var title = x ? findingText(x) : "Win rate by promised delivery";
    var closed = rows.reduce(function (s, b) { return s + b.closed; }, 0);
    var notes = [x ? esc(evidence(x)) : null];
    var body = closed ? bucketTable(rows, DELIVERY_LABEL, "dl~", "Promised delivery", opts.lin) : '<p class="nx-quiet">No closed quotes in this period.</p>';
    return frame("b6", title, notes, body + '<p class="nx-note">Promised delivery is your quote date plus your longest lead time, against the date the buyer asked for. It is what you promised, not what was delivered.</p>');
  }

  // ── B7. Win rate by how early you quote ───────────────────────────────────────────────────
  function b7() {
    var c = ctx();
    var rows = I.timing(c.sc.views);
    var closed = rows.reduce(function (s, b) { return s + b.closed; }, 0);
    var x = I.findingOf(c.sc, "early", { exclude: { buyer: true, strong: true } });
    var title = x ? findingText(x) : "Win rate by how early you quote";
    if (closed < 20) {
      return frame("b7", title, [], '<p class="nx-quiet">Shown from 20 closed quotes. You have ' + count(closed) + " so far.</p>");
    }
    return frame("b7", title, [x ? esc(evidence(x)) : null], bucketTable(rows, QUARTER_LABEL, "qt~", "When you sent the quote") +
      '<p class="nx-note">The bidding time runs from the invitation to the close of the request.</p>');
  }

  // ── B8. Your price against your usual price ───────────────────────────────────────────────
  function deliveryPromised(e) {
    if (e.lead === null || e.lead === undefined) { return '<span class="nx-muted">No lead time</span>'; }
    var days = plural(e.lead, "day", "days");
    if (e.noDate || e.late === null) { return days; }
    return days + " \u00b7 " + (e.late <= 0 ? "on time" : plural(e.late, "day", "days") + " late");
  }
  function b8() {
    var c = ctx();
    var rows = I.price(c.sc.views);
    var compared = rows.filter(function (b) { return b.bucket !== "no_history"; });
    var noHist = rows[4].closed;
    var x = I.findingOf(c.sc, "price", { exclude: { buyer: true, strong: true } });
    var title = x ? findingText(x) : "Your price against your usual price";
    var parts = I.lostAbove(c.sc.views);
    var table = parts.length ? tableWrap('<table class="rc-adv-ex-table is-wide nx-table nx-sticky"><thead><tr><th scope="col">Part</th><th scope="col">Item</th><th scope="col">Buyer</th><th scope="col">Category</th><th scope="col" class="is-numeric">Your usual price</th><th scope="col" class="is-numeric">You quoted</th><th scope="col" class="is-numeric">Above usual by</th><th scope="col">Delivery promised</th><th scope="col" class="is-numeric">Lost quotes</th></tr></thead><tbody>' +
      parts.map(function (e) {
        var i = e.info;
        var name = i.part_number ? partCellHtml(e.key) : cardLink("part", e.key, '<span class="nx-muted">No part number</span>');
        var buyers = [];
        e.views.forEach(function (v) { var bn = I.name("buyer", v.r.buyer); if (buyers.indexOf(bn) < 0) { buyers.push(bn); } });
        buyers.sort();
        var bkey = "b8b:" + e.key;
        var bopen = !!NX.rowOpen[bkey];
        var buyerCell = buyers.length === 1 ? esc(buyers[0]) : '<button type="button" class="nx-cell-toggle" data-act="row" data-value="' + attr(bkey) + '" aria-expanded="' + bopen + '">' + count(buyers.length) + ' buyers<span class="nx-row-glyph" aria-hidden="true"> ' + (bopen ? "\u25be" : "\u25b8") + "</span></button>" + (bopen ? '<span class="nx-cell-sub nx-cell-list">' + buyers.map(esc).join("<br>") + "</span>" : "");
        var catName = i.category ? I.name("category", i.category) : "Unclassified";
        return '<tr><th scope="row">' + name + '</th><td class="is-muted nx-wrap">' + esc(i.item) + '</td><td class="nx-wrap">' + buyerCell + '</td><td class="nx-wrap">' + esc(catName) + '</td><td class="is-numeric">' + unit(e.usual) + '</td><td class="is-numeric">' + e.prices.map(unit).join(", ") + '</td><td class="is-numeric"><strong>' + U.vsUsual(e.above) + "</strong></td><td>" + deliveryPromised(e) + '</td><td class="is-numeric">' + numLink(e.views.length, "la~" + e.key, "Lost quotes with " + I.partLabel(e.key) + " above your usual price") + "</td></tr>";
      }).join("") + "</tbody></table>") : '<p class="nx-quiet">No parts lost above your usual price in this period.</p>';
    var body = '<p class="nx-intro">Your usual price is the middle of your own quotes for the same part over the 12 months before.</p>' +
      bucketTable(compared, PRICE_LABEL, "pb~", "Your price against your usual") +
      (noHist ? '<p class="nx-note">' + plural(noHist, "closed quote", "closed quotes") + " had no earlier price for the same part, so " + (noHist === 1 ? "it isn't" : "they aren't") + " in this table. A quote counts under its highest-priced part.</p>" : '<p class="nx-note">A quote counts under its highest-priced part.</p>') +
      '<h4 class="nx-subtitle" id="b8-parts" tabindex="-1">Parts you lost above your usual price</h4>' + '<div class="rc-adv-ex">' + table + "</div>";
    return frame("b8", title, [x ? esc(evidence(x)) : null], body);
  }

  // ── B9. Your prices against other suppliers, by category ──────────────────────────────────
  function b9() {
    var c = ctx();
    var hl = c.params.hl || (c.params.at && c.params.at.indexOf("b9-") === 0 ? c.params.at.slice(3) : null);
    var cats = D.categories.filter(function (x) { return !c.f.cat || x.id === c.f.cat; });
    var x = I.findingOf(c.sc, "market", {});
    var title = x ? findingText(x) : "Your prices against other suppliers, by category";
    var rows = cats.map(function (cat) {
      var m = MK.prices[cat.id] || { enough: false };
      var inner;
      if (!m.enough) {
        inner = '<p class="nx-quiet">Not enough requests to compare yet.</p>';
      } else {
        var seg = function (cls, label, v) { return '<span class="nx-third ' + cls + '" style="flex: ' + v + ' 1 0px;"><span class="nx-third-text">' + label + " about " + v + "%</span></span>"; };
        inner = '<div class="nx-thirds" role="img" aria-label="' + attr("Lowest third about " + m.lowest + "%, middle third about " + m.middle + "%, highest third about " + m.highest + "%") + '">' +
          seg("is-low", "Lowest third", m.lowest) + seg("is-mid", "Middle", m.middle) + seg("is-high", "Highest third", m.highest) + "</div>" +
          '<p class="nx-b9-line">You win about ' + m.winAtOrBelow + "% of quotes at or below the middle price, and about " + m.winAbove + "% above it.</p>";
      }
      return '<li class="nx-b9-row' + (hl === cat.id ? " is-highlight" : "") + '" id="b9-' + cat.id + '"><h4 class="nx-b9-name">' + esc(cat.name) + "</h4>" + inner + "</li>";
    }).join("");
    var notes = [x ? esc(evidence(x)) : null, "Ignores the period, buyer, manufacturer and location filters."];
    return frame("b9", title, notes, '<p class="nx-intro">Share of your quotes that fell in the lowest, middle and highest third of prices. Built from closed requests at least 6 months old, from several buyers. We never show other suppliers\' prices.</p><ul class="nx-b9">' + rows + "</ul><p class=\"nx-note\">Your own prices above aren't affected.</p>");
  }

  // ── B10. Find a part ──────────────────────────────────────────────────────────────────────
  function b10() {
    var c = ctx();
    var q = c.params.q || "";
    var found = I.findParts(q);
    var results = !q.trim() ? '<p class="nx-note" id="b10-hint">For example NL-R24 or relay.</p>'
      : !found.length ? '<p class="nx-quiet" role="status">No parts match \u201c' + esc(q.trim()) + "\u201d.</p>"
      : '<p class="rc-adv-sr-only" role="status">' + plural(found.length, "part matches", "parts match") + '</p><ul class="nx-part-results">' + found.slice(0, 8).map(function (p) {
        var i = p.info;
        return '<li><a class="nx-part-result" href="' + attr(NX.cardHref("part", p.key)) + '"><strong>' + esc(i.part_number || i.item) + "</strong><span>" + esc(i.part_number ? i.item : "No part number") + (i.manufacturerName ? " \u00b7 " + esc(i.manufacturerName) : "") + '</span><span class="nx-muted">Quoted ' + plural(p.times, "time", "times") + ", last on " + U.date(p.last) + "</span></a></li>";
      }).join("") + "</ul>" + (found.length > 8 ? '<p class="nx-note">Showing 8 of ' + count(found.length) + ". Type more to narrow it down.</p>" : "");
    return frame("b10", "Find a part", ["Searches all your quotes, whatever the period and filters."],
      '<label class="nx-field"><span class="nx-field-label">Part number or item</span><input type="search" class="rc-adv-ex-search nx-search" data-search="part" value="' + attr(q) + '" autocomplete="off" aria-describedby="b10-hint"></label><div class="nx-part-results-wrap">' + results + "</div>");
  }

  // ── B11. Demand by category ───────────────────────────────────────────────────────────────
  function b11() {
    var c = ctx();
    var list = I.demand(c.f);
    var ok = list.filter(function (d) { return d.enough; }).sort(function (a, b) { return I.rangeLow(b.posted) - I.rangeLow(a.posted) || a.invited.length - b.invited.length; });
    var lead = ok.length ? '<p class="nx-lead">Buyers post many requests in ' + esc(ok[0].name) + ", and you were invited to " + count(ok[0].invited.length) + '. Add keywords to find more.</p><div class="nx-lead-action"><a class="rc-adv-button" href="' + attr(NX.outHref("keywords", { cat: ok[0].key })) + '">Open Keywords</a></div>' : "";
    var body = '<table class="rc-adv-ex-table is-wide nx-table nx-sticky"><thead><tr><th scope="col">Category</th><th scope="col" class="is-numeric">Requests posted</th><th scope="col" class="is-numeric">You were invited to</th><th scope="col" class="is-numeric">You quoted</th><th scope="col">Your win rate</th></tr></thead><tbody>' +
      list.map(function (d) {
        return '<tr><th scope="row">' + esc(d.name) + '</th><td class="is-numeric">' + (d.enough ? esc(d.posted) : '<span class="nx-muted">Not enough buyers to show.</span>') + '</td><td class="is-numeric">' + numLink(d.invited.length, "b11~" + d.key + "~inv", "Invitations in " + d.name + ", past 12 months") +
          '</td><td class="is-numeric">' + numLink(d.quotes.length, "b11~" + d.key + "~q", "Quoted requests in " + d.name + ", past 12 months") + "</td><td>" + rateCell(d.won, d.closed) + "</td></tr>";
      }).join("") + "</tbody></table>";
    return frame("b11", "Demand by category", ["Ignores the period, buyer, manufacturer and location filters."],
      '<p class="nx-intro">Closed requests from several buyers over the past 12 months, shown as ranges.</p>' + lead + '<div class="rc-adv-ex">' + tableWrap(body) + "</div>" +
      '<p class="nx-note">Your own columns cover the same 12 months.</p>');
  }

  // ── B12. Requests you declined ────────────────────────────────────────────────────────────
  function b12() {
    var c = ctx();
    var fn = I.funnel(c.sc);
    var by = {};
    fn.declined.forEach(function (r) { by[r.decline_reason] = (by[r.decline_reason] || 0) + 1; });
    var reasons = Object.keys(by).sort(function (a, b) { return by[b] - by[a] || a.localeCompare(b); });
    var lead = fn.noAnswer.length ? '<p class="nx-lead">' + (fn.noAnswer.length === 1 ? listLink("na", "1 invitation", "Invitations closed without an answer") + " closed" : listLink("na", count(fn.noAnswer.length) + " invitations", "Invitations closed without an answer") + " closed") + " without an answer.</p>" : "";
    var body = reasons.length ? tableWrap('<table class="rc-adv-ex-table nx-table nx-sticky"><thead><tr><th scope="col">Reason</th><th scope="col" class="is-numeric">Requests</th></tr></thead><tbody>' +
      reasons.map(function (k) { return '<tr><th scope="row">' + esc(k) + '</th><td class="is-numeric">' + numLink(by[k], "dec~" + I.reasonId(k), "Declined, " + k) + "</td></tr>"; }).join("") + "</tbody></table>", "is-bare")
      : '<p class="nx-quiet">You didn\'t decline any requests in this period.</p>';
    return frame("b12", "Requests you declined", [], lead + '<p class="nx-intro">By the reason you gave.</p>' + body);
  }

  // ── Link block (Market → B9) ──────────────────────────────────────────────────────────────
  function linkB9() {
    return '<p class="nx-section-link"><a class="rc-adv-link-button" href="' + attr(NX.blockHref("b9", { at: "b9" })) + '">See how your prices compare, by category <span aria-hidden="true">\u2192</span></a></p>';
  }

  // ── Cards ─────────────────────────────────────────────────────────────────────────────────
  function cardFinding(sc, exclude, lin) {
    var all = I.findings(sc, { exclude: exclude, market: !!sc.f.cat && exclude.strong });
    var closed = I.totals(sc.views).closed.length;
    if (!all.list.length) { return '<div class="nx-card-finding"><p class="nx-quiet">No clear pattern in these ' + count(closed) + " quotes yet.</p></div>"; }
    return '<div class="nx-card-finding"><ol class="nx-findings">' + findingItem(all.list[0], { lin: lin }) + "</ol></div>";
  }
  function partsHere(sc, lin) {
    var list = I.partsIn(sc);
    if (!list.length) { return frame("parts", "Parts quoted here", [], '<p class="nx-quiet">No parts quoted here in this period.</p>'); }
    var res = { won: "Won", lost: "Not won", pending: "Waiting" };
    var body = '<table class="rc-adv-ex-table is-wide nx-table nx-sticky"><thead><tr><th scope="col">Part</th><th scope="col">Item</th><th scope="col" class="is-numeric">Times quoted</th><th scope="col" class="is-numeric">Won</th><th scope="col" class="is-numeric">Last price</th><th scope="col">Last result</th></tr></thead><tbody>' +
      list.map(function (p) {
        var i = p.info;
        var name = i.part_number ? partCellHtml(p.key) : cardLink("part", p.key, '<span class="nx-muted">No part number</span>');
        return '<tr><th scope="row">' + name + '</th><td class="is-muted">' + esc(i.item) + '</td><td class="is-numeric">' + numLink(p.quoted.length, "e~part~" + p.key + "~q", "Quotes with " + I.partLabel(p.key), lin) + '</td><td class="is-numeric">' + numLink(p.won.length, "e~part~" + p.key + "~w", "Won quotes with " + I.partLabel(p.key), lin) +
          '</td><td class="is-numeric">' + unit(p.last.price) + "</td><td>" + res[p.last.result] + '<span class="nx-cell-sub">' + U.date(p.last.r.quote.submitted.slice(0, 10)) + "</span></td></tr>";
      }).join("") + "</tbody></table>";
    return frame("parts", "Parts quoted here", [], '<div class="rc-adv-ex">' + tableWrap(body) + "</div>");
  }
  function entityCard(dim, key) {
    var c = ctx();
    var lin = dim + "~" + key;
    var sc = c.sc;
    var t = I.totals(sc.views);
    var title = esc(I.name(dim, key));
    var head = '<div class="nx-card-head"><p class="nx-card-kind">' + DIM_LABEL[dim] + '</p><h2 class="nx-card-title" tabindex="-1" data-screen-heading="">' + title + "</h2>" +
      '<p class="nx-card-line">Won ' + wonOf(t.won.length, t.closed.length, "c", "Closed quotes, " + I.name(dim, key), lin) + " closed quotes \u00b7 " + (t.won.length ? listLink("w", usd(t.value), "Won quotes, " + I.name(dim, key), lin) : usd(0)) + " awarded</p>" +
      (dim === "category" ? '<p class="nx-card-line"><a class="rc-adv-link-button" href="' + attr(NX.blockHref("b9", { at: "b9-" + key, hl: key })) + '">Compare your prices in this category</a></p>' : "") + "</div>";
    if (sc.empty || !sc.views.length) {
      return head + '<div class="rc-adv-ex-statement" role="status"><p class="rc-adv-ex-statement-title">No quotes for ' + title + " with these filters.</p>" +
        (NX.hasFilters() ? '<button type="button" class="rc-adv-ex-button" data-act="clear-filters">Clear filters</button>' : "") + "</div>";
    }
    var exclude = { buyer: dim === "buyer", strong: dim === "category" };
    return head + cardFinding(sc, exclude, lin) + b5({ lin: lin }) + b6({ lin: lin }) + partsHere(sc, lin);
  }
  function partCard(key) {
    var c = ctx();
    var h = I.partHistory(c.f, key);
    var i = h.info;
    var title = esc(i.part_number ? i.part_number + " \u00b7 " + i.item : i.item);
    var bits = [];
    bits.push(h.usual !== null ? "Your usual price " + unit(h.usual) + "." : "No usual price yet: fewer than two quotes in the past 12 months.");
    if (h.wonMin !== null) { bits.push("Won at " + (unit(h.wonMin) === unit(h.wonMax) ? unit(h.wonMin) : unit(h.wonMin) + "\u2013" + unit(h.wonMax)) + "."); }
    if (h.last) { bits.push("Last quoted " + unit(h.last.price) + " on " + U.date(h.last.v.day) + "."); }
    var notes = ["Shows all dates. The period filter doesn't apply here."];
    if (c.f.mfr || c.f.cat) { notes.push("Manufacturer and category filters don't apply to a single part."); }
    var head = '<div class="nx-card-head"><p class="nx-card-kind">Part' + (i.manufacturerName ? " \u00b7 " + esc(i.manufacturerName) : "") + '</p><h2 class="nx-card-title" tabindex="-1" data-screen-heading="">' + title + "</h2>" +
      '<p class="nx-card-line">' + esc(bits.join(" ")) + "</p>" + notes.map(function (n) { return '<p class="nx-note">' + esc(n) + "</p>"; }).join("") + "</div>";
    if (!h.rows.length) { return head + '<div class="rc-adv-ex-statement" role="status"><p class="rc-adv-ex-statement-title">No quotes for this part with these filters.</p>' + (NX.hasFilters() ? '<button type="button" class="rc-adv-ex-button" data-act="clear-filters">Clear filters</button>' : "") + "</div>"; }
    var exclude = { buyer: true, strong: true, lines: true, early: true, noanswer: true };
    var finding = cardFinding(h.scope, exclude, null);
    var res = function (row) {
      var v = row.v;
      if (v.decision === "pending") { return "Waiting for a decision"; }
      if (row.price === null) { return "Not quoted"; }
      return v.f.lineAwarded(row.line) ? "Won" : "Not won";
    };
    var table = '<table class="rc-adv-ex-table is-wide nx-table nx-sticky"><thead><tr><th scope="col">Date</th><th scope="col">Buyer</th><th scope="col" class="is-numeric">Quantity</th><th scope="col" class="is-numeric">Your unit price</th><th scope="col">Delivery promised</th><th scope="col">Result</th></tr></thead><tbody>' +
      h.rows.map(function (row) {
        return '<tr><th scope="row">' + U.date(row.v.day) + '<span class="nx-cell-sub">' + esc(row.v.r.buyer_rfq) + "</span></th><td>" + esc(I.name("buyer", row.v.r.buyer)) + '</td><td class="is-numeric">' + count(row.qty) + " " + esc(i.uom) +
          '</td><td class="is-numeric">' + (row.price === null ? NO : unit(row.price)) + "</td><td>" + deliveryPromised({ lead: row.lead, late: row.late, noDate: !row.v.r.requested_delivery }) + "</td><td>" + res(row) + "</td></tr>";
      }).join("") + "</tbody></table>";
    return head + finding + frame("part-quotes", "Your quotes for this part", [], '<div class="rc-adv-ex">' + tableWrap(table) + '</div><div class="nx-block-foot"><a class="rc-adv-button" href="' + attr(NX.listHref("pt~" + key)) + '" data-list="pt~' + key + '">Open all ' + plural(h.rows.length, "request", "requests") + "</a></div>");
  }

  // ── Free: lock cards with sample data ─────────────────────────────────────────────────────
  var FS = D.free_sample;
  function sampleTable(head, rows) {
    return '<table class="rc-adv-ex-table is-wide nx-table"><thead><tr>' + head.map(function (h, i) { return '<th scope="col"' + (i ? ' class="is-numeric"' : "") + ">" + h + "</th>"; }).join("") + "</tr></thead><tbody>" +
      rows.map(function (r) { return "<tr>" + r.map(function (cell, i) { return i ? '<td class="is-numeric">' + cell + "</td>" : '<th scope="row">' + cell + "</th>"; }).join("") + "</tr>"; }).join("") + "</tbody></table>";
  }
  function sample(kind) {
    if (kind === "results") {
      return sampleTable(["Buyer", "Quoted", "Won / closed", "Win rate", "Awarded value"], FS.explore.buyer.slice(0, 5).map(function (r) { return [esc(r[0]), count(r[1]), r[3] + " of " + r[2], Math.round((r[3] / r[2]) * 100) + "%", usd(r[4])]; }));
    }
    if (kind === "why") {
      return '<ul class="nx-groups">' + [["Some items had no price", 6], ["Price above your usual", 9], ["Delivery later than requested", 5], ["Nothing stands out", 3]].map(function (g) {
        return '<li class="nx-group"><div class="nx-group-toggle"><span class="nx-group-glyph"></span><span class="nx-group-name">' + g[0] + '</span><span class="nx-group-count">' + g[1] + ' of 23 lost quotes</span><span class="nx-bar"><span class="nx-bar-fill" style="width: ' + Math.round((g[1] / 23) * 100) + '%;"></span></span></div></li>';
      }).join("") + "</ul>";
    }
    if (kind === "pricing") {
      return sampleTable(["Part", "Your usual price", "You quoted", "Above usual by", "Lost quotes"], FS.lost_above.map(function (r) { return [esc(r[1]) + '<span class="nx-cell-sub">' + esc(r[2]) + "</span>", unit(r[4]), r[5].map(unit).join(", "), U.vsUsual(r[7]), count(r[6])]; }));
    }
    return sampleTable(["Category", "Requests posted", "You were invited to", "You quoted", "Your win rate"], [["Bearings and seals", "2,500\u20135,000", "64", "41", "45%"], ["Pumps and valves", "1,000\u20132,500", "38", "30", "36%"], ["Motor controls", "500\u20131,000", "21", "15", "42%"], ["Lighting fixtures", "Not enough buyers to show.", "4", "2", "Too few to rate"]]);
  }
  function lock(kind) {
    var c = ctx();
    var lost = I.totals(c.sc.views).lost.length;
    var title = { results: "See which buyers, brands and parts you win with", why: "See what your " + count(lost) + " lost quotes have in common", pricing: "See what you quoted before and when a higher price lost", market: "See how many requests buyers post in your categories" }[kind];
    return '<section class="rc-adv-card nx-lock" id="lock-' + kind + '" aria-labelledby="lock-' + kind + '-title"><div class="nx-lock-text"><h3 class="nx-block-title" id="lock-' + kind + '-title">' + esc(title) + '</h3><p>Included in Pro. $49 a month or $499 a year.</p><div><button type="button" class="rc-adv-button nx-lock-button" data-act="plans">See Pro plans</button></div></div>' +
      '<div class="nx-sample"><p class="nx-sample-label">Sample data, not your results</p><div class="nx-sample-body" inert="" aria-hidden="true">' + sample(kind) + "</div></div></section>";
  }

  NX.blocks = { b0: b0, b1: b1, b2: b2, b3: b3, b4: b4, b5: b5, where: where, b6: b6, b7: b7, b8: b8, b9: b9, b10: b10, b11: b11, b12: b12, linkB9: linkB9, lock: lock, entityCard: entityCard, partCard: partCard };
  NX.labels = { GROUP_TITLE: GROUP_TITLE, GROUP_Q: GROUP_Q, DELIVERY_LABEL: DELIVERY_LABEL, PRICE_LABEL: PRICE_LABEL, QUARTER_LABEL: QUARTER_LABEL, DIM_LABEL: DIM_LABEL, RESULT: RESULT };
  NX.findingText = findingText;
  NX.quoteDetail = quoteDetail;
})();
