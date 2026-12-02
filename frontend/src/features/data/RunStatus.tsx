import type { Batch, Run } from "./api";

// Analysis status shown as icon + text.
// Neutral colors only: red/amber/green are reserved for risk and approval data.
export function RunBadge({ run }: { run: Run | null }) {
  let icon = "–";
  let label = "Not analyzed";
  let tone = "text-muted";

  if (run?.status === "succeeded") {
    icon = "✓";
    label = "Analyzed";
    tone = "text-accent";
  } else if (run?.status === "running") {
    icon = "◌";
    label = "Analyzing";
  } else if (run?.status === "failed") {
    icon = "!";
    label = "Analysis failed";
    tone = "text-ink";
  } else if (run) {
    label = run.status; // unknown future status: show it as-is
  }

  return (
    <span className={`inline-flex items-center gap-1.5 ${tone}`}>
      <span
        aria-hidden="true"
        className="inline-flex size-4 items-center justify-center rounded-full border border-current text-[10px] font-bold leading-none"
      >
        {icon}
      </span>
      {label}
    </span>
  );
}

/** A Batch's latest attempt, noting when earlier successful results still exist. */
export default function RunStatus({ batch }: { batch: Batch }) {
  const run = batch.latest_run;
  const hasEarlierSuccess =
    batch.latest_successful_run_id !== null &&
    batch.latest_successful_run_id !== run?.run_id;

  return (
    <span className="inline-flex flex-col">
      <RunBadge run={run} />
      {run?.status === "failed" && hasEarlierSuccess && (
        <span className="text-xs text-faint">Earlier results still available</span>
      )}
    </span>
  );
}
