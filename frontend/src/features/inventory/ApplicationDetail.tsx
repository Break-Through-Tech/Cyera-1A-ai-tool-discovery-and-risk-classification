"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { applicationEventsHref } from "@/features/events/filters";
import type { RunRef } from "@/features/evidence/api";
import { EvidenceButton } from "@/features/evidence/EvidencePanel";
import { contextHref } from "@/features/risk/ContextList";
import { riskHref } from "@/features/risk/filters";
import { EMPTY_SCOPE } from "@/lib/scope";
import { backLabel, backTarget } from "@/lib/backLink";
import RunLine from "@/features/data/RunLine";
import { ApiError, type Schemas } from "@/lib/api/client";
import { formatCount, formatDateTime } from "@/lib/format/datetime";
import { aiLabel, humanize, identityLabel } from "@/lib/format/labels";
import {
  useApplication,
  type ApplicationDetail as Detail,
  type SubjectKind,
} from "./api";
import { methodLabel, sourceLabel } from "@/lib/format/reasons";
import { Code, Fact, Reason } from "@/components/ui/Explained";
import TierChip from "./TierChip";

type Candidate = Schemas["CandidateOut"];
type Source = Schemas["EvidenceSourceOut"];

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";
const panel = "rounded-lg border border-line bg-surface px-5 py-4";
const pct = (p: number) => `${Math.round(p * 100)}%`;

export default function ApplicationDetail({
  runId,
  subjectKind,
  subjectId,
  backHref,
}: {
  runId: string;
  subjectKind: SubjectKind;
  subjectId: string;
  backHref: string;
}) {
  const app = useApplication(runId, subjectKind, subjectId);
  const back = (
    <Link
      href={backHref}
      className={`text-sm text-accent underline-offset-4 hover:underline ${focusRing}`}
    >
      ← {backLabel(backHref)}
    </Link>
  );

  if (app.isPending) {
    return (
      <div>
        {back}
        <p role="status" className="mt-6 text-sm text-muted">
          Loading application…
        </p>
      </div>
    );
  }
  if (app.isError) {
    return (
      <div>
        {back}
        <DetailError error={app.error} onRetry={() => void app.refetch()} />
      </div>
    );
  }

  const d = app.data;
  const s = d.summary;
  return (
    <div className="detail-screen space-y-4">
      {back}
      <header className="detail-header">
        <h1 className="text-2xl font-bold">
          {s.application_names[0] ?? s.domain}
        </h1>
        <p className="mt-1 text-sm text-muted">
          {s.domain}
          {s.application_names.length > 1 && (
            <> · also seen as {s.application_names.slice(1).join(", ")}</>
          )}
        </p>
        <RunLine runId={d.run_id} batchId={d.batch_id} />
      </header>

      <Summary detail={d} />
      <Identity detail={d} />
      {d.candidates.map((c) => (
        <CandidateSection
          key={c.candidate_number}
          candidate={c}
          only={d.candidates.length === 1}
          run={{ batch_id: d.batch_id, run_id: d.run_id }}
          domain={d.summary.domain}
        />
      ))}
      <Activity detail={d} />
      <Contexts detail={d} />
    </div>
  );
}

function Summary({ detail: d }: { detail: Detail }) {
  const s = d.summary;
  return (
    <section aria-label="Summary" className={panel}>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm sm:grid-cols-3 lg:grid-cols-6">
        <Fact label="Identity">{identityLabel(s.identity_outcome)}</Fact>
        <Fact label="AI determination">{aiLabel(s.ai_determination)}</Fact>
        <Fact label="Category">
          {s.category ?? (
            <span className="text-muted">
              {s.category_outcome === "inapplicable"
                ? "Not applicable"
                : "Unresolved"}
            </span>
          )}
        </Fact>
        <Fact label="Events in this run">{formatCount(s.event_count)}</Fact>
        <Fact label="Highest contextual tier">
          {s.risk_outcome === "inapplicable" ? (
            <span className="text-muted">Not assessed</span>
          ) : (
            <TierChip tier={s.highest_tier} />
          )}
        </Fact>
        <Fact label="Policy">
          {s.policy_statuses.length ? (
            s.policy_statuses.join(", ")
          ) : (
            <span className="text-muted">–</span>
          )}
        </Fact>
      </dl>
    </section>
  );
}

