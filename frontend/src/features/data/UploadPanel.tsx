"use client";

import Link from "next/link";
import Icon from "@/components/ui/Icon";
import { useId, useRef, useState } from "react";
import { ApiError } from "@/lib/api/client";
import { formatCount } from "@/lib/format/datetime";
import { phaseLabel } from "@/lib/format/labels";
import { useUploadBatch, type UploadResult } from "./api";

const REQUIRED_COLUMNS = [
  "event_id",
  "timestamp",
  "employee_id",
  "department",
  "application_name",
  "domain",
];
const OPTIONAL_COLUMNS = [
  "job_role",
  "event_type",
  "usage_purpose",
  "data_sensitivity_tier",
];

// Backend problem codes (backend/app/ingestion/activity.py) in plain words.
const PROBLEMS: Record<string, string> = {
  empty_upload: "The file is empty.",
  not_utf8: "The file isn't UTF-8 text. Re-save it as CSV (UTF-8).",
  malformed_csv: "The file isn't valid CSV.",
  no_events: "The file has a header but no event rows.",
  missing_column: "Required column is missing.",
  unknown_column: "Column isn't recognized. Remove it or check its spelling.",
  duplicate_column: "Column appears more than once.",
  wrong_field_count: "Row has a different number of fields than the header.",
  missing_value: "Required value is empty.",
  invalid_timestamp:
    "Timestamp must be UTC with seconds, like 2026-11-01T12:00:00Z.",
  duplicate_event_id: "event_id is used more than once.",
};

type UploadError = {
  line: number | null;
  field: string | null;
  problem: string;
};

function uploadErrors(error: ApiError): UploadError[] {
  const errors = (error.details as { errors?: unknown } | undefined)?.errors;
  return Array.isArray(errors) ? (errors as UploadError[]) : [];
}

const MAX_ERRORS_SHOWN = 20;

