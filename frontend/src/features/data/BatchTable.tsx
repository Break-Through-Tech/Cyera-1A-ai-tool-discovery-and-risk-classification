"use client";

import Link from "next/link";
import { ApiError } from "@/lib/api/client";
import { formatCount, formatDate, formatDateTime } from "@/lib/format/datetime";
import { batchIsRunning, PAGE_SIZE, useBatches, useRefreshWhenRunFinishes } from "./api";
import RunStatus from "./RunStatus";

export default function BatchTable({ page }: { page: number }) {
  const offset = (page - 1) * PAGE_SIZE;
  const batches = useBatches(offset);
  useRefreshWhenRunFinishes(batches.data ? batches.data.items.some(batchIsRunning) : undefined);

  if (batches.isPending) {
    return <p className="text-sm text-muted" role="status">Loading datasets…</p>;
  }

  if (batches.isError) {
    const unavailable =
      batches.error instanceof ApiError && batches.error.isUnavailable;
    return (
      <div className="rounded-lg border border-line bg-surface px-5 py-4" role="alert">
        <p className="font-bold">Datasets couldn&apos;t load</p>
        <p className="mt-1 text-sm text-muted">
          {unavailable
            ? "The analysis backend isn't reachable."
            : batches.error.message}
        </p>
        <button
          type="button"
          onClick={() => void batches.refetch()}
          className="mt-3 rounded-md border border-line-strong px-3 py-1.5 text-sm hover:bg-surface-raised focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          Try again
        </button>
      </div>
    );
  }

  const { items, total } = batches.data;

  if (total === 0) {
    return (
      <div className="rounded-lg border border-dashed border-line-strong px-5 py-10 text-center">
        <p className="font-bold">No datasets yet</p>
        <p className="mt-1 text-sm text-muted">
          Upload an activity CSV to start an analysis.
        </p>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <p className="text-sm text-muted">
        This page is past the end of the list.{" "}
        <Link href="/data" className="text-accent underline underline-offset-4">
          Go to the first page
        </Link>
      </p>
    );
  }

  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const first = offset + 1;
  const last = offset + items.length;

  return (
    <div>
      <div className="overflow-x-auto rounded-lg border border-line">
        {/* On narrow screens the table scrolls inside this box; cells stay on one line. */}
        <table className="w-full min-w-[640px] text-left text-sm whitespace-nowrap">
          <caption className="sr-only">Uploaded datasets</caption>
          <thead className="bg-surface text-xs text-muted">
            <tr>
              <th scope="col" className="px-4 py-3 font-normal">File</th>
              <th scope="col" className="px-4 py-3 font-normal">Uploaded</th>
              <th scope="col" className="px-4 py-3 text-right font-normal">Events</th>
              <th scope="col" className="px-4 py-3 font-normal">Activity period</th>
              <th scope="col" className="px-4 py-3 font-normal">Latest analysis</th>
            </tr>
          </thead>
          <tbody className={batches.isPlaceholderData ? "opacity-60" : undefined}>
            {items.map((batch) => (
              <tr key={batch.batch_id} className="border-t border-line">
                <td className="px-4 py-3">
                  <Link
                    href={`/data/${encodeURIComponent(batch.batch_id)}`}
                    className="font-bold text-ink underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    {batch.original_filename}
                  </Link>
                </td>
                <td className="px-4 py-3 text-muted">{formatDateTime(batch.uploaded_at)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{formatCount(batch.event_count)}</td>
                <td className="px-4 py-3 text-muted">
                  {formatDate(batch.activity_period.start)} – {formatDate(batch.activity_period.end)}
                </td>
                <td className="px-4 py-3">
                  <RunStatus batch={batch} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <nav aria-label="Dataset pages" className="mt-4 flex items-center justify-between text-sm text-muted">
        <p>
          Showing {formatCount(first)}–{formatCount(last)} of {formatCount(total)}
        </p>
        {lastPage > 1 && (
          <div className="flex gap-2">
            <PageLink page={page - 1} disabled={page <= 1}>Previous</PageLink>
            <PageLink page={page + 1} disabled={page >= lastPage}>Next</PageLink>
          </div>
        )}
      </nav>
    </div>
  );
}

function PageLink({
  page,
  disabled,
  children,
}: {
  page: number;
  disabled: boolean;
  children: React.ReactNode;
}) {
  const style = "rounded-md border border-line-strong px-3 py-1.5";
  if (disabled) {
    return <span aria-disabled="true" className={`${style} opacity-40`}>{children}</span>;
  }
  return (
    <Link
      href={page === 1 ? "/data" : `/data?page=${page}`}
      className={`${style} text-ink hover:bg-surface-raised focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent`}
    >
      {children}
    </Link>
  );
}
