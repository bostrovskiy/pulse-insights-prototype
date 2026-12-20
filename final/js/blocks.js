/* Insights version 3: the blocks. Each block renders from the current context (NX.ctx) and returns HTML. */
(function () {
  "use strict";
  var NX = window.NX = window.NX || {};
  var M = window.PROTO_MODEL;
  var I = window.PROTO_INSIGHTS;
  var U = window.PROTO_UI;
  var D = M.D;
  var esc = U.esc; var attr = U.attr; var count = U.count; var usd = U.usd; var unit = U.unit; var NO = U.NO_VALUE;
  var L = I.LIMITS;
  var FLAG = window.PROTO_FLAG;

  var DIM_LABEL = { buyer: "Buyer", manufacturer: "Manufacturer", category: "Category", part: "Part", location: "Location" };
  var DIM_PLURAL = { buyer: "buyer", manufacturer: "manufacturer", category: "category", part: "part", location: "location" };
  var RESULT = { won: "Won", partial: "Partly won", lost: "Not won", pending: "Waiting for a decision", no_decision: "No decision", not_priced: "Not priced",
    no_answer: "No answer", declined: "Declined", canceled: "Canceled by the buyer", open: "Open" };
  var TOPIC = { known: "Invitations for parts you've quoted before", soon: "Invitations closing soon", waiting: "Requests waiting for a decision",
    price: "Parts above your usual price", lines: "Lost quotes with items not priced" };
  var RESULT_LOWER = { won: "won", lost: "not won", pending: "waiting for a decision", no_decision: "no decision", not_priced: "not priced" };
  var CHIP = { lines: "Items not priced", price: "Above your usual price", late: "Later than requested" };
  var PAGE = 25;

  function ctx() { return NX.ctx; }
  function plural(n, one, other) { return count(n) + " " + (n === 1 ? one : other); }
  function pct(a, b) { return Math.round((a / b) * 100) + "%"; }
  var ROW_RATE_MIN = 20;     // a win rate in a table row needs 20+ closed; below that only counts
  NX.ROW_RATE_MIN = ROW_RATE_MIN;
  function rateCell(won, closed) { return closed === 0 ? '<span class="nx-muted">' + NO + "</span>" : closed < ROW_RATE_MIN ? '<span class="nx-muted">Too few to rate</span>' : "<strong>" + pct(won, closed) + "</strong>"; }
  function labelText(x) {
    if (x.k === "lines") { return x.n === 1 ? (x.item ? (x.part ? x.part + " " : "") + x.item + " not priced" : "1 item not priced") : count(x.n) + " items not priced"; }
    if (x.k === "price") { return (x.part ? x.part + " " : "") + x.n + "% above your usual price at the time"; }
    return x.n === 1 ? "1 day later than requested" : count(x.n) + " days later than requested";
  }
  function tags(v) {
    return '<span class="nx-tags">' + v.labels.map(function (x) { return '<span class="rc-tag kind nx-tag">' + esc(labelText(x)) + "</span>"; }).join("") + "</span>";
  }
  function pageParam(key) { var n = Number(ctx().params[key]); return n > 0 ? n : PAGE; }
  /** Long tables: the first 10 rows, then "Show all N" when N is at most 50, otherwise 25 more at a time. */
  function moreFootTop(shown, total, key) {
    if (total <= 10) { return ""; }
    var all = total <= 50;
    return '<div class="nx-more"><p class="nx-note" role="status">Showing ' + count(shown) + " of " + count(total) + ".</p>" +
      (shown < total ? '<button type="button" class="rc-adv-button" data-act="more" data-value="' + key + '" data-step="' + (all ? total : PAGE) + '">' + (all ? "Show all " + count(total) : "Show " + count(Math.min(PAGE, total - shown)) + " more") + "</button>" : "") + "</div>";
  }
  function topParam(key) { var n = Number(ctx().params[key]); return n > 0 ? n : 10; }
  function moreFoot(shown, total, key) {
    if (total <= PAGE) { return ""; }
    return '<div class="nx-more"><p class="nx-note" role="status">Showing ' + count(shown) + " of " + count(total) + ".</p>" +
      (shown < total ? '<button type="button" class="rc-adv-button" data-act="more" data-value="' + key + '">Show ' + count(Math.min(PAGE, total - shown)) + " more</button>" : "") + "</div>";
  }

  // ── Links ──────────────────────────────────────────────────────────────────────────────────
  // Free keeps its results (the numbers and the plain lists behind them) and its invitations
  var FREE_LISTS = { q: true, w: true, l: true, c: true, p: true, nd: true, wk: true, mo: true, inv: true, na: true, dec: true };
  NX.listAllowed = function (spec, plan) {
    var parts = String(spec).split("~"); var k = parts[0];
    return plan !== "free" || !!FREE_LISTS[k] || (!!NX.openSpec && k === NX.openSpec) || (k === "pt" && !!NX.openParts && !!NX.openParts[parts.slice(1).join("~")]);
  };
  function listAllowed(spec) { return NX.listAllowed(spec, ctx().plan); }
  function listLink(spec, text, label, lin) {
    if (!listAllowed(spec)) { return text; }
    return '<a class="rc-adv-ex-link nx-num" href="' + attr(NX.listHref(spec, lin)) + '" data-list="' + attr(spec) + '"' + (label ? ' aria-label="' + attr(label) + '"' : "") + ">" + text + "</a>";
  }
  function numLink(n, spec, label, lin) { return n > 0 ? listLink(spec, count(n), label, lin) : count(n); }
  function wonOf(won, closed, spec, label, lin) {
    var text = count(won) + " of " + count(closed);
    return closed > 0 ? listLink(spec, text, label, lin) : text;
  }
  function cardLink(dim, key, text, cls) { return '<a class="rc-adv-ex-link ' + (cls || "") + '" href="' + attr(NX.cardHref(dim, key)) + '">' + text + "</a>"; }
  function partCellHtml(key) { var i = I.info(key); return cardLink("part", key, esc(i.part_number || i.item), "is-strong"); }

  function frame(id, title, notes, body, opts) {
    opts = opts || {};
    var noteHtml = (notes || []).filter(Boolean).map(function (n) { return '<p class="nx-note">' + n + "</p>"; }).join("");
    return '<section class="rc-adv-card rc-adv-ex nx-block' + (opts.cls ? " " + opts.cls : "") + '" id="' + id + '" aria-labelledby="' + id + '-title"><div class="nx-block-head"><h3 class="nx-block-title" id="' + id + '-title"' + (opts.focusable ? ' tabindex="-1"' : "") + ">" + title + "</h3>" +
      (opts.side || "") + "</div>" + noteHtml + body + "</section>";
  }
  function tableWrap(inner, cls) { return '<div class="rc-adv-ex-table-wrap nx-table-wrap' + (cls ? " " + cls : "") + '">' + inner + "</div>"; }

  // ── Worth a look ───────────────────────────────────────────────────────────────────────────
  function worthTitle(x) {
    switch (x.kind) {
      case "known": return x.n === 1 ? "1 open invitation asks for a part you've quoted before" : count(x.n) + " open invitations ask for parts you've quoted before";
      case "soon": return x.n === 1 ? "1 open invitation closes in the next 3 days" : count(x.n) + " open invitations close in the next 3 days";
      case "waiting": return x.n === 1 ? "1 request is still waiting for a decision" : count(x.n) + " requests are still waiting for a decision";
      case "price": return x.n === 1 ? "1 part you quoted above your usual price and lost" : count(x.n) + " parts you quoted above your usual price and lost";
      case "lines": return x.n === 1 ? "1 lost quote had items without a price" : count(x.n) + " lost quotes had items without a price";
      default: return "";
    }
  }
  /** A part number that opens the part's card. */
  NX.partRef = function (key) { return '<a class="rc-adv-ex-link nx-ex-id" href="' + attr(NX.cardHref("part", key)) + '">' + esc(I.partLabel(key)) + "</a>"; };
  /** Requested quantity of an invitation: one line, or the number of items. */
  NX.qtyText = function (r) {
    if (r.lines.length === 1) { var i = I.info(I.keyOf(r.lines[0])); return count(r.lines[0].qty) + " " + (i.uom || "EA"); }
    return count(r.lines.length) + " items";
  };
  /** Requested delivery of an invitation, both releases. */
  NX.deliveryText = function (r) { return r.requested_delivery ? "delivery by " + U.date(r.requested_delivery) : "no delivery date given"; };
  NX.knownLine = function (k, r) {
    var i = I.info(k.key);
    var ln = r ? r.lines.find(function (l) { return l.part === k.key; }) : null;
    return NX.partRef(k.key) + " " + esc(i.item) + (ln ? " \u00b7 " + count(ln.qty) + " " + esc(i.uom || "EA") + " requested" : "") + " \u00b7 you quoted " + unit(k.last.price) + " on " + U.date(k.last.v.day) + " \u00b7 " + esc(RESULT_LOWER[k.last.result]);
  };
  function bname(id) { return esc(I.name("buyer", id)); }
  function rfq(r, withTitle) { return '<span class="nx-ex-id">' + esc(r.buyer_rfq) + "</span>" + (withTitle ? ", " + esc(r.title) : ""); }
  /** "Above your usual: won 0 of 10 · At or below: won 12 of 36", all dates. */
  function splitText(s) {
    return "Above your usual: won " + count(s.above.won) + " of " + count(s.above.closed) + " \u00b7 At or below: " + (s.below.closed ? "won " + count(s.below.won) + " of " + count(s.below.closed) : "no closed quotes");
  }
  NX.splitText = splitText;
  function worthExamples(x) {
    // Free shows one part of the price card in full; Pro and the trial up to three
    var free = ctx().plan === "free";
    var list = x.list.slice(0, x.kind === "price" ? (free ? 1 : 3) : 2);
    var line = function (bits) { return "<li>" + bits.join(" \u00b7 ") + "</li>"; };
    return '<ul class="nx-examples" aria-label="Examples">' + list.map(function (e) {
      switch (x.kind) {
        case "known": return line([NX.knownLine(e.known[0], e.r), "ship to " + esc(I.name("location", e.r.ship_to)), "closes " + U.date(e.r.closes)]);
        case "soon": return line([rfq(e, true), bname(e.buyer), esc(NX.qtyText(e)), NX.deliveryText(e), "ship to " + esc(I.name("location", e.ship_to)), "closes " + U.date(e.closes)]);
        case "waiting": return line([rfq(e.r, true), bname(e.r.buyer), "closed " + U.date(e.r.closes)]);
        case "price": return line([NX.partRef(e.key) + " " + esc(e.info.item), "you quoted " + unit(e.lastPrice) + ", usually " + unit(e.usual) + " at the time", '<span class="nx-split">' + esc(splitText(e.split)) + "</span>"]);
        case "lines": return line([rfq(e.r), bname(e.r.buyer), "sent " + U.date(e.day), esc(labelText(e.labels.find(function (l) { return l.k === "lines"; })))]);
        default: return "";
      }
    }).join("") + (x.kind === "price" && free && x.list.length > 1 ? '<li class="nx-more-pro">+' + count(x.list.length - 1) + " more with Pro</li>" : "") + "</ul>";
  }
  function worthStep(x) {
    switch (x.kind) {
      case "known": return "Check your last price before you quote.";
      case "soon": return x.n === 1 ? "Quote or decline it." : "Quote or decline them.";
      case "waiting": return "Ask the buyer where it stands.";
      case "price": return x.n === 1 ? "Check the price before you quote it again." : "Check the price before you quote them again.";
      case "lines": return "Price every item, or mark the ones you can't supply.";
      default: return "";
    }
  }
  function worthEvidence(x) {
    var p = ctx().periodText;
    switch (x.kind) {
      case "known": return "Open now, whatever the period.";
      case "soon": return "Open now, whatever the period.";
      case "waiting": return "Closed 8 to 21 days ago, whatever the period.";
      case "price": return "More than 3% above your usual price, " + p + ".";
      case "lines": return count(x.n) + " of " + count(x.lost) + " lost quotes, " + p + ".";
      default: return "";
    }
  }
  function worthActions(x) {
    var c = ctx();
    var btn = function (href, text, extra) { return '<a class="rc-adv-button nx-action" href="' + attr(href) + '"' + (extra || "") + ">" + text + "</a>"; };
    var sec = function (href, text) { return c.plan === "free" ? "" : '<a class="rc-adv-link-button nx-details" href="' + attr(href) + '">' + text + "</a>"; };
    switch (x.kind) {
      case "known": return btn(NX.outHref("invitations", { known: "1", buyer: c.f.buyer, mfr: c.f.mfr, cat: c.f.cat, loc: c.f.loc }), "See these invitations");
      case "soon": return btn(NX.outHref("invitations", { soon: "1", buyer: c.f.buyer, mfr: c.f.mfr, cat: c.f.cat, loc: c.f.loc }), "See these invitations");
      case "waiting": return btn(NX.listHref("wt"), "See these requests", ' data-list="wt"');
      // the card and the Pricing table are the same list: "See all {n} parts" opens the table (Pro and trial only)
      case "price": return c.plan === "free" ? "" : btn(NX.blockHref("b8", { at: "b8" }), x.n === 1 ? "See the part in Pricing" : "See all " + count(x.n) + " parts");
      case "lines": return btn(NX.listHref("lu"), "See these quotes", ' data-list="lu"') + (FLAG("lost") ? sec(NX.lostHref({ label: "lines" }), "See in Lost quotes") : "");
      default: return "";
    }
  }
  function worthCard(x) {
    return '<li class="nx-finding" id="card-' + x.kind + '" data-card="' + x.kind + '"><p class="nx-finding-text">' + worthTitle(x) + "</p>" +
      worthExamples(x) + '<p class="nx-finding-suggest">' + esc(worthStep(x)) + '</p><p class="nx-finding-evidence">' + esc(worthEvidence(x)) + "</p>" +
      '<div class="nx-finding-actions">' + worthActions(x) + "</div></li>";
  }
  /** Free with one open card: the first card built from Pro data; the invitations card only when it is the only one. */
  /** Free with one open card: the parts it shows may open their own card. */
  NX.markOpenParts = function (card) {
    NX.openParts = {};
    NX.openKind = card ? card.kind : null;
    if (!card) { return; }
    if (card.kind === "known") { card.list.forEach(function (x) { x.known.forEach(function (k) { NX.openParts[k.key] = true; }); }); }
    if (card.kind === "price" && card.list.length) { NX.openParts[card.list[0].key] = true; }
  };
  /** The first "Worth a look" card as Results shows it with no filters and the default period; null when there is none. */
  NX.firstCard = function () {
    var w = I.worth(I.scope({ buyer: null, mfr: null, cat: null, loc: null }, M.resolvePeriod({ kind: M.DEFAULT_PERIOD })));
    var top = w.top;
    if (NX.loading) { top = []; }
    var x = top[0];
    return x ? { kind: x.kind, n: x.n, title: worthTitle(x) } : null;
  };
  NX.openCard = function (top) {
    var order = ["known", "price", "lines", "waiting"];
    for (var i = 0; i < order.length; i += 1) { var x = top.find(function (y) { return y.kind === order[i]; }); if (x) { return x; } }
    return top[0] || null;
  };
  function topicLine(list, lead) {
    return '<div class="nx-locked-topics"><p><strong>' + lead + "</strong> " + list.map(function (x) { return esc(TOPIC[x.kind]); }).join(" \u00b7 ") + '.</p>' + (NX.afterTrial ? '<button type="button" class="rc-adv-button" data-act="plans">See Pro plans</button>' : '<span class="nx-lock-action"><button type="button" class="rc-adv-button" data-act="start-trial">Start the free Pro trial</button><span class="nx-lock-price">Free until January 10, no card.</span></span>') + "</div>";
  }
  function b0() {
    var c = ctx();
    var w = I.worth(c.sc);
    var top = w.top;
    var body;
    // while the history loads nothing here is ready; "Open now" comes from Pulse's own tables and shows on its own
    if (c.loading) { return ""; }
    // the short page shows the block only when it has a card
    if (I.starter() && !top.length) { return ""; }
    if (!top.length) {
      body = '<p class="nx-quiet">Nothing needs a second look right now.</p>';
    } else if (c.plan === "free") {
      var open = NX.openCard(top);
      NX.markOpenParts(open);
      var rest = top.filter(function (x) { return x !== open; });
      body = '<ol class="nx-findings is-1">' + worthCard(open) + "</ol>" + (rest.length ? topicLine(rest, "Pro shows " + count(rest.length) + " more:") : "");
    } else if (w.now.length === 1 && w.past.length === 1) {
      body = '<div class="nx-groups is-pair"><div class="nx-wgroup"><h4 class="nx-group-title" id="b0-now">To do now</h4><ol class="nx-findings is-1" aria-labelledby="b0-now">' + worthCard(w.now[0]) + "</ol></div>" +
        '<div class="nx-wgroup"><h4 class="nx-group-title" id="b0-past">From your past quotes</h4><ol class="nx-findings is-1" aria-labelledby="b0-past">' + worthCard(w.past[0]) + "</ol></div></div>";
    } else if (w.now.length && w.past.length) {
      body = '<h4 class="nx-group-title" id="b0-now">To do now</h4><ol class="nx-findings is-' + w.now.length + '" aria-labelledby="b0-now">' + w.now.map(worthCard).join("") + "</ol>" +
        '<h4 class="nx-group-title" id="b0-past">From your past quotes</h4><ol class="nx-findings is-' + w.past.length + '" aria-labelledby="b0-past">' + w.past.map(worthCard).join("") + "</ol>";
    } else {
      body = '<ol class="nx-findings is-' + top.length + '">' + top.map(worthCard).join("") + "</ol>";
    }
    return frame("b0", "Worth a look", [], body, { cls: "nx-b0" });
  }

  // ── Open invitations: one quiet line under the numbers; the short page lists them as its main block ──
  var OPEN_MAX = 4; var OPEN_LINES = 3;
  function openLine() {
    var c = ctx();
    var n = I.openInvitations(c.f, false).length;
    var k = I.openSoon(c.f).length;
    var text = n === 0 ? "No open invitations right now" : (n === 1 ? "1 open invitation" : count(n) + " open invitations") + (k ? ", " + (k === 1 ? (n === 1 ? "it closes" : "1 closes") : count(k) + " close") + " in the next 3 days" : "");
    return '<p class="nx-open-line" id="open-line">' + esc(text) + ' \u00b7 <a class="rc-adv-ex-link" href="' + attr(NX.outHref("inbox", {})) + '">Open Inbox</a></p>';
  }
  function openNow() {
    var c = ctx();
    if (!I.starter()) { return openLine(); }
    var list = I.openInvitations(c.f, false);
    var shown = list.slice(0, OPEN_MAX);
    var item = function (r) {
      var lines = r.lines.slice(0, OPEN_LINES).map(function (l) {
        var i = I.info(I.keyOf(l));
        // release 2: a part quoted before shows its last unit price and result
        var last = FLAG("known") && l.part ? I.lastQuoteBefore(l.part, r.invited) : null;
        return '<li>' + (i.part_number ? '<span class="nx-ex-id">' + esc(i.part_number) + "</span> " : "") + esc(i.item) + " \u00b7 " + count(l.qty) + " " + esc(i.uom || "EA") +
          (last ? '<span class="nx-open-last">Last quoted ' + unit(last.price) + " each on " + U.date(last.v.day) + " \u00b7 " + esc(RESULT[last.result]) + "</span>" : "") + "</li>";
      }).join("") + (r.lines.length > OPEN_LINES ? '<li class="nx-muted">' + plural(r.lines.length - OPEN_LINES, "more item", "more items") + "</li>" : "");
      var when = NX.deliveryText(r);
      return '<li class="nx-open-item" data-open="' + attr(r.id) + '"><p class="nx-open-head"><span class="nx-ex-id">' + esc(r.buyer_rfq) + "</span> " + esc(r.title) + ' <span class="nx-open-buyer">\u00b7 ' + bname(r.buyer) + "</span></p>" +
        '<ul class="nx-open-lines">' + lines + '</ul><p class="nx-open-when">' + esc(when.charAt(0).toUpperCase() + when.slice(1)) + ' \u00b7 <strong class="nx-open-closes">closes ' + U.date(r.closes) + "</strong></p></li>";
    };
    var href = NX.outHref("invitations", { buyer: c.f.buyer });
    var action = list.length > OPEN_MAX ? '<a class="rc-adv-button nx-action" href="' + attr(href) + '">See all ' + count(list.length) + "</a>"
      : list.length ? '<a class="rc-adv-button nx-action" href="' + attr(href) + '">' + (list.length === 1 ? "Quote or decline it" : "Quote or decline them") + "</a>" : "";
    var body = list.length ? '<ol class="nx-open-list">' + shown.map(item).join("") + "</ol>" + '<div class="nx-finding-actions">' + action + "</div>"
      : '<p class="nx-quiet">No open invitations right now. New ones show here as soon as a buyer invites you.</p>';
    var note = list.length ? (list.length === 1 ? "1 invitation you haven't answered yet." : count(list.length) + " invitations you haven't answered yet, soonest to close first.") : "";
    return frame("open", "Open now", [note ? esc(note) : null], body, { cls: "nx-open" + (I.starter() ? " is-main" : "") });
  }

  // ── Headline and numbers ───────────────────────────────────────────────────────────────────
  function b1() {
    var c = ctx();
    var t = I.totals(c.sc.views);
    var html;
    var fn0 = I.funnel(c.sc);
    if (I.starter() && !t.closed.length) {
      var inv = fn0.invitations.length;
      html = '<p class="nx-headline">' + (inv ? "You've had " + plural(inv, "invitation", "invitations") + (t.quoted ? " and sent " + plural(t.quoted, "quote", "quotes") + "." : ", and haven't sent a quote yet.") : "No invitations yet.") + "</p>" +
        (t.quoted ? '<p class="nx-subline">' + (t.quoted === 1 ? "It's waiting for a decision." : "They're waiting for a decision.") + "</p>" : "");
    } else if (!t.quoted) {
      html = '<p class="nx-headline">No quotes in this period.</p>';
    } else if (!t.closed.length) {
      html = '<p class="nx-headline">' + (t.quoted === 1 ? "You've sent 1 quote in this period." : "You've sent " + count(t.quoted) + " quotes in this period.") + ' None has a decision yet.</p>';
    } else {
      html = '<p class="nx-headline">You won ' + wonOf(t.won.length, t.closed.length, "c", "Closed quotes: " + count(t.closed.length)) + " closed quote" + (t.closed.length === 1 ? "" : "s") + ".</p>";
      if (t.closed.length < L.RATE_MIN && !I.starter()) { html += '<p class="nx-subline">Win rates appear after 5 closed quotes.</p>'; }
    }
    return '<section class="nx-b1" id="b1" aria-label="Summary">' + html + "</section>";
  }
  function b2() {
    var c = ctx();
    var t = I.totals(c.sc.views);
    var fn = I.funnel(c.sc);
    var thin = t.closed.length < L.RATE_MIN;
    var start = I.starter();
    if (start && !t.closed.length) { return ""; }
    var cell = function (key, label, value, caption) {
      return '<div class="rc-adv-kpi-cell"><div class="rc-adv-kpi" data-kpi="' + key + '"><span class="rc-adv-kpi-label">' + label + '</span><span class="rc-adv-kpi-value">' + value + '</span><span class="rc-adv-kpi-caption"><span class="rc-adv-kpi-caption-text">' + caption + "</span></span></div></div>";
    };
    var big = function (n, spec, label) { return n > 0 && listAllowed(spec) ? '<a class="rc-adv-kpi-link" href="' + attr(NX.listHref(spec)) + '" data-list="' + spec + '" aria-label="' + attr(label) + '">' + count(n) + "</a>" : "<span>" + count(n) + "</span>"; };
    var html = '<div class="rc-adv-kpi-strip nx-kpis" id="b2">' +
      cell("invitations", "Invitations", big(fn.invitations.length, "inv", count(fn.invitations.length) + " invitations, see the list"), esc(count(fn.noAnswer.length) + " without an answer")) +
      cell("quoted", "Quoted", big(t.quoted, "q", count(t.quoted) + " quoted requests, see the list"), t.nodecision.length ? esc(count(t.pending.length) + " waiting for a decision \u00b7 ") + listLink("nd", count(t.nodecision.length) + " no decision", "Quotes with no decision") : esc(count(t.pending.length) + " waiting for a decision")) +
      cell("won", "Won", big(t.won.length, "w", count(t.won.length) + " won quotes, see the list"), t.lost.length ? listLink("l", count(t.lost.length) + " not won", count(t.lost.length) + " quotes not won, see the list") : esc("0 not won")) +
      (start ? "" : cell("win_rate", "Win rate", "<span>" + (thin ? NO : pct(t.won.length, t.closed.length)) + "</span>", esc(thin ? "Shown after 5 closed quotes" : "of " + count(t.closed.length) + " closed")));
    if (!(thin && t.value === 0)) {
      html += cell("value", "Awarded value", t.won.length ? '<a class="rc-adv-kpi-link" href="' + attr(NX.listHref("w")) + '" data-list="w" aria-label="' + attr(usd(t.value) + " awarded, see the won quotes") + '">' + usd(t.value) + "</a>" : "<span>" + usd(0) + "</span>", "your awarded lines");
    }
    return html + "</div>";
  }

  // ── Results over time ──────────────────────────────────────────────────────────────────────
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
    keys.forEach(function (k) { b[k] = { key: k, won: 0, lost: 0, pending: 0, nd: 0, vw: 0, vl: 0, vp: 0, vn: 0 }; });
    views.forEach(function (v) {
      var x = b[keyOf(v.day)];
      if (!x) { return; }
      if (v.decision === "won") { x.won += 1; x.vw += v.value; x.vl += Math.max(0, v.bid - v.value); }
      else if (v.decision === "lost") { x.lost += 1; x.vl += v.bid; }
      else if (v.decision === "no_decision") { x.nd += 1; x.vn += v.bid; }
      else { x.pending += 1; x.vp += v.bid; }
    });
    return { weeks: weeks, rows: keys.map(function (k) { return b[k]; }) };
  }
  function b3() {
    var c = ctx();
    if (c.sc.views.length < 10) { return ""; }
    var value = c.params.m === "value";
    var s = series(c.sc.views, c.w);
    var tot = function (x) { return value ? x.vw + x.vl + x.vp + x.vn : x.won + x.lost + x.pending + x.nd; };
    var max = Math.max.apply(null, s.rows.map(tot).concat([1]));
    var h = function (v) { return Math.round((v / max) * 150) + "px"; };
    var fmt = function (n) { return value ? usd(n) : count(n); };
    var seg = '<div class="rc-insights-segmented" role="group" aria-label="Show requests or value">' + [["requests", "Requests"], ["value", "Value"]].map(function (it) {
      var on = (value ? "value" : "requests") === it[0];
      return '<button type="button" class="rc-insights-segment' + (on ? " is-active" : "") + '" aria-pressed="' + on + '" data-act="measure" data-value="' + it[0] + '">' + it[1] + "</button>";
    }).join("") + "</div>";
    var legend = '<div class="rc-adv-legend"><span class="rc-adv-legend-item"><span aria-hidden="true" class="rc-adv-swatch is-awarded"></span>Won</span><span class="rc-adv-legend-item"><span aria-hidden="true" class="rc-adv-swatch is-not-awarded"></span>Not won</span><span class="rc-adv-legend-item"><span aria-hidden="true" class="rc-adv-swatch is-pending"></span>Waiting for a decision</span><span class="rc-adv-legend-item"><span aria-hidden="true" class="rc-adv-swatch nx-swatch-nd"></span>No decision</span><span class="nx-muted">By the ' + (s.weeks ? "week" : "month") + " you quoted</span></div>";
    var label = function (x) { return s.weeks ? U.dateShort(x.key) : U.MONTHS[Number(x.key.slice(5, 7)) - 1]; };
    var cols = s.rows.map(function (x) {
      var n = x.won + x.lost + x.pending + x.nd;
      var desc = (s.weeks ? "Week of " + U.date(x.key) : U.MONTHS_LONG[Number(x.key.slice(5, 7)) - 1] + " " + x.key.slice(0, 4)) + ": " + fmt(value ? x.vw : x.won) + " won, " + fmt(value ? x.vl : x.lost) + " not won, " + fmt(value ? x.vp : x.pending) + " waiting for a decision, " + fmt(value ? x.vn : x.nd) + " no decision";
      var spec = (s.weeks ? "wk~" : "mo~") + x.key;
      var total = n > 0 && listAllowed(spec) ? '<a class="rc-adv-week-total nx-week-link" href="' + attr(NX.listHref(spec)) + '" data-list="' + spec + '" aria-label="' + attr(desc + ". See these quotes") + '">' + fmt(tot(x)) + "</a>" : '<span class="rc-adv-week-total">' + fmt(tot(x)) + "</span>";
      return '<div class="rc-adv-week" title="' + attr(desc) + '">' + total + '<span class="rc-adv-week-seg nx-seg-nd" style="height: ' + h(value ? x.vn : x.nd) + ';"></span><span class="rc-adv-week-seg is-pending" style="height: ' + h(value ? x.vp : x.pending) + ';"></span><span class="rc-adv-week-seg is-not-awarded" style="height: ' + h(value ? x.vl : x.lost) + ';"></span><span class="rc-adv-week-seg is-awarded" style="height: ' + h(value ? x.vw : x.won) + ';"></span></div>';
    }).join("");
    var chart = '<div class="rc-adv-scroll-x"><div class="rc-adv-week-chart" role="group" aria-label="Results by ' + (s.weeks ? "week" : "month") + '" style="min-width: ' + Math.max(520, s.rows.length * 44) + 'px;"><div class="rc-adv-week-columns">' + cols + '</div><div class="rc-adv-week-labels" aria-hidden="true">' + s.rows.map(function (x) { return '<span class="rc-adv-week-label">' + label(x) + "</span>"; }).join("") + "</div></div></div>";
    return frame("b3", "Results over time", [], '<div class="rc-adv-outcomes-controls">' + legend + '<div class="rc-adv-outcomes-actions">' + seg + "</div></div>" + chart +
      (value ? '<p class="nx-note">US dollars. When a buyer awards only some of your lines, the rest count as not won.</p>' : ""));
  }

  // ── Show by table ──────────────────────────────────────────────────────────────────────────
  var B4_GET = {
    name: function (r) { return r.name; }, quoted: function (r) { return r.quoted; }, won: function (r) { return r.won * 10000 + r.closed; },
    rate: function (r) { return r.closed >= ROW_RATE_MIN ? r.rate : null; }, value: function (r) { return r.won ? r.value : null; },
  };
  function dims() { return ["category", "manufacturer"].concat(FLAG("search") ? ["part"] : []).concat(D.buyers.length >= 2 ? ["buyer"] : []); }
  NX.dims = dims;
  function showBy(current) {
    return '<div class="nx-showby"><span class="nx-showby-label" id="showby-label">Show by</span><div class="rc-insights-segmented" role="group" aria-labelledby="showby-label">' + dims().map(function (d) {
      var on = d === current;
      return '<button type="button" class="rc-insights-segment' + (on ? " is-active" : "") + '" aria-pressed="' + on + '" data-act="showby" data-value="' + d + '">' + DIM_LABEL[d] + "</button>";
    }).join("") + "</div></div>";
  }
  function extremesLine(list) {
    var e = I.extremes(list);
    if (!e) { return ""; }
    var link = function (r) { return r.dim === "part" ? partCellHtml(r.key) : cardLink(r.dim, r.key, esc(r.name)); };
    var noun = { category: "categories", manufacturer: "manufacturers", part: "parts", location: "locations", buyer: "buyers" }[e.best.dim] || "rows";
    return '<p class="nx-lead" data-extremes="' + attr(e.best.key + "|" + e.worst.key) + '">Among ' + noun + " with " + L.EXT_MIN + "+ closed quotes, highest win rate: " + link(e.best) + ", " + count(e.best.won) + " of " + count(e.best.closed) + ". Lowest: " + link(e.worst) + ", " + count(e.worst.won) + " of " + count(e.worst.closed) + ".</p>";
  }
  var FIRST_ROWS = 5;         // with no row rated, the five rows with the most quotes show first
  function b4(dim) {
    var c = ctx();
    if (I.starter()) { return ""; }
    if (dims().indexOf(dim) < 0) { dim = "category"; }
    var list = I.rows(c.sc, dim);
    var table = "b4-" + dim;
    var sort = NX.sortOf(table, { key: "quoted", dir: "desc" });
    var isRated = function (r) { return !r.unknown && r.closed >= ROW_RATE_MIN; };
    var rated = U.sortRows(list.filter(isRated), sort, B4_GET);
    var unrated = list.filter(function (r) { return !isRated(r); }).sort(function (a, b) { return (a.unknown - b.unknown) || b.quoted - a.quoted || a.name.localeCompare(b.name); });
    var anyRate = rated.length > 0;
    var open = c.params.fold === dim;
    // rows with a win rate first, the rest behind one line; with no rate at all, the five with the most quotes
    var first = anyRate ? rated.slice(0, topParam("nb")) : unrated.slice(0, FIRST_ROWS);
    var folded = anyRate ? unrated : unrated.slice(FIRST_ROWS);
    var sh = function (key, label, num) { return anyRate ? U.sortHeader(table, key, label, num, sort) : U.plainHeader(label, num); };
    var head = "<tr>" + sh("name", DIM_LABEL[dim], false) + sh("quoted", "Quoted", true) + sh("won", "Won / closed", true) + (anyRate ? sh("rate", "Win rate", true) : "") + sh("value", "Awarded value", true) + "</tr>";
    var row = function (r, extra) {
      var nm = r.name;
      var nameCell = r.unknown ? '<span class="nx-muted">' + esc(nm) + "</span>" : dim === "part" ? partCellHtml(r.key) + '<span class="nx-cell-sub">' + esc(I.info(r.key).item) + "</span>" : cardLink(dim, r.key, esc(nm));
      return '<tr' + (extra ? ' class="nx-folded-row"' : "") + '><th scope="row">' + nameCell + '</th><td class="is-numeric">' + numLink(r.quoted, "e~" + dim + "~" + r.key + "~q", "Quoted requests, " + nm) +
        '</td><td class="is-numeric">' + wonOf(r.won, r.closed, "e~" + dim + "~" + r.key + "~c", "Closed quotes, " + nm) + "</td>" + (anyRate ? '<td class="is-numeric">' + (isRated(r) ? "<strong>" + pct(r.won, r.closed) + "</strong>" : '<span class="nx-muted">' + NO + "</span>") + "</td>" : "") +
        '<td class="is-numeric">' + (r.won ? listLink("e~" + dim + "~" + r.key + "~w", usd(r.value), "Won quotes, " + nm) : NO) + "</td></tr>";
    };
    var body = first.map(function (r) { return row(r, false); }).join("") + (open ? folded.map(function (r) { return row(r, true); }).join("") : "");
    var foldText = anyRate ? count(folded.length) + " more with fewer than " + ROW_RATE_MIN + " closed quotes" : count(folded.length) + " more";
    var fold = folded.length ? '<p class="nx-fold"><button type="button" class="rc-adv-link-button" data-act="fold" data-value="' + dim + '" aria-expanded="' + open + '">' + (open ? "Hide the " + count(folded.length) + " " + (folded.length === 1 ? "row" : "rows") + " below " + ROW_RATE_MIN + " closed quotes" : foldText) + "</button></p>" : "";
    if (!anyRate && open && folded.length) { fold = fold.replace("below " + ROW_RATE_MIN + " closed quotes", "with fewer quotes"); }
    var notes = anyRate ? [] : ["Win rates appear from " + ROW_RATE_MIN + " closed quotes in a row."];
    if (dim === "manufacturer" || dim === "part") { notes.push("A quote with several " + (dim === "part" ? "parts" : "manufacturers") + " counts in each of their rows. Won and awarded value count only your awarded lines in that row."); }
    var content = list.length ? extremesLine(list) + tableWrap('<table class="rc-adv-ex-table is-wide nx-table nx-sticky" data-rated="' + rated.length + '" data-folded="' + folded.length + '"><thead>' + head + "</thead><tbody>" + body + "</tbody></table>") + (anyRate ? moreFootTop(first.length, rated.length, "nb") : "") + fold
      : '<p class="nx-quiet">No quotes with these filters.</p>';
    return frame("b4", "Results by " + DIM_PLURAL[dim], [], '<div class="rc-adv-ex">' + content + "</div>" + notes.map(function (n) { return '<p class="nx-note">' + esc(n) + "</p>"; }).join(""), { side: showBy(dim), cls: "nx-b4" });
  }

  // ── The supplier's own quote, opened in place under a request row ─────────────────────────
  NX.rowOpen = NX.rowOpen || {};
  function lineResult(r, f, ql) {
    if (r.status !== "quoted" || !r.quote) { return RESULT[r.status] || r.status; }
    if (!ql || ql.price === null) { return "Not priced"; }
    if (f.decision === "pending") { return "Waiting for a decision"; }
    if (f.decision === "no_decision") { return "No decision"; }
    return f.decision === "won" && f.lineAwarded(ql) ? "Won" : "Not won";
  }
  function quoteDetail(r) {
    var q = r.quote || null;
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
    var intro = q ? "Your quote" + (q.submitted ? ", sent " + U.date(q.submitted.slice(0, 10)) : "") + "." : "You didn't send a quote. Requested items:";
    return '<div class="nx-detail"><p class="nx-detail-intro">' + esc(intro) + '</p><div class="nx-detail-scroll"><table class="nx-detail-table"><thead><tr><th scope="col">Part</th><th scope="col">Item</th><th scope="col" class="is-numeric">Quantity</th><th scope="col" class="is-numeric">Unit price</th><th scope="col">Promised delivery</th><th scope="col">Requested date</th><th scope="col">Result</th></tr></thead><tbody>' + rows + "</tbody></table></div></div>";
  }
  function domKey(key) { return key.replace(/[^a-z0-9]/gi, "-"); }
  function rowToggle(r, scopeKey) {
    if (!FLAG("lost")) { return '<span class="nx-req-id">' + esc(r.buyer_rfq) + "</span>"; }
    var key = scopeKey + ":" + r.id;
    var open = !!NX.rowOpen[key];
    return '<button type="button" class="nx-row-toggle" data-act="row" data-value="' + attr(key) + '" aria-expanded="' + open + '" aria-controls="d-' + attr(domKey(key)) + '"><span class="nx-row-glyph" aria-hidden="true">' + (open ? "\u25be" : "\u25b8") + '</span><span class="nx-req-id">' + esc(r.buyer_rfq) + '</span><span class="rc-adv-sr-only">, ' + (open ? "hide" : "show") + " your quote</span></button>";
  }
  function detailRow(r, scopeKey, cols) {
    if (!FLAG("lost")) { return ""; }
    var key = scopeKey + ":" + r.id;
    if (!NX.rowOpen[key]) { return ""; }
    return '<tr class="nx-detail-row" id="d-' + attr(domKey(key)) + '"><td colspan="' + cols + '">' + quoteDetail(r) + "</td></tr>";
  }
  NX.rowToggle = rowToggle;
  NX.detailRow = detailRow;
  NX.quoteDetail = quoteDetail;

  // ── Lost quotes ────────────────────────────────────────────────────────────────────────────
  function comparisonText(x) {
    switch (x.rule) {
      case "lines": return "You won " + count(x.a) + " of " + count(x.b) + " quotes with every item priced, and " + count(x.c) + " of " + count(x.d) + " with items missing.";
      case "price": return "You won " + count(x.a) + " of " + count(x.b) + " quotes at or below your usual price, and " + count(x.c) + " of " + count(x.d) + " priced more than 10% above it.";
      case "delivery": return "You won " + count(x.a) + " of " + count(x.b) + " quotes that met the requested date, and " + count(x.c) + " of " + count(x.d) + " that didn't.";
      default: return "";
    }
  }
  function comparisonBox(list) {
    if (!list.length) { return ""; }
    var c = ctx();
    return '<div class="nx-patterns" data-comparisons="' + list.map(function (x) { return x.rule; }).join(",") + '">' + list.map(function (x) {
      return '<p class="nx-pattern" data-rule="' + x.rule + '">' + esc(comparisonText(x)) + ' <span class="nx-finding-evidence">Based on ' + plural(x.base, "closed quote", "closed quotes") + ", " + esc(c.periodText) + ".</span></p>";
    }).join("") + "</div>";
  }
  function lost() {
    var c = ctx();
    var t = I.totals(c.sc.views);
    var intro = '<p class="nx-intro">Buyers rarely say why. Here is what was different in each quote.</p>';
    if (!t.lost.length) {
      var none = I.starter() && !I.totals(I.scope({ buyer: null, mfr: null, cat: null, loc: null }, I.EVER).views).lost.length;
      return frame("lost", "Your lost quotes", [], none ? '<p class="nx-quiet">No lost quotes yet. When a buyer awards a request you quoted to someone else, it shows here with what was different in your quote: items not priced, a price above your usual one, or a later delivery than requested.</p>'
        : intro + '<p class="nx-quiet">' + (NX.hasFilters() ? "No lost quotes with these filters." : "No lost quotes in this period.") + "</p>", { focusable: true });
    }
    var label = ["lines", "price", "late"].indexOf(c.params.label) >= 0 ? c.params.label : null;
    var q = c.params.ls || "";
    var counts = { lines: 0, price: 0, late: 0 };
    var none = 0;
    var searched = I.lostList(c.sc.views, null, q);
    var present = { lines: false, price: false, late: false };
    t.lost.forEach(function (v) { v.labels.forEach(function (x) { present[x.k] = true; }); });
    searched.forEach(function (v) { v.labels.forEach(function (x) { counts[x.k] += 1; }); if (!v.labels.length) { none += 1; } });
    var lateClosed = t.closed.filter(function (v) { return v.delivery === "late"; });
    var lateWon = lateClosed.filter(function (v) { return v.decision === "won"; }).length;
    var chip = function (key, text, n, won) {
      var on = (label || "") === key;
      var num = won === undefined ? count(n) : count(n) + " lost \u00b7 " + count(won) + " won";
      return '<button type="button" class="rc-insights-segment' + (on ? " is-active" : "") + '" data-act="label" data-value="' + key + '" aria-pressed="' + on + '">' + esc(text) + ' <span class="nx-chip-count">' + num + "</span></button>";
    };
    var chips = ["lines", "price", "late"].filter(function (k) { return present[k]; });
    // the delivery label always shows lost and won side by side; won quotes promised late, under the same search
    var lateWonShown = lateClosed.filter(function (v) { return v.decision === "won" && I.matchesSearch(v, q); }).length;
    var chipRow = chips.length ? '<div class="nx-showby nx-label-filter"><span class="nx-showby-label" id="label-filter">Show</span><div class="rc-insights-segmented" role="group" aria-labelledby="label-filter">' + chip("", "All", searched.length) + chips.map(function (k) { return k === "late" ? chip(k, CHIP[k], counts[k], lateWonShown) : chip(k, CHIP[k], counts[k]); }).join("") + "</div></div>" : "";
    var facts = [];
    facts.push("Every count here is lost quotes. A quote with several differences counts under each of them.");
    facts.push(count(none) + " of " + count(searched.length) + " lost quotes" + (q.trim() ? " found" : "") + " show none of these differences.");
    var search = '<label class="nx-field nx-field-inline"><span class="nx-field-label">Search lost quotes</span><input type="search" class="rc-adv-ex-search nx-search" data-search="lost" value="' + attr(q) + '" autocomplete="off" aria-describedby="lost-hint"></label><p class="nx-note" id="lost-hint">Request, part, item or buyer.</p>';
    var list = I.lostList(c.sc.views, label, q);
    var shown = list.slice(0, pageParam("n"));
    var again = shown.map(I.quotedAgain);
    var withAgain = list.some(function (v) { return !!I.quotedAgain(v); });
    var cols = withAgain ? 5 : 4;
    var againCell = function (a) {
      if (!a) { return '<td><span class="nx-muted" aria-label="Not quoted again">' + NO + "</span></td>"; }
      return "<td>" + cardLink("part", a.key, esc(I.partLabel(a.key))) + ": " + unit(a.row.price) + ", " + esc(RESULT_LOWER[a.row.result]) + '<span class="nx-cell-sub">sent ' + U.date(a.row.v.day) + "</span></td>";
    };
    var table = list.length ? tableWrap('<table class="rc-adv-ex-table is-wide nx-table nx-sticky" id="lost-table"><thead><tr><th scope="col">Request</th><th scope="col">Closed</th><th scope="col">Buyer</th><th scope="col" class="is-numeric">' + (c.sc.ok ? "Quote total, these items" : "Quote total") + "</th>" + (withAgain ? '<th scope="col">Last quoted again</th>' : "") + "</tr></thead><tbody>" +
      shown.map(function (v, i) {
        return '<tr><th scope="row">' + rowToggle(v.r, "lost") + '<span class="nx-cell-sub">' + esc(v.r.title) + "</span>" + (v.labels.length ? tags(v) : "") + "</th><td>" + U.date(v.decided) + "</td><td>" + esc(I.name("buyer", v.r.buyer)) + '</td><td class="is-numeric">' + usd(v.bid) + "</td>" + (withAgain ? againCell(again[i]) : "") + "</tr>" + detailRow(v.r, "lost", cols);
      }).join("") + "</tbody></table>") + moreFoot(shown.length, list.length, "n")
      : '<p class="nx-quiet" role="status">' + (q.trim() ? "No lost quotes match \u201c" + esc(q.trim()) + "\u201d." : "No lost quotes with this label.") + "</p>";
    var cmp = comparisonBox(I.comparisons(c.sc.views).shown);  // Lost quotes is a release 2 section
    return frame("lost", "Your lost quotes", [], intro + cmp + '<div class="nx-lost-controls">' + search + chipRow + '<p class="nx-note nx-lost-facts">' + esc(facts.join(" ")) + "</p></div>" + '<div class="rc-adv-ex">' + table + "</div>", { focusable: true });
  }

  // ── Pricing ────────────────────────────────────────────────────────────────────────────────
  function b10() {
    if (!FLAG("search")) { return ""; }
    var c = ctx();
    var q = c.params.q || "";
    var found = I.findParts(q);
    var ex = I.examplePart();
    var exText = ex ? "For example " + (ex.info.part_number || ex.info.item) + "." : "";
    var resultText = function (p) {
      if (!p.last) { return "Never priced \u00b7 " + plural(p.count, "quote", "quotes"); }
      return "Last quoted " + unit(p.last.price) + " on " + U.date(p.last.v.day) + " \u00b7 " + RESULT[p.last.result] + " \u00b7 " + plural(p.count, "quote", "quotes");
    };
    var results = !q.trim() ? '<p class="nx-note" id="b10-hint">' + esc(exText) + "</p>"
      : !found.length ? '<p class="nx-quiet" role="status">No parts match \u201c' + esc(q.trim()) + "\u201d.</p>"
      : '<p class="rc-adv-sr-only" role="status">' + plural(found.length, "part matches", "parts match") + '</p><ul class="nx-part-results">' + found.slice(0, 8).map(function (p) {
        var i = p.info;
        return '<li><a class="nx-part-result" href="' + attr(NX.cardHref("part", p.key)) + '" data-count="' + p.count + '"><strong>' + esc(i.part_number || i.item) + "</strong><span>" + esc(i.part_number ? i.item : "No part number") + (i.manufacturerName ? " \u00b7 " + esc(i.manufacturerName) : "") + '</span><span class="nx-part-last">' + esc(resultText(p)) + "</span></a></li>";
      }).join("") + "</ul>" + (found.length > 8 ? '<p class="nx-note">Showing 8 of ' + count(found.length) + ". Type more to narrow it down.</p>" : "");
    return frame("b10", "Find a part", ["Searches all your quotes, whatever the period and filters."],
      '<label class="nx-field"><span class="nx-field-label">Part number or item</span><input type="search" class="rc-adv-ex-search nx-search" data-search="part" value="' + attr(q) + '" autocomplete="off" aria-describedby="b10-hint"></label><div class="nx-part-results-wrap">' + results + "</div>");
  }
  function b8() {
    var c = ctx();
    if (!M.hasAnyUsual()) { return ""; }
    var parts = I.aboveParts(c.sc.views);
    var cmp = !FLAG("lost") ? [] : I.comparisons(c.sc.views).shown.filter(function (x) { return x.rule === "price"; });
    var intro = '<p class="nx-intro">Your usual price is the middle of your own quotes for the same part over the 12 months before. A part is listed when you lost a quote more than 3% above it in this period, and quoting above your usual price went no better than quoting at or below it. The last two columns count all your closed quotes for the part. Most losses above your usual price first.</p>';
    if (!parts.length && !cmp.length) { return ""; }
    var body = parts.length ? tableWrap('<table class="rc-adv-ex-table is-wide nx-table nx-sticky"><thead><tr><th scope="col">Part</th><th scope="col">Item</th><th scope="col">Last lost above usual, sent</th><th scope="col" class="is-numeric">Usual price at the time</th><th scope="col" class="is-numeric">You quoted, each</th><th scope="col" class="is-numeric">Above usual by</th><th scope="col" class="is-numeric">Above your usual</th><th scope="col" class="is-numeric">At or below</th></tr></thead><tbody>' +
      parts.map(function (e) {
        var a = e.split.above; var bl = e.split.below;
        return '<tr data-part="' + attr(e.key) + '"><th scope="row">' + partCellHtml(e.key) + '</th><td class="is-muted nx-wrap">' + esc(e.info.item) + "</td><td>" + U.date(e.lastSent) + '</td><td class="is-numeric">' + unit(e.usual) + '</td><td class="is-numeric">' + unit(e.lastPrice) + '</td><td class="is-numeric"><strong>' + pctAbove(e.lastAbove) + '</strong></td><td class="is-numeric">' + listLink("la~" + e.key, "won " + count(a.won) + " of " + count(a.closed), "Your quotes for " + I.partLabel(e.key) + " above your usual price") +
          '</td><td class="is-numeric">' + (bl.closed ? "won " + count(bl.won) + " of " + count(bl.closed) : '<span class="nx-muted">none closed</span>') + "</td></tr>";
      }).join("") + "</tbody></table>")
      : '<p class="nx-quiet">None of your lost quotes in this period had a part more than 3% above your usual price.</p>';
    return frame("b8", parts.length === 1 ? "1 part you quoted above your usual price and lost" : count(parts.length) + " parts you quoted above your usual price and lost", [], comparisonBox(cmp) + intro + '<div class="rc-adv-ex">' + body.replace("<table ", '<table data-count="' + parts.length + '" ') + "</div>", { focusable: true });
  }
  function repeats() {
    if (!FLAG("search")) { return repeatsFind(); }
    if (!M.hasAnyUsual()) { return ""; }
    var list = I.repeatParts();
    if (!list.length) { return ""; }
    var shown = list.slice(0, pageParam("nr"));
    var body = tableWrap('<table class="rc-adv-ex-table is-wide nx-table nx-sticky"><thead><tr><th scope="col">Part</th><th scope="col">Item</th><th scope="col" class="is-numeric">Quotes</th><th scope="col" class="is-numeric">Usual price</th><th scope="col" class="is-numeric">Last quoted</th><th scope="col">Last result</th></tr></thead><tbody>' +
      shown.map(function (p) {
        return '<tr><th scope="row">' + partCellHtml(p.key) + '</th><td class="is-muted nx-wrap">' + esc(p.info.item) + '</td><td class="is-numeric">' + numLink(p.count, "pt~" + p.key, "Your quotes for " + I.partLabel(p.key)) + '</td><td class="is-numeric">' + (p.usual === null ? NO : unit(p.usual)) +
          '</td><td class="is-numeric">' + (p.last ? unit(p.last.price) + '<span class="nx-cell-sub">' + U.date(p.last.v.day) + "</span>" : NO) + "</td><td>" + (p.last ? esc(RESULT[p.last.result]) : NO) + "</td></tr>";
      }).join("") + "</tbody></table>");
    var c = ctx();
    var noneLost = I.aboveParts(c.sc.views).length ? null : "None of your lost quotes in this period had a part more than 3% above your usual price.";
    return frame("repeats", "Parts you've quoted more than once", ["All your quotes, whatever the period and filters.", noneLost], '<div class="rc-adv-ex">' + body + moreFoot(shown.length, list.length, "nr") + "</div>");
  }
  /** Release 1: "Find a part" filters the parts quoted more than once; it doesn't search all history. */
  function repeatsFind() {
    var c = ctx();
    var all = I.repeatParts();
    if (!all.length) { return ""; }
    var q = (c.params.q || "").trim().toLowerCase();
    var list = q ? all.filter(function (p) { return [p.info.part_number || "", p.info.item, p.info.manufacturerName || ""].join(" ").toLowerCase().indexOf(q) >= 0; }) : all;
    var shown = list.slice(0, pageParam("nr"));
    var field = '<label class="nx-field"><span class="nx-field-label">Find a part</span><input type="search" class="rc-adv-ex-search nx-search" data-search="part" value="' + attr(c.params.q || "") + '" autocomplete="off" aria-describedby="repeats-hint"></label><p class="nx-note" id="repeats-hint">Part number or item, among the parts below.</p>';
    var body = list.length ? tableWrap('<table class="rc-adv-ex-table is-wide nx-table nx-sticky"><thead><tr><th scope="col">Part</th><th scope="col">Item</th><th scope="col" class="is-numeric">Quotes</th><th scope="col" class="is-numeric">Usual price</th><th scope="col" class="is-numeric">Last quoted</th><th scope="col">Last result</th></tr></thead><tbody>' +
      shown.map(function (p) {
        return '<tr><th scope="row">' + partCellHtml(p.key) + '</th><td class="is-muted nx-wrap">' + esc(p.info.item) + '</td><td class="is-numeric">' + numLink(p.count, "pt~" + p.key, "Your quotes for " + I.partLabel(p.key)) + '</td><td class="is-numeric">' + (p.usual === null ? NO : unit(p.usual)) +
          '</td><td class="is-numeric">' + (p.last ? unit(p.last.price) + '<span class="nx-cell-sub">' + U.date(p.last.v.day) + "</span>" : NO) + "</td><td>" + (p.last ? esc(RESULT[p.last.result]) : NO) + "</td></tr>";
      }).join("") + "</tbody></table>") + moreFoot(shown.length, list.length, "nr")
      : '<p class="nx-quiet" role="status">None of the parts you\'ve quoted more than once match \u201c' + esc(c.params.q.trim()) + "\u201d.</p>";
    return frame("repeats", "Parts you've quoted more than once", ["All your quotes, whatever the period and filters."], field + '<div class="rc-adv-ex">' + body + "</div>");
  }
  function usual() {
    if (!FLAG("search")) {
      if (I.repeatParts().length) { return ""; }
      return frame("usual", "Parts you've quoted more than once", ["All your quotes, whatever the period and filters."], '<p class="nx-quiet">You haven\'t quoted the same part twice yet. Parts you quote more than once appear here, with your last price, its date and the result.</p>');
    }
    if (M.hasAnyUsual()) { return ""; }
    return frame("usual", "Your usual prices", ["All your quotes, whatever the period and filters."], '<p class="nx-quiet">You haven\'t quoted the same part often enough to compare. Look up any part above to see what you quoted.</p>');
  }

  function b12() {
    var c = ctx();
    if (I.starter()) { return ""; }
    var fn = I.funnel(c.sc);
    if (!fn.declined.length && !fn.noAnswer.length) { return ""; }
    var by = {};
    fn.declined.forEach(function (r) { by[r.decline_reason] = (by[r.decline_reason] || 0) + 1; });
    var reasons = Object.keys(by).sort(function (a, b) { return by[b] - by[a] || a.localeCompare(b); });
    var dec = '<h4 class="nx-subtitle" id="b12-declined">You declined ' + (fn.declined.length ? listLink("dec", count(fn.declined.length), "Invitations you declined") : "0") + "</h4>";
    var na = '<h4 class="nx-subtitle" id="b12-noanswer">No answer ' + (fn.noAnswer.length ? listLink("na", count(fn.noAnswer.length), "Invitations closed without an answer") : "0") + '</h4><p class="nx-intro">' +
      (fn.noAnswer.length ? (fn.noAnswer.length === 1 ? "1 invitation closed before you quoted or declined." : count(fn.noAnswer.length) + " invitations closed before you quoted or declined.") : "Every invitation that closed got a quote or a decline.") + "</p>";
    var body = !FLAG("search") ? "" : reasons.length ? '<p class="nx-intro">By the reason you gave.</p>' + tableWrap('<table class="rc-adv-ex-table nx-table nx-sticky"><thead><tr><th scope="col">Reason</th><th scope="col" class="is-numeric">Requests</th></tr></thead><tbody>' +
      reasons.map(function (k) { return '<tr><th scope="row">' + esc(k) + '</th><td class="is-numeric">' + numLink(by[k], "dec~" + I.reasonId(k), "Declined, " + k) + "</td></tr>"; }).join("") + "</tbody></table>", "is-bare")
      : '<p class="nx-quiet">You didn\'t decline any invitations in this period.</p>';
    return frame("b12", "Invitations you didn't quote", [], dec + body + na);
  }
  // ── Cards ──────────────────────────────────────────────────────────────────────────────────
  function lostHere(dim, key, t) {
    var lost = t.lost;
    if (!lost.length) { return frame("lost-here", "Lost quotes here", [], '<p class="nx-quiet">No lost quotes here in this period.</p>'); }
    if (!FLAG("lost")) {
      return frame("lost-here", "Lost quotes here", [], '<p class="nx-intro">' + (lost.length === 1 ? "1 quote here was not won" : count(lost.length) + " quotes here were not won") + ", " + esc(ctx().periodText) + '.</p><div><a class="rc-adv-button" href="' + attr(NX.listHref("l", dim + "~" + key)) + '" data-list="l">See them</a></div>');
    }
    var n = { lines: 0, price: 0, late: 0, none: 0 };
    lost.forEach(function (v) { if (!FLAG("lost")) { n[I.group(v)] += 1; } else { v.labels.forEach(function (x) { n[x.k] += 1; }); } });
    var bits = [];
    if (n.lines) { bits.push(count(n.lines) + " with items not priced"); }
    if (n.price) { bits.push(count(n.price) + " above your usual price"); }
    if (n.late) { bits.push(count(n.late) + " later than requested"); }
    var head = lost.length === 1 ? "1 lost quote" : count(lost.length) + " lost quotes";
    var line = bits.length ? head + ": " + bits.join(", ") + "." : head + ", none with these differences.";
    var param = { buyer: "buyer", manufacturer: "mfr", category: "cat" }[dim];
    var extra = {}; extra[param] = key;
    return frame("lost-here", "Lost quotes here", [], '<p class="nx-intro">' + esc(line) + '</p><div><a class="rc-adv-button" href="' + attr(NX.lostHref(extra)) + '">See them in Lost quotes</a></div>');
  }
  function partsHere(sc, lin) {
    var list = I.partsIn(sc);
    if (!list.length) { return frame("parts", "Parts quoted here", [], '<p class="nx-quiet">No parts quoted here in this period.</p>'); }
    var shown = list.slice(0, pageParam("nr"));
    var body = '<table class="rc-adv-ex-table is-wide nx-table nx-sticky"><thead><tr><th scope="col">Part</th><th scope="col">Item</th><th scope="col" class="is-numeric">Times quoted</th><th scope="col" class="is-numeric">Won</th><th scope="col" class="is-numeric">Last price</th><th scope="col">Last result</th></tr></thead><tbody>' +
      shown.map(function (p) {
        var i = p.info;
        var nm = i.part_number ? partCellHtml(p.key) : cardLink("part", p.key, '<span class="nx-muted">No part number</span>');
        return '<tr><th scope="row">' + nm + '</th><td class="is-muted">' + esc(i.item) + '</td><td class="is-numeric">' + numLink(p.quoted.length, "e~part~" + p.key + "~q", "Quotes with " + I.partLabel(p.key), lin) + '</td><td class="is-numeric">' + numLink(p.won.length, "e~part~" + p.key + "~w", "Won quotes with " + I.partLabel(p.key), lin) +
          '</td><td class="is-numeric">' + unit(p.last.price) + "</td><td>" + esc(RESULT[p.last.result]) + '<span class="nx-cell-sub">sent ' + U.date(p.last.r.quote.submitted.slice(0, 10)) + "</span></td></tr>";
      }).join("") + "</tbody></table>";
    return frame("parts", "Parts quoted here", ["In the selected period."], '<div class="rc-adv-ex">' + tableWrap(body) + moreFoot(shown.length, list.length, "nr") + "</div>");
  }
  function entityCard(dim, key) {
    var c = ctx();
    var lin = dim + "~" + key;
    var sc = c.sc;
    var t = I.totals(sc.views);
    var title = esc(I.name(dim, key));
    var head = '<div class="nx-card-head"><p class="nx-card-kind">' + DIM_LABEL[dim] + '</p><h2 class="nx-card-title" tabindex="-1" data-screen-heading="">' + title + "</h2>" +
      '<p class="nx-card-line">Won ' + wonOf(t.won.length, t.closed.length, "c", "Closed quotes, " + I.name(dim, key), lin) + " closed quotes \u00b7 " + (t.won.length ? listLink("w", usd(t.value), "Won quotes, " + I.name(dim, key), lin) : usd(0)) + " awarded</p>" +
      "</div>";
    if (sc.empty || !sc.views.length) {
      return head + '<div class="rc-adv-ex-statement" role="status"><p class="rc-adv-ex-statement-title">No quotes for ' + title + " with these filters.</p>" +
        (NX.hasFilters() ? '<button type="button" class="rc-adv-ex-button" data-act="clear-filters">Clear filters</button>' : "") + "</div>";
    }
    return head + lostHere(dim, key, t) + partsHere(sc, lin);
  }
  function deliveryPromised(row) {
    if (row.lead === null || row.lead === undefined) { return '<span class="nx-muted">No lead time</span>'; }
    var days = plural(row.lead, "day", "days");
    if (row.late === null || row.late === undefined) { return days; }
    return days + " \u00b7 " + (row.late <= 0 ? "on time" : plural(row.late, "day", "days") + " late");
  }
  function pctAbove(r) { var x = r * 100; return "+" + (x < 10 ? Math.ceil(x * 10 - 1e-9) / 10 : Math.round(x)) + "%"; }
  function range(a, b) { return unit(a) === unit(b) ? unit(a) : unit(a) + "\u2013" + unit(b); }
  function partCard(key) {
    var h = I.partStats(key);
    var i = h.info;
    var title = esc(i.part_number ? i.part_number + " \u00b7 " + i.item : i.item);
    var bits = [];
    if (!i.part_number) { bits.push("No usual price: this item has no part number."); }
    else { bits.push(h.usual !== null ? "Your usual price " + unit(h.usual) + "." : "No usual price yet: it needs two quotes of this part within 12 months."); }
    // one line on why a usual price shown elsewhere can differ: it is the one at the time of that quote
    var then = h.rows.find(function (x) { return x.usualThen !== null && h.usual !== null && unit(x.usualThen) !== unit(h.usual); });
    var usualLine = then ? "Your usual price is the middle of your quotes for this part in the 12 months before each quote, so it changes over time. Today: " + unit(h.usual) + ". When you quoted on " + U.date(then.v.day) + ": " + unit(then.usualThen) + "." : "";
    // above vs at or below the usual price: the same two counts as the Pricing table
    var split = i.part_number ? I.partSplit(key) : null;
    var splitLine = split && split.above.closed ? splitText(split) + "." : "";
    if (h.wonMin !== null) { bits.push("Won at " + range(h.wonMin, h.wonMax) + "."); }
    if (h.lostMin !== null) { bits.push("Not won at " + range(h.lostMin, h.lostMax) + "."); }
    if (h.last) { bits.push("Last quoted " + unit(h.last.price) + " on " + U.date(h.last.v.day) + "."); }
    var hl = I.partHistoryLine(key);
    var story = !hl ? "" : hl.kind === "lost" ? "Your last quote at " + unit(hl.price) + " was not won." : "After you lost at " + unit(hl.lostPrice) + ", you quoted " + unit(hl.wonPrice) + " and won.";
    var head = '<div class="nx-card-head"><p class="nx-card-kind">Part' + (i.manufacturerName ? " \u00b7 " + esc(i.manufacturerName) : "") + '</p><h2 class="nx-card-title" tabindex="-1" data-screen-heading="">' + title + "</h2>" +
      '<p class="nx-card-line">' + esc(bits.join(" ")) + "</p>" + (usualLine ? '<p class="nx-note" id="part-usual">' + esc(usualLine) + "</p>" : "") + (story ? '<p class="nx-card-story" id="part-story">' + esc(story) + "</p>" : "") +
      (splitLine ? '<p class="nx-note" id="part-split">' + esc(splitLine) + "</p>" : "") + '<p class="nx-note">All your quotes for this part, whatever the period and filters.</p></div>';
    if (!h.rows.length) { return head + '<p class="nx-quiet">No quotes for this part.</p>'; }
    var table = '<table class="rc-adv-ex-table is-wide nx-table nx-sticky"><thead><tr><th scope="col">Sent</th><th scope="col">Buyer</th><th scope="col" class="is-numeric">Quantity</th><th scope="col" class="is-numeric">Your unit price</th><th scope="col">Delivery promised</th><th scope="col">Result</th></tr></thead><tbody>' +
      h.rows.map(function (row) {
        return '<tr><th scope="row">' + U.date(row.v.day) + '<span class="nx-cell-sub">' + esc(row.v.r.buyer_rfq) + "</span></th><td>" + esc(I.name("buyer", row.v.r.buyer)) + '</td><td class="is-numeric">' + count(row.qty) + " " + esc(i.uom) +
          '</td><td class="is-numeric">' + (row.price === null ? '<span class="nx-muted">Not priced</span>' : unit(row.price)) + "</td><td>" + (row.price === null ? NO : deliveryPromised(row)) + "</td><td>" + esc(RESULT[row.result]) + "</td></tr>";
      }).join("") + "</tbody></table>";
    return head + frame("part-quotes", "Your quotes for this part", [], '<div class="rc-adv-ex">' + tableWrap(table) + '</div><div class="nx-block-foot"><a class="rc-adv-button" href="' + attr(NX.listHref("pt~" + key)) + '" data-list="pt~' + attr(key) + '">Open all ' + plural(h.rows.length, "request", "requests") + "</a></div>");
  }

  // ── Free: lock cards that count the supplier's own data, never sample data ────────────────
  /** What Pro would show here, counted from this supplier's own quotes; null when Pro would show nothing to lock. */
  function lockCounts(kind) {
    var c = ctx();
    var t = I.totals(c.sc.views);
    var bits = [];
    if (kind === "results") {
      if (!t.quoted || I.starter()) { return null; }
      var nCat = I.rows(c.sc, "category").filter(function (r) { return !r.unknown; }).length;
      var nMfr = I.rows(c.sc, "manufacturer").filter(function (r) { return !r.unknown; }).length;
      var nPart = I.rows(c.sc, "part").length;
      if (nCat) { bits.push(plural(nCat, "category", "categories")); }
      if (nMfr) { bits.push(plural(nMfr, "manufacturer", "manufacturers")); }
      if (nPart) { bits.push(plural(nPart, "part", "parts")); }
      return { title: "Your " + plural(t.quoted, "quote", "quotes") + " cover " + bits.join(", "), line: "Results by category, manufacturer and part, " + c.periodText + ". Pro shows how many you won in each." };
    }
    if (kind === "lost") {
      if (!t.lost.length) { return null; }
      var n = { lines: 0, price: 0, late: 0, none: 0 };
      t.lost.forEach(function (v) { if (!FLAG("lost")) { n[I.group(v)] += 1; } else { v.labels.forEach(function (x) { n[x.k] += 1; }); } });
      if (n.lines) { bits.push(count(n.lines) + " with items not priced"); }
      if (n.price) { bits.push(count(n.price) + " above your usual price"); }
      if (n.late) { bits.push(count(n.late) + " later than requested"); }
      return { title: "Lost quotes: " + plural(t.lost.length, "quote", "quotes") + (bits.length ? ", " + bits.join(", ") : ""), line: c.periodText.charAt(0).toUpperCase() + c.periodText.slice(1) + ". Pro lists each lost quote with what was different in it." };
    }
    if (kind === "pricing") {
      var all = I.allParts().filter(function (p) { return p.info.part_number; });
      var rep = I.repeatParts().length;
      if (!FLAG("search")) {
        var ab1 = I.aboveParts(c.sc.views).length;
        if (!rep && !ab1) { return null; }
        return { title: "Pricing: " + [rep ? plural(rep, "part", "parts") + " you've quoted more than once" : null, ab1 ? count(ab1) + " lost above your usual price" : null].filter(Boolean).join(", "), line: "Pro shows your last price, its date and the result for each of them." };
      }
      if (!all.length) { return null; }
      var above = M.hasAnyUsual() ? I.aboveParts(c.sc.views).length : 0;
      bits.push(plural(all.length, "part", "parts") + " you've quoted");
      if (rep) { bits.push(count(rep) + " more than once"); }
      if (above) { bits.push(count(above) + " lost above your usual price"); }
      return { title: "Pricing: " + bits.join(", "), line: "Pro lets you look up any part and see what you quoted before, when and with what result." };
    }
    return null;
  }
  NX.lockCounts = lockCounts;
  function priceLine() { return NX.afterTrial || ctx().plan === "trial" ? "Pro for $19 a month for the first 3 months, or $399 for the first year, until January 31." : "Included in Pro. $49 a month or $499 a year."; }
  NX.priceLine = priceLine;
  function lock(kind) {
    var x = lockCounts(kind);
    if (!x) { return ""; }
    // Free logins can still start the Pro trial (one click, no card, until January 10); after the trial, the trial prices
    var action = NX.afterTrial ? '<p class="nx-lock-price">' + esc(priceLine()) + '</p><div class="nx-lock-action"><button type="button" class="rc-adv-button nx-lock-button" data-act="plans">See Pro plans</button></div>'
      : '<div class="nx-lock-action"><button type="button" class="rc-adv-button nx-lock-button" data-act="start-trial">Start the free Pro trial</button><span class="nx-lock-price">Free until January 10, no card.</span></div>';
    return '<section class="rc-adv-card nx-lock is-own" id="lock-' + kind + '" aria-labelledby="lock-' + kind + '-title"><div class="nx-lock-text"><h3 class="nx-block-title" id="lock-' + kind + '-title">' + esc(x.title) + "</h3><p>" + esc(x.line) + "</p>" + action + "</div></section>";
  }

  // ── Little data: what appears, and when; what to do now ───────────────────────────────────
  function start() {
    var c = ctx();
    if (!I.starter()) { return ""; }
    var closed = I.everClosed();
    var open = I.openInvitations(null, false);
    var fn = I.funnel(c.sc);
    var t = I.totals(c.sc.views);
    var now = "";  // the open invitations are in "Open now" above
    var skipped = [];
    if (fn.declined.length) { skipped.push("you declined " + listLink("dec", count(fn.declined.length), "Invitations you declined")); }
    if (fn.noAnswer.length) { skipped.push(listLink("na", count(fn.noAnswer.length), "Invitations closed without an answer") + " closed before you answered"); }
    var later = [
      ["Win rates, and results by category, manufacturer and part", "after 5 closed quotes. You have " + count(closed) + "."],
      ["Your lost quotes, with what was different in each", t.lost.length ? "you have " + plural(t.lost.length, "lost quote", "lost quotes") + " in Lost quotes." : "when a buyer awards a request you quoted to someone else."],
      ["Your usual price for a part", "when you quote the same part twice within 12 months."],
      ["Results over time", "after 10 quotes in the period."],
    ];
    var body = now + (skipped.length ? '<p class="nx-note">Invitations you didn\'t quote: ' + skipped.join(", ") + ".</p>" : "") +
      '<h4 class="nx-subtitle" id="start-later">What appears here, and when</h4><ul class="nx-later" aria-labelledby="start-later">' + later.map(function (x) { return "<li><strong>" + esc(x[0]) + ":</strong> " + esc(x[1]) + "</li>"; }).join("") + "</ul>";
    return frame("start", "What appears here, and when", [], body.replace('<h4 class="nx-subtitle" id="start-later">What appears here, and when</h4>', ""), { cls: "nx-start" });
  }

  // ── Demand for what you quote: ranges only, from 3+ buyers, then Opportunities ────────────
  var DEMAND_MAX = 5;
  function demandRows() {
    var who = D.meta.profile;
    var table = (window.PROTO_DEMAND || {})[who] || {};
    return I.keywords().filter(function (k) { var d = table[k.kw]; return d && d.buyers >= 3; }).slice(0, DEMAND_MAX).map(function (k) { return { kw: k.kw, label: k.label, d: table[k.kw], invited: k.invited.length }; });
  }
  NX.demandRows = demandRows;
  function opps() {
    // release 2: demand rows; release 1 and the short page: the link alone
    var rows = I.starter() || !FLAG("demand") ? [] : demandRows();
    var link = '<p class="nx-section-link"><a class="rc-adv-link-button" href="' + attr(NX.outHref("opportunities", {})) + '">See ' + (rows.length ? "more in Opportunities" : "what buyers are asking for in Opportunities") + ' <span aria-hidden="true">\u2192</span></a></p>';
    if (!rows.length) { return link; }
    var list = '<ul class="nx-demand">' + rows.map(function (x) {
      return '<li data-kw="' + attr(x.kw) + '"><strong>' + esc(x.label) + '</strong><span>Buyers posted ' + esc(x.d.posted) + " requests in the past 12 months \u00b7 you were invited to " + count(x.invited) + "</span></li>";
    }).join("") + "</ul>";
    return frame("demand", "Demand for what you quote", ["Keywords from your own quotes. Requests from 3 or more buyers, past 12 months, shown as ranges. Ignores the period and filters."], list + link, { cls: "nx-demand-block" });
  }

  NX.blocks = { open: openNow, b0: b0, b1: b1, b2: b2, b3: b3, b4: b4, lost: lost, b8: b8, repeats: repeats, usual: usual, b10: b10, b12: b12, lock: lock, start: start, opps: opps, entityCard: entityCard, partCard: partCard };
  NX.labels = { DIM_LABEL: DIM_LABEL, RESULT: RESULT, TOPIC: TOPIC, CHIP: CHIP };
  NX.labelText = labelText;
  NX.comparisonText = comparisonText;
})();
