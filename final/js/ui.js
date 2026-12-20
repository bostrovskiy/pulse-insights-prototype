/* Insights prototype: formatting, icons and the shared building blocks. */
(function () {
  "use strict";

  var NO_VALUE = "\u2014";
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function attr(s) { return esc(s); }
  function count(n) { return Math.round(n).toLocaleString("en-US"); }
  function usd(n) { return "$" + Math.round(n).toLocaleString("en-US"); }
  function unit(p) {
    if (p >= 100 || Math.abs(p - Math.round(p)) < 0.005) { return "$" + Math.round(p).toLocaleString("en-US"); }
    return "$" + p.toFixed(2);
  }
  function rate(r) { return r === null || r === undefined ? NO_VALUE : Math.round(r * 100) + "%"; }
  function date(iso) {
    var y = iso.slice(0, 4); var m = Number(iso.slice(5, 7)); var d = Number(iso.slice(8, 10));
    return MONTHS[m - 1] + " " + d + ", " + y;
  }
  function dateShort(iso) { return MONTHS[Number(iso.slice(5, 7)) - 1] + " " + Number(iso.slice(8, 10)); }
  function rangeText(w) {
    var same = w.from.slice(0, 4) === w.to.slice(0, 4);
    return (same ? dateShort(w.from) : date(w.from)) + " \u2013 " + date(w.to);
  }
  function plural(n, one, other) { return n === 1 ? one : other; }
  function requests(n) { return count(n) + plural(n, " request", " requests"); }
  function closedRequests(n) { return count(n) + plural(n, " closed request", " closed requests"); }
  function wonOfClosed(w, c) { return count(w) + " of " + count(c); }
  function vsUsual(ratio) {
    var shown = count(Math.round(Math.abs(ratio) * 100));
    return ratio > 0 ? "+" + shown + "%" : "\u2212" + shown + "%";
  }

  var ICON = {
    chevron: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-chevron-down rc-adv-filter-trigger-glyph" aria-hidden="true"><path d="m6 9 6 6 6-6"></path></svg>',
    info: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-info rc-adv-info-icon" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><path d="M12 16v-4"></path><path d="M12 8h.01"></path></svg>',
    sortIdle: '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-arrow-up-down" aria-hidden="true" data-sort-icon="idle"><path d="m21 16-4 4-4-4"></path><path d="M17 20V4"></path><path d="m3 8 4-4 4 4"></path><path d="M7 4v16"></path></svg>',
    sortDown: '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-arrow-down" aria-hidden="true" data-sort-icon="descending"><path d="M12 5v14"></path><path d="m19 12-7 7-7-7"></path></svg>',
    sortUp: '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-arrow-up" aria-hidden="true" data-sort-icon="ascending"><path d="m5 12 7-7 7 7"></path><path d="M12 19V5"></path></svg>',
    check: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-check rc-adv-crumb-option-check" aria-hidden="true"><path d="M20 6 9 17l-5-5"></path></svg>',
    x: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-x rc-adv-filter-chip-glyph" aria-hidden="true"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg>',
    rdpLeft: '<svg class="rdp-chevron" width="24" height="24" viewBox="0 0 24 24"><polygon points="16 18.112 9.81111111 12 16 5.87733333 14.0888889 4 6 12 14.0888889 20"></polygon></svg>',
    rdpRight: '<svg class="rdp-chevron" width="24" height="24" viewBox="0 0 24 24"><polygon points="8 18.112 14.18888889 12 8 5.87733333 9.91111111 4 18 12 9.91111111 20"></polygon></svg>',
  };

  /** A sortable column header; `act` names the table, `key` the column. */
  function sortHeader(table, key, label, numeric, sort) {
    var active = sort.key === key;
    var icon = !active ? ICON.sortIdle : sort.dir === "desc" ? ICON.sortDown : ICON.sortUp;
    return '<th scope="col"' + (numeric ? ' class="is-numeric"' : "") + (active ? ' aria-sort="' + (sort.dir === "desc" ? "descending" : "ascending") + '"' : "") + ">" +
      '<button type="button" class="rc-adv-ex-sort' + (active ? " is-active" : "") + '" data-act="sort" data-table="' + table + '" data-key="' + key + '">' +
      esc(label) + '<span class="rc-adv-ex-sort-icon" aria-hidden="true">' + icon + "</span></button></th>";
  }
  function plainHeader(label, numeric) {
    return '<th scope="col"' + (numeric ? ' class="is-numeric"' : "") + ">" + esc(label) + "</th>";
  }

  /** An ⓘ next to a figure; the lines open in a popover. */
  function infoTip(label, lines) {
    return '<span class="rc-adv-sr-only">' + esc(lines.join(" ")) + "</span>" +
      '<button type="button" class="rc-adv-info-trigger" aria-label="' + attr(label) + '" aria-haspopup="dialog" aria-expanded="false" data-act="info" data-lines="' + attr(JSON.stringify(lines)) + '">' + ICON.info + "</button>";
  }

  function requestId(r) {
    return '<span class="rc-adv-request-line">Buyer RFQ #<span class="rc-adv-request-value">' + esc(r.buyer_rfq) + '</span></span><span class="rc-sr-only"> · </span>' +
      '<span class="rc-adv-request-line is-secondary">FM #<span class="rc-adv-request-value">' + esc(r.fm) + "</span></span>";
  }

  function sortRows(rows, sort, getters) {
    var get = getters[sort.key];
    if (!get) { return rows.slice(); }
    var sign = sort.dir === "desc" ? -1 : 1;
    return rows.slice().sort(function (a, b) {
      var x = get(a); var y = get(b);
      if (x === null || x === undefined) { return y === null || y === undefined ? 0 : 1; }
      if (y === null || y === undefined) { return -1; }
      if (typeof x === "string") { return sign * x.localeCompare(y); }
      return sign * (x - y);
    });
  }

  window.PROTO_UI = {
    NO_VALUE: NO_VALUE, MONTHS: MONTHS, MONTHS_LONG: MONTHS_LONG, esc: esc, attr: attr, count: count, usd: usd, unit: unit, rate: rate,
    date: date, dateShort: dateShort, rangeText: rangeText, plural: plural, requests: requests, closedRequests: closedRequests,
    wonOfClosed: wonOfClosed, vsUsual: vsUsual, ICON: ICON, sortHeader: sortHeader, plainHeader: plainHeader, infoTip: infoTip,
    requestId: requestId, sortRows: sortRows,
  };
})();
