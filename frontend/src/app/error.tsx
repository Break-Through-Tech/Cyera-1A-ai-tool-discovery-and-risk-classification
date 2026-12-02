"use client";

// Last-resort state for an unexpected error while rendering a page. API
// failures are handled by each page; this catches everything else.
export default function PageError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <section role="alert" className="py-10">
      <h1 className="text-2xl font-bold">Something went wrong on this page</h1>
      <p className="mt-2 text-sm text-muted">
        The page hit an unexpected error. Try again, or reload the page if it keeps happening.
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-4 rounded-md border border-line-strong px-3 py-1.5 text-sm hover:bg-surface-raised focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        Try again
      </button>
    </section>
  );
}
