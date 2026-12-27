import { randomBytes } from "node:crypto";
import { BANK, mixed, type BankQuestion } from "@/game/bank";
import {
  DUEL_DEFAULT_ROUNDS, DUEL_DEFAULT_SECONDS, DUEL_MAX_ANSWERS, DUEL_MAX_PLAYERS, DUEL_ROUND_OPTIONS, DUEL_SECONDS_OPTIONS,
  duelStage, pickAvatar, type DuelAnswer, type DuelInfo, type DuelResult, type DuelScore,
} from "@/game/duel";
import { mulberry32, shuffle } from "@/game/rng";
import type { Judgement } from "@/game/tiers";
import { duelStore, type DuelPlay, type DuelRow, type LiveFind } from "./duelStore";
import { judge } from "./judge";
import { diggers, lobbyAvatars, nextOf, startOf, waitingIn } from "./lobby";

/** Short, unambiguous duel codes for links: /duel/k7m2qx9p */
const ALPHABET = "23456789abcdefghjkmnpqrstuvwxyz";
export function newDuelId(): string {
  const bytes = randomBytes(8);
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}
export function validId(id: unknown): id is string {
  return typeof id === "string" && /^[2-9a-hjkmnp-z]{8}$/.test(id);
}

/**
 * The low 31 bits are random; the bits above hold the bank size when the duel was made,
 * so adding questions later never changes an existing duel's prompts.
 */
const SEED_SPAN = 2 ** 31;
const FIRST_BANK_SIZE = 20; // duels from before sizes were recorded
const UNMIXED_BANK_SIZE = 96; // duels up to here drew their prompts without mixing the kinds
function newSeed(): number {
  return BANK.length * SEED_SPAN + (randomBytes(4).readUInt32BE() >>> 1);
}

/** The duel's prompts. Fewer rounds is a prefix of more, so round i is the same question either way. */
export function duelQuestions(seed: number, rounds: number): BankQuestion[] {
  const size = Math.max(FIRST_BANK_SIZE, Math.floor(seed / SEED_SPAN));
  const deck = shuffle(BANK.slice(0, size), mulberry32(seed ^ 0x5eed));
  return size > UNMIXED_BANK_SIZE ? mixed(deck, rounds) : deck.slice(0, rounds);
}

/** Prompts a player has had lately, as their browser remembers them: oldest first. */
export function cleanSeen(raw: unknown): string[] {
  return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string" && x.length <= 200).slice(-80) : [];
}

/** The seed, out of plenty, whose prompts were seen least and longest ago. */
export function freshSeed(rounds: number, seen: string[]): number {
  const age = new Map(seen.map((prompt, i) => [prompt, i + 1])); // higher = more recent
  let best = { seed: newSeed(), repeats: Infinity };
  for (let i = 0; i < 200 && best.repeats > 0; i++) {
    const seed = newSeed();
    const repeats = duelQuestions(seed, rounds).reduce((sum, q) => sum + (age.get(q.prompt) ?? 0), 0);
    if (repeats < best.repeats) best = { seed, repeats };
  }
  return best.seed;
}

/**
 * The rematch of a duel: the first player to ask creates it (and hosts it), everyone after
 * joins it. If that one has been played too, this moves on to its rematch.
 */
export async function rematch(id: string, playerId: string, name: string, seen: string[]): Promise<string | null> {
  const store = duelStore();
  for (;;) {
    const [row, lobby] = await Promise.all([store.get(id), store.lobby(id)]);
    if (!row) return null;
    let next = nextOf(lobby);
    if (!next) {
      const fresh = newDuelId();
      const now = Date.now();
      const last = duelQuestions(row.seed, row.rounds).map((q) => q.prompt);
      await store.create({ id: fresh, seed: freshSeed(row.rounds, [...seen, ...last]), rounds: row.rounds, seconds: row.seconds });
      await store.touch(fresh, [{ playerId, name, kind: "host", at: now }]);
      next = (await store.settle(id, "next", now, fresh)).name;
      if (next === fresh) return fresh;
    }
    const target = await store.get(next);
    if (!target) return null;
    if (duelStage(startOf(await store.lobby(next)), target.rounds, target.seconds, Date.now()) !== "over") return next;
    id = next;
  }
}

