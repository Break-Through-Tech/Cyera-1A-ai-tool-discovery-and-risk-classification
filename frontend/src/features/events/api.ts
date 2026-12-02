"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { api, type Schemas } from "@/lib/api/client";
import { scopeQuery, type Scope } from "@/lib/scope";
import { eventQuery, type EventFilters } from "./filters";

export type EventPage = Schemas["EventPage"];
export type ActivityEvent = Schemas["EventOut"];

export const EVENT_PAGE_SIZE = 50;

/** GET /events for a scope, event filters and page. */
export function useEvents(scope: Scope, filters: EventFilters) {
  const offset = (filters.page - 1) * EVENT_PAGE_SIZE;
  return useQuery({
    queryKey: ["events", scope, { ...filters }],
    queryFn: ({ signal }) =>
      api.get<EventPage>("/events", {
        query: { ...scopeQuery(scope), ...eventQuery(filters), limit: EVENT_PAGE_SIZE, offset },
        signal,
      }),
    placeholderData: keepPreviousData,
  });
}
