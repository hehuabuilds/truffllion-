import { BANK, mixed, type BankQuestion } from "./bank";
import { mulberry32 } from "./rng";
import { QUESTIONS_PER_DAY } from "./tiers";

/**
 * How much of the bank is in play from a given day. When you append questions, add an
 * entry starting on a day that hasn't begun yet, so no past or current dig changes.
 */
const EPOCHS = [
  { from: 1, size: 20 },
  { from: 10, size: 96 },
  { from: 12, size: 179 },
  { from: 15, size: 260 },
];
/** From this day on, one dig never leans on a single kind of question. */
const MIXED_FROM = 12;

/**
 * Deterministic daily set. Each day draws 7 at random from the least recently used
 * quarter of the bank: unseen questions come first, nothing returns for a good while,
 * and the same seven don't keep turning up together. Computed forward from day 1 and
 * memoised.
 */
const memo: BankQuestion[][] = [];
const lastUsed = new Map<string, number>();

export function questionsForDay(day: number): BankQuestion[] {
  for (let d = memo.length + 1; d <= day; d++) {
    const rand = mulberry32(0x7a3f11 ^ Math.imul(d, 2654435761));
    const size = EPOCHS.findLast((e) => d >= e.from)!.size;
    const pool = BANK.slice(0, size).map((q) => ({ q, used: lastUsed.get(q.id) ?? 0, r: rand() }))
      .sort((a, b) => a.used - b.used || a.r - b.r)
      .slice(0, Math.max(QUESTIONS_PER_DAY, Math.floor(size / 4)))
      .sort((a, b) => a.r - b.r)
      .map((x) => x.q);
    const today = d >= MIXED_FROM ? mixed(pool, QUESTIONS_PER_DAY) : pool.slice(0, QUESTIONS_PER_DAY);
    for (const q of today) lastUsed.set(q.id, d);
    memo.push(today);
  }
  return memo[day - 1];
}
