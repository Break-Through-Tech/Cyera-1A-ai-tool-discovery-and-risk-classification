"use client";

import type { Scope } from "@/lib/scope";
import { useContexts } from "./api";
import ContextList from "./ContextList";
import type { RiskFilters } from "./filters";
import RiskFilterBar from "./RiskFilterBar";

/** Filters and the context list share one query, so tool chips can show the tool's name. */
export default function RiskFindings({ scope, filters }: { scope: Scope; filters: RiskFilters }) {
  const contexts = useContexts(scope, filters);
  const names = new Map(contexts.data?.items.map((c) => [c.tool_id, c.application_name]));

  return (
    <>
      <div className="mt-4 rounded-lg border border-line bg-surface px-5 py-4">
        <RiskFilterBar filters={filters} toolName={(id) => names.get(id) ?? id} />
      </div>
      <div className="mt-4">
        <ContextList filters={filters} query={contexts} />
      </div>
    </>
  );
}
