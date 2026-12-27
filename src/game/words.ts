/** Folding spellings together, for matching answers and spotting repeats. */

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

export function singularWord(w: string): string {
  if (w.length <= 3) return w;
  if (w.endsWith("ies") && w.length > 4) return w.slice(0, -3) + "y";
  if (w.endsWith("ie") && w.length > 4) return w.slice(0, -2) + "y"; // cookie, like cookies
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
