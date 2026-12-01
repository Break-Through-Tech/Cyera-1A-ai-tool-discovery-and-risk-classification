"use client";

import Link from "next/link";
import { ApiError } from "@/lib/api/client";
import {
  formatCount,
  formatDateTime,
  formatDuration,
} from "@/lib/format/datetime";
import { phaseLabel } from "@/lib/format/labels";
import { useBatch, useRun, useRunHistory, type Run } from "./api";
import { RunBadge } from "./RunStatus";

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

export default function BatchDetail({ batchId }: { batchId: string }) {
  const batch = useBatch(batchId);
  const latest = batch.data?.latest_run ?? null;
  const successId = batch.data?.latest_successful_run_id ?? null;
  // Only fetch the successful run separately when it isn't the latest attempt.
  const success = useRun(successId && successId !== latest?.run_id ? successId : null);
  const history = useRunHistory(batchId);

  const back = (
    <Link href="/data" className={`text-sm text-accent underline-offset-4 hover:underline ${focusRing}`}>
      ← All datasets
    </Link>
  );

  if (batch.isPending) {
    return <>{back}<p role="status" className="mt-6 text-sm text-muted">Loading dataset…</p></>;
  }

  if (batch.isError) {
    const notFound = batch.error instanceof ApiError && batch.error.status === 404;
    return (
      <>
        {back}
        <div role="alert" className="mt-6 rounded-lg border border-line bg-surface px-5 py-4">
          <p className="font-bold">{notFound ? "Dataset not found" : "Dataset couldn't load"}</p>
          <p className="mt-1 text-sm text-muted">
            {notFound
              ? "It may have been removed, or the link is wrong."
              : batch.error instanceof ApiError && batch.error.isUnavailable
                ? "The analysis backend isn't reachable."
                : batch.error.message}
          </p>
          {!notFound && (
            <button
              type="button"
              onClick={() => void batch.refetch()}
              className={`mt-3 rounded-md border border-line-strong px-3 py-1.5 text-sm hover:bg-surface-raised ${focusRing}`}
            >
              Try again
            </button>
          )}
        </div>
      </>
    );
  }

  const b = batch.data;
  const successRun: Run | null =
    successId === null ? null : successId === latest?.run_id ? latest : (success.data ?? null);

  return (
    <>
      {back}
      <h1 className="mt-3 text-2xl font-bold break-all">{b.original_filename}</h1>
      <p className="mt-2 text-sm text-muted">Uploaded {formatDateTime(b.uploaded_at)}</p>

      {/* Dataset facts: immutable once uploaded */}
      <dl className="mt-6 grid grid-cols-1 gap-4 rounded-lg border border-line bg-surface px-5 py-4 sm:grid-cols-3">
        <Fact label="Events">{formatCount(b.event_count)}</Fact>
        <Fact label="Activity period">
          {formatDateTime(b.activity_period.start)}
          <br />
          to {formatDateTime(b.activity_period.end)}
        </Fact>
        <Fact label="File fingerprint (SHA-256)">
          <span title={b.sha256} className="font-mono text-xs">{b.sha256.slice(0, 12)}…</span>
        </Fact>
      </dl>

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <RunCard title="Latest attempt" run={latest} empty="No analysis has been attempted." />
        <RunCard
          title="Latest successful analysis"
          run={successRun}
          loading={success.isPending && success.fetchStatus !== "idle"}
          empty={
            latest?.status === "failed"
              ? "No analysis of this dataset has succeeded yet."
              : "No successful analysis yet."
          }
          note={
            successRun && successRun.run_id !== latest?.run_id
              ? "Findings come from this run. The newer attempt didn't replace them."
              : undefined
          }
        />
      </div>

      <section aria-labelledby="history-title" className="mt-8">
        <h2 id="history-title" className="font-bold">Analysis history</h2>
        {history.isPending ? (
          <p role="status" className="mt-2 text-sm text-muted">Loading history…</p>
        ) : history.isError ? (
          <p role="alert" className="mt-2 text-sm text-muted">History couldn&apos;t load: {history.error.message}</p>
        ) : (
          <div className="mt-3 overflow-x-auto rounded-lg border border-line">
            <table className="w-full min-w-[560px] whitespace-nowrap text-left text-sm">
              <caption className="sr-only">Analysis attempts, newest first</caption>
              <thead className="bg-surface text-xs text-muted">
                <tr>
                  <th scope="col" className="px-4 py-3 font-normal">Attempt</th>
                  <th scope="col" className="px-4 py-3 font-normal">Status</th>
                  <th scope="col" className="px-4 py-3 font-normal">Started</th>
                  <th scope="col" className="px-4 py-3 font-normal">Duration</th>
                </tr>
              </thead>
              <tbody>
                {history.data.items.map((run) => (
                  <tr key={run.run_id} className="border-t border-line">
                    <td className="px-4 py-3">#{run.attempt_number}</td>
                    <td className="px-4 py-3"><RunBadge run={run} /></td>
                    <td className="px-4 py-3 text-muted">{formatDateTime(run.started_at)}</td>
                    <td className="px-4 py-3 text-muted tabular-nums">
                      {formatDuration(run.started_at, run.completed_at) ?? "–"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {history.data.total > history.data.items.length && (
              <p className="border-t border-line px-4 py-2 text-xs text-faint">
                Showing the latest {history.data.items.length} of {formatCount(history.data.total)} attempts.
              </p>
            )}
          </div>
        )}
      </section>
    </>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-1 text-sm">{children}</dd>
    </div>
  );
}

function RunCard({
  title,
  run,
  empty,
  note,
  loading = false,
}: {
  title: string;
  run: Run | null;
  empty: string;
  note?: string;
  loading?: boolean;
}) {
  return (
    <section className="rounded-lg border border-line bg-surface px-5 py-4">
      <h2 className="text-xs text-muted">{title}</h2>
      {loading ? (
        <p role="status" className="mt-2 text-sm text-muted">Loading…</p>
      ) : !run ? (
        <p className="mt-2 text-sm text-muted">{empty}</p>
      ) : (
        <>
          <p className="mt-2 flex items-center gap-3 text-sm">
            <RunBadge run={run} />
            <span className="text-faint">Attempt #{run.attempt_number}</span>
          </p>
          <dl className="mt-3 space-y-1 text-sm">
            <Row label="Started">{formatDateTime(run.started_at)}</Row>
            <Row label="Finished">{run.completed_at ? formatDateTime(run.completed_at) : "Still running"}</Row>
            {formatDuration(run.started_at, run.completed_at) && (
              <Row label="Took">{formatDuration(run.started_at, run.completed_at)}</Row>
            )}
          </dl>
          {run.failure && (
            <div className="mt-3 rounded-md border border-line-strong px-3 py-2 text-sm">
              <p className="font-bold">
                Failed{run.failure.phase ? ` during ${phaseLabel(run.failure.phase)}` : ""}
              </p>
              <p className="mt-1 text-muted">{run.failure.summary}</p>
            </div>
          )}
          {note && <p className="mt-3 text-xs text-faint">{note}</p>}
          {Object.keys(run.versions).length > 0 && (
            <details className="mt-3 text-xs text-muted">
              <summary className={`cursor-pointer text-accent ${focusRing}`}>Versions</summary>
              <dl className="mt-2 space-y-0.5">
                {Object.entries(run.versions).map(([k, v]) => (
                  <Row key={k} label={k}><code>{v}</code></Row>
                ))}
                {run.code_commit && <Row label="code commit"><code>{run.code_commit.slice(0, 10)}</code></Row>}
              </dl>
            </details>
          )}
        </>
      )}
    </section>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap gap-x-2">
      <dt className="text-muted">{label}:</dt>
      <dd className="break-all">{children}</dd>
    </div>
  );
}
