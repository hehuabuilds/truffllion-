import type { NextRequest } from "next/server";
import { DUEL_MAX_ROUNDS } from "@/game/duel";
import { bad, rateLimited } from "@/server/http";
import { cleanPlayerId, jinxes, validId } from "@/server/duel";

type Ctx = { params: Promise<{ id: string }> };

/** Polled mid-round: which of your words someone else has just said too. */
export async function GET(request: NextRequest, ctx: Ctx) {
  if (rateLimited(request, 900, "live")) return bad("Slow down, little pig.", 429);
  const { id } = await ctx.params;
  const q = request.nextUrl.searchParams;
  const player = cleanPlayerId(q.get("player"));
  const round = Number(q.get("round"));
  if (!validId(id) || !player || !Number.isInteger(round) || round < 0 || round >= DUEL_MAX_ROUNDS) return bad("Bad request");
  return Response.json({ jinxes: await jinxes(id, round, player) });
}
