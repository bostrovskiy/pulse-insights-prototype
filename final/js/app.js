/* Insights version 3: addresses, filters, the requests panel, the plans dialog and the pages outside Insights. */
(function () {
  "use strict";
  var NX = window.NX;
  var M = window.PROTO_MODEL;
  var I = window.PROTO_INSIGHTS;
  var U = window.PROTO_UI;
  var D = M.D;
  var L = window.INSIGHTS_LAYOUT;
  var B = NX.blocks;
  var esc = U.esc; var attr = U.attr; var count = U.count; var usd = U.usd;

  var QS = window.location.search;
  // Plans: trial (the default here: the Pro trial runs to January 10), pro, free; free&after=trial is the first Free visit after it.
  var PLAN = /(^|[?&])plan=free(&|$)/.test(QS) ? "free" : /(^|[?&])plan=pro(&|$)/.test(QS) ? "pro" : "trial";
  NX.afterTrial = PLAN === "free" && /(^|[?&])after=trial(&|$)/.test(QS);
  // Free always shows the first "Worth a look" card in full.
  var FINDING_OPEN = PLAN === "free";
  // Admin switches (?admin=1 only); every one is off on the supplier's page.
  var FLAG = window.PROTO_FLAG;
  // A trial login whose Fairmarkit history is still being prepared: only what Pulse's own tables hold.
  var LOADING = PLAN === "trial" && /(^|[?&])history=loading(&|$)/.test(QS);
  NX.loading = LOADING;
  var KEEP = ["p", "from", "to", "buyer", "mfr", "cat", "by", "m"];
  var ORDER = ["p", "from", "to", "buyer", "mfr", "cat", "by", "fold", "m", "label", "ls", "n", "nb", "nr", "nm", "soon", "known", "q", "hl", "at", "list", "lin"];
  var DIMS = { buyer: true, manufacturer: true, category: true, part: true };
  var LOCKED = { b4: true, lost: true, b8: true, repeats: true, usual: true, b10: true };

  var S = { popover: null, plans: null, sorts: {}, listSort: null, declined: {}, toast: null };
  var R = null;
  var root = document.getElementById("proto-root");
  var layer = document.getElementById("proto-layer");

  // ── Addresses ──────────────────────────────────────────────────────────────────────────────
  function sectionById(id) { return L.sections.find(function (s) { return s.id === id; }); }
  // ── The address bar shows only a fixed word (#/results, #/lost, #/pricing, #/go/invitations, #/go/opportunities).
  // Cards, lists, filters and the period live in history.state.route, so Back and Forward work and nothing about
  // parts, buyers or filters reaches the URL that analytics records. A reload returns to the section.
  function cleanOf(route) {
    var segs = String(route).replace(/^#/, "").split("?")[0].split("/").filter(Boolean);
    if (segs[0] === "go") { return "#/go/" + (["opportunities", "inbox"].indexOf(segs[1]) >= 0 ? segs[1] : "invitations"); }
    return "#/" + (sectionById(segs[0]) ? segs[0] : L.sections[0].id);
  }
  function stripped(route) {
    var h = String(route).replace(/^#/, "");
    var qi = h.indexOf("?");
    var params = new URLSearchParams(qi >= 0 ? h.slice(qi + 1) : "");
    params.delete("list"); params.delete("lin"); params.delete("at"); params.delete("hl");
    var qs = params.toString();
    return cleanOf(route) + (qs ? "?" + qs : "");
  }
  var FIRST = true;
  function currentRoute() {
    var h = window.location.hash || "";
    var st = history.state;
    if (h && h !== cleanOf(h)) { return h; } // a full route typed into the address (prototype checks); cleaned on render
    if (st && st.route && cleanOf(st.route) === h) { return FIRST ? stripped(st.route) : st.route; }
    return h || "#/" + L.sections[0].id;
  }
  NX.route = function () { return build(R); };
  function fixLinks(box) {
    Array.prototype.forEach.call(box.querySelectorAll('a[href^="#"]'), function (a) {
      if (a.hasAttribute("data-route")) { return; }
      var route = a.getAttribute("href");
      a.setAttribute("data-route", route);
      a.setAttribute("href", cleanOf(route));
    });
  }
  function parse() {
    var h = currentRoute().replace(/^#/, "");
    var qi = h.indexOf("?");
    var path = qi >= 0 ? h.slice(0, qi) : h;
    var qs = qi >= 0 ? h.slice(qi + 1) : "";
    var segs = path.split("/").filter(Boolean).map(function (s) { try { return decodeURIComponent(s); } catch (e) { return s; } });
    var params = {};
    new URLSearchParams(qs).forEach(function (v, k) { params[k] = v; });
    if (segs[0] === "go") { return { out: segs[1] || "open", params: params, section: null, card: null }; }
    var section = sectionById(segs[0]) ? segs[0] : L.sections[0].id;
    var card = null;
    if (segs[1] && segs[2] && DIMS[segs[1]] && I.exists(segs[1], segs[2])) { card = { dim: segs[1], key: segs[2] }; }
    return { out: null, section: section, card: card, params: params };
  }
  function build(r) {
    var path = r.out ? "/go/" + r.out : "/" + r.section + (r.card ? "/" + r.card.dim + "/" + encodeURIComponent(r.card.key) : "");
    var p = r.params || {};
    var qs = ORDER.filter(function (k) { return p[k] !== undefined && p[k] !== null && p[k] !== ""; }).map(function (k) { return k + "=" + encodeURIComponent(p[k]); }).join("&");
    return "#" + path + (qs ? "?" + qs : "");
  }
  function kept(extra) {
    var p = {};
    KEEP.forEach(function (k) { if (R.params[k]) { p[k] = R.params[k]; } });
    Object.keys(extra || {}).forEach(function (k) { p[k] = extra[k]; });
    return p;
  }

  // Helpers the blocks use.
  NX.listHref = function (spec, lin) {
    var p = Object.assign({}, R.params);
    delete p.at; delete p.hl;
    p.list = spec;
    if (lin) { p.lin = lin; } else { delete p.lin; }
    return build({ out: R.out, section: R.section, card: R.card, params: p });
  };
  NX.cardHref = function (dim, key) { return build({ section: R.section || L.sections[0].id, card: { dim: dim, key: key }, params: kept() }); };
  function sectionOf(block) {
    var s = L.sections.find(function (x) { return x.blocks.some(function (b) { return b === block || b.split(":")[0] === block; }); });
    return s ? s.id : L.sections[0].id;
  }
  NX.blockHref = function (block, extra) { return build({ section: sectionOf(block), card: null, params: kept(extra) }); };
  NX.lostHref = function (extra) { return build({ section: sectionOf("lost"), card: null, params: kept(extra) }); };
  NX.breakdownHref = function (dim) {
    var direct = L.sections.find(function (x) { return x.blocks.some(function (b) { return b.split("+")[0] === "b4:" + dim; }); });
    if (direct) { return build({ section: direct.id, card: null, params: kept({ at: "b4" }) }); }
    return build({ section: sectionOf("b4"), card: null, params: kept({ by: dim === "buyer" ? null : dim, at: "b4" }) });
  };
  NX.outHref = function (kind, params) { return build({ out: kind, params: params || {} }); };
  NX.sortOf = function (table, fallback) { return S.sorts[table] || fallback || { key: "quoted", dir: "desc" }; };
  NX.hasFilters = function () { return !!(R.params.buyer || R.params.mfr || R.params.cat); };

  // ── Period and filters from the address ────────────────────────────────────────────────────
  function periodChoice() {
    var p = R.params;
    if (p.from && p.to && /^\d{4}-\d{2}-\d{2}$/.test(p.from) && /^\d{4}-\d{2}-\d{2}$/.test(p.to)) { return { kind: "custom", from: p.from, to: p.to }; }
    return { kind: M.PERIOD_NAME[p.p] ? p.p : M.DEFAULT_PERIOD };
  }
  function win() { return M.resolvePeriod(periodChoice()); }
  function periodLabel() {
    var c = periodChoice();
    var w = win();
    return c.kind === "custom" ? U.rangeText(w) : M.PERIOD_NAME[c.kind] + " \u00b7 " + U.rangeText(w);
  }
  function periodHtml() {
    var c = periodChoice();
    var w = win();
    if (c.kind === "custom") { return esc(U.rangeText(w)); }
    return '<span class="nx-period-name">' + esc(M.PERIOD_NAME[c.kind]) + '</span><span class="nx-period-range"> \u00b7 ' + esc(U.rangeText(w)) + "</span>";
  }
  function periodText() {
    var c = periodChoice();
    return c.kind === "custom" ? U.rangeText(win()) : M.PERIOD_NAME[c.kind].toLowerCase();
  }
  function filters() {
    var p = R.params;
    var ok = function (dim, k) { return k && I.exists(dim, k) ? k : null; };
    return { buyer: D.buyers.length >= 2 ? ok("buyer", p.buyer) : null, mfr: FLAG("search") ? ok("manufacturer", p.mfr) : null, cat: FLAG("search") ? ok("category", p.cat) : null, loc: null };
  }
  var FILTER_DIM = { buyer: "buyer", mfr: "manufacturer", cat: "category" };
  var FILTER_LABEL = { buyer: "Buyer", mfr: "Manufacturer", cat: "Category" };
  function filterText(f, keys) {
    var bits = (keys || ["buyer", "mfr", "cat"]).filter(function (k) { return f[k]; }).map(function (k) { return FILTER_LABEL[k] + ": " + I.name(FILTER_DIM[k], f[k]); });
    return bits.length ? bits.join(" \u00b7 ") : "No filters";
  }

  // ── Context for blocks ─────────────────────────────────────────────────────────────────────
  function makeCtx() {
    var f = filters();
    var w = win();
    var sc = R.card && R.card.dim !== "part" ? I.cardScope(f, w, R.card.dim, R.card.key) : I.scope(f, w);
    var openCard = FINDING_OPEN ? NX.openCard(I.worth(I.scope(f, w)).top) : null;
    NX.openSpec = openCard ? openCard.spec || null : null;
    NX.markOpenParts(openCard);
    NX.ctx = { f: f, w: w, sc: sc, plan: PLAN, loading: LOADING, findingOpen: FINDING_OPEN, params: R.params, section: R.section, card: R.card, periodText: periodText() };
  }

  // ── Header, tabs, filter bar ───────────────────────────────────────────────────────────────
  function header() {
    var plan = PLAN === "pro" ? '<div class="rc-insights-header-plan"><span class="rc-tag rc-insights-pro-pill">Pro</span></div>'
      : PLAN === "free" ? '<div class="rc-insights-header-plan"><span class="rc-insights-plan-word">Free plan</span><button type="button" class="rc-btn-primary" data-act="plans">Get Pro</button></div>' : "";
    var trial = PLAN === "trial" ? '<p class="nx-trial-line">Pro trial \u00b7 ends ' + esc(NX.trialEnd) + " \u00b7 then $19 a month for 3 months \u00b7 Results stay free \u00b7 " + '<button type="button" class="rc-adv-link-button nx-trial-plans" data-act="plans">See plans</button></p>' : "";
    return '<header class="rc-insights-header"><div class="rc-insights-header-copy"><h1 class="rc-insights-title">Insights</h1>' + trial + "</div>" + plan + "</header>";
  }
  function tabs() {
    return '<nav class="rc-insights-tabs nx-tabs" aria-label="Insights sections">' + L.sections.map(function (s) {
      var on = R.section === s.id;
      return '<a class="rc-insights-tab' + (on ? " is-active" : "") + '" href="' + attr(build({ section: s.id, card: null, params: kept() })) + '"' + (on ? ' aria-current="page"' : "") + ">" + esc(s.label) + "</a>";
    }).join("") + "</nav>";
  }
  function toolbar() {
    var f = filters();
    var n = ["buyer", "mfr", "cat"].filter(function (k) { return f[k]; }).length;
    var chips = ["buyer", "mfr", "cat"].filter(function (k) { return f[k]; }).map(function (k) {
      var text = FILTER_LABEL[k] + ": " + I.name(FILTER_DIM[k], f[k]);
      return '<button type="button" class="rc-adv-filter-chip nx-chip" data-act="drop-filter" data-key="' + k + '" aria-label="' + attr("Remove filter " + text) + '"><span>' + esc(text) + "</span>" + U.ICON.x + "</button>";
    }).join("");
    return '<div class="nx-toolbar"><div class="nx-toolbar-row"><button type="button" class="rc-adv-filter-trigger is-period" aria-haspopup="dialog" aria-expanded="' + !!(S.popover && S.popover.kind === "period") + '" data-act="period"><span class="rc-adv-sr-only">Period: </span><span class="rc-adv-filter-trigger-value">' + periodHtml() + "</span>" + U.ICON.chevron + "</button>" +
      // release 1 filters by Buyer only, so with one buyer there is nothing to filter
      (!FLAG("search") && D.buyers.length < 2 ? "" : '<button type="button" class="rc-adv-filter-trigger nx-filter-trigger" aria-haspopup="dialog" aria-expanded="' + !!(S.popover && S.popover.kind === "filters") + '" data-act="filters"><span class="rc-adv-filter-trigger-value">Filter' + (n ? ' <span class="nx-filter-count">' + n + '</span><span class="rc-adv-sr-only"> active</span>' : "") + "</span>" + U.ICON.chevron + "</button>") +
      "</div>" +
      (n ? '<div class="nx-chips" aria-label="Active filters" role="group">' + chips + '<button type="button" class="rc-adv-link-button nx-clear" data-act="clear-filters">Clear all</button></div>' : "") + "</div>";
  }

  // ── Screens ────────────────────────────────────────────────────────────────────────────────
  function blockHtml(id) {
    var parts = id.split("+");
    var head = parts[0].split(":");
    var name = head[0];
    switch (name) {
      case "b4": return B.b4(R.params.by || "category");
      default: return B[name] ? B[name]() : "";
    }
  }
  /** Trial whose Fairmarkit history is still loading: what Pulse's own tables hold now, and one line on what comes. */
  var LOADING_LINE = { results: "Your Fairmarkit history is loading. Results by category and part prices appear when it's ready.",
    lost: "Your Fairmarkit history is loading. Your lost quotes appear when it's ready.", pricing: "Your Fairmarkit history is loading. Your part prices appear when it's ready." };
  function loadingScreen(s) {
    var html = '<h2 class="rc-adv-sr-only" tabindex="-1" data-screen-heading="">' + esc(s.label) + "</h2>" + '<p class="nx-section-note nx-loading" id="history-loading" role="status">' + esc(LOADING_LINE[s.id]) + "</p>";
    if (s.id === "results") { html += B.b1() + B.b2() + B.open() + B.opps(); }
    return html;
  }
  function sectionScreen() {
    var s = sectionById(R.section);
    if (LOADING) { return loadingScreen(s); }
    var html = '<h2 class="rc-adv-sr-only" tabindex="-1" data-screen-heading="">' + esc(s.label) + "</h2>";
    var lockShown = false;
    var ids = s.blocks.slice();
    // the short page (fewer than 5 closed quotes ever): "Open now" is the main block, right under the headline
    if (I.starter() && ids.indexOf("open") >= 0) { ids.splice(ids.indexOf("open"), 1); ids.splice(ids.indexOf("b1") + 1, 0, "open"); }
    ids.forEach(function (id) {
      var base = id.split(/[:+]/)[0];
      if (PLAN === "free" && LOCKED[base]) {
        // one lock card per section, counted from the supplier's own data; with nothing to count, the plain block shows
        var lk = lockShown === false ? B.lock(s.lock) : lockShown;
        if (lockShown === false) { lockShown = lk; html += lk; }
        if (lk) { return; }
      }
      html += blockHtml(id);
    });
    return html;
  }
  function cardScreen() {
    var s = sectionById(R.section);
    var back = '<p class="nx-back"><a class="rc-adv-ex-link is-small" href="' + attr(build({ section: s.id, card: null, params: kept() })) + '"><span aria-hidden="true">\u2190</span>&nbsp;' + esc(s.label) + "</a></p>";
    if (PLAN === "free" && !(R.card.dim === "part" && NX.openParts && NX.openParts[R.card.key])) {
      return back + '<div class="nx-card-head"><p class="nx-card-kind">' + NX.labels.DIM_LABEL[R.card.dim] + '</p><h2 class="nx-card-title" tabindex="-1" data-screen-heading="">' + esc(I.name(R.card.dim, R.card.key)) + "</h2></div>" + (B.lock(R.card.dim === "part" ? "pricing" : "results") || '<p class="nx-quiet">No quotes here in this period.</p>');
    }
    return back + (R.card.dim === "part" ? B.partCard(R.card.key) : B.entityCard(R.card.dim, R.card.key));
  }

  // ── Pages outside Insights ─────────────────────────────────────────────────────────────────
  function outScreen() {
    var p = R.params;
    var cat = p.cat && I.exists("category", p.cat) ? p.cat : null;
    var back = R.out === "inbox" ? '<p class="nx-back"><a class="rc-adv-ex-link is-small" href="' + attr(build({ section: L.sections[0].id, card: null, params: {} })) + '">Insights</a></p>'
      : '<p class="nx-back"><button type="button" class="rc-adv-ex-link is-small" data-act="out-back"><span aria-hidden="true">\u2190</span>&nbsp;Back to Insights</button></p>';
    var html;
    if (R.out === "opportunities") {
      html = '<h1 class="rc-insights-title" tabindex="-1" data-screen-heading="">Opportunities</h1><p class="nx-intro">Requests buyers are posting on Fairmarkit that match your keywords.</p>' +
        '<p class="nx-section-note">This is the Opportunities page in Pulse. The prototype stops here.</p>';
    } else {
      var soon = p.soon === "1";
      var knownMode = p.known === "1";
      var f0 = filters();
      var knownList = FLAG("known") ? I.knownInvites(f0) : [];
      var knownBy = {};
      knownList.forEach(function (x) { knownBy[x.r.id] = x; });
      var rows = knownMode ? knownList.map(function (x) { return x.r; }) : soon ? I.openSoon(f0).filter(function (r) { return !knownBy[r.id]; }) : I.openInvitations(f0, false).slice();
      var inbox = R.out === "inbox";
      var title = inbox ? "Inbox" : knownMode ? "Invitations for parts you've quoted before" : soon ? "Invitations closing in the next 3 days" : "Open invitations";
      var intro = (knownMode ? "Check your last price before you quote. Not-won parts come first." : soon ? "Quote or decline them before they close." : "Invitations you haven't answered yet. Decline the ones you won't quote, so buyers know.") + (filterText(f0) !== "No filters" ? " " + filterText(f0) + "." : "");
      var table = rows.length ? '<div class="rc-adv-ex"><div class="rc-adv-ex-table-wrap nx-table-wrap"><table class="rc-adv-ex-table is-wide nx-table nx-sticky"><thead><tr><th scope="col">Request</th><th scope="col">Buyer</th><th scope="col">Ship to</th><th scope="col">Invited</th><th scope="col">Closes</th><th scope="col">' + (knownMode ? "Part you've quoted before" : "Items and quantity") + '</th><th scope="col"><span class="rc-adv-sr-only">Actions</span></th></tr></thead><tbody>' +
        rows.map(function (r) {
          var dec = !!S.declined[r.id];
          return '<tr><th scope="row">' + esc(r.buyer_rfq) + '<span class="nx-cell-sub">' + esc(r.title) + "</span></th><td>" + esc(I.name("buyer", r.buyer)) + "</td><td>" + esc(I.name("location", r.ship_to)) + "</td><td>" + U.date(r.invited) + "</td><td>" + U.date(r.closes) + "</td><td>" +
            (knownMode ? knownBy[r.id].known.map(function (k) { var i = I.info(k.key); var ln = r.lines.find(function (l) { return l.part === k.key; }); return '<span class="nx-known"><a class="rc-adv-ex-link is-strong" href="' + attr(build({ section: "pricing", card: { dim: "part", key: k.key }, params: {} })) + '">' + esc(i.part_number) + "</a> " + esc(i.item) + " \u00b7 " + count(ln.qty) + " " + esc(i.uom || "EA") + '<span class="nx-cell-sub">Last quoted ' + U.unit(k.last.price) + " on " + U.date(k.last.v.day) + " \u00b7 " + esc(NX.labels.RESULT[k.last.result]) + "</span></span>"; }).join("")
              : '<span class="nx-known nx-delivery">' + esc(NX.deliveryText(r).replace(/^./, function (ch) { return ch.toUpperCase(); })) + "</span>" + r.lines.map(function (l) {
                var i = I.info(I.keyOf(l));
                // release 2: a part quoted before shows its last price and result
                var last = FLAG("known") && l.part ? I.lastQuoteBefore(l.part, r.invited) : null;
                return '<span class="nx-known">' + esc(I.partLabel(I.keyOf(l))) + (i.part_number ? " " + esc(i.item) : "") + " \u00b7 " + count(l.qty) + " " + esc(i.uom || "EA") + (last ? '<span class="nx-cell-sub">Last quoted ' + U.unit(last.price) + " on " + U.date(last.v.day) + " \u00b7 " + esc(NX.labels.RESULT[last.result]) + "</span>" : "") + "</span>";
              }).join("")) + "</td>" +
            '<td class="nx-actions-cell"><button type="button" class="rc-adv-button" data-act="quote-inv" data-value="' + r.id + '"' + (dec ? " disabled" : "") + '>Quote</button><button type="button" class="rc-adv-button" data-act="decline" data-value="' + r.id + '" aria-pressed="' + dec + '">' + (dec ? "Declined \u00b7 Undo" : "Decline") + "</button></td></tr>";
        }).join("") + "</tbody></table></div></div>"
        : '<p class="nx-quiet">No open invitations right now.</p>';
      // Inbox (stub): for trial users, one slim line with the first "Worth a look" card and a link into Insights
      var fc = inbox && PLAN === "trial" ? NX.firstCard() : null;
      var slim = fc ? '<p class="nx-inbox-insight" id="inbox-insight"><strong>Insights:</strong> ' + esc(fc.title) + '. <a class="rc-adv-ex-link" href="' + attr(build({ section: "results", card: null, params: { at: "card-" + fc.kind } })) + '">See in Insights</a></p>' : "";
      html = '<h1 class="rc-insights-title" tabindex="-1" data-screen-heading="">' + esc(title) + "</h1>" + slim + (inbox ? "" : '<p class="nx-intro">' + esc(intro) + "</p>") + table;
    }
    return '<div class="rc-insights nx-page nx-out' + (R.out === "inbox" ? " nx-inbox" : "") + '">' + back + html + "</div>";
  }

  // ── Requests panel ─────────────────────────────────────────────────────────────────────────
  function listTitle(spec, lin) {
    var p = spec.split("~");
    var base; var who = null; var what = null;
    switch (p[0]) {
      case "q": base = "Quoted requests"; break;
      case "w": base = "Won quotes"; break;
      case "l": base = !FLAG("lost") ? "Quotes not won" : "Lost quotes"; break;
      case "c": base = "Closed quotes"; break;
      case "p": base = "Waiting for a decision"; break;
      case "inv": base = "Invitations"; break;
      case "na": base = "Invitations closed without an answer"; break;
      case "dec": base = "Declined"; what = I.reasonText(p[1]); break;
      case "nd": base = "Quotes with no decision"; what = "closed more than 45 days ago"; break;
      case "wt": base = "Requests still waiting for a decision"; what = "closed 8 to 21 days ago"; break;
      case "pa": base = "Lost quotes"; what = "a part more than 3% above your usual price"; break;
      case "lu": base = "Lost quotes"; what = "items not priced"; break;
      case "late": base = "Closed quotes"; what = "promised later than requested"; break;
      case "wk": base = "Quotes sent in the week of " + U.date(p[1]); break;
      case "mo": base = "Quotes sent in " + U.MONTHS_LONG[Number(p[1].slice(5, 7)) - 1] + " " + p[1].slice(0, 4); break;
      case "e": base = p[1] === "part" ? ({ q: "Your quotes for ", w: "Your won quotes for ", c: "Your closed quotes for ", l: "Your lost quotes for " }[p[3]] || "Your quotes for ") + I.partLabel(p[2]) : ({ q: "Quoted requests", c: "Closed quotes", w: "Won quotes", l: "Lost quotes" }[p[3]] || "Quotes"); who = p[1] === "part" ? null : I.name(p[1], p[2]); break;
      case "pt": base = "Your quotes for " + I.partLabel(p[1]); break;
      case "la": base = "Your quotes for " + I.partLabel(p[1]); what = "more than 3% above your usual price"; break;
      default: base = "Requests";
    }
    var cardName = null;
    if (lin) { var lp = lin.split("~"); if (DIMS[lp[0]] && I.exists(lp[0], lp[1])) { cardName = I.name(lp[0], lp[1]); } }
    return [base, cardName, who, what].filter(Boolean).join(" \u00b7 ");
  }
  function listSub(spec) {
    var f = filters();
    var k = spec.split("~")[0];
    if (k === "pt" || k === "la") { return "All dates \u00b7 filters don't apply"; }
    if (k === "wt") { return "Any period \u00b7 " + filterText(f); }
    return M.PERIOD_NAME[periodChoice().kind] && periodChoice().kind !== "custom" ? M.PERIOD_NAME[periodChoice().kind] + " \u00b7 " + U.rangeText(win()) + " \u00b7 " + filterText(f) : U.rangeText(win()) + " \u00b7 " + filterText(f);
  }
  function bidOf(r) {
    if (!r.quote) { return null; }
    return r.quote.lines.reduce(function (s, l) {
      if (l.price === null) { return s; }
      var k = I.keyOf(l);
      var req = r.lines.find(function (x) { return I.keyOf(x) === k; });
      return s + l.price * (req ? req.qty : 0);
    }, 0);
  }
  function resultOf(r) {
    if (r.status === "quoted" && r.quote) {
      var f = M.facts(r);
      if (f.decision === "won") { return f.partial ? "Partly won" : "Won"; }
      return f.decision === "lost" ? "Not won" : f.decision === "no_decision" ? "No decision" : "Waiting for a decision";
    }
    return NX.labels.RESULT[r.status] || r.status;
  }
  /** What a list shows. A list opened from a part shows that part's line; invitations show when they close; the rest are whole quotes. */
  function listKind(spec) {
    var p = String(spec).split("~");
    if (p[0] === "pt" || p[0] === "la") { return { kind: "part", key: p.slice(1).join("~") }; }
    if (p[0] === "e" && p[1] === "part") { return { kind: "part", key: p[2] }; }
    if (p[0] === "inv" || p[0] === "na" || p[0] === "dec") { return { kind: "inv" }; }
    return { kind: "quote", noResult: p[0] === "l" };
  }
  var COLS = {
    quote: [["request", "Request", false], ["sent", "Sent", false], ["buyer", "Buyer", false], ["total", "Quote total", true], ["result", "Result", false]],
    part: [["sent", "Sent", false], ["request", "Request", false], ["buyer", "Buyer", false], ["qty", "Quantity", true], ["price", "Unit price", true], ["result", "Result", false]],
    inv: [["request", "Request", false], ["buyer", "Buyer", false], ["invited", "Invited", false], ["closing", "Closing date", false], ["result", "Status", false]],
  };
  var DEFAULT_SORT = { quote: { key: "sent", dir: "desc" }, part: { key: "sent", dir: "desc" }, inv: { key: "closing", dir: "desc" } };
  var NOT_SENT = "9999";
  function panelHtml() {
    var spec = R.params.list;
    if (!spec || R.out) { return ""; }
    var lin = R.params.lin || null;
    if (!NX.listAllowed(spec, PLAN)) {
      return '<div class="nx-scrim" aria-hidden="true" data-act="list-close"></div><div role="dialog" aria-modal="true" aria-labelledby="nx-panel-title" class="nx-panel rc-tokens rc-theme-light"><div class="nx-panel-head"><div><h2 id="nx-panel-title" class="nx-panel-title" tabindex="-1">' + esc(listTitle(spec, lin)) + '</h2><p class="nx-panel-sub">' + esc(NX.priceLine()) + '</p></div><button type="button" class="rc-adv-button" data-act="list-close">Close</button></div><div class="nx-panel-body"><p class="nx-intro">This list is part of Pro. Your results stay free.</p><p><button type="button" class="rc-adv-button" data-act="plans">See Pro plans</button></p></div></div>';
    }
    var lk = listKind(spec);
    var list = I.resolveList(spec, filters(), win(), lin);
    var cols = COLS[lk.kind].filter(function (c) { return !(lk.noResult && c[0] === "result"); });
    var sort = S.listSort && cols.some(function (c) { return c[0] === S.listSort.key; }) ? S.listSort : DEFAULT_SORT[lk.kind];
    var items; var get;
    if (lk.kind === "part") {
      // one row per quote of the part: that line's quantity, unit price and result, never the quote total
      var byReq = {};
      I.partStats(lk.key).rows.forEach(function (x) { byReq[x.v.r.id] = x; });
      items = list.map(function (r) { return byReq[r.id]; }).filter(Boolean);
      get = { sent: function (x) { return x.v.day; }, request: function (x) { return x.v.r.buyer_rfq; }, buyer: function (x) { return I.name("buyer", x.v.r.buyer); }, qty: function (x) { return x.qty; }, price: function (x) { return x.price; }, result: function (x) { return NX.labels.RESULT[x.result]; } };
    } else {
      items = list;
      get = { request: function (r) { return r.buyer_rfq; }, sent: function (r) { return r.quote ? r.quote.submitted.slice(0, 10) : NOT_SENT; }, buyer: function (r) { return I.name("buyer", r.buyer); },
        total: function (r) { return bidOf(r); }, result: function (r) { return resultOf(r); }, invited: function (r) { return r.invited; }, closing: function (r) { return r.closes; } };
    }
    var rows = U.sortRows(items, sort, get);
    var head = "<tr>" + cols.map(function (c) { return U.sortHeader("panel", c[0], c[1], c[2], sort); }).join("") + "</tr>";
    var reqCell = function (r, toggle) { return '<th scope="row">' + (toggle ? NX.rowToggle(r, "p") : '<span class="nx-req-id">' + esc(r.buyer_rfq) + "</span>") + '<span class="nx-cell-sub">' + esc(r.title) + "</span></th>"; };
    var body;
    if (!rows.length) {
      body = '<tr><td colspan="' + cols.length + '">No requests here.</td></tr>';
    } else if (lk.kind === "part") {
      var uom = I.info(lk.key).uom || "EA";
      body = rows.map(function (x) {
        return '<tr data-part-row=""><td>' + U.date(x.v.day) + "</td>" + reqCell(x.v.r, false) + "<td>" + esc(I.name("buyer", x.v.r.buyer)) + '</td><td class="is-numeric">' + count(x.qty) + " " + esc(uom) +
          '</td><td class="is-numeric" data-unit="">' + (x.price === null ? '<span class="nx-muted">Not priced</span>' : U.unit(x.price)) + "</td><td>" + esc(NX.labels.RESULT[x.result]) + "</td></tr>";
      }).join("");
    } else if (lk.kind === "inv") {
      body = rows.map(function (r) {
        return "<tr>" + reqCell(r, true) + "<td>" + esc(I.name("buyer", r.buyer)) + "</td><td>" + U.date(r.invited) + "</td><td>" + U.date(r.closes) + "</td><td>" + esc(resultOf(r)) + "</td></tr>" + NX.detailRow(r, "p", cols.length);
      }).join("");
    } else {
      body = rows.map(function (r) {
        var total = bidOf(r);
        var f = r.quote && r.status === "quoted" ? M.facts(r) : null;
        // a partly won quote: what was awarded, out of the whole quote
        var totalCell = total === null ? U.NO_VALUE : f && f.partial ? "Awarded " + usd(f.value) + " of " + usd(total) : usd(total);
        return "<tr>" + reqCell(r, true) + "<td>" + (r.quote ? U.date(r.quote.submitted.slice(0, 10)) : U.NO_VALUE) + "</td><td>" + esc(I.name("buyer", r.buyer)) + '</td><td class="is-numeric">' + totalCell + "</td>" + (lk.noResult ? "" : "<td>" + esc(resultOf(r)) + "</td>") + "</tr>" + NX.detailRow(r, "p", cols.length);
      }).join("");
    }
    var n = rows.length;
    var noun = lk.kind === "part" ? (n === 1 ? " quote" : " quotes") : n === 1 ? " request" : " requests";
    return '<div class="nx-scrim" aria-hidden="true" data-act="list-close"></div>' +
      '<div role="dialog" aria-modal="true" aria-labelledby="nx-panel-title" class="nx-panel rc-tokens rc-theme-light" data-list-kind="' + lk.kind + '"><div class="nx-panel-head"><div><h2 id="nx-panel-title" class="nx-panel-title" tabindex="-1">' + esc(listTitle(spec, lin)) + '</h2><p class="nx-panel-sub">' + esc(listSub(spec)) + " \u00b7 " + count(n) + noun + '</p></div><button type="button" class="rc-adv-button" data-act="list-close">Close</button></div>' +
      '<div class="nx-panel-body"><div class="rc-adv-ex"><div class="rc-adv-ex-table-wrap nx-table-wrap"><table class="rc-adv-ex-table is-wide nx-table nx-sticky"><thead>' + head + "</thead><tbody>" + body + "</tbody></table></div></div></div></div>";
  }

  // ── Plans dialog ───────────────────────────────────────────────────────────────────────────
  function plansHtml() {
    var p = S.plans;
    if (!p) { return ""; }
    var row = function (key, label, price, tag) {
      var on = p.choice === key;
      return '<label class="rc-adv-plans-row is-choice' + (on ? " is-chosen" : "") + '"><input class="rc-insights-option-input" type="radio" value="' + key + '" name="nx-plans-period"' + (on ? " checked" : "") + ' data-plan-choice="' + key + '"><span class="rc-adv-plans-label">' + label + (tag ? '<span class="rc-adv-plans-save">' + tag + "</span>" : "") + '</span><span class="rc-adv-plans-price">' + price + "</span></label>";
    };
    return '<div data-state="open" class="nx-scrim" aria-hidden="true" data-act="plans-close"></div>' +
      '<div role="dialog" data-state="open" aria-modal="true" aria-labelledby="nx-plans-title" class="nx-dialog rc-tokens rc-theme-light rc-adv-plans">' +
      '<h2 id="nx-plans-title" class="rc-adv-plans-title" tabindex="-1">Upgrade to Pulse Pro</h2><p class="rc-adv-plans-sub">See where you win and where you lose.</p>' +
      '<ul class="rc-adv-plans-highlights"><li class="rc-adv-plans-highlight">Your results by category, manufacturer and part</li><li class="rc-adv-plans-highlight">Price history for parts you quote</li><li class="rc-adv-plans-highlight">What was different in the quotes you lost</li></ul>' +
      '<div class="rc-adv-plans-rows" role="radiogroup" aria-label="Choose a billing period">' + (NX.afterTrial || PLAN === "trial" ? row("monthly", "Monthly", "$19 / month for 3 months, then $49", null) + row("annual", "Annual", "$399 for the first year, then $499", "Save $100") : row("monthly", "Monthly", "$49 / month", null) + row("annual", "Annual", "$499 / year", "Save $89")) + "</div>" +
      (NX.afterTrial || PLAN === "trial" ? '<p class="rc-adv-plans-note">Trial prices until January 31.</p>' : "") +
      '<p class="rc-adv-plans-note">The Pro upgrade is only for your account, and teammates who want it too should upgrade on their own.</p>' +
      (p.error ? '<p class="rc-adv-plans-error" role="alert">Checkout couldn\'t be opened. Nothing has been charged \u2014 try again.</p>' : "") +
      '<div class="rc-adv-plans-foot"><button type="button" class="rc-adv-button" data-act="plans-close">Close</button><button type="button" class="rc-btn-primary rc-adv-primary" data-act="checkout">Continue to checkout</button></div></div>';
  }

  // ── Popovers: period and filters ───────────────────────────────────────────────────────────
  function popoverShell(cls, label, inner) {
    return '<div class="proto-popper" data-popper=""><div role="dialog" aria-label="' + attr(label) + '" class="bg-popover text-popover-foreground z-50 rounded-md border p-4 shadow-md rc-tokens rc-theme-light nx-popover ' + cls + '">' + inner + "</div></div>";
  }
  function filtersPopover() {
    var f = filters();
    var sel = function (k, label, options) {
      return '<label class="nx-select-field"><span class="nx-field-label">' + label + '</span><select class="nx-select" data-filter="' + k + '"><option value="">All</option>' +
        options.map(function (o) { return '<option value="' + attr(o[0]) + '"' + (f[k] === o[0] ? " selected" : "") + ">" + esc(o[1]) + "</option>"; }).join("") + "</select></label>";
    };
    return popoverShell("nx-filters-pop", "Filter", '<div class="nx-filters">' +
      (D.buyers.length >= 2 ? sel("buyer", "Buyer", D.buyers.map(function (b) { return [b.id, b.name]; }).sort(function (a, b) { return a[1].localeCompare(b[1]); })) : "") +
      (!FLAG("search") ? "" : sel("mfr", "Manufacturer", D.manufacturers.map(function (m) { return [m.id, m.name]; }).sort(function (a, b) { return a[1].localeCompare(b[1]); })) +
      sel("cat", "Category", D.categories.map(function (c) { return [c.id, c.name]; }))) +
      '</div><div class="rc-filter-popover-foot"><button type="button" class="rc-filter-cancel" data-act="clear-filters">Clear all</button><button type="button" class="rc-filter-apply" data-act="popover-close">Close</button></div>');
  }
  function prevMonth(m) { var y = Number(m.slice(0, 4)); var mo = Number(m.slice(5, 7)) - 1; if (mo < 1) { mo = 12; y -= 1; } return y + "-" + (mo < 10 ? "0" : "") + mo; }
  function nextMonth(m) { var y = Number(m.slice(0, 4)); var mo = Number(m.slice(5, 7)) + 1; if (mo > 12) { mo = 1; y += 1; } return y + "-" + (mo < 10 ? "0" : "") + mo; }
  function monthGrid(m, from, to) {
    var y = Number(m.slice(0, 4)); var mo = Number(m.slice(5, 7));
    var first = new Date(Date.UTC(y, mo - 1, 1));
    var days = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    var cells = [];
    for (var i = 0; i < first.getUTCDay(); i += 1) { cells.push('<td class="rdp-day rdp-hidden rdp-outside" role="gridcell"></td>'); }
    for (var d = 1; d <= days; d += 1) {
      var iso = m + "-" + (d < 10 ? "0" : "") + d;
      var cls = ["rdp-day"];
      var selected = from && to && iso >= from && iso <= to;
      if (selected) { cls.push("rdp-selected"); cls.push(iso === from ? "rdp-range_start" : iso === to ? "rdp-range_end" : "rdp-range_middle"); }
      else if (iso === from || iso === to) { cls.push("rdp-selected rdp-range_start"); }
      if (iso === M.SNAPSHOT) { cls.splice(1, 0, "rdp-today"); }
      var disabled = iso > M.SNAPSHOT;
      if (disabled) { cls.push("rdp-disabled"); }
      cells.push('<td class="' + cls.join(" ") + '" role="gridcell"' + (selected ? ' aria-selected="true"' : "") + '><button class="rdp-day_button" type="button" aria-label="' + attr(U.date(iso)) + '"' + (disabled ? " disabled" : ' data-act="cal-day" data-day="' + iso + '"') + ">" + d + "</button></td>");
    }
    while (cells.length % 7) { cells.push('<td class="rdp-day rdp-hidden rdp-outside" role="gridcell"></td>'); }
    var weeks = [];
    for (var k = 0; k < cells.length; k += 7) { weeks.push('<tr class="rdp-week">' + cells.slice(k, k + 7).join("") + "</tr>"); }
    var wd = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map(function (x) { return '<th class="rdp-weekday" scope="col">' + x + "</th>"; }).join("");
    return '<div class="rdp-month"><div class="rdp-month_caption"><span class="rdp-caption_label">' + U.MONTHS_LONG[mo - 1] + " " + y + '</span></div><table role="grid" class="rdp-month_grid"><thead aria-hidden="true"><tr class="rdp-weekdays">' + wd + '</tr></thead><tbody class="rdp-weeks">' + weeks.join("") + "</tbody></table></div>";
  }
  function periodPopover() {
    var p = S.popover;
    var w = win();
    var from = p.from === undefined ? w.from : p.from;
    var to = p.to === undefined ? w.to : p.to;
    var month = p.month || M.SNAPSHOT.slice(0, 7);
    var kind = periodChoice().kind;
    var presets = M.PRESETS.map(function (k) {
      var on = kind === k;
      return '<li><button type="button" class="rc-adv-period-preset' + (on ? " is-active" : "") + '" aria-pressed="' + on + '" data-act="preset" data-kind="' + k + '">' + M.PERIOD_NAME[k] + "</button></li>";
    }).join("");
    var cal = [prevMonth(month), month].map(function (m) { return monthGrid(m, from, to); }).join("");
    return popoverShell("rc-filter-popover rc-adv-period", "Choose a period", '<div class="rc-adv-period-body"><ul class="rc-adv-period-presets" aria-label="Suggested periods">' + presets + "</ul>" +
      '<div class="rc-adv-period-main"><div class="rc-adv-period-fields"><label class="rc-adv-period-field"><span class="rc-adv-period-field-label">Start</span><input class="rc-adv-period-input" max="' + M.SNAPSHOT + '" type="date" value="' + (from || "") + '" data-date="from"></label><label class="rc-adv-period-field"><span class="rc-adv-period-field-label">End</span><input class="rc-adv-period-input" max="' + M.SNAPSHOT + '" type="date" value="' + (to || "") + '" data-date="to"></label></div>' +
      '<div class="rdp-root rc-adv-calendar" lang="en-US"><div class="rdp-months"><nav class="rdp-nav" aria-label="Months"><button type="button" class="rdp-button_previous" aria-label="Previous month" data-act="cal-month" data-dir="-1">' + U.ICON.rdpLeft + '</button><button type="button" class="rdp-button_next" aria-label="Next month" data-act="cal-month" data-dir="1"' + (month >= M.SNAPSHOT.slice(0, 7) ? ' aria-disabled="true" disabled' : "") + ">" + U.ICON.rdpRight + "</button></nav>" + cal + "</div></div>" +
      "</div></div>" + '<div class="rc-filter-popover-foot"><button type="button" class="rc-filter-cancel" data-act="period-clear">Clear dates</button><div class="rc-filter-popover-foot-actions"><p class="rc-adv-period-problem" role="alert">' + esc(p.problem || "") + '</p><button type="button" class="rc-filter-apply" data-act="period-apply">Apply</button></div></div>');
  }
  function placePopover() {
    var pop = layer.querySelector("[data-popper]");
    if (!pop || !S.popover) { return; }
    var anchor = root.querySelector(S.popover.kind === "period" ? '[data-act="period"]' : '[data-act="filters"]');
    if (!anchor) { return; }
    var r = anchor.getBoundingClientRect();
    pop.style.position = "fixed";
    pop.style.zIndex = "300";
    pop.style.left = Math.max(8, Math.min(r.left, window.innerWidth - pop.offsetWidth - 8)) + "px";
    pop.style.top = (r.bottom + 6) + "px";
    pop.style.maxHeight = (window.innerHeight - r.bottom - 16) + "px";
    pop.style.overflow = "auto";
  }

  // ── Admin bar (?admin=1 only): who we view as, and one switch per stage. Not part of the supplier's page. ──
  var SUPPLIER = { tiny: "Birchline Safety Supply", small: "Corvid Fasteners", medium: "Halden Industrial", regular: "Marlow Industrial Supply", "regular-known": "Marlow Industrial Supply", big: "Stratton MRO", large: "Granite Ridge Distribution" };
  var SWITCHES = [
    ["lost", "Lost quotes", "stage 2"], ["known", "Known parts and waiting requests", "stage 2"], ["search", "Part search and decline reasons", "stage 2"],
    ["demand", "Demand for what you quote", ""],
  ];
  function adminBar() {
    var box = document.getElementById("proto-admin");
    if (!box || !window.PROTO_ADMIN) { return; }
    box.className = "nx-admin";
    box.setAttribute("role", "region");
    box.setAttribute("aria-label", "Admin");
    box.innerHTML = '<p class="nx-admin-who"><strong>Viewing as ' + esc(SUPPLIER[D.meta.profile] || "this supplier") + "</strong> \u00b7 admin</p>" +
      '<div class="nx-admin-switches" role="group" aria-label="Insights stages">' + SWITCHES.map(function (x) {
        return '<label class="nx-admin-switch"><input type="checkbox" data-flag="' + x[0] + '"' + (FLAG(x[0]) ? " checked" : "") + "><span>" + esc(x[1]) + (x[2] ? ' <span class="nx-admin-note">(' + esc(x[2]) + ")</span>" : "") + "</span></label>";
      }).join("") + "</div>";
  }
  /** A switch keeps its state in history.state (never the URL) and reloads, so each stage starts from a clean page. */
  function setFlag(key, on) {
    var flags = Object.assign({}, window.PROTO_FLAGS);
    flags[key] = on;
    history.replaceState(Object.assign({}, history.state || {}, { flags: flags }), "", window.location.href);
    window.location.reload();
  }

  // ── Render ─────────────────────────────────────────────────────────────────────────────────
  function focusKey(el) {
    if (!el || el === document.body || !el.getAttribute) { return null; }
    if (el.id) { return "#" + CSS.escape(el.id); }
    var bits = [];
    ["data-act", "data-value", "data-group", "data-table", "data-key", "data-search", "data-filter", "data-kind", "data-list", "data-day"].forEach(function (a) {
      var v = el.getAttribute(a);
      if (v !== null) { bits.push("[" + a + '="' + CSS.escape(v) + '"]'); }
    });
    if (!bits.length && el.tagName === "A" && el.getAttribute("data-route")) { bits.push('a[data-route="' + CSS.escape(el.getAttribute("data-route")) + '"]'); }
    return bits.length ? bits.join("") : null;
  }
  var renderedHash = null;
  function render() {
    R = parse();
    FIRST = false;
    var route = build(R);
    if (window.location.hash !== cleanOf(route) || !history.state || history.state.route !== route) {
      history.replaceState(Object.assign({}, history.state || {}, { route: route }), "", cleanOf(route));
    }
    renderedHash = window.location.hash;
    var active = document.activeElement;
    var key = focusKey(active);
    var inLayer = active && layer.contains(active);
    var caret = active && active.getAttribute && active.getAttribute("data-search") ? active.selectionStart : null;
    if (R.out) {
      root.innerHTML = outScreen();
    } else {
      makeCtx();
      root.innerHTML = '<div class="rc-insights rc-insights-advanced nx-page">' + header() + '<div class="nx-topbar" id="nx-topbar">' + tabs() + toolbar() + '</div><p class="rc-adv-snapshot-note nx-asof">Data as of ' + U.date(M.SNAPSHOT) + '</p><main class="nx-main" id="nx-main">' + (R.card ? cardScreen() : sectionScreen()) + "</main></div>";
    }
    fixLinks(root);
    renderLayer();
    fitBar();
    if (key && !inLayer) {
      var el = root.querySelector(key);
      if (el) { el.focus({ preventScroll: true }); if (caret !== null) { try { el.setSelectionRange(caret, caret); } catch (e) { /* search input */ } } }
    }
    document.title = "Pulse \u00b7 " + (R.out === "opportunities" ? "Opportunities" : R.out ? "Inbox" : "Insights");
  }
  function renderLayer() {
    var active = document.activeElement;
    var key = active && layer.contains(active) ? focusKey(active) : null;
    var html = panelHtml() + plansHtml();
    if (S.popover) { html += S.popover.kind === "period" ? periodPopover() : filtersPopover(); }
    html += S.toast ? '<div class="rc-adv-toast" role="status">' + esc(S.toast) + "</div>" : "";
    layer.innerHTML = html;
    fixLinks(layer);
    placePopover();
    var modal = !!layer.querySelector('[aria-modal="true"]');
    if (modal) { root.setAttribute("inert", ""); } else { root.removeAttribute("inert"); }
    document.body.style.overflow = modal ? "hidden" : "";
    if (key) { var el = layer.querySelector(key); if (el) { el.focus({ preventScroll: true }); } }
  }

  // ── Navigation ─────────────────────────────────────────────────────────────────────────────
  function saveScroll() {
    var st = Object.assign({}, history.state || {}, { scroll: window.scrollY });
    history.replaceState(st, "", window.location.href);
  }
  function barHeight() { var bar = document.getElementById("nx-topbar"); return bar ? bar.offsetHeight : 0; }
  function fitBar() {
    document.documentElement.style.setProperty("--nx-bar-h", barHeight() + "px");
    var nav = root.querySelector(".nx-tabs");
    var on = nav && nav.querySelector('[aria-current="page"]');
    if (on && nav.scrollWidth > nav.clientWidth) {
      var left = on.offsetLeft - nav.offsetLeft;
      if (left < nav.scrollLeft || left + on.offsetWidth > nav.scrollLeft + nav.clientWidth) { nav.scrollLeft = Math.max(0, left - (nav.clientWidth - on.offsetWidth) / 2); }
    }
  }
  function scrollToAnchor(id) {
    var el = id && document.getElementById(id);
    if (!el) { return false; }
    var y = el.getBoundingClientRect().top + window.scrollY - barHeight() - 12;
    window.scrollTo(0, Math.max(0, y));
    var target = el.matches("h1,h2,h3,h4,[tabindex]") ? el : el.querySelector("h3, h4, button, a");
    if (target) { if (!target.hasAttribute("tabindex") && !/^(A|BUTTON)$/.test(target.tagName)) { target.setAttribute("tabindex", "-1"); } target.focus({ preventScroll: true }); }
    return true;
  }
  function focusHeading() {
    var h = root.querySelector("[data-screen-heading]");
    if (h) { h.focus({ preventScroll: true }); }
  }
  function screenKey(r) { return r.out ? "go/" + r.out : r.section + "/" + (r.card ? r.card.dim + "/" + r.card.key : ""); }
  function navigate(hash, opts) {
    opts = opts || {};
    var prev = R;
    S.popover = opts.keepPopover ? S.popover : null;
    if (opts.replace) {
      history.replaceState(Object.assign({}, history.state || {}, { scroll: window.scrollY, route: hash }), "", cleanOf(hash));
    } else {
      saveScroll();
      history.pushState({ inApp: true, scroll: 0, listFromApp: !!opts.list, route: hash, flags: window.PROTO_FLAGS }, "", cleanOf(hash));
    }
    var y = window.scrollY;
    render();
    var next = R;
    if (opts.list) {
      window.scrollTo(0, y);
      var t = layer.querySelector("#nx-panel-title");
      if (t) { t.focus(); }
    } else if (next.params.at && scrollToAnchor(next.params.at)) {
      /* scrolled to the block */
    } else if (opts.keepScroll || (prev && screenKey(prev) === screenKey(next))) {
      window.scrollTo(0, y);
    } else {
      window.scrollTo(0, 0);
      focusHeading();
    }
    if (!opts.replace) { saveScroll(); }
  }
  function withParams(change) {
    var p = Object.assign({}, R.params);
    Object.keys(change).forEach(function (k) { if (change[k] === null || change[k] === undefined || change[k] === "") { delete p[k]; } else { p[k] = change[k]; } });
    return build({ out: R.out, section: R.section, card: R.card, params: p });
  }
  window.addEventListener("popstate", function () {
    var before = R;
    S.popover = null;
    render();
    var st = history.state || {};
    window.scrollTo(0, st.scroll || 0);
    if (before && before.params.list && !R.params.list) {
      var opener = root.querySelector('[data-list="' + CSS.escape(before.params.list) + '"]');
      if (opener) { opener.focus({ preventScroll: true }); }
    } else if (R.params.list) {
      var t = layer.querySelector("#nx-panel-title");
      if (t) { t.focus({ preventScroll: true }); }
    } else if (!before || screenKey(before) !== screenKey(R)) {
      focusHeading();
    }
  });
  window.addEventListener("hashchange", function () {
    // a new address typed in: start clean, with no dialog or popover left open
    if (window.location.hash !== renderedHash) { S.plans = null; S.popover = null; render(); window.scrollTo(0, 0); focusHeading(); }
  });
  var scrollTimer = null;
  window.addEventListener("scroll", function () {
    if (S.popover) { placePopover(); }
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(saveScroll, 120);
  }, { passive: true });
  window.addEventListener("resize", function () { fitBar(); if (S.popover) { placePopover(); } });

  function closeList() {
    var st = history.state || {};
    if (st.listFromApp) { history.back(); return; }
    navigate(withParams({ list: null, lin: null }), { replace: true, keepScroll: true });
    var opener = root.querySelector('[data-list]');
    if (opener) { opener.focus({ preventScroll: true }); }
  }

  // ── Events ─────────────────────────────────────────────────────────────────────────────────
  function onClick(ev) {
    var a = ev.target.closest && ev.target.closest("a[href^='#']");
    if (a && !ev.defaultPrevented && ev.button === 0 && !ev.metaKey && !ev.ctrlKey && !ev.shiftKey && !ev.altKey) {
      ev.preventDefault();
      var href = a.getAttribute("data-route") || a.getAttribute("href");
      var isList = /[?&]list=/.test(href) && !(R && R.params.list);
      navigate(href, { list: isList, keepScroll: a.hasAttribute("data-list") });
      return;
    }
    var el = ev.target.closest && ev.target.closest("[data-act]");
    if (!el) {
      if (S.popover && !ev.target.closest("[data-popper]")) { S.popover = null; renderLayer(); refreshTriggers(); }
      return;
    }
    var act = el.getAttribute("data-act");
    var pop = S.popover;
    if (!el.closest("[data-popper]") && act !== "period" && act !== "filters") { S.popover = null; }
    switch (act) {
      case "period": S.popover = pop && pop.kind === "period" ? null : { kind: "period" }; renderLayer(); refreshTriggers(); focusPopover(); return;
      case "filters": S.popover = pop && pop.kind === "filters" ? null : { kind: "filters" }; renderLayer(); refreshTriggers(); focusPopover(); return;
      case "popover-close": S.popover = null; renderLayer(); refreshTriggers(); focusTrigger(pop); return;
      case "drop-filter": navigate(withParams({ [el.getAttribute("data-key")]: null }), { keepScroll: true }); focusAfterChips(); return;
      case "clear-filters": navigate(withParams({ buyer: null, mfr: null, cat: null, loc: null }), { keepScroll: true, keepPopover: !!pop && pop.kind === "filters" }); if (S.popover) { renderLayer(); } focusAfterChips(); return;
      case "showby": navigate(withParams({ by: el.getAttribute("data-value") === "category" ? null : el.getAttribute("data-value"), nb: null, fold: null }), { replace: true, keepScroll: true }); return;
      case "fold": { var fd = el.getAttribute("data-value"); navigate(withParams({ fold: R.params.fold === fd ? null : fd }), { replace: true, keepScroll: true }); var fb = root.querySelector('[data-act="fold"]'); if (fb) { fb.focus({ preventScroll: true }); } return; }
      case "label": navigate(withParams({ label: el.getAttribute("data-value") || null, n: null }), { replace: true, keepScroll: true }); return;
      case "more": { var mk = el.getAttribute("data-value"); var step = Number(el.getAttribute("data-step")) || 0; var cur0 = Number(R.params[mk]) || ((mk === "nb" || mk === "nm") ? 10 : 25); var ch0 = {}; ch0[mk] = String(step > 25 ? step : cur0 + 25); navigate(withParams(ch0), { replace: true, keepScroll: true }); return; }
      case "measure": navigate(withParams({ m: el.getAttribute("data-value") === "value" ? "value" : null }), { replace: true, keepScroll: true }); return;
      case "sort": {
        var table = el.getAttribute("data-table"); var key = el.getAttribute("data-key");
        var firstDir = { name: "asc", request: "asc", buyer: "asc", result: "asc" }[key] || "desc";
        if (table === "panel") {
          var cur = S.listSort || { key: "sent", dir: "desc" };
          S.listSort = cur.key === key ? { key: key, dir: cur.dir === "desc" ? "asc" : "desc" } : { key: key, dir: firstDir };
          renderLayer();
          return;
        }
        var prev = S.sorts[table] || { key: "quoted", dir: "desc" };
        S.sorts[table] = prev.key === key ? { key: key, dir: prev.dir === "desc" ? "asc" : "desc" } : { key: key, dir: firstDir };
        render();
        return;
      }
      case "list-close": S.listSort = null; closeList(); return;
      case "row": {
        var rk = el.getAttribute("data-value");
        NX.rowOpen[rk] = !NX.rowOpen[rk];
        if (layer.contains(el)) { renderLayer(); } else { var sy = window.scrollY; render(); window.scrollTo(0, sy); }
        return;
      }
      case "plans": S.plans = { choice: "monthly", error: false, opener: focusKey(el) }; renderLayer(); var pt = layer.querySelector("#nx-plans-title"); if (pt) { pt.focus(); } return;
      case "plans-close": closePlans(); return;
      case "checkout": S.plans.error = true; renderLayer(); return;
      case "preset": navigate(withParams({ p: el.getAttribute("data-kind") === M.DEFAULT_PERIOD ? null : el.getAttribute("data-kind"), from: null, to: null, n: null, nb: null }), { keepScroll: true }); focusTrigger({ kind: "period" }); return;
      case "cal-day": {
        var day = el.getAttribute("data-day");
        S.popover = pop;
        if (pop.from === undefined || (pop.from && pop.to) || day < pop.from) { pop.from = day; pop.to = null; } else { pop.to = day; }
        pop.problem = null;
        renderLayer();
        return;
      }
      case "cal-month": S.popover = pop; pop.month = Number(el.getAttribute("data-dir")) < 0 ? prevMonth(pop.month || M.SNAPSHOT.slice(0, 7)) : nextMonth(pop.month || M.SNAPSHOT.slice(0, 7)); renderLayer(); return;
      case "period-clear": S.popover = pop; pop.from = null; pop.to = null; pop.problem = null; renderLayer(); return;
      case "period-apply": {
        var w = win();
        var from = pop.from === undefined ? w.from : pop.from;
        var to = pop.to === undefined ? w.to : pop.to;
        S.popover = pop;
        if (!from || !to) { pop.problem = "Choose a start and an end date."; renderLayer(); return; }
        if (to > M.SNAPSHOT) { pop.problem = "The data runs to " + U.date(M.SNAPSHOT) + ". Pick an end date on or before it."; renderLayer(); return; }
        if (from > to) { pop.problem = "The start date must be on or before the end date."; renderLayer(); return; }
        navigate(withParams({ p: null, from: from, to: to }), { keepScroll: true });
        focusTrigger({ kind: "period" });
        return;
      }
      case "trial-close": NX.trialClosed = true; render(); focusHeading(); return;
      // Free lock: start the trial (in Pulse one click, no card); the prototype switches to the trial plan on Results
      case "start-trial": { var q = new URLSearchParams(window.location.search); q.set("plan", "trial"); q.delete("after"); window.location.href = window.location.pathname + "?" + q.toString() + "#/results"; return; }
      case "out-back": {
        var st = history.state || {};
        if (st.inApp) { history.back(); } else { navigate(build({ section: L.sections[0].id, card: null, params: {} })); }
        return;
      }
      case "quote-inv": toast("The quote form opens here in Pulse."); renderLayer(); return;
      case "decline": { var id = el.getAttribute("data-value"); S.declined[id] = !S.declined[id]; toast(S.declined[id] ? "Declined. The buyer will see that you won't quote." : "Decline undone."); render(); return; }
      default: break;
    }
  }
  function refreshTriggers() {
    ["period", "filters"].forEach(function (k) {
      var t = root.querySelector('[data-act="' + k + '"]');
      if (t) { t.setAttribute("aria-expanded", String(!!(S.popover && S.popover.kind === k))); }
    });
  }
  function focusPopover() {
    if (!S.popover) { return; }
    var first = layer.querySelector(S.popover.kind === "period" ? ".rc-adv-period-preset.is-active, .rc-adv-period-preset" : "select");
    if (first) { first.focus(); }
  }
  function focusTrigger(pop) {
    var t = pop && root.querySelector('[data-act="' + (pop.kind === "period" ? "period" : "filters") + '"]');
    if (t) { t.focus({ preventScroll: true }); }
  }
  function focusAfterChips() {
    var t = root.querySelector(".nx-chip") || root.querySelector('[data-act="filters"]');
    if (t && !S.popover) { t.focus({ preventScroll: true }); }
  }
  function closePlans() {
    var opener = S.plans && S.plans.opener;
    S.plans = null;
    renderLayer();
    var el = opener && root.querySelector(opener);
    if (el) { el.focus({ preventScroll: true }); }
  }
  var toastTimer = null;
  function toast(msg) {
    S.toast = msg;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { S.toast = null; renderLayer(); }, 4000);
  }

  document.addEventListener("click", onClick);
  document.addEventListener("change", function (ev) {
    var t = ev.target;
    var fk = t.getAttribute && t.getAttribute("data-filter");
    if (fk) {
      var ch = {}; ch[fk] = t.value || null;
      navigate(withParams(ch), { keepScroll: true, keepPopover: true });
      renderLayer();
      var again = layer.querySelector('[data-filter="' + fk + '"]');
      if (again) { again.focus(); }
      return;
    }
    var fl = t.getAttribute && t.getAttribute("data-flag");
    if (fl && window.PROTO_ADMIN) { setFlag(fl, !!t.checked); return; }
    var dk = t.getAttribute && t.getAttribute("data-date");
    if (dk && S.popover) { S.popover[dk] = t.value || null; S.popover.problem = null; renderLayer(); }
  });
  document.addEventListener("input", function (ev) {
    var t = ev.target;
    if (t.getAttribute && t.getAttribute("data-search") === "part") {
      navigate(withParams({ q: t.value || null }), { replace: true, keepScroll: true });
      return;
    }
    if (t.getAttribute && t.getAttribute("data-search") === "lost") {
      navigate(withParams({ ls: t.value || null, n: null }), { replace: true, keepScroll: true });
      return;
    }
    var choice = t.getAttribute && t.getAttribute("data-plan-choice");
    if (choice) { S.plans.choice = choice; S.plans.error = false; renderLayer(); }
  });
  document.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape") {
      if (S.popover) { var pop = S.popover; S.popover = null; renderLayer(); refreshTriggers(); focusTrigger(pop); return; }
      if (S.plans) { closePlans(); return; }
      if (R && R.params.list) { closeList(); return; }
      return;
    }
    if (ev.key === "Tab") {
      var dlg = layer.querySelector('[aria-modal="true"]:last-of-type') || null;
      var dialogs = layer.querySelectorAll('[aria-modal="true"]');
      dlg = dialogs.length ? dialogs[dialogs.length - 1] : null;
      if (!dlg) { return; }
      var items = Array.prototype.filter.call(dlg.querySelectorAll("a[href], button:not([disabled]), input:not([disabled]), select, [tabindex]:not([tabindex='-1'])"), function (x) { return x.offsetParent !== null || x === document.activeElement; });
      if (!items.length) { return; }
      var first = items[0]; var last = items[items.length - 1];
      if (!dlg.contains(document.activeElement)) { ev.preventDefault(); first.focus(); return; }
      if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); }
      else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); }
    }
  });

  // ── Start ──────────────────────────────────────────────────────────────────────────────────
  if ("scrollRestoration" in history) { history.scrollRestoration = "manual"; }
  if (!window.location.hash) { history.replaceState(history.state || {}, "", build({ section: L.sections[0].id, card: null, params: {} })); }
  adminBar();
  render();
  var st0 = history.state || {};
  if (st0.scroll) { window.scrollTo(0, st0.scroll); }
  else if (R && R.params.at) { scrollToAnchor(R.params.at); }
  else if (R && R.params.list) { var pt0 = layer.querySelector("#nx-panel-title"); if (pt0) { pt0.focus(); } }
})();
