// Event filters for GET /events, kept in the URL under the backend's
// parameter names. Links from a context use the query the backend returned
// for it (run_ids + context_number); application links use tool_ids or
// candidate_number with one run_ids.

import type { QueryValue } from "@/lib/api/client";
import { SCOPE_KEYS } from "@/lib/scope";

export type EventFilters = {
  aiDeterminations: string[];
  identityOutcomes: string[];
  toolIds: string[];
  candidateNumber: number | null; // needs exactly one run
  contextNumber: number | null; // needs exactly one run
  departments: string[];
  categories: string[];
  policyStatuses: string[];
  riskTiers: string[];
  flagged: boolean | null;
  page: number;
};

export const EMPTY_EVENT_FILTERS: EventFilters = {
  aiDeterminations: [],
  identityOutcomes: [],
  toolIds: [],
  candidateNumber: null,
  contextNumber: null,
  departments: [],
  categories: [],
  policyStatuses: [],
  riskTiers: [],
  flagged: null,
  page: 1,
};

type SearchParams = Record<string, string | string[] | undefined>;

const values = (v: string | string[] | undefined) =>
  [...new Set((Array.isArray(v) ? v : v ? [v] : []).map((s) => s.trim()).filter(Boolean))];
const single = (v: string | string[] | undefined) => values(v)[0] ?? null;
const positive = (v: string | string[] | undefined) => {
  const n = Number(single(v));
  return Number.isInteger(n) && n >= 1 ? n : null;
};

export function parseEventFilters(params: SearchParams): EventFilters {
  const flagged = single(params.flagged);
  return {
    aiDeterminations: values(params.ai_determinations),
    identityOutcomes: values(params.identity_outcomes),
    toolIds: values(params.tool_ids),
    candidateNumber: positive(params.candidate_number),
    contextNumber: positive(params.context_number),
    departments: values(params.departments),
    categories: values(params.categories),
    policyStatuses: values(params.policy_statuses),
    riskTiers: values(params.risk_tiers),
    flagged: flagged === "true" ? true : flagged === "false" ? false : null,
    page: positive(params.page) ?? 1,
  };
}

/** Backend query parameters (without paging). */
export function eventQuery(f: EventFilters): Record<string, QueryValue> {
  return {
    ai_determinations: f.aiDeterminations,
    identity_outcomes: f.identityOutcomes,
    tool_ids: f.toolIds,
    candidate_number: f.candidateNumber,
    context_number: f.contextNumber,
    departments: f.departments,
    categories: f.categories,
    policy_statuses: f.policyStatuses,
    risk_tiers: f.riskTiers,
    flagged: f.flagged,
  };
}

/** The current URL's scope (and back link) with these filters, as "?…". */
export function withEventFilters(current: URLSearchParams, f: EventFilters): string {
  const p = new URLSearchParams();
  for (const key of SCOPE_KEYS) current.getAll(key).forEach((v) => p.append(key, v));
  f.aiDeterminations.forEach((v) => p.append("ai_determinations", v));
  f.identityOutcomes.forEach((v) => p.append("identity_outcomes", v));
  f.toolIds.forEach((v) => p.append("tool_ids", v));
  if (f.candidateNumber !== null) p.set("candidate_number", String(f.candidateNumber));
  if (f.contextNumber !== null) p.set("context_number", String(f.contextNumber));
  f.departments.forEach((v) => p.append("departments", v));
  f.categories.forEach((v) => p.append("categories", v));
  f.policyStatuses.forEach((v) => p.append("policy_statuses", v));
  f.riskTiers.forEach((v) => p.append("risk_tiers", v));
  if (f.flagged !== null) p.set("flagged", String(f.flagged));
  if (f.page > 1) p.set("page", String(f.page));
  const back = current.get("back");
  if (back) p.set("back", back);
  const s = p.toString();
  return s ? `?${s}` : "";
}

/** Events of one application in one run. */
export function applicationEventsHref(
  a: { run_id: string; subject_kind: "tool" | "candidate"; subject_id: string; candidate_numbers: number[] },
  back?: string,
) {
  const p = new URLSearchParams({ run_ids: a.run_id });
  if (a.subject_kind === "tool") p.set("tool_ids", a.subject_id);
  else p.set("candidate_number", String(a.candidate_numbers[0]));
  if (back) p.set("back", back);
  return `/events?${p}`;
}
