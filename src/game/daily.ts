import { BANK, type BankQuestion } from "./bank";
import { mulberry32 } from "./rng";
import { QUESTIONS_PER_DAY } from "./tiers";

/**
 * Deterministic daily set. Each day takes the 7 least-recently-used questions,
 * breaking ties with a seeded random order, so the bank rotates evenly and no
 * question repeats on consecutive days. Computed forward from day 1 and memoised.
 */
const memo: BankQuestion[][] = [];
const lastUsed = new Map<string, number>();

export function questionsForDay(day: number): BankQuestion[] {
  for (let d = memo.length + 1; d <= day; d++) {
    const rand = mulberry32(0x7a3f11 ^ Math.imul(d, 2654435761));
    const ranked = BANK.map((q) => ({ q, used: lastUsed.get(q.id) ?? 0, r: rand() }))
      .sort((a, b) => a.used - b.used || a.r - b.r)
      .slice(0, QUESTIONS_PER_DAY)
      .sort((a, b) => a.r - b.r)
      .map((x) => x.q);
    for (const q of ranked) lastUsed.set(q.id, d);
    memo.push(ranked);
  }
  return memo[day - 1];
}
