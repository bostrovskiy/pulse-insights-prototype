/* Insights prototype: the figures. Everything is computed from window.PROTO_DATA. */
(function () {
  "use strict";
  var D = window.PROTO_DATA;
  var DAY = 86400000;

  // ── Indexes ────────────────────────────────────────────────────────────────────────────────
  var BUYER = {};
  D.buyers.forEach(function (b) { BUYER[b.id] = b; });
  var CATEGORY = {};
  D.categories.forEach(function (c) { CATEGORY[c.id] = c; });
  var MFR = {};
  D.manufacturers.forEach(function (m) { MFR[m.id] = m; });
  var PART = {};
  D.parts.forEach(function (p) { PART[p.part_number] = p; });

  /** A line's part key: the part number, or the free-text title when there is none. */
  function lineKey(line) { return line.part ? line.part : "t:" + line.item; }
  function partInfo(key) {
    if (key.indexOf("t:") === 0) {
      var item = key.slice(2);
      var uom = "EA";
      D.requests.some(function (r) {
        var l = r.lines.find(function (x) { return x.item === item; });
        if (l) { uom = l.uom; return true; }
        return false;
      });
      return { key: key, part_number: null, item: item, manufacturer: null, manufacturerName: null, category: null, uom: uom };
    }
    var p = PART[key];
    var m = MFR[p.manufacturer];
    return { key: key, part_number: p.part_number, item: p.item, manufacturer: m.id, manufacturerName: m.name, category: m.category, uom: p.uom };
  }
  function lineManufacturer(line) { return line.part ? PART[line.part].manufacturer : null; }
  function lineCategory(line) { return line.part ? MFR[PART[line.part].manufacturer].category : null; }
  function requestedQty(req, key) {
    var l = req.lines.find(function (x) { return lineKey(x) === key; });
    return l ? l.qty : 0;
  }

  // ── Dates ──────────────────────────────────────────────────────────────────────────────────
  function parseIso(iso) { return Date.parse(iso.slice(0, 10) + "T00:00:00Z"); }
  function shiftIso(iso, days) { return new Date(parseIso(iso) + days * DAY).toISOString().slice(0, 10); }
  function dayOf(isoOrDt) { return isoOrDt.slice(0, 10); }
  function inWindow(iso, w) { var d = dayOf(iso); return d >= w.from && d <= w.to; }

  // ── Quote facts ────────────────────────────────────────────────────────────────────────────
  var QUOTES = []; // submitted quotes (not on canceled requests), oldest first
  var PRICE_HISTORY = {}; // part key -> [{day, price}]
  D.requests.forEach(function (r) {
    if (r.quote && r.status !== "canceled") { QUOTES.push(r); }
  });
  QUOTES.sort(function (a, b) { return a.quote.submitted < b.quote.submitted ? -1 : a.quote.submitted > b.quote.submitted ? 1 : 0; });
  QUOTES.forEach(function (r) {
    r.quote.lines.forEach(function (l) {
      if (l.price === null) { return; }
      var key = lineKey(l);
      (PRICE_HISTORY[key] = PRICE_HISTORY[key] || []).push({ day: dayOf(r.quote.submitted), price: l.price });
    });
  });

  function median(values) {
    var s = values.slice().sort(function (a, b) { return a - b; });
    var n = s.length;
    return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
  }
  function priorQuotes(key, day) {
    var from = shiftIso(day, -365);
    return (PRICE_HISTORY[key] || []).filter(function (h) { return h.day >= from && h.day < day; });
  }
  /** The median of the supplier's own quotes of the part in the 12 months before `day` (at least two). */
  function usualPrice(key, day) {
    var prior = priorQuotes(key, day).map(function (h) { return h.price; });
    return prior.length >= 2 ? median(prior) : null;
  }

  function facts(r) {
    if (r._facts) { return r._facts; }
    var q = r.quote;
    var day = dayOf(q.submitted);
    var quoted = q.lines.filter(function (l) { return l.price !== null; });
    var decision = q.decision; // won | lost | pending
    var awardedSet = {};
    (q.awarded_lines || []).forEach(function (n) { awardedSet[n] = true; });
    var lineAwarded = function (l) { return decision === "won" && l.price !== null && awardedSet[l.part || l.item] === true; };
    var value = 0;
    var bid = 0;
    quoted.forEach(function (l) {
      var amount = l.price * requestedQty(r, lineKey(l));
      bid += amount;
      if (lineAwarded(l)) { value += amount; }
    });
    var partial = decision === "won" && quoted.some(function (l) { return !lineAwarded(l); });
    var ratios = [];
    quoted.forEach(function (l) {
      var u = usualPrice(lineKey(l), day);
      if (u !== null) { ratios.push({ key: lineKey(l), ratio: l.price / u, usual: u, price: l.price }); }
    });
    var priceBucket = "no_history";
    var maxRatio = null;
    if (ratios.length) {
      maxRatio = Math.max.apply(null, ratios.map(function (x) { return x.ratio; }));
      var d = maxRatio - 1;
      priceBucket = d < -0.005 ? "below" : d <= 0.005 ? "same" : d <= 0.10 ? "above_0_10" : "above_10_plus";
    }
    var leads = quoted.map(function (l) { return l.lead; });
    var leadKnown = leads.every(function (x) { return x !== null && x <= 365; });
    var longest = leadKnown ? Math.max.apply(null, leads) : null;
    var delivery;
    if (!r.requested_delivery) {
      delivery = "no_date";
    } else if (!leadKnown) {
      delivery = "lead_missing";
    } else {
      var promised = Date.parse(q.submitted + ":00Z") + longest * DAY;
      var wanted = Date.parse(r.requested_delivery + "T23:59:00Z");
      var lateDays = Math.ceil((promised - wanted) / DAY);
      delivery = lateDays <= 0 ? "on_time" : lateDays <= 7 ? "late_1_7" : "late_8_plus";
    }
    var opened = Date.parse(r.invited + "T09:00:00Z");
    var closes = Date.parse(r.closes + "T23:59:00Z");
    var frac = (Date.parse(q.submitted + ":00Z") - opened) / Math.max(closes - opened, DAY);
    var quarter = frac < 0.25 ? "first" : frac < 0.5 ? "second" : frac < 0.75 ? "third" : "last";
    r._facts = {
      day: day, decision: decision, closed: decision === "won" || decision === "lost", partial: partial,
      value: value, bid: bid, quotedLines: quoted, unquoted: q.lines.length > quoted.length, lineAwarded: lineAwarded,
      ratios: ratios, maxRatio: maxRatio, priceBucket: priceBucket, delivery: delivery, longestLead: longest, quarter: quarter,
    };
    return r._facts;
  }

  // ── Periods ────────────────────────────────────────────────────────────────────────────────
  var SNAPSHOT = D.meta.snapshot;
  var PRESETS = ["last_7", "last_30", "last_60", "last_90", "previous_90", "ytd", "last_12m"];
  var PERIOD_NAME = {
    last_7: "Last 7 days", last_30: "Last 30 days", last_60: "Last 60 days", last_90: "Last 90 days",
    previous_90: "Previous 90 days", ytd: "Year to date", last_12m: "Last 12 months",
  };
  function resolvePeriod(choice) {
    var a = SNAPSHOT;
    switch (choice.kind) {
      case "last_7": return { from: shiftIso(a, -6), to: a };
      case "last_30": return { from: shiftIso(a, -29), to: a };
      case "last_60": return { from: shiftIso(a, -59), to: a };
      case "last_90": return { from: shiftIso(a, -89), to: a };
      case "previous_90": { var to = shiftIso(a, -90); return { from: shiftIso(to, -89), to: to }; }
      case "ytd": return { from: a.slice(0, 4) + "-01-01", to: a };
      case "last_12m": { var y = Number(a.slice(0, 4)) - 1; return { from: shiftIso(y + a.slice(4), 1), to: a }; }
      default: {
        var t = choice.to > a ? a : choice.to;
        var f = choice.from > t ? t : choice.from;
        return { from: f, to: t };
      }
    }
  }

  // ── Scope: one period, optionally one buyer ────────────────────────────────────────────────
  function scope(w, buyer) {
    return {
      w: w,
      buyer: buyer,
      quotes: QUOTES.filter(function (r) { return inWindow(r.quote.submitted, w) && (buyer === null || r.buyer === buyer); }),
      invitations: D.requests.filter(function (r) { return inWindow(r.invited, w) && (buyer === null || r.buyer === buyer); }),
    };
  }
  function sum(list, fn) { return list.reduce(function (s, x) { return s + fn(x); }, 0); }

  function totals(list) {
    var won = list.filter(function (r) { return facts(r).decision === "won"; });
    var lost = list.filter(function (r) { return facts(r).decision === "lost"; });
    var pending = list.filter(function (r) { return facts(r).decision === "pending"; });
    return {
      submitted: list.length, awarded: won.length,
      partial: won.filter(function (r) { return facts(r).partial; }).length,
      not_awarded: lost.length, pending: pending.length, closed: won.length + lost.length,
      value: sum(won, function (r) { return facts(r).value; }),
      won: won, lost: lost, pendingList: pending,
    };
  }

  function funnel(sc) {
    var inv = sc.invitations;
    var count = function (s) { return inv.filter(function (r) { return r.status === s; }).length; };
    return {
      invitations: inv.length, quoted: count("quoted"), declined: count("declined"), no_answer: count("no_answer"),
      open: count("open"), canceled: count("canceled"),
      earlier: sc.quotes.filter(function (r) { return r.invited < sc.w.from; }).length,
    };
  }

  function mondayOf(iso) {
    var t = parseIso(iso);
    var dow = new Date(t).getUTCDay();
    return new Date(t - ((dow + 6) % 7) * DAY).toISOString().slice(0, 10);
  }
  function series(sc, by) {
    var buckets = {};
    var keys = [];
    var cur = by === "week" ? mondayOf(sc.w.from) : sc.w.from.slice(0, 7) + "-01";
    while (cur <= sc.w.to) {
      keys.push(cur);
      buckets[cur] = { key: cur, awarded: 0, not_awarded: 0, pending: 0, v_awarded: 0, v_not_awarded: 0, v_pending: 0 };
      if (by === "week") { cur = shiftIso(cur, 7); } else {
        var y = Number(cur.slice(0, 4)); var m = Number(cur.slice(5, 7)) + 1;
        if (m > 12) { m = 1; y += 1; }
        cur = y + "-" + (m < 10 ? "0" : "") + m + "-01";
      }
    }
    sc.quotes.forEach(function (r) {
      var f = facts(r);
      var b = buckets[by === "week" ? mondayOf(f.day) : f.day.slice(0, 7) + "-01"];
      if (!b) { return; }
      if (f.decision === "won") {
        b.awarded += 1; b.v_awarded += f.value; b.v_not_awarded += f.bid - f.value;
      } else if (f.decision === "lost") {
        b.not_awarded += 1; b.v_not_awarded += f.bid;
      } else {
        b.pending += 1; b.v_pending += f.bid;
      }
    });
    return keys.map(function (k) { return buckets[k]; });
  }

  // ── Improvement groups ─────────────────────────────────────────────────────────────────────
  var GROUP_MIN_COMPARED = 30;
  var GROUP_MIN_LOST = 3;
  function groups(sc) {
    var t = totals(sc.quotes);
    var closed = t.won.concat(t.lost);
    var raw = {};
    t.lost.forEach(function (r) {
      var f = facts(r);
      if (f.unquoted) { raw[r.id] = "lines"; }
      else if (f.ratios.some(function (x) { return x.ratio > 1.005; })) { raw[r.id] = "pricing"; }
      else if (f.delivery === "late_1_7" || f.delivery === "late_8_plus") { raw[r.id] = "lead"; }
      else { raw[r.id] = "other"; }
    });
    var compared = closed.filter(function (r) { return facts(r).priceBucket !== "no_history"; }).length;
    var rawPricing = t.lost.filter(function (r) { return raw[r.id] === "pricing"; }).length;
    var rawLead = t.lost.filter(function (r) { return raw[r.id] === "lead"; }).length;
    var dated = closed.filter(function (r) { return facts(r).delivery !== "no_date"; }).length;
    var repeats = repeatParts(sc, null);
    var pricingMode = compared >= GROUP_MIN_COMPARED && rawPricing >= GROUP_MIN_LOST ? "pattern" : repeats.rows.length > 0 ? "descriptive" : "none";
    var pricingGate = compared < GROUP_MIN_COMPARED ? "not_enough_data" : rawPricing < GROUP_MIN_LOST ? "too_few_requests" : "shown";
    var leadGate = dated < GROUP_MIN_COMPARED ? "not_enough_data" : rawLead < GROUP_MIN_LOST ? "too_few_requests" : "shown";
    var group = {};
    t.lost.forEach(function (r) {
      var g = raw[r.id];
      if ((g === "pricing" && pricingMode === "none") || (g === "lead" && leadGate !== "shown")) { g = "other"; }
      group[r.id] = g;
    });
    var counts = { won: t.awarded, lines: 0, pricing: 0, lead: 0, other: 0 };
    t.lost.forEach(function (r) { counts[group[r.id]] += 1; });
    var lateClosed = closed.filter(function (r) { var d = facts(r).delivery; return d === "late_1_7" || d === "late_8_plus"; });
    return {
      totals: t, closed: closed, group: group, counts: counts, compared: compared,
      pricingMode: pricingMode, pricingGate: pricingGate, leadGate: leadGate, repeats: repeats,
      reconcile: { closedLate: lateClosed.length, lostLate: lateClosed.filter(function (r) { return facts(r).decision === "lost"; }).length },
      members: function (g) { return t.lost.filter(function (r) { return group[r.id] === g; }); },
    };
  }

  function unquotedParts(list) {
    var by = {};
    list.forEach(function (r) {
      var seen = {};
      r.quote.lines.forEach(function (l) {
        var k = lineKey(l);
        if (l.price !== null || seen[k]) { return; }
        seen[k] = true;
        (by[k] = by[k] || { requests: 0 }).requests += 1;
      });
    });
    return Object.keys(by).map(function (k) { return Object.assign(partInfo(k), { requests: by[k].requests }); })
      .sort(function (a, b) { return b.requests - a.requests || String(a.part_number).localeCompare(String(b.part_number)); });
  }

  /** Parts quoted above their usual price on the given requests not won. */
  function lostAboveParts(list, manufacturer) {
    var by = {};
    list.forEach(function (r) {
      var f = facts(r);
      f.ratios.forEach(function (x) {
        if (x.ratio <= 1.005) { return; }
        var info = partInfo(x.key);
        if (manufacturer && info.manufacturerName !== manufacturer) { return; }
        var e = by[x.key] = by[x.key] || { requests: 0, prices: [], maxRatio: 0, usual: x.usual, times: 0, lastDay: "" };
        e.requests += 1;
        if (e.prices.indexOf(x.price) < 0) { e.prices.push(x.price); }
        if (x.ratio > e.maxRatio) { e.maxRatio = x.ratio; }
        if (f.day > e.lastDay) { e.lastDay = f.day; e.usual = x.usual; e.times = 1 + priorQuotes(x.key, f.day).length; }
      });
    });
    return Object.keys(by).map(function (k) {
      var e = by[k];
      return Object.assign(partInfo(k), { times: e.times, usual: e.usual, notWonAt: e.prices.sort(function (a, b) { return a - b; }), requests: e.requests, above: e.maxRatio - 1 });
    }).sort(function (a, b) { return b.above - a.above; });
  }

  function bucketRows(list, keyFn, order) {
    return order.map(function (b) {
      var rows = list.filter(function (r) { return keyFn(r) === b; });
      return { bucket: b, closed: rows.length, won: rows.filter(function (r) { return facts(r).decision === "won"; }).length, list: rows };
    });
  }

  function timing(sc) {
    var t = totals(sc.quotes);
    var closed = t.won.concat(t.lost);
    return { closed: closed.length, rows: bucketRows(closed, function (r) { return facts(r).quarter; }, ["first", "second", "third", "last"]) };
  }

  // ── Explore: buyers, manufacturers, categories ─────────────────────────────────────────────
  var UNKNOWN = "__unknown__";
  function entityKeysOf(r, by) {
    if (by === "buyer") { return [r.buyer]; }
    var keys = {};
    r.quote.lines.forEach(function (l) {
      var k = by === "manufacturer" ? lineManufacturer(l) : lineCategory(l);
      keys[k === null ? UNKNOWN : k] = true;
    });
    return Object.keys(keys);
  }
  function entityName(by, key) {
    if (key === UNKNOWN) { return by === "manufacturer" ? "Manufacturer not recorded" : "Unclassified"; }
    return by === "buyer" ? BUYER[key].name : by === "manufacturer" ? MFR[key].name : CATEGORY[key].name;
  }
  function lineInEntity(l, by, key) {
    if (by === "buyer") { return true; }
    var k = by === "manufacturer" ? lineManufacturer(l) : lineCategory(l);
    return (k === null ? UNKNOWN : k) === key;
  }
  /** One entity's figures: requests that include it; wins and value count only its own awarded lines. */
  function entityFigures(list, by, key) {
    var rows = list.filter(function (r) { return entityKeysOf(r, by).indexOf(key) >= 0; });
    var won = 0; var closed = 0; var pending = 0; var value = 0;
    var wonList = []; var closedList = [];
    rows.forEach(function (r) {
      var f = facts(r);
      if (f.decision === "pending") { pending += 1; return; }
      closed += 1;
      closedList.push(r);
      var own = f.quotedLines.filter(function (l) { return lineInEntity(l, by, key) && f.lineAwarded(l); });
      if (f.decision === "won" && (by === "buyer" || own.length > 0)) {
        won += 1;
        wonList.push(r);
        value += by === "buyer" ? f.value : sum(own, function (l) { return l.price * requestedQty(r, lineKey(l)); });
      }
    });
    return { key: key, name: entityName(by, key), unknown: key === UNKNOWN, quoted: rows.length, won: won, closed: closed, pending: pending,
      win_rate: closed ? won / closed : null, value: value, list: rows, wonList: wonList, closedList: closedList };
  }
  function cancellations(w, buyerId) {
    var inv = D.requests.filter(function (r) { return r.buyer === buyerId && inWindow(r.invited, w); });
    var canceled = inv.filter(function (r) { return r.status === "canceled"; });
    return { invited: inv.length, canceled: canceled.length, withQuote: canceled.filter(function (r) { return r.canceled_had_quote; }).length,
      rate: inv.length ? canceled.length / inv.length : null };
  }
  function explore(sc, by) {
    var keys = {};
    sc.quotes.forEach(function (r) { entityKeysOf(r, by).forEach(function (k) { keys[k] = true; }); });
    var rows = Object.keys(keys).map(function (k) {
      var row = entityFigures(sc.quotes, by, k);
      if (by === "buyer") { row.cancellations = cancellations(sc.w, k); }
      return row;
    });
    rows.sort(function (a, b) { return (a.unknown - b.unknown) || b.quoted - a.quoted || a.name.localeCompare(b.name); });
    return rows;
  }

  // ── Entity screen ──────────────────────────────────────────────────────────────────────────
  function entity(sc, by, key) {
    var fig = entityFigures(sc.quotes, by, key);
    var leadOf = function (r) {
      var f = facts(r);
      var lines = f.quotedLines.filter(function (l) { return lineInEntity(l, by, key); });
      if (!lines.length || lines.some(function (l) { return l.lead === null; })) { return "missing"; }
      var m = Math.max.apply(null, lines.map(function (l) { return l.lead; }));
      return m <= 7 ? "0-7" : m <= 14 ? "8-14" : m <= 30 ? "15-30" : "31+";
    };
    var known = fig.list.filter(function (r) { return leadOf(r) !== "missing"; }).length;
    var lead = { total: fig.list.length, known: known, buckets: bucketRows(fig.closedList, leadOf, ["0-7", "8-14", "15-30", "31+", "missing"]) };
    var parts = {};
    fig.list.forEach(function (r) {
      var f = facts(r);
      r.quote.lines.forEach(function (l) {
        if (!lineInEntity(l, by, key) || l.price === null) { return; }
        var k = lineKey(l);
        var p = parts[k] = parts[k] || { quoted: 0, awarded: 0, qty: 0, value: 0, quotedList: [], awardedList: [] };
        p.quoted += 1;
        p.quotedList.push(r);
        if (f.lineAwarded(l)) {
          p.awarded += 1;
          p.awardedList.push(r);
          p.qty += requestedQty(r, k);
          p.value += l.price * requestedQty(r, k);
        }
      });
    });
    var partRows = Object.keys(parts).map(function (k) { return Object.assign(partInfo(k), parts[k]); });
    return { by: by, key: key, name: fig.name, fig: fig, lead: lead, parts: partRows, cancellations: by === "buyer" ? cancellations(sc.w, key) : null };
  }

  // ── Part history ───────────────────────────────────────────────────────────────────────────
  function partHistory(sc, key) {
    var rows = [];
    sc.quotes.forEach(function (r) {
      var l = r.quote.lines.find(function (x) { return lineKey(x) === key; });
      if (!l) { return; }
      var f = facts(r);
      rows.push({ req: r, day: f.day, submitted: r.quote.submitted, qty: requestedQty(r, key), price: l.price, lead: l.lead,
        award: f.decision === "pending" ? "pending" : f.lineAwarded(l) ? "awarded" : "not_awarded",
        request: f.decision === "won" ? (f.partial ? "partial" : "won") : f.decision });
    });
    rows.sort(function (a, b) { return a.submitted < b.submitted ? 1 : a.submitted > b.submitted ? -1 : 0; });
    return Object.assign(partInfo(key), { rows: rows });
  }

  // ── Pricing tab ────────────────────────────────────────────────────────────────────────────
  function repeatParts(sc, manufacturer) {
    var by = {};
    sc.quotes.forEach(function (r) {
      var f = facts(r);
      f.quotedLines.forEach(function (l) {
        if (!l.part) { return; }
        (by[l.part] = by[l.part] || []).push({ r: r, f: f, l: l });
      });
    });
    var rows = [];
    var kept = 0; var lower = 0; var higher = 0;
    var uniq = function (xs) { return xs.filter(function (x, j) { return xs.indexOf(x) === j; }).sort(function (a, b) { return a - b; }); };
    Object.keys(by).forEach(function (k) {
      var hits = by[k];
      if (hits.length < 2) { return; }
      var info = partInfo(k);
      if (manufacturer && info.manufacturerName !== manufacturer) { return; }
      hits.sort(function (a, b) { return a.r.quote.submitted < b.r.quote.submitted ? -1 : 1; });
      for (var i = 1; i < hits.length; i += 1) {
        var prev = hits[i - 1].l.price; var cur = hits[i].l.price;
        if (Math.abs(cur / prev - 1) <= 0.005) { kept += 1; } else if (cur < prev) { lower += 1; } else { higher += 1; }
      }
      var prices = hits.map(function (h) { return h.l.price; });
      var last = hits[hits.length - 1];
      var usual = usualPrice(k, last.f.day);
      var ratio = usual === null ? null : last.l.price / usual - 1;
      var position = ratio === null ? null : Math.abs(ratio) <= 0.005 ? "same" : ratio > 0 ? "above" : "below";
      rows.push(Object.assign(info, {
        times: hits.length, min: Math.min.apply(null, prices), max: Math.max.apply(null, prices), usual: usual,
        wonAt: uniq(hits.filter(function (h) { return h.f.lineAwarded(h.l); }).map(function (h) { return h.l.price; })),
        notWonAt: uniq(hits.filter(function (h) { return h.f.decision === "lost" || (h.f.decision === "won" && !h.f.lineAwarded(h.l)); }).map(function (h) { return h.l.price; })),
        last: last.l.price, lastDay: last.f.day, vsUsual: ratio, position: position,
      }));
    });
    rows.sort(function (a, b) { return b.times - a.times || a.part_number.localeCompare(b.part_number); });
    return { rows: rows, summary: { parts: rows.length, kept: kept, lower: lower, higher: higher,
      above: rows.filter(function (x) { return x.position === "above"; }).length,
      withUsual: rows.filter(function (x) { return x.usual !== null; }).length } };
  }
  function pricingManufacturers(sc) {
    var names = {};
    repeatParts(sc, null).rows.forEach(function (r) { names[r.manufacturerName] = true; });
    return Object.keys(names).sort();
  }

  window.PROTO_MODEL = {
    D: D, BUYER: BUYER, MFR: MFR, CATEGORY: CATEGORY, PART: PART, UNKNOWN: UNKNOWN,
    SNAPSHOT: SNAPSHOT, PRESETS: PRESETS, PERIOD_NAME: PERIOD_NAME, shiftIso: shiftIso, mondayOf: mondayOf,
    resolvePeriod: resolvePeriod, scope: scope, totals: totals, funnel: funnel, series: series, groups: groups,
    unquotedParts: unquotedParts, lostAboveParts: lostAboveParts, bucketRows: bucketRows, timing: timing,
    explore: explore, entity: entity, entityName: entityName, partHistory: partHistory, partInfo: partInfo,
    repeatParts: repeatParts, pricingManufacturers: pricingManufacturers, facts: facts, lineKey: lineKey,
  };
})();
