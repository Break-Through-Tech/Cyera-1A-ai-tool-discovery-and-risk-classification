"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Definition from "@/components/ui/Definition";
import FilterChip from "@/components/ui/FilterChip";
import Pager from "@/components/ui/Pager";
import { EvidenceButton } from "@/features/evidence/EvidencePanel";
import { applicationHref } from "@/features/inventory/ApplicationList";
import { contextHref } from "@/features/risk/ContextList";
import { useContext } from "@/features/risk/api";
import { CoverageEmptyState, CoverageSummary, ScopeError, useBatchNames } from "@/features/scope/Coverage";
import { backLabel, backTarget } from "@/lib/backLink";
import { formatCount, formatDateTime } from "@/lib/format/datetime";
import { aiLabel, humanize, identityLabel, policyLabel, tierLabel } from "@/lib/format/labels";
import type { Scope } from "@/lib/scope";
import { EVENT_PAGE_SIZE, useEvents, type ActivityEvent } from "./api";
import { EMPTY_EVENT_FILTERS, withEventFilters, type EventFilters } from "./filters";

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";
const th = "px-4 py-3 font-normal";
const td = "px-4 py-3";

export default function EventList({
  scope,
  filters,
  backHref,
}: {
  scope: Scope;
  filters: EventFilters;
  backHref: string | null;
}) {
  const events = useEvents(scope, filters);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const nameOf = useBatchNames();
  const here = backTarget(pathname, searchParams);

  // The original context, to compare its assessed events with the filtered ones.
  const singleRun = scope.runIds.length === 1 ? scope.runIds[0] : null;
  const ctx = useContextIfAny(singleRun, filters.contextNumber);

  const go = (next: Partial<EventFilters>) =>
    router.push(`${pathname}${withEventFilters(searchParams, { ...filters, ...next, page: 1 })}`, { scroll: false });

  const back = backHref && (
    <Link href={backHref} className={`text-sm text-accent underline-offset-4 hover:underline ${focusRing}`}>
      ← {backLabel(backHref)}
    </Link>
  );

  const rows = events.data?.items ?? [];
  const appName = (toolId: string) => rows.find((e) => e.tool_id === toolId)?.application_name ?? toolId;
  const chips = [
    ...(filters.contextNumber !== null
      ? [{ key: "ctx", label: `Usage context #${filters.contextNumber}`, remove: () => go({ contextNumber: null }) }]
      : []),
    ...(filters.candidateNumber !== null
      ? [{ key: "cand", label: `Tool candidate #${filters.candidateNumber}`, remove: () => go({ candidateNumber: null }) }]
      : []),
    ...filters.toolIds.map((t) => ({ key: `t:${t}`, label: `Application: ${appName(t)}`, remove: () => go({ toolIds: filters.toolIds.filter((v) => v !== t) }) })),
    ...filters.aiDeterminations.map((v) => ({ key: `ai:${v}`, label: `AI: ${aiLabel(v)}`, remove: () => go({ aiDeterminations: filters.aiDeterminations.filter((x) => x !== v) }) })),
    ...filters.identityOutcomes.map((v) => ({ key: `id:${v}`, label: `Identity: ${identityLabel(v)}`, remove: () => go({ identityOutcomes: filters.identityOutcomes.filter((x) => x !== v) }) })),
    ...filters.departments.map((v) => ({ key: `d:${v}`, label: `Department: ${v}`, remove: () => go({ departments: filters.departments.filter((x) => x !== v) }) })),
    ...filters.categories.map((v) => ({ key: `c:${v}`, label: `Category: ${v}`, remove: () => go({ categories: filters.categories.filter((x) => x !== v) }) })),
    ...filters.policyStatuses.map((v) => ({ key: `p:${v}`, label: `Policy: ${policyLabel(v)}`, remove: () => go({ policyStatuses: filters.policyStatuses.filter((x) => x !== v) }) })),
    ...filters.riskTiers.map((v) => ({ key: `r:${v}`, label: `Tier: ${tierLabel(v)}`, remove: () => go({ riskTiers: filters.riskTiers.filter((x) => x !== v) }) })),
    ...(filters.flagged !== null
      ? [{ key: "f", label: filters.flagged ? "Flagged" : "Not flagged", remove: () => go({ flagged: null }) }]
      : []),
  ];

  return (
    <div className="space-y-4">
      {back}

      <section aria-label="Event filters" className="rounded-lg border border-line bg-surface px-5 py-4 text-sm">
        {chips.length === 0 ? (
          <p className="text-muted">All activity events in the selection.</p>
        ) : (
          <>
            <p className="text-xs text-muted">Showing events of</p>
            <ul className="mt-1 flex flex-wrap gap-2">
              {chips.map((c) => (
                <FilterChip key={c.key} label={c.label} onRemove={c.remove} />
              ))}
            </ul>
            <button
              type="button"
              onClick={() => go(EMPTY_EVENT_FILTERS)}
              className={`mt-3 rounded-md border border-line-strong px-3 py-1.5 hover:bg-surface-raised ${focusRing}`}
            >
              Show all events
            </button>
          </>
        )}
      </section>

      {ctx && <ContextComparison ctx={ctx} matching={events.data?.total} here={here} />}

      <Body events={events} filters={filters} here={here} nameOf={nameOf} />
    </div>
  );
}

