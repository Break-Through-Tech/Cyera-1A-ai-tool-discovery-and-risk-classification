"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Fact, Reason } from "@/components/ui/Explained";
import RunLine from "@/features/data/RunLine";
import { EvidenceButton } from "@/features/evidence/EvidencePanel";
import { applicationHref } from "@/features/inventory/ApplicationList";
import TierChip from "@/features/inventory/TierChip";
import { ApiError } from "@/lib/api/client";
import { backLabel, backTarget } from "@/lib/backLink";
import { formatCount, formatDateTime } from "@/lib/format/datetime";
import { humanize, policyLabel } from "@/lib/format/labels";
import { factLabel } from "@/lib/format/reasons";
import { useContext, type ContextDetail as Detail } from "./api";

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";
const panel = "rounded-lg border border-line bg-surface px-5 py-4";

/** The rule version whose rubric text below matches backend/app/pipeline/risk.py. */
const KNOWN_RULES = "synthetic-demo-risk-v1";

/** Link to the events of a context, using the query the backend returned for it. */
export function contextEventsHref(events: Detail["events"], back?: string) {
  const p = new URLSearchParams();
  events.query.run_ids.forEach((r) => p.append("run_ids", r));
  p.set("context_number", String(events.query.context_number));
  if (back) p.set("back", back);
  return `/events?${p}`;
}

