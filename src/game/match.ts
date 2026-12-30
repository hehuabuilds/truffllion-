/**
 * Answer matching: case, accents, punctuation, plurals, transliteration
 * variants and small typos all resolve to a curated canonical answer.
 *
 *   "Char koay teow" → skeleton "charkoayteow" ≈ "charkwayteow" (1 edit)
 */
import { BANK } from "./bank";
import type { BankAnswer, BankQuestion } from "./bank/types";
import { normalize, singularWord, skeleton } from "./words";

export { normalize, skeleton };

const GENERIC = new Set([
  "pasta", "cheese", "fromage", "mushroom", "mushrooms", "apple", "apples", "noodle", "noodles",
  "mian", "bread", "fruit", "flower", "flowers", "sausage", "dumpling", "dumplings", "herb",
  "spice", "pepper", "chili", "chilli", "chile", "dessert", "variety", "type", "dish", "the",
]);

/** Describing words: "grilled halibut" is halibut, "homemade gyoza" is gyoza. */
const STYLES = new Set([
  "homemade", "fresh", "classic", "traditional", "authentic", "spicy", "crispy", "crunchy", "creamy", "grilled",
  "roast", "roasted", "fried", "baked", "steamed", "boiled", "stewed", "braised", "toasted", "smoked", "dried",
  "salted", "seasoned", "marinated", "raw", "cooked", "sliced", "chopped", "frozen", "mini", "baby", "small",
  "large", "big", "giant", "plain", "organic", "wild", "stuffed",
]);

/** What a dish is made with: "lamb casserole" is a casserole. */
const FILLINGS = new Set([
  "chicken", "beef", "pork", "lamb", "mutton", "goat", "turkey", "duck", "fish", "salmon", "tuna", "prawn", "shrimp",
  "crab", "seafood", "bacon", "ham", "cheese", "cheesy", "egg", "mushroom", "potato", "vegetable", "veg", "veggie",
  "vegetarian", "vegan", "tofu", "bean",
]);

/** Whose organ it is: "ox heart" is heart. */
const ANIMALS = new Set([
  "chicken", "beef", "pork", "lamb", "mutton", "goat", "turkey", "duck", "goose", "fish", "cod", "pig", "cow", "ox",
  "bull", "calf", "calve", "veal", "sheep", "deer", "venison", "rabbit", "monkey", "animal",
]);

/** Questions about ingredients or drinks, where "chicken X" is not a kind of X. Newer ones say so with `dishes: false`. */
const NOT_DISHES = new Set([
  "pasta", "french-cheese", "apple", "herb", "mushroom", "tropical-fruit", "edible-flower", "spice", "chili",
  "cocktail", "tea", "coffee", "beer-style", "spirit", "wine-grape", "root-veg", "legume", "nut-seed", "citrus",
  "berry", "leafy-green", "fish", "shellfish", "beef-cut", "squash", "pizza-topping", "ice-cream", "sauce",
  "cooking-method", "kitchen-tool", "grain", "cooking-fat", "tomato", "chocolate-bar", "breakfast-cereal",
  "bubble-tea", "asian-condiment", "sushi", "hotpot", "asian-fruit-veg", "cake", "cookie", "blood-dish",
  "leaf-wrapped", "fermented", "named-after-person",
]);

const isDishes = (q: BankQuestion) => q.dishes ?? !NOT_DISHES.has(q.id);

function variants(norm: string, extra: readonly string[] = []): string[] {
  const isExtra = (w: string) => extra.includes(singularWord(w));
  const isGeneric = (w: string) => GENERIC.has(singularWord(w)) || isExtra(w);
  const out = new Set<string>([norm]);
  const words = norm.split(" ");
  // drop leading/trailing generic words ("orecchiette pasta", "the brie")
  const strip = (skip: (w: string) => boolean) => {
    let a = 0;
    let b = words.length;
    while (a < b && skip(words[a])) a++;
    while (b > a && skip(words[b - 1])) b--;
    return words.slice(a, b).join(" ");
  };
  // When every word is generic ("mushroom soup"), drop only the question's own
  // word, so "mushroom" counts and a bare "soup" does not.
  out.add(strip(isGeneric) || strip(isExtra));
  // "a", "an" articles
  if (words[0] === "a" || words[0] === "an") out.add(words.slice(1).join(" "));
  return [...out].filter(Boolean);
}

