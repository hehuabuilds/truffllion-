import type { Judgement } from "./tiers";

/** Anonymous, local-first persistence. No account needed. */
const NS = "truffillion:v1";

export interface AnswerRecord {
  raw: string | null;
  j: Judgement;
}

export interface DayProgress {
  day: number;
  answers: AnswerRecord[];
  /** epoch ms when the current question was first shown (anti-refresh timer) */
  qStart: number | null;
  done: boolean;
}

export interface DayResult {
  depth: number;
  score: number;
  correct: number;
  tiers: number[];
}

export interface Prefs {
  sound: boolean;
  seenHelp: boolean;
  nickname: string;
}

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(`${NS}:${key}`);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(`${NS}:${key}`, JSON.stringify(value));
  } catch {
    /* storage full or blocked: play on without saving */
  }
}

export function loadProgress(day: number): DayProgress {
  const p = read<DayProgress | null>(`day:${day}`, null);
  return p && p.day === day ? p : { day, answers: [], qStart: null, done: false };
}

export function saveProgress(p: DayProgress) {
  write(`day:${p.day}`, p);
}

export function loadHistory(): Record<number, DayResult> {
  return read<Record<number, DayResult>>("history", {});
}

export function recordResult(day: number, r: DayResult) {
  const h = loadHistory();
  h[day] = r;
  write("history", h);
}

export function loadPrefs(): Prefs {
  return { sound: true, seenHelp: false, nickname: "", ...read<Partial<Prefs>>("prefs", {}) };
}

export function savePrefs(p: Prefs) {
  write("prefs", p);
}

export function playerId(): string {
  let id = read<string | null>("player", null);
  if (!id) {
    id = crypto.randomUUID();
    write("player", id);
  }
  return id;
}

/** Prompts played lately, oldest first, so new duels can steer clear of them. */
export function seenPrompts(): string[] {
  return read<string[]>("seen", []);
}

export function rememberPrompts(prompts: string[]) {
  write("seen", [...seenPrompts().filter((p) => !prompts.includes(p)), ...prompts].slice(-80));
}

export interface Stats {
  played: number;
  streak: number;
  bestStreak: number;
  bestDepth: number;
  avgDepth: number;
  tierCounts: number[]; // index 0..5
}

export function computeStats(today: number): Stats {
  const h = loadHistory();
  const days = Object.keys(h).map(Number).sort((a, b) => a - b);
  const tierCounts = [0, 0, 0, 0, 0, 0];
  let best = 0;
  let sum = 0;
  for (const d of days) {
    best = Math.max(best, h[d].depth);
    sum += h[d].depth;
    for (const t of h[d].tiers) tierCounts[t]++;
  }
  // streak: consecutive days ending today (or yesterday, if today isn't played yet)
  let streak = 0;
  let d = h[today] ? today : today - 1;
  while (h[d]) {
    streak++;
    d--;
  }
  let bestStreak = 0;
  let run = 0;
  let prev = -10;
  for (const x of days) {
    run = x === prev + 1 ? run + 1 : 1;
    bestStreak = Math.max(bestStreak, run);
    prev = x;
  }
  return {
    played: days.length,
    streak,
    bestStreak,
    bestDepth: best,
    avgDepth: days.length ? Math.round(sum / days.length) : 0,
    tierCounts,
  };
}
