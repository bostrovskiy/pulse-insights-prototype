/* Insights: figures under the shared filters, the findings and the request lists. Built on PROTO_MODEL. */
(function () {
  "use strict";
  var M = window.PROTO_MODEL;
  var D = M.D;
  var MK = window.PROTO_MARKET;
  var DAY = 86400000;
  var UNKNOWN = M.UNKNOWN;

  var STATE_NAME = { GA: "Georgia", LA: "Louisiana", MI: "Michigan", MN: "Minnesota", NC: "North Carolina", NY: "New York", OH: "Ohio", PA: "Pennsylvania", SC: "South Carolina", TX: "Texas", WI: "Wisconsin" };
  var LOCATIONS = Object.keys(STATE_NAME).filter(function (s) { return D.requests.some(function (r) { return r.ship_to === s; }); })
    .sort(function (a, b) { return STATE_NAME[a].localeCompare(STATE_NAME[b]); });

  // ── Parts ──────────────────────────────────────────────────────────────────────────────────
  var INFO = {};
  function info(key) { return INFO[key] || (INFO[key] = M.partInfo(key)); }
  function keyOf(line) { return M.lineKey(line); }
  function lineMfr(line) { var i = info(keyOf(line)); return i.manufacturer || UNKNOWN; }
  function lineCat(line) { var i = info(keyOf(line)); return i.category || UNKNOWN; }
  function qtyOf(r, line) {
    var k = keyOf(line);
    var l = r.lines.find(function (x) { return keyOf(x) === k; });
    return l ? l.qty : 0;
  }
  function partLabel(key) { var i = info(key); return i.part_number || i.item; }

  // ── Names ──────────────────────────────────────────────────────────────────────────────────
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
    if (dim === "location") { return !!STATE_NAME[key]; }
    if (dim === "part") { return key.indexOf("t:") === 0 || !!M.PART[key]; }
    return false;
  }

  // ── Filters ────────────────────────────────────────────────────────────────────────────────
  // f = { buyer, mfr, cat, loc, part } — any can be null. Returns null when two filters exclude each other.
  function merge(f, dim, key) {
    var g = { buyer: f.buyer, mfr: f.mfr, cat: f.cat, loc: f.loc, part: f.part || null };
    var field = { buyer: "buyer", manufacturer: "mfr", category: "cat", location: "loc", part: "part" }[dim];
    if (g[field] && g[field] !== key) { return null; }
    g[field] = key;
    return g;
  }
  function lineOk(f) {
    if (!f.mfr && !f.cat && !f.part) { return null; }
    return function (line) {
      if (f.part && keyOf(line) !== f.part) { return false; }
      if (f.mfr && lineMfr(line) !== f.mfr) { return false; }
      if (f.cat && lineCat(line) !== f.cat) { return false; }
      return true;
    };
  }

  // ── One quote under a line filter ──────────────────────────────────────────────────────────
  function deliveryOf(r, leads) {
    if (!r.requested_delivery) { return { bucket: "no_date", late: null }; }
    var known = leads.length > 0 && leads.every(function (x) { return x !== null && x <= 365; });
    if (!known) { return { bucket: "lead_missing", late: null }; }
    var longest = Math.max.apply(null, leads);
    var promised = Date.parse(r.quote.submitted + ":00Z") + longest * DAY;
    var wanted = Date.parse(r.requested_delivery + "T23:59:00Z");
    var late = Math.ceil((promised - wanted) / DAY);
    return { bucket: late <= 0 ? "on_time" : late <= 7 ? "late_1_7" : "late_8_plus", late: late, longest: longest };
  }
  function bucketOf(ratios) {
    if (!ratios.length) { return "no_history"; }
    var d = Math.max.apply(null, ratios.map(function (x) { return x.ratio; })) - 1;
    return d < -0.005 ? "below" : d <= 0.005 ? "same" : d <= 0.10 ? "above_0_10" : "above_10_plus";
  }
  function view(r, ok) {
    var f = M.facts(r);
    var lines = ok ? r.quote.lines.filter(ok) : r.quote.lines;
    var priced = lines.filter(function (l) { return l.price !== null; });
    var awarded = priced.filter(function (l) { return f.lineAwarded(l); });
    var keys = {};
    priced.forEach(function (l) { keys[keyOf(l)] = true; });
    var ratios = ok ? f.ratios.filter(function (x) { return keys[x.key]; }) : f.ratios;
    var dl = deliveryOf(r, priced.map(function (l) { return l.lead; }));
    var decision = f.decision === "pending" ? "pending" : f.decision === "won" && (!ok || awarded.length > 0) ? "won" : "lost";
    var sum = function (ls) { return ls.reduce(function (s, l) { return s + l.price * qtyOf(r, l); }, 0); };
    return {
      r: r, f: f, day: f.day, decision: decision, closed: decision !== "pending",
      value: ok ? sum(awarded) : f.value, bid: f.bid, lines: lines, priced: priced,
      unquoted: lines.some(function (l) { return l.price === null; }),
      ratios: ratios, above: ratios.some(function (x) { return x.ratio > 1.005; }), priceBucket: ok ? bucketOf(ratios) : f.priceBucket,
      delivery: ok ? dl.bucket : f.delivery, late: dl.late, quarter: f.quarter,
    };
  }

  // ── Scope ──────────────────────────────────────────────────────────────────────────────────
  function scope(f, w) {
    if (f === null) { return { w: w, f: f, empty: true, quotes: [], views: [], invitations: [] }; }
    var ok = lineOk(f);
    var base = M.scope(w, f.buyer || null);
    var inLoc = function (r) { return !f.loc || r.ship_to === f.loc; };
    var quotes = base.quotes.filter(function (r) { return inLoc(r) && (!ok || r.quote.lines.some(ok)); });
    var invitations = base.invitations.filter(function (r) { return inLoc(r) && (!ok || r.lines.some(ok)); });
    return { w: w, f: f, ok: ok, quotes: quotes, invitations: invitations, views: quotes.map(function (r) { return view(r, ok); }) };
  }

  function totals(views) {
    var won = views.filter(function (v) { return v.decision === "won"; });
    var lost = views.filter(function (v) { return v.decision === "lost"; });
    var pending = views.filter(function (v) { return v.decision === "pending"; });
    return { quoted: views.length, won: won, lost: lost, pending: pending, closed: won.concat(lost),
      value: won.reduce(function (s, v) { return s + v.value; }, 0) };
  }
  function funnel(sc) {
    var inv = sc.invitations;
    var by = function (s) { return inv.filter(function (r) { return r.status === s; }); };
    var answered = inv.filter(function (r) { return r.status === "quoted" || r.status === "declined" || r.status === "no_answer"; });
    return { invitations: inv, noAnswer: by("no_answer"), declined: by("declined"), open: by("open"), canceled: by("canceled"), closedInv: answered };
  }

  // ── Groups of lost quotes ──────────────────────────────────────────────────────────────────
  var GROUPS = ["lines", "pricing", "lead", "other"];
  function groupOf(v) {
    if (v.unquoted) { return "lines"; }
    if (v.above) { return "pricing"; }
    if (v.delivery === "late_1_7" || v.delivery === "late_8_plus") { return "lead"; }
    return "other";
  }
  function groups(views) {
    var t = totals(views);
    var out = { lost: t.lost, lines: [], pricing: [], lead: [], other: [] };
    t.lost.forEach(function (v) { out[groupOf(v)].push(v); });
    return out;
  }
  function buckets(list, fn, order) {
    return order.map(function (b) {
      var rows = list.filter(function (v) { return fn(v) === b; });
      return { bucket: b, closed: rows.length, won: rows.filter(function (v) { return v.decision === "won"; }).length, list: rows };
    });
  }
  var DELIVERY = ["on_time", "late_1_7", "late_8_plus", "no_date", "lead_missing"];
  var PRICE = ["below", "same", "above_0_10", "above_10_plus", "no_history"];
  var QUARTER = ["first", "second", "third", "last"];
  function delivery(views) { return buckets(totals(views).closed, function (v) { return v.delivery; }, DELIVERY); }
  function price(views) { return buckets(totals(views).closed, function (v) { return v.priceBucket; }, PRICE); }
  function timing(views) { return buckets(totals(views).closed, function (v) { return v.quarter; }, QUARTER); }

  // ── Breakdown rows ─────────────────────────────────────────────────────────────────────────
  var LINE_DIMS = { manufacturer: true, category: true, part: true };
  function keysOf(r, dim, ok) {
    if (dim === "buyer") { return [r.buyer]; }
    if (dim === "location") { return [r.ship_to]; }
    var out = {};
    r.quote.lines.forEach(function (l) {
      if (ok && !ok(l)) { return; }
      if (dim === "part") { if (l.price !== null) { out[keyOf(l)] = true; } return; }
      out[dim === "manufacturer" ? lineMfr(l) : lineCat(l)] = true;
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
    sc.quotes.forEach(function (r) {
      keysOf(r, dim, sc.ok).forEach(function (k) { (by[k] = by[k] || []).push(r); });
    });
    var out = Object.keys(by).map(function (k) { return rowFor(sc, dim, k, by[k]); });
    out.sort(function (a, b) { return (a.unknown - b.unknown) || b.quoted - a.quoted || a.name.localeCompare(b.name); });
    return out;
  }
  function extremes(list) {
    var rated = list.filter(function (x) { return !x.unknown && x.closed >= 5; });
    if (!rated.length) { return null; }
    var best = rated.slice().sort(function (a, b) { return b.rate - a.rate || b.closed - a.closed; })[0];
    var worst = rated.slice().sort(function (a, b) { return a.rate - b.rate || b.closed - a.closed; })[0];
    return { best: best, worst: rated.length > 1 ? worst : null };
  }

  // ── Card scope ─────────────────────────────────────────────────────────────────────────────
  function cardScope(f, w, dim, key) { return scope(merge(f, dim, key), w); }

  // ── Part history: all dates ───────────────────────────────────────────────────────────────
  var EVER = { from: "2000-01-01", to: M.SNAPSHOT };
  function partHistory(f, key) {
    var g = { buyer: f.buyer, mfr: null, cat: null, loc: f.loc, part: key };
    var sc = scope(g, EVER);
    var out = [];
    sc.views.forEach(function (v) {
      var l = v.priced[0] || v.lines[0];
      if (!l) { return; }
      out.push({ v: v, line: l, price: l.price, lead: l.lead, qty: qtyOf(v.r, l), late: v.late });
    });
    out.sort(function (a, b) { return a.v.r.quote.submitted < b.v.r.quote.submitted ? 1 : -1; });
    var own = scope({ buyer: null, mfr: null, cat: null, loc: null, part: key }, { from: M.shiftIso(M.SNAPSHOT, -365), to: M.SNAPSHOT });
    var prices = own.views.map(function (v) { return v.priced[0]; }).filter(Boolean).map(function (l) { return l.price; }).sort(function (a, b) { return a - b; });
    var n = prices.length;
    var usual = n >= 2 ? (n % 2 ? prices[(n - 1) / 2] : (prices[n / 2 - 1] + prices[n / 2]) / 2) : null;
    var wonPrices = out.filter(function (x) { return x.v.decision === "won" && x.price !== null; }).map(function (x) { return x.price; });
    var priced = out.filter(function (x) { return x.price !== null; });
    return { key: key, info: info(key), rows: out, scope: sc, usual: usual,
      wonMin: wonPrices.length ? Math.min.apply(null, wonPrices) : null, wonMax: wonPrices.length ? Math.max.apply(null, wonPrices) : null,
      last: priced.length ? priced[0] : null };
  }

  // ── Parts lost above the usual price (B8) ──────────────────────────────────────────────────
  function lostAbove(views) {
    var by = {};
    groups(views).pricing.forEach(function (v) {
      v.ratios.forEach(function (x) {
        if (x.ratio <= 1.005) { return; }
        var e = by[x.key] = by[x.key] || { key: x.key, views: [], prices: [], above: 0, usual: x.usual, lastDay: "", lead: null, late: null, noDate: false };
        if (e.views.indexOf(v) < 0) { e.views.push(v); }
        if (e.prices.indexOf(x.price) < 0) { e.prices.push(x.price); }
        if (x.ratio - 1 > e.above) { e.above = x.ratio - 1; }
        if (v.day >= e.lastDay) {
          e.lastDay = v.day; e.usual = x.usual;
          var line = v.priced.find(function (l) { return keyOf(l) === x.key; });
          e.lead = line ? line.lead : null;
          var d = line ? deliveryOf(v.r, [line.lead]) : { bucket: "lead_missing", late: null };
          e.late = d.late; e.noDate = d.bucket === "no_date";
        }
      });
    });
    return Object.keys(by).map(function (k) { var e = by[k]; e.info = info(k); e.prices.sort(function (a, b) { return a - b; }); return e; })
      .sort(function (a, b) { return b.above - a.above; });
  }

  // ── Parts quoted in a card ─────────────────────────────────────────────────────────────────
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
          e.last = { r: v.r, price: l.price, result: v.f.decision === "pending" ? "pending" : v.f.lineAwarded(l) ? "won" : "lost" };
        }
      });
    });
    return Object.keys(by).map(function (k) { var e = by[k]; e.info = info(k); return e; })
      .sort(function (a, b) { return b.quoted.length - a.quoted.length || partLabel(a.key).localeCompare(partLabel(b.key)); });
  }

  // ── All parts ever quoted (B10) ────────────────────────────────────────────────────────────
  var ALL_PARTS = null;
  function allParts() {
    if (ALL_PARTS) { return ALL_PARTS; }
    var by = {};
    scope({ buyer: null, mfr: null, cat: null, loc: null }, EVER).views.forEach(function (v) {
      v.priced.forEach(function (l) {
        var k = keyOf(l);
        var e = by[k] = by[k] || { key: k, times: 0, last: "" };
        e.times += 1;
        if (v.day > e.last) { e.last = v.day; }
      });
    });
    ALL_PARTS = Object.keys(by).map(function (k) { var e = by[k]; e.info = info(k); return e; })
      .sort(function (a, b) { return partLabel(a.key).localeCompare(partLabel(b.key)); });
    return ALL_PARTS;
  }
  function findParts(q) {
    var n = (q || "").trim().toLowerCase();
    if (!n) { return []; }
    return allParts().filter(function (p) {
      return [p.info.part_number || "", p.info.item, p.info.manufacturerName || ""].join(" ").toLowerCase().indexOf(n) >= 0;
    });
  }

  // ── Demand by category (B11): own counts over the past 12 months ──────────────────────────
  var YEAR = { from: M.shiftIso(M.SNAPSHOT, -364), to: M.SNAPSHOT };
  function demand(f) {
    return D.categories.filter(function (c) { return !f.cat || f.cat === c.id; }).map(function (c) {
      var sc = scope({ buyer: null, mfr: null, cat: c.id, loc: null }, YEAR);
      var t = totals(sc.views);
      var m = MK.demand[c.id] || { enough: false };
      return { key: c.id, name: c.name, enough: m.enough, posted: m.posted || null, invited: sc.invitations, quotes: sc.quotes,
        won: t.won.length, closed: t.closed.length, rate: t.closed.length ? t.won.length / t.closed.length : null };
    });
  }
  function rangeLow(s) { return s ? Number(s.split("\u2013")[0].replace(/,/g, "")) : 0; }

  // ── Findings ───────────────────────────────────────────────────────────────────────────────
  var MIN = 10;
  var GAP = 0.15;
  function compare(a, b, c, d) { return b >= MIN && d >= MIN && Math.abs(a / b - c / d) >= GAP && a / b > c / d; }
  function share(won, list) { return { won: won, of: list }; }

  // opts: { exclude: {rule:true}, card: {dim, key}, market: true }
  function findings(sc, opts) {
    opts = opts || {};
    var ex = opts.exclude || {};
    var out = [];
    var t = totals(sc.views);
    var closed = t.closed;
    var g = groups(sc.views);
    var fn = funnel(sc);

    if (!ex.lines && t.lost.length >= MIN && g.lines.length > 0) {
      out.push({ rule: "lines", touch: t.lost.length, base: t.lost.length, n: g.lines.length, lost: t.lost.length });
    }
    if (!ex.delivery) {
      var on = closed.filter(function (v) { return v.delivery === "on_time"; });
      var late = closed.filter(function (v) { return v.delivery === "late_1_7" || v.delivery === "late_8_plus"; });
      var a = on.filter(function (v) { return v.decision === "won"; }).length;
      var c = late.filter(function (v) { return v.decision === "won"; }).length;
      if (compare(a, on.length, c, late.length)) {
        out.push({ rule: "delivery", touch: on.length + late.length, base: on.length + late.length, a: a, b: on.length, c: c, d: late.length, lateLost: late.filter(function (v) { return v.decision === "lost"; }) });
      }
    }
    if (!ex.price) {
      var low = closed.filter(function (v) { return v.priceBucket === "below" || v.priceBucket === "same"; });
      var high = closed.filter(function (v) { return v.priceBucket === "above_10_plus"; });
      var pa = low.filter(function (v) { return v.decision === "won"; }).length;
      var pc = high.filter(function (v) { return v.decision === "won"; }).length;
      if (compare(pa, low.length, pc, high.length)) {
        var parts = {};
        high.filter(function (v) { return v.decision === "lost"; }).forEach(function (v) {
          v.ratios.forEach(function (x) { if (x.ratio > 1.10) { parts[x.key] = true; } });
        });
        out.push({ rule: "price", touch: low.length + high.length, base: low.length + high.length, a: pa, b: low.length, c: pc, d: high.length, k: Object.keys(parts).length });
      }
    }
    if (!ex.buyer && !sc.f.buyer) {
      var br = rows(sc, "buyer").filter(function (x) { return x.closed >= MIN; }).sort(function (x, y) { return x.rate - y.rate || y.closed - x.closed; });
      if (br.length) {
        var wb = br[0];
        var rest = closed.filter(function (v) { return v.r.buyer !== wb.key; });
        var restWon = rest.filter(function (v) { return v.decision === "won"; }).length;
        if (compare(restWon, rest.length, wb.won, wb.closed)) {
          out.push({ rule: "buyer", touch: wb.closed, base: wb.closed, key: wb.key, name: wb.name, a: wb.won, b: wb.closed });
        }
      }
    }
    if (!ex.strong && !sc.f.cat) {
      var cr = rows(sc, "category").filter(function (x) { return !x.unknown && x.closed >= MIN; }).sort(function (x, y) { return y.rate - x.rate || y.closed - x.closed; });
      if (cr.length) {
        var sg = cr[0];
        var others = closed.filter(function (v) { return !v.r.quote.lines.some(function (l) { return lineCat(l) === sg.key; }); });
        var othersWon = others.filter(function (v) { return v.decision === "won"; }).length;
        if (compare(sg.won, sg.closed, othersWon, others.length)) {
          out.push({ rule: "strong", touch: sg.closed, base: sg.closed, key: sg.key, name: sg.name, a: sg.won, b: sg.closed });
        }
      }
    }
    if (!ex.early) {
      var q = timing(sc.views);
      if (compare(q[0].won, q[0].closed, q[3].won, q[3].closed)) {
        out.push({ rule: "early", touch: q[0].closed + q[3].closed, base: q[0].closed + q[3].closed, a: q[0].won, b: q[0].closed, c: q[3].won, d: q[3].closed });
      }
    }
    if (!ex.noanswer && fn.noAnswer.length > 0) {
      out.push({ rule: "noanswer", touch: fn.noAnswer.length, base: fn.closedInv.length, n: fn.noAnswer.length });
    }
    if (opts.market) {
      var cats = sc.f.cat ? [sc.f.cat] : D.categories.map(function (c) { return c.id; });
      var best = null;
      cats.forEach(function (id) {
        var m = MK.prices[id];
        if (m && m.enough && m.highest >= 50 && (!best || m.highest > best.x)) { best = { key: id, name: name("category", id), x: m.highest }; }
      });
      if (best) { out.push({ rule: "market", touch: 0, base: 0, key: best.key, name: best.name, x: best.x }); }
    }
    out.sort(function (x, y) { return y.touch - x.touch; });
    return { list: out, closed: closed.length };
  }
  function findingOf(sc, rule, opts) {
    var all = findings(sc, Object.assign({ market: rule === "market" }, opts || {}));
    return all.list.find(function (x) { return x.rule === rule; }) || null;
  }

  // ── Request lists by address ───────────────────────────────────────────────────────────────
  // spec: parts joined by "~". The scope is the page scope, narrowed by `card` ("dim~key") when given.
  function resolveList(spec, f, w, card) {
    var parts = String(spec || "").split("~");
    var kind = parts[0];
    var base = f;
    if (card) {
      var cp = card.split("~");
      base = merge(f, cp[0], cp[1]);
    }
    var sc;
    var views = function () { return sc.views; };
    var rs = function (list) { return list.map(function (v) { return v.r; }); };
    switch (kind) {
      case "q": sc = scope(base, w); return rs(views());
      case "w": sc = scope(base, w); return rs(totals(views()).won);
      case "l": sc = scope(base, w); return rs(totals(views()).lost);
      case "c": sc = scope(base, w); return rs(totals(views()).closed);
      case "p": sc = scope(base, w); return rs(totals(views()).pending);
      case "inv": sc = scope(base, w); return sc.invitations;
      case "na": sc = scope(base, w); return funnel(sc).noAnswer;
      case "dec": sc = scope(base, w); return funnel(sc).declined.filter(function (r) { return parts[1] === undefined || reasonId(r.decline_reason) === parts[1]; });
      case "g": sc = scope(base, w); return rs(groups(views())[parts[1]] || []);
      case "dl": sc = scope(base, w); return rs(totals(views()).closed.filter(function (v) { return v.delivery === parts[1]; }));
      case "pb": sc = scope(base, w); return rs(totals(views()).closed.filter(function (v) { return v.priceBucket === parts[1]; }));
      case "qt": sc = scope(base, w); return rs(totals(views()).closed.filter(function (v) { return v.quarter === parts[1]; }));
      case "wk": sc = scope(base, w); return rs(views().filter(function (v) { return M.mondayOf(v.day) === parts[1]; }));
      case "mo": sc = scope(base, w); return rs(views().filter(function (v) { return v.day.slice(0, 7) === parts[1]; }));
      case "e": {
        sc = scope(base, w);
        var row = rows(sc, parts[1]).find(function (x) { return x.key === parts[2]; });
        if (!row) { return []; }
        var t = row.totals;
        return rs(parts[3] === "w" ? t.won : parts[3] === "c" ? t.closed : parts[3] === "l" ? t.lost : row.views);
      }
      case "eg": {
        sc = scope(base, w);
        var r2 = rows(sc, parts[1]).find(function (x) { return x.key === parts[2]; });
        if (!r2) { return []; }
        var gg = groups(r2.views);
        return rs(parts[3] === "lost" ? gg.lost : gg[parts[3]] || []);
      }
      case "pt": return partHistory(base, parts[1]).rows.map(function (x) { return x.v.r; });
      case "la": {
        sc = scope(base, w);
        var e = lostAbove(views()).find(function (x) { return x.key === parts[1]; });
        return e ? rs(e.views) : [];
      }
      case "b11": {
        var d = demand({ cat: parts[1] })[0];
        return d ? (parts[2] === "inv" ? d.invited : d.quotes) : [];
      }
      default: return [];
    }
  }
  var REASONS = [];
  D.requests.forEach(function (r) { if (r.decline_reason && REASONS.indexOf(r.decline_reason) < 0) { REASONS.push(r.decline_reason); } });
  function reasonId(reason) { return String(REASONS.indexOf(reason)); }
  function reasonText(id) { return REASONS[Number(id)] || ""; }

  function openRequests(filter) {
    return D.requests.filter(function (r) {
      if (r.status !== "open") { return false; }
      if (filter && filter.cat) { return r.lines.some(function (l) { return lineCat(l) === filter.cat; }); }
      return true;
    });
  }

  window.PROTO_INSIGHTS = {
    STATE_NAME: STATE_NAME, LOCATIONS: LOCATIONS, UNKNOWN: UNKNOWN, GROUPS: GROUPS, DELIVERY: DELIVERY, PRICE: PRICE, QUARTER: QUARTER,
    EVER: EVER, YEAR: YEAR, info: info, keyOf: keyOf, partLabel: partLabel, name: name, exists: exists, merge: merge,
    scope: scope, cardScope: cardScope, view: view, totals: totals, funnel: funnel, groups: groups, groupOf: groupOf,
    delivery: delivery, price: price, timing: timing, rows: rows, extremes: extremes, partHistory: partHistory,
    lostAbove: lostAbove, partsIn: partsIn, allParts: allParts, findParts: findParts, demand: demand, rangeLow: rangeLow,
    findings: findings, findingOf: findingOf, resolveList: resolveList, reasonId: reasonId, reasonText: reasonText, REASONS: REASONS,
    deliveryOf: deliveryOf, qtyOf: qtyOf, lineCat: lineCat, openRequests: openRequests,
  };
})();
