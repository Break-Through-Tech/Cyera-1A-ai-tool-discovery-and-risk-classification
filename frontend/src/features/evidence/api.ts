"use client";

import { useQuery } from "@tanstack/react-query";
import { api, ApiError, type Schemas } from "@/lib/api/client";

export type EvidenceReference = Schemas["ResolveRequest"]["reference"];
export type ResolvedEvidence = Schemas["ResolvedEvidence"];

/**
 * POST /evidence/resolve. It is a read despite the POST, so it is cached
 * like a query. Only connection failures are retried.
 */
export function useEvidence(reference: EvidenceReference | null) {
  return useQuery({
    queryKey: ["evidence", reference],
    queryFn: ({ signal }) =>
      api.post<ResolvedEvidence>("/evidence/resolve", { body: { reference }, signal }),
    enabled: reference !== null,
    staleTime: Infinity, // stored evidence of a finished run does not change
    retry: (count, error) => error instanceof ApiError && error.isUnavailable && count < 1,
  });
}

/** The run part of every run-scoped reference. */
export type RunRef = Schemas["RunReference"];
