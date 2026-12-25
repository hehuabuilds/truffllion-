/**
 * Answer matching: case, accents, punctuation, plurals, transliteration
 * variants and small typos all resolve to a curated canonical answer.
 *
 *   "Char koay teow" → skeleton "charkoayteow" ≈ "charkwayteow" (1 edit)
 */
import { BANK } from "./bank";
import type { BankAnswer, BankQuestion } from "./bank/types";

const GENERIC = new Set([
  "pasta", "cheese", "fromage", "mushroom", "mushrooms", "apple", "apples", "noodle", "noodles",
  "mian", "bread", "fruit", "flower", "flowers", "sausage", "dumpling", "dumplings", "herb",
  "spice", "pepper", "chili", "chilli", "chile", "dessert", "variety", "type", "dish", "the",
]);

export function normalize(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ß/g, "ss")
    .replace(/[æ]/g, "ae")
    .replace(/[œ]/g, "oe")
    .replace(/[ø]/g, "o")
    .replace(/[ł]/g, "l")
    .replace(/[đ]/g, "d")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’‘`´]/g, "")
    .replace(/[^a-z0-9\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function singularWord(w: string): string {
  if (w.length <= 3) return w;
  if (w.endsWith("ies") && w.length > 4) return w.slice(0, -3) + "y";
  if (/(ches|shes|xes|sses|oes)$/.test(w)) return w.slice(0, -2);
  if (w.endsWith("s") && !w.endsWith("ss") && !w.endsWith("us")) return w.slice(0, -1);
  return w;
}

/** Asian food words with several everyday romanisations. */
const SPELLINGS: Record<string, string> = {
  siew: "siu", kuih: "kueh", kue: "kueh", mie: "mee",
  doufu: "tofu", dofu: "tofu", taufu: "tofu", tauhu: "tofu", tahu: "tofu",
  tiao: "teow", tiaw: "teow", kuey: "kway", koay: "kway", kuay: "kway", nasik: "nasi", sambel: "sambal",
};

/** Phonetic-ish skeleton that folds common romanisation/spelling differences. */
export function skeleton(norm: string): string {
  const words = norm.split(" ").map((w) => SPELLINGS[w] ?? singularWord(w));
  let s = words.join("");
  s = s
    .replace(/ph/g, "f")
    .replace(/gh/g, "g")
    .replace(/wh/g, "w")
    .replace(/ck/g, "k")
    .replace(/qu/g, "kw")
    .replace(/q/g, "k")
    .replace(/c(?=[aou]|$)/g, "k")
    .replace(/x/g, "ks")
    .replace(/y/g, "i")
    .replace(/ee/g, "i")
    .replace(/oo/g, "u")
    .replace(/ou/g, "u")
    .replace(/w(?=[aeiou])/g, "u")
    .replace(/h(?![aeiou])/g, "")
    .replace(/(.)\1+/g, "$1");
  return s;
}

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

function levenshtein(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const prev = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    let rowMin = prev[0];
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
      if (prev[j] < rowMin) rowMin = prev[j];
    }
    if (rowMin > max) return max + 1;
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
  answer: BankAnswer;
}

interface QuestionIndex {
  exact: Map<string, BankAnswer>;
  skel: Map<string, BankAnswer>;
  entries: IndexEntry[];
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
  for (const ans of q.answers) {
    for (const name of ans.names) {
      for (const v of variants(normalize(name), q.generic)) {
        idx.exact.set(v, better(idx.exact.get(v), ans));
        const sk = skeleton(v);
        if (sk.length >= 2) {
          idx.skel.set(sk, better(idx.skel.get(sk), ans));
          idx.entries.push({ key: sk, answer: ans });
        }
      }
    }
  }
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

export interface MatchResult {
  answer: BankAnswer;
  how: "exact" | "skeleton" | "fuzzy";
}

export function matchAnswer(q: BankQuestion, raw: string): MatchResult | null {
  const norm = normalize(raw);
  if (norm.replace(/ /g, "").length < 2) return null;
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
  // Fuzzy: unique best within tolerance. Ambiguous ties are rejected.
  let best: BankAnswer | null = null;
  let bestD = Infinity;
  let tie = false;
  for (const v of vs) {
    const sk = skeleton(v);
    const tol = tolerance(sk.length);
    if (tol === 0) continue;
    for (const e of idx.entries) {
      const d = levenshtein(sk, e.key, Math.min(tol, tolerance(e.key.length)));
      if (d > Math.min(tol, tolerance(e.key.length))) continue;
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
  return null;
}
