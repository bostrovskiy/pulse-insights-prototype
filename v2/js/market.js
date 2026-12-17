/* Fictional market figures by broad category. Shares are of the supplier's own quotes, rounded to 5 percent. No pool sizes, no other supplier's price. */
window.PROTO_MARKET = {
  prices: {
    electrical: { enough: true, lowest: 20, middle: 35, highest: 45, winAtOrBelow: 60, winAbove: 30 },
    workshop: { enough: true, lowest: 40, middle: 40, highest: 20, winAtOrBelow: 60, winAbove: 45 },
    safety: { enough: true, lowest: 35, middle: 40, highest: 25, winAtOrBelow: 55, winAbove: 45 },
    hydraulics: { enough: true, lowest: 20, middle: 35, highest: 45, winAtOrBelow: 40, winAbove: 20 },
    fasteners: { enough: false }
  },
  demand: {
    electrical: { enough: true, posted: "2,500\u20135,000" },
    workshop: { enough: true, posted: "1,000\u20132,500" },
    safety: { enough: true, posted: "1,000\u20132,500" },
    hydraulics: { enough: true, posted: "500\u20131,000" },
    fasteners: { enough: false }
  },
  keywords: {
    electrical: ["relay module", "contactor", "circuit breaker", "terminal block", "panel enclosure", "wire duct"],
    workshop: ["socket set", "drill bits", "cutting disc", "hand file"],
    safety: ["nitrile gloves", "safety glasses", "hard hat", "hi-vis vest"],
    hydraulics: ["hydraulic hose", "hose fitting", "pneumatic valve"],
    fasteners: ["hex bolt", "anchor bolt", "washer"]
  }
};
