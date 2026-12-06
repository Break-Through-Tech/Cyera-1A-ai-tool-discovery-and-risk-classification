"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { ApiError } from "@/lib/api/client";
import { formatDateTime } from "@/lib/format/datetime";
import { humanize } from "@/lib/format/labels";
import {
  useEvidence,
  type EvidenceReference,
  type ResolvedEvidence,
} from "./api";

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

// ---------- Opening the panel from anywhere ----------

type Open = (reference: EvidenceReference, label: string) => void;
const EvidenceContext = createContext<Open | null>(null);

/** One evidence panel for the whole app. Pages open it with useOpenEvidence(). */
export function EvidenceProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState<{
    reference: EvidenceReference;
    label: string;
  } | null>(null);
  const returnFocus = useRef<HTMLElement | null>(null);

  const openEvidence = useCallback<Open>((reference, label) => {
    returnFocus.current = document.activeElement as HTMLElement | null;
    setOpen({ reference, label });
  }, []);

  const close = useCallback(() => {
    setOpen(null);
    // Return path: put focus back on the button that opened the panel.
    requestAnimationFrame(() => returnFocus.current?.focus());
  }, []);

  return (
    <EvidenceContext.Provider value={openEvidence}>
      {children}
      {open && (
        <EvidenceDialog
          reference={open.reference}
          label={open.label}
          onClose={close}
        />
      )}
    </EvidenceContext.Provider>
  );
}

export function useOpenEvidence(): Open {
  const open = useContext(EvidenceContext);
  if (!open) throw new Error("useOpenEvidence needs an EvidenceProvider");
  return open;
}

/** A small button that opens one evidence reference. `label` names what it opens. */
export function EvidenceButton({
  reference,
  label,
  text = "Evidence",
}: {
  reference: EvidenceReference;
  label: string;
  text?: string;
}) {
  const open = useOpenEvidence();
  return (
    <button
      type="button"
      onClick={() => open(reference, label)}
      aria-label={`${text}: ${label}`}
      aria-haspopup="dialog"
      className={`evidence-button ml-2 inline-flex items-center rounded-sm border border-line-strong px-1.5 py-0.5 text-xs text-muted hover:text-ink hover:bg-surface-raised ${focusRing}`}
    >
      {text}
    </button>
  );
}

// ---------- The panel ----------

function EvidenceDialog({
  reference,
  label,
  onClose,
}: {
  reference: EvidenceReference;
  label: string;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const evidence = useEvidence(reference);

  // A modal <dialog> keeps keyboard focus inside and closes on Escape.
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby="evidence-title"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current?.close()} // click on the backdrop
      className="evidence-drawer m-0 ml-auto h-dvh max-h-dvh w-full max-w-xl border-l border-line-strong bg-surface p-0 text-ink backdrop:bg-black/50"
    >
      <div className="flex h-full flex-col">
        <header className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <p className="text-xs text-muted">Evidence</p>
            <h2 id="evidence-title" className="mt-0.5 font-bold break-words">
              {label}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => ref.current?.close()}
            autoFocus
            className={`shrink-0 rounded-md border border-line-strong px-2.5 py-1 text-sm hover:bg-surface-raised ${focusRing}`}
          >
            Close
          </button>
        </header>
        <div
          className="min-h-0 flex-1 overflow-y-auto px-5 py-4 text-sm"
          aria-busy={evidence.isFetching}
        >
          {evidence.isPending ? (
            <p role="status" className="text-muted">
              Opening evidence…
            </p>
          ) : evidence.isError ? (
            <EvidenceError
              error={evidence.error}
              onRetry={() => void evidence.refetch()}
            />
          ) : (
            <EvidenceBody e={evidence.data} />
          )}
        </div>
      </div>
    </dialog>
  );
}

// What each role means, so a vendor claim is never read as a fact.
const ROLES: Record<string, { label: string; note: string }> = {
  observed_activity: {
    label: "Observed activity",
    note: "A row from the uploaded activity file, as supplied.",
  },
  analysis_result: {
    label: "Analysis result",
    note: "Something the analysis concluded and stored.",
  },
  analysis_provenance: {
    label: "Analysis provenance",
    note: "Facts about how and when the analysis ran.",
  },
  model_output: {
    label: "Model output",
    note: "Produced by a machine learning model. It can be wrong.",
  },
  synthetic_policy: {
    label: "Synthetic policy",
    note: "Demo policy data made for this scenario, not real organization policy.",
  },
  vendor_claim: {
    label: "Vendor claim",
    note: "What the vendor says about itself. Not verified.",
  },
  supplied_functionality: {
    label: "Supplied description",
    note: "Functionality text supplied in the tool metadata snapshot.",
  },
  supplied_usage_context: {
    label: "Supplied usage context",
    note: "Usage purpose or context text supplied in uploaded activity events.",
  },
  governance_guidance: {
    label: "Governance guidance",
    note: "A passage from governance guidance.",
  },
};

