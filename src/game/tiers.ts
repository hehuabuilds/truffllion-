/** Client-safe game constants: rarity tiers, layers, ranks. No answer data here. */

export type Tier = 0 | 1 | 2 | 3 | 4 | 5; // 0 = no dig (wrong / timeout)

export interface TierInfo {
  label: string;
  short: string;
  meters: number;
  points: number;
  /** Nominal share of players expected to give an answer of this tier. */
  share: number;
  color: string;
  dark: string;
  square: string; // share-card glyph
}

export const TIERS: Record<Tier, TierInfo> = {
  0: { label: "NO DIG", short: "—", meters: 0, points: 0, share: 0, color: "#8a7d72", dark: "#3b302b", square: "⬛" },
  1: { label: "COMMON", short: "C", meters: 40, points: 100, share: 0.2, color: "#c9d3dc", dark: "#4f5a66", square: "⬜" },
  2: { label: "UNCOMMON", short: "U", meters: 100, points: 250, share: 0.06, color: "#5fdc5a", dark: "#1f6a2a", square: "🟩" },
  3: { label: "RARE", short: "R", meters: 190, points: 500, share: 0.02, color: "#4aa8ff", dark: "#173f7a", square: "🟦" },
  4: { label: "VERY RARE", short: "V", meters: 300, points: 800, share: 0.006, color: "#b46bff", dark: "#4a2280", square: "🟪" },
  5: { label: "EXCEPTIONAL", short: "X", meters: 450, points: 1200, share: 0.0015, color: "#ffb020", dark: "#7a4a08", square: "🟧" },
};

export const QUESTIONS_PER_DAY = 7;
export const SECONDS_PER_QUESTION = 25;
export const PERFECT_BONUS = 500;

export interface LayerInfo {
  id: string;
  name: string;
  from: number; // depth in metres where it begins
}

export const LAYERS: LayerInfo[] = [
  { id: "meadow", name: "The Meadow", from: -Infinity },
  { id: "topsoil", name: "Topsoil", from: 1 },
  { id: "burrows", name: "The Burrows", from: 150 },
  { id: "mycelium", name: "The Mycelium", from: 400 },
  { id: "caverns", name: "The Caverns", from: 750 },
  { id: "forest", name: "The Forgotten Forest", from: 1250 },
  { id: "legendary", name: "The Legendary Truffle", from: 2000 },
];

export function layerIndexAt(depth: number): number {
  let i = 0;
  for (let k = 0; k < LAYERS.length; k++) if (depth >= LAYERS[k].from) i = k;
  return i;
}

export const RANKS: { name: string; from: number }[] = [
  { name: "Little Piglet", from: 0 },
  { name: "Root Rummager", from: 150 },
  { name: "Soil Sniffer", from: 400 },
  { name: "Mushroom Hunter", from: 750 },
  { name: "Truffle Hunter", from: 1200 },
  { name: "Truffle Connoisseur", from: 1800 },
  { name: "One in a Truffillion", from: 2500 },
];

export function rankFor(depth: number): string {
  let r = RANKS[0].name;
  for (const k of RANKS) if (depth >= k.from) r = k.name;
  return r;
}

/** Depth at which the legendary truffle rests (special finale for top ranks). */
export const LEGEND_DEPTH = 2600;

export function formatShare(share: number): string {
  if (share <= 0) return "";
  if (share >= 0.1) return `${Math.round(share * 100)}%`;
  if (share >= 0.01) return `${(share * 100).toFixed(1)}%`;
  return `1 in ${Math.round(1 / share).toLocaleString("en-US")}`;
}

export interface Judgement {
  status: "match" | "ai" | "none" | "timeout";
  canon: string | null;
  tier: Tier;
  meters: number;
  points: number;
  /** Fraction of players estimated/observed to give this answer. */
  share: number;
  basis: "estimated" | "observed" | "ai-estimated" | "none";
  sample?: number;
  example?: string;
}

export function totals(js: Pick<Judgement, "meters" | "points" | "tier">[]) {
  const depth = js.reduce((s, j) => s + j.meters, 0);
  const correct = js.filter((j) => j.tier > 0).length;
  const score =
    js.reduce((s, j) => s + j.points, 0) + (correct === QUESTIONS_PER_DAY && js.length === QUESTIONS_PER_DAY ? PERFECT_BONUS : 0);
  return { depth, score, correct };
}
