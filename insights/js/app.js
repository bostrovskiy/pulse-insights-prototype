/* Insights prototype: today's page, screen by screen. State lives here; nothing goes into the URL. */
(function () {
  "use strict";
  var M = window.PROTO_MODEL;
  var U = window.PROTO_UI;
  var D = M.D;
  var esc = U.esc; var attr = U.attr; var count = U.count; var usd = U.usd; var unit = U.unit; var rate = U.rate; var NO = U.NO_VALUE;

  var PLAN = /(^|[?&])plan=free(&|$)/.test(window.location.search) ? "free" : "pro";
  var PRICE_MONTHLY = "$49"; var PRICE_ANNUAL = "$499";

  var TAB_LABEL = { overview: "Performance overview", buyer: "Buyers", manufacturer: "Manufacturers", category: "Categories", pricing: "Pricing" };
  var SINGULAR = { buyer: "Buyer", manufacturer: "Manufacturer", category: "Category" };
  var ALL_TITLE = { buyer: "All buyers", manufacturer: "All manufacturers", category: "All categories" };
  var SEARCH = { buyer: "Search buyers", manufacturer: "Search manufacturers", category: "Search categories" };
  var GROUPS = ["won", "lines", "pricing", "lead", "other"];
  var GROUP_LABEL = { won: "You won", lines: "Complete line items", pricing: "Review item pricing", lead: "Review lead times", other: "Other unawarded" };
  var GROUP_CLASS = { won: "is-won", lines: "is-lines", pricing: "is-pricing", lead: "is-lead", other: "is-other" };
  var PRICE_BUCKETS = ["below", "same", "above_0_10", "above_10_plus"];
  var PRICE_BUCKET_LABEL = { below: "Below your usual price", same: "Same as usual (within 0.5%)", above_0_10: "Up to 10% above usual", above_10_plus: "More than 10% above usual", no_history: "No price history" };
  var DELIVERY_BUCKETS = ["on_time", "late_1_7", "late_8_plus", "no_date", "lead_missing"];
  var DELIVERY_LABEL = { on_time: "On or before the requested date", late_1_7: "1\u20137 days late", late_8_plus: "More than 7 days late", no_date: "No date requested", lead_missing: "Lead time missing" };
  var LEAD_LABEL = { "0-7": "Up to 7 days", "8-14": "8\u201314 days", "15-30": "15\u201330 days", "31+": "Over 30 days", missing: "Missing lead time" };
  var QUARTER_LABEL = { first: "First quarter of the window", second: "Second quarter of the window", third: "Third quarter of the window", last: "Last quarter of the window" };
  var SAMPLE_BODY = {
    buyer: "With Pro, this tab shows your own results by buyer.",
    manufacturer: "With Pro, this tab shows your own results by manufacturer.",
    category: "With Pro, this tab shows your own results by category.",
    pricing: "With Pro, this tab shows how each of your prices compares with your past quotes.",
  };
  var SAMPLE_GROUP_BODY = {
    lines: "With Pro, see the lines you didn't quote on requests you lost.",
    pricing: "With Pro, see lost requests where you quoted a part above your usual price.",
    lead: "With Pro, see lost requests where your delivery date was later than the buyer asked for.",
    other: "With Pro, see the rest of the requests you lost.",
  };

  // ── State ──────────────────────────────────────────────────────────────────────────────────
  var S = {
    tab: "overview",
    stack: [{ screen: "overview", scroll: 0 }],
    period: { kind: "last_90" },
    buyer: null,
    pricingManufacturer: null,
    selectedGroup: null,
    exploreBy: "buyer",
    outcomes: { open: true, measure: "bids", view: "chart", by: "week" },
    sorts: {},
    search: {},
    partFilter: "all",
    drawer: null,
    popover: null,
    plans: null,
    toast: null,
    sampleEntity: null,
  };
  var pendingScroll = null;

  function current() { return S.stack[S.stack.length - 1]; }
  function carriedBuyer() {
    if (S.tab === "overview" || S.stack.length < 2) { return null; }
    return S.stack[1].buyer || null;
  }
  function scopedBuyer() { return S.tab === "overview" ? S.buyer : carriedBuyer(); }
  function win() { return M.resolvePeriod(S.period); }
  function scope() { return M.scope(win(), scopedBuyer()); }
  function sortOf(table, fallback) { return S.sorts[table] || fallback; }

  function tabRoot(tab) {
    if (tab === "overview" || tab === "pricing") { return { screen: tab, scroll: 0 }; }
    return { screen: "dimension", dim: tab, scroll: 0 };
  }
  function resetToTab(tab) {
    S.tab = tab;
    S.stack = [tabRoot(tab)];
    S.sampleEntity = null;
    S.partFilter = "all";
  }
  function goForward(fn) {
    fn();
    pendingScroll = { kind: "forward" };
  }
  function push(entry) {
    goForward(function () {
      if (S.tab === "overview" && entry.screen === "entity") {
        var e = Object.assign({}, entry, { scroll: 0 });
        if (S.buyer !== null) { e.buyer = S.buyer; }
        S.tab = entry.dim;
        S.stack = [tabRoot(entry.dim), e];
      } else {
        current().scroll = window.scrollY;
        S.stack = S.stack.concat([Object.assign({}, entry, { scroll: 0 })]);
      }
      S.partFilter = "all";
    });
  }
  function popTo(index) {
    if (index >= S.stack.length - 1) { return; }
    var target = S.stack[index];
    S.stack = S.stack.slice(0, index + 1);
    pendingScroll = { kind: "back", scroll: target.scroll };
  }

  // ── Small pieces ───────────────────────────────────────────────────────────────────────────
  function periodLabel() {
    var w = win();
    return S.period.kind === "custom" ? U.rangeText(w) : M.PERIOD_NAME[S.period.kind] + " \u00b7 " + U.rangeText(w);
  }
  function periodName() { return S.period.kind === "custom" ? U.rangeText(win()) : M.PERIOD_NAME[S.period.kind]; }
  function snapshotText() { return U.date(M.SNAPSHOT); }

  function openRecordsAttr(list, title) {
    var id = "r" + Math.random().toString(36).slice(2, 9);
    RECORD_SETS[id] = { list: list, title: title };
    return ' data-act="records" data-set="' + id + '"';
  }
  var RECORD_SETS = {};

  // ── Header and tabs ────────────────────────────────────────────────────────────────────────
  function header() {
    var plan = PLAN === "pro"
      ? '<div class="rc-insights-header-plan"><span class="rc-tag rc-insights-pro-pill">Pro</span></div>'
      : '<div class="rc-insights-header-plan"><span class="rc-insights-plan-word">Free plan</span><button type="button" class="rc-btn-primary" data-act="plans">Get Pro</button></div>';
    return '<header class="rc-insights-header"><div class="rc-insights-header-copy"><h1 class="rc-insights-title">Insights</h1></div>' + plan + "</header>";
  }
  function tabs() {
    var ids = ["overview", "buyer", "manufacturer", "category", "pricing"];
    return '<div class="rc-insights-tabs" role="tablist" aria-label="Insights views">' + ids.map(function (id) {
      var active = S.tab === id;
      var chip = PLAN === "free" && id !== "overview" ? '<span class="rc-tag rc-insights-tab-pro">Pro</span>' : "";
      return '<button type="button" role="tab" id="rc-insights-tab-' + id + '" aria-selected="' + active + '" aria-controls="rc-adv-insights-panel" tabindex="' + (active ? 0 : -1) + '" class="rc-insights-tab' + (active ? " is-active" : "") + '" data-act="tab" data-tab="' + id + '">' + TAB_LABEL[id] + chip + "</button>";
    }).join("") + "</div>";
  }

  // ── Screen head: period, the tab's selector, the trail, "Data as of" ──────────────────────
  function selectorModel() {
    if (S.tab === "overview") {
      var buyers = M.explore(M.scope(win(), null), "buyer").map(function (r) { return { value: r.key, label: r.name }; });
      return { kind: "filter", target: "buyer", field: "Buyer", allLabel: "All buyers", search: SEARCH.buyer, options: buyers,
        selected: S.buyer === null ? null : { value: S.buyer, label: M.BUYER[S.buyer].name } };
    }
    if (PLAN !== "pro") { return { kind: "none" }; }
    if (S.tab === "pricing") {
      var names = M.pricingManufacturers(M.scope(win(), null)).map(function (n) { return { value: n, label: n }; });
      return { kind: "filter", target: "manufacturer", field: "Manufacturer", allLabel: "All manufacturers", search: SEARCH.manufacturer, options: names,
        selected: S.pricingManufacturer === null ? null : { value: S.pricingManufacturer, label: S.pricingManufacturer } };
    }
    var dim = S.tab;
    var rows = M.explore(M.scope(win(), null), dim).filter(function (r) { return !r.unknown; });
    var open = S.stack[1] && S.stack[1].screen === "entity" ? S.stack[1] : null;
    return { kind: "navigate", dim: dim, field: SINGULAR[dim], allLabel: ALL_TITLE[dim], search: SEARCH[dim],
      options: rows.map(function (r) { return { value: r.key, label: r.name }; }),
      selected: open ? { value: open.key, label: open.label } : null, coveredIndex: open ? 1 : null };
  }
  function screenTitle(entry) {
    switch (entry.screen) {
      case "overview": return TAB_LABEL.overview;
      case "dimension": return TAB_LABEL[entry.dim];
      case "entity": return entry.label;
      case "part": return entry.label;
      default: return TAB_LABEL.pricing;
    }
  }
  function screenHead() {
    var model = selectorModel();
    var trail = "";
    var selector = "";
    if (model.kind !== "none") {
      var value = model.selected ? model.selected.label : model.allLabel;
      selector = '<li><button type="button" class="rc-adv-filter-trigger rc-adv-crumb-trigger" aria-label="' + attr(model.field + ": " + value) + '" aria-haspopup="dialog" aria-expanded="' + (S.popover && S.popover.kind === "selector") + '" data-act="selector"><span class="rc-adv-filter-trigger-value">' + esc(value) + "</span>" + U.ICON.chevron + "</button>" +
        (carriedBuyer() ? '<button type="button" class="rc-adv-filter-chip" aria-label="Remove buyer filter: ' + attr(M.BUYER[carriedBuyer()].name) + '" data-act="drop-buyer"><span>Buyer: ' + esc(M.BUYER[carriedBuyer()].name) + "</span>" + U.ICON.x + "</button>" : "") + "</li>";
    }
    var last = S.stack.length - 1;
    var position = 0;
    S.stack.forEach(function (entry, index) {
      if (index === 0 || index === model.coveredIndex) { return; }
      var sep = position > 0 || selector ? '<span class="rc-adv-ex-crumb-sep" aria-hidden="true">\u203a</span>' : "";
      position += 1;
      trail += "<li>" + sep + (index === last
        ? '<span class="rc-adv-ex-crumb-current" aria-current="page">' + esc(screenTitle(entry)) + "</span>"
        : '<button type="button" class="rc-adv-ex-link is-small" data-act="popto" data-index="' + index + '">' + esc(screenTitle(entry)) + "</button>") + "</li>";
    });
    var crumbs = model.kind === "none" && S.stack.length === 1 ? "" : '<nav class="rc-adv-ex-crumbs" aria-label="Breadcrumb"><ol>' + selector + trail + "</ol></nav>";
    return '<div class="rc-adv-screen-head"><h2 class="rc-adv-sr-only" tabindex="-1" data-insights-screen-heading="">' + esc(screenTitle(current())) + "</h2>" +
      '<div class="rc-adv-crumb-row"><div class="rc-adv-filter"><span class="rc-adv-sr-only">Period</span><button type="button" class="rc-adv-filter-trigger is-period" aria-haspopup="dialog" aria-expanded="' + (S.popover && S.popover.kind === "period") + '" data-act="period"><span class="rc-adv-filter-trigger-value">' + esc(periodLabel()) + "</span>" + U.ICON.chevron + "</button></div>" +
      crumbs + '<span class="rc-adv-snapshot-note">Data as of ' + snapshotText() + "</span></div></div>";
  }

  // ── Overview: KPI strip ────────────────────────────────────────────────────────────────────
  function kpiStrip(sc, t) {
    var f = M.funnel(sc);
    var answeredBase = f.quoted + f.declined + f.no_answer;
    var notCounted = [];
    if (f.open) { notCounted.push(count(f.open) + " still open"); }
    if (f.canceled) { notCounted.push(count(f.canceled) + " canceled by the buyer"); }
    var invLines = ["Quoted " + count(f.quoted) + " \u00b7 declined " + count(f.declined) + " \u00b7 no answer " + count(f.no_answer)];
    if (notCounted.length) { invLines.push("Not counted: " + notCounted.join(" \u00b7 ")); }
    invLines.push("Answered means quoted or declined, out of the invitations you received in this period that have closed.");
    var cell = function (key, label, value, caption, info, extra) {
      return '<div class="rc-adv-kpi-cell"><div class="rc-adv-kpi" data-kpi="' + key + '"><span class="rc-adv-kpi-label">' + label + '</span><span class="rc-adv-kpi-value' + (key === "value" ? " ph-no-capture fs-exclude" : "") + '">' + value + "</span>" +
        '<span class="rc-adv-kpi-caption"><span class="rc-adv-kpi-caption-text">' + esc(caption) + "</span>" + (info || "") + "</span>" + (extra || "") + "</div></div>";
    };
    var bar = '<span class="rc-adv-kpi-bar" aria-hidden="true"><span class="rc-adv-kpi-bar-seg is-quoted" style="flex: ' + f.quoted + ' 1 0px;"></span><span class="rc-adv-kpi-bar-seg is-declined" style="flex: ' + f.declined + ' 1 0px;"></span><span class="rc-adv-kpi-bar-seg is-no-answer" style="flex: ' + f.no_answer + ' 1 0px;"></span></span>';
    var answered = answeredBase ? Math.round(((f.quoted + f.declined) / answeredBase) * 100) + "% answered" : "None closed yet";
    var value = t.awarded > 0
      ? '<button type="button" class="rc-adv-kpi-link" aria-label="' + attr(usd(t.value) + " awarded value \u2014 view records") + '"' + openRecordsAttr(t.won, U.requests(t.awarded) + " awarded") + ">" + usd(t.value) + "</button>"
      : "<span>" + usd(0) + "</span>";
    var html = '<div class="rc-adv-kpi-strip">' +
      cell("invitations", "Invitations", "<span>" + count(f.invitations) + "</span>", answered, U.infoTip("About invitations", invLines), bar) +
      cell("submitted", "Submitted", "<span>" + count(t.submitted) + "</span>", count(t.pending) + " pending",
        f.earlier > 0 ? U.infoTip("About submitted requests", ["Includes " + count(f.earlier) + (f.earlier === 1 ? " quote that answered an invitation from before this period" : " quotes that answered invitations from before this period")]) : "") +
      cell("awarded", "Awarded", "<span>" + count(t.awarded) + "</span>", count(t.not_awarded) + " not awarded",
        t.partial > 0 ? U.infoTip("About awarded requests", ["Includes " + count(t.partial) + (t.partial === 1 ? " partial award" : " partial awards")]) : "") +
      cell("win_rate", "Win rate", "<span>" + (t.closed ? rate(t.awarded / t.closed) : NO) + "</span>", t.closed ? "of " + count(t.closed) + " closed" : "No closed requests yet", "") +
      cell("value", "Awarded value", value, "your awarded lines", U.infoTip("About awarded value", ["USD. Your awarded lines, not revenue."])) +
      "</div>";
    if (f.no_answer > 0) {
      html += '<p class="rc-adv-kpi-nudge"><span>' + count(f.no_answer) + (f.no_answer === 1 ? " invitation closed" : " invitations closed") + " without an answer. Next time, decline the ones you won't quote.</span> " +
        U.infoTip("About declining", ["Declining with a reason tells the buyer and counts as a response. Skip only hides an RFQ in Pulse."]) + "</p>";
    }
    return html;
  }

  // ── Overview: outcomes over time ───────────────────────────────────────────────────────────
  function outcomesCard(sc) {
    var o = S.outcomes;
    var head = '<h3 class="rc-adv-outcomes-heading"><button type="button" class="rc-adv-disclosure" aria-expanded="' + o.open + '" data-act="outcomes-toggle"><span aria-hidden="true" class="rc-adv-disclosure-glyph">' + (o.open ? "\u25be" : "\u25b8") + "</span>Outcomes over time</button></h3>";
    if (!o.open) { return '<section class="rc-adv-card rc-adv-outcomes">' + head + "</section>"; }
    var seg = function (group, label, items) {
      return '<div class="rc-insights-segmented" role="group" aria-label="' + label + '">' + items.map(function (it) {
        var on = o[group] === it[0];
        return '<button type="button" class="rc-insights-segment' + (on ? " is-active" : "") + '" aria-pressed="' + on + '" data-act="outcomes" data-group="' + group + '" data-value="' + it[0] + '">' + it[1] + "</button>";
      }).join("") + "</div>";
    };
    var measure = seg("measure", "Bids or value", [["bids", "Bids"], ["value", "Value"]]);
    var view = seg("view", "Show as", [["chart", "Chart"], ["table", "Table"]]);
    var value = o.measure === "value";
    var body;
    var controls;
    if (o.view === "chart") {
      var weeks = M.series(sc, "week");
      var tot = function (w) { return value ? w.v_awarded + w.v_not_awarded + w.v_pending : w.awarded + w.not_awarded + w.pending; };
      var max = Math.max.apply(null, weeks.map(tot).concat([1]));
      var h = function (v) { return Math.round((v / max) * 150) + "px"; };
      controls = '<div class="rc-adv-outcomes-controls"><div class="rc-adv-legend"><span class="rc-adv-legend-item"><span aria-hidden="true" class="rc-adv-swatch is-awarded"></span>Awarded</span><span class="rc-adv-legend-item"><span aria-hidden="true" class="rc-adv-swatch is-not-awarded"></span>Not awarded</span><span class="rc-adv-legend-item"><span aria-hidden="true" class="rc-adv-swatch is-pending"></span>Pending</span><span class="rc-adv-muted">Requests by submission week \u00b7 outcome as of ' + snapshotText() + "</span></div>" +
        '<div class="rc-adv-outcomes-actions">' + measure + view + "</div></div>";
      body = '<div class="rc-adv-scroll-x"><div class="rc-adv-week-chart" role="img" aria-label="Requests by submission week" style="min-width: ' + Math.max(520, weeks.length * 44) + 'px;"><div class="rc-adv-week-columns">' + weeks.map(function (w) {
        var a = value ? w.v_awarded : w.awarded; var n = value ? w.v_not_awarded : w.not_awarded; var p = value ? w.v_pending : w.pending;
        var label = "Week of " + U.dateShort(w.key) + ": " + (value ? usd(a) : count(a)) + " awarded, " + (value ? usd(n) : count(n)) + " not awarded, " + (value ? usd(p) : count(p)) + " pending";
        return '<div class="rc-adv-week" title="' + attr(label) + '"><span class="rc-adv-week-total">' + (value ? usd(a + n + p) : count(a + n + p)) + '</span><span class="rc-adv-week-seg is-pending" style="height: ' + h(p) + ';"></span><span class="rc-adv-week-seg is-not-awarded" style="height: ' + h(n) + ';"></span><span class="rc-adv-week-seg is-awarded" style="height: ' + h(a) + ';"></span></div>';
      }).join("") + '</div><div class="rc-adv-week-labels" aria-hidden="true">' + weeks.map(function (w) { return '<span class="rc-adv-week-label">' + U.dateShort(w.key) + "</span>"; }).join("") + "</div></div></div>";
    } else {
      var rows = M.series(sc, o.by);
      var by = seg("by", "Group by", [["week", "By week"], ["month", "By month"]]);
      controls = '<div class="rc-adv-outcomes-controls">' + by + '<div class="rc-adv-outcomes-actions">' + measure + view + "</div></div>";
      var fmt = function (x) { return value ? usd(x) : count(x); };
      var totals = { a: 0, n: 0, p: 0 };
      body = '<div class="rc-adv-scroll-x"><table class="rc-adv-table is-outcomes"><caption class="rc-adv-table-caption">Requests by submission ' + (o.by === "week" ? "week" : "month") + " \u00b7 outcome as of " + snapshotText() + "</caption><thead><tr><th scope=\"col\">" + (o.by === "week" ? "Week of" : "Month") + '</th><th scope="col" class="is-numeric">Submitted</th><th scope="col" class="is-numeric">Awarded</th><th scope="col" class="is-numeric">Not awarded</th><th scope="col" class="is-numeric">Pending</th></tr></thead><tbody>' +
        rows.map(function (w) {
          var a = value ? w.v_awarded : w.awarded; var n = value ? w.v_not_awarded : w.not_awarded; var p = value ? w.v_pending : w.pending;
          totals.a += a; totals.n += n; totals.p += p;
          var label = o.by === "week" ? U.date(w.key) : U.MONTHS_LONG[Number(w.key.slice(5, 7)) - 1] + " " + w.key.slice(0, 4);
          return '<tr><th scope="row">' + label + '</th><td class="is-numeric">' + fmt(a + n + p) + '</td><td class="is-numeric">' + fmt(a) + '</td><td class="is-numeric">' + fmt(n) + '</td><td class="is-numeric">' + fmt(p) + "</td></tr>";
        }).join("") +
        '<tr class="is-total"><th scope="row">Total</th><td class="is-numeric">' + fmt(totals.a + totals.n + totals.p) + '</td><td class="is-numeric">' + fmt(totals.a) + '</td><td class="is-numeric">' + fmt(totals.n) + '</td><td class="is-numeric">' + fmt(totals.p) + "</td></tr></tbody></table></div>" +
        (value ? '<p class="rc-adv-muted is-small">Amounts are in USD. When a buyer awards only some lines of a bid, those lines count as Awarded and the rest as Not awarded</p>' : "");
    }
    return '<section class="rc-adv-card rc-adv-outcomes">' + head + '<div class="rc-adv-outcomes-body">' + controls + body + "</div></section>";
  }

  // ── Explore: the overview card and the dimension tabs ─────────────────────────────────────
  var EXPLORE_GETTERS = {
    name: function (r) { return r.name; }, quoted: function (r) { return r.quoted; },
    awards: function (r) { return r.won * 10000 + r.closed; }, win_rate: function (r) { return r.win_rate; },
    value: function (r) { return r.won ? r.value : null; }, cancel_rate: function (r) { return r.cancellations ? r.cancellations.rate : null; },
  };
  function canceledCell(c) {
    if (!c || c.invited === 0) { return '<td class="is-numeric"><strong>' + NO + "</strong></td>"; }
    var withQuote = c.withQuote === 0 ? "None had your quote" : count(c.withQuote) + " had your quote";
    var shown = c.invited >= 20
      ? "<strong>" + rate(c.rate) + '</strong><span class="rc-adv-ex-cell-caption">' + count(c.canceled) + " of " + count(c.invited) + "</span>"
      : "<span>" + count(c.canceled) + " of " + count(c.invited) + " canceled</span>";
    return '<td class="is-numeric"><span class="rc-adv-ex-cell-stack is-end">' + shown + (c.canceled > 0 ? '<span class="rc-adv-ex-cell-caption">' + withQuote + "</span>" : "") + "</span></td>";
  }
  function exploreTable(by, rows, limit, table, sample) {
    var withCancel = by === "buyer" && limit === null;
    var sort = sortOf(table, { key: "quoted", dir: "desc" });
    var pool = rows.filter(function (r) { return !r.unknown; });
    var unknown = rows.filter(function (r) { return r.unknown; });
    var ordered = pool.concat(unknown);
    if (limit !== null) { ordered = ordered.slice(0, limit); }
    var named = U.sortRows(ordered.filter(function (r) { return !r.unknown; }), sort, EXPLORE_GETTERS);
    var shown = named.concat(ordered.filter(function (r) { return r.unknown; }));
    var head = "<tr>" + U.sortHeader(table, "name", SINGULAR[by], false, sort) + U.sortHeader(table, "quoted", "Quoted requests", true, sort) +
      U.sortHeader(table, "awards", "Awards / closed", true, sort) + U.sortHeader(table, "win_rate", "Win rate", true, sort) +
      U.sortHeader(table, "value", "Awarded value", true, sort) + (withCancel ? U.sortHeader(table, "cancel_rate", "Canceled", true, sort) : "") + "</tr>";
    var body = shown.map(function (r) {
      var nameCell;
      if (r.unknown) {
        nameCell = '<th scope="row"><span class="rc-adv-ex-cell-stack"><span class="rc-adv-ex-unknown-name">' + esc(r.name) + "</span>" +
          (r.quoted > 0 && !sample ? '<button type="button" class="rc-adv-ex-link is-small"' + openRecordsAttr(r.list, U.requests(r.quoted) + " \u00b7 " + r.name) + ">View " + U.requests(r.quoted) + "</button>" : "") + "</span></th>";
      } else {
        nameCell = '<th scope="row"><button type="button" class="rc-adv-ex-link" data-act="' + (sample ? "sample-entity" : "entity") + '" data-dim="' + by + '" data-key="' + attr(r.key) + '" data-label="' + attr(r.name) + '">' + esc(r.name) + "</button></th>";
      }
      var quotedCell = r.unknown ? count(r.quoted) : sample ? '<button type="button" class="rc-adv-ex-link" tabindex="-1">' + count(r.quoted) + "</button>"
        : '<button type="button" class="rc-adv-ex-link" aria-label="' + attr(U.requests(r.quoted) + " \u00b7 " + r.name) + '"' + openRecordsAttr(r.list, U.requests(r.quoted) + " \u00b7 " + r.name) + ">" + count(r.quoted) + "</button>";
      var awardsText = U.wonOfClosed(r.won, r.closed);
      var awardsCell = r.unknown || r.closed === 0 ? awardsText : sample ? '<button type="button" class="rc-adv-ex-link" tabindex="-1">' + awardsText + "</button>"
        : '<button type="button" class="rc-adv-ex-link" aria-label="' + attr(awardsText + " closed \u00b7 " + r.name) + '"' + openRecordsAttr(r.closedList, count(r.closed) + (r.closed === 1 ? " closed request \u00b7 " : " closed requests \u00b7 ") + r.name) + ">" + awardsText + "</button>";
      var valueText = r.won === 0 ? NO : usd(r.value) + (r.valueKnown !== undefined && r.valueKnown < r.won ? " \u00b7 known for " + count(r.valueKnown) + " of " + count(r.won) : "");
      return "<tr>" + nameCell + '<td class="is-numeric"' + (sample ? ' inert=""' : "") + ">" + quotedCell + '</td><td class="is-numeric"' + (sample ? ' inert=""' : "") + ">" + awardsCell + '</td><td class="is-numeric"><strong>' + rate(r.win_rate) + '</strong></td><td class="ph-no-capture fs-exclude is-numeric">' + valueText + "</td>" + (withCancel ? canceledCell(r.cancellations) : "") + "</tr>";
    }).join("");
    return '<div class="rc-adv-ex-table-wrap"><table class="rc-adv-ex-table is-wide"><thead' + (sample ? ' inert=""' : "") + ">" + head + "</thead><tbody>" + body + "</tbody></table></div>";
  }
  function exploreNotes(by, rows, submitted, limit) {
    var html = "";
    if (by === "manufacturer" && submitted !== null) {
      var rowSum = rows.reduce(function (s, r) { return s + r.quoted; }, 0);
      if (rowSum > submitted) { html += '<p class="rc-adv-ex-meta">A request with several manufacturers appears in each of their rows, so rows don\'t add up to ' + count(submitted) + " requests. Wins and value count only your awarded lines for that manufacturer.</p>"; }
    }
    if (by === "buyer" && limit === null) {
      html += '<p class="rc-adv-ex-meta">Canceled shows how many of the requests each buyer invited you to in this period are now canceled. Each request counts by the date you were invited, not the date it was canceled.</p>';
    }
    return html;
  }
  function exploreCard(sc, t) {
    var counts = {};
    ["buyer", "manufacturer", "category"].forEach(function (by) { counts[by] = M.explore(sc, by).filter(function (r) { return !r.unknown; }).length; });
    var by = S.exploreBy;
    var rows = M.explore(sc, by);
    var label = { buyer: "Buyers", manufacturer: "Manufacturers", category: "Categories" };
    var all = { buyer: "buyers", manufacturer: "manufacturers", category: "categories" };
    var named = rows.filter(function (r) { return !r.unknown; }).length;
    var viewAll = rows.length > 5 ? '<div><button type="button" class="rc-adv-ex-link" data-act="tab" data-tab="' + by + '">View all ' + count(named) + " " + all[by] + '&nbsp;<span aria-hidden="true">\u2192</span></button></div>' : "";
    return '<section class="rc-adv-ex rc-adv-ex-card" aria-labelledby="rc-adv-explore-title"><div class="rc-adv-ex-titles"><h3 id="rc-adv-explore-title" class="rc-adv-ex-h3">Explore your performance</h3><p class="rc-adv-ex-sub">Your own results by buyer, manufacturer and category.</p></div>' +
      '<div class="rc-adv-ex-switch"><div class="rc-insights-segmented" role="group" aria-label="Explore by">' + ["buyer", "manufacturer", "category"].map(function (d) {
        var on = d === by;
        return '<button type="button" class="rc-insights-segment' + (on ? " is-active" : "") + '" aria-pressed="' + on + '" data-act="explore-by" data-by="' + d + '">' + label[d] + ' <span class="rc-adv-ex-count">' + counts[d] + "</span></button>";
      }).join("") + "</div></div>" +
      exploreTable(by, rows, 5, "explore-card-" + by, false) + viewAll + exploreNotes(by, rows, t.submitted, 5) + "</section>";
  }
  function dimensionScreen(dim) {
    var sc = scope();
    var rows = M.explore(sc, dim);
    if (!rows.length) { return '<section class="rc-adv-ex is-list"><p class="rc-adv-ex-sub">No results in this period.</p></section>'; }
    return '<section class="rc-adv-ex is-list">' + exploreTable(dim, rows, null, "dim-" + dim, false) + exploreNotes(dim, rows, M.totals(sc.quotes).submitted, null) + "</section>";
  }

  // ── Overview: How do I improve my performance? ─────────────────────────────────────────────
  function effectiveGroup(g) {
    var sel = S.selectedGroup;
    if (sel !== null && (g.counts[sel] > 0 || (sel === "pricing" && g.pricingMode === "descriptive"))) { return sel; }
    var first = GROUPS.find(function (x) { return g.counts[x] > 0; });
    return first || null;
  }
  function panel(title, sub, action, body) {
    return '<div id="bp-analysis" role="region" aria-labelledby="bp-analysis-heading" class="rc-adv-panel"><div class="rc-adv-panel-head"><div class="rc-adv-panel-titles"><h4 id="bp-analysis-heading" tabindex="-1" class="rc-adv-panel-title">' + esc(title) + "</h4>" +
      (sub ? '<span class="rc-adv-panel-sub">' + esc(sub) + "</span>" : "") + "</div>" + (action || "") + "</div>" + body + "</div>";
  }
  function partCells(p, clickable) {
    var maker = p.manufacturerName ? esc(p.manufacturerName) : '<span class="rc-adv-ex-not-recorded">Manufacturer not recorded</span>';
    var open = clickable ? ' data-act="part" data-part="' + attr(p.key) + '" data-label="' + attr(p.part_number || p.item) + '"' : ' tabindex="-1"';
    var num = p.part_number ? '<button type="button" class="rc-adv-ex-link is-strong"' + open + ">" + esc(p.part_number) + "</button>" : '<span class="rc-adv-ex-not-recorded">Part number not recorded</span>';
    var item = p.part_number ? esc(p.item) : '<button type="button" class="rc-adv-ex-link"' + open + ">" + esc(p.item) + "</button>";
    return '<td class="is-muted">' + maker + '</td><th scope="row">' + num + '</th><td class="is-muted">' + item + "</td>";
  }
  function linesBody(parts, clickable) {
    if (!parts.length) { return '<div class="rc-adv-panel-body"></div>'; }
    return '<div class="rc-adv-panel-body"><div class="rc-adv-scroll-x rc-adv-table-card"><table class="rc-adv-table"><caption class="rc-adv-table-caption is-title">Lines you left unquoted</caption><thead><tr><th scope="col">Manufacturer</th><th scope="col">Part number</th><th scope="col">Item</th><th scope="col" class="is-numeric">Unawarded requests</th></tr></thead><tbody>' +
      parts.map(function (p) { return "<tr>" + partCells(p, clickable) + '<td class="is-numeric">Unquoted in ' + U.requests(p.requests) + "</td></tr>"; }).join("") + "</tbody></table></div></div>";
  }
  function bucketTable(column, rows, labels, highlighted, sample) {
    return '<div class="rc-adv-scroll-x rc-adv-table-card"><table class="rc-adv-table"><thead><tr><th scope="col">' + column + '</th><th scope="col" class="is-numeric">Awards / closed</th><th scope="col" class="is-numeric">Win rate</th><th scope="col"><span class="rc-adv-sr-only">View requests</span></th></tr></thead><tbody>' +
      rows.map(function (b) {
        var mark = highlighted.indexOf(b.bucket) >= 0;
        var view = b.closed > 0 ? '<button type="button" class="rc-adv-link-button" aria-label="' + attr(U.requests(b.closed) + " \u00b7 " + labels[b.bucket]) + '"' + (sample ? ' tabindex="-1"' : openRecordsAttr(b.list, U.requests(b.closed) + " \u00b7 " + labels[b.bucket])) + ">View requests</button>" : NO;
        return "<tr" + (mark ? ' class="is-highlight"' : "") + '><th scope="row">' + (mark ? '<span class="rc-adv-row-marker"><span aria-hidden="true">\u25cf</span><span class="rc-adv-sr-only">Counted in this group</span></span>' : "") + esc(labels[b.bucket]) +
          '</th><td class="is-numeric">' + U.wonOfClosed(b.won, b.closed) + '</td><td class="is-numeric is-strong">' + (b.closed < 5 ? NO : rate(b.won / b.closed)) + '</td><td class="is-numeric">' + view + "</td></tr>";
      }).join("") + "</tbody></table></div>";
  }
  function lostAboveRows(parts, clickable) {
    return parts.map(function (p) {
      return "<tr>" + partCells(p, clickable) + '<td class="is-numeric">' + count(p.times) + '</td><td class="ph-no-capture fs-exclude is-numeric">' + unit(p.usual) + '</td><td class="ph-no-capture fs-exclude is-numeric">' + p.notWonAt.map(unit).join(", ") +
        '</td><td class="is-numeric">' + count(p.requests) + '</td><td class="is-numeric is-strong">' + U.vsUsual(p.above) + "</td></tr>";
    }).join("");
  }
  function lostAboveBlock(parts, clickable) {
    return '<div class="rc-adv-scroll-x rc-adv-table-card"><table class="rc-adv-table"><caption class="rc-adv-table-caption is-title">Parts you lost above your usual price</caption><thead><tr><th scope="col">Manufacturer</th><th scope="col">Part number</th><th scope="col">Item</th><th scope="col" class="is-numeric">Times quoted</th><th scope="col" class="is-numeric">Your usual price</th><th scope="col" class="is-numeric">Not won at</th><th scope="col" class="is-numeric">Requests not won</th><th scope="col" class="is-numeric">Above usual by</th></tr></thead><tbody>' +
      lostAboveRows(parts, clickable) + '</tbody></table></div><p class="rc-adv-note">Times quoted counts the quote not won and your quotes of the same part in the 12 months before it. That is the history your usual price is based on.</p>';
  }
  var PRICE_NOTE = "Your usual price is the median of your own quotes on the same part and unit in the 12 months before (at least two), and a request counts under its highest-priced part.";
  function pricingPatternBody(closedList, groupList, sample) {
    var rows = M.bucketRows(closedList, function (r) { return M.facts(r).priceBucket; }, PRICE_BUCKETS.concat(["no_history"]));
    var compared = rows.filter(function (b) { return b.bucket !== "no_history"; });
    var comparedClosed = compared.reduce(function (s, b) { return s + b.closed; }, 0);
    var noHistory = rows[4].closed;
    var parts = M.lostAboveParts(groupList, null).slice(0, 10);
    return pricingPatternHtml(compared, comparedClosed, noHistory, closedList.length, parts, sample);
  }
  function pricingPatternHtml(compared, comparedClosed, noHistory, closed, parts, sample) {
    return '<div class="rc-adv-panel-body"><span class="rc-adv-strong">How your price relates to winning, across ' + U.closedRequests(comparedClosed) + "</span>" +
      bucketTable("Your price vs your usual price", compared, PRICE_BUCKET_LABEL, ["above_0_10", "above_10_plus"], sample) +
      (noHistory > 0 ? '<p class="rc-adv-note">' + count(noHistory) + " of " + U.closedRequests(closed) + " had no earlier quote of the same part to compare with.</p>" : "") +
      (parts.length ? lostAboveBlock(parts, !sample) : "") + '<p class="rc-adv-note">' + PRICE_NOTE + "</p></div>";
  }
  function repeatSummaryText(s) {
    var text = "You've quoted " + count(s.parts) + (s.parts === 1 ? " part" : " parts") + " more than once. On " + count(s.kept) + " of those quotes you kept your previous price, on " + count(s.lower) + " you went lower and on " + count(s.higher) + " you went higher.";
    if (s.above > 0) { text += " " + count(s.above) + (s.above === 1 ? " part is now above your usual price." : " parts are now above your usual price."); }
    return text;
  }
  function leadBody(g) {
    var rows = M.bucketRows(g.closed, function (r) { return M.facts(r).delivery; }, DELIVERY_BUCKETS);
    var closedAll = g.closed.length;
    var rec = g.reconcile;
    var elsewhere = rec.lostLate - g.counts.lead;
    return '<div class="rc-adv-panel-body"><span class="rc-adv-strong">How your quoted delivery relates to winning, across ' + U.closedRequests(closedAll) + "</span>" +
      bucketTable("Quoted delivery vs requested date", rows, DELIVERY_LABEL, ["late_1_7", "late_8_plus"], false) +
      (elsewhere > 0 ? '<p class="rc-adv-reconcile">Why only ' + count(g.counts.lead) + " here: your quoted delivery was later than the buyer's requested date on " + count(rec.closedLate) + " closed requests, and " + count(rec.lostLate) + " of them weren't awarded. " + count(elsewhere) + " of those also had unquoted lines or a part priced above your usual price, so the bar counts them in that earlier group instead. Each request appears in one group only.</p>" : "") +
      '<p class="rc-adv-note">Quoted delivery is your submission time plus your longest quoted lead time, counted only when every quoted line has a lead time (over 365 days counts as missing). It is compared with the buyer\'s requested delivery date and time. It is the delivery promised in your quote, not measured delivery. Win rates by delivery show a pattern, not a reason.</p></div>';
  }
  var OTHER_BODY = '<div class="rc-adv-panel-body"><div class="rc-adv-other-cards"><div class="rc-adv-other-card"><strong class="rc-adv-strong">No buyer feedback available.</strong><span>The buyer hasn\'t shared authorized feedback for these requests.</span></div><div class="rc-adv-other-card"><strong class="rc-adv-strong">Reason unknown.</strong><span>These records don\'t show why the requests weren\'t awarded. You can still open each request to review your quote.</span></div></div></div>';

  function lostOf(n, total) { return count(n) + " of the " + count(total); }
  function improvementSection(sc, g) {
    var t = g.totals;
    var counts = g.counts;
    var meta = "All " + U.closedRequests(t.closed) + " \u00b7 " + count(t.pending) + " pending not included";
    var head = '<div class="rc-adv-improve-head"><h3 id="rc-adv-improve-title" class="rc-adv-section-title">How do I improve my performance?</h3>' + (PLAN === "pro" ? '<p class="rc-adv-improve-meta">' + esc(meta) + "</p>" : "") + "</div>";
    if (t.closed === 0) {
      return '<section class="rc-adv-card rc-adv-improve" aria-labelledby="rc-adv-improve-title">' + head + '<div class="rc-adv-quiet-box"><strong class="rc-adv-quiet-title">No closed requests yet</strong><span>All ' + U.requests(t.submitted) + " you submitted in this period are awaiting a buyer decision.</span>" +
        (t.pending > 0 ? '<div><button type="button" class="rc-adv-button"' + openRecordsAttr(t.pendingList, U.requests(t.pending) + " pending") + ">View " + U.requests(t.pending) + " pending</button></div>" : "") + "</div></section>";
    }
    var current = PLAN === "pro" ? effectiveGroup(g) : freeGroup(t);
    var reviewable = counts.lines + counts.pricing + counts.lead;
    var wonLabel = t.awarded > 0 ? '<div class="rc-adv-bar-label is-won"><span class="rc-adv-bar-label-line"><span class="rc-adv-bar-label-big">' + count(t.awarded) + '</span><span class="rc-adv-bar-label-text">you won</span></span><span class="rc-adv-bar-label-sub ph-no-capture fs-exclude">' + rate(t.awarded / t.closed) + " win rate \u00b7 " + usd(t.value) + "</span></div>" : "";
    var lostSub = PLAN === "free" ? "Suggested changes could help \u00b7 see where with Pro" : reviewable > 0 ? "Suggested changes could help on " + count(reviewable) + " of them" : "No pattern to review from your own quotes";
    var lostLabel = t.not_awarded > 0 ? '<div class="rc-adv-bar-label is-not-awarded"><span class="rc-adv-bar-label-line"><span class="rc-adv-bar-label-big">' + count(t.not_awarded) + '</span><span class="rc-adv-bar-label-text">not awarded to you</span></span><span class="rc-adv-bar-label-sub">' + lostSub + "</span></div>" : "";
    var labels = '<div class="rc-adv-bar-labels">' + (t.awarded ? '<div class="rc-adv-bar-cell" style="flex: ' + t.awarded + ' 1 0px;">' + wonLabel + "</div>" : "") + (t.not_awarded ? '<div class="rc-adv-bar-cell" style="flex: ' + t.not_awarded + ' 1 0px;">' + lostLabel + "</div>" : "") + "</div>";
    var segBtn = function (group, grow, content, aria, extraClass) {
      var selected = PLAN === "pro" ? current === group : (group === "won" ? current === "won" : current !== "won" && extraClass === "is-locked-block");
      return '<button type="button" class="rc-adv-seg ' + (extraClass || GROUP_CLASS[group]) + (selected ? " is-selected" : "") + '" aria-expanded="' + selected + '" aria-controls="bp-analysis" aria-label="' + attr(aria) + '" style="flex: ' + grow + ' 1 0px;" data-act="group" data-group="' + group + '"><span class="rc-adv-seg-count">' + content + "</span></button>";
    };
    var wonSeg = t.awarded ? '<div class="rc-adv-bar-side" style="flex: ' + t.awarded + ' 1 0px;">' + segBtn("won", t.awarded, '<span class="rc-adv-seg-full">You won ' + count(t.awarded) + '</span><span class="rc-adv-seg-short">' + count(t.awarded) + "</span>", "You won: " + count(t.awarded) + " of " + U.closedRequests(t.closed)) + "</div>" : "";
    var lostSeg = "";
    if (t.not_awarded) {
      lostSeg = '<div class="rc-adv-bar-side" style="flex: ' + t.not_awarded + ' 1 0px;">' + (PLAN === "pro"
        ? ["lines", "pricing", "lead", "other"].filter(function (x) { return counts[x] > 0; }).map(function (x) { return segBtn(x, counts[x], count(counts[x]), GROUP_LABEL[x] + ": " + count(counts[x]) + " of " + U.closedRequests(t.closed)); }).join("")
        : segBtn("lines", t.not_awarded, "Why not awarded? \u00b7 Pro", count(t.not_awarded) + " not awarded. Reasons available with Pro", "is-locked-block")) + "</div>";
    }
    var bar = '<div class="rc-adv-bar-wrap">' + labels + '<div class="rc-adv-bar" role="group" aria-label="Groups">' + wonSeg + lostSeg + "</div></div>";
    var tiles = GROUPS.map(function (x) {
      var selected = current === x;
      var sub;
      if (x === "won") { sub = count(counts.won) + (counts.won === 1 ? " recorded award" : " recorded awards"); }
      else if (PLAN === "free") { sub = '<span class="rc-adv-locked-sub"><span aria-hidden="true" class="rc-adv-locked-blur">00 of 000 not won</span><span class="rc-adv-pro-chip" aria-hidden="true">Pro</span><span class="rc-adv-sr-only">Count available with Pro</span></span>'; }
      else if (x === "pricing" && counts.pricing === 0 && g.pricingMode === "descriptive") { sub = count(g.repeats.rows.length) + (g.repeats.rows.length === 1 ? " repeat part" : " repeat parts"); }
      else if (counts[x] > 0) { sub = count(counts[x]) + " of " + count(t.not_awarded) + " not won"; }
      else {
        var reason = x === "pricing" && g.pricingGate === "not_enough_data" ? "Not enough repeat quotes to compare yet" : x === "lead" && g.leadGate === "not_enough_data" ? "Not enough requested dates to compare yet" : "No requests in this group";
        return '<div class="rc-adv-tile is-empty"><span aria-hidden="true" class="rc-adv-tile-swatch ' + GROUP_CLASS[x] + '"></span><span class="rc-adv-tile-text"><span class="rc-adv-tile-label">' + GROUP_LABEL[x] + ' \u00b7 0</span><span class="rc-adv-tile-sub">' + reason + "</span></span></div>";
      }
      return '<button type="button" class="rc-adv-tile' + (selected ? " is-selected" : "") + '" aria-expanded="' + selected + '" aria-controls="bp-analysis" data-act="group" data-group="' + x + '"><span aria-hidden="true" class="rc-adv-tile-swatch ' + GROUP_CLASS[x] + '"></span><span class="rc-adv-tile-text"><span class="rc-adv-tile-label">' + GROUP_LABEL[x] + '</span><span class="rc-adv-tile-sub">' + sub + '</span></span><span aria-hidden="true" class="rc-adv-tile-chevron">' + (selected ? "\u25be" : "\u203a") + "</span></button>";
    }).join("");
    var body = "";
    var action = function (list, title) { return '<button type="button" class="rc-adv-button"' + openRecordsAttr(list, title) + ">View " + U.requests(list.length) + " \u2192</button>"; };
    var na = t.not_awarded;
    if (current === "won") {
      body = panel("You won", U.requests(t.awarded) + " awarded to you" + (t.partial ? ", " + count(t.partial) + " of them partial awards." : "."), action(t.won, U.requests(t.awarded) + " awarded"),
        '<div class="rc-adv-panel-body"><dl class="rc-adv-facts"><div class="rc-adv-fact"><dt class="rc-adv-fact-label">Awarded requests</dt><dd class="rc-adv-fact-value">' + count(t.awarded) + '</dd></div><div class="rc-adv-fact"><dt class="rc-adv-fact-label">Partial awards</dt><dd class="rc-adv-fact-value">' + count(t.partial) +
        '</dd></div><div class="rc-adv-fact"><dt class="rc-adv-fact-label">Awarded value</dt><dd class="rc-adv-fact-value ph-no-capture fs-exclude">' + usd(t.value) + '</dd></div></dl><p class="rc-adv-note">A partial award counts once as a request win. Awarded value sums your own awarded lines.</p></div>');
    } else if (PLAN === "free") {
      body = freeGroupPanel(current);
    } else if (current === "lines") {
      var lm = g.members("lines");
      body = panel(GROUP_LABEL.lines, "On " + lostOf(counts.lines, na) + " requests you didn't win, you left at least one line unquoted.", action(lm, count(counts.lines) + " of " + count(na) + " not won \u00b7 unquoted lines"), linesBody(M.unquotedParts(lm), true));
    } else if (current === "pricing") {
      var pm = g.members("pricing");
      if (g.pricingMode === "pattern") {
        body = panel(GROUP_LABEL.pricing, "On " + lostOf(counts.pricing, na) + " requests you didn't win, you quoted at least one part above your own usual price. The marked rows are the ones counted.", null, pricingPatternBody(g.closed, pm, false));
      } else {
        var rp = g.repeats;
        var lostAbove = M.lostAboveParts(pm, null).slice(0, 10);
        body = panel(GROUP_LABEL.pricing, counts.pricing ? count(counts.pricing) + (counts.pricing === 1 ? " request not won where you quoted above your usual price" : " requests not won where you quoted above your usual price") : null,
          counts.pricing ? action(pm, count(counts.pricing) + " of " + count(na) + " not won \u00b7 review item pricing") : null,
          '<div class="rc-adv-panel-body"><p>' + esc(repeatSummaryText(rp.summary)) + "</p>" + (lostAbove.length ? lostAboveBlock(lostAbove, true) : "") + '<div><button type="button" class="rc-adv-link-button" data-act="tab" data-tab="pricing">See all in Pricing \u2192</button></div></div>');
      }
    } else if (current === "lead") {
      body = panel(GROUP_LABEL.lead, "On " + lostOf(counts.lead, na) + " requests you didn't win, your quoted delivery was later than the buyer's requested date. The marked rows are the ones counted.", null, leadBody(g));
    } else if (current === "other") {
      var folded = g.pricingMode === "none" || g.leadGate !== "shown";
      var sub = folded ? "On " + lostOf(counts.other, na) + " requests you didn't win, you quoted every line. Price or delivery is compared only once there are enough of your own quotes."
        : "On " + lostOf(counts.other, na) + " requests you didn't win, you quoted every line, no part was above your usual price, and your quoted delivery wasn't later than the buyer's requested date.";
      body = panel(GROUP_LABEL.other, sub, action(g.members("other"), count(counts.other) + " of " + count(na) + " not won \u00b7 other unawarded"), OTHER_BODY);
    }
    return '<section class="rc-adv-card rc-adv-improve" aria-labelledby="rc-adv-improve-title">' + head + bar +
      '<div class="rc-adv-improve-body" data-testid="improve-body"><div class="rc-adv-improve-tiles" role="group" aria-label="Groups">' + tiles + '</div><div class="rc-adv-improve-panel">' + body + "</div></div></section>";
  }
  function freeGroup(t) {
    var sel = S.selectedGroup;
    if (sel !== null && (sel !== "won" || t.awarded > 0)) { return sel; }
    if (t.awarded > 0) { return "won"; }
    return t.not_awarded > 0 ? "lines" : null;
  }

  function timingCard(sc) {
    var tm = M.timing(sc);
    if (tm.closed < 20) { return ""; }
    var first = tm.rows[0]; var lastQ = tm.rows[3];
    var headline = first.closed >= 5 && lastQ.closed >= 5
      ? "Your win rate is " + rate(first.won / first.closed) + " when you quote in the first quarter of the bidding window, and " + rate(lastQ.won / lastQ.closed) + " in the last quarter."
      : "Too few closed quotes in the first or last quarter to compare them yet.";
    return '<section class="rc-adv-card rc-adv-timing" aria-labelledby="rc-adv-timing-title"><div class="rc-adv-section-head"><h3 id="rc-adv-timing-title" class="rc-adv-timing-title">When you quote</h3><p class="rc-adv-muted">Where your first submission fell in the bidding window, from the invitation to the RFQ\'s close. Closed quotes submitted in this period.</p></div>' +
      '<p class="rc-adv-timing-headline">' + headline + '</p><div class="rc-adv-table-card rc-adv-scroll-x"><table class="rc-adv-table"><thead><tr><th scope="col">Quoted in</th><th scope="col">Win rate</th><th scope="col" class="is-numeric">Awarded / closed</th></tr></thead><tbody>' +
      tm.rows.map(function (r) {
        var pct = r.closed ? Math.round((r.won / r.closed) * 100) : 0;
        return '<tr><th scope="row">' + QUARTER_LABEL[r.bucket] + '</th><td><span class="rc-adv-timing-rate"><span class="rc-adv-timing-track" aria-hidden="true"><span class="rc-adv-timing-fill" style="width: ' + pct + '%;"></span></span><strong>' + (r.closed ? pct + "%" : NO) + '</strong></span></td><td class="is-numeric">' + count(r.won) + " / " + count(r.closed) + "</td></tr>";
      }).join("") + '</tbody></table></div><p class="rc-adv-muted is-small">Based on ' + count(tm.closed) + " closed quotes. Shown once there are at least 20.</p></section>";
  }

  function overviewScreen() {
    var sc = scope();
    var t = M.totals(sc.quotes);
    var f = M.funnel(sc);
    if (t.submitted === 0 && f.invitations === 0) {
      return '<div class="rc-adv-ex-statement"><p class="rc-adv-ex-statement-title">No results for these filters.</p><button type="button" class="rc-adv-ex-button" data-act="clear-filters">Clear filters</button></div>';
    }
    var g = M.groups(sc);
    var html = kpiStrip(sc, t) + outcomesCard(sc);
    if (PLAN === "pro") {
      html += exploreCard(sc, t) + improvementSection(sc, g) + timingCard(sc);
    } else {
      html += '<section class="rc-adv-card rc-adv-explore-lock" aria-labelledby="rc-adv-explore-lock-title"><div class="rc-adv-section-head"><h3 id="rc-adv-explore-lock-title" class="rc-adv-section-title">Explore your performance</h3><p class="rc-adv-muted">Your own results by buyer, manufacturer and category.</p></div>' +
        '<div class="rc-adv-lock-card"><strong class="rc-adv-lock-title">Detailed analysis is included in Pro.</strong><span>With Pro, see your results by buyer, manufacturer and category, down to each part\'s quote history. Pro is ' + PRICE_MONTHLY + "/month or " + PRICE_ANNUAL + '/year.</span><div><button type="button" class="rc-btn-primary rc-adv-primary" data-act="plans">View Pro plans</button></div></div></section>' +
        improvementSection(sc, g);
    }
    return html;
  }

  // ── Entity screen ──────────────────────────────────────────────────────────────────────────
  var PART_GETTERS = {
    manufacturer: function (p) { return p.manufacturerName || "\uffff"; }, part_number: function (p) { return p.part_number || "\uffff"; }, item: function (p) { return p.item; },
    quoted: function (p) { return p.quoted; }, awarded: function (p) { return p.awarded; }, awarded_qty: function (p) { return p.qty; }, value: function (p) { return p.awarded ? p.value : null; },
  };
  function totalCell(label, value, caption, note, attrs) {
    var body = '<span class="rc-adv-ex-total-label">' + esc(label) + '</span> <span class="rc-adv-ex-total-value' + (label.indexOf("value") >= 0 ? " ph-no-capture fs-exclude" : "") + '">' + value + '</span> <span class="rc-adv-ex-total-caption">' + esc(caption) + "</span>" + (note ? ' <span class="rc-adv-ex-total-caption">' + esc(note) + "</span>" : "");
    return attrs ? '<button type="button" class="rc-adv-ex-total"' + attrs + ">" + body + "</button>" : '<div class="rc-adv-ex-total">' + body + "</div>";
  }
  function entityBody(e, sample) {
    var fig = e.fig;
    var name = e.name;
    var by = e.by;
    var wonCaption = fig.closed === 0 ? "No closed requests yet" : rate(fig.won / fig.closed) + " of " + count(fig.closed) + " closed";
    var open = function (list, title) { return sample ? "" : openRecordsAttr(list, title); };
    var totals = '<div class="rc-adv-ex-totals">' +
      totalCell("Quoted requests", count(fig.quoted), count(fig.pending) + " pending", null, fig.quoted > 0 && !sample ? open(fig.list, U.requests(fig.quoted) + " \u00b7 " + name) : null) +
      totalCell("Requests won", count(fig.won), wonCaption, null, fig.won > 0 && !sample ? open(fig.wonList, U.requests(fig.won) + " won \u00b7 " + name) : null) +
      totalCell(by === "manufacturer" ? "Awarded value for this manufacturer" : "Awarded value", usd(fig.value), by === "manufacturer" ? name + " lines only \u00b7 not revenue" : "Your awarded lines \u00b7 not revenue", null, fig.won > 0 && !sample ? open(fig.wonList, U.requests(fig.won) + " won \u00b7 " + name) : null);
    if (by === "buyer" && e.cancellations) {
      var c = e.cancellations;
      totals += c.invited === 0 ? totalCell("Canceled", NO, "No invitations in this period", null, null)
        : totalCell("Canceled", c.rate === null ? count(c.canceled) : rate(c.rate), count(c.canceled) + " of " + count(c.invited) + (c.invited === 1 ? " invitation" : " invitations"), c.canceled > 0 ? (c.withQuote === 0 ? "None had your quote" : count(c.withQuote) + " had your quote") : null, null);
    }
    totals += "</div>";
    var sampleTag = sample ? '<span class="rc-tag rc-adv-sample-tag" aria-hidden="true">Sample</span>' : "";
    var priceCard = by === "buyer" ? "" : '<section class="rc-adv-ex-card is-compact"><div class="rc-adv-ex-titles"><h3 class="rc-adv-ex-h3">Price position' + sampleTag + '</h3><p class="rc-adv-ex-meta">How your prices compare with comparable offers</p></div><div class="rc-adv-ex-statement is-inset"><p class="rc-adv-ex-statement-title">Price position unavailable.</p><p class="rc-adv-ex-statement-body">Not enough comparable offers yet. Your quotes and awards below aren\'t affected.</p></div></section>';
    var lead = e.lead;
    var leadCard = '<section class="rc-adv-ex-card is-compact"><div class="rc-adv-ex-titles"><h3 class="rc-adv-ex-h3">Quoted lead times' + sampleTag + "</h3>" + (lead.total > 0 ? '<p class="rc-adv-ex-meta">' + count(lead.known) + " of " + U.requests(lead.total) + " have a lead time for every quoted line.</p>" : "") + "</div>" +
      '<div class="rc-adv-ex-table-wrap is-bare"><table class="rc-adv-ex-table is-narrow"><thead><tr><th scope="col">Longest quoted lead time</th><th scope="col">Win rate</th><th scope="col" class="is-numeric">Awarded / closed</th></tr></thead><tbody>' +
      lead.buckets.map(function (b) {
        var label = LEAD_LABEL[b.bucket];
        var title = U.requests(b.closed) + " \u00b7 " + label + " \u00b7 " + name;
        var th = b.closed === 0 || sample ? label : '<button type="button" class="rc-adv-ex-link" aria-label="' + attr(title) + '"' + openRecordsAttr(b.list, title) + ">" + label + "</button>";
        var r = b.closed === 0 ? NO : '<span class="rc-adv-ex-rate">' + (b.bucket === "missing" ? "" : '<span class="rc-adv-ex-rate-track" aria-hidden="true"><span class="rc-adv-ex-rate-fill" style="width: ' + Math.round((b.won / b.closed) * 100) + '%;"></span></span>') + "<strong>" + rate(b.won / b.closed) + "</strong></span>";
        return '<tr><th scope="row">' + th + "</th><td>" + r + '</td><td class="is-numeric">' + U.wonOfClosed(b.won, b.closed) + "</td></tr>";
      }).join("") + '</tbody></table></div><p class="rc-adv-ex-meta">The lead time promised in your quote, not measured delivery. Win rates leave out pending requests.</p></section>';
    return totals + '<div class="rc-adv-ex-grid">' + priceCard + leadCard + "</div>" + partsCard(e, sample);
  }
  function partsCard(e, sample) {
    var table = "parts-" + e.by + "-" + e.key;
    var sort = sortOf(table, { key: "awarded", dir: "desc" });
    var q = (S.search[table] || "");
    var needle = q.trim().toLowerCase();
    var showMaker = e.by !== "manufacturer";
    var parts = U.sortRows(e.parts, sort, PART_GETTERS);
    if (sort.key === "awarded") {
      parts = e.parts.slice().sort(function (a, b) { return (sort.dir === "desc" ? 1 : -1) * (b.awarded - a.awarded || b.quoted - a.quoted || a.item.localeCompare(b.item)); });
    }
    var shown = parts.filter(function (p) { return !needle || [p.part_number || "", p.item, p.manufacturerName || ""].join(" ").toLowerCase().indexOf(needle) >= 0; });
    var exact = function (p) { return e.by === "manufacturer" && p.part_number; };
    var cnt = function (p, n, list, won) {
      if (n === 0 || !exact(p) || sample) { return count(n); }
      var title = U.requests(n) + (won ? " won \u00b7 " : " \u00b7 ") + p.part_number;
      return '<button type="button" class="rc-adv-ex-link" aria-label="' + attr(title) + '"' + openRecordsAttr(list, title) + ">" + count(n) + "</button>";
    };
    var sampleTag = sample ? '<span class="rc-tag rc-adv-sample-tag" aria-hidden="true">Sample</span>' : "";
    var body;
    if (!e.parts.length) {
      body = '<div class="rc-adv-ex-pad-stack"><p class="rc-adv-ex-statement-body">No part numbers in this view.</p></div>';
    } else if (!shown.length) {
      body = '<p class="rc-adv-ex-pad rc-adv-ex-statement-body">No parts match \u201c' + esc(q.trim()) + "\u201d.</p>";
    } else {
      body = '<div class="rc-adv-ex-table-wrap"><table class="rc-adv-ex-table is-wide"><thead><tr>' + (showMaker ? U.sortHeader(table, "manufacturer", "Manufacturer", false, sort) : "") +
        U.sortHeader(table, "part_number", "Part number", false, sort) + U.sortHeader(table, "item", "Item", false, sort) + U.sortHeader(table, "quoted", "Quoted requests", true, sort) +
        U.sortHeader(table, "awarded", "Awarded requests", true, sort) + U.sortHeader(table, "awarded_qty", "Awarded qty", true, sort) + U.sortHeader(table, "value", "Awarded value", true, sort) + "</tr></thead><tbody>" +
        shown.map(function (p) {
          var openPart = sample ? ' tabindex="-1"' : ' data-act="part" data-part="' + attr(p.key) + '" data-label="' + attr(p.part_number || p.item) + '"';
          return "<tr>" + (showMaker ? '<td class="is-muted">' + (p.manufacturerName ? esc(p.manufacturerName) : '<span class="rc-adv-ex-not-recorded">Manufacturer not recorded</span>') + "</td>" : "") +
            '<th scope="row">' + (p.part_number ? '<button type="button" class="rc-adv-ex-link is-strong"' + openPart + ">" + esc(p.part_number) + "</button>" : '<span class="rc-adv-ex-not-recorded">Part number not recorded</span>') + "</th>" +
            '<td class="is-muted">' + (p.part_number ? esc(p.item) : '<button type="button" class="rc-adv-ex-link"' + openPart + ">" + esc(p.item) + "</button>") + "</td>" +
            '<td class="is-numeric">' + cnt(p, p.quoted, p.quotedList, false) + '</td><td class="is-numeric">' + cnt(p, p.awarded, p.awardedList, true) + '</td><td class="is-numeric">' + (p.awarded > 0 ? count(p.qty) : NO) + '</td><td class="ph-no-capture fs-exclude is-numeric"><strong>' + (p.awarded === 0 ? NO : usd(p.value)) + "</strong></td></tr>";
        }).join("") + "</tbody></table></div>";
    }
    var controls = e.parts.length ? '<div class="rc-adv-ex-controls"><label class="rc-adv-ex-field">Find a part<input type="search" class="rc-adv-ex-search" placeholder="Part number or item" value="' + attr(q) + '" data-search="' + table + '"' + (sample ? ' tabindex="-1"' : "") + "></label>" +
      '<button type="button" class="rc-adv-ex-button is-small"' + (sample ? ' tabindex="-1"' : ' data-act="export"') + ">Export your lines</button></div>" : "";
    return '<section class="rc-adv-ex-card is-flush"><div class="rc-adv-ex-head"><div class="rc-adv-ex-titles"><h3 class="rc-adv-ex-h3">Parts you quote and win' + sampleTag + "</h3>" +
      (e.parts.length ? '<p class="rc-adv-ex-meta">' + count(e.parts.length) + (e.parts.length === 1 ? " part" : " parts") + ". Each row summarizes that part's full history in this view.</p>" : "") + "</div>" + controls + "</div>" + body + "</section>";
  }
  function entityScreen(entry) {
    var e = M.entity(scope(), entry.dim, entry.key);
    if (e.fig.quoted === 0) {
      var back = { buyer: "See all buyers", manufacturer: "See all manufacturers", category: "See all categories" };
      return '<div class="rc-adv-ex-statement" role="status"><p class="rc-adv-ex-statement-title">No quotes for ' + esc(entry.label) + ' in this period.</p><button type="button" class="rc-adv-ex-button is-primary" data-act="popto" data-index="0">' + back[entry.dim] + "</button></div>";
    }
    CURRENT_EXPORT = e;
    return '<section class="rc-adv-ex">' + entityBody(e, false) + "</section>";
  }
  var CURRENT_EXPORT = null;

  // ── Part history ───────────────────────────────────────────────────────────────────────────
  function partScreen(entry) {
    var h = M.partHistory(scope(), entry.part);
    var awarded = h.rows.filter(function (r) { return r.award === "awarded"; });
    var rows = S.partFilter === "awarded" ? awarded : h.rows;
    var identity = (h.manufacturerName || "Manufacturer not recorded") + " \u00b7 " + (h.part_number || "Part number not recorded") + " \u00b7 1 each \u00b7 " + h.uom + " \u00b7 USD";
    var seg = function (key, label) {
      var on = S.partFilter === key;
      return '<button type="button" class="rc-insights-segment' + (on ? " is-active" : "") + '" aria-pressed="' + on + '" data-act="part-filter" data-value="' + key + '">' + label + "</button>";
    };
    var awardLabel = { awarded: "Awarded", not_awarded: "Not awarded", pending: "Pending" };
    var requestLabel = { won: "Request: awarded", partial: "Request: partial award", lost: "Request: not awarded", pending: "Request: pending" };
    var title = (h.rows.length === 1 ? "1 quote" : count(h.rows.length) + " quotes") + " \u00b7 " + (h.part_number || h.item);
    var table = rows.length === 0 ? '<p class="rc-insights-detail-empty">No quotes match this filter.</p>'
      : '<div class="rc-insights-table-wrap"><table class="rc-table rc-insights-table rc-insights-detail-table"><thead><tr><th scope="col">Date / your quote</th><th scope="col">Buyer</th><th scope="col" class="is-numeric">Requested</th><th scope="col" class="is-numeric">Your unit price</th><th scope="col" class="is-numeric">Quoted lead time</th><th scope="col">Your line award</th></tr></thead><tbody>' +
        rows.map(function (r) {
          return '<tr><th scope="row"><span class="rc-insights-detail-stack"><span>' + U.date(r.day) + '</span><span class="rc-insights-detail-sub">' + U.requestId(r.req) + "</span></span></th><td>" + esc(M.BUYER[r.req.buyer].name) + '</td><td class="is-numeric">' + count(r.qty) + " " + esc(h.uom) +
            '</td><td class="ph-no-capture fs-exclude is-numeric">' + (r.price === null ? NO : unit(r.price)) + '</td><td class="is-numeric">' + (r.lead === null ? NO : r.lead + (r.lead === 1 ? " day" : " days")) +
            '</td><td><span class="rc-insights-detail-stack"><span class="rc-insights-detail-strong">' + awardLabel[r.award] + '</span><span class="rc-insights-detail-sub">' + requestLabel[r.request] + "</span></span></td></tr>";
        }).join("") + "</tbody></table></div>";
    return '<div class="rc-insights-detail"><div class="rc-insights-detail-identity"><strong class="rc-insights-detail-identity-name">' + esc(h.item) + '</strong><span class="rc-insights-detail-identity-line">' + esc(identity) + '</span><span class="rc-insights-detail-meta">Quotes for the same manufacturer, part, specification, pack, unit and currency. Quantities and commercial terms can differ.</span></div>' +
      '<section class="rc-insights-detail-card is-flush" aria-label="Your quotes and awards"><div class="rc-insights-detail-card-head"><div class="rc-insights-detail-card-copy"><h3 class="rc-insights-detail-card-title">Your quotes and awards</h3><span class="rc-insights-detail-card-sub">' + count(h.rows.length) + (h.rows.length === 1 ? " quote line" : " quote lines") + " \u00b7 open a bid to review the requested items</span></div>" +
      '<div class="rc-insights-detail-filter"><div class="rc-insights-segmented" role="group" aria-label="Show">' + seg("all", "All history " + count(h.rows.length)) + seg("awarded", "Awarded " + count(awarded.length)) + "</div></div>" +
      '<button type="button" class="rc-insights-detail-link"' + openRecordsAttr(h.rows.map(function (r) { return r.req; }), title) + ">View " + U.requests(h.rows.length) + "</button></div>" + table + "</section></div>";
  }

  // ── Pricing tab ────────────────────────────────────────────────────────────────────────────
  var LOST_GETTERS = {
    manufacturer: function (p) { return p.manufacturerName || "\uffff"; }, part: function (p) { return p.part_number || p.item; }, times_quoted: function (p) { return p.times; },
    usual_price: function (p) { return p.usual; }, not_won_at: function (p) { return p.notWonAt[p.notWonAt.length - 1]; }, requests_not_won: function (p) { return p.requests; }, above_usual_by: function (p) { return p.above; },
  };
  var REPEAT_GETTERS = {
    manufacturer: function (p) { return p.manufacturerName; }, part: function (p) { return p.part_number; }, times_quoted: function (p) { return p.times; }, usual_price: function (p) { return p.usual; },
    won_at: function (p) { return p.wonAt.length ? p.wonAt[p.wonAt.length - 1] : null; }, not_won_at: function (p) { return p.notWonAt.length ? p.notWonAt[p.notWonAt.length - 1] : null; },
    last_quote: function (p) { return p.lastDay; }, last_vs_usual: function (p) { return p.vsUsual; },
  };
  function searchBox(table, sample) {
    return '<div class="rc-adv-ex-controls"><label class="rc-adv-ex-field">Find a part<input type="search" class="rc-adv-ex-search" placeholder="Part number or item" value="' + attr(S.search[table] || "") + '" data-search="' + table + '"' + (sample ? ' tabindex="-1"' : "") + "></label></div>";
  }
  function matchesPart(p, q) {
    var n = (q || "").trim().toLowerCase();
    return !n || [p.part_number || "", p.item, p.manufacturerName || ""].join(" ").toLowerCase().indexOf(n) >= 0;
  }
  function tableCard(title, table, total, empty, rowsHtml, note, sample) {
    var sampleTag = sample ? '<span class="rc-tag rc-adv-sample-tag" aria-hidden="true">Sample</span>' : "";
    var body = total === 0 ? '<p class="rc-adv-ex-pad rc-adv-ex-statement-body">' + empty + "</p>"
      : rowsHtml === null ? '<p class="rc-adv-ex-pad rc-adv-ex-statement-body">No parts match \u201c' + esc((S.search[table] || "").trim()) + "\u201d.</p>" : '<div class="rc-adv-ex-table-wrap">' + rowsHtml + "</div>";
    return '<section class="rc-adv-ex-card is-flush"><div class="rc-adv-ex-head"><div class="rc-adv-ex-titles"><h3 class="rc-adv-ex-h3">' + title + sampleTag + "</h3></div>" + (total > 0 ? searchBox(table, sample) : "") + "</div>" + body +
      (note && total > 0 ? '<p class="rc-adv-ex-pad rc-adv-ex-meta">' + note + "</p>" : "") + "</section>";
  }
  function pricingView(data, sample) {
    var lostSort = sortOf("lost-above", { key: "above_usual_by", dir: "desc" });
    var repSort = sortOf("repeats", { key: "last_vs_usual", dir: "desc" });
    var lost = U.sortRows(data.lostAbove, lostSort, LOST_GETTERS).filter(function (p) { return matchesPart(p, S.search["lost-above"]); });
    var reps = U.sortRows(data.repeats, repSort, REPEAT_GETTERS).filter(function (p) { return matchesPart(p, S.search.repeats); });
    var open = !sample;
    var lostTable = lost.length ? '<table class="rc-adv-ex-table is-wide"><thead><tr>' + U.sortHeader("lost-above", "manufacturer", "Manufacturer", false, lostSort) + U.sortHeader("lost-above", "part", "Part number", false, lostSort) + "<th scope=\"col\">Item</th>" +
      U.sortHeader("lost-above", "times_quoted", "Times quoted", true, lostSort) + U.sortHeader("lost-above", "usual_price", "Your usual price", true, lostSort) + U.sortHeader("lost-above", "not_won_at", "Not won at", true, lostSort) +
      U.sortHeader("lost-above", "requests_not_won", "Requests not won", true, lostSort) + U.sortHeader("lost-above", "above_usual_by", "Above usual by", true, lostSort) + "</tr></thead><tbody>" + lostAboveRows(lost, open) + "</tbody></table>" : null;
    var prices = function (xs) { return xs.length ? xs.map(unit).join(", ") : NO; };
    var repTable = reps.length ? '<table class="rc-adv-ex-table is-wide"><thead><tr>' + U.sortHeader("repeats", "manufacturer", "Manufacturer", false, repSort) + U.sortHeader("repeats", "part", "Part number", false, repSort) + '<th scope="col">Item</th>' +
      U.sortHeader("repeats", "times_quoted", "Times quoted", true, repSort) + '<th scope="col" class="is-numeric">Your price range</th>' + U.sortHeader("repeats", "usual_price", "Your usual price", true, repSort) +
      U.sortHeader("repeats", "won_at", "Won at", true, repSort) + U.sortHeader("repeats", "not_won_at", "Not won at", true, repSort) + U.sortHeader("repeats", "last_quote", "Last quote", true, repSort) + U.sortHeader("repeats", "last_vs_usual", "vs your usual price", true, repSort) + "</tr></thead><tbody>" +
      reps.map(function (p) {
        var above = p.position === "above";
        return "<tr" + (above ? ' class="is-highlight"' : "") + ">" + partCells(p, open) + '<td class="is-numeric">' + count(p.times) + '</td><td class="ph-no-capture fs-exclude is-numeric">' + (unit(p.min) === unit(p.max) ? unit(p.min) : unit(p.min) + "\u2013" + unit(p.max)) + '</td><td class="ph-no-capture fs-exclude is-numeric">' + (p.usual === null ? NO : unit(p.usual)) +
          '</td><td class="ph-no-capture fs-exclude is-numeric">' + prices(p.wonAt) + '</td><td class="ph-no-capture fs-exclude is-numeric">' + prices(p.notWonAt) + '</td><td class="ph-no-capture fs-exclude is-numeric">' + unit(p.last) + " on " + U.date(p.lastDay) +
          '</td><td class="is-numeric">' + (above ? '<span class="rc-adv-sr-only">Above your usual price </span>' : "") + (p.position === "same" ? "same" : p.vsUsual === null ? NO : U.vsUsual(p.vsUsual)) + "</td></tr>";
      }).join("") + "</tbody></table>" : null;
    var s = data.summary;
    if (data.repeats.length === 0 && data.lostAbove.length === 0) {
      return '<section class="rc-adv-ex"><div class="rc-adv-ex-statement"><p class="rc-adv-ex-statement-title">Not enough repeat quotes to compare yet</p><p class="rc-adv-ex-statement-body">We compare each part with your own earlier quotes of it, and you haven\'t quoted any part more than once in this period.</p></div>' + (data.pattern || "") + "</section>";
    }
    return '<section class="rc-adv-ex">' + (s.parts > 0 ? '<p class="rc-adv-ex-statement-body">' + esc(repeatSummaryText(s)) + "</p>" : "") +
      tableCard("Parts you lost above your usual price", "lost-above", data.lostAbove.length, s.withUsual > 0 ? "None in this period." : "Not enough history yet to know your usual price.", lostTable, "Times quoted counts the quote not won and your quotes of the same part in the 12 months before it. That is the history your usual price is based on.", sample) +
      tableCard("Your repeat parts", "repeats", data.repeats.length, "You haven't quoted the same part twice in this period.", repTable, null, sample) + (data.pattern || "") + "</section>";
  }
  function pricingScreen() {
    var sc = M.scope(win(), null);
    var g = M.groups(sc);
    var rp = M.repeatParts(sc, S.pricingManufacturer);
    var lostAbove = M.lostAboveParts(g.members("pricing"), S.pricingManufacturer);
    var pattern = g.pricingMode === "pattern" && S.pricingManufacturer === null ? '<div class="rc-adv-ex-card">' + pricingPatternBody(g.closed, g.members("pricing"), false) + "</div>" : null;
    return pricingView({ repeats: rp.rows, lostAbove: lostAbove, summary: rp.summary, pattern: pattern }, false);
  }

  // ── Free: locked tabs drawn from the product's fixed sample ────────────────────────────────
  var FS = D.free_sample;
  function sampleRows(by) {
    return FS.explore[by].map(function (r) {
      var unknown = r[0] === "__unknown__";
      var row = { key: unknown ? M.UNKNOWN : r[0].toLowerCase(), name: unknown ? (by === "manufacturer" ? "Manufacturer not recorded" : "Unclassified") : r[0], unknown: unknown,
        quoted: r[1], closed: r[2], won: r[3], value: r[4], valueKnown: r[5], win_rate: r[2] ? r[3] / r[2] : null, list: [], closedList: [] };
      if (r[6]) { row.cancellations = { invited: r[6][0], canceled: r[6][1], withQuote: r[6][2], rate: r[6][3] ? r[6][1] / r[6][0] : null }; }
      return row;
    });
  }
  function split(total, weights) {
    var sum = weights.reduce(function (a, b) { return a + b; }, 0);
    if (sum === 0) { return weights.map(function () { return 0; }); }
    var exact = weights.map(function (w) { return (total * w) / sum; });
    var shares = exact.map(Math.floor);
    var order = exact.map(function (v, i) { return { i: i, rem: v - Math.floor(v) }; }).sort(function (a, b) { return b.rem - a.rem || a.i - b.i; });
    var left = total - shares.reduce(function (a, b) { return a + b; }, 0);
    for (var k = 0; k < order.length && left > 0; k += 1) { shares[order[k].i] += 1; left -= 1; }
    return shares;
  }
  function sampleEntity(by, row) {
    var buyers = FS.explore.buyer;
    var catalog;
    if (by === "manufacturer") { catalog = FS.catalog.filter(function (c) { return c[0] === row.name; }); }
    else if (by === "category") { catalog = FS.catalog.filter(function (c) { return c[3] === row.name; }); }
    else {
      var idx = Math.max(0, buyers.findIndex(function (b) { return b[0] === row.name; }));
      catalog = [0, 1, 2, 3, 4].map(function (o) { return FS.catalog[(2 * idx + o) % FS.catalog.length]; });
    }
    var quoted = split(row.quoted, catalog.map(function (_, i) { return catalog.length - i; }));
    var awarded = split(row.won, quoted);
    var values = split(row.value, awarded);
    var parts = catalog.map(function (c, i) {
      return { key: "s" + i, part_number: c[1], item: c[2], manufacturerName: c[0], quoted: quoted[i], awarded: awarded[i], qty: awarded[i] * c[4], value: values[i], quotedList: [], awardedList: [] };
    }).filter(function (p) { return p.quoted > 0; });
    var weights = [4, 3, 2, 1, 1];
    var closed = split(row.closed, weights);
    var won = split(row.won, closed);
    var keys = ["0-7", "8-14", "15-30", "31+", "missing"];
    return { by: by, key: row.key, name: row.name, sample: true,
      fig: { quoted: row.quoted, pending: row.quoted - row.closed, closed: row.closed, won: row.won, value: row.value, list: [], wonList: [], closedList: [] },
      lead: { total: row.quoted, known: row.quoted - closed[4], buckets: keys.map(function (k, i) { return { bucket: k, closed: closed[i], won: won[i], list: [] }; }) },
      parts: parts, cancellations: row.cancellations || null };
  }
  function sampleBanner(body) {
    return '<div class="rc-adv-banner rc-adv-sample-banner" role="note"><div class="rc-adv-sample-banner-text"><strong class="rc-adv-sample-banner-title">This is sample data, not your results.</strong><span>' + esc(body) + '</span></div><button type="button" class="rc-btn-primary rc-adv-primary rc-adv-sample-banner-action" data-act="plans">View Pro plans</button></div>';
  }
  function freeDimension(dim) {
    var rows = sampleRows(dim);
    if (S.sampleEntity) {
      var row = rows.find(function (r) { return r.key === S.sampleEntity; });
      var e = sampleEntity(dim, row);
      var detailBody = { buyer: "With Pro, you get this view for each of your buyers.", manufacturer: "With Pro, you get this view for each of your manufacturers.", category: "With Pro, you get this view for each of your categories." };
      var backLabel = { buyer: "Back to sample buyers", manufacturer: "Back to sample manufacturers", category: "Back to sample categories" };
      return '<div class="rc-adv-sample">' + sampleBanner(detailBody[dim]) + '<div class="rc-adv-sample-block" role="region" aria-label="Sample data"><div class="rc-adv-sample-head"><button type="button" class="rc-adv-ex-link is-small" data-act="sample-back"><span aria-hidden="true">\u2190</span>&nbsp;' + backLabel[dim] + "</button></div>" +
        '<div class="rc-adv-sample-illustration" inert="" aria-hidden="true"><section class="rc-adv-ex"><h3 class="rc-adv-sample-name">' + esc(row.name) + "</h3>" + entityBody(e, true) + "</section></div></div></div>";
    }
    var body = SAMPLE_BODY[dim];
    if (dim === "buyer") {
      var n = M.explore(scope(), "buyer").length;
      if (n > 0) { body = "You quoted " + count(n) + (n === 1 ? " buyer in this period. With Pro, this tab shows your results for that buyer." : " buyers in this period. With Pro, this tab shows your results for each of them."); }
    }
    return '<div class="rc-adv-sample">' + sampleBanner(body) + '<div class="rc-adv-sample-block" role="region" aria-label="Sample data"><div class="rc-adv-sample-head"><span class="rc-tag rc-adv-sample-tag" aria-hidden="true">Sample</span></div><section class="rc-adv-ex is-list">' +
      exploreTable(dim, rows, null, "sample-" + dim, true) + exploreNotes(dim, rows, null, null) + "</section></div></div>";
  }
  function freePricing() {
    var mk = function (c) {
      return { key: "s" + c[1], part_number: c[1], item: c[2], manufacturerName: c[0] };
    };
    var lostAbove = FS.lost_above.map(function (r) { return Object.assign(mk(r), { times: r[3], usual: r[4], notWonAt: r[5], requests: r[6], above: r[7] }); });
    var repeats = FS.repeats.map(function (r) { return Object.assign(mk(r), { times: r[3], min: r[4], max: r[5], usual: r[6], wonAt: r[7], notWonAt: r[8], last: r[9], lastDay: r[10], position: r[11], vsUsual: r[12] }); });
    var summary = { parts: repeats.length, kept: FS.pricing_summary.kept, lower: FS.pricing_summary.lower, higher: FS.pricing_summary.higher,
      above: repeats.filter(function (p) { return p.position === "above"; }).length, withUsual: repeats.filter(function (p) { return p.usual !== null; }).length };
    return '<div class="rc-adv-sample">' + sampleBanner(SAMPLE_BODY.pricing) + '<div class="rc-adv-sample-block" role="region" aria-label="Sample data"><div class="rc-adv-sample-illustration" inert="" aria-hidden="true">' +
      pricingView({ repeats: repeats, lostAbove: lostAbove, summary: summary, pattern: null }, true) + "</div></div></div>";
  }
  function freeGroupPanel(group) {
    var G = FS.groups;
    var body;
    if (group === "lines") {
      body = linesBody(G.lines.map(function (r) { return { key: "s", manufacturerName: r[0], part_number: r[1], item: r[2], requests: r[3] }; }), false);
    } else if (group === "pricing") {
      var rows = G.pricing.buckets.map(function (b) { return { bucket: b[0], closed: b[2], won: b[3], list: [] }; });
      var compared = rows.slice(0, 4);
      var lost = FS.lost_above.map(function (r) { return { key: "s", manufacturerName: r[0], part_number: r[1], item: r[2], times: r[3], usual: r[4], notWonAt: r[5], requests: r[6], above: r[7] }; });
      body = pricingPatternHtml(compared, compared.reduce(function (s, b) { return s + b.closed; }, 0), rows[4].closed, rows.reduce(function (s, b) { return s + b.closed; }, 0), lost, true);
    } else if (group === "lead") {
      var lrows = G.lead.buckets.map(function (b) { return { bucket: b[0], closed: b[2], won: b[3], list: [] }; });
      var rec = G.lead.reconcile;
      body = '<div class="rc-adv-panel-body"><span class="rc-adv-strong">How your quoted delivery relates to winning, across ' + U.closedRequests(lrows.reduce(function (s, b) { return s + b.closed; }, 0)) + "</span>" + bucketTable("Quoted delivery vs requested date", lrows, DELIVERY_LABEL, ["late_1_7", "late_8_plus"], true) +
        '<p class="rc-adv-reconcile">Why only ' + G.lead.group_count + " here: your quoted delivery was later than the buyer's requested date on " + rec[0] + " closed requests, and " + rec[1] + " of them weren't awarded. " + rec[2] + " of those also had unquoted lines or a part priced above your usual price, so the bar counts them in that earlier group instead. Each request appears in one group only.</p></div>";
    } else {
      body = OTHER_BODY;
    }
    return '<div id="bp-analysis" role="region" aria-labelledby="bp-analysis-heading" class="rc-adv-panel"><div class="rc-adv-panel-head"><div class="rc-adv-panel-titles"><h4 id="bp-analysis-heading" tabindex="-1" class="rc-adv-panel-title">' + GROUP_LABEL[group] + '</h4><span class="rc-adv-panel-sub">Detailed analysis</span></div></div>' +
      '<div class="rc-adv-sample">' + sampleBanner(SAMPLE_GROUP_BODY[group]) + '<div class="rc-adv-sample-block" role="region" aria-label="Sample data"><div class="rc-adv-sample-head"><span class="rc-tag rc-adv-sample-tag" aria-hidden="true">Sample</span></div><div class="rc-adv-sample-illustration" inert="" aria-hidden="true">' + body + "</div></div></div></div>";
  }

  // ── Overlays: records drawer, popovers, plans dialog, toast ────────────────────────────────
  var DECISION = { won: "Awarded", lost: "Not awarded", pending: "Pending" };
  var RECORD_GETTERS = {
    request: function (r) { return r.buyer_rfq; }, date: function (r) { return r.quote.submitted; }, buyer: function (r) { return M.BUYER[r.buyer].name; },
    outcome: function (r) { return DECISION[r.quote.decision]; }, value: function (r) { return r.quote.decision === "won" ? M.facts(r).value : null; },
  };
  function drawerHtml() {
    var d = S.drawer;
    if (!d) { return ""; }
    var sort = d.sort || { key: "date", dir: "desc" };
    var rows = U.sortRows(d.list, sort, RECORD_GETTERS);
    var total = rows.length;
    var page = rows.slice(d.offset, d.offset + 100);
    var buyerText = scopedBuyer() === null ? "All buyers" : M.BUYER[scopedBuyer()].name;
    var head = "<tr>" + [["request", "Request", false], ["date", "Date", false], ["buyer", "Buyer", false], ["outcome", "Outcome", false], ["value", "Awarded value", true]].map(function (c) { return U.sortHeader("drawer", c[0], c[1], c[2], sort); }).join("") + "</tr>";
    var body = page.length === 0 ? '<tr><td colspan="5">No requests in this scope.</td></tr>' : page.map(function (r) {
      var f = M.facts(r);
      return '<tr><th scope="row" class="rc-adv-records-request"><span class="rc-adv-records-id">' + U.requestId(r) + '</span><span class="rc-adv-muted">' + esc(r.title) + '</span></th><td class="rc-adv-records-date">' + U.date(f.day) + "</td><td>" + esc(M.BUYER[r.buyer].name) + "</td><td>" + DECISION[f.decision] + '</td><td class="ph-no-capture fs-exclude is-numeric">' + (f.decision === "won" ? usd(f.value) : NO) + "</td></tr>";
    }).join("");
    var pager = total > 100 ? '<div class="rc-adv-drawer-pager"><span class="rc-adv-muted">Showing ' + count(d.offset + 1) + "\u2013" + count(Math.min(total, d.offset + 100)) + " of " + count(total) + '</span><button type="button" class="rc-adv-button" data-act="drawer-page" data-dir="-1"' + (d.offset === 0 ? " disabled" : "") + '>Previous</button><button type="button" class="rc-adv-button" data-act="drawer-page" data-dir="1"' + (d.offset + 100 >= total ? " disabled" : "") + ">Next</button></div>" : "";
    return '<div data-state="open" data-slot="sheet-overlay" class="fixed inset-0 z-50 bg-black/50" aria-hidden="true" data-act="drawer-close"></div>' +
      '<div role="dialog" data-state="open" data-slot="sheet-content" aria-modal="true" aria-labelledby="rc-adv-drawer-title" class="bg-background fixed z-50 flex flex-col gap-4 shadow-lg inset-y-0 right-0 h-full w-3/4 border-l sm:max-w-sm rc-tokens rc-theme-light rc-insights-drawer rc-adv-drawer">' +
      '<div data-slot="sheet-header" class="flex flex-col gap-1.5 p-4 rc-adv-drawer-head"><div class="rc-adv-drawer-titles"><h2 id="rc-adv-drawer-title" data-slot="sheet-title" class="text-foreground font-semibold rc-adv-drawer-title" tabindex="-1">' + esc(d.title) + '</h2><p data-slot="sheet-description" class="text-muted-foreground text-sm rc-adv-drawer-sub">' + esc(buyerText + " \u00b7 " + periodName() + " \u00b7 snapshot " + snapshotText()) + '</p></div><button type="button" class="rc-adv-button" data-act="drawer-close">Close</button></div>' +
      '<p class="rc-adv-drawer-note">Open a request to see its requested items and your own quote.</p><div class="rc-adv-drawer-body"><table class="rc-adv-table rc-adv-records-table"><thead>' + head + "</thead><tbody>" + body + "</tbody></table>" + pager + "</div></div>";
  }

  function popoverShell(cls, label, inner) {
    return '<div class="proto-popper" data-popper=""><div role="dialog" data-state="open" data-slot="popover-content" aria-label="' + attr(label) + '" class="bg-popover text-popover-foreground z-50 w-72 rounded-md border p-4 shadow-md outline-hidden rc-tokens rc-theme-light ' + cls + '">' + inner + "</div></div>";
  }
  function selectorPopover() {
    var model = selectorModel();
    var q = (S.popover.query || "").toLowerCase();
    var opts = [{ value: null, label: model.allLabel }].concat(model.options).filter(function (o) { return o.value === null || o.label.toLowerCase().indexOf(q) >= 0; });
    var sel = model.selected ? model.selected.value : null;
    return popoverShell("rc-filter-popover rc-adv-crumb-select", model.field, '<div class="rc-filter-search"><input class="rc-filter-search-input" aria-label="' + model.search + '" placeholder="' + model.search + '" type="text" value="' + attr(S.popover.query || "") + '" data-search="__selector"></div>' +
      '<ul class="rc-adv-crumb-options" aria-label="' + model.field + '">' + (opts.length ? opts.map(function (o) {
        var on = o.value === sel;
        return '<li><button type="button" class="rc-adv-crumb-option' + (on ? " is-checked" : "") + '"' + (on ? ' aria-current="true"' : "") + ' data-act="pick" data-value="' + attr(o.value === null ? "" : o.value) + '" data-label="' + attr(o.label) + '"><span class="rc-adv-crumb-option-label">' + esc(o.label) + "</span>" + (on ? U.ICON.check : "") + "</button></li>";
      }).join("") : '<li class="rc-adv-muted">No matches</li>') + "</ul>");
  }
  function periodPopover() {
    var p = S.popover;
    var w = win();
    var from = p.from === undefined ? w.from : p.from;
    var to = p.to === undefined ? w.to : p.to;
    var month = p.month || M.SNAPSHOT.slice(0, 7);
    var months = [prevMonth(month), month];
    var presets = M.PRESETS.map(function (k) {
      var on = S.period.kind === k;
      return '<li><button type="button" class="rc-adv-period-preset' + (on ? " is-active" : "") + '" aria-pressed="' + on + '" data-act="preset" data-kind="' + k + '">' + M.PERIOD_NAME[k] + "</button></li>";
    }).join("");
    var cal = months.map(function (m) { return monthGrid(m, from, to); }).join("");
    return popoverShell("rc-filter-popover rc-adv-period", "Choose a period", '<div class="rc-adv-period-body"><ul class="rc-adv-period-presets" aria-label="Suggested periods">' + presets + "</ul>" +
      '<div class="rc-adv-period-main"><div class="rc-adv-period-fields"><label class="rc-adv-period-field"><span class="rc-adv-period-field-label">Start</span><input class="rc-adv-period-input" max="' + M.SNAPSHOT + '" type="date" value="' + (from || "") + '" data-date="from"></label><label class="rc-adv-period-field"><span class="rc-adv-period-field-label">End</span><input class="rc-adv-period-input" max="' + M.SNAPSHOT + '" type="date" value="' + (to || "") + '" data-date="to"></label></div>' +
      '<div class="rdp-root rc-adv-calendar" lang="en-US" data-mode="range" data-multiple-months="true"><div class="rdp-months"><nav class="rdp-nav" aria-label="Navigation bar"><button type="button" class="rdp-button_previous" aria-label="Go to the Previous Month" data-act="cal-month" data-dir="-1">' + U.ICON.rdpLeft + '</button><button type="button" class="rdp-button_next" aria-label="Go to the Next Month" data-act="cal-month" data-dir="1"' + (month >= M.SNAPSHOT.slice(0, 7) ? ' aria-disabled="true" disabled' : "") + ">" + U.ICON.rdpRight + "</button></nav>" + cal + "</div></div>" +
      "</div></div>" + '<div class="rc-filter-popover-foot"><button type="button" class="rc-filter-cancel" data-act="period-clear">Clear</button><div class="rc-filter-popover-foot-actions"><p class="rc-adv-period-problem" role="alert">' + esc(p.problem || "") + '</p><button type="button" class="rc-filter-apply" data-act="period-apply">Apply</button></div></div>');
  }
  function prevMonth(m) { var y = Number(m.slice(0, 4)); var mo = Number(m.slice(5, 7)) - 1; if (mo < 1) { mo = 12; y -= 1; } return y + "-" + (mo < 10 ? "0" : "") + mo; }
  function nextMonth(m) { var y = Number(m.slice(0, 4)); var mo = Number(m.slice(5, 7)) + 1; if (mo > 12) { mo = 1; y += 1; } return y + "-" + (mo < 10 ? "0" : "") + mo; }
  function monthGrid(m, from, to) {
    var y = Number(m.slice(0, 4)); var mo = Number(m.slice(5, 7));
    var first = new Date(Date.UTC(y, mo - 1, 1));
    var days = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    var lead = first.getUTCDay();
    var cells = [];
    for (var i = 0; i < lead; i += 1) { cells.push('<td class="rdp-day rdp-hidden rdp-outside" role="gridcell"></td>'); }
    for (var d = 1; d <= days; d += 1) {
      var iso = m + "-" + (d < 10 ? "0" : "") + d;
      var cls = ["rdp-day"];
      var selected = from && to && iso >= from && iso <= to;
      if (selected) { cls.push("rdp-selected"); cls.push(iso === from ? "rdp-range_start" : iso === to ? "rdp-range_end" : "rdp-range_middle"); }
      else if (iso === from || iso === to) { cls.push("rdp-selected rdp-range_start"); }
      if (iso === M.SNAPSHOT) { cls.splice(1, 0, "rdp-today"); }
      var disabled = iso > M.SNAPSHOT;
      if (disabled) { cls.push("rdp-disabled"); }
      cells.push('<td class="' + cls.join(" ") + '" role="gridcell"' + (selected ? ' aria-selected="true"' : "") + '><button class="rdp-day_button" type="button"' + (disabled ? " disabled" : ' data-act="cal-day" data-day="' + iso + '"') + ">" + d + "</button></td>");
    }
    while (cells.length % 7) { cells.push('<td class="rdp-day rdp-hidden rdp-outside" role="gridcell"></td>'); }
    var weeks = [];
    for (var k = 0; k < cells.length; k += 7) { weeks.push('<tr class="rdp-week">' + cells.slice(k, k + 7).join("") + "</tr>"); }
    var wd = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map(function (x) { return '<th class="rdp-weekday" scope="col">' + x + "</th>"; }).join("");
    return '<div class="rdp-month"><div class="rdp-month_caption"><span class="rdp-caption_label" role="status" aria-live="polite">' + U.MONTHS_LONG[mo - 1] + " " + y + '</span></div><table role="grid" class="rdp-month_grid"><thead aria-hidden="true"><tr class="rdp-weekdays">' + wd + '</tr></thead><tbody class="rdp-weeks">' + weeks.join("") + "</tbody></table></div>";
  }
  function infoPopover() {
    return '<div class="proto-popper" data-popper=""><div role="dialog" data-state="open" data-slot="popover-content" class="bg-popover text-popover-foreground z-50 w-72 rounded-md border p-4 shadow-md outline-hidden rc-tokens rc-theme-light rc-adv-info-popover">' + S.popover.lines.map(function (l) { return '<p class="rc-adv-info-line">' + esc(l) + "</p>"; }).join("") + "</div></div>";
  }
  function plansHtml() {
    var p = S.plans;
    if (!p) { return ""; }
    var row = function (key, label, price, tag) {
      var on = p.choice === key;
      return '<label class="rc-adv-plans-row is-choice' + (on ? " is-chosen" : "") + '"><input class="rc-insights-option-input" type="radio" value="' + key + '" name="rc-adv-plans-period"' + (on ? " checked" : "") + ' data-plan-choice="' + key + '"><span class="rc-adv-plans-label">' + label + (tag ? '<span class="rc-adv-plans-save">' + tag + "</span>" : "") + '</span><span class="rc-adv-plans-price">' + price + "</span></label>";
    };
    return '<div data-state="open" data-slot="dialog-overlay" class="fixed inset-0 z-50 bg-black/50" aria-hidden="true" data-act="plans-close"></div>' +
      '<div role="dialog" data-state="open" data-slot="dialog-content" aria-modal="true" aria-labelledby="rc-adv-plans-title" class="bg-background fixed top-[50%] left-[50%] z-50 grid w-full max-w-[calc(100%-2rem)] translate-x-[-50%] translate-y-[-50%] gap-4 rounded-lg border p-6 shadow-lg duration-200 outline-none sm:max-w-lg rc-tokens rc-theme-light rc-adv-plans">' +
      '<h2 id="rc-adv-plans-title" data-slot="dialog-title" class="text-lg leading-none font-semibold rc-adv-plans-title" tabindex="-1">Upgrade to Pulse Pro</h2><p data-slot="dialog-description" class="text-muted-foreground text-sm rc-adv-plans-sub">See where you win and where you lose.</p>' +
      '<ul class="rc-adv-plans-highlights"><li class="rc-adv-plans-highlight">Your results by buyer, manufacturer and category</li><li class="rc-adv-plans-highlight">Price history for parts you quote</li><li class="rc-adv-plans-highlight">What to review on requests you lost</li></ul>' +
      '<div class="rc-adv-plans-rows" role="radiogroup" aria-label="Choose a billing period">' + row("monthly", "Monthly", PRICE_MONTHLY + " / month", null) + row("annual", "Annual", PRICE_ANNUAL + " / year", "Save $89") + "</div>" +
      '<p class="rc-adv-plans-note">The Pro upgrade is only for your account, and teammates who want it too should upgrade on their own.</p>' +
      (p.error ? '<p class="rc-adv-plans-error" role="alert">Checkout couldn\'t be opened. Nothing has been charged \u2014 try again.</p>' : "") +
      '<div class="rc-adv-plans-foot"><button type="button" class="rc-adv-button" data-act="plans-close">Close</button><button type="button" class="rc-btn-primary rc-adv-primary" data-act="checkout">Continue to checkout</button></div></div>';
  }

  // ── Render ─────────────────────────────────────────────────────────────────────────────────
  var root = document.getElementById("proto-root");
  var layer = document.getElementById("proto-layer");
  function screenBody() {
    var entry = current();
    if (PLAN === "free" && S.tab !== "overview") {
      return S.tab === "pricing" ? freePricing() : freeDimension(S.tab);
    }
    switch (entry.screen) {
      case "overview": return overviewScreen();
      case "dimension": return dimensionScreen(entry.dim);
      case "entity": return entityScreen(entry);
      case "part": return partScreen(entry);
      default: return pricingScreen();
    }
  }
  function render() {
    RECORD_SETS = {};
    var active = document.activeElement;
    var focusKey = active && active.getAttribute ? active.getAttribute("data-search") : null;
    var caret = focusKey && active.selectionStart;
    root.innerHTML = '<div class="rc-insights rc-insights-advanced">' + header() + tabs() +
      '<div id="rc-adv-insights-panel" role="tabpanel" aria-labelledby="rc-insights-tab-' + S.tab + '" class="rc-adv-panel-region">' + screenHead() + screenBody() + "</div></div>";
    renderLayer();
    if (focusKey && focusKey !== "__selector") {
      var el = root.querySelector('[data-search="' + focusKey + '"]');
      if (el) { el.focus(); try { el.setSelectionRange(caret, caret); } catch (e) { /* type=search */ } }
    }
    if (pendingScroll) {
      var ps = pendingScroll;
      pendingScroll = null;
      if (ps.kind === "forward") {
        window.scrollTo(0, 0);
        var h = root.querySelector("[data-insights-screen-heading]");
        if (h) { h.focus({ preventScroll: true }); }
      } else {
        window.scrollTo(0, ps.scroll);
      }
    }
  }
  function renderLayer() {
    var active = document.activeElement;
    var keepSelectorFocus = active && active.getAttribute && active.getAttribute("data-search") === "__selector";
    var caret = keepSelectorFocus ? active.selectionStart : 0;
    var html = drawerHtml() + plansHtml();
    if (S.popover) {
      html += S.popover.kind === "selector" ? selectorPopover() : S.popover.kind === "period" ? periodPopover() : infoPopover();
    }
    html += S.toast ? '<div class="rc-adv-toast" role="status">' + esc(S.toast) + "</div>" : "";
    layer.innerHTML = html;
    placePopover();
    if (S.popover && S.popover.kind === "selector") {
      var input = layer.querySelector('[data-search="__selector"]');
      if (input && (keepSelectorFocus || S.popover.justOpened)) { input.focus(); try { input.setSelectionRange(caret, caret); } catch (e) { /* noop */ } }
      S.popover.justOpened = false;
    }
    document.body.style.overflow = S.drawer || S.plans ? "hidden" : "";
  }
  function placePopover() {
    var pop = layer.querySelector("[data-popper]");
    if (!pop || !S.popover) { return; }
    var anchor = S.popover.anchor && document.body.contains(S.popover.anchor) ? S.popover.anchor : null;
    if (!anchor) {
      var sel = S.popover.kind === "period" ? '[data-act="period"]' : S.popover.kind === "selector" ? '[data-act="selector"]' : null;
      anchor = sel ? root.querySelector(sel) : null;
    }
    if (!anchor) { return; }
    var r = anchor.getBoundingClientRect();
    pop.style.position = "fixed";
    pop.style.zIndex = "300";
    pop.style.minWidth = "max-content";
    var left = r.left;
    var maxLeft = window.innerWidth - pop.offsetWidth - 8;
    pop.style.left = Math.max(8, Math.min(left, maxLeft)) + "px";
    pop.style.top = (r.bottom + 6) + "px";
    pop.style.maxHeight = (window.innerHeight - r.bottom - 16) + "px";
    pop.style.overflow = "auto";
  }
  window.addEventListener("scroll", function () { if (S.popover) { placePopover(); } }, { passive: true });
  window.addEventListener("resize", function () { if (S.popover) { placePopover(); } });

  var toastTimer = null;
  function toast(msg) {
    S.toast = msg;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { S.toast = null; renderLayer(); }, 4000);
    renderLayer();
  }

  // ── Events ─────────────────────────────────────────────────────────────────────────────────
  function exportCsv() {
    var e = CURRENT_EXPORT;
    if (!e) { return; }
    var lines = [["Request date", "Buyer RFQ", "FM", "Buyer", "Manufacturer", "Part number", "Item", "Requested qty", "UOM", "Your unit price", "Quoted lead time (days)", "Line awarded", "Request outcome"]];
    e.fig.list.forEach(function (r) {
      var f = M.facts(r);
      r.quote.lines.forEach(function (l) {
        var info = M.partInfo(M.lineKey(l));
        if (e.by === "manufacturer" && info.manufacturer !== (e.key === M.UNKNOWN ? null : e.key)) { return; }
        if (e.by === "category" && info.category !== (e.key === M.UNKNOWN ? null : e.key)) { return; }
        lines.push([f.day, r.buyer_rfq, r.fm, M.BUYER[r.buyer].name, info.manufacturerName || "", info.part_number || "", info.item,
          (r.lines.find(function (x) { return M.lineKey(x) === M.lineKey(l); }) || {}).qty, info.uom, l.price === null ? "" : l.price, l.lead === null ? "" : l.lead,
          f.lineAwarded(l) ? "yes" : "no", DECISION[f.decision]]);
      });
    });
    var csv = lines.map(function (row) { return row.map(function (v) { var s = String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(","); }).join("\n");
    var blob = new Blob([csv], { type: "text/csv" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "pulse-insights-lines-" + e.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-" + M.SNAPSHOT + ".csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast("Exported your own lines for this view.");
  }

  function onClick(ev) {
    var el = ev.target.closest("[data-act]");
    if (!el) {
      if (S.popover && !ev.target.closest("[data-popper]")) { S.popover = null; renderLayer(); }
      return;
    }
    var act = el.getAttribute("data-act");
    var popoverWasOpen = S.popover;
    if (act !== "info" && !el.closest("[data-popper]") && S.popover) { S.popover = null; }
    switch (act) {
      case "tab": {
        var tab = el.getAttribute("data-tab");
        if (tab === S.tab && S.stack.length === 1 && !S.sampleEntity) { break; }
        S.drawer = null;
        resetToTab(tab);
        if (el.closest(".rc-adv-ex-card") || el.closest(".rc-adv-panel")) { pendingScroll = { kind: "forward" }; }
        break;
      }
      case "entity":
        push({ screen: "entity", dim: el.getAttribute("data-dim"), key: el.getAttribute("data-key"), label: el.getAttribute("data-label") });
        break;
      case "part":
        push({ screen: "part", part: el.getAttribute("data-part"), label: el.getAttribute("data-label") });
        break;
      case "popto": popTo(Number(el.getAttribute("data-index"))); break;
      case "drop-buyer": S.stack.forEach(function (e) { delete e.buyer; }); break;
      case "records": {
        var set = RECORD_SETS[el.getAttribute("data-set")];
        if (set) { S.drawer = { list: set.list, title: set.title, offset: 0, sort: null, opener: el }; }
        renderLayer();
        var t = layer.querySelector("#rc-adv-drawer-title");
        if (t) { t.focus(); }
        return;
      }
      case "drawer-close": closeDrawer(); return;
      case "drawer-page": S.drawer.offset = Math.max(0, S.drawer.offset + 100 * Number(el.getAttribute("data-dir"))); renderLayer(); return;
      case "sort": {
        var table = el.getAttribute("data-table"); var key = el.getAttribute("data-key");
        var firstDir = { name: "asc", manufacturer: "asc", part: "asc", part_number: "asc", item: "asc", request: "asc", buyer: "asc", outcome: "asc" }[key] || "desc";
        if (table === "drawer") {
          var cur = S.drawer.sort || { key: "date", dir: "desc" };
          S.drawer.sort = cur.key === key ? { key: key, dir: cur.dir === "desc" ? "asc" : "desc" } : { key: key, dir: firstDir };
          S.drawer.offset = 0;
          renderLayer();
          return;
        }
        var prev = S.sorts[table];
        var defaults = { "lost-above": "above_usual_by", repeats: "last_vs_usual" };
        var activeKey = prev ? prev.key : table.indexOf("parts-") === 0 ? "awarded" : defaults[table] || "quoted";
        var activeDir = prev ? prev.dir : "desc";
        S.sorts[table] = activeKey === key ? { key: key, dir: activeDir === "desc" ? "asc" : "desc" } : { key: key, dir: firstDir };
        break;
      }
      case "explore-by": S.exploreBy = el.getAttribute("data-by"); break;
      case "group": S.selectedGroup = el.getAttribute("data-group"); break;
      case "outcomes": S.outcomes[el.getAttribute("data-group")] = el.getAttribute("data-value"); break;
      case "outcomes-toggle": S.outcomes.open = !S.outcomes.open; break;
      case "part-filter": S.partFilter = el.getAttribute("data-value"); break;
      case "export": exportCsv(); return;
      case "info": {
        if (popoverWasOpen && popoverWasOpen.kind === "info" && popoverWasOpen.anchor === el && popoverWasOpen.hover) { popoverWasOpen.hover = false; S.popover = popoverWasOpen; return; }
        if (popoverWasOpen && popoverWasOpen.kind === "info" && popoverWasOpen.anchor === el) { S.popover = null; }
        else { S.popover = { kind: "info", lines: JSON.parse(el.getAttribute("data-lines")), anchor: el }; }
        renderLayer();
        return;
      }
      case "selector":
        S.popover = popoverWasOpen && popoverWasOpen.kind === "selector" ? null : { kind: "selector", query: "", justOpened: true };
        render();
        return;
      case "period":
        S.popover = popoverWasOpen && popoverWasOpen.kind === "period" ? null : { kind: "period" };
        render();
        return;
      case "pick": {
        var v = el.getAttribute("data-value") || null;
        var model = selectorModel();
        S.popover = null;
        if (model.kind === "filter" && model.target === "buyer") { S.buyer = v; }
        else if (model.kind === "filter") { S.pricingManufacturer = v; popTo(0); }
        else if (v === null) { popTo(0); }
        else if (S.stack[1] && S.stack[1].key === v) { popTo(1); }
        else {
          var carried = S.stack[1] && S.stack[1].buyer;
          goForward(function () {
            var e = { screen: "entity", dim: model.dim, key: v, label: el.getAttribute("data-label"), scroll: 0 };
            if (carried) { e.buyer = carried; }
            S.stack = [tabRoot(model.dim), e];
          });
        }
        break;
      }
      case "preset":
        S.period = { kind: el.getAttribute("data-kind") };
        S.popover = null;
        break;
      case "cal-day": {
        var day = el.getAttribute("data-day");
        var p = popoverWasOpen;
        S.popover = p;
        if (p.from === undefined || (p.from && p.to) || day < p.from) { p.from = day; p.to = null; } else { p.to = day; }
        p.problem = null;
        renderLayer();
        return;
      }
      case "cal-month": {
        var pp = popoverWasOpen;
        S.popover = pp;
        var m = pp.month || M.SNAPSHOT.slice(0, 7);
        pp.month = Number(el.getAttribute("data-dir")) < 0 ? prevMonth(m) : nextMonth(m);
        renderLayer();
        return;
      }
      case "period-clear": {
        var pc = popoverWasOpen;
        S.popover = pc;
        pc.from = null; pc.to = null; pc.problem = null;
        renderLayer();
        return;
      }
      case "period-apply": {
        var pa = popoverWasOpen;
        var w = win();
        var from = pa.from === undefined ? w.from : pa.from;
        var to = pa.to === undefined ? w.to : pa.to;
        if (!from || !to) { S.popover = pa; pa.problem = "Choose a start and an end date."; renderLayer(); return; }
        if (to > M.SNAPSHOT) { S.popover = pa; pa.problem = "The data runs to " + snapshotText() + ". Pick an end date on or before it."; renderLayer(); return; }
        if (from > to) { S.popover = pa; pa.problem = "The start date must be on or before the end date."; renderLayer(); return; }
        S.period = { kind: "custom", from: from, to: to };
        S.popover = null;
        break;
      }
      case "clear-filters": S.period = { kind: "last_90" }; S.buyer = null; break;
      case "plans": S.plans = { choice: "monthly", error: false, opener: el }; renderLayer(); return;
      case "plans-close": closePlans(); return;
      case "checkout": S.plans.error = true; renderLayer(); return;
      case "sample-entity": S.sampleEntity = el.getAttribute("data-key"); pendingScroll = { kind: "forward" }; break;
      case "sample-back": S.sampleEntity = null; break;
      default: break;
    }
    render();
  }
  function closeDrawer() {
    var opener = S.drawer && S.drawer.opener;
    S.drawer = null;
    renderLayer();
    if (opener && document.body.contains(opener)) { opener.focus(); }
  }
  function closePlans() {
    S.plans = null;
    renderLayer();
  }
  document.addEventListener("click", onClick);
  document.addEventListener("input", function (ev) {
    var key = ev.target.getAttribute && ev.target.getAttribute("data-search");
    if (key === "__selector") { S.popover.query = ev.target.value; renderLayer(); return; }
    if (key) { S.search[key] = ev.target.value; render(); return; }
    var dateKey = ev.target.getAttribute && ev.target.getAttribute("data-date");
    if (dateKey && S.popover) { S.popover[dateKey] = ev.target.value || null; S.popover.problem = null; }
    var choice = ev.target.getAttribute && ev.target.getAttribute("data-plan-choice");
    if (choice) { S.plans.choice = choice; S.plans.error = false; renderLayer(); }
  });
  document.addEventListener("change", function (ev) {
    var dateKey = ev.target.getAttribute && ev.target.getAttribute("data-date");
    if (dateKey && S.popover) { S.popover[dateKey] = ev.target.value || null; renderLayer(); }
  });
  document.addEventListener("keydown", function (ev) {
    if (ev.key !== "Escape") { return; }
    if (S.popover) { S.popover = null; renderLayer(); return; }
    if (S.drawer) { closeDrawer(); return; }
    if (S.plans) { closePlans(); }
  });
  document.addEventListener("mouseover", function (ev) {
    var el = ev.target.closest && ev.target.closest('[data-act="info"]');
    if (el && (!S.popover || S.popover.anchor !== el) && (!S.popover || S.popover.kind === "info")) {
      S.popover = { kind: "info", lines: JSON.parse(el.getAttribute("data-lines")), anchor: el, hover: true };
      renderLayer();
    }
  });
  document.addEventListener("mouseout", function (ev) {
    var el = ev.target.closest && ev.target.closest('[data-act="info"]');
    if (el && S.popover && S.popover.hover && S.popover.anchor === el && !el.contains(ev.relatedTarget)) { S.popover = null; renderLayer(); }
  });

  render();
})();
