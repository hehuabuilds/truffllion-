/** Daily challenges roll over at 00:00 UTC so every player gets the same set. */
export const LAUNCH_UTC = Date.UTC(2026, 11, 17); // Challenge #1
const DAY_MS = 86_400_000;

export function dayNumber(ms: number = Date.now()): number {
  return Math.max(1, Math.floor((ms - LAUNCH_UTC) / DAY_MS) + 1);
}

export function msUntilNextDay(ms: number = Date.now()): number {
  const next = LAUNCH_UTC + dayNumber(ms) * DAY_MS;
  return Math.max(0, next - ms);
}

export function formatCountdown(ms: number): string {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return [h, m, sec].map((n) => String(n).padStart(2, "0")).join(":");
}
