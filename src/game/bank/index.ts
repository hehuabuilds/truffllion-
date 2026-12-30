import { european } from "./european";
import { asian } from "./asian";
import { global } from "./global";
import { cuisines } from "./cuisines";
import { produce } from "./produce";
import { baking } from "./baking";
import { drinks } from "./drinks";
import { kitchen } from "./kitchen";
import { asia } from "./asia";
import { everyday } from "./everyday";
import { looks } from "./looks";
import { culture } from "./culture";
import { basics } from "./basics";
import { occasions } from "./occasions";
import { flavours } from "./flavours";
import { oddities } from "./oddities";
import { moods } from "./moods";
import { moreWordplay, wordplay } from "./wordplay";
import type { BankQuestion } from "./types";

export type { BankQuestion, BankAnswer, CuratedTier } from "./types";

/** Questions about when, where or how you eat something: any kind of pie is still a pie. */
const LOOSE_BEFORE = new Set([
  ...everyday.map((q) => q.id),
  "on-stick", "smelly-food", "spicy-food", "crunchy-food", "layered-food", "stuffed-food", "chewy-food", "jiggly-food",
  "luxury-food", "made-with-milk", "eat-with-hands", "dip-in-chocolate", "salad-ingredient", "hated-food",
  ...occasions.map((q) => q.id),
  ...moods.map((q) => q.id).filter((id) => id !== "food-emoji"),
  ...flavours.map((q) => q.id).filter((id) => !id.endsWith("-flavour")),
  "allergy", "brown-food", "round-food", "salty-food", "bad-breath",
]);
/** Brands, which people name along with a flavour or a branch. */
const LOOSE_EITHER = new Set(["fizzy-drink", "fast-food-chain", "supermarket", "sweet-candy", "food-brand", "alcohol-brand"]);
/** Word lists and names, where borrowing a food's other names makes no sense. */
const NO_BORROWING = new Set([
  "food-mascot", "named-like-food", "food-title", "taste-word", "eating-word", "measure-word", "knife-or-prep", "menu-word",
  "kitchen-appliance", "on-table",
]);
for (const q of [...everyday, ...looks, ...basics, ...culture, ...occasions, ...flavours, ...oddities, ...moods]) {
  q.extra = LOOSE_EITHER.has(q.id) ? "either" : LOOSE_BEFORE.has(q.id) ? "before" : undefined;
  q.borrows = (!culture.includes(q) && !NO_BORROWING.has(q.id)) || LOOSE_EITHER.has(q.id);
}

/**
 * Order matters: past digs and existing duels are drawn from a prefix of this list.
 * Only ever append at the end, then add an entry to EPOCHS in ../daily.ts.
 */
const written: BankQuestion[] = [
  ...european, ...asian, ...global, // the original 20
  ...cuisines, ...produce, ...baking, ...drinks, ...kitchen,
  ...asia,
  ...everyday, ...looks, ...culture, ...basics,
];
const added: BankQuestion[] = [...occasions, ...flavours, ...oddities, ...moods];
const games = wordplay(written, added);
const moreGames = moreWordplay([...written, ...added]);
export const BANK: BankQuestion[] = [...written, ...games, ...added, ...moreGames];

/** What sort of question each one is, so a game can mix them. */
const KINDS = new Map<BankQuestion, string>();
for (const [kind, list] of Object.entries({
  everyday, looks, culture, basics, wordplay: [...games, ...moreGames], occasions, flavours, oddities, moods,
}))
  for (const q of list) KINDS.set(q, kind);
const kindOf = (q: BankQuestion) =>
  KINDS.get(q) ?? (/\b(dish|dessert|curry|noodle|street food|hawker)\b/i.test(q.prompt) ? "world" : "types");

/** The first `n` of a shuffled list, skipping ahead so that no kind of question comes up twice within four. */
export function mixed(list: BankQuestion[], n: number): BankQuestion[] {
  const rest = [...list];
  const out: BankQuestion[] = [];
  while (out.length < n && rest.length) {
    const recent = new Set(out.slice(-3).map(kindOf));
    const at = rest.findIndex((q) => !recent.has(kindOf(q)));
    out.push(...rest.splice(Math.max(at, 0), 1));
  }
  return out;
}

const byId = new Map(BANK.map((q) => [q.id, q]));
export function getQuestion(id: string): BankQuestion | undefined {
  return byId.get(id);
}
