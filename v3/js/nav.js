/* Insights sections, version 3: the supplier's own data only. "awards" is empty unless ?price=award or ?price=thirds is set. */
window.INSIGHTS_LAYOUT = {
  sections: [
    { id: "results", label: "Results", lock: "results", blocks: ["trial-top", "b1", "b0", "b2", "start", "b4", "b3", "b12", "trial", "opps"] },
    { id: "lost", label: "Lost quotes", lock: "lost", blocks: ["lost"] },
    { id: "pricing", label: "Pricing", lock: "pricing", blocks: ["b10", "awards", "b8", "repeats", "usual"] }
  ]
};
