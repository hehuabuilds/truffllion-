import { TIERS, type Tier } from "./tiers";

/**
 * Rarity model.
 *
 * Before there is real data every answer uses its curated tier's nominal share
 * ("estimated"). Once a question has enough plays, the observed frequency is
 * blended with that prior (additive smoothing with PRIOR_WEIGHT pseudo-plays),
 * so one or two early answers can't swing a score.
 */
export const MIN_SAMPLE = 200;
export const PRIOR_WEIGHT = 60;

export function tierFromShare(share: number): Exclude<Tier, 0> {
  if (share >= 0.12) return 1;
  if (share >= 0.035) return 2;
  if (share >= 0.011) return 3;
  if (share >= 0.0035) return 4;
  return 5;
}

export interface Observed {
  count: number;
  total: number;
}

export function blendedRarity(curated: Exclude<Tier, 0>, obs?: Observed) {
  const prior = TIERS[curated].share;
  if (!obs || obs.total < MIN_SAMPLE) {
    return { tier: curated, share: prior, basis: "estimated" as const };
  }
  const share = (obs.count + PRIOR_WEIGHT * prior) / (obs.total + PRIOR_WEIGHT);
  return { tier: tierFromShare(share), share, basis: "observed" as const, sample: obs.total };
}
