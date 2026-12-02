"use client";

import Link from "next/link";
import { formatCount, formatDateTime, formatDuration } from "@/lib/format/datetime";
import { HISTORY_PAGE_SIZE, useRunHistory } from "./api";
import { RunBadge } from "./RunStatus";

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

/** Findings pinned to one run. Run links stay valid after newer attempts. */
export function findingsHref(runId: string) {
  return `/overview?run_ids=${encodeURIComponent(runId)}`;
}

export default function RunHistory({
  batchId,
  page,
  latestSuccessfulRunId,
}: {
  batchId: string;
  page: number;
  latestSuccessfulRunId: string | null;
}) {
  const offset = (page - 1) * HISTORY_PAGE_SIZE;
  const history = useRunHistory(batchId, offset);
  const pageHref = (n: number) =>
    `/data/${encodeURIComponent(batchId)}${n === 1 ? "" : `?history=${n}`}`;

  return (
    <section aria-labelledby="history-title" className="mt-8">
      <h2 id="history-title" className="font-bold">Analysis history</h2>
      <p className="mt-1 text-sm text-muted">
        Findings use the current attempt unless you open an earlier one.
      </p>

      {history.isPending ? (
        <p role="status" className="mt-2 text-sm text-muted">Loading history…</p>
      ) : history.isError ? (
        <p role="alert" className="mt-2 text-sm text-muted">
          History couldn&apos;t load: {history.error.message}
        </p>
      ) : history.data.items.length === 0 ? (
        <p className="mt-2 text-sm text-muted">
          {history.data.total === 0 ? (
            "No analysis has been attempted yet."
          ) : (
            <>
              This page is past the end of the history.{" "}
              <Link href={pageHref(1)} className="text-accent underline underline-offset-4">
                Go to the newest attempts
              </Link>
            </>
          )}
        </p>
      ) : (
        <>
          <div className="mt-3 overflow-x-auto rounded-lg border border-line">
            <table className="w-full min-w-[640px] whitespace-nowrap text-left text-sm">
              <caption className="sr-only">Analysis attempts, newest first</caption>
              <thead className="bg-surface text-xs text-muted">
                <tr>
                  <th scope="col" className="px-4 py-3 font-normal">Attempt</th>
                  <th scope="col" className="px-4 py-3 font-normal">Status</th>
                  <th scope="col" className="px-4 py-3 font-normal">Started</th>
                  <th scope="col" className="px-4 py-3 font-normal">Duration</th>
                  <th scope="col" className="px-4 py-3 font-normal">Findings</th>
                </tr>
              </thead>
              <tbody className={history.isPlaceholderData ? "opacity-60" : undefined}>
                {history.data.items.map((run) => {
                  const current = run.run_id === latestSuccessfulRunId;
                  return (
                    <tr key={run.run_id} className="border-t border-line">
                      <td className="px-4 py-3">
                        #{run.attempt_number}
                        {current && (
                          <span className="ml-2 rounded border border-line-strong px-1.5 py-0.5 text-xs text-muted">
                            Current
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3"><RunBadge run={run} /></td>
                      <td className="px-4 py-3 text-muted">{formatDateTime(run.started_at)}</td>
                      <td className="px-4 py-3 text-muted tabular-nums">
                        {formatDuration(run.started_at, run.completed_at) ?? "–"}
                      </td>
                      <td className="px-4 py-3">
                        {run.status === "succeeded" ? (
                          <Link
                            href={findingsHref(run.run_id)}
                            className={`text-accent underline-offset-4 hover:underline ${focusRing}`}
                          >
                            View findings
                            <span className="sr-only"> from attempt {run.attempt_number}</span>
                          </Link>
                        ) : (
                          <span className="text-faint">No findings</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <HistoryPager
            page={page}
            total={history.data.total}
            shown={history.data.items.length}
            offset={offset}
            pageHref={pageHref}
          />
        </>
      )}
    </section>
  );
}

function HistoryPager({
  page,
  total,
  shown,
  offset,
  pageHref,
}: {
  page: number;
  total: number;
  shown: number;
  offset: number;
  pageHref: (n: number) => string;
}) {
  const lastPage = Math.max(1, Math.ceil(total / HISTORY_PAGE_SIZE));
  const style = "rounded-md border border-line-strong px-3 py-1.5";
  return (
    <nav aria-label="History pages" className="mt-3 flex items-center justify-between text-sm text-muted">
      <p>
        Attempts {formatCount(offset + 1)}–{formatCount(offset + shown)} of {formatCount(total)}
      </p>
      {lastPage > 1 && (
        <div className="flex gap-2">
          {page > 1 ? (
            <Link href={pageHref(page - 1)} className={`${style} text-ink hover:bg-surface-raised ${focusRing}`}>Newer</Link>
          ) : (
            <span aria-disabled="true" className={`${style} opacity-40`}>Newer</span>
          )}
          {page < lastPage ? (
            <Link href={pageHref(page + 1)} className={`${style} text-ink hover:bg-surface-raised ${focusRing}`}>Older</Link>
          ) : (
            <span aria-disabled="true" className={`${style} opacity-40`}>Older</span>
          )}
        </div>
      )}
    </nav>
  );
}
