"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import FilterChip from "@/components/ui/FilterChip";
import { policyLabel, tierLabel } from "@/lib/format/labels";
import {
  EMPTY_RISK_FILTERS,
  POLICY_STATUSES,
  RISK_TIERS,
  hasRiskFilters,
  withRiskFilters,
  type RiskFilters,
} from "./filters";

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

const CATEGORY_OUTCOMES: Record<string, string> = { unresolved: "Unresolved", inapplicable: "Not applicable" };

/** Tier, policy and flag filters. Every change updates the URL and returns to page 1. */
export default function RiskFilterBar({
  filters,
  toolName,
}: {
  filters: RiskFilters;
  /** Name for a tool ID chip, when the list has loaded it. */
  toolName: (toolId: string) => string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const go = (next: Partial<RiskFilters>) =>
    router.push(`${pathname}${withRiskFilters(searchParams, { ...filters, ...next, page: 1 })}`, { scroll: false });

  const toggle = (values: string[], value: string) =>
    values.includes(value) ? values.filter((v) => v !== value) : [...values, value];

  const chips = [
    ...filters.toolIds.map((t) => ({ key: `t:${t}`, label: `Application: ${toolName(t)}`, remove: () => go({ toolIds: filters.toolIds.filter((v) => v !== t) }) })),
    ...filters.departments.map((d) => ({ key: `d:${d}`, label: `Department: ${d}`, remove: () => go({ departments: filters.departments.filter((v) => v !== d) }) })),
    ...filters.categories.map((c) => ({ key: `c:${c}`, label: `Category: ${CATEGORY_OUTCOMES[c] ?? c}`, remove: () => go({ categories: filters.categories.filter((v) => v !== c) }) })),
  ];

  return (
    <section aria-label="Risk filters" className="flex flex-wrap items-start gap-x-8 gap-y-4 text-sm">
      <fieldset>
        <legend className="text-xs text-muted">Tier</legend>
        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
          {RISK_TIERS.map((v) => (
            <label key={v} className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={filters.riskTiers.includes(v)}
                onChange={() => go({ riskTiers: toggle(filters.riskTiers, v) })}
                className="accent-accent-strong"
              />
              {tierLabel(v)}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="text-xs text-muted">Policy status</legend>
        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
          {POLICY_STATUSES.map((v) => (
            <label key={v} className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={filters.policyStatuses.includes(v)}
                onChange={() => go({ policyStatuses: toggle(filters.policyStatuses, v) })}
                className="accent-accent-strong"
              />
              {policyLabel(v)}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="text-xs text-muted">Flagged for review</legend>
        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
          {([
            [null, "All"],
            [true, "Flagged"],
            [false, "Not flagged"],
          ] as const).map(([value, label]) => (
            <label key={label} className="flex cursor-pointer items-center gap-2">
              <input
                type="radio"
                name="flagged"
                checked={filters.flagged === value}
                onChange={() => go({ flagged: value })}
                className="accent-accent-strong"
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      {chips.length > 0 && (
        <div className="w-full">
          <p className="text-xs text-muted">Also filtered by</p>
          <ul className="mt-1 flex flex-wrap gap-2">
            {chips.map((c) => (
              <FilterChip key={c.key} label={c.label} onRemove={c.remove} />
            ))}
          </ul>
        </div>
      )}

      {hasRiskFilters(filters) && (
        <button
          type="button"
          onClick={() => go(EMPTY_RISK_FILTERS)}
          className={`self-end rounded-md border border-line-strong px-3 py-1.5 hover:bg-surface-raised ${focusRing}`}
        >
          Clear filters
        </button>
      )}
    </section>
  );
}
