import { BANK, type BankQuestion } from "@/game/bank";
import { questionsForDay } from "@/game/daily";
import { QUESTIONS_PER_DAY, TIERS, type Tier } from "@/game/tiers";
import { playDepths, recentTiers, supabaseConfigured } from "./supabase";

/** Depth histogram resolution. Every tier's metres is a multiple of 10. */
export const STEP = 10;
const DEEPEST = (QUESTIONS_PER_DAY * TIERS[5].meters) / STEP;
/** Plays needed today before the curve is drawn from them alone. */
const MIN_OBSERVED = 50;
/**
 * How a typical digger's answers split across tiers (index = tier, 0 = a miss). This is a
 * guess, and counts as PRIOR_ANSWERS answers; every recorded play then pulls it to the truth.
 */
const TYPICAL_MIX = [0.12, 0.4, 0.28, 0.14, 0.05, 0.01];
const PRIOR_ANSWERS = 20 * QUESTIONS_PER_DAY;
/** First day scored with the current tiers; earlier plays would skew the mix. */
const MIX_FROM_DAY = 12;
/** Diggers differ: [skill, share of players]. Skill s multiplies the odds of tier t by e^(s*t). */
const SKILLS = [
  [-0.8, 0.07],
  [-0.4, 0.24],
  [0, 0.38],
  [0.4, 0.24],
  [0.8, 0.07],
];

export interface Distribution {
  basis: "observed" | "estimated";
  /** Players behind an observed curve. */
  n?: number;
  /** Probability mass per STEP-metre bin, index 0 = 0 m. */
  mass: number[];
}

/** Share of a question's answers in each tier. */
const tierShares = (q: BankQuestion) => {
  const n = [0, 0, 0, 0, 0, 0];
  for (const a of q.answers) n[a.tier] += 1 / q.answers.length;
  return n;
};
const bankAverage = BANK.map(tierShares)
  .reduce((s, n) => s.map((x, t) => x + n[t]))
  .map((x) => x / BANK.length);

/**
 * Estimated: each question starts from the typical mix, leaning towards the tiers it has
 * a bigger share of its answers in than usual. For each skill level the 7 questions convolve exactly, and
 * the curve is the blend of all skill levels.
 */
export function estimate(day: number, seen: number[] = []): Distribution {
  const mix = TYPICAL_MIX.map((p, t) => p * PRIOR_ANSWERS + (seen[t] ?? 0));
  const questions = questionsForDay(day).map((q) => {
    const n = tierShares(q);
    return mix.map((p, t) => (t === 0 ? p : p * Math.sqrt(n[t] / bankAverage[t])));
  });
  const total = new Array(DEEPEST + 1).fill(0);
  for (const [skill, players] of SKILLS) {
    let mass = [1];
    for (const q of questions) {
      const w = q.map((x, t) => x * Math.exp(skill * t));
      const sum = w.reduce((s, x) => s + x, 0);
      const next = new Array(mass.length + TIERS[5].meters / STEP).fill(0);
      mass.forEach((m, i) => w.forEach((x, t) => (next[i + TIERS[t as Tier].meters / STEP] += (m * x) / sum)));
      mass = next;
    }
    mass.forEach((m, i) => (total[i] += m * players));
  }
  return { basis: "estimated", mass: total };
}

/** Answers per tier across recent plays. Cached 5 min. */
let mixCache: { at: number; d: Promise<number[]> } | null = null;
function seenTiers(): Promise<number[]> {
  if (mixCache && Date.now() - mixCache.at < 300_000) return mixCache.d;
  const d = recentTiers(MIX_FROM_DAY)
    .then((plays) => {
      const n = [0, 0, 0, 0, 0, 0];
      for (const t of plays.flat()) if (t in n) n[t]++;
      return n;
    })
    .catch(() => []);
  mixCache = { at: Date.now(), d };
  return d;
}

const observed = new Map<number, { at: number; d: Promise<Distribution | null> }>();
function observe(day: number): Promise<Distribution | null> {
  const c = observed.get(day);
  if (c && Date.now() - c.at < 60_000) return c.d;
  const d = playDepths(day)
    .then((depths) => {
      if (depths.length < MIN_OBSERVED) return null;
      const mass = new Array(DEEPEST + 1).fill(0);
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
    return estimate(day, await seenTiers());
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