export default function ContextDetail({
  runId,
  contextNumber,
  backHref,
}: {
  runId: string;
  contextNumber: number;
  backHref: string;
}) {
  const ctx = useContext(runId, contextNumber);
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const here = backTarget(pathname, searchParams);

  const back = (
    <Link
      href={backHref}
      className={`text-sm text-accent underline-offset-4 hover:underline ${focusRing}`}
    >
      ← {backLabel(backHref)}
    </Link>
  );

  if (ctx.isPending) {
    return (
      <div>
        {back}
        <p role="status" className="mt-6 text-sm text-muted">
          Loading usage context…
        </p>
      </div>
    );
  }
  if (ctx.isError) {
    return (
      <div>
        {back}
        <DetailError error={ctx.error} onRetry={() => void ctx.refetch()} />
      </div>
    );
  }

  const d = ctx.data;
  const a = d.assessment;
  const scope = d.original_scope;

  return (
    <div className="detail-screen space-y-4">
      {back}
      <header className="detail-header">
        <p className="text-sm text-muted">
          Usage context #{d.context_number}
          <EvidenceButton
            reference={{
              kind: "usage_context",
              run: { batch_id: d.batch_id, run_id: d.run_id },
              context_number: d.context_number,
            }}
            label={`Usage context #${d.context_number}`}
            text="Stored record"
          />
        </p>
        <h1 className="mt-1 text-2xl font-bold">
          {d.application.application_name} in {scope.department}
        </h1>
        <p className="mt-1 text-sm text-muted">
          {humanize(scope.usage_purpose)} ·{" "}
          {humanize(scope.data_sensitivity_tier)} data
          {scope.interaction_class && <> · {humanize(scope.interaction_class)}</>}
        </p>
        <RunLine runId={d.run_id} batchId={d.batch_id} />
      </header>

      <section aria-label="Assessment summary" className={panel}>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm sm:grid-cols-4">
          <Fact label="Tier">
            <TierChip tier={a.tier} />
          </Fact>
          <Fact label="Flagged for review">
            {d.investigation.flagged ? "⚑ Yes" : "No"}
          </Fact>
          <Fact label="Policy status">
            {policyLabel(a.facts.policy_status)}
          </Fact>
          <Fact label="Events assessed">{formatCount(d.events.count)}</Fact>
        </dl>
        {a.explanation && (
          <p className="mt-3 text-sm leading-relaxed text-ink">
            {a.explanation}
          </p>
        )}
        {(a.governance_level || a.exposure_level) && (
          <p className="mt-2 text-xs text-muted">
            {a.governance_level && (
              <>Governance: <b>{humanize(a.governance_level)}</b></>
            )}
            {a.governance_level && a.exposure_level && " · "}
            {a.exposure_level && (
              <>Exposure: <b>{a.exposure_level}</b></>
            )}
            {a.base_tier && a.tier_raised && (
              <> · Escalated from <b>{a.base_tier}</b></>
            )}
          </p>
        )}
        <p className="mt-3 text-xs text-muted">
          This tier describes this one use of the tool, not the tool as a whole.
          It comes from synthetic demo rules ({a.rule_version}), not a compliance
          decision. Low does not mean safe.
        </p>
      </section>

      {/* What was assessed: the stored grouping, never the current page filters. */}
      <section aria-labelledby="scope-title" className={panel}>
        <h2 id="scope-title" className="font-bold">
          What was assessed
        </h2>
        <p className="mt-1 text-xs text-muted">
          The original grouping the rules looked at. Filters on other pages do
          not change it.
        </p>
        <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <Fact label="Application">
            <Link
              href={applicationHref(d.application, here)}
              className={`font-bold underline-offset-4 hover:underline ${focusRing}`}
            >
              {d.application.application_name}
            </Link>
            <span className="block text-xs text-muted">
              {d.application.domain}
              {d.application.category && <> · {d.application.category}</>}
            </span>
          </Fact>
          <Fact label="Department">{scope.department}</Fact>
          <Fact label="Purpose">{humanize(scope.usage_purpose)}</Fact>
          <Fact label="Data sensitivity">
            {humanize(scope.data_sensitivity_tier)}
          </Fact>
          {scope.interaction_class && (
            <Fact label="Interaction class">
              {humanize(scope.interaction_class)}
            </Fact>
          )}
          <Fact label="Observed">
            {formatDateTime(scope.first_observed_at)} to{" "}
            {formatDateTime(scope.last_observed_at)}
          </Fact>
          <Fact label="Events">
            <Link
              href={contextEventsHref(d.events, here)}
              className={`text-accent underline underline-offset-4 ${focusRing}`}
            >
              See the {formatCount(d.events.count)} events
            </Link>
          </Fact>
        </dl>
      </section>

      <section aria-labelledby="why-title" className={panel}>
        <h2 id="why-title" className="font-bold">
          Why this tier
        </h2>

        <h3 className="mt-3 text-xs text-muted">Facts the rules used</h3>
        <table className="mt-1 w-full max-w-xl text-left text-sm">
          <caption className="sr-only">Risk facts for this context</caption>
          <tbody>
            {Object.entries(a.facts).map(([name, value]) => {
              const unknown = a.unknown_facts.includes(name);
              return (
                <tr key={name} className="border-t border-line">
                  <th scope="row" className="py-1.5 pr-3 font-normal">
                    {factLabel(name)}
                  </th>
                  <td className={`py-1.5 ${unknown ? "text-muted" : ""}`}>
                    {humanize(value)}
                    {unknown && (
                      <span className="ml-2 text-xs">
                        (unknown, never treated as no)
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {a.metadata_id && (
          <p className="mt-1 text-xs text-faint">
            From tool metadata row {a.metadata_id}.
            <EvidenceButton
              reference={{
                kind: "tool_metadata",
                run: { batch_id: d.batch_id, run_id: d.run_id },
                metadata_id: a.metadata_id,
              }}
              label={`Tool metadata row ${a.metadata_id}`}
            />
          </p>
        )}

        <h3 className="mt-4 text-xs text-muted">Reasons for the tier</h3>
        <ul className="mt-1 space-y-0.5">
          {a.reason_codes.map((r) => (
            <li key={r}>
              <Reason code={r} />
            </li>
          ))}
        </ul>

        {a.unknown_facts.length > 0 && (
          <>
            <h3 className="mt-4 text-xs text-muted">Missing facts</h3>
            <p className="mt-1 text-sm">
              {a.unknown_facts.map(factLabel).join(", ")}.{" "}
              <span className="text-muted">
                Knowing these could change the tier.
              </span>
            </p>
          </>
        )}

        <h3 className="mt-4 text-xs text-muted">Flagged for review</h3>
        {d.investigation.flagged ? (
          <ul className="mt-1 space-y-0.5">
            {d.investigation.reasons.map((r) => (
              <li key={r}>
                ⚑ <Reason code={r} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-sm text-muted">Not flagged.</p>
        )}

        {a.concern_tags && a.concern_tags.length > 0 && (
          <>
            <h3 className="mt-4 text-xs text-muted">
              Contextual concern areas
            </h3>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {a.concern_tags.map((tag) => (
                <span key={tag} className="assistant-citation">
                  {tag}
                </span>
              ))}
            </div>
          </>
        )}

        {a.framework_refs && a.framework_refs.length > 0 && (
          <>
            <h3 className="mt-4 text-xs text-muted">Framework references</h3>
            <p className="mt-0.5 text-xs text-faint">
              References explain why a factor matters under OWASP / NIST
              guidance; they do not prove a vendor fact.
            </p>
            <ul className="mt-2 space-y-1.5 text-sm">
              {a.framework_refs.map((raw, idx) => {
                const ref = raw as {
                  framework?: string;
                  item?: string;
                  label?: string;
                };
                return (
                  <li
                    key={`${ref.framework ?? ""}:${ref.item ?? ""}:${idx}`}
                    className="rounded-md border border-line bg-canvas px-3 py-2"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="font-semibold text-ink">
                        {ref.item ?? "Reference"}
                        {ref.label ? ` — ${ref.label}` : ""}
                      </span>
                      {ref.framework && (
                        <span className="text-xs text-muted">
                          {ref.framework}
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}

        <p className="mt-4 text-xs text-faint">
          Rule version: {a.rule_version}
        </p>
        {a.rule_version === "owasp-usage-risk-v2.1" && (
          <details className="mt-2 text-xs text-muted">
            <summary className={`cursor-pointer text-accent ${focusRing}`}>
              How this rule version sets tiers
            </summary>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 leading-relaxed">
              <li>
                Governance level (governed, partial, adverse, ungoverned) is
                derived from tool approval, customer-data training terms, and
                admin controls.
              </li>
              <li>
                Exposure level (E0–E3) comes from the supplied data sensitivity
                (unknown is calculated as internal and disclosed).
              </li>
              <li>
                A fixed 4×4 acceptable-use matrix maps Governance × Exposure to
                Low, Medium, or High; tools with all facts unknown stay
                Unresolved.
              </li>
              <li>
                One-step escalations raise the tier when sensitive content is
                submitted (X1) or system access is granted (X2) to a
                non-governed tool.
              </li>
              <li>
                Unknown is never treated as no, and conditional training terms
                count as unknown.
              </li>
            </ul>
          </details>
        )}
        {a.rule_version === KNOWN_RULES && (
          <details className="mt-2 text-xs text-muted">
            <summary className={`cursor-pointer text-accent ${focusRing}`}>
              How this rule version sets tiers
            </summary>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 leading-relaxed">
              <li>
                High: the tool is unapproved and the vendor may train on
                customer data.
              </li>
              <li>
                Lower: the tool is approved, the vendor does not train on
                customer data and admin controls are available.
              </li>
              <li>
                Unresolved: every fact is unknown. It never defaults to Medium.
              </li>
              <li>Medium: any other case with at least one known fact.</li>
              <li>
                Unknown is never treated as no, and conditional training terms
                count as unknown.
              </li>
            </ul>
          </details>
        )}
      </section>
    </div>
  );
}

function DetailError({
  error,
  onRetry,
}: {
  error: Error;
  onRetry: () => void;
}) {
  let title = "This usage context couldn't load";
  let detail = error.message;
  let retry = true;
  if (error instanceof ApiError) {
    if (error.isUnavailable) {
      detail = "The analysis backend isn't reachable.";
    } else if (error.code === "context_not_found") {
      title = "Usage context not found in this run";
      detail =
        "The link may be old, or this context isn't part of that analysis run.";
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
