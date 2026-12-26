import { DUEL_MAX_ROUNDS } from "@/game/duel";
import { bad, rateLimited } from "@/server/http";
import { cleanName, cleanPlayerId, duelQuestions, recordLive, roundSoFar, sharedWith, validId } from "@/server/duel";
import { judge } from "@/server/judge";

/** Live feedback while typing answers in a duel round. */
export async function POST(request: Request) {
  if (rateLimited(request, 150)) return bad("Slow down, little pig.", 429);
  const body = await request.json().catch(() => ({}));
  const seed = Number(body.seed);
  const round = Number(body.round);
  if (!Number.isInteger(seed) || !Number.isInteger(round) || round < 0 || round >= DUEL_MAX_ROUNDS) return bad("Bad round");
  if (typeof body.text !== "string" || !body.text.trim()) return bad("Empty answer");
  // look up the round while judging, so a right answer waits for one trip to the database, not several
  const soFar = validId(body.duel) ? roundSoFar(body.duel, round) : null;
  soFar?.catch(() => {}); // a wrong answer never reads it; a right one still sees the error below
  const j = await judge(duelQuestions(seed, DUEL_MAX_ROUNDS)[round], body.text);
  // a word a friend already gave splits its metres with them
  const player = cleanPlayerId(body.player);
  const inDuel = j.tier > 0 && j.canon && soFar;
  const shared = inDuel ? await sharedWith(body.duel, round, j.canon!, player, await soFar) : [];
  if (inDuel && player) await recordLive(body.duel, { playerId: player, name: cleanName(body.name), round, canon: j.canon!.toLowerCase() });
  const meters = Math.round(j.meters / (shared.length + 1));
  return Response.json({ ok: j.tier > 0, canon: j.canon, tier: j.tier, full: j.meters, meters, shared });
}
