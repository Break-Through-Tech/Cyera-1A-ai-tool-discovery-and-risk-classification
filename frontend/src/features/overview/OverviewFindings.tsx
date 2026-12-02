"use client";

import {
  CoverageEmptyState,
  CoverageSummary,
  ScopeError,
} from "@/features/scope/Coverage";
import {
  inventoryHref,
  type InventoryFilters,
} from "@/features/inventory/filters";
import { riskHref, type RiskFilters } from "@/features/risk/filters";
import type { Scope } from "@/lib/scope";
import { useOverview } from "./api";
import { Categories, Departments, PerDataset } from "./Breakdowns";
import { RiskAndPolicy, UnresolvedStages } from "./Distributions";
import { ActivityBreakdown, Headline } from "./Headline";
import DashboardCharts from "./DashboardCharts";
import AttentionFindings from "./AttentionFindings";
import Icon from "@/components/ui/Icon";
import Link from "next/link";

export default function OverviewFindings({ scope }: { scope: Scope }) {
  const overview = useOverview(scope);

  if (overview.isPending) {
    return (
      <p role="status" className="text-sm text-muted">
        Loading findings…
      </p>
    );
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
      <Headline
        data={data}
        defs={defs}
        toInventory={toInventory}
        toRisk={toRisk}
      />
      <DashboardCharts data={data} toInventory={toInventory} toRisk={toRisk} />
      <div className="attention-banner">
        <Icon name="sparkles" />
        <p>
          <b>Make uncertainty actionable.</b>{" "}
          {data.headline.ai_unresolved_events.toLocaleString()} events have
          unresolved AI status. Follow the evidence before drawing conclusions.
        </p>
        <Link href={toInventory({ aiDeterminations: ["unresolved"] })}>
          Review unresolved <Icon name="arrow" />
        </Link>
      </div>
      <AttentionFindings scope={scope} />
      <details className="details-section">
        <summary>
          Explore activity, policy, and classification breakdowns
        </summary>
        <div className="space-y-4">
          <ActivityBreakdown
            data={data}
            defs={defs}
            toInventory={toInventory}
          />
          <RiskAndPolicy data={data} defs={defs} toRisk={toRisk} />
          <UnresolvedStages data={data} defs={defs} />
          <div className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
            <Departments
              data={data}
              defs={defs}
              toInventory={toInventory}
              toRisk={toRisk}
            />
            <Categories data={data} defs={defs} toInventory={toInventory} />
          </div>
        </div>
      </details>
      <PerDataset data={data} defs={defs} />
    </div>
  );
}
