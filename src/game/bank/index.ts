import { european } from "./european";
import { asian } from "./asian";
import { global } from "./global";
import { cuisines } from "./cuisines";
import { produce } from "./produce";
import { baking } from "./baking";
import { drinks } from "./drinks";
import { kitchen } from "./kitchen";
import { asia } from "./asia";
import type { BankQuestion } from "./types";

export type { BankQuestion, BankAnswer, CuratedTier } from "./types";

/**
 * Order matters: past digs and existing duels are drawn from a prefix of this list.
 * Only ever append at the end, then add an entry to EPOCHS in ../daily.ts.
 */
export const BANK: BankQuestion[] = [
  ...european, ...asian, ...global, // the original 20
  ...cuisines, ...produce, ...baking, ...drinks, ...kitchen,
  ...asia,
];

const byId = new Map(BANK.map((q) => [q.id, q]));
export function getQuestion(id: string): BankQuestion | undefined {
  return byId.get(id);
}
