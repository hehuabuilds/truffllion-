import type { Tier } from "./tiers";

/** Friend duel: shared prompts, as many answers as you can, shared finds split. */
export const DUEL_ROUND_OPTIONS = [3, 5, 7, 10] as const;
export const DUEL_SECONDS_OPTIONS = [20, 30, 45, 60] as const;
export const DUEL_DEFAULT_ROUNDS = 5;
export const DUEL_DEFAULT_SECONDS = 30;
export const DUEL_MAX_ROUNDS = 10;
/** Distinct pig avatars (8 coats × 4 accessories). */
export const AVATAR_COUNT = 32;

/** A player's favourite avatar, from their id, so they look the same in every duel. */
export function favouriteAvatar(playerId: string): number {
  let h = 2166136261;
  for (let i = 0; i < playerId.length; i++) h = Math.imul(h ^ playerId.charCodeAt(i), 16777619);
  return (h >>> 0) % AVATAR_COUNT;
}

/** Their favourite if nobody in the duel has it yet, otherwise the next free one. */
export function pickAvatar(playerId: string, taken: number[]): number {
  const fav = favouriteAvatar(playerId);
  for (let k = 0; k < AVATAR_COUNT; k++) {
    const a = (fav + k) % AVATAR_COUNT;
    if (!taken.includes(a)) return a;
  }
  return fav;
}
export const DUEL_MAX_ANSWERS = 25;
export const DUEL_MAX_PLAYERS = 20;

/** Between the host pressing START and round 1. */
export const DUEL_COUNTDOWN_MS = 5_000;
/** Between one round ending and the next beginning. */
export const DUEL_BREAK_MS = 5_000;
/** After the last round, before the board. */
export const DUEL_OUTRO_MS = 2_500;

/** Every round's place on the clock follows from one start time, so all players see the same thing at once. */
export function duelMoment(sinceStart: number, rounds: number, seconds: number): { round: number; left: number; nextIn: number; over: boolean } {
  const length = seconds * 1000;
  const period = length + DUEL_BREAK_MS;
  const round = Math.min(rounds - 1, Math.max(0, Math.floor(sinceStart / period)));
  const within = sinceStart - round * period;
  return {
    round,
    left: Math.max(0, length - within),
    nextIn: Math.max(0, period - within),
    over: round === rounds - 1 && within >= length + DUEL_OUTRO_MS,
  };
}

export type DuelStage = "lobby" | "live" | "over";
export function duelStage(startAt: number | null, rounds: number, seconds: number, now: number): DuelStage {
  if (startAt === null) return "lobby";
  const m = duelMoment(now - startAt, rounds, seconds);
  return m.round === rounds - 1 && m.left <= 0 ? "over" : "live";
}

/** What POST /api/duel/:id/lobby returns. */
export interface DuelLobby {
  /** Server time when round 1 begins, once the host has started. */
  startAt: number | null;
  stage: DuelStage;
  /** You're the host and everyone else is ready. */
  canStart: boolean;
  players: { name: string; avatar: number; host: boolean; ready: boolean; away: boolean; you: boolean }[];
  /** Server clock on reply, and how long the server took, so the browser can line its clock up. */
  now: number;
  took: number;
}

export interface DuelAnswer {
  canon: string;
  tier: Tier;
  /** Metres before splitting. */
  full: number;
  /** Metres each finder got: full / number of finders. */
  each: number;
  /** Indexes into DuelResult.players. */
  by: number[];
}
export interface DuelResult {
  players: { name: string; avatar: number; depth: number }[];
  rounds: { prompt: string; answers: DuelAnswer[] }[];
  /** The requesting player's index, if they have played. */
  you: number | null;
}
/** One player in the scores shown after each round. */
export interface DuelScore {
  name: string;
  avatar: number;
  /** Metres so far, and from the round that just ended. */
  depth: number;
  gained: number;
  you: boolean;
}
/** What GET /api/duel/:id returns. */
export interface DuelInfo {
  id: string;
  seed: number;
  rounds: number;
  seconds: number;
  prompts: string[];
  /** Players who have finished, in join order. */
  players: { name: string; avatar: number }[];
  full: boolean;
  /** Waiting for players, being played right now, or finished (latecomers play on their own clock). */
  stage: DuelStage;
  /** Present only once the requester has played: everyone's answers. */
  result: DuelResult | null;
  /** Name of a player waiting in the rematch, for those who have played this one. */
  rematch: string | null;
}
