"use client";

import EntityLabel from "@/components/ui/EntityLabel";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import Definition from "@/components/ui/Definition";
import Pager from "@/components/ui/Pager";
import { applicationHref } from "@/features/inventory/ApplicationList";
import TierChip from "@/features/inventory/TierChip";
import {
  CoverageEmptyState,
  CoverageSummary,
  ScopeError,
  useBatchNames,
} from "@/features/scope/Coverage";
import { formatCount, formatDate } from "@/lib/format/datetime";
import { humanize, policyLabel } from "@/lib/format/labels";
import { CONTEXT_PAGE_SIZE, type Context, type ContextPage } from "./api";
import { hasRiskFilters, withRiskFilters, type RiskFilters } from "./filters";

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";
const th = "px-4 py-3 font-normal";
const td = "px-4 py-3";

/** Where a context's detail page lives. `back` carries the list URL for a return link. */
export function contextHref(
  c: { run_id: string; context_number: number },
  back?: string,
) {
  const path = `/runs/${encodeURIComponent(c.run_id)}/contexts/${c.context_number}`;
  return back ? `${path}?back=${encodeURIComponent(back)}` : path;
}

export default function ContextList({
  filters,
  query,
}: {
  filters: RiskFilters;
  query: {
    isPending: boolean;
    isError: boolean;
    error: Error | null;
    data?: ContextPage;
    isFetching: boolean;
    isPlaceholderData: boolean;
  };
}) {
  const searchParams = useSearchParams();
  const nameOf = useBatchNames();

  if (query.isPending)
    return (
      <p role="status" className="text-sm text-muted">
        Loading usage contexts…
      </p>
    );
  if (query.isError || !query.data)
    return (
      <ScopeError
        error={query.error ?? new Error("Unknown error")}
        resetHref="/risk"
      />
    );

  const { items, total, offset, scope: s } = query.data;
  if (s.coverage.state !== "available") return <CoverageEmptyState scope={s} />;

  const defs = s.count_definitions;
  const back = `/risk${withRiskFilters(searchParams, filters)}`;
  const multiBatch = s.selections.length > 1;
  const pageHref = (page: number) =>
    `/risk${withRiskFilters(searchParams, { ...filters, page })}`;

  return (
    <div aria-busy={query.isFetching} className="space-y-4">
      <CoverageSummary scope={s} />

      <div className={query.isPlaceholderData ? "opacity-60" : undefined}>
        {total === 0 ? (
          <div className="rounded-lg border border-dashed border-line-strong px-5 py-10 text-center">
            <p className="font-bold">No usage contexts match</p>
            <p className="mt-1 text-sm text-muted">
              {hasRiskFilters(filters)
                ? "Try different filters or clear them."
                : "Only AI tools with a resolved identity get usage contexts, and none have activity in this selection."}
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
              <table className="w-full min-w-[960px] whitespace-nowrap text-left text-sm">
                <caption className="sr-only">
                  Usage contexts and their risk tier
                </caption>
                <thead className="bg-surface text-xs text-muted">
                  <tr>
                    <th scope="col" className={th}>
                      Context
                    </th>
                    <th scope="col" className={th}>
                      Tier
                    </th>
                    <th scope="col" className={th}>
                      Application
                    </th>
                    <th scope="col" className={th}>
                      Department
                    </th>
                    <th scope="col" className={th}>
                      Purpose
                    </th>
                    <th scope="col" className={th}>
                      Data sensitivity
                    </th>
                    <th scope="col" className={th}>
                      Policy
                    </th>
                    <th scope="col" className={th}>
                      Flag
                    </th>
                    <th scope="col" className={`${th} text-right`}>
                      Matching events
                    </th>
                    <th scope="col" className={th}>
                      Observed
                    </th>
                    {multiBatch && (
                      <th scope="col" className={th}>
                        Dataset
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {items.map((c) => (
                    <Row
                      key={`${c.run_id}:${c.context_number}`}
                      ctx={c}
                      back={back}
                      dataset={multiBatch ? nameOf(c.batch_id) : null}
                    />
                  ))}
                </tbody>
              </table>
            </div>
            <Pager
              label="Usage context pages"
              page={filters.page}
              pageSize={CONTEXT_PAGE_SIZE}
              offset={offset}
              shown={items.length}
              total={total}
              pageHref={pageHref}
            />
          </>
        )}
      </div>

      <Definition text={defs.contexts} />
      <Definition
        text={defs["contexts.matching_events"]}
        label="What counts as a matching event"
      />
    </div>
  );
}

function Row({
  ctx: c,
  back,
  dataset,
}: {
  ctx: Context;
  back: string;
  dataset: string | null;
}) {
  return (
    <tr className="border-t border-line align-top">
      <th scope="row" className={`${td} font-normal`}>
        <Link
          href={contextHref(c, back)}
          className={`font-bold underline-offset-4 hover:underline ${focusRing}`}
        >
          #{c.context_number}
        </Link>
      </th>
      <td className={td}>
        <TierChip tier={c.tier} />
      </td>
      <td className={td}>
        <EntityLabel
          name={c.application_name}
          domain={c.domain}
          href={applicationHref(
            {
              run_id: c.run_id,
              subject_kind: c.subject_kind,
              subject_id: c.subject_id,
            },
            back,
          )}
        />
      </td>
      <td className={td}>{c.department}</td>
      <td className={td}>
        {humanize(c.usage_purpose)}
        {c.interaction_class && (
          <span className="block text-xs text-muted">
            {humanize(c.interaction_class)}
          </span>
        )}
      </td>
      <td className={td}>{humanize(c.data_sensitivity_tier)}</td>
      <td className={td}>{policyLabel(c.policy_status)}</td>
      <td className={td}>
        {c.investigation_flag ? (
          <>
            ⚑ Flagged
            <span className="block max-w-56 whitespace-normal text-xs text-muted">
              {c.flag_reasons.map(humanize).join(", ")}
            </span>
          </>
        ) : (
          <span className="text-muted">–</span>
        )}
      </td>
      <td className={`${td} text-right tabular-nums`}>
        {formatCount(c.matching_events)}
        {c.matching_events !== c.event_count && (
          <span className="block text-xs text-faint">
            of {formatCount(c.event_count)} assessed
          </span>
        )}
      </td>
      <td className={`${td} text-muted`}>
        {formatDate(c.first_observed_at)} – {formatDate(c.last_observed_at)}
      </td>
      {dataset !== null && <td className={`${td} text-muted`}>{dataset}</td>}
    </tr>
  );
}
