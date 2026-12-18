import { questionsForDay } from "@/game/daily";
import { QUESTIONS_PER_DAY, totals } from "@/game/tiers";
import { judge, NONE } from "@/server/judge";
import { bad, rateLimited, resolveDay } from "@/server/http";
import { bumpAnswers, countRank, insertPlay, supabaseConfigured } from "@/server/supabase";

/**
 * Server-side score validation: the client sends its raw answers, the server
 * re-judges every one and only stores what it computed itself.
 */
export async function POST(request: Request) {
  if (rateLimited(request, 10)) return bad("Slow down, little pig.", 429);
  let body: { day?: unknown; playerId?: unknown; nickname?: unknown; answers?: unknown };
  try {
    body = await request.json();
  } catch {
    return bad("Bad JSON");
  }
  const day = resolveDay(body.day);
  if (day === null) return bad("That dig site is closed.", 404);
  const playerId = typeof body.playerId === "string" && /^[a-z0-9-]{8,64}$/i.test(body.playerId) ? body.playerId : null;
  if (!playerId) return bad("Bad player id");
  const answers = Array.isArray(body.answers) ? body.answers.slice(0, QUESTIONS_PER_DAY) : null;
  if (!answers || answers.length !== QUESTIONS_PER_DAY) return bad("Need 7 answers");
  const nickname =
    typeof body.nickname === "string" ? body.nickname.replace(/[^\p{L}\p{N} _.-]/gu, "").slice(0, 16) || null : null;

  const qs = questionsForDay(day);
  const js = await Promise.all(qs.map((q, i) => judge(q, typeof answers[i] === "string" ? (answers[i] as string) : null)));
  const t = totals(js);

  let leaderboard: { rank: number; total: number } | null = null;
  if (supabaseConfigured()) {
    try {
      const fresh = await insertPlay({ day, player_id: playerId, nickname, depth: t.depth, score: t.score, tiers: js.map((j) => j.tier) });
      if (fresh) await bumpAnswers(qs.map((q, i) => ({ qid: q.id, canon: js[i].status === "match" ? js[i].canon! : NONE })));
      leaderboard = await countRank(day, t.score);
    } catch (err) {
      console.error("[truffillion] submit storage failed:", err);
    }
  }
  return Response.json({ day, ...t, tiers: js.map((j) => j.tier), leaderboard });
}
