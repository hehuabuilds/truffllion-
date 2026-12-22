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
  /** Present only once the requester has played: everyone's answers. */
  result: DuelResult | null;
}