/** Slips between two words: a letter missed, added, changed or, as in "slamon", swapped with the next. */
function slips(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let older: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      let d = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, older[j - 2] + 1);
      row.push(d);
      if (d < rowMin) rowMin = d;
    }
    if (rowMin > max) return max + 1;
    older = prev;
    prev = row;
  }
  return prev[b.length];
}

function tolerance(len: number): number {
  if (len <= 4) return 0;
  if (len <= 8) return 1;
  if (len <= 15) return 2;
  return 3;
}

interface IndexEntry {
  key: string;
  /** First letter as typed. */
  first: string;
  words: string[];
}

interface AnswerEntry extends IndexEntry {
  answer: BankAnswer;
}

const wordsOf = (norm: string) => norm.split(" ").map(skeleton);

interface QuestionIndex {
  exact: Map<string, BankAnswer>;
  skel: Map<string, BankAnswer>;
  entries: AnswerEntry[];
}

const cache = new WeakMap<BankQuestion, QuestionIndex>();

function better(a: BankAnswer | undefined, b: BankAnswer): BankAnswer {
  // Duplicate keys across entries: favour the more common reading (lower tier).
  return a && a.tier <= b.tier ? a : b;
}

function indexFor(q: BankQuestion): QuestionIndex {
  let idx = cache.get(q);
  if (idx) return idx;
  idx = { exact: new Map(), skel: new Map(), entries: [] };
  const add = (v: string, ans: BankAnswer, full: boolean) => {
    const sk = skeleton(v);
    // an answer's own name beats a shortening of another: "salad" is not "pasta salad"
    if (full || !fullNames.has(v)) idx!.exact.set(v, better(idx!.exact.get(v), ans));
    if (sk.length < 2) return;
    if (full || !fullNames.has(sk)) idx!.skel.set(sk, better(idx!.skel.get(sk), ans));
    idx!.entries.push({ key: sk, first: v[0], words: wordsOf(v), answer: ans });
  };
  const fullNames = new Set<string>();
  const named = q.answers.flatMap((ans) => ans.names.map((name) => ({ ans, norm: normalize(name) })));
  for (const { norm } of named) fullNames.add(norm).add(skeleton(norm));
  for (const { ans, norm } of named)
    for (const v of variants(norm, q.generic)) add(v, ans, v === norm);
  cache.set(q, idx);
  return idx;
}

let foods: Map<string, BankAnswer[]> | null = null;

/** Every answer in the whole bank, by exact name. */
function foodsNamed(norm: string): BankAnswer[] {
  if (!foods) {
    foods = new Map();
    for (const q of BANK) {
      for (const ans of q.answers) {
        for (const name of ans.names) {
          const key = normalize(name);
          const list = foods.get(key);
          if (list) list.push(ans);
          else foods.set(key, [ans]);
        }
      }
    }
  }
  return foods.get(norm) ?? [];
}

/**
 * True when the input is a correctly spelled food that isn't this answer:
 * "mustard" is not a typo of "custard". Alternate spellings the bank lists
 * together anywhere ("som tum/som tam") still count as the same food.
 */
function isAnotherFood(norm: string, answer: BankAnswer): boolean {
  const known = foodsNamed(norm);
  if (known.length === 0) return false;
  const target = new Set(answer.names.map(normalize));
  return !known.some((a) => a.names.some((n) => target.has(normalize(n))));
}

/** The input without leading describing words, longest first: "spicy lamb curry" → "lamb curry", "curry". */
function plainer(q: BankQuestion, norm: string): string[] {
  const words = norm.split(" ");
  const out: string[] = [];
  for (let i = 0; i < words.length - 1; i++) {
    const w = singularWord(words[i]);
    const skip =
      STYLES.has(w) || (q.id === "offal" ? ANIMALS.has(w) : isDishes(q) && FILLINGS.has(w));
    if (!skip) break;
    out.push(words.slice(i + 1).join(" "));
  }
  return out;
}

