import type { NextRequest } from "next/server";
import { bad, rateLimited } from "@/server/http";
import { cleanName, cleanPlayerId, cleanSeen, duelInfo, rematch, validId } from "@/server/duel";
import { duelsAvailable } from "@/server/duelStore";

type Ctx = { params: Promise<{ id: string }> };

/** Everyone who asks for a rematch of a duel gets the same new one, with its own lobby. */
export async function POST(request: NextRequest, ctx: Ctx) {
  if (rateLimited(request, 60, "rematch")) return bad("Slow down, little pig.", 429);
  if (!duelsAvailable()) return bad("Duels aren't set up on this server.", 503);
  const { id } = await ctx.params;
  if (!validId(id)) return bad("No such duel.", 404);
  const body = await request.json().catch(() => ({}));
  const player = cleanPlayerId(body?.player);
  if (!player) return bad("Bad request");
  try {
    const next = await rematch(id, player, cleanName(body.name), cleanSeen(body.seen));
    return next ? Response.json(await duelInfo(next, player)) : bad("No such duel.", 404);
  } catch (err) {
    console.error("[truffillion] rematch failed:", err);
    return bad("Couldn't set up a rematch. Try again.", 500);
  }
}