function Identity({ detail: d }: { detail: Detail }) {
  const id = d.identity;
  return (
    <section aria-labelledby="identity-title" className={panel}>
      <h2 id="identity-title" className="font-bold">
        Identity
      </h2>
      <p className="mt-1 text-sm">
        {identityLabel(id.outcome)}
        <Code code={id.outcome} />
      </p>
      {id.basis && (
        <p className="mt-1">
          <span className="text-xs text-muted">How it was identified: </span>
          <Reason code={id.basis} />
        </p>
      )}
      {id.reason && (
        <p className="mt-1">
          <span className="text-xs text-muted">Why it is unresolved: </span>
          <Reason code={id.reason} />
        </p>
      )}
      {id.tool_id && (
        <p className="mt-2 break-all text-xs text-faint">
          Tool ID: {id.tool_id}
        </p>
      )}
      {d.candidates.length > 1 && (
        <p className="mt-2 text-sm text-muted">
          {d.candidates.length} tool candidates in this run were resolved to
          this tool. Each has its own AI and category result below.
        </p>
      )}
    </section>
  );
}

function CandidateSection({
  candidate: c,
  only,
  run,
  domain,
}: {
  candidate: Candidate;
  only: boolean;
  run: RunRef;
  domain: string;
}) {
  const titleId = `candidate-${c.candidate_number}`;
  return (
    <section aria-labelledby={titleId} className={panel}>
      <h2 id={titleId} className="font-bold">
        {only
          ? "Analysis"
          : `Candidate #${c.candidate_number}: ${c.application_names.join(", ")}`}
      </h2>
      <p className="mt-1 text-xs text-muted">
        Tool candidate #{c.candidate_number} · {formatCount(c.event_count)}{" "}
        events
        {c.metadata_id && (
          <>
            {" "}
            · metadata row {c.metadata_id}
            <EvidenceButton
              reference={{
                kind: "tool_metadata",
                run,
                metadata_id: c.metadata_id,
              }}
              label={`Tool metadata row ${c.metadata_id}`}
            />
          </>
        )}
      </p>
      <div className="mt-4 grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
        <AiDetermination
          ai={c.ai_determination}
          run={run}
          candidateNumber={c.candidate_number}
          domain={domain}
        />
        <Category
          cat={c.category_classification}
          run={run}
          candidateNumber={c.candidate_number}
          domain={domain}
        />
      </div>
    </section>
  );
}

