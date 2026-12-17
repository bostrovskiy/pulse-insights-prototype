/* A supplier who started recently: with ?history=thin only the last two weeks of requests are kept. */
(function () {
  "use strict";
  if (!/(^|[?&])history=thin(&|$)/.test(window.location.search)) { return; }
  var D = window.PROTO_DATA;
  var snap = Date.parse(D.meta.snapshot + "T00:00:00Z");
  var from = new Date(snap - 14 * 86400000).toISOString().slice(0, 10);
  D.requests = D.requests.filter(function (r) { return r.invited >= from; });
  D.meta.history_from = from;
})();
