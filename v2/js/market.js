/* Invented market figures by broad category. Shares are of the supplier's own quotes, rounded to 5 percent. No pool sizes, no other supplier's price. Win rates are set from the supplier's own win rate in insights.js. */
window.PROTO_MARKET = {
  /* Where the market has enough requests like this supplier's to compare prices. */
  enoughFor: { small: [], medium: [], regular: [], large: ["electrical", "workshop", "hydraulics"] },
  prices: {
    electrical: { enough: true, lowest: 20, middle: 35, highest: 45 },
    workshop: { enough: true, lowest: 40, middle: 40, highest: 20 },
    safety: { enough: true, lowest: 35, middle: 40, highest: 25 },
    hydraulics: { enough: true, lowest: 20, middle: 35, highest: 45 },
    fasteners: { enough: false }
  },
  demand: {
    electrical: { enough: true, posted: "2,500\u20135,000" },
    workshop: { enough: true, posted: "1,000\u20132,500" },
    safety: { enough: true, posted: "1,000\u20132,500" },
    hydraulics: { enough: true, posted: "500\u20131,000" },
    fasteners: { enough: false },
    bearings: { enough: true, posted: "1,000\u20132,500" },
    pumps: { enough: true, posted: "500\u20131,000" },
    janitorial: { enough: true, posted: "1,000\u20132,500" },
    lubricants: { enough: true, posted: "500\u20131,000" },
    lighting: { enough: true, posted: "500\u20131,000" }
  },
  keywords: {
    electrical: ["relay module", "contactor", "circuit breaker", "terminal block", "panel enclosure", "wire duct"],
    workshop: ["socket set", "drill bits", "cutting disc", "hand file"],
    safety: ["nitrile gloves", "safety glasses", "hard hat", "hi-vis vest"],
    hydraulics: ["hydraulic hose", "hose fitting", "pneumatic valve"],
    fasteners: ["hex bolt", "anchor bolt", "washer"],
    bearings: ["ball bearing", "v-belt", "roller chain"],
    pumps: ["gate valve", "pump seal"],
    janitorial: ["trash liners", "floor cleaner"],
    lubricants: ["grease", "gear oil"],
    lighting: ["led tube", "wall pack"]
  }
};
