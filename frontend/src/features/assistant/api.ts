"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type Schemas } from "@/lib/api/client";
import type { EvidenceReference } from "@/features/evidence/api";
import type { Scope } from "@/lib/scope";

export type AssistantStatus = Schemas["AssistantStatusOut"];
export type TurnSummary = Schemas["TurnSummaryOut"];
export type TurnDetail = Schemas["TurnDetailOut"];
export type TurnPage = Schemas["Page_TurnSummaryOut_"];
export type CreateTurnBody = Schemas["CreateTurnRequest"];
export type AssistantEvidence = TurnDetail["evidence"][number];
export type ExecutionStep = TurnDetail["steps"][number];
export type GroundedAnswer = Schemas["GroundedAnswer"];
export type LimitedResponse = Schemas["LimitedResponse"];

export const assistantKeys = {
  status: ["assistant", "status"] as const,
  turns: ["assistant", "turns"] as const,
  thread: (threadId: string) => ["assistant", "thread", threadId] as const,
  turn: (turnId: string) => ["assistant", "turns", turnId] as const,
};

/** GET /assistant/status: whether Gemini is configured and which model is active. */
export function useAssistantStatus() {
  return useQuery({
    queryKey: assistantKeys.status,
    queryFn: ({ signal }) => api.get<AssistantStatus>("/assistant/status", { signal }),
    retry: false,
    refetchOnWindowFocus: true,
  });
}

/** GET /assistant/turns: recent assistant investigations, newest first. */
export function useAssistantTurns(limit = 15) {
  return useQuery({
    queryKey: [...assistantKeys.turns, { limit }],
    queryFn: ({ signal }) =>
      api.get<TurnPage>("/assistant/turns", { query: { limit, offset: 0 }, signal }),
  });
}

/** GET /assistant/turns?thread_id=...: chronological turns in one conversation thread. */
export function useAssistantThread(threadId: string | null) {
  return useQuery({
    queryKey: assistantKeys.thread(threadId ?? ""),
    queryFn: ({ signal }) =>
      api.get<TurnPage>("/assistant/turns", {
        query: { thread_id: threadId!, limit: 50, offset: 0 },
        signal,
      }),
    enabled: threadId !== null,
  });
}

/** GET /assistant/turns/{turn_id}: full turn with execution trace and evidence. */
export function useAssistantTurn(turnId: string | null) {
  return useQuery({
    queryKey: assistantKeys.turn(turnId ?? ""),
    queryFn: ({ signal }) =>
      api.get<TurnDetail>(`/assistant/turns/${encodeURIComponent(turnId!)}`, { signal }),
    enabled: turnId !== null,
  });
}

export type AskInput = {
  question: string;
  scope: Scope;
  briefing?: boolean;
  threadId?: string | null;
};

/** POST /assistant/turns: execute a bounded investigation turn for the active scope. */
export function useAskAssistant() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ question, scope, briefing = false, threadId = null }: AskInput) => {
      const body: CreateTurnBody = {
        question,
        briefing,
        thread_id: threadId,
        scope: {
          batch_ids: scope.batchIds,
          run_ids: scope.runIds,
          departments: [],
          categories: [],
          ai_statuses: [],
          risk_tiers: [],
          start: scope.start,
          end: scope.end,
        },
      };
      return api.post<TurnDetail>("/assistant/turns", { body });
    },
    onSuccess: (turn) => {
      queryClient.setQueryData(assistantKeys.turn(turn.turn_id), turn);
      if (turn.thread_id) {
        void queryClient.invalidateQueries({
          queryKey: assistantKeys.thread(turn.thread_id),
        });
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: assistantKeys.turns });
    },
  });
}

/**
 * Convert a backend RecordEvidence item into a typed EvidenceReference for
 * POST /evidence/resolve so clicking a citation opens EvidencePanel directly.
 */
export function toEvidenceReference(
  item: Extract<AssistantEvidence, { kind?: "record" }>,
): EvidenceReference | null {
  const { run, record_type, record_id } = item;
  const parseNum = (value: string) => {
    const n = Number(value);
    return Number.isInteger(n) && n >= 1 ? n : null;
  };

  switch (record_type) {
    case "activity_event":
      return { kind: "activity_event", run, event_id: record_id };
    case "usage_context": {
      const context_number = parseNum(record_id);
      return context_number ? { kind: "usage_context", run, context_number } : null;
    }
    case "analysis_run":
      return { kind: "analysis_run", run };
    case "website_capture":
      return { kind: "website_capture", run, domain: record_id };
    case "tool_metadata":
      return { kind: "tool_metadata", run, metadata_id: record_id };
    case "application_retrieval": {
      const id = parseNum(record_id);
      return id ? { kind: "application_retrieval", run, record_id: id } : null;
    }
    case "ai_evidence_sentence": {
      const [c, s] = record_id.split(":");
      const candidate_number = parseNum(c ?? "");
      const sentence_number = parseNum(s ?? "");
      return candidate_number && sentence_number
        ? { kind: "ai_evidence_sentence", run, candidate_number, sentence_number }
        : null;
    }
    case "category_neighbor": {
      const [c, n] = record_id.split(":");
      const candidate_number = parseNum(c ?? "");
      const neighbor_number = parseNum(n ?? "");
      return candidate_number && neighbor_number
        ? { kind: "category_neighbor", run, candidate_number, neighbor_number }
        : null;
    }
    default:
      return null;
  }
}

/** Map a backend drilldown_reference (e.g. "GET /contexts?...") to a frontend route. */
export function drilldownHref(reference: string): string | null {
  const cleaned = reference.replace(/^GET\s+/i, "").trim();
  const [path, query = ""] = cleaned.split("?");
  const suffix = query ? `?${query}` : "";
  switch (path) {
    case "/overview":
      return `/overview${suffix}`;
    case "/applications":
      return `/tools${suffix}`;
    case "/contexts":
      return `/risk${suffix}`;
    case "/events":
      return `/events${suffix}`;
    default:
      return null;
  }
}
