"use client";

import Link from "next/link";
import BarList from "@/components/ui/BarList";
import Definition from "@/components/ui/Definition";
import { useBatchNames } from "@/features/scope/Coverage";
import { formatCount } from "@/lib/format/datetime";
import type { Overview, ToInventory, ToRisk } from "./api";

type Defs = Record<string, string>;

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";
const th = "px-4 py-2.5 font-normal";
const td = "px-4 py-2.5 tabular-nums";

/** Per department: all events, AI events and flagged usage contexts. */
export function Departments({
  data,
  defs,
  toInventory,
  toRisk,
}: {
  data: Overview;
  defs: Defs;
  toInventory: ToInventory;
  toRisk: ToRisk;
}) {
  return (
    <section aria-labelledby="departments-title" className="rounded-lg border border-line bg-surface px-5 py-4">
      <h2 id="departments-title" className="font-bold">Departments</h2>
      {data.departments.length === 0 ? (
        <p className="mt-2 text-sm text-muted">No matching activity.</p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[480px] whitespace-nowrap text-left text-sm">
            <caption className="sr-only">Activity and flagged usage contexts per department</caption>
            <thead className="text-xs text-muted">
              <tr>
                <th scope="col" className={`${th} pl-0`}>Department</th>
                <th scope="col" className={`${th} text-right`}>Events</th>
                <th scope="col" className={`${th} text-right`}>AI events</th>
                <th scope="col" className={`${th} text-right`}>Share AI</th>
                <th scope="col" className={`${th} pr-0 text-right`}>Flagged contexts</th>
              </tr>
            </thead>
            <tbody>
              {data.departments.map((d) => (
                <tr key={d.department} className="border-t border-line">
                  <th scope="row" className={`${th} pl-0`}>
                    <Link
                      href={toInventory({ departments: [d.department] })}
                      className={`underline decoration-line-strong underline-offset-4 hover:decoration-accent ${focusRing}`}
                    >
                      {d.department}
                    </Link>
                  </th>
                  <td className={`${td} text-right`}>{formatCount(d.events)}</td>
                  <td className={`${td} text-right`}>{formatCount(d.ai_positive_events)}</td>
                  <td className={`${td} text-right text-muted`}>
                    {d.events > 0 ? `${Math.round((d.ai_positive_events / d.events) * 100)}%` : "–"}
                  </td>
                  <td className={`${td} pr-0 text-right`}>
                    {d.flagged_contexts > 0 ? (
                      <Link
                        href={toRisk({ departments: [d.department], flagged: true })}
                        aria-label={`${d.flagged_contexts} flagged context${d.flagged_contexts === 1 ? "" : "s"} in ${d.department}`}
                        className={`underline decoration-line-strong underline-offset-4 hover:decoration-accent ${focusRing}`}
                      >
                        {formatCount(d.flagged_contexts)}
                      </Link>
                    ) : (
                      formatCount(d.flagged_contexts)
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Definition text={defs.departments} />
    </section>
  );
}

const CATEGORY_OUTCOMES: Record<string, string> = {
  unresolved: "Category unresolved",
  inapplicable: "Category not applicable",
};

/** AI events by category. An unresolved category is its own row. */
export function Categories({ data, defs, toInventory }: { data: Overview; defs: Defs; toInventory: ToInventory }) {
  const items = data.categories.map((c) => ({
    key: `${c.outcome}:${c.category ?? ""}`,
    label: c.category ?? CATEGORY_OUTCOMES[c.outcome] ?? c.outcome,
    value: c.ai_positive_events,
    barClass: c.outcome === "assigned" ? "bg-accent" : "bg-faint",
    href: toInventory({ aiDeterminations: ["ai"], categories: [c.category ?? c.outcome] }),
  }));
  const total = items.reduce((sum, i) => sum + i.value, 0);

  return (
    <section aria-labelledby="categories-title" className="rounded-lg border border-line bg-surface px-5 py-4">
      <h2 id="categories-title" className="font-bold">Categories</h2>
      <p className="mt-1 text-xs text-muted">{formatCount(total)} AI events by tool category.</p>
      {items.length === 0 ? (
        <p className="mt-2 text-sm text-muted">No AI activity in this selection.</p>
      ) : (
        <div className="mt-3">
          <BarList caption="AI events by category" items={items} unit="AI events" />
        </div>
      )}
      <Definition text={defs.categories} />
    </section>
  );
}

/** Per selected run. Observed tools are per dataset, so there is deliberately no total row. */
export function PerDataset({ data, defs }: { data: Overview; defs: Defs }) {
  const nameOf = useBatchNames();
  const attemptOf = new Map(
    data.scope.coverage.batches.map((b) => [b.batch_id, b.selected_run?.attempt_number]),
  );

  return (
    <section aria-labelledby="per-dataset-title" className="rounded-lg border border-line bg-surface px-5 py-4">
      <h2 id="per-dataset-title" className="font-bold">By dataset</h2>
      <p className="mt-1 text-xs text-muted">
        Observed tools are identified within each dataset, so they are never added across datasets.
      </p>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[640px] whitespace-nowrap text-left text-sm">
          <caption className="sr-only">Findings for each selected dataset and run</caption>
          <thead className="text-xs text-muted">
            <tr>
              <th scope="col" className={`${th} pl-0`}>Dataset</th>
              <th scope="col" className={`${th} text-right`}>Events</th>
              <th scope="col" className={`${th} text-right`}>AI events</th>
              <th scope="col" className={`${th} text-right`}>Known AI tools</th>
              <th scope="col" className={`${th} text-right`}>Observed AI tools</th>
              <th scope="col" className={`${th} pr-0 text-right`}>Flagged contexts</th>
            </tr>
          </thead>
          <tbody>
            {data.batches.map((b) => (
              <tr key={b.run_id} className="border-t border-line">
                <th scope="row" className={`${th} pl-0`}>
                  <Link
                    href={`/data/${encodeURIComponent(b.batch_id)}`}
                    className={`font-bold underline-offset-4 hover:underline ${focusRing}`}
                  >
                    {nameOf(b.batch_id)}
                  </Link>
                  {attemptOf.get(b.batch_id) !== undefined && (
                    <span className="ml-2 text-xs text-faint">attempt #{attemptOf.get(b.batch_id)}</span>
                  )}
                </th>
                <td className={`${td} text-right`}>{formatCount(b.events)}</td>
                <td className={`${td} text-right`}>{formatCount(b.ai_positive_events)}</td>
                <td className={`${td} text-right`}>{formatCount(b.known_ai_tools)}</td>
                <td className={`${td} text-right`}>{formatCount(b.observed_ai_tools)}</td>
                <td className={`${td} pr-0 text-right`}>{formatCount(b.flagged_contexts)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Definition text={defs.batches} />
    </section>
  );
}
