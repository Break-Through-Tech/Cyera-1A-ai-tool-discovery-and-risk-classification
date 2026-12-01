"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { api, type Schemas } from "@/lib/api/client";

export type Batch = Schemas["BatchOut"];
export type Run = Schemas["RunOut"];
export type BatchPage = Schemas["Page_BatchOut_"];

export const PAGE_SIZE = 20;

export const batchKeys = {
  all: ["batches"] as const,
  list: (offset: number) => ["batches", "list", { offset }] as const,
};

/** GET /batches, one page of the dataset directory. */
export function useBatches(offset: number) {
  return useQuery({
    queryKey: batchKeys.list(offset),
    queryFn: ({ signal }) =>
      api.get<BatchPage>("/batches", {
        query: { limit: PAGE_SIZE, offset },
        signal,
      }),
    placeholderData: keepPreviousData, // keep the old page visible while the next loads
  });
}

export type UploadResult = { batch: Batch; duplicate: boolean };

/**
 * POST /batches. The backend ingests the CSV and runs the whole analysis
 * before it responds, so this can take a while. Never retried automatically:
 * a retry could start a second analysis.
 */
/**
 * Every scoped findings read. A new upload or analysis can change all of
 * them (the default scope is "latest successful run of each dataset").
 */
const FINDINGS_KEYS = [["overview"], ["applications"], ["contexts"], ["events"]];

function refreshAfterAnalysis(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: batchKeys.all }),
    queryClient.invalidateQueries({ queryKey: ["runs"] }),
    ...FINDINGS_KEYS.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
  ]);
}

export function useUploadBatch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (file: File): Promise<UploadResult> => {
      const form = new FormData();
      form.append("file", file);
      const { data, status } = await api.postWithStatus<Batch>("/batches", {
        body: form,
      });
      return { batch: data, duplicate: status === 200 };
    },
    // Refresh the directory and every findings view after any outcome. Even
    // after a lost connection the server may have created and analyzed the Batch.
    onSettled: () => refreshAfterAnalysis(queryClient),
  });
}

export type RunPage = Schemas["Page_RunOut_"];

/** GET /batches/{batch_id}: one dataset with its latest-run references. */
export function useBatch(batchId: string) {
  return useQuery({
    queryKey: ["batches", "detail", batchId],
    queryFn: ({ signal }) =>
      api.get<Batch>(`/batches/${encodeURIComponent(batchId)}`, { signal }),
  });
}

/** GET /runs/{run_id}. Pass null to skip (e.g. when there's no run to fetch). */
export function useRun(runId: string | null) {
  return useQuery({
    queryKey: ["runs", "detail", runId],
    queryFn: ({ signal }) =>
      api.get<Run>(`/runs/${encodeURIComponent(runId!)}`, { signal }),
    enabled: runId !== null,
  });
}

export const HISTORY_PAGE_SIZE = 10;

/** GET /batches/{batch_id}/runs: one page of attempts, newest first. */
export function useRunHistory(batchId: string, offset: number) {
  return useQuery({
    queryKey: ["batches", "runs", batchId, { offset }],
    queryFn: ({ signal }) =>
      api.get<RunPage>(`/batches/${encodeURIComponent(batchId)}/runs`, {
        query: { limit: HISTORY_PAGE_SIZE, offset },
        signal,
      }),
    placeholderData: keepPreviousData,
  });
}

/**
 * POST /batches/{batch_id}/runs. The backend runs the whole analysis again
 * before responding. Never retried automatically: a retry could start
 * another analysis.
 */
export function useReanalyze(batchId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      api.post<Run>(`/batches/${encodeURIComponent(batchId)}/runs`),
    // Refresh the dataset, its history and every findings view after any
    // outcome. After a lost connection the server may still have finished the run.
    onSettled: () => refreshAfterAnalysis(queryClient),
  });
}