/** The easy answer inside a longer name. Never a rare one: extra words can't be a way to dig deeper. */
function withoutExtras(where: "before" | "either", norm: string, idx: QuestionIndex): BankAnswer | null {
  const words = norm.split(" ");
  const parts = words.slice(1).map((_, i) => words.slice(i + 1).join(" "));
  if (where === "either") parts.push(...words.slice(1).map((_, i) => words.slice(0, words.length - 1 - i).join(" ")));
  for (const part of parts) {
    const hit = idx.exact.get(part) ?? idx.skel.get(skeleton(part));
    if (hit && hit.tier <= 2) return hit;
  }
  return null;
}

/**
 * Whether two names could be the same thing misspelled. Word by word where they line up, so "fish sausage" is not
 * a typo of "beef sausage", and people rarely get the first letter wrong: "batfish" is not "catfish".
 */
function plausibleTypo(a: IndexEntry, b: IndexEntry, d: number): boolean {
  if (a.first !== b.first && (d > 1 || a.key.length < 8)) return false;
  if (a.words.length === 1 || a.words.length !== b.words.length) return true;
  return a.words.every((w, i) => {
    const size = Math.max(w.length, b.words[i].length);
    const max = size <= 4 ? 1 : size <= 7 ? 2 : 3;
    return slips(w, b.words[i], max) <= max;
  });
}

const COLOURS = new Set(["red", "green", "yellow", "orange", "purple", "white", "pink", "black", "brown", "blue"]);

/** "Green orange" for a red, white or pink food: only the bank's own names may mention another colour. */
function wrongColour(q: BankQuestion, norm: string): boolean {
  const asked = q.id.replace(/-food$/, "");
  return COLOURS.has(asked) && norm.split(" ").some((w) => COLOURS.has(w) && w !== asked);
}

export interface MatchResult {
  answer: BankAnswer;
  how: "exact" | "skeleton" | "fuzzy";
}

export function matchAnswer(q: BankQuestion, raw: string): MatchResult | null {
  const norm = normalize(raw);
  if (norm.replace(/ /g, "").length < 2) return null;
  if (q.rule && !q.rule(norm)) return null;
  const idx = indexFor(q);
  const vs = variants(norm, q.generic);

  for (const v of vs) {
    const hit = idx.exact.get(v);
    if (hit) return { answer: hit, how: "exact" };
  }
  for (const v of vs) {
    const hit = idx.skel.get(skeleton(v));
    if (hit) return { answer: hit, how: "skeleton" };
  }
  // A described version of an answer. For ingredients the whole name must not be a food of its own
  // ("fried rice" is not a grain).
  if (isDishes(q) || foodsNamed(norm).length === 0) {
    for (const p of plainer(q, norm)) {
      for (const v of variants(p, q.generic)) {
        const hit = idx.exact.get(v) ?? idx.skel.get(skeleton(v));
        if (hit) return { answer: hit, how: "skeleton" };
      }
    }
  }
  // Another name for an answer that the bank gives under some other question: "coca cola" is Coke.
  if (q.borrows && !wrongColour(q, norm)) {
    for (const food of foodsNamed(norm)) {
      // through the food's main name only, as its other names can stray from each other
      const hit = idx.exact.get(normalize(food.canon));
      if (hit) return { answer: hit, how: "skeleton" };
    }
  }
  // Fuzzy: unique best within tolerance. Ambiguous ties are rejected.
  let best: BankAnswer | null = null;
  let bestD = Infinity;
  let tie = false;
  for (const v of vs) {
    const sk = skeleton(v);
    const tol = tolerance(sk.length);
    if (tol === 0) continue;
    const typed = { key: sk, first: v[0], words: wordsOf(v) };
    for (const e of idx.entries) {
      const d = slips(sk, e.key, Math.min(tol, tolerance(e.key.length)));
      if (d > Math.min(tol, tolerance(e.key.length)) || !plausibleTypo(typed, e, d)) continue;
      if (d < bestD) {
        bestD = d;
        best = e.answer;
        tie = false;
      } else if (d === bestD && best && e.answer !== best) {
        tie = true;
      }
    }
  }
  if (best && !tie && !isAnotherFood(norm, best)) return { answer: best, how: "fuzzy" };
  const obvious = q.extra && withoutExtras(q.extra, norm, idx);
  if (obvious) return { answer: obvious, how: "skeleton" };
  return null;
}
