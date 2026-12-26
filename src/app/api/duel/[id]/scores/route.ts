import type { NextRequest } from "next/server";
import { DUEL_MAX_ROUNDS } from "@/game/duel";
import { bad, rateLimited } from "@/server/http";
import { cleanPlayerId, standings, validId } from "@/server/duel";
import { duelsAvailable } from "@/server/duelStore";

type Ctx = { params: Promise<{ id: string }> };

/** Polled in the break after a round: everyone's metres so far. Scores only, never their answers. */
export async function GET(request: NextRequest, ctx: Ctx) {
  if (rateLimited(request, 900, "scores")) return bad("Slow down, little pig.", 429);
  if (!duelsAvailable()) return bad("Duels aren't set up on this server.", 503);
  const { id } = await ctx.params;
  const q = request.nextUrl.searchParams;
  const player = cleanPlayerId(q.get("player"));
  const round = Number(q.get("round") ?? NaN);
  if (!validId(id) || !player || !Number.isInteger(round) || round < 0 || round >= DUEL_MAX_ROUNDS) return bad("Bad request");
  try {
    const scores = await standings(id, round, player);
    return scores ? Response.json({ scores }) : bad("No such duel.", 404);
  } catch (err) {
    console.error("[truffillion] duel scores failed:", err);
    return bad("Couldn't read the scores.", 500);
  }
}