export default function UploadPanel() {
  const inputId = useId();
  const helpId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const upload = useUploadBatch();
  const [dragging, setDragging] = useState(false);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!file || upload.isPending) return; // no double submission
    upload.mutate(file);
  }

  return (
    <section
      aria-labelledby={`${inputId}-title`}
      className="upload-panel rounded-lg border border-line bg-surface px-5 py-5"
    >
      <h2 id={`${inputId}-title`} className="font-bold">
        Upload activity CSV
      </h2>

      <form onSubmit={submit}>
        <div
          className={`upload-dropzone ${dragging ? "drag-active" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            if (!upload.isPending) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            if (upload.isPending) return;
            setFile(e.dataTransfer.files[0] ?? null);
            upload.reset();
            if (inputRef.current) inputRef.current.value = "";
          }}
        >
          <Icon name="upload" />
          <h3>{file ? file.name : "Drop your activity CSV here"}</h3>
          <p>
            {file
              ? `${(file.size / 1024).toFixed(1)} KB · Ready to validate and analyze`
              : "Bring your enterprise activity into one clear view."}
          </p>
          <input
            ref={inputRef}
            id={inputId}
            type="file"
            accept=".csv,text/csv"
            aria-describedby={helpId}
            aria-label="CSV file"
            disabled={upload.isPending}
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              upload.reset();
            }}
            className="upload-file-input"
          />
          <label htmlFor={inputId} className="upload-file-label">
            {file ? "Choose another file" : "Browse files"}
          </label>
        </div>
        <div className="upload-actions">
          <p>
            CSV format · Validated before analysis · Original events preserved
          </p>
          <button
            type="submit"
            disabled={!file || upload.isPending}
            className="ui-button primary"
          >
            <Icon name="data" />
            {upload.isPending ? "Uploading…" : "Upload and analyze"}
          </button>
        </div>
      </form>

      <details id={helpId} className="mt-3 text-sm text-muted">
        <summary className="cursor-pointer text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
          What should the CSV contain?
        </summary>
        <div className="mt-2 space-y-1">
          <p>
            Required columns:{" "}
            {REQUIRED_COLUMNS.map((c, i) => (
              <span key={c}>
                {i > 0 && ", "}
                <code className="text-ink">{c}</code>
              </span>
            ))}
          </p>
          <p>
            Optional:{" "}
            {OPTIONAL_COLUMNS.map((c, i) => (
              <span key={c}>
                {i > 0 && ", "}
                <code className="text-ink">{c}</code>
              </span>
            ))}
          </p>
          <p>
            Timestamps are UTC with seconds, e.g.{" "}
            <code className="text-ink">2026-11-01T12:00:00Z</code>. Other
            columns aren&apos;t allowed.
          </p>
        </div>
      </details>

      <div aria-live="polite" className="empty:hidden mt-4">
        {upload.isPending && <Pending fileName={file?.name ?? "file"} />}
        {upload.isSuccess && <Success result={upload.data} />}
        {upload.isError && (
          <Failure
            error={upload.error}
            onDismiss={() => {
              upload.reset();
              if (inputRef.current) inputRef.current.focus();
            }}
          />
        )}
      </div>
    </section>
  );
}

function Pending({ fileName }: { fileName: string }) {
  return (
    <div role="status" className="rounded-md border border-line px-4 py-3">
      <p className="text-sm font-bold">Uploading and analyzing {fileName}…</p>
      <p className="mt-1 text-sm text-muted">
        This can take a few minutes. Keep this tab open.
      </p>
      {/* Indeterminate: the backend reports no progress, so no percentage. */}
      <div className="mt-3 h-1 overflow-hidden rounded-full bg-surface-raised">
        <div className="h-full w-1/3 animate-[upload-slide_1.4s_ease-in-out_infinite] rounded-full motion-reduce:animate-none bg-accent" />
      </div>
    </div>
  );
}

function Success({ result }: { result: UploadResult }) {
  const { batch, duplicate } = result;
  const run = batch.latest_run;
  const href = `/data/${encodeURIComponent(batch.batch_id)}`;

  let title: string;
  let body: React.ReactNode = null;

  if (duplicate) {
    title = "This file was already uploaded";
    body = (
      <>
        No new dataset was created. It matches{" "}
        <strong className="text-ink">{batch.original_filename}</strong>, which
        is already in the list.
      </>
    );
  } else if (run?.status === "succeeded") {
    title = "Upload complete and analyzed";
    body = (
      <>
        {formatCount(batch.event_count)} events from{" "}
        <strong className="text-ink">{batch.original_filename}</strong>.
      </>
    );
  } else if (run?.status === "failed") {
    // HTTP success is not analysis success.
    title = "Upload saved, but analysis failed";
    body = (
      <>
        The dataset was stored ({formatCount(batch.event_count)} events), but
        its analysis didn&apos;t finish
        {run.failure?.phase ? (
          <>
            {" "}
            during{" "}
            <strong className="text-ink">
              {phaseLabel(run.failure.phase)}
            </strong>
          </>
        ) : null}
        .
        {run.failure?.summary ? (
          <span className="mt-1 block">{run.failure.summary}</span>
        ) : null}
      </>
    );
  } else {
    title = "Upload saved";
    body = <>Analysis status: {run?.status ?? "not started"}.</>;
  }

  return (
    <div
      role="status"
      className="rounded-md border border-line-strong px-4 py-3"
    >
      <p className="text-sm font-bold">{title}</p>
      {body && <p className="mt-1 text-sm text-muted">{body}</p>}
      <Link
        href={href}
        className="mt-2 inline-block text-sm text-accent underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        View dataset
      </Link>
    </div>
  );
}

function Failure({
  error,
  onDismiss,
}: {
  error: Error;
  onDismiss: () => void;
}) {
  if (error instanceof ApiError && error.code === "invalid_upload") {
    const errors = uploadErrors(error);
    return (
      <div
        role="alert"
        className="rounded-md border border-line-strong px-4 py-3"
      >
        <p className="text-sm font-bold">
          The file was rejected. No dataset was created.
        </p>
        <p className="mt-1 text-sm text-muted">
          Fix these problems and upload again:
        </p>
        <ul className="mt-2 space-y-1 text-sm">
          {errors.slice(0, MAX_ERRORS_SHOWN).map((e, i) => (
            <li key={i} className="flex flex-wrap gap-x-2">
              <span className="text-faint">
                {e.line !== null ? `Line ${e.line}` : "File"}
              </span>
              {e.field && <code className="text-ink">{e.field}</code>}
              <span className="text-muted">
                {PROBLEMS[e.problem] ?? e.problem}
              </span>
            </li>
          ))}
        </ul>
        {errors.length > MAX_ERRORS_SHOWN && (
          <p className="mt-2 text-sm text-faint">
            …and {formatCount(errors.length - MAX_ERRORS_SHOWN)} more.
          </p>
        )}
      </div>
    );
  }

  // Connection lost: the server may still have stored and analyzed the file.
  if (error instanceof ApiError && error.isUnavailable) {
    return (
      <div
        role="alert"
        className="rounded-md border border-line-strong px-4 py-3"
      >
        <p className="text-sm font-bold">
          The connection dropped before a result came back
        </p>
        <p className="mt-1 text-sm text-muted">
          The upload may still have been processed. Check the list below before
          uploading again. Uploading the same file again won&apos;t create a
          duplicate.
        </p>
        <button
          type="button"
          onClick={onDismiss}
          className="mt-2 text-sm text-accent underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          Dismiss
        </button>
      </div>
    );
  }

  return (
    <div
      role="alert"
      className="rounded-md border border-line-strong px-4 py-3"
    >
      <p className="text-sm font-bold">The upload didn&apos;t go through</p>
      <p className="mt-1 text-sm text-muted">{error.message}</p>
    </div>
  );
}
