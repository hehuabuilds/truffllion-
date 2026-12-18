import type { NextRequest } from "next/server";
import { bad, resolveDay } from "@/server/http";
import { betterThan, distributionFor, STEP } from "@/server/distribution";

/** Today's depth distribution, for the results curve. */
export async function GET(request: NextRequest) {
  const day = resolveDay(request.nextUrl.searchParams.get("day"));
  if (day === null) return bad("That dig site is closed.", 404);
  const depth = Math.max(0, Number(request.nextUrl.searchParams.get("depth")) || 0);
  const d = await distributionFor(day);
  // trim the empty tail so the client gets a compact array
  let end = d.mass.length;
  while (end > 1 && d.mass[end - 1] < 1e-5) end--;
  return Response.json({
    basis: d.basis,
    n: d.n ?? null,
    step: STEP,
    mass: d.mass.slice(0, end).map((x) => Number(x.toPrecision(4))),
    better: betterThan(d, depth),
  });
}
