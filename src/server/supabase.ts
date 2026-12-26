/**
 * Minimal Supabase (PostgREST) client over fetch. Everything is optional:
 * without SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY the game runs fully
 * offline with estimated rarity and no public leaderboard.
 * Schema: supabase/schema.sql
 */
const URL_ = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

export function supabaseConfigured(): boolean {
  return Boolean(URL_ && KEY);
}

export async function sb(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`${URL_}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: KEY!,
      Authorization: `Bearer ${KEY}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
    cache: "no-store",
  });
}

export interface PlayRow {
  day: number;
  player_id: string;
  nickname: string | null;
  depth: number;
  score: number;
  tiers: number[];
}

/** Inserts one play per (day, player). Returns false if the player already submitted. */
export async function insertPlay(row: PlayRow): Promise<boolean> {
  const res = await sb("plays?on_conflict=day,player_id", {
    method: "POST",
    headers: { Prefer: "resolution=ignore-duplicates,return=representation" },
    body: JSON.stringify(row),
  });
  if (!res.ok) throw new Error(`insertPlay ${res.status}`);
  const data = (await res.json()) as unknown[];
  return data.length > 0;
}

export async function bumpAnswers(items: { qid: string; canon: string }[]): Promise<void> {
  if (!items.length) return;
  const res = await sb("rpc/bump_answers", {
    method: "POST",
    body: JSON.stringify({ items }),
  });
  if (!res.ok) throw new Error(`bumpAnswers ${res.status}`);
}

export async function topPlays(day: number, limit = 10): Promise<Pick<PlayRow, "nickname" | "depth" | "score">[]> {
  const res = await sb(
    `plays?day=eq.${day}&select=nickname,depth,score&order=score.desc,depth.desc,created_at.asc&limit=${limit}`,
  );
  if (!res.ok) throw new Error(`topPlays ${res.status}`);
  return res.json();
}

export async function countRank(day: number, score: number): Promise<{ rank: number; total: number }> {
  const head = async (q: string) => {
    const r = await sb(`plays?day=eq.${day}${q}&select=player_id`, {
      method: "HEAD",
      headers: { Prefer: "count=exact" },
    });
    const range = r.headers.get("content-range") ?? "*/0";
    return Number(range.split("/")[1] ?? 0);
  };
  const [better, total] = await Promise.all([head(`&score=gt.${score}`), head("")]);
  return { rank: better + 1, total };
}

/** Observed answer counts for one question (all days it appeared). Cached 5 min. */
const countCache = new Map<string, { at: number; data: Promise<Map<string, number>> }>();
export function answerCounts(qid: string): Promise<Map<string, number>> {
  const c = countCache.get(qid);
  if (c && Date.now() - c.at < 300_000) return c.data;
  const data = (async () => {
    const res = await sb(`answer_counts?qid=eq.${encodeURIComponent(qid)}&select=canon,n`);
    if (!res.ok) throw new Error(`answerCounts ${res.status}`);
    const rows = (await res.json()) as { canon: string; n: number }[];
    return new Map(rows.map((r) => [r.canon, r.n]));
  })();
  data.catch(() => countCache.delete(qid));
  countCache.set(qid, { at: Date.now(), data });
  return data;
}

/** Every recorded depth for one day (capped), for the results curve. */
export async function playDepths(day: number, limit = 20000): Promise<number[]> {
  const res = await sb(`plays?day=eq.${day}&select=depth&limit=${limit}`);
  if (!res.ok) throw new Error(`playDepths ${res.status}`);
  return ((await res.json()) as { depth: number }[]).map((r) => r.depth);
}

/** The tiers found in the latest plays from `fromDay` on, to calibrate the estimated curve. */
export async function recentTiers(fromDay: number, limit = 1000): Promise<number[][]> {
  const res = await sb(`plays?day=gte.${fromDay}&select=tiers&order=created_at.desc&limit=${limit}`);
  if (!res.ok) throw new Error(`recentTiers ${res.status}`);
  return ((await res.json()) as { tiers: number[] }[]).map((r) => r.tiers);
}