function useContextIfAny(runId: string | null, contextNumber: number | null) {
  // Always call the hook; pass placeholders when there is no single context.
  const q = useContext(runId ?? "", contextNumber ?? 0, runId !== null && contextNumber !== null);
  return runId !== null && contextNumber !== null && q.data ? q.data : null;
}

/** The context's original assessed events versus the events matching the current filters. */
function ContextComparison({
  ctx,
  matching,
  here,
}: {
  ctx: NonNullable<ReturnType<typeof useContextIfAny>>;
  matching: number | undefined;
  here: string;
}) {
  const narrower = matching !== undefined && matching !== ctx.events.count;
  return (
    <section aria-label="Usage context" className="rounded-lg border border-line px-5 py-4 text-sm">
      <p>
        <Link href={contextHref(ctx, here)} className={`font-bold underline-offset-4 hover:underline ${focusRing}`}>
          Usage context #{ctx.context_number}
        </Link>
        <span className="text-muted">
          {" "}· {ctx.application.application_name} in {ctx.original_scope.department} · {humanize(ctx.original_scope.usage_purpose)} · tier {tierLabel(ctx.assessment.tier)}
        </span>
      </p>
      <p className="mt-1 text-muted">
        The context was assessed on {formatCount(ctx.events.count)} events.
        {narrower && (
          <> {formatCount(matching)} of them match the current dates or filters. The assessment itself is not recalculated for this narrower view.</>
        )}
      </p>
    </section>
  );
}

