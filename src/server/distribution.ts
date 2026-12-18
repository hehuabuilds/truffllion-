import { questionsForDay } from "@/game/daily";
import { QUESTIONS_PER_DAY, TIERS } from "@/game/tiers";
import { playDepths, supabaseConfigured } from "./supabase";

/** Depth histogram resolution. Every tier's metres is a multiple of 10. */
export const STEP = 10;
const MIN_OBSERVED = 50;
/** Assumed share of players who find nothing before time runs out. */
const MISS_RATE = 0.12;
/** Most players any rarer tier can hold, per question (index = tier). */
const TIER_CAP = [0, 0, 0.2, 0.07, 0.02, 0.005];

export interface Distribution {
  basis: "observed" | "estimated";
  /** Players behind an observed curve. */
  n?: number;
  /** Probability mass per STEP-metre bin, index 0 = 0 m. */
  mass: number[];
}

/**
 * Estimated: a typical digger picks each answer in proportion to its curated
 * share, so each question gives a tier mix; the 7 questions convolve exactly.
 */
const estimated = new Map<number, Distribution>();
function estimate(day: number): Distribution {
  const hit = estimated.get(day);
  if (hit) return hit;
  let mass = [1];
  for (const q of questionsForDay(day)) {
    const w = [0, 0, 0, 0, 0, 0];
    for (const a of q.answers) w[a.tier] += TIERS[a.tier].share;
    // real answers are Zipf-like: the long tails hold far fewer players than
    // their per-answer estimates add up to, so cap each rarer tier's mass
    for (let t = 2; t <= 5; t++) w[t] = Math.min(w[t], TIER_CAP[t]);
    const sum = w.reduce((s, x) => s + x, 0) || 1;
    const p = w.map((x) => (x / sum) * (1 - MISS_RATE));
    p[0] += MISS_RATE;
    const next = new Array(mass.length + 45).fill(0);
    mass.forEach((m, i) => {
      if (!m) return;
      p.forEach((pt, t) => {
        if (pt) next[i + TIERS[t as 0].meters / STEP] += m * pt;
      });
    });
    mass = next;
  }
  const d: Distribution = { basis: "estimated", mass };
  estimated.set(day, d);
  return d;
}

const observed = new Map<number, { at: number; d: Promise<Distribution | null> }>();
function observe(day: number): Promise<Distribution | null> {
  const c = observed.get(day);
  if (c && Date.now() - c.at < 60_000) return c.d;
  const d = playDepths(day)
    .then((depths) => {
      if (depths.length < MIN_OBSERVED) return null;
      const mass = new Array(Math.ceil((QUESTIONS_PER_DAY * TIERS[5].meters) / STEP) + 1).fill(0);
      for (const x of depths) mass[Math.min(mass.length - 1, Math.max(0, Math.round(x / STEP)))] += 1 / depths.length;
      return { basis: "observed", n: depths.length, mass } as Distribution;
    })
    .catch(() => null);
  observed.set(day, { at: Date.now(), d });
  return d;
}

export async function distributionFor(day: number): Promise<Distribution> {
  if (supabaseConfigured()) {
    const o = await observe(day);
    if (o) return o;
  }
  return estimate(day);
}

/** Share of diggers strictly shallower than `depth`, plus half of any tie. */
export function betterThan(d: Distribution, depth: number): number {
  const k = Math.round(depth / STEP);
  let below = 0;
  for (let i = 0; i < Math.min(k, d.mass.length); i++) below += d.mass[i];
  return below + (d.mass[k] ?? 0) / 2;
}
