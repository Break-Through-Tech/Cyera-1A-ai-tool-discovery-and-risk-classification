"use client";

import Link from "next/link";
import { EvidenceButton } from "@/features/evidence/EvidencePanel";
import { useBatchNames } from "@/features/scope/Coverage";
import { formatDateTime } from "@/lib/format/datetime";
import { useRun } from "./api";

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

/** "Results from <dataset> · attempt #N · finished …" for a run-pinned page, with the run's provenance. */
export default function RunLine({ runId, batchId }: { runId: string; batchId: string }) {
  const run = useRun(runId);
  const nameOf = useBatchNames();
  return (
    <p className="mt-2 text-sm">
      <span className="text-muted">Results from </span>
      <Link href={`/data/${encodeURIComponent(batchId)}`} className={`font-bold underline-offset-4 hover:underline ${focusRing}`}>
        {nameOf(batchId)}
      </Link>
      {run.data && (
        <span className="text-muted">
          {" "}· attempt #{run.data.attempt_number}
          {run.data.completed_at && <> · finished {formatDateTime(run.data.completed_at)}</>}
        </span>
      )}
      <EvidenceButton
        reference={{ kind: "analysis_run", run: { batch_id: batchId, run_id: runId } }}
        label={`Analysis run${run.data ? ` attempt #${run.data.attempt_number}` : ""}`}
        text="Run details"
      />
    </p>
  );
}
