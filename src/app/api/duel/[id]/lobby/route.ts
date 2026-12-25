import type { NextRequest } from "next/server";
import { bad, rateLimited } from "@/server/http";
import { cleanName, cleanPlayerId, validId } from "@/server/duel";
import { duelsAvailable } from "@/server/duelStore";
import { visitLobby } from "@/server/lobby";

type Ctx = { params: Promise<{ id: string }> };

/** Polled about once a second by everyone in a lobby: "I'm here", ready or not, and the host's START. */
export async function POST(request: NextRequest, ctx: Ctx) {
  const t0 = Date.now();
  // generous: a whole party can share one address, and nothing here is expensive
  if (rateLimited(request, 1500, "lobby")) return bad("Slow down, little pig.", 429);
  if (!duelsAvailable()) return bad("Duels aren't set up on this server.", 503);
  const { id } = await ctx.params;
  const body = await request.json().catch(() => ({}));
  const player = cleanPlayerId(body.player);
  if (!validId(id)) return bad("No such duel.", 404);
  if (!player) return bad("Bad request");
  try {
    const state = await visitLobby(id, { playerId: player, name: cleanName(body.name), ready: body.ready === true, start: body.start === true });
    if (state === "missing") return bad("No such duel.", 404);
    if (state === "full") return bad("This duel is full.", 409);
    const now = Date.now();
    return Response.json({ ...state, now, took: now - t0 });
  } catch (err) {
    console.error("[truffillion] lobby failed:", err);
    return bad("Couldn't reach the lobby.", 500);
  }
}
