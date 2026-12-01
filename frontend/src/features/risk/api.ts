"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { api, type Schemas } from "@/lib/api/client";
import { scopeQuery, type Scope } from "@/lib/scope";
import { riskQuery, type RiskFilters } from "./filters";

export type ContextPage = Schemas["ContextPage"];
export type Context = Schemas["ContextOut"];

export const CONTEXT_PAGE_SIZE = 50;

/** GET /contexts for a scope, filters and page. */
export function useContexts(scope: Scope, filters: RiskFilters) {
  const offset = (filters.page - 1) * CONTEXT_PAGE_SIZE;
  return useQuery({
    queryKey: ["contexts", scope, { ...filters }],
    queryFn: ({ signal }) =>
      api.get<ContextPage>("/contexts", {
        query: { ...scopeQuery(scope), ...riskQuery(filters), limit: CONTEXT_PAGE_SIZE, offset },
        signal,
      }),
    placeholderData: keepPreviousData,
  });
}

export type ContextDetail = Schemas["ContextDetailOut"];

/** GET /runs/{run_id}/contexts/{context_number}: one stored assessment, pinned to its run. */
export function useContext(runId: string, contextNumber: number, enabled = true) {
  return useQuery({
    enabled,
    queryKey: ["contexts", "detail", runId, contextNumber],
    queryFn: ({ signal }) =>
      api.get<ContextDetail>(`/runs/${encodeURIComponent(runId)}/contexts/${contextNumber}`, { signal }),
  });
}
