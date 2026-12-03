"use client";

import { useBackendHealth } from "@/lib/api/useBackendHealth";

// Small label in the nav: checking / connected / unavailable.
// Uses accent and neutral colors only; red/amber/green are reserved for risk data.
export function BackendStatusLabel() {
  const health = useBackendHealth();

  const state = health.isPending
    ? { text: "Checking backend…", dot: "bg-faint" }
    : health.isError
      ? {
          text: "Backend unavailable",
          dot: "border border-muted bg-transparent",
        }
      : { text: "Backend connected", dot: "bg-accent" };

  return (
    <p
      role="status"
      className="flex shrink-0 items-center gap-2 text-xs text-muted"
    >
      <span aria-hidden="true" className={`size-2 rounded-full ${state.dot}`} />
      {state.text}
    </p>
  );
}

// Banner at the top of each page, shown only when the backend can't be reached.
export default function BackendStatus() {
  const health = useBackendHealth();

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
        className="rounded-md bg-accent-strong text-white px-4 py-2 text-sm font-bold disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        {health.isFetching ? "Checking…" : "Try again"}
      </button>
    </div>
  );
}
