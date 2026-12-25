import { bad, rateLimited } from "@/server/http";
import { cleanName, cleanPlayerId, cleanSettings, duelInfo, newDuelId, newSeed } from "@/server/duel";
import { duelsAvailable, duelStore } from "@/server/duelStore";

/** Starts a duel: a fresh code (the link) and seed (the prompts). */
export async function POST(request: Request) {
  if (rateLimited(request, 20)) return bad("Slow down, little pig.", 429);
  if (!duelsAvailable()) return bad("Duels aren't set up on this server.", 503);
  const body = await request.json().catch(() => ({}));
  const id = newDuelId();
  try {
    const store = duelStore();
    await store.create({ id, seed: newSeed(), ...cleanSettings(body ?? {}) });
    const host = cleanPlayerId(body?.player);
    if (host) await store.touch(id, [{ playerId: host, name: cleanName(body.name), kind: "host", at: Date.now() }]);
    return Response.json(await duelInfo(id, null));
  } catch (err) {
    console.error("[truffillion] create duel failed:", err);
    return bad("Couldn't start a duel. Try again.", 500);
  }
}
