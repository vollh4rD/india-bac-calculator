import assert from "node:assert/strict";
import { bodyWater, gramsOf, curve, estimate, LEGAL_LIMIT } from "./bac.js";

const man = { sex: "male", age: 30, heightCm: 175, weightKg: 70 };
const woman = { sex: "female", age: 30, heightCm: 160, weightKg: 55 };
const H = 3600e3, t0 = Date.UTC(2026, 11, 1, 18);

assert.ok(Math.abs(bodyWater(man) - 41.9) < 0.2, "Watson male");
assert.ok(Math.abs(gramsOf(60, 42.8) - 20.26) < 0.05, "large peg grams");

// One large peg of 42.8% whisky, empty stomach, 70 kg man: peak about 0.025-0.04%.
const peg = [{ at: t0, grams: gramsOf(60, 42.8) }];
const peak = Math.max(...curve(man, peg, { from: t0, to: t0 + 6 * H }).map((p) => p.bac));
assert.ok(peak > 0.022 && peak < 0.045, `peak ${peak}`);

// Food lowers and delays the peak.
const fedPeak = Math.max(...curve(man, peg, { fed: true, from: t0, to: t0 + 6 * H }).map((p) => p.bac));
assert.ok(fedPeak < peak, "food lowers peak");

// Same drink gives a higher BAC for a smaller person.
const wPeak = Math.max(...curve(woman, peg, { from: t0, to: t0 + 6 * H }).map((p) => p.bac));
assert.ok(wPeak > peak, "smaller body, higher BAC");

// Three strong beers over an hour: over the limit, under it and sober later, slow >= fast.
const beers = [0, 0.5, 1].map((h) => ({ at: t0 + h * H, grams: gramsOf(650, 8) }));
const e = estimate(man, beers, { now: t0 + 1.5 * H });
assert.ok(e.high > LEGAL_LIMIT && e.high >= e.low, `now ${e.high} ${e.low}`);
assert.ok(e.underLimitAt > t0 + 1.5 * H && e.soberAt > e.underLimitAt, "times ordered");
console.log("bac tests ok", { pegPeak: peak.toFixed(4), beersNow: e.high.toFixed(3), underIn: ((e.underLimitAt - t0) / H).toFixed(1) + "h" });
