"use client";

import EntityLabel from "@/components/ui/EntityLabel";
import StatusBadge from "@/components/ui/StatusBadge";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  CoverageEmptyState,
  CoverageSummary,
  ScopeError,
  useBatchNames,
} from "@/features/scope/Coverage";
import Definition from "@/components/ui/Definition";
import Pager from "@/components/ui/Pager";
import { formatCount } from "@/lib/format/datetime";
import { aiLabel, identityLabel } from "@/lib/format/labels";
import type { Scope } from "@/lib/scope";
import { INVENTORY_PAGE_SIZE, useApplications, type Application } from "./api";
import TierChip from "./TierChip";
import {
  hasInventoryFilters,
  withInventoryFilters,
  type InventoryFilters,
} from "./filters";

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";
const th = "px-4 py-3 font-normal";
const td = "px-4 py-3";

/** Where a row's detail page lives. `back` carries this list's URL so the detail can link back to it. */
export function applicationHref(
  a: Pick<Application, "run_id" | "subject_kind" | "subject_id">,
  back?: string,
) {
  const path = `/runs/${encodeURIComponent(a.run_id)}/applications/${a.subject_kind}/${encodeURIComponent(a.subject_id)}`;
  return back ? `${path}?back=${encodeURIComponent(back)}` : path;
}

export default function ApplicationList({
  scope,
  filters,
}: {
  scope: Scope;
  filters: InventoryFilters;
}) {
  const apps = useApplications(scope, filters);
  const searchParams = useSearchParams();
  const nameOf = useBatchNames();

  if (apps.isPending) {
    return (
      <p role="status" className="text-sm text-muted">
        Loading applications…
      </p>
    );
  }
  if (apps.isError) {
    return <ScopeError error={apps.error} resetHref="/tools" />;
  }

  const { items, total, offset, scope: s } = apps.data;
  if (s.coverage.state !== "available") return <CoverageEmptyState scope={s} />;

  const defs = s.count_definitions;
  const back = `/tools${withInventoryFilters(searchParams, filters)}`;
  const multiBatch = s.selections.length > 1;
  const pageHref = (page: number) =>
    `/tools${withInventoryFilters(searchParams, { ...filters, page })}`;

  return (
    <div aria-busy={apps.isFetching} className="space-y-4">
      <CoverageSummary scope={s} />

      <div className={apps.isPlaceholderData ? "opacity-60" : undefined}>
        {total === 0 ? (
          <div className="rounded-lg border border-dashed border-line-strong px-5 py-10 text-center">
            <p className="font-bold">No applications match</p>
            <p className="mt-1 text-sm text-muted">
              {hasInventoryFilters(filters)
                ? "Try a different search or clear the filters."
                : "No application has activity in this selection."}
            </p>
          </div>
        ) : items.length === 0 ? (
          <p className="text-sm text-muted">
            This page is past the end of the list.{" "}
            <Link
              href={pageHref(1)}
              className={`text-accent underline underline-offset-4 ${focusRing}`}
            >
              Go to the first page
            </Link>
          </p>
        ) : (
          <>
            <div className="overflow-x-auto rounded-lg border border-line">
              <table className="w-full min-w-[880px] whitespace-nowrap text-left text-sm">
                <caption className="sr-only">
                  Applications in the selected data
                </caption>
                <thead className="bg-surface text-xs text-muted">
                  <tr>
                    <th scope="col" className={th}>
                      Application
                    </th>
                    <th scope="col" className={th}>
                      Identity
                    </th>
                    <th scope="col" className={th}>
                      AI
                    </th>
                    <th scope="col" className={th}>
                      Category
                    </th>
                    <th scope="col" className={`${th} text-right`}>
                      Matching events
                    </th>
                    <th scope="col" className={th}>
                      Highest contextual tier
                    </th>
                    <th scope="col" className={th}>
                      Policy
                    </th>
                    {multiBatch && (
                      <th scope="col" className={th}>
                        Dataset
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {items.map((a) => (
                    <Row
                      key={`${a.run_id}:${a.subject_kind}:${a.subject_id}`}
                      app={a}
                      back={back}
                      dataset={multiBatch ? nameOf(a.batch_id) : null}
                    />
                  ))}
                </tbody>
              </table>
            </div>

            <Pager
              label="Application pages"
              page={filters.page}
              pageSize={INVENTORY_PAGE_SIZE}
              offset={offset}
              shown={items.length}
              total={total}
              pageHref={pageHref}
            />
          </>
        )}
      </div>

      <Definition text={defs.applications} />
    </div>
  );
}

function Row({
  app: a,
  back,
  dataset,
}: {
  app: Application;
  back: string;
  dataset: string | null;
}) {
  const unresolved = a.identity_outcome === "unresolved_candidate";
  const name = a.application_names[0] ?? a.domain;
  const others = a.application_names.length - 1;

  return (
    <tr className="border-t border-line align-top">
      <th scope="row" className={`${td} font-normal`}>
        <EntityLabel
          name={name}
          domain={a.domain}
          href={applicationHref(a, back)}
        />
        {others > 0 && (
          <span className="text-xs text-faint">+{others} other names</span>
        )}
      </th>
      <td className={td}>
        <span
          className={`inline-block rounded-sm border px-1.5 py-0.5 text-xs ${
            unresolved
              ? "border-dashed border-line-strong text-muted"
              : "border-line-strong"
          }`}
        >
          {identityLabel(a.identity_outcome)}
        </span>
        {unresolved && (
          <span className="block text-xs text-faint">
            candidate #{a.candidate_numbers.join(", #")}
          </span>
        )}
      </td>
      <td className={td}>
        <StatusBadge tone={a.ai_determination === "ai" ? "accent" : "neutral"}>
          {aiLabel(a.ai_determination)}
        </StatusBadge>
      </td>
      <td className={td}>
        {a.category ?? (
          <span className="text-muted">
            {a.category_outcome === "inapplicable"
              ? "Not applicable"
              : "Unresolved"}
          </span>
        )}
      </td>
      <td className={`${td} text-right tabular-nums`}>
        {formatCount(a.matching_events)}
        {a.matching_events !== a.event_count && (
          <span className="block text-xs text-faint">
            of {formatCount(a.event_count)}
          </span>
        )}
      </td>
      <td className={td}>
        <Tier app={a} />
      </td>
      <td className={td}>
        {a.policy_statuses.length ? (
          a.policy_statuses.join(", ")
        ) : (
          <span className="text-muted">–</span>
        )}
      </td>
      {dataset !== null && <td className={`${td} text-muted`}>{dataset}</td>}
    </tr>
  );
}

/** The highest tier among the application's usage contexts. Never a tool-wide risk score. */
function Tier({ app: a }: { app: Application }) {
  if (a.risk_outcome === "inapplicable")
    return <span className="text-muted">Not assessed</span>;
  return (
    <span>
      <TierChip tier={a.highest_tier} />
      <span className="ml-2 text-xs text-muted">
        {formatCount(a.context_count)} context{a.context_count === 1 ? "" : "s"}
      </span>
      {a.investigation_flag && (
        <span className="block text-xs">⚑ Flagged for review</span>
      )}
    </span>
  );
}