function AiDetermination({
  ai,
  run,
  candidateNumber,
  domain,
}: {
  ai: Candidate["ai_determination"];
  run: RunRef;
  candidateNumber: number;
  domain: string;
}) {
  const p = ai.probabilities;
  const mainKeys = ["ai", "non_ai", "unresolved"];
  const signals = p
    ? Object.entries(p).filter(([k]) => !mainKeys.includes(k))
    : [];

  return (
    <div>
      <h3 className="text-sm font-bold">AI determination</h3>
      <p className="mt-1 text-lg">{aiLabel(ai.determination)}</p>
      {ai.needs_review && (
        <p className="mt-1 text-sm">
          ⚑ Needs review: the strongest evidence sentence is weak.
        </p>
      )}
      <p className="mt-1">
        <Reason code={ai.stage} />
      </p>
      {ai.reason && (
        <p className="mt-1">
          <span className="text-xs text-muted">Why: </span>
          <Reason code={ai.reason} />
          {CAPTURE_OUTCOMES.includes(ai.reason) && (
            <EvidenceButton
              reference={{ kind: "website_capture", run, domain }}
              label={`Homepage capture attempt for ${domain}`}
              text="See the fetch attempt"
            />
          )}
        </p>
      )}

      {p && (
        <p className="mt-2 text-sm">
          <span className="text-xs text-muted">Model probabilities: </span>
          AI {pct(p.ai ?? 0)} · not AI {pct(p.non_ai ?? 0)} · unresolved{" "}
          {pct(p.unresolved ?? 0)}
          {ai.model && (
            <span className="text-xs text-faint"> ({ai.model})</span>
          )}
        </p>
      )}

      {ai.evidence.length > 0 && (
        <div className="mt-3">
          <h4 className="text-xs text-muted">
            Evidence sentences, strongest first
          </h4>
          <ol className="mt-1 space-y-2 text-sm">
            {ai.evidence.map((e, i) => (
              <li key={i} className="border-l-2 border-line-strong pl-3">
                <q>{e.sentence}</q>
                <span className="ml-2 text-xs text-muted tabular-nums">
                  {pct(e.probability)} supports AI
                </span>
                <EvidenceButton
                  reference={{
                    kind: "ai_evidence_sentence",
                    run,
                    candidate_number: candidateNumber,
                    sentence_number: i + 1,
                  }}
                  label={`Evidence sentence ${i + 1} of candidate #${candidateNumber}`}
                />
              </li>
            ))}
          </ol>
        </div>
      )}

      {signals.length > 0 && (
        <details className="mt-3 text-sm">
          <summary
            className={`cursor-pointer text-xs text-accent ${focusRing}`}
          >
            Other model signals
          </summary>
          <dl className="mt-1 grid grid-cols-[auto_auto] justify-start gap-x-4 text-xs">
            {signals.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-muted">{humanize(k)}</dt>
                <dd className="tabular-nums">{pct(v)}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}

      <SourceLine source={ai.source} run={run} domain={domain} />
    </div>
  );
}

function Category({
  cat,
  run,
  candidateNumber,
  domain,
}: {
  cat: Candidate["category_classification"];
  run: RunRef;
  candidateNumber: number;
  domain: string;
}) {
  return (
    <div>
      <h3 className="text-sm font-bold">Category</h3>
      <p className="mt-1 text-lg">
        {cat.category ?? (
          <span className="text-muted">
            {cat.outcome === "inapplicable" ? "Not applicable" : "Unresolved"}
          </span>
        )}
      </p>
      {cat.method && (
        <p className="mt-1 text-sm">
          <span className="text-xs text-muted">Method: </span>
          {methodLabel(cat.method)}
          <Code code={cat.method} />
        </p>
      )}
      {cat.reason && (
        <p className="mt-1">
          <span className="text-xs text-muted">Why: </span>
          <Reason code={cat.reason} />
        </p>
      )}
      {cat.share !== null && cat.share !== undefined && (
        <p className="mt-1 text-sm">
          <span className="text-xs text-muted">
            Vote share for the leading category:{" "}
          </span>
          <span className="tabular-nums">{pct(cat.share)}</span>
        </p>
      )}

      {cat.neighbors.length > 0 && (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full whitespace-nowrap text-left text-sm">
            <caption className="text-left text-xs text-muted">
              Most similar catalog tools (semantic neighbors)
            </caption>
            <thead className="text-xs text-muted">
              <tr>
                <th scope="col" className="py-1 pr-3 font-normal">
                  Tool
                </th>
                <th scope="col" className="py-1 pr-3 font-normal">
                  Category
                </th>
                <th scope="col" className="py-1 text-right font-normal">
                  Similarity
                </th>
              </tr>
            </thead>
            <tbody>
              {cat.neighbors.map((n, i) => (
                <tr key={n.tool_id} className="border-t border-line">
                  <th scope="row" className="py-1 pr-3 font-normal">
                    {n.name}
                    <EvidenceButton
                      reference={{
                        kind: "category_neighbor",
                        run,
                        candidate_number: candidateNumber,
                        neighbor_number: i + 1,
                      }}
                      label={`Similar tool ${i + 1}: ${n.name}`}
                    />
                  </th>
                  <td
                    className={`py-1 pr-3 ${cat.category && n.category === cat.category ? "" : "text-muted"}`}
                  >
                    {n.category}
                  </td>
                  <td className="py-1 text-right tabular-nums">
                    {n.similarity.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <SourceLine source={cat.source} run={run} domain={domain} />
    </div>
  );
}

// Website fetch outcomes: a capture record exists for the domain even when no text was kept.
const CAPTURE_OUTCOMES = [
  "blocked_destination",
  "not_usable_response",
  "fetch_failed",
  "robots_disallowed",
];

/** Where a determination's text came from, with the stored copy as evidence when the backend keeps one. */
function SourceLine({
  source,
  run,
  domain,
}: {
  source: Source | null | undefined;
  run: RunRef;
  domain: string;
}) {
  if (!source) return null;
  const isUrl = /^https?:\/\//.test(source.reference);
  return (
    <p className="mt-3 text-xs text-muted">
      Source: {sourceLabel(source.kind)} ·{" "}
      {isUrl ? (
        <a
          href={source.reference}
          target="_blank"
          rel="noopener noreferrer"
          className={`break-all text-accent underline underline-offset-4 ${focusRing}`}
        >
          {source.reference}
        </a>
      ) : (
        <span className="break-all">{source.reference}</span>
      )}
      {source.captured_at && (
        <> · captured {formatDateTime(source.captured_at)}</>
      )}
      {source.kind === "homepage" && (
        <EvidenceButton
          reference={{ kind: "website_capture", run, domain }}
          label={`Homepage capture of ${domain}`}
          text="Captured page"
        />
      )}
      {source.kind === "supplied_description" && (
        <EvidenceButton
          reference={{
            kind: "tool_metadata",
            run,
            metadata_id: source.reference,
          }}
          label={`Tool metadata row ${source.reference}`}
        />
      )}
      {source.version && (
        <span className="block break-all text-faint">
          Version: {source.version}
        </span>
      )}
    </p>
  );
}

function Activity({ detail: d }: { detail: Detail }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const a = d.activity;
  return (
    <section aria-labelledby="activity-title" className={panel}>
      <h2 id="activity-title" className="font-bold">
        Activity in this run
      </h2>
      <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
        <Fact label="Events">
          <Link
            href={applicationEventsHref(
              d.summary,
              backTarget(pathname, searchParams),
            )}
            className={`text-accent underline underline-offset-4 ${focusRing}`}
          >
            See the {formatCount(a.event_count)} events
          </Link>
        </Fact>
        <Fact label="Observed">
          {formatDateTime(a.first_observed_at)} to{" "}
          {formatDateTime(a.last_observed_at)}
        </Fact>
        <Fact label="Departments">{a.departments.join(", ") || "–"}</Fact>
      </dl>
    </section>
  );
}

function Contexts({ detail: d }: { detail: Detail }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const here = backTarget(pathname, searchParams);
  const toolId = d.identity.tool_id;
  // All of this tool's contexts in this run, on the Risk page.
  const allContexts = toolId
    ? riskHref({ ...EMPTY_SCOPE, runIds: [d.run_id] }, { toolIds: [toolId] })
    : null;
  const uc = d.usage_contexts;
  const risk = d.risk;
  const policy = d.policy_status;

  return (
    <section aria-labelledby="contexts-title" className={panel}>
      <h2 id="contexts-title" className="font-bold">
        Usage contexts and risk
      </h2>
      <p className="mt-1 text-xs text-muted">
        Risk is assessed per usage context (department, purpose and data
        sensitivity), never for the tool as a whole.
      </p>

      {uc.outcome === "inapplicable" ? (
        <p className="mt-3">
          <span className="text-sm">No usage contexts. </span>
          <Reason code={uc.reason ?? risk.reason} />
        </p>
      ) : (
        <>
          <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-4">
            <Fact label="Highest contextual tier">
              <TierChip tier={risk.highest_tier} />
              {allContexts && (
                <Link
                  href={allContexts}
                  className={`ml-2 text-xs text-accent underline underline-offset-4 ${focusRing}`}
                >
                  See on Risk
                </Link>
              )}
            </Fact>
            <Fact label="Contexts by tier">
              {Object.entries(risk.tier_counts)
                .map(
                  ([t, n]) => `${t === "unresolved" ? "Unresolved" : t} ${n}`,
                )
                .join(" · ") || "–"}
            </Fact>
            <Fact label="Policy status">
              {policy.statuses.join(", ") || <Reason code={policy.reason} />}
            </Fact>
            <Fact label="Flagged for review">
              {risk.investigation_flag ? "⚑ Yes" : "No"}
            </Fact>
          </dl>
          {risk.flag_reasons.length > 0 && (
            <ul className="mt-3 space-y-0.5">
              {risk.flag_reasons.map((r) => (
                <li key={r}>
                  <Reason code={r} />
                </li>
              ))}
            </ul>
          )}

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] whitespace-nowrap text-left text-sm">
              <caption className="sr-only">
                Usage contexts of this application
              </caption>
              <thead className="text-xs text-muted">
                <tr>
                  <th scope="col" className="py-2 pr-3 font-normal">
                    Context
                  </th>
                  <th scope="col" className="py-2 pr-3 font-normal">
                    Department
                  </th>
                  <th scope="col" className="py-2 pr-3 font-normal">
                    Purpose
                  </th>
                  <th scope="col" className="py-2 pr-3 font-normal">
                    Data sensitivity
                  </th>
                  <th scope="col" className="py-2 pr-3 text-right font-normal">
                    Events
                  </th>
                  <th scope="col" className="py-2 pr-3 font-normal">
                    Tier
                  </th>
                  <th scope="col" className="py-2 font-normal">
                    Flag
                  </th>
                </tr>
              </thead>
              <tbody>
                {uc.references.map((c) => (
                  <tr
                    key={c.context_number}
                    className="border-t border-line align-top"
                  >
                    <th scope="row" className="py-2 pr-3 font-normal">
                      <Link
                        href={contextHref(c, here)}
                        className={`font-bold underline-offset-4 hover:underline ${focusRing}`}
                      >
                        #{c.context_number}
                      </Link>
                      <EvidenceButton
                        reference={{
                          kind: "usage_context",
                          run: { batch_id: d.batch_id, run_id: d.run_id },
                          context_number: c.context_number,
                        }}
                        label={`Usage context #${c.context_number}`}
                      />
                    </th>
                    <td className="py-2 pr-3">{c.department}</td>
                    <td className="py-2 pr-3">{humanize(c.usage_purpose)}</td>
                    <td className="py-2 pr-3">
                      {humanize(c.data_sensitivity_tier)}
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums">
                      {formatCount(c.event_count)}
                    </td>
                    <td className="py-2 pr-3">
                      <TierChip tier={c.tier} />
                    </td>
                    <td className="py-2">
                      {c.investigation_flag ? (
                        `⚑ ${c.flag_reasons.map(humanize).join(", ")}`
                      ) : (
                        <span className="text-muted">–</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {risk.rule_versions.length > 0 && (
            <p className="mt-2 text-xs text-faint">
              Rule version: {risk.rule_versions.join(", ")}
            </p>
          )}
        </>
      )}
    </section>
  );
}

function DetailError({
  error,
  onRetry,
}: {
  error: Error;
  onRetry: () => void;
}) {
  let title = "This application couldn't load";
  let detail = error.message;
  let retry = true;
  if (error instanceof ApiError) {
    if (error.isUnavailable) {
      detail = "The analysis backend isn't reachable.";
    } else if (error.code === "application_not_found") {
      title = "Application not found in this run";
      detail =
        "The link may be old, or this application isn't part of that analysis run.";
      retry = false;
    } else if (error.code === "run_not_found") {
      title = "Analysis run not found";
      detail = "The link may be old or the run ID may be wrong.";
      retry = false;
    } else if (error.code === "run_not_succeeded") {
      title = "This run has no findings";
      detail = "Only a successful analysis has findings.";
      retry = false;
    } else if (error.status >= 400 && error.status < 500) {
      retry = false;
    }
  }
  return (
    <div
      role="alert"
      className="mt-6 rounded-lg border border-line-strong bg-surface px-5 py-4"
    >
      <p className="font-bold">{title}</p>
      <p className="mt-1 text-sm text-muted">{detail}</p>
      {retry && (
        <button
          type="button"
          onClick={onRetry}
          className={`mt-3 rounded-md border border-line-strong px-3 py-1.5 text-sm hover:bg-surface-raised ${focusRing}`}
        >
          Try again
        </button>
      )}
    </div>
  );
}
