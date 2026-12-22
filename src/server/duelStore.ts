import { DUEL_MAX_PLAYERS, pickAvatar } from "@/game/duel";
import { sb, supabaseConfigured } from "./supabase";

/**
 * Where duels live. Supabase when configured; otherwise, outside production,
 * an in-memory store (lost on restart) so duels can be tried locally.
 */

export interface DuelRow {
  id: string;
  seed: number;
  rounds: number;
  seconds: number;
}
export interface DuelPlay {
  playerId: string;
  name: string;
  avatar: number;
  answers: string[][];
  at: number;
}

/** A correct answer given mid-round, kept so players digging at the same time can jinx each other. */
export interface LiveFind {
  playerId: string;
  name: string;
  round: number;
  canon: string; // lower-cased
}

interface Store {
  /** Records a live find (ignores repeats). */
  addLive(id: string, f: LiveFind): Promise<void>;
  /** Live finds for one round. */
  live(id: string, round: number): Promise<LiveFind[]>;
  create(row: DuelRow): Promise<void>;
  get(id: string): Promise<DuelRow | null>;
  plays(id: string): Promise<DuelPlay[]>;
  /** "ok", or why the play wasn't stored. The store assigns the avatar. */
  add(id: string, play: Omit<DuelPlay, "avatar">): Promise<"ok" | "exists" | "full">;
}

const g = globalThis as unknown as { __duels?: Map<string, { row: DuelRow; plays: DuelPlay[]; live?: LiveFind[] }> };
const mem: Store = {
  async addLive(id, f) {
    const d = g.__duels?.get(id);
    if (!d) return;
    const live = (d.live ??= []);
    if (!live.some((x) => x.playerId === f.playerId && x.round === f.round && x.canon === f.canon)) live.push(f);
  },
  async live(id, round) {
    return (g.__duels?.get(id)?.live ?? []).filter((x) => x.round === round);
  },
  async create(row) {
    (g.__duels ??= new Map()).set(row.id, { row, plays: [] });
  },
  async get(id) {
    return g.__duels?.get(id)?.row ?? null;
  },
  async plays(id) {
    return g.__duels?.get(id)?.plays.slice() ?? [];
  },
  async add(id, play) {
    const d = g.__duels?.get(id);
    if (!d) return "full";
    if (d.plays.some((p) => p.playerId === play.playerId)) return "exists";
    if (d.plays.length >= DUEL_MAX_PLAYERS) return "full";
    d.plays.push({ ...play, avatar: pickAvatar(play.playerId, d.plays.map((p) => p.avatar)) });
    return "ok";
  },
};

const db: Store = {
  async addLive(id, f) {
    const r = await sb("duel_live?on_conflict=duel_id,player_id,round,canon", {
      method: "POST",
      headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
      body: JSON.stringify({ duel_id: id, player_id: f.playerId, name: f.name, round: f.round, canon: f.canon }),
    });
    if (!r.ok) throw new Error(`addLive ${r.status}`);
  },
  async live(id, round) {
    const r = await sb(`duel_live?duel_id=eq.${encodeURIComponent(id)}&round=eq.${round}&select=player_id,name,round,canon`);
    if (!r.ok) throw new Error(`live ${r.status}`);
    const rows = (await r.json()) as { player_id: string; name: string; round: number; canon: string }[];
    return rows.map((x) => ({ playerId: x.player_id, name: x.name, round: x.round, canon: x.canon }));
  },
  async create(row) {
    const r = await sb("duels", { method: "POST", body: JSON.stringify(row) });
    if (!r.ok) throw new Error(`createDuel ${r.status}`);
  },
  async get(id) {
    const r = await sb(`duels?id=eq.${encodeURIComponent(id)}&select=id,seed,rounds,seconds`);
    if (!r.ok) throw new Error(`getDuel ${r.status}`);
    const rows = (await r.json()) as DuelRow[];
    const d = rows[0];
    return d ? { id: d.id, seed: Number(d.seed), rounds: Number(d.rounds), seconds: Number(d.seconds) } : null;
  },
  async plays(id) {
    const r = await sb(`duel_plays?duel_id=eq.${encodeURIComponent(id)}&select=player_id,name,avatar,answers,created_at&order=created_at.asc`);
    if (!r.ok) throw new Error(`duelPlays ${r.status}`);
    const rows = (await r.json()) as { player_id: string; name: string; avatar: number; answers: string[][]; created_at: string }[];
    return rows.map((x) => ({ playerId: x.player_id, name: x.name, avatar: x.avatar, answers: x.answers, at: Date.parse(x.created_at) }));
  },
  async add(id, play) {
    const existing = await this.plays(id);
    if (existing.some((p) => p.playerId === play.playerId)) return "exists";
    if (existing.length >= DUEL_MAX_PLAYERS) return "full";
    const r = await sb("duel_plays?on_conflict=duel_id,player_id", {
      method: "POST",
      headers: { Prefer: "resolution=ignore-duplicates,return=representation" },
      body: JSON.stringify({
        duel_id: id,
        player_id: play.playerId,
        name: play.name,
        avatar: pickAvatar(play.playerId, existing.map((p) => p.avatar)),
        answers: play.answers,
      }),
    });
    if (!r.ok) throw new Error(`addDuelPlay ${r.status}`);
    return ((await r.json()) as unknown[]).length ? "ok" : "exists";
  },
};

export function duelsAvailable(): boolean {
  return supabaseConfigured() || process.env.NODE_ENV !== "production";
}

export function duelStore(): Store {
  return supabaseConfigured() ? db : mem;
}
