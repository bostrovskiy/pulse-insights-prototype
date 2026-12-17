/* Insights tabs: overview, buyers, manufacturers, categories, pricing. */
window.INSIGHTS_LAYOUT = {
  sections: [
    { id: "overview", label: "Performance overview", lock: "why", blocks: ["b1", "b0", "b2", "b3", "b5", "b6", "b7", "b12"] },
    { id: "buyers", label: "Buyers", lock: "results", blocks: ["b4:buyer"] },
    { id: "manufacturers", label: "Manufacturers", lock: "results", blocks: ["b4:manufacturer"] },
    { id: "categories", label: "Categories", lock: "results", blocks: ["b4:category+demand"] },
    { id: "pricing", label: "Pricing", lock: "pricing", blocks: ["b10", "b8", "b9"] }
  ]
};
