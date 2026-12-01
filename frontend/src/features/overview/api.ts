"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { api, type Schemas } from "@/lib/api/client";
import { scopeQuery, type Scope } from "@/lib/scope";

export type Overview = Schemas["OverviewOut"];

/** GET /overview for a scope. The whole scope is part of the cache key. */
export function useOverview(scope: Scope) {
  return useQuery({
    queryKey: ["overview", scope],
    queryFn: ({ signal }) =>
      api.get<Overview>("/overview", { query: scopeQuery(scope), signal }),
    placeholderData: keepPreviousData,
  });
}
