const UNIT_MS: Record<string, number> = {
  m: 60_000,
  h: 3_600_000,
  d: 86_400_000,
  w: 604_800_000,
};

/** Parses "90m", "36h", "7d", "2w", or "never" (=> null, no TTL). */
export function parseDuration(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  if (typeof input === 'number') return input * UNIT_MS.h!; // bare numbers are hours
  const s = input.trim().toLowerCase();
  if (s === 'never' || s === 'off' || s === 'none') return null;
  const m = /^(\d+(?:\.\d+)?)\s*([mhdw])$/.exec(s);
  if (!m) throw new Error(`invalid duration "${input}" (use e.g. 90m, 36h, 7d, 2w, never)`);
  return Math.round(Number(m[1]) * UNIT_MS[m[2]!]!);
}

export function formatAge(ms: number | null): string {
  if (ms === null) return 'unknown';
  if (ms < 3_600_000) return `${Math.max(0, Math.round(ms / 60_000))}m`;
  if (ms < 2 * 86_400_000) return `${Math.round(ms / 3_600_000)}h`;
  return `${Math.round(ms / 86_400_000)}d`;
}
