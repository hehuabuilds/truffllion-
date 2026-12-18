import type { NextRequest } from "next/server";
import { questionsForDay } from "@/game/daily";
import { bad, resolveDay } from "@/server/http";

export async function GET(request: NextRequest) {
  const day = resolveDay(request.nextUrl.searchParams.get("day"));
  if (day === null) return bad("That dig site is closed.", 404);
  const questions = questionsForDay(day).map((q) => ({ id: q.id, prompt: q.prompt }));
  return Response.json({ day, questions });
}
