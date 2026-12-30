/** Sanity-checks the question bank. Run after editing it: npx tsx scripts/check-bank.ts */
import { BANK } from "../src/game/bank";
import { questionsForDay } from "../src/game/daily";
import { matchAnswer, normalize, skeleton } from "../src/game/match";

/** Different foods whose names only look alike. */
const DISTINCT = new Set(["Mantu", "Banh can", "Arak", "Arrack", "Cou cou"]);

const problems: string[] = [];
const warnings: string[] = [];
const ids = new Set<string>();
let answers = 0;
for (const q of BANK) {
  if (ids.has(q.id)) problems.push(`${q.id}: duplicate id`);
  ids.add(q.id);
  answers += q.answers.length;
  const ex = matchAnswer(q, q.example);
  if (!ex || ex.answer.tier !== 1) problems.push(`${q.id}: example "${q.example}" is not a common answer`);
  const seen = new Map<string, string>();
  for (const a of q.answers) {
    for (const name of a.names) {
      const hit = matchAnswer(q, name);
      if (!hit) problems.push(`${q.id}: "${name}" is not accepted`);
      else if (hit.answer !== a) problems.push(`${q.id}: "${name}" counts as "${hit.answer.canon}", not "${a.canon}"`);
    }
    const sk = skeleton(normalize(a.canon));
    if (seen.has(sk) && !DISTINCT.has(a.canon) && !/^starts-with|^ends-with|-letters?$/.test(q.id)) problems.push(`${q.id}: "${a.canon}" repeats "${seen.get(sk)}"`);
    seen.set(sk, a.canon);
    const rest = { ...q, answers: q.answers.filter((x) => x !== a) };
    if (process.argv.includes("--near")) {
      const near = matchAnswer(rest, a.canon);
      if (near) warnings.push(`${q.id}: ${a.canon} (${a.tier}) ~ ${near.answer.canon} (${near.answer.tier})`);
    }
  }
}
const last = new Map<string, number>();
let gap = Infinity;
for (let d = 1; d <= 400; d++) {
  const qs = questionsForDay(d);
  if (new Set(qs.map((q) => q.id)).size !== 7) problems.push(`day ${d}: not 7 different questions`);
  for (const q of qs) {
    if (d > 20 && last.has(q.id)) gap = Math.min(gap, d - last.get(q.id)!);
    last.set(q.id, d);
  }
}
console.log(`${BANK.length} questions, ${answers} answers; a question returns after ${gap}+ days`);
if (warnings.length) console.log(warnings.join("\n"));
if (problems.length) {
  console.log(`${problems.length} problems:\n${problems.join("\n")}`);
  process.exit(1);
}
