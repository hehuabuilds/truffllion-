/**
 * Answer matching: case, accents, punctuation, plurals, transliteration
 * variants and small typos all resolve to a curated canonical answer.
 *
 *   "Char koay teow" → skeleton "charkoayteow" ≈ "charkwayteow" (1 edit)
 */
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

/** Phonetic-ish skeleton that folds common romanisation/spelling differences. */
export function skeleton(norm: string): string {
  const words = norm.split(" ").map(singularWord);
  let s = words.join("");
  s = s
    .replace(/ph/g, "f")
    .replace(/gh/g, "g")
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

function variants(norm: string): string[] {
  const out = new Set<string>([norm]);
  const words = norm.split(" ");
  // drop leading/trailing generic words ("orecchiette pasta", "the brie")
  let a = 0;
  let b = words.length;
  while (b - a > 1 && GENERIC.has(singularWord(words[a]))) a++;
  while (b - a > 1 && GENERIC.has(singularWord(words[b - 1]))) b--;
  out.add(words.slice(a, b).join(" "));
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
      for (const v of variants(normalize(name))) {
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

export interface MatchResult {
  answer: BankAnswer;
  how: "exact" | "skeleton" | "fuzzy";
}

export function matchAnswer(q: BankQuestion, raw: string): MatchResult | null {
  const norm = normalize(raw);
  if (norm.replace(/ /g, "").length < 2) return null;
  const idx = indexFor(q);
  const vs = variants(norm);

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
  if (best && !tie) return { answer: best, how: "fuzzy" };
  return null;
}