/** Who is waiting in this duel's rematch, if it can still be joined. */
async function rematchBy(next: string | null, row: DuelRow, playerId: string | null): Promise<string | null> {
  if (!next) return null;
  const lobby = await duelStore().lobby(next);
  // a rematch has the same settings as the duel before it
  return duelStage(startOf(lobby), row.rounds, row.seconds, Date.now()) === "over" ? null : waitingIn(lobby, playerId);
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

const scored = new Map<string, { n: number; result: Promise<Omit<DuelResult, "you">> }>();
function scoreAll(id: string, seed: number, roundCount: number, plays: DuelPlay[]) {
  const c = scored.get(id);
  if (c && c.n === plays.length) return c.result;
  const result = scoreTogether(duelQuestions(seed, roundCount), plays);
  result.catch(() => scored.delete(id));
  scored.set(id, { n: plays.length, result });
  if (scored.size > 2000) scored.clear();
  return result;
}

/** Scores players together: an answer found by k of them gives each 1/k of its metres. */
async function scoreTogether(qs: BankQuestion[], plays: Pick<DuelPlay, "name" | "avatar" | "answers">[]): Promise<Omit<DuelResult, "you">> {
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
}

/**
 * Everyone's metres up to and including `round`, deepest first. Scored exactly like the final
 * board, from the finds of those still digging and the answers of those who have finished.
 */
export async function standings(id: string, round: number, playerId: string): Promise<DuelScore[] | null> {
  const store = duelStore();
  const [row, lobby, plays, live] = await Promise.all([store.get(id), store.lobby(id), store.plays(id), store.live(id)]);
  if (!row) return null;
  const upTo = Math.min(round, row.rounds - 1) + 1;
  const pigs = new Map<string, { name: string; avatar?: number; answers: string[][] }>();
  for (const p of plays) pigs.set(p.playerId, { name: p.name, avatar: p.avatar, answers: p.answers });
  const seats = lobbyAvatars(lobby);
  const digging = [...diggers(lobby), ...live]; // finding nothing yet still counts as playing
  for (const { playerId: pid, name } of digging)
    if (!pigs.has(pid)) pigs.set(pid, { name, avatar: seats.get(pid), answers: Array.from({ length: row.rounds }, () => []) });
  const done = new Set(plays.map((p) => p.playerId));
  for (const f of live) if (!done.has(f.playerId)) pigs.get(f.playerId)!.answers[f.round]?.push(f.canon);

  const taken = [...pigs.values()].flatMap((p) => p.avatar ?? []);
  const list = [...pigs].map(([pid, p]) => ({ ...p, pid, avatar: p.avatar ?? pickAvatar(pid, taken) }));
  const { players, rounds } = await scoreTogether(duelQuestions(row.seed, row.rounds).slice(0, upTo), list);
  return players
    .map((p, i) => ({
      ...p,
      gained: (rounds[round]?.answers ?? []).reduce((s, a) => s + (a.by.includes(i) ? a.each : 0), 0),
      you: list[i].pid === playerId,
    }))
    .sort((a, b) => b.depth - a.depth || b.gained - a.gained || a.name.localeCompare(b.name));
}

/** What sharedWith needs, fetched at once so it can load while the answer is being judged. */
export async function roundSoFar(id: string, round: number) {
  const store = duelStore();
  const [row, plays, live] = await Promise.all([store.get(id), store.plays(id), liveFinds(id, round)]);
  return { row, plays, live };
}

/**
 * Names of the other players who gave `canon` in `round`: those who finished the duel,
 * and those digging right now. Lets a player hear the jinx the moment it happens.
 */
export async function sharedWith(
  id: string,
  round: number,
  canon: string,
  playerId: string | null,
  { row, plays: allPlays, live }: Awaited<ReturnType<typeof roundSoFar>>,
): Promise<string[]> {
  if (!row || round < 0 || round >= row.rounds) return [];
  const k = canon.toLowerCase();
  const names = new Map<string, string>(); // playerId -> name
  const plays = allPlays.filter((p) => p.playerId !== playerId);
  if (plays.length) {
    const res = await scoreAll(`${id}~${playerId ?? ""}`, row.seed, row.rounds, plays);
    const hit = res.rounds[round].answers.find((a) => a.canon.toLowerCase() === k);
    for (const i of hit?.by ?? []) names.set(plays[i].playerId, plays[i].name);
  }
  for (const f of live) if (f.playerId !== playerId && f.canon === k) names.set(f.playerId, f.name);
  return [...names.values()];
}

async function liveFinds(id: string, round: number): Promise<LiveFind[]> {
  try {
    return await duelStore().live(id, round);
  } catch (err) {
    console.error("[truffillion] live finds unavailable:", err); // e.g. duel_live table not created yet
    return [];
  }
}

/** Remembers a find made mid-round so others digging at the same time can jinx it. */
export async function recordLive(id: string, f: LiveFind): Promise<void> {
  try {
    await duelStore().addLive(id, f);
  } catch (err) {
    console.error("[truffillion] couldn't record live find:", err);
  }
}

/**
 * Jinxes on your own finds this round: for each word you gave that another player
 * also gave, who they are. Only words you found yourself are ever revealed.
 */
export async function jinxes(id: string, round: number, playerId: string): Promise<{ canon: string; by: string[] }[]> {
  const live = await liveFinds(id, round);
  const mine = new Set(live.filter((f) => f.playerId === playerId).map((f) => f.canon));
  const by = new Map<string, Map<string, string>>();
  for (const f of live) {
    if (f.playerId === playerId || !mine.has(f.canon)) continue;
    if (!by.has(f.canon)) by.set(f.canon, new Map());
    by.get(f.canon)!.set(f.playerId, f.name);
  }
  return [...by].map(([canon, m]) => ({ canon, by: [...m.values()] }));
}

export async function duelInfo(id: string, playerId: string | null): Promise<DuelInfo | null> {
  const store = duelStore();
  const row = await store.get(id);
  if (!row) return null;
  const [plays, lobby] = await Promise.all([store.plays(id), store.lobby(id)]);
  const stage = duelStage(startOf(lobby), row.rounds, row.seconds, Date.now());
  const you = playerId ? plays.findIndex((p) => p.playerId === playerId) : -1;
  const [result, rematchName] = await Promise.all([
    // answers stay hidden until you've played yourself
    you >= 0 ? scoreAll(id, row.seed, row.rounds, plays) : null,
    you >= 0 ? rematchBy(nextOf(lobby), row, playerId) : null,
  ]);
  return {
    id,
    seed: row.seed,
    rounds: row.rounds,
    seconds: row.seconds,
    prompts: duelQuestions(row.seed, row.rounds).map((q) => q.prompt),
    players: plays.map((p) => ({ name: p.name, avatar: p.avatar })),
    full: plays.length >= DUEL_MAX_PLAYERS,
    // duels from before lobbies have plays but no start time
    stage: stage === "lobby" && plays.length ? "over" : stage,
    result: result && { ...result, you },
    rematch: rematchName,
  };
}
