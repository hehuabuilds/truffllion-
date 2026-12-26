import { DUEL_COUNTDOWN_MS, DUEL_MAX_PLAYERS, duelStage, pickAvatar, type DuelLobby } from "@/game/duel";
import { duelStore, type LobbyRow } from "./duelStore";

/** Someone who hasn't been heard from for this long has left the lobby. */
const PRESENT_MS = 8_000;
/** The host gets longer: they may be in another app sending the link. After this, someone else can start. */
const HOST_AWAY_MS = 90_000;

/** Avatars for everyone who has been in the lobby, without repeats. */
export function lobbyAvatars(rows: LobbyRow[]): Map<string, number> {
  const out = new Map<string, number>();
  const ids = [...new Set(rows.filter((r) => r.kind === "here").map((r) => r.playerId))].sort();
  for (const id of ids) out.set(id, pickAvatar(id, [...out.values()]));
  return out;
}

export function startOf(rows: LobbyRow[]): number | null {
  return rows.find((r) => r.kind === "start")?.at ?? null;
}

export function nextOf(rows: LobbyRow[]): string | null {
  return rows.find((r) => r.kind === "next")?.name ?? null;
}

/** Someone other than `playerId` who is waiting in this lobby, the host if possible. */
export function waitingIn(rows: LobbyRow[], playerId: string | null): string | null {
  const fresh = rows.filter((r) => (r.kind === "here" || r.kind === "host") && r.playerId !== playerId && Date.now() - r.at < HOST_AWAY_MS);
  const hostId = rows.find((r) => r.kind === "host")?.playerId;
  return (fresh.find((r) => r.playerId === hostId) ?? fresh[0])?.name ?? null;
}

/** Everyone who was in the lobby when the duel started, or jumped in later. */
export function diggers(rows: LobbyRow[]): LobbyRow[] {
  const startAt = startOf(rows);
  return startAt === null ? [] : rows.filter((r) => r.kind === "here" && r.at >= startAt - DUEL_COUNTDOWN_MS - PRESENT_MS);
}

type Visit = { playerId: string; name: string; ready: boolean; start: boolean };

/** Records that a player is here (and ready, or starting the duel) and returns the lobby as they should see it. */
export async function visitLobby(id: string, v: Visit): Promise<Omit<DuelLobby, "now" | "took"> | "missing" | "full"> {
  const store = duelStore();
  const [duel, before] = await Promise.all([store.get(id), store.lobby(id)]);
  if (!duel) return "missing";

  const now = Date.now();
  const mine = (r: LobbyRow) => r.playerId === v.playerId && (r.kind === "here" || r.kind === "ready");
  const visit: LobbyRow[] = [{ playerId: v.playerId, name: v.name, kind: "here", at: now }];
  if (v.ready) visit.push({ ...visit[0], kind: "ready" });
  const rows = [...before.filter((r) => !mine(r)), ...visit];

  const here = rows.filter((r) => r.kind === "here");
  const present = here.filter((r) => now - r.at < PRESENT_MS);
  if (present.length > DUEL_MAX_PLAYERS) return "full";

  const creator = rows.find((r) => r.kind === "host")?.playerId;
  const hostRow = here.find((r) => r.playerId === creator && now - r.at < HOST_AWAY_MS);
  const hostId = hostRow?.playerId ?? present.map((r) => r.playerId).sort()[0];
  const isReady = (pid: string) => rows.some((r) => r.kind === "ready" && r.playerId === pid && now - r.at < PRESENT_MS);

  const others = present.filter((r) => r.playerId !== hostId);
  const allReady = others.length > 0 && others.every((r) => isReady(r.playerId));
  const canStart = v.playerId === hostId && allReady;

  let startAt = startOf(rows);
  await Promise.all([
    store.touch(id, visit),
    !v.ready && before.some((r) => r.kind === "ready" && r.playerId === v.playerId) ? store.unready(id, v.playerId) : null,
  ]);
  if (v.start && canStart && startAt === null) startAt = (await store.settle(id, "start", Date.now() + DUEL_COUNTDOWN_MS)).at;

  const avatars = lobbyAvatars(rows);
  const shown = here.filter((r) => present.includes(r) || r.playerId === hostId);
  // the host first, then a steady order
  shown.sort((a, b) => Number(b.playerId === hostId) - Number(a.playerId === hostId) || a.playerId.localeCompare(b.playerId));
  return {
    startAt,
    stage: duelStage(startAt, duel.rounds, duel.seconds, Date.now()),
    canStart,
    players: shown.map((r) => ({
      name: r.name,
      avatar: avatars.get(r.playerId)!,
      host: r.playerId === hostId,
      ready: isReady(r.playerId),
      away: !present.includes(r),
      you: r.playerId === v.playerId,
    })),
  };
}
