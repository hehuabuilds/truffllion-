/**
 * Question bank types + a compact DSL for authoring answers.
 *
 * Each answer line:  `<tier> <Display name>/<alias>/<alias>; <Next answer>/<alias>`
 *   tier 1 = common · 2 = uncommon · 3 = rare · 4 = very rare · 5 = exceptional
 * The first name is the canonical (display) name; the rest are alternative
 * names, regional spellings and transliterations.
 */
export type CuratedTier = 1 | 2 | 3 | 4 | 5;

export interface BankAnswer {
  canon: string;
  names: string[];
  tier: CuratedTier;
}

export interface BankQuestion {
  id: string;
  prompt: string;
  /** Shown when the player misses, as a gentle nudge. Must be a tier-1 answer. */
  example: string;
  answers: BankAnswer[];
  /** Words that add nothing for this prompt, so "carrot" and "carrot cake" both count. */
  generic?: string[];
}

export function defineQuestion(
  id: string,
  prompt: string,
  example: string,
  raw: string,
  generic?: string[],
): BankQuestion {
  const answers: BankAnswer[] = [];
  for (const line of raw.split("\n")) {
    const l = line.trim();
    if (!l || l.startsWith("#")) continue;
    const m = /^([1-5])\s+(.+)$/.exec(l);
    if (!m) throw new Error(`Bad answer line in ${id}: ${l}`);
    for (const entry of m[2].split(";")) {
      const names = entry.split("/").map((s) => s.trim()).filter(Boolean);
      if (names.length) answers.push({ canon: names[0], names, tier: Number(m[1]) as CuratedTier });
    }
  }
  return { id, prompt, example, answers, generic };
}
