import { european } from "./european";
import { asian } from "./asian";
import { global } from "./global";
import type { BankQuestion } from "./types";

export type { BankQuestion, BankAnswer, CuratedTier } from "./types";

/** Order matters: it is the base order shuffled for daily selection. Append new questions at the end. */
export const BANK: BankQuestion[] = [...european, ...asian, ...global];

const byId = new Map(BANK.map((q) => [q.id, q]));
export function getQuestion(id: string): BankQuestion | undefined {
  return byId.get(id);
}
