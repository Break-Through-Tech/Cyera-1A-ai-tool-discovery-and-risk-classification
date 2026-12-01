"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { api, type Schemas } from "@/lib/api/client";
import { scopeQuery, type Scope } from "@/lib/scope";
import { inventoryQuery, type InventoryFilters } from "./filters";

export type ApplicationPage = Schemas["ApplicationPage"];
export type Application = Schemas["ApplicationOut"];

export const INVENTORY_PAGE_SIZE = 50;

/** GET /applications for a scope, inventory filters and page. */
export function useApplications(scope: Scope, filters: InventoryFilters) {
  const offset = (filters.page - 1) * INVENTORY_PAGE_SIZE;
  return useQuery({
    queryKey: ["applications", scope, { ...filters }],
    queryFn: ({ signal }) =>
      api.get<ApplicationPage>("/applications", {
        query: {
          ...scopeQuery(scope),
          ...inventoryQuery(filters),
          limit: INVENTORY_PAGE_SIZE,
          offset,
        },
        signal,
      }),
    placeholderData: keepPreviousData,
  });
}

export type ApplicationDetail = Schemas["ApplicationDetailOut"];
export type SubjectKind = ApplicationDetail["summary"]["subject_kind"];

/** GET /runs/{run_id}/applications/{subject_kind}/{subject_id}: one application, pinned to its run. */
export function useApplication(runId: string, subjectKind: SubjectKind, subjectId: string) {
  return useQuery({
    queryKey: ["applications", "detail", runId, subjectKind, subjectId],
    queryFn: ({ signal }) =>
      api.get<ApplicationDetail>(
        `/runs/${encodeURIComponent(runId)}/applications/${subjectKind}/${encodeURIComponent(subjectId)}`,
        { signal },
      ),
  });
}
