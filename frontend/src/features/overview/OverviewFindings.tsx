"use client";

import { CoverageEmptyState, CoverageSummary, ScopeError } from "@/features/scope/Coverage";
import type { Scope } from "@/lib/scope";
import { useOverview } from "./api";

// Milestone 3: shows only the scope and coverage from GET /overview.
// The metrics and charts arrive in Milestone 4.
export default function OverviewFindings({ scope }: { scope: Scope }) {
  const overview = useOverview(scope);

  if (overview.isPending) {
    return <p role="status" className="text-sm text-muted">Loading findings…</p>;
  }
  if (overview.isError) {
    return <ScopeError error={overview.error} resetHref="/overview" />;
  }

  const s = overview.data.scope;
  return (
    <div className={`space-y-4 ${overview.isPlaceholderData ? "opacity-60" : ""}`}>
      {s.coverage.state === "available" ? (
        <>
          <CoverageSummary scope={s} />
          <p className="text-sm text-faint">Metrics and charts will appear here in the next milestone.</p>
        </>
      ) : (
        <CoverageEmptyState scope={s} />
      )}
    </div>
  );
}
