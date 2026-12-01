"use client";

import { CoverageEmptyState, CoverageSummary, ScopeError } from "@/features/scope/Coverage";
import { inventoryHref, type InventoryFilters } from "@/features/inventory/filters";
import { riskHref, type RiskFilters } from "@/features/risk/filters";
import type { Scope } from "@/lib/scope";
import { useOverview } from "./api";
import { Categories, Departments, PerDataset } from "./Breakdowns";
import { RiskAndPolicy, UnresolvedStages } from "./Distributions";
import { ActivityBreakdown, Headline } from "./Headline";
import { Trend } from "./Trend";

export default function OverviewFindings({ scope }: { scope: Scope }) {
  const overview = useOverview(scope);

  if (overview.isPending) {
    return <p role="status" className="text-sm text-muted">Loading findings…</p>;
  }
  if (overview.isError) {
    return <ScopeError error={overview.error} resetHref="/overview" />;
  }

  const data = overview.data;
  const s = data.scope;
  const defs = s.count_definitions;
  // Links from a number to the matching AI Inventory list, in the same scope.
  const toInventory = (f: Partial<InventoryFilters>) => inventoryHref(scope, f);
  const toRisk = (f: Partial<RiskFilters>) => riskHref(scope, f);

  if (s.coverage.state !== "available") {
    return <CoverageEmptyState scope={s} />;
  }

  return (
    <div
      aria-busy={overview.isFetching}
      className={`space-y-4 ${overview.isPlaceholderData ? "opacity-60" : ""}`}
    >
      <CoverageSummary scope={s} />
      <Headline data={data} defs={defs} toInventory={toInventory} toRisk={toRisk} />
      <ActivityBreakdown data={data} defs={defs} toInventory={toInventory} />
      <Trend data={data} defs={defs} />
      <RiskAndPolicy data={data} defs={defs} toRisk={toRisk} />
      <UnresolvedStages data={data} defs={defs} />
      {/* min-w-0 lets wide tables scroll inside their panel instead of widening the page. */}
      <div className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        <Departments data={data} defs={defs} toInventory={toInventory} toRisk={toRisk} />
        <Categories data={data} defs={defs} toInventory={toInventory} />
      </div>
      <PerDataset data={data} defs={defs} />
    </div>
  );
}
