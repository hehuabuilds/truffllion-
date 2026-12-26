import type { NextRequest } from "next/server";
import { bad, rateLimited } from "@/server/http";
import { cleanAnswers, cleanName, cleanPlayerId, duelInfo, validId } from "@/server/duel";
import { duelsAvailable, duelStore } from "@/server/duelStore";
import { lobbyAvatars } from "@/server/lobby";

type Ctx = { params: Promise<{ id: string }> };

/** A duel's prompts and who has played. Everyone's answers only once you've played too. */
export async function GET(request: NextRequest, ctx: Ctx) {
  // polled every few seconds from the board, by a whole party that can share one address
  if (rateLimited(request, 600, "duel")) return bad("Slow down, little pig.", 429);
  if (!duelsAvailable()) return bad("Duels aren't set up on this server.", 503);
  const { id } = await ctx.params;
  if (!validId(id)) return bad("No such duel.", 404);
  try {
    const info = await duelInfo(id, cleanPlayerId(request.nextUrl.searchParams.get("player")));
    return info ? Response.json(info) : bad("No such duel.", 404);
  } catch (err) {
    console.error("[truffillion] read duel failed:", err);
    return bad("Couldn't load that duel.", 500);
  }
}

/** Submit your answers. The server judges them; one play per player per duel. */
export async function POST(request: NextRequest, ctx: Ctx) {
  if (rateLimited(request, 20)) return bad("Slow down, little pig.", 429);
  if (!duelsAvailable()) return bad("Duels aren't set up on this server.", 503);
  const { id } = await ctx.params;
  if (!validId(id)) return bad("No such duel.", 404);
  const body = await request.json().catch(() => ({}));
  const playerId = cleanPlayerId(body.playerId);
  if (!playerId) return bad("Bad play");
  try {
    const store = duelStore();
    const row = await store.get(id);
    if (!row) return bad("No such duel.", 404);
    const answers = cleanAnswers(body.answers, row.rounds);
    if (!answers) return bad("Bad play");
    // the pig they had in the lobby: friends submit at the same moment, so it can't be picked from who's in already
    const avatar = lobbyAvatars(await store.lobby(id)).get(playerId);
    const added = await store.add(id, { playerId, avatar, name: cleanName(body.name), answers, at: Date.now() });
    if (added === "full") return bad("This duel is full.", 409);
    // "exists" is fine: a retried submit just returns the current result
    return Response.json(await duelInfo(id, playerId));
  } catch (err) {
    console.error("[truffillion] duel play failed:", err);
    return bad("Couldn't save your dig. Try again.", 500);
  }
}
