"use client";

import { ApiError } from "@/lib/api/client";
import { phaseLabel } from "@/lib/format/labels";
import { useReanalyze, type Batch } from "./api";

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

// Runs the analysis again on the same dataset (POST /batches/{id}/runs).
export default function ReanalyzePanel({ batch }: { batch: Batch }) {
  const reanalyze = useReanalyze(batch.batch_id);
  const alreadyRunning = batch.latest_run?.status === "running";
  const disabled = reanalyze.isPending || alreadyRunning;

  return (
    <section
      aria-labelledby="reanalyze-title"
      className="rounded-lg border border-line bg-surface px-5 py-4"
    >
      <h2 id="reanalyze-title" className="font-bold">
        Run the analysis again
      </h2>
      <p className="mt-1 text-sm text-muted">
        This analyzes the same file again as a new attempt. Earlier attempts and
        their results are kept. It can take a few minutes.
      </p>

      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          if (!disabled) reanalyze.mutate(); // no double submission
        }}
        className={`mt-3 rounded-md bg-accent-strong text-white px-4 py-2 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`}
      >
        {reanalyze.isPending ? "Analyzing…" : "Reanalyze"}
      </button>
      {alreadyRunning && !reanalyze.isPending && (
        <p className="mt-2 text-sm text-muted">
          An analysis of this dataset is already running.
        </p>
      )}

      <div aria-live="polite" className="mt-3 empty:hidden">
        {reanalyze.isPending && (
          <p role="status" className="text-sm text-muted">
            Analyzing again… Keep this tab open.
          </p>
        )}
        {reanalyze.isSuccess && <Outcome run={reanalyze.data} />}
        {reanalyze.isError && <Problem error={reanalyze.error} />}
      </div>
    </section>
  );
}

function Outcome({ run }: { run: NonNullable<Batch["latest_run"]> }) {
  if (run.status === "succeeded") {
    return (
      <p role="status" className="text-sm">
        <strong>Attempt #{run.attempt_number} succeeded.</strong>{" "}
        <span className="text-muted">
          Findings now use this attempt by default.
        </span>
      </p>
    );
  }
  if (run.status === "failed") {
    return (
      <div role="status" className="text-sm">
        <p>
          <strong>
            Attempt #{run.attempt_number} failed
            {run.failure?.phase
              ? ` during ${phaseLabel(run.failure.phase)}`
              : ""}
            .
          </strong>{" "}
          <span className="text-muted">
            Findings keep using the latest successful attempt.
          </span>
        </p>
        {run.failure?.summary && (
          <p className="mt-1 text-muted">{run.failure.summary}</p>
        )}
      </div>
    );
  }
  return (
    <p role="status" className="text-sm text-muted">
      Attempt #{run.attempt_number} is {run.status}.
    </p>
  );
}

function Problem({ error }: { error: Error }) {
  let title = "The analysis didn't start";
  let body = error.message;

  if (error instanceof ApiError && error.code === "run_in_progress") {
    title = "An analysis is already running";
    body =
      "Only one analysis of a dataset can run at a time. Wait for it to finish. The history below updates when you come back to this page.";
  } else if (error instanceof ApiError && error.isUnavailable) {
    // We can't tell whether the server started or finished the run.
    title = "The connection dropped before a result came back";
    body =
      "The analysis may still have run. The history below has been refreshed. Check it before you reanalyze again.";
  }

  return (
    <div role="alert" className="text-sm">
      <p className="font-bold">{title}</p>
      <p className="mt-1 text-muted">{body}</p>
    </div>
  );
}
