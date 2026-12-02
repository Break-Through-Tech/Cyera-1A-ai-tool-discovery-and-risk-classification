"use client";
import Link from "next/link";
import { useContexts } from "@/features/risk/api";
import { EMPTY_RISK_FILTERS, riskHref } from "@/features/risk/filters";
import { contextHref } from "@/features/risk/ContextList";
import TierChip from "@/features/inventory/TierChip";
import { scopeSearch, type Scope } from "@/lib/scope";
export default function AttentionFindings({ scope }: { scope: Scope }) {
  const query = useContexts(scope, { ...EMPTY_RISK_FILTERS, flagged: true });
  return (
    <section className="attention-table" aria-labelledby="attention-title">
      <header>
        <div>
          <h2 id="attention-title">Findings requiring attention</h2>
          <p>
            Flagged usage contexts, with the evidence behind each assessment.
          </p>
        </div>
        <Link href={riskHref(scope, { flagged: true })}>
          View all assessments →
        </Link>
      </header>
      {query.isPending ? (
        <p role="status" className="p-5 text-muted">
          Loading flagged contexts…
        </p>
      ) : query.isError ? (
        <p role="alert" className="p-5 text-muted">
          Findings couldn’t load.{" "}
          <button className="underline" onClick={() => void query.refetch()}>
            Try again
          </button>
        </p>
      ) : !query.data.items.length ? (
        <p className="p-5 text-muted">No flagged contexts in this selection.</p>
      ) : (
        <div className="overflow-x-auto">
          <table>
            <caption className="sr-only">
              Flagged contexts requiring attention
            </caption>
            <thead>
              <tr>
                <th>Application</th>
                <th>Department</th>
                <th>Context</th>
                <th>Risk tier</th>
                <th>Events</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {query.data.items.slice(0, 5).map((c) => (
                <tr key={`${c.run_id}:${c.context_number}`}>
                  <td>
                    <Link
                      href={contextHref(c, `/overview${scopeSearch(scope)}`)}
                    >
                      {c.application_name}
                    </Link>
                    <small>{c.domain}</small>
                  </td>
                  <td>{c.department}</td>
                  <td>{c.usage_purpose ?? "Unknown purpose"}</td>
                  <td>
                    <TierChip tier={c.tier} />
                  </td>
                  <td>{c.matching_events}</td>
                  <td>
                    <Link
                      href={contextHref(c, `/overview${scopeSearch(scope)}`)}
                      aria-label={`Investigate ${c.application_name} in ${c.department}`}
                    >
                      Investigate →
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
