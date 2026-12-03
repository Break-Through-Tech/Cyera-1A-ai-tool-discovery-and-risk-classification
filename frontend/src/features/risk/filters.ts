// Context-list filters for GET /contexts, kept in the URL under the
// backend's parameter names:
//   ?risk_tiers=High&policy_statuses=unapproved&flagged=true&tool_ids=…&page=2

import type { QueryValue } from "@/lib/api/client";
import { SCOPE_KEYS, scopeSearch, type Scope } from "@/lib/scope";

export const RISK_TIERS = ["High", "Medium", "Low", "unresolved", "not_assessed"] as const;
export const POLICY_STATUSES = ["approved", "unapproved", "unknown"] as const;

export type RiskFilters = {
  riskTiers: string[];
  policyStatuses: string[];
  flagged: boolean | null; // null means flagged and not flagged
  departments: string[];
  categories: string[];
  toolIds: string[];
  page: number; // 1-based
};

export const EMPTY_RISK_FILTERS: RiskFilters = {
  riskTiers: [],
  policyStatuses: [],
  flagged: null,
  departments: [],
  categories: [],
  toolIds: [],
  page: 1,
};

type SearchParams = Record<string, string | string[] | undefined>;

const values = (v: string | string[] | undefined) =>
  [...new Set((Array.isArray(v) ? v : v ? [v] : []).map((s) => s.trim()).filter(Boolean))];
const allowed = (v: string | string[] | undefined, ok: readonly string[]) =>
  values(v).filter((s) => ok.includes(s));
const single = (v: string | string[] | undefined) => values(v)[0] ?? null;

export function parseRiskFilters(params: SearchParams): RiskFilters {
  const flagged = single(params.flagged);
  const page = Number(single(params.page));
  return {
    riskTiers: allowed(params.risk_tiers, RISK_TIERS),
    policyStatuses: allowed(params.policy_statuses, POLICY_STATUSES),
    flagged: flagged === "true" ? true : flagged === "false" ? false : null,
    departments: values(params.departments),
    categories: values(params.categories),
    toolIds: values(params.tool_ids),
    page: Number.isInteger(page) && page > 1 ? page : 1,
  };
}

export const hasRiskFilters = (f: RiskFilters) =>
  f.riskTiers.length > 0 ||
  f.policyStatuses.length > 0 ||
  f.flagged !== null ||
  f.departments.length > 0 ||
  f.categories.length > 0 ||
  f.toolIds.length > 0;

/** Backend query parameters (without paging). */
export function riskQuery(f: RiskFilters): Record<string, QueryValue> {
  return {
    risk_tiers: f.riskTiers,
    policy_statuses: f.policyStatuses,
    flagged: f.flagged,
    departments: f.departments,
    categories: f.categories,
    tool_ids: f.toolIds,
  };
}

/** The current URL's scope with these filters, as a "?…" string. */
export function withRiskFilters(current: URLSearchParams, f: RiskFilters): string {
  const p = new URLSearchParams();
  for (const key of SCOPE_KEYS) current.getAll(key).forEach((v) => p.append(key, v));
  f.riskTiers.forEach((v) => p.append("risk_tiers", v));
  f.policyStatuses.forEach((v) => p.append("policy_statuses", v));
  if (f.flagged !== null) p.set("flagged", String(f.flagged));
  f.departments.forEach((v) => p.append("departments", v));
  f.categories.forEach((v) => p.append("categories", v));
  f.toolIds.forEach((v) => p.append("tool_ids", v));
  if (f.page > 1) p.set("page", String(f.page));
  const s = p.toString();
  return s ? `?${s}` : "";
}

/** A link to the Risk list for a scope and some filters. */
export function riskHref(scope: Scope, f: Partial<RiskFilters>): string {
  return `/risk${withRiskFilters(new URLSearchParams(scopeSearch(scope)), { ...EMPTY_RISK_FILTERS, ...f })}`;
}
