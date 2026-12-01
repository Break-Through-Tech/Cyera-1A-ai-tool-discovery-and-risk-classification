// Shared read scope (PRD section 8): which datasets, pinned runs and UTC time
// window the findings pages use. It lives in the URL so views can be shared.
// URL keys and values match the backend's query parameters exactly:
//   ?batch_ids=a&batch_ids=b&run_ids=r&start=2026-09-15T00:00:00Z&end=2026-10-15T00:00:00Z
// `end` is exclusive, as in the backend.

import type { QueryValue } from "@/lib/api/client";

export type Scope = {
  batchIds: string[];
  runIds: string[];
  start: string | null; // inclusive UTC timestamp
  end: string | null; // exclusive UTC timestamp
};

export const EMPTY_SCOPE: Scope = { batchIds: [], runIds: [], start: null, end: null };

/** URL keys that belong to the scope. Other keys (like ?page=) are left alone. */
export const SCOPE_KEYS = ["batch_ids", "run_ids", "start", "end"] as const;

type SearchParams = Record<string, string | string[] | undefined>;

const list = (v: string | string[] | undefined) =>
  [...new Set((Array.isArray(v) ? v : v ? [v] : []).map((s) => s.trim()).filter(Boolean))];

const single = (v: string | string[] | undefined) => {
  const s = (Array.isArray(v) ? v[0] : v)?.trim();
  return s ? s : null;
};

/** Read the scope from a page's searchParams. Invalid IDs are passed on for the backend to reject. */
export function parseScope(params: SearchParams): Scope {
  return {
    batchIds: list(params.batch_ids),
    runIds: list(params.run_ids),
    start: single(params.start),
    end: single(params.end),
  };
}

/** Backend query parameters for a scoped read (arrays become repeated keys). */
export function scopeQuery(scope: Scope): Record<string, QueryValue> {
  return {
    batch_ids: scope.batchIds,
    run_ids: scope.runIds,
    start: scope.start,
    end: scope.end,
  };
}

/** "?batch_ids=…&start=…" for links, or "" when the scope is empty. */
export function scopeSearch(scope: Scope): string {
  const p = new URLSearchParams();
  scope.batchIds.forEach((id) => p.append("batch_ids", id));
  scope.runIds.forEach((id) => p.append("run_ids", id));
  if (scope.start) p.set("start", scope.start);
  if (scope.end) p.set("end", scope.end);
  const s = p.toString();
  return s ? `?${s}` : "";
}

export const isEmptyScope = (s: Scope) =>
  !s.batchIds.length && !s.runIds.length && !s.start && !s.end;

// ---------- Date inputs (YYYY-MM-DD, always UTC) ----------

const DAY_MS = 24 * 60 * 60 * 1000;
const isDay = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);

/** "2026-09-15" → "2026-09-15T00:00:00Z" (inclusive start of that UTC day). */
export function dayToStart(day: string): string | null {
  return isDay(day) ? `${day}T00:00:00Z` : null;
}

/** "2026-10-14" (last day to include) → "2026-10-15T00:00:00Z" (exclusive end). */
export function dayToEnd(day: string): string | null {
  if (!isDay(day)) return null;
  const next = new Date(Date.parse(`${day}T00:00:00Z`) + DAY_MS);
  return `${next.toISOString().slice(0, 10)}T00:00:00Z`;
}

/** Inclusive start timestamp → "YYYY-MM-DD" for a date input. */
export function startToDay(start: string | null): string {
  if (!start) return "";
  const t = Date.parse(start);
  return Number.isNaN(t) ? "" : new Date(t).toISOString().slice(0, 10);
}

/** Exclusive end timestamp → last included "YYYY-MM-DD" for a date input. */
export function endToDay(end: string | null): string {
  if (!end) return "";
  const t = Date.parse(end);
  if (Number.isNaN(t)) return "";
  // An end at midnight excludes that day, so the last included day is the one before.
  const atMidnight = new Date(t).toISOString().slice(11, 19) === "00:00:00";
  return new Date(atMidnight ? t - DAY_MS : t).toISOString().slice(0, 10);
}
