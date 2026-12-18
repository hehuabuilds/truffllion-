import type { BankQuestion } from "@/game/bank";
import { matchAnswer } from "@/game/match";
import { blendedRarity } from "@/game/rarity";
import { TIERS, type Judgement, type Tier } from "@/game/tiers";
import { aiConfigured, judgeWithAi } from "./ai";
import { answerCounts, supabaseConfigured } from "./supabase";

/** AI-verified answers never score above this tier: unverified ≠ exceptional. */
const AI_TIER_CAP = 3;

export const NONE = "__none__";

async function observedFor(qid: string, canon: string) {
  if (!supabaseConfigured()) return undefined;
  try {
    const counts = await answerCounts(qid);
    let total = 0;
    for (const n of counts.values()) total += n;
    return { count: counts.get(canon) ?? 0, total };
  } catch {
    return undefined;
  }
}

export async function judge(q: BankQuestion, raw: string | null): Promise<Judgement> {
  const text = (raw ?? "").slice(0, 80);
  if (!text.trim()) {
    return { status: "timeout", canon: null, tier: 0, meters: 0, points: 0, share: 0, basis: "none", example: q.example };
  }

  const m = matchAnswer(q, text);
  if (m) {
    const r = blendedRarity(m.answer.tier, await observedFor(q.id, m.answer.canon));
    const t = TIERS[r.tier];
    return {
      status: "match",
      canon: m.answer.canon,
      tier: r.tier,
      meters: t.meters,
      points: t.points,
      share: r.share,
      basis: r.basis,
      sample: "sample" in r ? r.sample : undefined,
    };
  }

  if (aiConfigured()) {
    const v = await judgeWithAi(q.prompt, text);
    if (v?.valid) {
      const tier = Math.max(1, Math.min(AI_TIER_CAP, v.rarity)) as Tier;
      const t = TIERS[tier];
      return {
        status: "ai",
        canon: v.canonical.slice(0, 60) || text,
        tier,
        meters: t.meters,
        points: t.points,
        share: t.share,
        basis: "ai-estimated",
      };
    }
  }

  return { status: "none", canon: null, tier: 0, meters: 0, points: 0, share: 0, basis: "none", example: q.example };
}
