import { questionsForDay } from "@/game/daily";
import { QUESTIONS_PER_DAY } from "@/game/tiers";
import { judge } from "@/server/judge";
import { bad, rateLimited, resolveDay } from "@/server/http";

export async function POST(request: Request) {
  if (rateLimited(request, 90)) return bad("Slow down, little pig.", 429);
  let body: { day?: unknown; index?: unknown; text?: unknown };
  try {
    body = await request.json();
  } catch {
    return bad("Bad JSON");
  }
  const day = resolveDay(body.day);
  if (day === null) return bad("That dig site is closed.", 404);
  const index = Number(body.index);
  if (!Number.isInteger(index) || index < 0 || index >= QUESTIONS_PER_DAY) return bad("Bad question index");
  const text = typeof body.text === "string" ? body.text : null;
  const q = questionsForDay(day)[index];
  return Response.json(await judge(q, text));
}
