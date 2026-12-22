import { randomBytes } from "node:crypto";
import { BANK, type BankQuestion } from "@/game/bank";
import {
  DUEL_DEFAULT_ROUNDS, DUEL_DEFAULT_SECONDS, DUEL_MAX_ANSWERS, DUEL_MAX_PLAYERS, DUEL_ROUND_OPTIONS, DUEL_SECONDS_OPTIONS,
  type DuelAnswer, type DuelInfo, type DuelResult,
} from "@/game/duel";
import { mulberry32, shuffle } from "@/game/rng";
import type { Judgement } from "@/game/tiers";
import { duelStore, type DuelPlay } from "./duelStore";
import { judge } from "./judge";

/** Short, unambiguous duel codes for links: /duel/k7m2qx9p */
const ALPHABET = "23456789abcdefghjkmnpqrstuvwxyz";
export function newDuelId(): string {
  const bytes = randomBytes(8);
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}
export function validId(id: unknown): id is string {
  return typeof id === "string" && /^[2-9a-hjkmnp-z]{8}$/.test(id);
}

export function newSeed(): number {
  return randomBytes(4).readUInt32BE() >>> 1;
}

/** The duel's prompts. Fewer rounds is a prefix of more, so round i is the same question either way. */
export function duelQuestions(seed: number, rounds: number): BankQuestion[] {
  return shuffle(BANK, mulberry32(seed ^ 0x5eed)).slice(0, rounds);
}

export function cleanSettings(raw: { rounds?: unknown; seconds?: unknown }) {
  const rounds = (DUEL_ROUND_OPTIONS as readonly number[]).includes(Number(raw.rounds)) ? Number(raw.rounds) : DUEL_DEFAULT_ROUNDS;
  const seconds = (DUEL_SECONDS_OPTIONS as readonly number[]).includes(Number(raw.seconds)) ? Number(raw.seconds) : DUEL_DEFAULT_SECONDS;
  return { rounds, seconds };
}

export function cleanName(raw: unknown): string {
  const n = typeof raw === "string" ? raw.replace(/[^\p{L}\p{N} _.-]/gu, "").trim().slice(0, 16) : "";
  return n || "A pig";
}

export function cleanPlayerId(raw: unknown): string | null {
  return typeof raw === "string" && /^[a-z0-9-]{8,64}$/i.test(raw) ? raw : null;
}

/** Normalises a client's answer lists: right shape, capped, trimmed. */
export function cleanAnswers(raw: unknown, rounds: number): string[][] | null {
  if (!Array.isArray(raw) || raw.length !== rounds) return null;
  return raw.map((r) =>
    Array.isArray(r)
      ? r
          .filter((x): x is string => typeof x === "string")
          .map((x) => x.trim().slice(0, 60))
          .filter(Boolean)
          .slice(0, DUEL_MAX_ANSWERS)
      : [],
  );
}

/** One player's distinct valid finds per round, keyed by lower-cased canon. */
async function judgePlay(qs: BankQuestion[], answers: string[][]) {
  return Promise.all(
    qs.map(async (q, i) => {
      const seen = new Map<string, Judgement>();
      for (const raw of answers[i] ?? []) {
        const j = await judge(q, raw);
        if (j.tier > 0 && j.canon) {
          const k = j.canon.toLowerCase();
          if (!seen.has(k)) seen.set(k, j);
        }
      }
      return seen;
    }),
  );
}

/** Scores every finished player together: an answer found by k players gives each 1/k of its metres. */
const scored = new Map<string, { n: number; result: Promise<Omit<DuelResult, "you">> }>();
function scoreAll(id: string, seed: number, roundCount: number, plays: DuelPlay[]) {
  const c = scored.get(id);
  if (c && c.n === plays.length) return c.result;
  const result = (async () => {
    const qs = duelQuestions(seed, roundCount);
    const judged = await Promise.all(plays.map((p) => judgePlay(qs, p.answers)));
    const depth = plays.map(() => 0);
    const rounds = qs.map((q, r) => {
      const byCanon = new Map<string, { j: Judgement; by: number[] }>();
      judged.forEach((rounds, pi) => {
        for (const [k, j] of rounds[r]) {
          const e = byCanon.get(k);
          if (e) e.by.push(pi);
          else byCanon.set(k, { j, by: [pi] });
        }
      });
      const answers: DuelAnswer[] = [...byCanon.values()].map(({ j, by }) => {
        const each = Math.round(j.meters / by.length);
        for (const pi of by) depth[pi] += each;
        return { canon: j.canon!, tier: j.tier, full: j.meters, each, by };
      });
      // the best-dug answers first: unique rare finds lead, crowded commons last
      answers.sort((a, b) => b.each - a.each || b.tier - a.tier || a.canon.localeCompare(b.canon));
      return { prompt: q.prompt, answers };
    });
    return { players: plays.map((p, i) => ({ name: p.name, avatar: p.avatar, depth: depth[i] })), rounds };
  })();
  result.catch(() => scored.delete(id));
  scored.set(id, { n: plays.length, result });
  if (scored.size > 2000) scored.clear();
  return result;
}

export async function duelInfo(id: string, playerId: string | null): Promise<DuelInfo | null> {
  const store = duelStore();
  const row = await store.get(id);
  if (!row) return null;
  const plays = await store.plays(id);
  const you = playerId ? plays.findIndex((p) => p.playerId === playerId) : -1;
  return {
    id,
    seed: row.seed,
    rounds: row.rounds,
    seconds: row.seconds,
    prompts: duelQuestions(row.seed, row.rounds).map((q) => q.prompt),
    players: plays.map((p) => ({ name: p.name, avatar: p.avatar })),
    full: plays.length >= DUEL_MAX_PLAYERS,
    // answers stay hidden until you've played yourself
    result: you >= 0 ? { ...(await scoreAll(id, row.seed, row.rounds, plays)), you } : null,
  };
}
