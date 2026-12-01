"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { EvidenceProvider } from "@/features/evidence/EvidencePanel";
import { ApiError } from "@/lib/api/client";

export default function Providers({ children }: { children: React.ReactNode }) {
  // One QueryClient per browser session (useState keeps it stable across renders).
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            refetchOnWindowFocus: false,
            // Retry once for network hiccups, never for 4xx answers like 404 or 422.
            retry: (failureCount, error) =>
              !(error instanceof ApiError && error.status >= 400 && error.status < 500) &&
              failureCount < 1,
          },
          // Writes are never retried automatically (PRD: uploads/reanalysis run
          // analysis on the server; a retry could start it twice).
          mutations: { retry: false },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <EvidenceProvider>{children}</EvidenceProvider>
    </QueryClientProvider>
  );
}
