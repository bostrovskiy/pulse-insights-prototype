/* Insights prototype: the supplier's own figures, computed from window.PROTO_DATA. */
(function () {
  "use strict";
  var D = window.PROTO_DATA;
  var DAY = 86400000;

  var BUYER = {};
  D.buyers.forEach(function (b) { BUYER[b.id] = b; });
  var CATEGORY = {};
  D.categories.forEach(function (c) { CATEGORY[c.id] = c; });
  var MFR = {};
  D.manufacturers.forEach(function (m) { MFR[m.id] = m; });
  var PART = {};
  D.parts.forEach(function (p) { PART[p.part_number] = p; });
  var FREE = {}; // free-text item -> {cat, uom}
  D.requests.forEach(function (r) { r.lines.forEach(function (l) { if (!l.part && !FREE[l.item]) { FREE[l.item] = { cat: l.cat || null, uom: l.uom || "EA" }; } }); });

  /** A line's key: the part number, or the item text when the buyer gave no part number. */
  function lineKey(line) { return line.part ? line.part : "t:" + line.item; }
  function partInfo(key) {
    if (key.indexOf("t:") === 0) {
      var item = key.slice(2);
      var fr = FREE[item] || { cat: null, uom: "EA" };
      return { key: key, part_number: null, item: item, manufacturer: null, manufacturerName: null, category: fr.cat, uom: fr.uom };
    }
    var p = PART[key];
    var m = p.manufacturer ? MFR[p.manufacturer] : null;
    return { key: key, part_number: p.part_number, item: p.item, manufacturer: m ? m.id : null, manufacturerName: m ? m.name : null, category: m ? m.category : p.cat || null, uom: p.uom };
  }
  function requestedQty(req, key) {
    var l = req.lines.find(function (x) { return lineKey(x) === key; });
    return l ? l.qty : 0;
  }

  function parseIso(iso) { return Date.parse(iso.slice(0, 10) + "T00:00:00Z"); }
  function shiftIso(iso, days) { return new Date(parseIso(iso) + days * DAY).toISOString().slice(0, 10); }
  function dayOf(isoOrDt) { return isoOrDt.slice(0, 10); }
  function inWindow(iso, w) { var d = dayOf(iso); return d >= w.from && d <= w.to; }

  // Quotes on requests that weren't canceled, oldest first, and the price history of part-numbered lines.
  var QUOTES = [];
  var PRICE_HISTORY = {};
  // One rule for the two undecided states: "waiting for a decision" up to 45 days after the close, "no decision" after.
  var CUT = new Date(Date.parse(D.meta.snapshot + "T00:00:00Z") - 45 * DAY).toISOString().slice(0, 10);
  D.requests.forEach(function (r) {
    if (!r.quote || r.status === "canceled") { return; }
    var d = r.quote.decision;
    if (d === "pending" || d === "no_decision") { r.quote.decision = r.closes >= CUT ? "pending" : "no_decision"; }
    QUOTES.push(r);
  });
  QUOTES.sort(function (a, b) { return a.quote.submitted < b.quote.submitted ? -1 : a.quote.submitted > b.quote.submitted ? 1 : 0; });
  QUOTES.forEach(function (r) {
    r.quote.lines.forEach(function (l) {
      if (l.price === null || !l.part) { return; }
      (PRICE_HISTORY[l.part] = PRICE_HISTORY[l.part] || []).push({ day: dayOf(r.quote.submitted), price: l.price });
    });
  });

  function median(values) {
    var s = values.slice().sort(function (a, b) { return a - b; });
    var n = s.length;
    return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
  }
  /** The middle of the supplier's own quotes of a part number in the 12 months before `day` (at least two). */
  function usualPrice(key, day) {
    if (key.indexOf("t:") === 0) { return null; }
    var from = shiftIso(day, -365);
    var prior = (PRICE_HISTORY[key] || []).filter(function (h) { return h.day >= from && h.day < day; }).map(function (h) { return h.price; });
    return prior.length >= 2 ? median(prior) : null;
  }
  function hasAnyUsual() {
    return QUOTES.some(function (r) { return facts(r).ratios.length > 0; });
  }

  function facts(r) {
    if (r._facts) { return r._facts; }
    var q = r.quote;
    var day = dayOf(q.submitted);
    var quoted = q.lines.filter(function (l) { return l.price !== null; });
    var decision = q.decision; // won | lost | pending | no_decision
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
    var ratios = [];
    quoted.forEach(function (l) {
      var u = usualPrice(lineKey(l), day);
      if (u !== null) { ratios.push({ key: lineKey(l), ratio: l.price / u, usual: u, price: l.price }); }
    });
    r._facts = {
      day: day, decision: decision, closed: decision === "won" || decision === "lost",
      partial: decision === "won" && quoted.some(function (l) { return !lineAwarded(l); }),
      value: value, bid: bid, quotedLines: quoted, lineAwarded: lineAwarded, ratios: ratios,
    };
    return r._facts;
  }

  var SNAPSHOT = D.meta.snapshot;
  var PRESETS = ["last_7", "last_30", "last_90", "previous_90", "ytd", "last_12m"];
  var PERIOD_NAME = {
    last_7: "Last 7 days", last_30: "Last 30 days", last_90: "Last 90 days",
    previous_90: "Previous 90 days", ytd: "Year to date", last_12m: "Last 12 months",
  };
  var DEFAULT_PERIOD = "last_12m";
  function resolvePeriod(choice) {
    var a = SNAPSHOT;
    switch (choice.kind) {
      case "last_7": return { from: shiftIso(a, -6), to: a };
      case "last_30": return { from: shiftIso(a, -29), to: a };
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
  function mondayOf(iso) {
    var t = parseIso(iso);
    var dow = new Date(t).getUTCDay();
    return new Date(t - ((dow + 6) % 7) * DAY).toISOString().slice(0, 10);
  }
  function scope(w, buyer) {
    return {
      w: w,
      quotes: QUOTES.filter(function (r) { return inWindow(r.quote.submitted, w) && (buyer === null || r.buyer === buyer); }),
      invitations: D.requests.filter(function (r) { return inWindow(r.invited, w) && (buyer === null || r.buyer === buyer); }),
    };
  }

  window.PROTO_MODEL = {
    D: D, BUYER: BUYER, MFR: MFR, CATEGORY: CATEGORY, PART: PART, UNKNOWN: "__unknown__", QUOTES: QUOTES,
    SNAPSHOT: SNAPSHOT, PRESETS: PRESETS, PERIOD_NAME: PERIOD_NAME, DEFAULT_PERIOD: DEFAULT_PERIOD, shiftIso: shiftIso, mondayOf: mondayOf,
    resolvePeriod: resolvePeriod, scope: scope, partInfo: partInfo, facts: facts, lineKey: lineKey, usualPrice: usualPrice, hasAnyUsual: hasAnyUsual,
    requestedQty: requestedQty, median: median,
  };
})();
