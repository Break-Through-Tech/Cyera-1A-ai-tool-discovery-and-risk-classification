"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useId, useState } from "react";
import {
  dayToEnd,
  dayToStart,
  endToDay,
  isEmptyScope,
  SCOPE_KEYS,
  scopeSearch,
  startToDay,
  type Scope,
} from "@/lib/scope";
import { formatCount } from "@/lib/format/datetime";
import { MAX_BATCH_OPTIONS, useBatchOptions, usePinnedRuns } from "./api";

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

/**
 * Lets the analyst choose which findings a page shows: datasets, pinned runs
 * and a UTC date range. Every change updates the URL, which is the single
 * source of truth (the page re-reads it and re-queries the backend).
 */
export default function ScopeBar({ scope }: { scope: Scope }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const options = useBatchOptions();
  const pins = usePinnedRuns(scope.runIds);

  // Keep the page's own filters (like an inventory search) but go back to the first page.
  const go = (next: Scope) => {
    const p = new URLSearchParams(scopeSearch(next));
    searchParams.forEach((value, key) => {
      if (!(SCOPE_KEYS as readonly string[]).includes(key) && key !== "page")
        p.append(key, value);
    });
    const s = p.toString();
    router.push(`${pathname}${s ? `?${s}` : ""}`, { scroll: false });
  };

  // Which dataset each pinned run belongs to (known once its run has loaded).
  const pinBatch = new Map(
    pins.flatMap((q, i) =>
      q.data ? [[scope.runIds[i], q.data.batch_id] as const] : [],
    ),
  );

  function setBatches(batchIds: string[]) {
    // A run pinned to a dataset outside the selection is a backend 422, so drop it.
    const runIds = batchIds.length
      ? scope.runIds.filter(
          (r) => !pinBatch.has(r) || batchIds.includes(pinBatch.get(r)!),
        )
      : scope.runIds;
    go({ ...scope, batchIds, runIds });
  }

  const batches = options.data?.items ?? [];
  const nameOf = (batchId: string) =>
    batches.find((b) => b.batch_id === batchId)?.original_filename ?? batchId;

  return (
    <section
      aria-label="Findings scope"
      className="scope-bar rounded-lg border border-line bg-surface px-5 py-4 text-sm"
    >
      <div className="flex flex-wrap items-start gap-x-8 gap-y-4">
        {/* Datasets */}
        <fieldset>
          <legend className="text-xs text-muted">Datasets</legend>
          {options.isPending ? (
            <p className="mt-1 text-muted">Loading…</p>
          ) : options.isError ? (
            <p className="mt-1 text-muted">Datasets couldn&apos;t load.</p>
          ) : batches.length === 0 ? (
            <p className="mt-1 text-muted">None uploaded yet.</p>
          ) : (
            <details className="mt-1">
              <summary className={`cursor-pointer ${focusRing}`}>
                {scope.batchIds.length === 0
                  ? scope.runIds.length > 0
                    ? // Backend rule: with pinned runs and no batch_ids, only the pinned runs' datasets are in scope.
                      "Only the pinned runs' datasets"
                    : `All datasets (${formatCount(options.data.total)})`
                  : scope.batchIds.length === 1
                    ? nameOf(scope.batchIds[0])
                    : `${scope.batchIds.length} datasets`}
              </summary>
              <ul className="mt-2 max-h-56 space-y-1 overflow-y-auto">
                {batches.map((b) => {
                  const checked = scope.batchIds.includes(b.batch_id);
                  return (
                    <li key={b.batch_id}>
                      <label className="flex cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setBatches(
                              checked
                                ? scope.batchIds.filter(
                                    (id) => id !== b.batch_id,
                                  )
                                : [...scope.batchIds, b.batch_id],
                            )
                          }
                          className="accent-accent-strong"
                        />
                        <span>{b.original_filename}</span>
                        <span className="text-faint">
                          {formatCount(b.event_count)} events
                          {b.latest_successful_run_id
                            ? ""
                            : " · no successful analysis"}
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
              {options.data.total > MAX_BATCH_OPTIONS && (
                <p className="mt-2 text-xs text-faint">
                  Showing the newest {MAX_BATCH_OPTIONS} of{" "}
                  {formatCount(options.data.total)}.
                </p>
              )}
              {scope.batchIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setBatches([])}
                  className={`mt-2 text-xs text-accent underline underline-offset-4 ${focusRing}`}
                >
                  Use all datasets
                </button>
              )}
            </details>
          )}
        </fieldset>

        {/* Date range */}
        <DateRange
          // Remount when the URL changes so the inputs show the applied values.
          key={`${scope.start}|${scope.end}`}
          start={scope.start}
          end={scope.end}
          onApply={(start, end) => go({ ...scope, start, end })}
        />

        {!isEmptyScope(scope) && (
          <button
            type="button"
            onClick={() =>
              go({ batchIds: [], runIds: [], start: null, end: null })
            }
            className={`self-end rounded-md border border-line-strong px-3 py-1.5 hover:bg-surface-raised ${focusRing}`}
          >
            Reset
          </button>
        )}
      </div>

      {/* Pinned runs */}
      <div className="mt-4">
        <p className="text-xs text-muted">Analysis runs</p>
        {scope.runIds.length === 0 ? (
          <p className="mt-1">
            Latest successful run of each dataset.{" "}
            <span className="text-faint">
              To use an earlier run, open it from a dataset&apos;s history.
            </span>
          </p>
        ) : (
          <ul className="mt-1 flex flex-wrap gap-2">
            {scope.runIds.map((runId, i) => {
              const run = pins[i]?.data;
              const label = run
                ? `${nameOf(run.batch_id)} · attempt #${run.attempt_number}`
                : pins[i]?.isError
                  ? `Unknown run ${runId}`
                  : "Loading…";
              return (
                <li
                  key={runId}
                  className="flex items-center gap-2 rounded-md border border-line-strong px-2 py-1"
                >
                  <span>Pinned: {label}</span>
                  <button
                    type="button"
                    aria-label={`Unpin ${label}`}
                    onClick={() =>
                      go({
                        ...scope,
                        runIds: scope.runIds.filter((r) => r !== runId),
                      })
                    }
                    className={`text-muted hover:text-ink ${focusRing}`}
                  >
                    ✕
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

function DateRange({
  start,
  end,
  onApply,
}: {
  start: string | null;
  end: string | null;
  onApply: (start: string | null, end: string | null) => void;
}) {
  const id = useId();
  const [from, setFrom] = useState(startToDay(start));
  const [to, setTo] = useState(endToDay(end));
  const invalid = from !== "" && to !== "" && from > to;
  const changed = from !== startToDay(start) || to !== endToDay(end);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!invalid)
          onApply(from ? dayToStart(from) : null, to ? dayToEnd(to) : null);
      }}
    >
      <fieldset>
        <legend className="text-xs text-muted">
          Event dates (UTC, inclusive)
        </legend>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <label htmlFor={`${id}-from`} className="sr-only">
            From
          </label>
          <input
            id={`${id}-from`}
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            aria-invalid={invalid}
            className={`rounded-md border border-line-strong bg-canvas px-2 py-1 scheme-dark focus:outline-2 focus:outline-offset-2 focus:outline-accent focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent`}
          />
          <span className="text-muted">to</span>
          <label htmlFor={`${id}-to`} className="sr-only">
            To
          </label>
          <input
            id={`${id}-to`}
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            aria-invalid={invalid}
            aria-describedby={invalid ? `${id}-err` : undefined}
            className={`rounded-md border border-line-strong bg-canvas px-2 py-1 scheme-dark focus:outline-2 focus:outline-offset-2 focus:outline-accent focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent`}
          />
          <button
            type="submit"
            disabled={invalid || !changed}
            className={`rounded-md border border-line-strong px-3 py-1 hover:bg-surface-raised disabled:opacity-40 ${focusRing}`}
          >
            Apply
          </button>
        </div>
        {invalid && (
          <p id={`${id}-err`} role="alert" className="mt-1 text-xs text-muted">
            The first date must be on or before the last date.
          </p>
        )}
      </fieldset>
    </form>
  );
}
