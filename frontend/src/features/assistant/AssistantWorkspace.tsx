"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import Icon, { type IconName } from "@/components/ui/Icon";
import { useOpenEvidence } from "@/features/evidence/EvidencePanel";
import { ApiError } from "@/lib/api/client";
import { formatDateTime } from "@/lib/format/datetime";
import { humanize } from "@/lib/format/labels";
import { EMPTY_SCOPE, parseScope, type Scope } from "@/lib/scope";
import {
  drilldownHref,
  toEvidenceReference,
  useAskAssistant,
  useAssistantStatus,
  useAssistantThread,
  useAssistantTurn,
  useAssistantTurns,
  type AssistantEvidence,
  type ExecutionStep,
  type GroundedAnswer,
  type LimitedResponse,
  type TurnDetail,
  type TurnSummary,
} from "./api";

const STARTER_PROMPTS: {
  title: string;
  copy: string;
  question: string;
  icon: IconName;
}[] = [
  {
    title: "Understand your AI footprint",
    copy: "Summarize discovered AI tools, departments, and classification outcomes.",
    question:
      "Which AI tools were observed in this scope, and how were they classified across departments?",
    icon: "tools",
  },
  {
    title: "Investigate flagged risk",
    copy: "Review flagged usage contexts, risk tiers, and missing rubric facts.",
    question:
      "Which usage contexts are flagged for investigation, and what facts drive their risk tiers?",
    icon: "shield",
  },
  {
    title: "Search tool capabilities",
    copy: "Use semantic retrieval to find applications by what they do.",
    question:
      "Which observed applications provide generative writing, coding, or image capabilities?",
    icon: "sparkles",
  },
];

function useActiveScope(explicitScope?: Scope): Scope {
  const params = useSearchParams();
  if (explicitScope) return explicitScope;
  const record: Record<string, string | string[]> = {};
  for (const key of ["batch_ids", "run_ids", "start", "end"]) {
    const all = params.getAll(key);
    if (all.length === 1) record[key] = all[0]!;
    else if (all.length > 1) record[key] = all;
  }
  return parseScope(record);
}

