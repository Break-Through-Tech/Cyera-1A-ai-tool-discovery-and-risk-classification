// Inventory-only filters for GET /applications. Like the shared scope they
// live in the URL, under the backend's own parameter names:
//   ?application=chat&ai_determinations=ai&identity_outcomes=known_tool&page=2
// Department and category filters arrive from Overview links and show as
// removable chips. The backend validates category names.

import type { QueryValue } from "@/lib/api/client";
import { SCOPE_KEYS, scopeSearch, type Scope } from "@/lib/scope";

export const AI_DETERMINATIONS = ["ai", "non_ai", "unresolved"] as const;
export const IDENTITY_OUTCOMES = ["known_tool", "observed_tool", "unresolved_candidate"] as const;

export type InventoryFilters = {
  application: string | null; // name or domain search
  aiDeterminations: string[];
  identityOutcomes: string[];
  departments: string[];
  categories: string[]; // a category name, or the outcome "unresolved" / "inapplicable"
  page: number; // 1-based
};

export const EMPTY_INVENTORY_FILTERS: InventoryFilters = {
  application: null,
  aiDeterminations: [],
  identityOutcomes: [],
  departments: [],
  categories: [],
  page: 1,
};

type SearchParams = Record<string, string | string[] | undefined>;

const values = (v: string | string[] | undefined) =>
  [...new Set((Array.isArray(v) ? v : v ? [v] : []).map((s) => s.trim()).filter(Boolean))];

const list = (v: string | string[] | undefined, allowed: readonly string[]) =>
  values(v).filter((s) => allowed.includes(s));

const single = (v: string | string[] | undefined) => {
  const s = (Array.isArray(v) ? v[0] : v)?.trim();
  return s ? s : null;
};

export function parseInventoryFilters(params: SearchParams): InventoryFilters {
  const page = Number(single(params.page));
  return {
    application: single(params.application),
    aiDeterminations: list(params.ai_determinations, AI_DETERMINATIONS),
    identityOutcomes: list(params.identity_outcomes, IDENTITY_OUTCOMES),
    departments: values(params.departments),
    categories: values(params.categories),
    page: Number.isInteger(page) && page > 1 ? page : 1,
  };
}

export const hasInventoryFilters = (f: InventoryFilters) =>
  !!f.application ||
  f.aiDeterminations.length > 0 ||
  f.identityOutcomes.length > 0 ||
  f.departments.length > 0 ||
  f.categories.length > 0;

/** Backend query parameters (without paging). */
export function inventoryQuery(f: InventoryFilters): Record<string, QueryValue> {
  return {
    application: f.application,
    ai_determinations: f.aiDeterminations,
    identity_outcomes: f.identityOutcomes,
    departments: f.departments,
    categories: f.categories,
  };
}

/**
 * The current URL with inventory filters replaced. Scope keys are kept, so
 * changing a filter never changes which data is selected.
 */
export function withInventoryFilters(current: URLSearchParams, f: InventoryFilters): string {
  const p = new URLSearchParams();
  for (const key of SCOPE_KEYS) current.getAll(key).forEach((v) => p.append(key, v));
  if (f.application) p.set("application", f.application);
  f.aiDeterminations.forEach((v) => p.append("ai_determinations", v));
  f.identityOutcomes.forEach((v) => p.append("identity_outcomes", v));
  f.departments.forEach((v) => p.append("departments", v));
  f.categories.forEach((v) => p.append("categories", v));
  if (f.page > 1) p.set("page", String(f.page));
  const s = p.toString();
  return s ? `?${s}` : "";
}

/** A link to the AI Inventory list for a scope and some filters, e.g. from an Overview number. */
export function inventoryHref(scope: Scope, f: Partial<InventoryFilters>): string {
  return `/tools${withInventoryFilters(new URLSearchParams(scopeSearch(scope)), { ...EMPTY_INVENTORY_FILTERS, ...f })}`;
}
