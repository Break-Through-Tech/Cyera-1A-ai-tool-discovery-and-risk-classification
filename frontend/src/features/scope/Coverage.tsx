"use client";

import Link from "next/link";
import { ApiError, type Schemas } from "@/lib/api/client";
import { formatCount, formatDateTime } from "@/lib/format/datetime";
import { useBatchOptions } from "./api";

// Shared coverage pieces for any scoped read (/overview, /applications,
// /contexts, /events). They show what the backend actually selected, never
// what we assume it selected.

type ScopeOut = Schemas["ScopeOut"];
type BatchCoverage = Schemas["BatchCoverageOut"];

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

export function useBatchNames() {
  const options = useBatchOptions();
  const names = new Map(
    options.data?.items.map((b) => [b.batch_id, b.original_filename]),
  );
  return (batchId: string) => names.get(batchId) ?? batchId;
}

/** Which run each dataset contributed, the time window, and the backend's warnings. */
export function CoverageSummary({ scope }: { scope: ScopeOut }) {
  const nameOf = useBatchNames();
  const { coverage, event_time } = scope;

  return (
    <section
      aria-label="Data used for these findings"
      className="coverage-summary rounded-lg border border-line px-5 py-4 text-sm"
    >
      <details className="coverage-details">
        <summary>
          Analysis coverage · {coverage.batches.length} dataset
          {coverage.batches.length === 1 ? "" : "s"} · {scope.selections.length}{" "}
          selected run{scope.selections.length === 1 ? "" : "s"}
        </summary>
        <h2 className="sr-only">Findings come from</h2>
        <ul className="mt-2 space-y-2">
          {coverage.batches.map((b) => (
            <BatchLine key={b.batch_id} batch={b} name={nameOf(b.batch_id)} />
          ))}
        </ul>

        <p className="mt-3 text-muted">
          {event_time.start || event_time.end ? (
            <>
              Events
              {event_time.start
                ? ` from ${formatDateTime(event_time.start)}`
                : ""}
              {event_time.end
                ? ` up to (not including) ${formatDateTime(event_time.end)}`
                : ""}
              .
            </>
          ) : (
            "All event dates."
          )}{" "}
          {event_time.observed.first && event_time.observed.last ? (
            <span className="text-faint">
              Matching activity runs from{" "}
              {formatDateTime(event_time.observed.first)} to{" "}
              {formatDateTime(event_time.observed.last)}.
            </span>
          ) : (
            <span className="text-faint">
              No matching activity in this window.
            </span>
          )}
        </p>
      </details>
      <CoverageWarnings warnings={coverage.warnings} nameOf={nameOf} />
    </section>
  );
}

function BatchLine({ batch, name }: { batch: BatchCoverage; name: string }) {
  const sel = batch.selected_run;
  const latest = batch.latest_attempt;
  const link = (
    <Link
      href={`/data/${encodeURIComponent(batch.batch_id)}`}
      className={`font-bold underline-offset-4 hover:underline ${focusRing}`}
    >
      {name}
    </Link>
  );

  if (!sel) {
    return (
      <li>
        {link}{" "}
        <span className="text-muted">
          · no successful analysis, so it adds no findings
        </span>
      </li>
    );
  }
  return (
    <li>
      {link}{" "}
      <span className="text-muted">
        · attempt #{sel.attempt_number}{" "}
        {batch.selected_by === "pinned" ? "(pinned)" : "(latest successful)"} ·{" "}
        {formatCount(batch.event_count)} events
      </span>
      {latest && latest.run_id !== sel.run_id && (
        <span className="block text-xs text-faint">
          Newest attempt is #{latest.attempt_number} ({latest.status}).
        </span>
      )}
    </li>
  );
}