function EvidenceBody({ e }: { e: ResolvedEvidence }) {
  const role = ROLES[e.role] ?? { label: humanize(e.role), note: "" };
  const truncatedFields = new Map(e.truncations.map((t) => [t.field, t]));
  const dates = Object.entries(e.dates).filter(([, v]) => v);

  return (
    <div className="space-y-5">
      <section aria-label="Source role">
        <p>
          <span className="rounded-sm border border-line-strong px-1.5 py-0.5 text-xs font-bold">
            {role.label}
          </span>
        </p>
        {role.note && <p className="mt-1.5 text-muted">{role.note}</p>}
      </section>

      <section aria-labelledby="ev-applies">
        <h3 id="ev-applies" className="text-xs text-muted">
          What this shows, and what it doesn&apos;t
        </h3>
        <p className="mt-1 leading-relaxed">{e.applicability.statement}</p>
        <p className="mt-1 text-xs text-faint">
          Applies to {humanize(e.applicability.subject_type)}{" "}
          {e.applicability.subject_id}
        </p>
      </section>

      <section aria-labelledby="ev-source">
        <h3 id="ev-source" className="text-xs text-muted">
          Source
        </h3>
        <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          <dt className="text-muted">Type</dt>
          <dd>{humanize(e.source.type)}</dd>
          <dt className="text-muted">ID</dt>
          <dd className="break-all">{e.source.id}</dd>
          {/* Source URLs can come from uploaded data, so only web links become clickable. */}
          {e.source.url && /^https?:\/\//i.test(e.source.url) && (
            <>
              <dt className="text-muted">Link</dt>
              <dd className="break-all">
                <a
                  href={e.source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`text-accent underline underline-offset-4 ${focusRing}`}
                >
                  {e.source.url}
                </a>
                <span className="block text-xs text-faint">
                  Opens the live site, which may have changed since it was
                  captured.
                </span>
              </dd>
            </>
          )}
          {e.source.version && (
            <>
              <dt className="text-muted">Version</dt>
              <dd className="break-all text-xs">{e.source.version}</dd>
            </>
          )}
          {dates.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-muted first-letter:uppercase">
                {humanize(k).replace(/ at$/, "")}
              </dt>
              <dd>{formatDateTime(v!)}</dd>
            </div>
          ))}
        </dl>
      </section>

      {e.truncated && (
        <p
          role="note"
          className="rounded-md border border-dashed border-line-strong px-3 py-2 text-muted"
        >
          Shortened by the backend:{" "}
          {e.truncations
            .map(
              (t) =>
                `${humanize(t.field)} shows ${t.returned.toLocaleString()} of ${t.total.toLocaleString()} ${t.unit}`,
            )
            .join("; ")}
          .
        </p>
      )}

      <section aria-labelledby="ev-record">
        <h3 id="ev-record" className="text-xs text-muted">
          Stored record
        </h3>
        <div className="mt-1">
          <Value value={e.record} truncated={truncatedFields} />
        </div>
      </section>

      {Object.keys(e.versions).length > 0 && (
        <details>
          <summary
            className={`cursor-pointer text-xs text-accent ${focusRing}`}
          >
            Versions used
          </summary>
          <dl className="mt-1 space-y-1 text-xs">
            {Object.entries(e.versions).map(([k, v]) => (
              <div key={k}>
                <dt className="text-muted first-letter:uppercase">
                  {humanize(k)}
                </dt>
                <dd className="break-all">{v}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </div>
  );
}

type Json = string | number | boolean | null | Json[] | { [k: string]: Json };
type Trunc = ResolvedEvidence["truncations"][number];

/** Renders any stored JSON as plain text. Nothing is ever rendered as HTML. */
function Value({
  value,
  truncated,
  field,
}: {
  value: unknown;
  truncated?: Map<string, Trunc>;
  field?: string;
}) {
  const v = value as Json;
  if (v === null || v === "") return <span className="text-faint">none</span>;
  if (typeof v === "boolean") return <span>{v ? "yes" : "no"}</span>;
  if (typeof v === "number") return <span className="tabular-nums">{v}</span>;
  if (typeof v === "string") {
    const t = field ? truncated?.get(field) : undefined;
    if (v.length > 200 || v.includes("\n")) {
      return (
        <div>
          <div className="max-h-64 overflow-y-auto whitespace-pre-wrap break-words rounded-md border border-line bg-canvas px-3 py-2 text-xs leading-relaxed">
            {v}
            {t && <span className="text-faint"> … (shortened)</span>}
          </div>
        </div>
      );
    }
    return (
      <span className="break-words">
        {v}
        {t && <span className="text-faint"> … (shortened)</span>}
      </span>
    );
  }
  if (Array.isArray(v)) {
    if (v.length === 0) return <span className="text-faint">none</span>;
    const simple = v.every((x) => typeof x !== "object" || x === null);
    if (simple && v.join(", ").length < 120)
      return <span className="break-words">{v.join(", ")}</span>;
    return (
      <ul className="list-disc space-y-0.5 pl-5">
        {v.map((x, i) => (
          <li key={i}>
            <Value value={x} />
          </li>
        ))}
      </ul>
    );
  }
  if (Object.keys(v).length === 0)
    return <span className="text-faint">none</span>;
  return (
    <dl className="space-y-1.5">
      {Object.entries(v).map(([k, x]) => (
        <div
          key={k}
          className={
            typeof x === "object" && x !== null
              ? ""
              : "grid grid-cols-[minmax(0,10rem)_1fr] gap-x-3"
          }
        >
          <dt className="text-muted first-letter:uppercase">{humanize(k)}</dt>
          <dd
            className={
              typeof x === "object" && x !== null
                ? "mt-1 border-l border-line pl-3"
                : "min-w-0"
            }
          >
            <Value value={x} truncated={truncated} field={k} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

// Plain explanations for the evidence errors the backend can return.
const ERRORS: Record<string, { title: string; detail?: string }> = {
  passage_corpus_unavailable: {
    title: "Governance passages aren't available yet",
    detail: "No governance document collection is connected to the backend.",
  },
  aggregate_reference_not_resolvable: {
    title: "This is a summary number",
    detail:
      "Summary numbers are opened through their lists (Overview, AI Inventory, Risk or events), not as single evidence.",
  },
  source_version_unavailable: {
    title: "The source version used by this run isn't available",
    detail:
      "The run recorded a source version that this backend no longer has.",
  },
  tool_metadata_unavailable: {
    title: "The tool metadata snapshot isn't available",
    detail: "The metadata file version this run used can't be opened.",
  },
  run_not_found: {
    title: "Analysis run not found",
    detail: "The run may have been removed or belongs to another dataset.",
  },
  run_not_succeeded: {
    title: "This run has no findings",
    detail: "Only a successful analysis has stored evidence.",
  },
  batch_not_found: { title: "Dataset not found" },
  activity_event_not_found: { title: "Event not found in this run" },
  usage_context_not_found: { title: "Usage context not found in this run" },
  context_not_found: { title: "Usage context not found in this run" },
  candidate_not_found: { title: "Tool candidate not found in this run" },
  application_not_found: { title: "Application not found in this run" },
  evidence_sentence_not_found: {
    title: "Evidence sentence not found",
    detail: "This tool candidate has no stored sentence with that number.",
  },
  category_neighbor_not_found: {
    title: "Similar tool not found",
    detail: "This tool candidate has no stored neighbor with that number.",
  },
  tool_metadata_not_found: {
    title: "Tool metadata row not found in this run's snapshot",
  },
  website_capture_not_found: {
    title: "No homepage capture for this domain in this run",
  },
  application_retrieval_not_found: {
    title: "Retrieval record not found in this run",
  },
  invalid_request: {
    title: "This evidence reference isn't supported",
    detail: "The backend doesn't recognize this kind of reference.",
  },
};

function EvidenceError({
  error,
  onRetry,
}: {
  error: Error;
  onRetry: () => void;
}) {
  let title = "The evidence couldn't open";
  let detail = error.message;
  let retry = true;
  if (error instanceof ApiError) {
    if (error.isUnavailable) {
      detail = "The analysis backend isn't reachable.";
    } else {
      const known = ERRORS[error.code];
      if (known) {
        title = known.title;
        detail = known.detail ?? error.message;
      }
      retry = error.status >= 500 && error.status !== 501;
    }
  }
  return (
    <div
      role="alert"
      className="rounded-lg border border-line-strong px-4 py-3"
    >
      <p className="font-bold">{title}</p>
      <p className="mt-1 text-muted">{detail}</p>
      {error instanceof ApiError && !error.isUnavailable && (
        <p className="mt-1 text-xs text-faint">{error.code}</p>
      )}
      {retry && (
        <button
          type="button"
          onClick={onRetry}
          className={`mt-3 rounded-md border border-line-strong px-3 py-1.5 hover:bg-surface-raised ${focusRing}`}
        >
          Try again
        </button>
      )}
    </div>
  );
}
