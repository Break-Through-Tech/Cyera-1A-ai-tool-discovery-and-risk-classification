"use client";

import { useQuery } from "@tanstack/react-query";
import { api, type ResponseOf } from "./client";

// GET /health through the bridge. Components that call this hook share
// one request because they use the same query key.
export function useBackendHealth() {
  return useQuery({
    queryKey: ["health"],
    queryFn: ({ signal }) =>
      api.get<ResponseOf<"health_health_get">>("/health", { signal }),
    retry: false, // report "unavailable" right away
    refetchOnWindowFocus: true, // recheck when you come back to the tab
  });
}
