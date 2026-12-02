import Link from "next/link";
import { formatCount } from "@/lib/format/datetime";

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

/** "Showing 1–50 of 120" with Previous / Next links. `pageHref` builds each page's URL. */
export default function Pager({
  label,
  page,
  pageSize,
  offset,
  shown,
  total,
  pageHref,
}: {
  label: string;
  page: number;
  pageSize: number;
  offset: number;
  shown: number;
  total: number;
  pageHref: (page: number) => string;
}) {
  const lastPage = Math.max(1, Math.ceil(total / pageSize));
  return (
    <nav aria-label={label} className="mt-4 flex items-center justify-between text-sm text-muted">
      <p>
        Showing {formatCount(offset + 1)}–{formatCount(offset + shown)} of {formatCount(total)}
      </p>
      {lastPage > 1 && (
        <div className="flex gap-2">
          <PageLink href={pageHref(page - 1)} disabled={page <= 1}>Previous</PageLink>
          <PageLink href={pageHref(page + 1)} disabled={page >= lastPage}>Next</PageLink>
        </div>
      )}
    </nav>
  );
}

function PageLink({ href, disabled, children }: { href: string; disabled: boolean; children: React.ReactNode }) {
  const style = "rounded-md border border-line-strong px-3 py-1.5";
  if (disabled) return <span aria-disabled="true" className={`${style} opacity-40`}>{children}</span>;
  return (
    <Link href={href} scroll={false} className={`${style} text-ink hover:bg-surface-raised ${focusRing}`}>
      {children}
    </Link>
  );
}
