"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { api, type Schemas } from "@/lib/api/client";
import type { InventoryFilters } from "@/features/inventory/filters";
import type { RiskFilters } from "@/features/risk/filters";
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

/** Builds an AI Inventory link for the current scope with some filters. */
export type ToInventory = (f: Partial<InventoryFilters>) => string;

/** Builds a Risk (usage context) link for the current scope with some filters. */
export type ToRisk = (f: Partial<RiskFilters>) => string;
