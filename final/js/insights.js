/* Insights: figures under the shared filters, labels, comparisons, the "Worth a look" lists and request lists. */
(function () {
  "use strict";
  var M = window.PROTO_MODEL;
  var D = M.D;
  var DAY = 86400000;
  var UNKNOWN = M.UNKNOWN;
  var FLAG = window.PROTO_FLAG;

  var STATE_NAME = { GA: "Georgia", IN: "Indiana", KY: "Kentucky", LA: "Louisiana", MI: "Michigan", MN: "Minnesota", NC: "North Carolina", NY: "New York", OH: "Ohio", PA: "Pennsylvania", SC: "South Carolina", TN: "Tennessee", TX: "Texas", WI: "Wisconsin" };
  var LOCATIONS = Object.keys(STATE_NAME).filter(function (s) { return D.requests.some(function (r) { return r.ship_to === s; }); })
    .sort(function (a, b) { return STATE_NAME[a].localeCompare(STATE_NAME[b]); });

  // Thresholds, in one place.
  var ABOVE = 1.03;          // a part counts as above the usual price only when more than 3% above it
  var CMP_MIN = 30;          // a win-rate comparison needs 30+ closed quotes on each side
  var CMP_GAP = 0.10;        // and a gap of 10+ points
  var EXT_MIN = 20;          // highest/lowest line: both rows need 20+ closed
  var RATE_MIN = 5;          // a win rate needs 5+ closed
  var SOON_DAYS = 3;
  var RECENT = 60;           // a lesson counts as recent with an example from the last 60 days of the period
  var LINES_MIN = 3; var LINES_SHARE = 0.10;

  var INFO = {};
  function info(key) { return INFO[key] || (INFO[key] = M.partInfo(key)); }
  function keyOf(line) { return M.lineKey(line); }
  function lineMfr(line) { return info(keyOf(line)).manufacturer || UNKNOWN; }
  function lineCat(line) { return info(keyOf(line)).category || UNKNOWN; }
  /** A request has one category, as in Fairmarkit (2-digit UNSPSC): the most common one among its lines, the first on a tie. */
  function reqCat(r) {
    if (r._cat) { return r._cat; }
    var n = {}; var best = null;
    r.lines.forEach(function (l) { var c = lineCat(l); n[c] = (n[c] || 0) + 1; if (best === null || n[c] > n[best]) { best = c; } });
    r._cat = best || UNKNOWN;
    return r._cat;
  }
  function qtyOf(r, line) { return M.requestedQty(r, keyOf(line)); }
  function partLabel(key) { var i = info(key); return i.part_number || i.item; }

  function name(dim, key) {
    if (key === UNKNOWN) { return dim === "manufacturer" ? "Manufacturer not recorded" : "Unclassified"; }
    if (dim === "buyer") { return M.BUYER[key] ? M.BUYER[key].name : key; }
    if (dim === "manufacturer") { return M.MFR[key] ? M.MFR[key].name : key; }
    if (dim === "category") { return M.CATEGORY[key] ? M.CATEGORY[key].name : key; }
    if (dim === "location") { return STATE_NAME[key] || key; }
    if (dim === "part") { return partLabel(key); }
    return key;
  }
  function exists(dim, key) {
    if (dim === "buyer") { return !!M.BUYER[key]; }
    if (dim === "manufacturer") { return !!M.MFR[key]; }
    if (dim === "category") { return !!M.CATEGORY[key]; }
    if (dim === "location") { return LOCATIONS.indexOf(key) >= 0; }
    if (dim === "part") { return key.indexOf("t:") === 0 ? D.requests.some(function (r) { return r.lines.some(function (l) { return keyOf(l) === key; }); }) : !!M.PART[key]; }
    return false;
  }

  // ── Filters ────────────────────────────────────────────────────────────────────────────────
  function merge(f, dim, key) {
    var g = { buyer: f.buyer, mfr: f.mfr, cat: f.cat, loc: f.loc, part: f.part || null };
    var field = { buyer: "buyer", manufacturer: "mfr", category: "cat", location: "loc", part: "part" }[dim];
    if (g[field] && g[field] !== key) { return null; }
    g[field] = key;
    return g;
  }
  function lineOk(f) {
    if (!f.mfr && !f.part) { return null; }
    return function (line) {
      if (f.part && keyOf(line) !== f.part) { return false; }
      if (f.mfr && lineMfr(line) !== f.mfr) { return false; }
      return true;
    };
  }

  // ── One quote under a line filter, with its labels ─────────────────────────────────────────
  function deliveryOf(r, leads) {
    if (!r.requested_delivery) { return { bucket: "no_date", late: null }; }
    var known = leads.length > 0 && leads.every(function (x) { return x !== null && x <= 365; });
    if (!known) { return { bucket: "lead_missing", late: null }; }
    var longest = Math.max.apply(null, leads);
    var promised = Date.parse(r.quote.submitted + ":00Z") + longest * DAY;
    var wanted = Date.parse(r.requested_delivery + "T23:59:00Z");
    var late = Math.ceil((promised - wanted) / DAY);
    return { bucket: late <= 0 ? "on_time" : "late", late: late };
  }
  function view(r, ok) {
    var f = M.facts(r);
    var lines = ok ? r.quote.lines.filter(ok) : r.quote.lines;
    var priced = lines.filter(function (l) { return l.price !== null; });
    var awarded = priced.filter(function (l) { return f.lineAwarded(l); });
    var keys = {};
    priced.forEach(function (l) { keys[keyOf(l)] = true; });
    var ratios = ok ? f.ratios.filter(function (x) { return keys[x.key]; }) : f.ratios;
    var maxRatio = ratios.length ? Math.max.apply(null, ratios.map(function (x) { return x.ratio; })) : null;
    var dl = deliveryOf(r, priced.map(function (l) { return l.lead; }));
    var decision = f.decision === "won" ? (!ok || awarded.length > 0 ? "won" : "lost") : f.decision;
    var unpriced = lines.length - priced.length;
    var sum = function (ls) { return ls.reduce(function (s, l) { return s + l.price * qtyOf(r, l); }, 0); };
    var v = {
      r: r, f: f, day: f.day, decision: decision, closed: decision === "won" || decision === "lost",
      decided: r.quote.decided || r.closes,
      value: ok ? sum(awarded) : f.value, bid: ok ? sum(priced) : f.bid, lines: lines, priced: priced,
      unpriced: unpriced, unquoted: unpriced > 0, ratios: ratios, maxRatio: maxRatio,
      above: maxRatio !== null && maxRatio > ABOVE, delivery: dl.bucket, late: dl.late,
    };
    v.labels = [];
    if (v.unquoted) {
      var miss = lines.filter(function (l) { return l.price === null; });
      v.labels.push({ k: "lines", n: unpriced, item: unpriced === 1 ? info(keyOf(miss[0])).item.split(",")[0] : null, part: unpriced === 1 ? info(keyOf(miss[0])).part_number || null : null });
    }
    if (v.above) { var ab = (maxRatio - 1) * 100; var top = ratios.find(function (x) { return x.ratio === maxRatio; }); v.labels.push({ k: "price", n: ab < 10 ? Math.ceil(ab * 10 - 1e-9) / 10 : Math.round(ab), part: top ? info(top.key).part_number || null : null }); }
    if (dl.bucket === "late") { v.labels.push({ k: "late", n: dl.late }); }
    return v;
  }
  function hasLabel(v, k) { return v.labels.some(function (x) { return x.k === k; }); }
  /** Release 1: one group per lost quote, as on today's page: items not priced, then price above usual, then later delivery, else none. */
  function group(v) { return hasLabel(v, "lines") ? "lines" : hasLabel(v, "price") ? "price" : hasLabel(v, "late") ? "late" : "none"; }

  // ── Scope ──────────────────────────────────────────────────────────────────────────────────
  function scope(f, w) {
    if (f === null) { return { w: w, f: { buyer: null, mfr: null, cat: null, loc: null }, empty: true, quotes: [], views: [], invitations: [] }; }
    var ok = lineOk(f);
    var base = M.scope(w, f.buyer || null);
    var inLoc = function (r) { return (!f.loc || r.ship_to === f.loc) && (!f.cat || reqCat(r) === f.cat); };
    var quotes = base.quotes.filter(function (r) { return inLoc(r) && (!ok || r.quote.lines.some(ok)); });
    var invitations = base.invitations.filter(function (r) { return inLoc(r) && (!ok || r.lines.some(ok)); });
    return { w: w, f: f, ok: ok, quotes: quotes, invitations: invitations, views: quotes.map(function (r) { return view(r, ok); }) };
  }
  function byDecidedDesc(a, b) { return a.decided < b.decided ? 1 : a.decided > b.decided ? -1 : a.r.buyer_rfq < b.r.buyer_rfq ? 1 : -1; }
  function totals(views) {
    var won = views.filter(function (v) { return v.decision === "won"; });
    var lost = views.filter(function (v) { return v.decision === "lost"; });
    return {
      quoted: views.length, won: won, lost: lost, closed: won.concat(lost),
      pending: views.filter(function (v) { return v.decision === "pending"; }),
      nodecision: views.filter(function (v) { return v.decision === "no_decision"; }),
      value: won.reduce(function (s, v) { return s + v.value; }, 0),
    };
  }
  function funnel(sc) {
    var inv = sc.invitations;
    var by = function (s) { return inv.filter(function (r) { return r.status === s; }); };
    return { invitations: inv, noAnswer: by("no_answer"), declined: by("declined"), open: by("open"), canceled: by("canceled") };
  }

  // ── Comparisons, only above the limits ─────────────────────────────────────────────────────
  function comparisons(views) {
    var c = totals(views).closed;
    var won = function (list) { return list.filter(function (v) { return v.decision === "won"; }).length; };
    var pairs = [
      { rule: "lines", A: c.filter(function (v) { return !v.unquoted; }), B: c.filter(function (v) { return v.unquoted; }) },
      { rule: "price", A: c.filter(function (v) { return v.maxRatio !== null && v.maxRatio <= 1.005; }), B: c.filter(function (v) { return v.maxRatio !== null && v.maxRatio > 1.10; }) },
      { rule: "delivery", A: c.filter(function (v) { return v.delivery === "on_time"; }), B: c.filter(function (v) { return v.delivery === "late"; }) },
    ];
    var all = pairs.map(function (p) {
      var a = won(p.A); var b = p.A.length; var cc = won(p.B); var d = p.B.length;
      var ok = b >= CMP_MIN && d >= CMP_MIN && Math.abs(a / b - cc / d) >= CMP_GAP;
      return { rule: p.rule, a: a, b: b, c: cc, d: d, shown: ok, base: b + d };
    });
    return { all: all, shown: all.filter(function (x) { return x.shown; }), closed: c.length };
  }

  // ── Breakdown rows ─────────────────────────────────────────────────────────────────────────
  var LINE_DIMS = { manufacturer: true, part: true };
  function keysOf(r, dim, ok) {
    if (dim === "buyer") { return [r.buyer]; }
    if (dim === "location") { return [r.ship_to]; }
    if (dim === "category") { return [reqCat(r)]; }
    var out = {};
    r.quote.lines.forEach(function (l) {
      if (ok && !ok(l)) { return; }
      if (dim === "part") { if (l.price !== null) { out[keyOf(l)] = true; } return; }
      if (dim === "category") { return; }
      out[lineMfr(l)] = true;
    });
    return Object.keys(out);
  }
  function rowFor(sc, dim, key, rs) {
    var g = merge(sc.f, dim, key);
    var ok = lineOk(g);
    var views = rs.map(function (r) { return view(r, LINE_DIMS[dim] ? ok : sc.ok); });
    var t = totals(views);
    return { dim: dim, key: key, name: name(dim, key), unknown: key === UNKNOWN, quoted: views.length, won: t.won.length, closed: t.closed.length,
      rate: t.closed.length ? t.won.length / t.closed.length : null, value: t.value, views: views, totals: t };
  }
  function rows(sc, dim) {
    var by = {};
    sc.quotes.forEach(function (r) { keysOf(r, dim, sc.ok).forEach(function (k) { (by[k] = by[k] || []).push(r); }); });
    var out = Object.keys(by).map(function (k) { return rowFor(sc, dim, k, by[k]); });
    out.sort(function (a, b) { return (a.unknown - b.unknown) || b.quoted - a.quoted || a.name.localeCompare(b.name); });
    return out;
  }
  function extremes(list) {
    var rated = list.filter(function (x) { return !x.unknown && x.closed >= EXT_MIN; });
    if (rated.length < 2) { return null; }
    var best = rated.slice().sort(function (a, b) { return b.rate - a.rate || b.closed - a.closed; })[0];
    var worst = rated.slice().sort(function (a, b) { return a.rate - b.rate || b.closed - a.closed; })[0];
    if (best === worst || best.rate === worst.rate) { return null; }
    return { best: best, worst: worst };
  }
  function cardScope(f, w, dim, key) { return scope(merge(f, dim, key), w); }

  // ── One part, all dates, no filters: the same count everywhere ────────────────────────────
  var EVER = { from: "2000-01-01", to: M.SNAPSHOT };
  var STATS = {};
  function partStats(key) {
    if (STATS[key]) { return STATS[key]; }
    var rowsOut = [];
    M.QUOTES.forEach(function (r) {
      var l = r.quote.lines.find(function (x) { return keyOf(x) === key; });
      if (!l) { return; }
      var v = view(r, null);
      var res = v.decision === "pending" ? "pending" : v.decision === "no_decision" ? "no_decision" : l.price === null ? "not_priced" : v.f.lineAwarded(l) ? "won" : "lost";
      var own = l.price !== null && l.lead !== null && l.lead !== undefined ? deliveryOf(r, [l.lead]) : { late: null };
      var ratio = v.ratios.find(function (x) { return x.key === key; }) || null;
      rowsOut.push({ v: v, line: l, price: l.price, lead: l.lead, qty: qtyOf(r, l), late: own.late, result: res, usualThen: ratio ? ratio.usual : null, ratio: ratio ? ratio.ratio : null });
    });
    rowsOut.sort(function (a, b) { return a.v.r.quote.submitted < b.v.r.quote.submitted ? 1 : -1; });
    var priced = rowsOut.filter(function (x) { return x.price !== null; });
    var won = priced.filter(function (x) { return x.result === "won"; }).map(function (x) { return x.price; });
    var lost = priced.filter(function (x) { return x.result === "lost"; }).map(function (x) { return x.price; });
    var usual = M.usualPrice(key, M.shiftIso(M.SNAPSHOT, 1));
    STATS[key] = { key: key, info: info(key), rows: rowsOut, count: rowsOut.length, last: priced.length ? priced[0] : null, usual: usual,
      wonMin: won.length ? Math.min.apply(null, won) : null, wonMax: won.length ? Math.max.apply(null, won) : null,
      lostMin: lost.length ? Math.min.apply(null, lost) : null, lostMax: lost.length ? Math.max.apply(null, lost) : null };
    return STATS[key];
  }
  var ALL_PARTS = null;
  function allParts() {
    if (ALL_PARTS) { return ALL_PARTS; }
    var keys = {};
    M.QUOTES.forEach(function (r) { r.quote.lines.forEach(function (l) { keys[keyOf(l)] = true; }); });
    ALL_PARTS = Object.keys(keys).map(partStats).sort(function (a, b) { return partLabel(a.key).localeCompare(partLabel(b.key)); });
    return ALL_PARTS;
  }
  function findParts(q) {
    var n = (q || "").trim().toLowerCase();
    if (!n) { return []; }
    return allParts().filter(function (p) {
      return [p.info.part_number || "", p.info.item, p.info.manufacturerName || ""].join(" ").toLowerCase().indexOf(n) >= 0;
    }).sort(function (a, b) { return b.count - a.count || partLabel(a.key).localeCompare(partLabel(b.key)); });
  }
  function repeatParts() {
    return allParts().filter(function (p) { return p.info.part_number && p.count >= 2; })
      .sort(function (a, b) { return b.count - a.count || partLabel(a.key).localeCompare(partLabel(b.key)); });
  }
  function examplePart() {
    var r = repeatParts();
    return r.length ? r[0] : allParts().find(function (p) { return p.info.part_number; }) || null;
  }

  // ── Parts lost above the usual price ───────────────────────────────────────────────────────
  function lostAbove(views) {
    var by = {};
    // release 1 reads parts above the usual price only from quotes in the price group
    var lostViews = !FLAG("lost") ? totals(views).lost.filter(function (v) { return group(v) === "price"; }) : totals(views).lost;
    lostViews.forEach(function (v) {
      v.ratios.forEach(function (x) {
        if (x.ratio <= ABOVE) { return; }
        var e = by[x.key] = by[x.key] || { key: x.key, views: [], prices: [], above: 0, usual: x.usual, lastDay: "", lastPrice: null, buyer: null };
        if (e.views.indexOf(v) < 0) { e.views.push(v); }
        if (e.prices.indexOf(x.price) < 0) { e.prices.push(x.price); }
        if (x.ratio - 1 > e.above) { e.above = x.ratio - 1; }
        if (v.decided >= e.lastDay) { e.lastDay = v.decided; e.lastSent = v.day; e.usual = x.usual; e.lastPrice = x.price; e.buyer = v.r.buyer; e.lastAbove = x.ratio - 1; }
      });
    });
    Object.keys(by).forEach(function (k) { var at = lostAtOrBelowEver(k); if (at) { by[k].lostAtOrBelow = true; by[k].lostAtOrBelowPrice = at.price; } });
    return Object.keys(by).map(function (k) { var e = by[k]; e.info = info(k); e.prices.sort(function (a, b) { return a - b; }); return e; })
      .sort(function (a, b) { return a.lastDay < b.lastDay ? 1 : a.lastDay > b.lastDay ? -1 : b.above - a.above; });
  }
  /** A part's closed quotes, all dates, in two groups: more than 3% above the usual price at the time, and at or below it. */
  function partSplit(key) {
    var a = { won: 0, closed: 0 }; var b = { won: 0, closed: 0 };
    partStats(key).rows.forEach(function (x) {
      if ((x.result !== "won" && x.result !== "lost") || x.ratio === null) { return; }
      var g = x.ratio > ABOVE ? a : x.ratio <= 1 ? b : null;
      if (!g) { return; }
      g.closed += 1;
      if (x.result === "won") { g.won += 1; }
    });
    return { above: a, below: b };
  }
  /** The one list behind the "Worth a look" price card, the Pricing table, the trial block and the Free lock: parts with a
      lost quote more than 3% above the usual price in the period, that did no better above their usual price than at or
      below it (won / closed, all dates; with no closed quote at or below, listed). Most lost quotes above usual first. */
  function aboveParts(views) {
    return lostAbove(views).map(function (e) {
      e.split = partSplit(e.key);
      e.lostAboveN = e.split.above.closed - e.split.above.won;
      return e;
    }).filter(function (e) {
      var a = e.split.above; var b = e.split.below;
      return !b.closed || a.won / a.closed <= b.won / b.closed;
    }).sort(function (x, y) { return y.lostAboveN - x.lostAboveN || (x.lastDay < y.lastDay ? 1 : x.lastDay > y.lastDay ? -1 : 0); });
  }

  /** The newest quote, at any date, where this part was not won at or below the usual price at the time. */
  function lostAtOrBelowEver(key) {
    var rows = partStats(key).rows;
    for (var i = 0; i < rows.length; i += 1) { var x = rows[i]; if (x.result === "lost" && x.ratio !== null && x.ratio <= 1) { return x; } }
    return null;
  }
  function partsIn(sc) {
    var by = {};
    sc.views.forEach(function (v) {
      v.priced.forEach(function (l) {
        var k = keyOf(l);
        var e = by[k] = by[k] || { key: k, quoted: [], won: [], last: null };
        if (e.quoted.indexOf(v.r) >= 0) { return; }
        e.quoted.push(v.r);
        if (v.f.lineAwarded(l)) { e.won.push(v.r); }
        if (!e.last || v.r.quote.submitted > e.last.r.quote.submitted) {
          e.last = { r: v.r, price: l.price, result: v.decision === "pending" || v.decision === "no_decision" ? v.decision : v.f.lineAwarded(l) ? "won" : "lost" };
        }
      });
    });
    return Object.keys(by).map(function (k) { var e = by[k]; e.info = info(k); return e; })
      .sort(function (a, b) { return b.quoted.length - a.quoted.length || partLabel(a.key).localeCompare(partLabel(b.key)); });
  }

  // ── Little data: fewer than 5 closed quotes ever means the short page ───────────────────────
  var EVER_CLOSED = null;
  function everClosed() {
    if (EVER_CLOSED === null) { EVER_CLOSED = totals(scope({ buyer: null, mfr: null, cat: null, loc: null }, EVER).views).closed.length; }
    return EVER_CLOSED;
  }
  function starter() { return everClosed() < RATE_MIN; }

  // ── Keywords of the supplier's own quotes, past 12 months (item names, most quoted first) ──
  var YEAR = { from: M.shiftIso(M.SNAPSHOT, -364), to: M.SNAPSHOT };
  function kwOf(item) { return String(item).split(",")[0].trim().toLowerCase(); }
  var KW = null;
  function keywords() {
    if (KW) { return KW; }
    var by = {};
    var inYear = function (iso) { var d = iso.slice(0, 10); return d >= YEAR.from && d <= YEAR.to; };
    var add = function (kw, field, r, item) { var e = by[kw] = by[kw] || { kw: kw, label: String(item).split(",")[0].trim(), quotes: [], invited: [], won: [] }; if (e[field].indexOf(r) < 0) { e[field].push(r); } };
    D.requests.forEach(function (r) {
      if (inYear(r.invited)) { r.lines.forEach(function (l) { var it = info(keyOf(l)).item; add(kwOf(it), "invited", r, it); }); }
    });
    M.QUOTES.forEach(function (r) {
      if (!inYear(r.quote.submitted)) { return; }
      var v = view(r, null);
      v.priced.forEach(function (l) { var it = info(keyOf(l)).item; var k = kwOf(it); add(k, "quotes", r, it); if (v.decision === "won" && v.f.lineAwarded(l)) { add(k, "won", r, it); } });
    });
    // one-off items ("Custom ...", "Assorted ...") are not something a supplier would search for
    KW = Object.keys(by).map(function (k) { return by[k]; }).filter(function (e) { return e.quotes.length > 0 && !/^(custom|assorted) /.test(e.kw); })
      .sort(function (a, b) { return b.quotes.length - a.quotes.length || a.kw.localeCompare(b.kw); });
    return KW;
  }

  // ── Invitations ────────────────────────────────────────────────────────────────────────────
  function invitationMatches(r, f) {
    if (!f) { return true; }
    if (f.buyer && r.buyer !== f.buyer) { return false; }
    if (f.loc && r.ship_to !== f.loc) { return false; }
    if (f.cat && reqCat(r) !== f.cat) { return false; }
    var ok = lineOk(f);
    return !ok || r.lines.some(ok);
  }
  function openSoon(f) {
    var last = M.shiftIso(M.SNAPSHOT, SOON_DAYS);
    return D.requests.filter(function (r) { return r.status === "open" && r.closes > M.SNAPSHOT && r.closes <= last && invitationMatches(r, f); })
      .sort(function (a, b) { return a.closes < b.closes ? -1 : a.closes > b.closes ? 1 : a.buyer_rfq < b.buyer_rfq ? -1 : 1; });
  }
  function openInvitations(f, soonOnly) {
    if (soonOnly) { return openSoon(f); }
    return D.requests.filter(function (r) { return r.status === "open" && r.closes > M.SNAPSHOT && invitationMatches(r, f); })
      .sort(function (a, b) { return a.closes < b.closes ? -1 : a.closes > b.closes ? 1 : a.buyer_rfq < b.buyer_rfq ? -1 : 1; });
  }

  // ── Worth a look ───────────────────────────────────────────────────────────────────────────
  /** The supplier's latest priced quote of a part sent before `day`. */
  function lastQuoteBefore(key, day) {
    var rows = partStats(key).rows;
    for (var i = 0; i < rows.length; i += 1) { if (rows[i].price !== null && rows[i].v.day < day) { return rows[i]; } }
    return null;
  }
  /** Open invitations asking for a part number the supplier has quoted before; lost ones first, then soonest to close. */
  function knownInvites(f) {
    var out = [];
    D.requests.forEach(function (r) {
      if (r.status !== "open" || r.closes <= M.SNAPSHOT || !invitationMatches(r, f)) { return; }
      var known = [];
      r.lines.forEach(function (l) {
        if (!l.part) { return; }
        var last = lastQuoteBefore(l.part, r.invited);
        if (last) { known.push({ key: l.part, last: last }); }
      });
      if (!known.length) { return; }
      known.sort(function (a, b) { return (a.last.result === "lost" ? 0 : 1) - (b.last.result === "lost" ? 0 : 1) || (a.last.v.day < b.last.v.day ? 1 : -1); });
      out.push({ r: r, known: known, lost: known[0].last.result === "lost" });
    });
    return out.sort(function (a, b) { return (a.lost ? 0 : 1) - (b.lost ? 0 : 1) || (a.r.closes < b.r.closes ? -1 : a.r.closes > b.r.closes ? 1 : a.r.buyer_rfq < b.r.buyer_rfq ? -1 : 1); });
  }
  var WAIT_FROM = 8; var WAIT_TO = 21;
  /** Quoted requests that closed 8 to 21 days ago and still have no decision; the period doesn't apply. */
  function waiting(f) {
    var from = M.shiftIso(M.SNAPSHOT, -WAIT_TO); var to = M.shiftIso(M.SNAPSHOT, -WAIT_FROM);
    return scope(f, EVER).views.filter(function (v) { return v.decision === "pending" && v.r.closes >= from && v.r.closes <= to; })
      .sort(function (a, b) { return a.r.closes < b.r.closes ? 1 : a.r.closes > b.r.closes ? -1 : a.r.buyer_rfq < b.r.buyer_rfq ? -1 : 1; });
  }
  var SPECIFIC = { price: 0, lines: 1 };
  function worth(sc) {
    var t = totals(sc.views);
    var to = sc.w.to;
    var recentFrom = M.shiftIso(to, -RECENT);
    var now = [];
    var lessons = [];
    var known = !FLAG("known") ? [] : knownInvites(sc.f);
    if (known.length) { now.push({ kind: "known", n: known.length, list: known, spec: null }); }
    var knownIds = {};
    known.forEach(function (x) { knownIds[x.r.id] = true; });
    // invitations closing soon are no longer a card: "Open now" lists every open invitation, on every plan
    var wt = !FLAG("known") ? [] : waiting(sc.f);
    if (wt.length) { now.push({ kind: "waiting", n: wt.length, list: wt, spec: "wt" }); }
    var parts = aboveParts(sc.views);
    if (parts.length) { lessons.push({ kind: "price", n: parts.length, list: parts, spec: "pa", newest: parts[0].lastDay, quotes: totals(sc.views).lost.filter(function (v) { return v.above; }).length }); }
    var lines = t.lost.filter(function (v) { return v.unquoted; }).sort(byDecidedDesc);
    if (lines.length >= LINES_MIN && lines.length / t.lost.length >= LINES_SHARE) {
      lessons.push({ kind: "lines", n: lines.length, list: lines, spec: "lu", newest: lines[0].decided, lost: t.lost.length });
    }
    lessons.sort(function (a, b) {
      var ra = a.newest >= recentFrom ? 0 : 1; var rb = b.newest >= recentFrom ? 0 : 1;
      return ra - rb || SPECIFIC[a.kind] - SPECIFIC[b.kind];
    });
    var all = now.concat(lessons);
    var nowTop = now.slice(0, 3); var pastTop = lessons.slice(0, 2);
    return { all: all, now: nowTop, past: pastTop, top: nowTop.concat(pastTop) };
  }

  /** For a lost quote: the newest later quote of one of its parts, with its price and result. */
  function quotedAgain(v) {
    var best = null;
    v.priced.forEach(function (l) {
      if (!l.part) { return; }
      var rows = partStats(l.part).rows;
      for (var i = 0; i < rows.length; i += 1) {
        var x = rows[i];
        if (x.price === null || x.v.r.quote.submitted <= v.r.quote.submitted) { continue; }
        if (!best || x.v.r.quote.submitted > best.row.v.r.quote.submitted) { best = { key: l.part, row: x }; }
        break;
      }
    });
    return best;
  }
  /** One plain sentence from the supplier's own history of a part, only when it is true. */
  function partHistoryLine(key) {
    var decided = partStats(key).rows.filter(function (x) { return x.price !== null && (x.result === "won" || x.result === "lost"); });
    if (!decided.length) { return null; }
    var newest = decided[0];
    if (newest.result === "lost") { return { kind: "lost", price: newest.price }; }
    var loss = decided.find(function (x) { return x.result === "lost"; });
    if (!loss) { return null; }
    var winAfter = decided.filter(function (x) { return x.result === "won" && x.v.r.quote.submitted > loss.v.r.quote.submitted; }).pop();
    return winAfter ? { kind: "won_after", lostPrice: loss.price, wonPrice: winAfter.price } : null;
  }

  // ── Lost quotes list ───────────────────────────────────────────────────────────────────────
  function searchText(v) {
    var r = v.r;
    return [r.buyer_rfq, r.title, name("buyer", r.buyer)].concat(r.lines.map(function (l) { var i = info(keyOf(l)); return (i.part_number || "") + " " + i.item; })).join(" ").toLowerCase();
  }
  function matchesSearch(v, q) { var n = (q || "").trim().toLowerCase(); return !n || searchText(v).indexOf(n) >= 0; }
  function lostList(views, label, q) {
    var lost = totals(views).lost.slice().sort(byDecidedDesc);
    if (label) { lost = lost.filter(function (v) { return !FLAG("lost") ? group(v) === label : hasLabel(v, label); }); }
    var n = (q || "").trim().toLowerCase();
    if (n) { lost = lost.filter(function (v) { return searchText(v).indexOf(n) >= 0; }); }
    return lost;
  }

  // ── Request lists by address ───────────────────────────────────────────────────────────────
  function resolveList(spec, f, w, card) {
    var parts = String(spec || "").split("~");
    var kind = parts[0];
    var base = f;
    if (card) { var cp = card.split("~"); base = merge(f, cp[0], cp[1]); }
    var sc = scope(base, w);
    var t = function () { return totals(sc.views); };
    var rs = function (list) { return list.map(function (v) { return v.r; }); };
    switch (kind) {
      case "q": return rs(sc.views);
      case "w": return rs(t().won);
      case "l": return rs(t().lost);
      case "c": return rs(t().closed);
      case "p": return rs(t().pending);
      case "nd": return rs(t().nodecision);
      case "wt": return rs(waiting(base));
      case "inv": return sc.invitations;
      case "na": return funnel(sc).noAnswer;
      case "dec": return funnel(sc).declined.filter(function (r) { return parts[1] === undefined || reasonId(r.decline_reason) === parts[1]; });
      case "pa": {
        // the same parts as the card: above the usual price, and not also lost at or below it in the period
        var keep = {};
        aboveParts(sc.views).forEach(function (e) { keep[e.key] = true; });
        return rs(t().lost.filter(function (v) { return (FLAG("lost") || group(v) === "price") && v.ratios.some(function (x) { return x.ratio > ABOVE && keep[x.key]; }); }));
      }
      case "lu": return rs(t().lost.filter(function (v) { return v.unquoted; }));
      case "late": return rs(t().closed.filter(function (v) { return v.delivery === "late"; }));
      case "wk": return rs(sc.views.filter(function (v) { return M.mondayOf(v.day) === parts[1]; }));
      case "mo": return rs(sc.views.filter(function (v) { return v.day.slice(0, 7) === parts[1]; }));
      case "e": {
        var row = rows(sc, parts[1]).find(function (x) { return x.key === parts[2]; });
        if (!row) { return []; }
        var rt = row.totals;
        return rs(parts[3] === "w" ? rt.won : parts[3] === "c" ? rt.closed : parts[3] === "l" ? rt.lost : row.views);
      }
      case "pt": return partStats(parts[1]).rows.map(function (x) { return x.v.r; });
      // a part's closed quotes more than 3% above its usual price, all dates: the "won X of Y" next to it
      case "la": return partStats(parts[1]).rows.filter(function (x) { return (x.result === "won" || x.result === "lost") && x.ratio !== null && x.ratio > ABOVE; }).map(function (x) { return x.v.r; });
      default: return [];
    }
  }
  var REASONS = [];
  D.requests.forEach(function (r) { if (r.decline_reason && REASONS.indexOf(r.decline_reason) < 0) { REASONS.push(r.decline_reason); } });
  function reasonId(reason) { return String(REASONS.indexOf(reason)); }
  function reasonText(id) { return REASONS[Number(id)] || ""; }

  window.PROTO_INSIGHTS = {
    STATE_NAME: STATE_NAME, LOCATIONS: LOCATIONS, UNKNOWN: UNKNOWN, EVER: EVER, YEAR: YEAR,
    LIMITS: { ABOVE: ABOVE, CMP_MIN: CMP_MIN, CMP_GAP: CMP_GAP, EXT_MIN: EXT_MIN, RATE_MIN: RATE_MIN, SOON_DAYS: SOON_DAYS, LINES_MIN: LINES_MIN, LINES_SHARE: LINES_SHARE },
    FLAG: FLAG, group: group, reqCat: reqCat, lostAtOrBelowEver: lostAtOrBelowEver,
    info: info, keyOf: keyOf, partLabel: partLabel, name: name, exists: exists, merge: merge, lineCat: lineCat, qtyOf: qtyOf,
    scope: scope, cardScope: cardScope, view: view, totals: totals, funnel: funnel, comparisons: comparisons, hasLabel: hasLabel,
    rows: rows, extremes: extremes, partStats: partStats, allParts: allParts, findParts: findParts, repeatParts: repeatParts, examplePart: examplePart,
    lostAbove: lostAbove, aboveParts: aboveParts, partSplit: partSplit, partsIn: partsIn, starter: starter, everClosed: everClosed, keywords: keywords, YEAR: YEAR,
    openSoon: openSoon, openInvitations: openInvitations, worth: worth, lostList: lostList, matchesSearch: matchesSearch, knownInvites: knownInvites, waiting: waiting,
    quotedAgain: quotedAgain, partHistoryLine: partHistoryLine, lastQuoteBefore: lastQuoteBefore, WAIT: [WAIT_FROM, WAIT_TO],
    resolveList: resolveList, reasonId: reasonId, reasonText: reasonText, REASONS: REASONS, deliveryOf: deliveryOf,
  };
})();
