"use client";

import { useQuery } from "@tanstack/react-query";
import { api, type ResponseOf } from "@/lib/api/client";

// Calls GET /health through the same-origin bridge and shows a banner
// only when the backend cannot be reached.
export default function BackendStatus() {
  const health = useQuery({
    queryKey: ["health"],
    queryFn: ({ signal }) =>
      api.get<ResponseOf<"health_health_get">>("/health", { signal }),
    retry: false, // show the banner right away
    refetchOnWindowFocus: true, // recheck when you come back to the tab
  });

  if (!health.isError) return null;

  return (
    <div
      role="alert"
      className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line-strong bg-surface px-5 py-4"
    >
      <div>
        <p className="font-bold">Can&apos;t reach the analysis backend</p>
        <p className="mt-1 text-sm text-muted">
          Data on these pages won&apos;t load until it&apos;s running. Start it
          from <code className="text-accent">backend/</code> with uvicorn, then
          try again.
        </p>
      </div>
      <button
        type="button"
        onClick={() => void health.refetch()}
        disabled={health.isFetching}
        className="rounded-md bg-accent-strong px-4 py-2 text-sm font-bold disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        {health.isFetching ? "Checking…" : "Try again"}
      </button>
    </div>
  );
}
