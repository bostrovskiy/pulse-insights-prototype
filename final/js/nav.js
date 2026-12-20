/* Insights, final mockup. Release 1 (every flag off): Results and Pricing. The "Lost quotes" flag adds Lost quotes. */
window.INSIGHTS_LAYOUT = {
  sections: [
    { id: "results", label: "Results", lock: "results", blocks: ["trial-top", "b1", "b2", "open", "trial", "b0", "start", "b3", "b4", "b12", "opps"] }
  ].concat(window.PROTO_FLAG("lost") ? [{ id: "lost", label: "Lost quotes", lock: "lost", blocks: ["lost"] }] : [])
    .concat([{ id: "pricing", label: "Pricing", lock: "pricing", blocks: ["b10", "b8", "repeats", "usual"] }])
};