function Body({
  events,
  filters,
  here,
  nameOf,
}: {
  events: ReturnType<typeof useEvents>;
  filters: EventFilters;
  here: string;
  nameOf: (batchId: string) => string;
}) {
  const searchParams = useSearchParams();
  if (events.isPending) return <p role="status" className="text-sm text-muted">Loading events…</p>;
  if (events.isError) return <ScopeError error={events.error} resetHref="/events" />;

  const { items, total, offset, scope: s } = events.data;
  if (s.coverage.state !== "available") return <CoverageEmptyState scope={s} />;
  const multiBatch = s.selections.length > 1;
  const pageHref = (page: number) => `/events${withEventFilters(searchParams, { ...filters, page })}`;

  return (
    <div aria-busy={events.isFetching} className="space-y-4">
      <CoverageSummary scope={s} />
      <div className={events.isPlaceholderData ? "opacity-60" : undefined}>
        {total === 0 ? (
          <div className="rounded-lg border border-dashed border-line-strong px-5 py-10 text-center">
            <p className="font-bold">No events match</p>
            <p className="mt-1 text-sm text-muted">Try wider dates or remove a filter.</p>
          </div>
        ) : items.length === 0 ? (
          <p className="text-sm text-muted">
            This page is past the end of the list.{" "}
            <Link href={pageHref(1)} className={`text-accent underline underline-offset-4 ${focusRing}`}>
              Go to the first page
            </Link>
          </p>
        ) : (
          <>
            <div className="overflow-x-auto rounded-lg border border-line">
              <table className="w-full min-w-[1040px] whitespace-nowrap text-left text-sm">
                <caption className="sr-only">Activity events</caption>
                <thead className="bg-surface text-xs text-muted">
                  <tr>
                    <th scope="col" className={th}>Time (UTC)</th>
                    <th scope="col" className={th}>Event</th>
                    <th scope="col" className={th}>Employee</th>
                    <th scope="col" className={th}>Department</th>
                    <th scope="col" className={th}>Application</th>
                    <th scope="col" className={th}>Type</th>
                    <th scope="col" className={th}>Purpose</th>
                    <th scope="col" className={th}>Data sensitivity</th>
                    <th scope="col" className={th}>AI</th>
                    <th scope="col" className={th}>Context</th>
                    {multiBatch && <th scope="col" className={th}>Dataset</th>}
                  </tr>
                </thead>
                <tbody>
                  {items.map((e) => (
                    <Row key={`${e.run_id}:${e.event_id}`} e={e} here={here} dataset={multiBatch ? nameOf(e.batch_id) : null} />
                  ))}
                </tbody>
              </table>
            </div>
            <Pager
              label="Event pages"
              page={filters.page}
              pageSize={EVENT_PAGE_SIZE}
              offset={offset}
              shown={items.length}
              total={total}
              pageHref={pageHref}
            />
          </>
        )}
      </div>
      <Definition text={s.count_definitions.events} />
      <p className="text-xs text-muted">
        Activity shows that an application was used. It is not proof that confidential data was submitted or that a policy was broken.
      </p>
    </div>
  );
}

const dash = <span className="text-muted">–</span>;

function Row({ e, here, dataset }: { e: ActivityEvent; here: string; dataset: string | null }) {
  return (
    <tr className="border-t border-line align-top">
      <td className={td}>{formatDateTime(e.occurred_at).replace(" UTC", "")}</td>
      <th scope="row" className={`${td} font-normal text-muted`}>
        {e.event_id}
        <EvidenceButton
          reference={{ kind: "activity_event", run: { batch_id: e.batch_id, run_id: e.run_id }, event_id: e.event_id }}
          label={`Activity event ${e.event_id}`}
        />
      </th>
      <td className={td}>
        {e.employee_id}
        {e.job_role && <span className="block text-xs text-muted">{e.job_role}</span>}
      </td>
      <td className={td}>{e.department}</td>
      <td className={td}>
        <Link
          href={applicationHref(e, here)}
          className={`underline decoration-line-strong underline-offset-4 hover:decoration-accent ${focusRing}`}
        >
          {e.application_name}
        </Link>
        <span className="block text-xs text-muted">{e.domain}</span>
      </td>
      <td className={td}>{e.event_type ? humanize(e.event_type) : dash}</td>
      <td className={td}>{e.usage_purpose ? humanize(e.usage_purpose) : dash}</td>
      <td className={td}>{e.data_sensitivity_tier ? humanize(e.data_sensitivity_tier) : dash}</td>
      <td className={td}>{aiLabel(e.ai_determination)}</td>
      <td className={td}>
        {e.context_number !== null ? (
          <Link
            href={contextHref({ run_id: e.run_id, context_number: e.context_number }, here)}
            className={`underline decoration-line-strong underline-offset-4 hover:decoration-accent ${focusRing}`}
          >
            #{e.context_number}
          </Link>
        ) : (
          <span className="text-xs text-muted">none</span>
        )}
      </td>
      {dataset !== null && <td className={`${td} text-muted`}>{dataset}</td>}
    </tr>
  );
}
