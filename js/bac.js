// Blood alcohol estimate: Watson total body water + Widmark, first-order absorption,
// zero-order elimination. Pure functions, no DOM; also imported by the tests.

export const LEGAL_LIMIT = 0.03;       // % BAC = 30 mg per 100 ml of blood (Motor Vehicles Act, s.185)
export const ETHANOL_DENSITY = 0.789;  // g per ml
export const BLOOD_WATER = 0.806;      // fraction of blood that is water
export const ELIM = { slow: 0.010, mid: 0.015, fast: 0.020 }; // % BAC per hour

// Total body water in litres (Watson et al. 1980).
export function bodyWater({ sex, age, heightCm, weightKg }) {
  return sex === "female"
    ? -2.097 + 0.1069 * heightCm + 0.2466 * weightKg
    : 2.447 - 0.09516 * age + 0.1074 * heightCm + 0.3362 * weightKg;
}

export const gramsOf = (ml, abv) => ml * (abv / 100) * ETHANOL_DENSITY;

// Absorption rate per hour: about 15 min half-time on an empty stomach, about 45 with food.
export const absorptionRate = (fed) => (fed ? 0.92 : 2.77);

// Simulate BAC over time. drinks: [{ at: ms timestamp, grams }]. Returns points every stepMin.
export function curve(profile, drinks, { elim = ELIM.slow, fed = false, from, to, stepMin = 2 } = {}) {
  const tbw = bodyWater(profile);
  if (!(tbw > 0)) throw new Error("Check height, weight and age");
  const k = absorptionRate(fed);
  const toBac = (g) => (BLOOD_WATER * g) / (tbw * 10); // grams in body -> % BAC
  const sorted = [...drinks].sort((a, b) => a.at - b.at);
  const start = from ?? (sorted[0]?.at ?? Date.now());
  const end = to ?? start + 24 * 3600e3;
  const dtH = stepMin / 60;
  let gut = 0, bac = 0, i = 0;
  const pts = [];
  for (let t = start; t <= end; t += stepMin * 60e3) {
    while (i < sorted.length && sorted[i].at <= t) gut += sorted[i++].grams;
    const absorbed = gut * (1 - Math.exp(-k * dtH));
    gut -= absorbed;
    bac = Math.max(0, bac + toBac(absorbed) - elim * dtH);
    pts.push({ t, bac });
  }
  return pts;
}

// Summary at `now`: current BAC for slow/fast elimination, and when the cautious (slow) curve
// last drops under the limit and reaches zero.
export function estimate(profile, drinks, { fed = false, now = Date.now() } = {}) {
  if (!drinks.length) return null;
  const from = Math.min(...drinks.map((d) => d.at));
  const to = Math.max(now, from) + 30 * 3600e3;
  const slow = curve(profile, drinks, { elim: ELIM.slow, fed, from, to });
  const fast = curve(profile, drinks, { elim: ELIM.fast, fed, from, to });
  const at = (pts) => pts.reduce((best, p) => (Math.abs(p.t - now) < Math.abs(best.t - now) ? p : best)).bac;
  const lastAbove = (pts, lim) => {
    let last = null;
    for (const p of pts) if (p.bac > lim) last = p.t;
    return last;
  };
  const peak = slow.reduce((m, p) => (p.bac > m.bac ? p : m), slow[0]);
  const under = lastAbove(slow, LEGAL_LIMIT);
  const zero = lastAbove(slow, 0);
  return {
    high: at(slow), low: at(fast), peak,
    underLimitAt: under && under > now ? under : null,
    soberAt: zero && zero > now ? zero : null,
    slow, fast,
  };
}
