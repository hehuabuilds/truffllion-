import type { NextRequest } from "next/server";
import { bad, resolveDay } from "@/server/http";
import { supabaseConfigured, topPlays } from "@/server/supabase";

export async function GET(request: NextRequest) {
  const day = resolveDay(request.nextUrl.searchParams.get("day"));
  if (day === null) return bad("That dig site is closed.", 404);
  if (!supabaseConfigured()) return Response.json({ configured: false, rows: [] });
  try {
    return Response.json({ configured: true, rows: await topPlays(day) });
  } catch {
    return Response.json({ configured: true, rows: [], error: "unavailable" });
  }
}
