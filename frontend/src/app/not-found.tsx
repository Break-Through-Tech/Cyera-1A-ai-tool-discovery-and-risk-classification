import Link from "next/link";

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

export default function NotFound() {
  return (
    <section className="py-10">
      <h1 className="text-2xl font-bold">Page not found</h1>
      <p className="mt-2 text-sm text-muted">The link may be old or mistyped.</p>
      <div className="mt-4 flex flex-wrap gap-3 text-sm">
        <Link href="/overview" className={`rounded-md border border-line-strong px-3 py-1.5 hover:bg-surface-raised ${focusRing}`}>
          Go to Overview
        </Link>
        <Link href="/data" className={`rounded-md border border-line-strong px-3 py-1.5 hover:bg-surface-raised ${focusRing}`}>
          Go to Data
        </Link>
      </div>
    </section>
  );
}
