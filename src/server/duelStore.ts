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

/**
 * Who is in a duel's lobby. Kept in duel_live beside the finds, as rows with round -1:
 * "here" and "ready" are refreshed while true, and "host" marks the creator. Two kinds
 * belong to the duel, not a player: "start", whose time is when round 1 begins, and
 * "next", whose name is the id of the rematch.
 */
export interface LobbyRow {
  playerId: string;
  name: string;
  kind: "here" | "ready" | "host" | "start" | "next";
  at: number;
}
const LOBBY_ROUND = -1;
const NOBODY = "*"; // owns the start and next rows; never a valid player id

interface Store {
  lobby(id: string): Promise<LobbyRow[]>;
  /** Adds or refreshes lobby rows. */
  touch(id: string, rows: LobbyRow[]): Promise<void>;
  unready(id: string, playerId: string): Promise<void>;
  /** Sets the start time or the rematch if there isn't one yet; returns the one that counts. */
  settle(id: string, kind: "start" | "next", at: number, name?: string): Promise<LobbyRow>;
  /** Records a live find (ignores repeats). */
  addLive(id: string, f: LiveFind): Promise<void>;
  /** Live finds for one round, or for every round so far. */
  live(id: string, round?: number): Promise<LiveFind[]>;
  create(row: DuelRow): Promise<void>;
  get(id: string): Promise<DuelRow | null>;
  plays(id: string): Promise<DuelPlay[]>;
  /** "ok", or why the play wasn't stored. The avatar is the one asked for, or the next free one. */
  add(id: string, play: Omit<DuelPlay, "avatar"> & { avatar?: number }): Promise<"ok" | "exists" | "full">;
}

const g = globalThis as unknown as { __duels?: Map<string, { row: DuelRow; plays: DuelPlay[]; live?: LiveFind[]; lobby?: LobbyRow[] }> };

function freeAvatar(play: { playerId: string; avatar?: number }, taken: number[]): number {
  return play.avatar !== undefined && !taken.includes(play.avatar) ? play.avatar : pickAvatar(play.playerId, taken);
}

const mem: Store = {
  async lobby(id) {
    return g.__duels?.get(id)?.lobby?.slice() ?? [];
  },
  async touch(id, rows) {
    const d = g.__duels?.get(id);
    if (d) d.lobby = [...(d.lobby ?? []).filter((x) => !rows.some((r) => r.playerId === x.playerId && r.kind === x.kind)), ...rows];
  },
  async unready(id, playerId) {
    const d = g.__duels?.get(id);
    if (d) d.lobby = d.lobby?.filter((x) => !(x.playerId === playerId && x.kind === "ready"));
  },
  async settle(id, kind, at, name = "") {
    const d = g.__duels?.get(id);
    const set = d?.lobby?.find((r) => r.kind === kind);
    if (set) return set;
    const row: LobbyRow = { playerId: NOBODY, name, kind, at };
    if (d) (d.lobby ??= []).push(row);
    return row;
  },
  async addLive(id, f) {
    const d = g.__duels?.get(id);
    if (!d) return;
    const live = (d.live ??= []);
    if (!live.some((x) => x.playerId === f.playerId && x.round === f.round && x.canon === f.canon)) live.push(f);
  },
  async live(id, round) {
    return (g.__duels?.get(id)?.live ?? []).filter((x) => round === undefined || x.round === round);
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
    d.plays.push({ ...play, avatar: freeAvatar(play, d.plays.map((p) => p.avatar)) });
    return "ok";
  },
};

const lobbyRow = (id: string, r: LobbyRow) => ({
  duel_id: id, player_id: r.playerId, name: r.name, round: LOBBY_ROUND, canon: r.kind, created_at: new Date(r.at).toISOString(),
});

const db: Store = {
  async lobby(id) {
    const r = await sb(`duel_live?duel_id=eq.${encodeURIComponent(id)}&round=eq.${LOBBY_ROUND}&select=player_id,name,canon,created_at`);
    if (!r.ok) throw new Error(`lobby ${r.status}`);
    const rows = (await r.json()) as { player_id: string; name: string; canon: LobbyRow["kind"]; created_at: string }[];
    return rows.map((x) => ({ playerId: x.player_id, name: x.name, kind: x.canon, at: Date.parse(x.created_at) }));
  },
  async touch(id, rows) {
    const r = await sb("duel_live?on_conflict=duel_id,player_id,round,canon", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify(rows.map((x) => lobbyRow(id, x))),
    });
    if (!r.ok) throw new Error(`touchLobby ${r.status}`);
  },
  async unready(id, playerId) {
    const r = await sb(
      `duel_live?duel_id=eq.${encodeURIComponent(id)}&player_id=eq.${encodeURIComponent(playerId)}&round=eq.${LOBBY_ROUND}&canon=eq.ready`,
      { method: "DELETE", headers: { Prefer: "return=minimal" } },
    );
    if (!r.ok) throw new Error(`unready ${r.status}`);
  },
  async settle(id, kind, at, name = "") {
    // the first one wins, so two quick clicks can't give players different clocks or rematches
    const r = await sb("duel_live?on_conflict=duel_id,player_id,round,canon", {
      method: "POST",
      headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
      body: JSON.stringify(lobbyRow(id, { playerId: NOBODY, name, kind, at })),
    });
    if (!r.ok) throw new Error(`settle ${kind} ${r.status}`);
    const set = (await this.lobby(id)).find((x) => x.kind === kind);
    if (!set) throw new Error(`settle: no ${kind} row`);
    return set;
  },
  async addLive(id, f) {
    const r = await sb("duel_live?on_conflict=duel_id,player_id,round,canon", {
      method: "POST",
      headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
      body: JSON.stringify({ duel_id: id, player_id: f.playerId, name: f.name, round: f.round, canon: f.canon }),
    });
    if (!r.ok) throw new Error(`addLive ${r.status}`);
  },
  async live(id, round) {
    const r = await sb(`duel_live?duel_id=eq.${encodeURIComponent(id)}&round=${round === undefined ? "gte.0" : `eq.${round}`}&select=player_id,name,round,canon`);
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
        avatar: freeAvatar(play, existing.map((p) => p.avatar)),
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