export default function AssistantWorkspace({
  scope: explicitScope,
  compact = false,
}: {
  scope?: Scope;
  compact?: boolean;
}) {
  const scope = useActiveScope(explicitScope);
  const status = useAssistantStatus();
  const turns = useAssistantTurns(compact ? 6 : 15);
  const ask = useAskAssistant();

  const [draft, setDraft] = useState("");
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [selectedTurnId, setSelectedTurnId] = useState<string | null>(null);
  const [latestTurn, setLatestTurn] = useState<TurnDetail | null>(null);

  const activeTurnId = selectedTurnId ?? latestTurn?.turn_id ?? null;
  const loadedTurn = useAssistantTurn(
    selectedTurnId && selectedTurnId !== latestTurn?.turn_id
      ? selectedTurnId
      : null,
  );
  const activeTurn =
    selectedTurnId && selectedTurnId !== latestTurn?.turn_id
      ? loadedTurn.data ?? null
      : latestTurn;
  const threadQuery = useAssistantThread(activeThreadId);
  const priorThreadTurns: TurnSummary[] = (threadQuery.data?.items ?? []).filter(
    (t) => t.turn_id !== activeTurn?.turn_id,
  );

  const isAvailable = status.data?.available === true;
  const canBrief =
    scope.batchIds.length === 1 ||
    (scope.batchIds.length === 0 && scope.runIds.length === 1);

  const submitQuestion = (question: string, briefing = false) => {
    const trimmed = question.trim();
    if (!trimmed || ask.isPending || !isAvailable) return;
    // A typed question leaves the box right away so it visibly moves into
    // the thinking card. It comes back if the request fails.
    const typed = !briefing && trimmed === draft.trim() ? draft : "";
    if (typed) setDraft("");
    ask.mutate(
      { question: trimmed, scope, briefing, threadId: activeThreadId },
      {
        onSuccess: (turn) => {
          setLatestTurn(turn);
          setSelectedTurnId(turn.turn_id);
          if (turn.thread_id) setActiveThreadId(turn.thread_id);
        },
        onError: () => {
          if (typed) setDraft((current) => current || typed);
        },
      },
    );
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    submitQuestion(draft, false);
  };

  const scopeSummary = describeScope(scope);

  return (
    <div className={`assistant-workspace ${compact ? "compact" : ""}`}>
      {!activeTurn && !ask.isPending && (
        <>
          <div className="assistant-intro">
            <span className="assistant-avatar">
              <Icon name="sparkles" width={30} height={30} />
            </span>
            <div>
              <p className="eyebrow">From findings to understanding</p>
              <h2>Let’s make sense of your AI activity.</h2>
              <p>
                Ask grounded questions over your analyzed datasets, inspect risk
                assessments, and trace every claim back to stored evidence.
              </p>
            </div>
          </div>

          <div className="assistant-prompts">
            {STARTER_PROMPTS.map((p) => (
              <button
                type="button"
                key={p.title}
                className="assistant-prompt assistant-prompt-button"
                disabled={!isAvailable || ask.isPending}
                onClick={() => submitQuestion(p.question)}
              >
                <Icon name={p.icon} />
                <h3>{p.title}</h3>
                <p>{p.copy}</p>
                <span>
                  {isAvailable ? "Ask this question" : "Assistant offline"}{" "}
                  <Icon name="arrow" />
                </span>
              </button>
            ))}
          </div>
        </>
      )}

      {ask.isPending && (
        <ThinkingCard
          question={ask.variables?.question ?? ""}
          briefing={ask.variables?.briefing ?? false}
          scopeSummary={scopeSummary}
        />
      )}

      {ask.isError && (
        <div className="assistant-error-card" role="alert">
          <Icon name="flag" />
          <div>
            <h3>Couldn’t complete the investigation</h3>
            <p>{formatError(ask.error)}</p>
          </div>
        </div>
      )}

      {loadedTurn.isFetching && !activeTurn && (
        <div className="assistant-turn-card" role="status">
          <p className="assistant-turn-sub">Loading saved investigation…</p>
        </div>
      )}

      {priorThreadTurns.length > 0 && (
        <div className="assistant-history" aria-label="Earlier in this thread">
          <div className="assistant-history-header">
            <h3>Earlier in this conversation</h3>
            <span>
              {priorThreadTurns.length}{" "}
              {priorThreadTurns.length === 1 ? "turn" : "turns"}
            </span>
          </div>
          <ul className="assistant-history-list">
            {priorThreadTurns.map((item) => (
              <li key={item.turn_id}>
                <button
                  type="button"
                  className="assistant-history-item"
                  onClick={() => setSelectedTurnId(item.turn_id)}
                >
                  <span className="assistant-history-q">{item.question}</span>
                  <span className="assistant-history-meta">
                    <span>{humanize(item.status)}</span>
                    <span>·</span>
                    <span>{formatDateTime(item.started_at)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {activeTurn && !ask.isPending && (
        <TurnResultCard
          turn={activeTurn}
          onClear={() => {
            setSelectedTurnId(null);
            setLatestTurn(null);
            setActiveThreadId(null);
          }}
        />
      )}

      <form className="assistant-composer" onSubmit={onSubmit}>
        <div className="assistant-composer-top">
          <StatusPill status={status} />
          <span className="assistant-scope-pill">{scopeSummary}</span>
        </div>

        {status.isSuccess && !status.data.available && (
          <p className="assistant-config-note">
            Set <code>GEMINI_API_KEY</code> and <code>GEMINI_MODEL</code> in
            your backend environment and restart FastAPI to enable live
            conversations.
          </p>
        )}

        <label
          htmlFor={compact ? "assistant-draft-panel" : "assistant-draft-page"}
        >
          {activeThreadId ? "Ask a follow-up question" : "Ask about your findings"}
        </label>
        <div className="composer-row">
          <input
            id={compact ? "assistant-draft-panel" : "assistant-draft-page"}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={
              !isAvailable
                ? "Assistant is not configured"
                : ask.isPending
                  ? "Working on your question…"
                  : activeThreadId
                  ? "Ask a follow-up about these findings…"
                  : "What should I investigate first?"
            }
            disabled={!isAvailable || ask.isPending}
          />
          <button
            type="submit"
            className="ui-button primary"
            disabled={!isAvailable || ask.isPending || !draft.trim()}
            aria-label={ask.isPending ? "Waiting for the answer" : "Send question"}
          >
            {ask.isPending ? (
              <span className="assistant-spinner" aria-hidden="true" />
            ) : (
              <Icon name="arrow" />
            )}
          </button>
        </div>

        {canBrief && isAvailable && (
          <div className="assistant-composer-actions">
            <button
              type="button"
              className="ui-button"
              disabled={ask.isPending}
              onClick={() =>
                submitQuestion(
                  "Provide an executive governance briefing for this dataset.",
                  true,
                )
              }
            >
              <Icon name="sparkles" width={14} height={14} />
              Brief this dataset
            </button>
          </div>
        )}
      </form>

      <div className="assistant-notice">
        <Icon name="shield" />
        <p>
          <b>Your findings remain the source of truth.</b>
          <br />
          Every factual claim cites the pinned analysis runs and opens stored
          evidence directly.
        </p>
      </div>

      {turns.data && turns.data.items.length > 0 && (
        <section
          className="assistant-history"
          aria-label="Recent investigations"
        >
          <div className="assistant-history-header">
            <h3>Recent investigations</h3>
            <span>{turns.data.total} saved</span>
          </div>
          <ul className="assistant-history-list">
            {turns.data.items.map((item) => {
              const selected = item.turn_id === activeTurnId;
              return (
                <li key={item.turn_id}>
                  <button
                    type="button"
                    className={`assistant-history-item ${selected ? "is-active" : ""}`}
                    onClick={() => {
                      setSelectedTurnId(item.turn_id);
                      setActiveThreadId(item.thread_id ?? null);
                    }}
                  >
                    <span className="assistant-history-q">{item.question}</span>
                    <span className="assistant-history-meta">
                      <span>{humanize(item.status)}</span>
                      <span>·</span>
                      <span>{formatDateTime(item.started_at)}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

/**
 * Shown while POST /assistant/turns is running. The backend only answers
 * once the whole turn is done, so this shows real elapsed time instead of
 * fake progress steps.
 */
function ThinkingCard({
  question,
  briefing,
  scopeSummary,
}: {
  question: string;
  briefing: boolean;
  scopeSummary: string;
}) {
  const [seconds, setSeconds] = useState(0);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const started = Date.now();
    const timer = window.setInterval(
      () => setSeconds(Math.floor((Date.now() - started) / 1000)),
      1000,
    );
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    cardRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, []);

  return (
    <div
      ref={cardRef}
      className="assistant-turn-card assistant-thinking assistant-reveal"
      aria-busy="true"
    >
      <div className="assistant-turn-head">
        <div>
          <p className="eyebrow">{briefing ? "Dataset briefing" : "Your question"}</p>
          <h3 className="assistant-turn-question">{question}</h3>
        </div>
      </div>

      <div className="assistant-thinking-row">
        <span className="assistant-avatar assistant-thinking-avatar" aria-hidden="true">
          <Icon name="sparkles" width={20} height={20} />
        </span>
        <div className="assistant-thinking-text">
          <p role="status" aria-live="polite">
            <strong>Investigating</strong>
            <span className="assistant-dots" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
          </p>
          <p className="assistant-turn-sub">
            Querying stored findings, running bounded tools and checking
            citations for {scopeSummary}.
          </p>
        </div>
        <span className="assistant-thinking-time" aria-hidden="true">
          {seconds}s
        </span>
      </div>

      <div className="assistant-skeleton" aria-hidden="true">
        <span style={{ width: "92%" }} />
        <span style={{ width: "78%" }} />
        <span style={{ width: "85%" }} />
        <span style={{ width: "54%" }} />
      </div>

      {seconds >= 20 && (
        <p className="assistant-turn-sub">
          Still working. Questions that need several lookups can take up to a
          minute.
        </p>
      )}
    </div>
  );
}

function StatusPill({
  status,
}: {
  status: ReturnType<typeof useAssistantStatus>;
}) {
  if (status.isPending) {
    return <span className="preview-badge">Checking assistant…</span>;
  }
  if (status.isError) {
    return <span className="preview-badge is-warn">Backend unreachable</span>;
  }
  if (status.data.available) {
    return (
      <span className="preview-badge is-live">
        Connected · {status.data.model_id}
      </span>
    );
  }
  return <span className="preview-badge">Not configured</span>;
}

function TurnResultCard({
  turn,
  onClear,
}: {
  turn: TurnDetail;
  onClear: () => void;
}) {
  const evidenceById = new Map(
    turn.evidence.map((item) => [item.evidence_id, item]),
  );
  const answer = turn.answer;
  const isGrounded =
    answer !== null &&
    "findings" in answer &&
    Array.isArray(answer.findings);

  return (
    <article className="assistant-turn-card assistant-reveal">
      <div className="assistant-turn-head">
        <div>
          <p className="eyebrow">
            {turn.scope.runs.length} pinned{" "}
            {turn.scope.runs.length === 1 ? "run" : "runs"} · {turn.model_id}
          </p>
          <h3 className="assistant-turn-question">{turn.question}</h3>
        </div>
        <button type="button" className="ui-button" onClick={onClear}>
          New question
        </button>
      </div>

      {turn.scope.qualifications.length > 0 && (
        <ul className="assistant-qualifications">
          {turn.scope.qualifications.map((q) => (
            <li key={q}>{q}</li>
          ))}
        </ul>
      )}

      {turn.status === "failed" && turn.failure && (
        <div className="assistant-error-card" role="alert">
          <Icon name="flag" />
          <div>
            <h3>{humanize(turn.failure.code)}</h3>
            <p>{turn.failure.message}</p>
          </div>
        </div>
      )}

      {isGrounded && (
        <GroundedAnswerView
          answer={answer as GroundedAnswer}
          evidenceById={evidenceById}
        />
      )}

      {answer && !isGrounded && (
        <LimitedResponseView answer={answer as LimitedResponse} />
      )}

      {turn.steps.length > 0 && <ExecutionTrace steps={turn.steps} />}
    </article>
  );
}

function GroundedAnswerView({
  answer,
  evidenceById,
}: {
  answer: GroundedAnswer;
  evidenceById: Map<string, AssistantEvidence>;
}) {
  return (
    <div className="assistant-findings">
      {answer.findings.map((finding, idx) => (
        <section key={idx} className="assistant-finding">
          <div className="assistant-claims">
            {finding.facts.map((claim, claimIdx) => (
              <div key={claimIdx} className="assistant-claim">
                <p>{claim.text}</p>
                <div className="assistant-citations">
                  {claim.evidence_ids.map((id) => (
                    <CitationChip
                      key={id}
                      evidenceId={id}
                      item={evidenceById.get(id)}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="assistant-interpretation">
            <h4>Interpretation</h4>
            <p>{finding.interpretation}</p>
          </div>

          {finding.limitations && finding.limitations.length > 0 && (
            <div className="assistant-sublist">
              <h4>Limitations</h4>
              <ul>
                {finding.limitations.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          {finding.advisory_next_steps &&
            finding.advisory_next_steps.length > 0 && (
              <div className="assistant-sublist">
                <h4>Suggested next steps</h4>
                <ul>
                  {finding.advisory_next_steps.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            )}
        </section>
      ))}

      {answer.limitations && answer.limitations.length > 0 && (
        <div className="assistant-sublist">
          <h4>Overall limitations</h4>
          <ul>
            {answer.limitations.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      )}

      {answer.stop_reason === "budget_reached" &&
        answer.unfinished_work &&
        answer.unfinished_work.length > 0 && (
          <div className="assistant-budget-note">
            <strong>Investigation limit reached</strong>
            <ul>
              {answer.unfinished_work.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        )}
    </div>
  );
}

function LimitedResponseView({ answer }: { answer: LimitedResponse }) {
  return (
    <div className="assistant-limited">
      <span className="preview-badge">{humanize(answer.reason)}</span>
      <p>{answer.message}</p>
      {answer.limitations && answer.limitations.length > 0 && (
        <ul>
          {answer.limitations.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
      {answer.unfinished_work && answer.unfinished_work.length > 0 && (
        <ul>
          {answer.unfinished_work.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function CitationChip({
  evidenceId,
  item,
}: {
  evidenceId: string;
  item: AssistantEvidence | undefined;
}) {
  const openEvidence = useOpenEvidence();

  if (!item) {
    return <span className="assistant-citation">{evidenceId}</span>;
  }

  if (item.kind === "record") {
    const ref = toEvidenceReference(item);
    const label = `${humanize(item.record_type)} ${item.record_id}`;
    if (ref) {
      return (
        <button
          type="button"
          className="assistant-citation is-clickable"
          onClick={() => openEvidence(ref, label)}
        >
          <Icon name="file" width={12} height={12} />
          {label}
        </button>
      );
    }
    return <span className="assistant-citation">{label}</span>;
  }

  if (item.kind === "aggregate") {
    const href = drilldownHref(item.drilldown_reference);
    const label = `${humanize(item.operation)} findings`;
    if (href) {
      return (
        <Link href={href} className="assistant-citation is-clickable">
          <Icon name="arrow" width={12} height={12} />
          {label}
        </Link>
      );
    }
    return <span className="assistant-citation">{label}</span>;
  }

  const passageLabel = `${humanize(item.document_id)} · ${item.passage_id}`;
  return (
    <button
      type="button"
      className="assistant-citation is-clickable"
      onClick={() =>
        openEvidence(
          {
            kind: "passage",
            corpus_version: item.corpus_version,
            document_id: item.document_id,
            document_version: item.document_version,
            passage_id: item.passage_id,
          },
          passageLabel,
        )
      }
    >
      <Icon name="shield" width={12} height={12} />
      {passageLabel}
    </button>
  );
}

function ExecutionTrace({ steps }: { steps: ExecutionStep[] }) {
  return (
    <details className="assistant-trace">
      <summary>
        Execution trace · {steps.length}{" "}
        {steps.length === 1 ? "tool call" : "tool calls"}
      </summary>
      <ol className="assistant-trace-list">
        {steps.map((step) => {
          const outcome = step.outcome;
          const summary =
            outcome.status === "succeeded"
              ? outcome.summary
              : outcome.message;
          const evidenceCount =
            outcome.status === "succeeded" ? outcome.evidence?.length ?? 0 : 0;
          return (
            <li key={step.step_id} className="assistant-trace-step">
              <div className="assistant-trace-row">
                <strong>
                  {step.sequence}. {humanize(step.tool)}
                </strong>
                <span className="assistant-trace-status">
                  {humanize(outcome.status)}
                  {evidenceCount > 0 ? ` · ${evidenceCount} evidence` : ""}
                </span>
              </div>
              <p>{summary}</p>
            </li>
          );
        })}
      </ol>
    </details>
  );
}

function describeScope(scope: Scope = EMPTY_SCOPE): string {
  const parts: string[] = [];
  if (scope.runIds.length > 0) {
    parts.push(
      `${scope.runIds.length} pinned ${scope.runIds.length === 1 ? "run" : "runs"}`,
    );
  } else if (scope.batchIds.length > 0) {
    parts.push(
      `${scope.batchIds.length} selected ${scope.batchIds.length === 1 ? "dataset" : "datasets"}`,
    );
  } else {
    parts.push("All latest successful runs");
  }
  if (scope.start || scope.end) {
    parts.push("filtered time window");
  }
  return parts.join(" · ");
}

function formatError(error: Error): string {
  if (error instanceof ApiError) {
    if (error.isUnavailable) {
      return "The analysis backend could not be reached.";
    }
    return error.message;
  }
  return error.message;
}
