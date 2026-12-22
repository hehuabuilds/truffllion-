import { dayNumber } from "@/game/calendar";

/** Days a client may request. Outside production any past/future day is allowed for testing. */
export function resolveDay(raw: unknown): number | null {
  const today = dayNumber();
  if (raw === undefined || raw === null || raw === "") return today;
  const d = Number(raw);
  if (!Number.isInteger(d) || d < 1) return null;
  if (process.env.NODE_ENV !== "production") return d;
  // Allow yesterday so a game started just before 00:00 UTC can finish.
  return d === today || d === today - 1 ? d : null;
}

export function bad(msg: string, status = 400) {
  return Response.json({ error: msg }, { status });
}

/** Tiny per-IP token bucket to keep the (optional) AI fallback affordable. */
const buckets = new Map<string, { n: number; t: number }>();
export function rateLimited(req: Request, perMinute = 40, bucket = ""): boolean {
  const ip = (req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local") + (bucket ? `~${bucket}` : "");
  const now = Date.now();
  const b = buckets.get(ip) ?? { n: perMinute, t: now };
  b.n = Math.min(perMinute, b.n + ((now - b.t) / 60000) * perMinute);
  b.t = now;
  if (b.n < 1) return true;
  b.n -= 1;
  buckets.set(ip, b);
  if (buckets.size > 10000) buckets.clear();
  return false;
}