function CoverageWarnings({
  warnings,
  nameOf,
}: {
  warnings: Schemas["CoverageWarningOut"][];
  nameOf: (batchId: string) => string;
}) {
  // no_batches is shown as its own empty state, not as a warning.
  const shown = warnings.filter((w) => w.code !== "no_batches");
  if (shown.length === 0) return null;
  return (
    <div className="mt-3 border-t border-line pt-3">
      <h3 className="text-xs text-muted">
        {shown.length === 1
          ? "1 note about this data"
          : `${shown.length} notes about this data`}
      </h3>
      <ul className="mt-2 space-y-1.5">
        {shown.map((w, i) => (
          <li key={`${w.code}-${w.batch_id}-${i}`} className="flex gap-2">
            <span aria-hidden="true" className="text-accent">
              !
            </span>
            <span>
              {w.batch_id && (
                <strong className="font-bold">{nameOf(w.batch_id)}: </strong>
              )}
              <span className="text-muted">{w.message}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Full-page states when the scope has nothing to show. Returns null when findings exist. */
export function CoverageEmptyState({ scope }: { scope: ScopeOut }) {
  const { state } = scope.coverage;
  if (state === "available") return null;

  const noBatches = state === "no_batches";
  return (
    <div className="rounded-lg border border-dashed border-line-strong px-5 py-10 text-center">
      <p className="font-bold">
        {noBatches
          ? "No datasets uploaded yet"
          : "No successful analysis in this selection"}
      </p>
      <p className="mt-1 text-sm text-muted">
        {noBatches
          ? "Upload an activity CSV on the Data page to see findings here."
          : "None of the selected datasets has an analysis that finished. Open a dataset to see what happened or reanalyze it."}
      </p>
      <Link
        href="/data"
        className={`mt-3 inline-block text-sm text-accent underline underline-offset-4 ${focusRing}`}
      >
        Go to Data
      </Link>
    </div>
  );
}

// Plain explanations for the scope errors the backend can return.
const SCOPE_PROBLEMS: Record<string, string> = {
  outside_selected_batches:
    "A pinned run belongs to a dataset that isn't selected.",
  multiple_runs_for_batch:
    "Two runs of the same dataset are pinned. Pin only one per dataset.",
  not_utc: "Dates must be in UTC.",
  not_after_start: "The end date must be after the start date.",
  not_found: "Something in the selection no longer exists.",
  not_succeeded: "A pinned run didn't succeed, so it has no findings.",
  literal_error: "A filter value in the link isn't one the backend accepts.",
  requires_one_run_id: "Pick exactly one analysis run for this view.",
};

/** Explains a 404/409/422 from a scoped read and offers a way out. */
export function ScopeError({
  error,
  resetHref,
}: {
  error: Error;
  resetHref: string;
}) {
  let title = "Findings couldn't load";
  let detail = error.message;

  if (error instanceof ApiError) {
    if (error.isUnavailable) {
      detail = "The analysis backend isn't reachable.";
    } else if (error.code === "batch_not_found") {
      title = "A selected dataset doesn't exist";
      detail = "The link may be old or the dataset ID may be wrong.";
    } else if (error.code === "run_not_found") {
      title = "A pinned run doesn't exist";
      detail = "The link may be old or the run ID may be wrong.";
    } else if (error.code === "run_not_succeeded") {
      title = "A pinned run has no findings";
      detail =
        "Only a successful analysis has findings. Unpin it or pick a successful attempt from the dataset's history.";
    } else if (error.code === "invalid_request") {
      title = "This selection isn't valid";
      const errors =
        (error.details as { errors?: { problem: string }[] } | undefined)
          ?.errors ?? [];
      const reasons = [
        ...new Set(errors.map((e) => SCOPE_PROBLEMS[e.problem] ?? e.problem)),
      ];
      detail = reasons.join(" ") || error.message;
    }
  }

  return (
    <div
      role="alert"
      className="rounded-lg border border-line-strong bg-surface px-5 py-4"
    >
      <p className="font-bold">{title}</p>
      <p className="mt-1 text-sm text-muted">{detail}</p>
      <Link
        href={resetHref}
        className={`mt-3 inline-block rounded-md border border-line-strong px-3 py-1.5 text-sm hover:bg-surface-raised ${focusRing}`}
      >
        Clear the selection
      </Link>
    </div>
  );
}
