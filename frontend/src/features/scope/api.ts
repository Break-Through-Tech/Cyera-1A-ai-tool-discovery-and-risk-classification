"use client";

import { useQueries, useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import type { BatchPage, Run } from "@/features/data/api";

export const MAX_BATCH_OPTIONS = 200; // backend page limit

/** Every dataset, for the picker (GET /batches, one page of up to 200). */
export function useBatchOptions() {
  return useQuery({
    queryKey: ["batches", "options"],
    queryFn: ({ signal }) =>
      api.get<BatchPage>("/batches", {
        query: { limit: MAX_BATCH_OPTIONS, offset: 0 },
        signal,
      }),
  });
}

/** GET /runs/{id} for each pinned run, so pins can show their dataset and attempt. */
export function usePinnedRuns(runIds: string[]) {
  return useQueries({
    queries: runIds.map((runId) => ({
      queryKey: ["runs", "detail", runId],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        api.get<Run>(`/runs/${encodeURIComponent(runId)}`, { signal }),
      retry: false,
    })),
  });
}
