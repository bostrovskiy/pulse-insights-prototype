/* Moves the whole data set in time so that the data is always "as of yesterday" for whoever opens the page.
   Free after the trial (?plan=free&after=trial) moves it to a few days after the trial ended on January 10:
   the data is as of January 13, 2027. Every date in the records shifts by the same number of days; nothing else changes. */
(function () {
  "use strict";
  var D = window.PROTO_DATA;
  var DAY = 86400000;
  var now = new Date();
  var today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  var snap = Date.parse(D.meta.snapshot + "T00:00:00Z");
  var q = window.location.search;
  var after = /(^|[?&])plan=free(&|$)/.test(q) && /(^|[?&])after=trial(&|$)/.test(q);
  var target = after ? Date.parse("2027-01-13T00:00:00Z") : today - DAY;
  var days = Math.round((target - snap) / DAY);
  D.meta.generated_snapshot = D.meta.snapshot;
  D.meta.shift_days = days;
  if (!days) { return; }
  var ms = days * DAY;
  function day(iso) { return iso ? new Date(Date.parse(iso.slice(0, 10) + "T00:00:00Z") + ms).toISOString().slice(0, 10) : iso; }
  function stamp(iso) { return iso ? day(iso) + iso.slice(10) : iso; }
  D.meta.snapshot = day(D.meta.snapshot);
  D.meta.history_from = day(D.meta.history_from);
  D.requests.forEach(function (r) {
    r.invited = day(r.invited);
    r.closes = day(r.closes);
    if (r.requested_delivery) { r.requested_delivery = day(r.requested_delivery); }
    if (r.quote) {
      r.quote.submitted = stamp(r.quote.submitted);
      if (r.quote.decided) { r.quote.decided = day(r.quote.decided); }
    }
  });
})();
