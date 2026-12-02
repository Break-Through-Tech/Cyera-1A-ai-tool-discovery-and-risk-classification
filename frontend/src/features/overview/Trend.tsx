import Definition from "@/components/ui/Definition";
import { formatCount } from "@/lib/format/datetime";
import type { Overview } from "./api";

type Defs = Record<string, string>;
type Point = Overview["trend"]["points"][number];
type Bucket = Overview["trend"]["bucket"];

const dayFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  month: "short",
  day: "numeric",
});
const monthFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  month: "short",
  year: "numeric",
});

function bucketLabel(start: string, bucket: Bucket): string {
  const d = new Date(start);
  if (bucket === "month") return monthFmt.format(d);
  if (bucket === "week") return `Week of ${dayFmt.format(d)}`;
  return dayFmt.format(d);
}

const UNIT: Record<string, string> = {
  day: "day",
  week: "week",
  month: "month",
};

/**
 * AI events per UTC bucket. A bucket outside every selected dataset's
 * activity period is "not covered": its counts are null, which means no data,
 * not zero activity. It is drawn differently and labelled in the table.
 */
export function Trend({ data, defs }: { data: Overview; defs: Defs }) {
  const { bucket, points } = data.trend;

  if (!bucket || points.length === 0) {
    return (
      <section
        aria-labelledby="trend-title"
        className="trend-panel rounded-lg border border-line bg-surface px-5 py-4"
      >
        <h2 id="trend-title" className="font-bold">
          AI activity over time
        </h2>
        <p className="mt-2 text-sm text-muted">
          No trend is available for this selection.
        </p>
        <Definition text={defs.trend} />
      </section>
    );
  }

  const covered = points.filter((p) => p.covered);
  const max = Math.max(1, ...covered.map((p) => p.ai_positive_events ?? 0));
  const total = covered.reduce((s, p) => s + (p.ai_positive_events ?? 0), 0);
  const busiest = covered.reduce<Point | null>(
    (best, p) =>
      (p.ai_positive_events ?? 0) > (best?.ai_positive_events ?? -1) ? p : best,
    null,
  );
  const uncoveredCount = points.length - covered.length;
  const firstSeen = points.filter(
    (p) => (p.known_ai_tools_first_observed ?? 0) > 0,
  );
  const unit = UNIT[bucket] ?? bucket;

  return (
    <section
      aria-labelledby="trend-title"
      className="trend-panel rounded-lg border border-line bg-surface px-5 py-4"
    >
      <h2 id="trend-title" className="font-bold">
        AI activity over time
      </h2>

      {/* Text summary: the chart's meaning without needing to see it. */}
      <p className="mt-1 text-sm text-muted">
        {formatCount(total)} AI events across {formatCount(covered.length)}{" "}
        covered {unit}
        {covered.length === 1 ? "" : "s"}, counted per UTC {unit}.
        {busiest && (busiest.ai_positive_events ?? 0) > 0 && (
          <>
            {" "}
            Busiest: {bucketLabel(busiest.start, bucket)} with{" "}
            {formatCount(busiest.ai_positive_events ?? 0)}.
          </>
        )}
        {uncoveredCount > 0 && (
          <>
            {" "}
            {formatCount(uncoveredCount)} {unit}
            {uncoveredCount === 1 ? " is" : "s are"} not covered by any selected
            dataset and {uncoveredCount === 1 ? "has" : "have"} no data.
          </>
        )}
      </p>

      {/* Visual bars. Hidden from screen readers; the table below carries the data. */}
      <div aria-hidden="true" className="mt-4">
        <div className="flex h-40 items-end gap-px">
          {points.map((p) =>
            p.covered ? (
              <div
                key={p.start}
                className="flex h-full min-w-0 flex-1 flex-col justify-end"
                title={`${bucketLabel(p.start, bucket)}: ${p.ai_positive_events ?? 0}`}
              >
                {(p.known_ai_tools_first_observed ?? 0) > 0 && (
                  <div className="mx-auto mb-1 size-1.5 rounded-full bg-ink" />
                )}
                {(p.ai_positive_events ?? 0) > 0 ? (
                  <div
                    className="rounded-t-sm bg-accent"
                    style={{
                      height: `${((p.ai_positive_events ?? 0) / max) * 100}%`,
                      minHeight: 2,
                    }}
                  />
                ) : (
                  // Covered but zero: a visible baseline, so it never looks like missing data.
                  <div className="h-0.5 bg-line-strong" />
                )}
              </div>
            ) : (
              <div
                key={p.start}
                title={`${bucketLabel(p.start, bucket)}: not covered`}
                className="h-full min-w-0 flex-1 rounded-sm border border-dashed border-line-strong bg-[repeating-linear-gradient(135deg,transparent,transparent_3px,var(--color-line)_3px,var(--color-line)_5px)]"
              />
            ),
          )}
        </div>
        <div className="mt-1 flex justify-between text-xs text-faint">
          <span>{bucketLabel(points[0].start, bucket)}</span>
          {points.length > 2 && (
            <span>
              {bucketLabel(points[Math.floor(points.length / 2)].start, bucket)}
            </span>
          )}
          <span>{bucketLabel(points[points.length - 1].start, bucket)}</span>
        </div>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
          <span className="flex items-center gap-1.5">
            <span className="inline-block size-2.5 rounded-sm bg-accent" /> AI
            events
          </span>
          {covered.some((p) => (p.ai_positive_events ?? 0) === 0) && (
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-2.5 bg-line-strong" />{" "}
              Covered, zero AI events
            </span>
          )}
          {firstSeen.length > 0 && (
            <span className="flex items-center gap-1.5">
              <span className="inline-block size-1.5 rounded-full bg-ink" /> A
              known AI tool first seen
            </span>
          )}
          {uncoveredCount > 0 && (
            <span className="flex items-center gap-1.5">
              <span className="inline-block size-2.5 rounded-sm border border-dashed border-line-strong" />{" "}
              Not covered (no data)
            </span>
          )}
        </div>
      </div>

      {firstSeen.length > 0 && (
        <p className="mt-3 text-sm">
          <span className="text-muted">
            Known AI tools first seen in this selection:{" "}
          </span>
          {firstSeen.map((p, i) => (
            <span key={p.start}>
              {i > 0 && ", "}
              {bucketLabel(p.start, bucket)} (
              {formatCount(p.known_ai_tools_first_observed ?? 0)})
            </span>
          ))}
        </p>
      )}

      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-xs text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
          Show as a table
        </summary>
        <div className="mt-2 max-h-72 overflow-auto">
          <table className="w-full text-left">
            <caption className="sr-only">AI events per {unit}</caption>
            <thead className="text-xs text-muted">
              <tr>
                <th scope="col" className="py-1 pr-3 font-normal">
                  {bucket === "day"
                    ? "Day"
                    : bucket === "week"
                      ? "Week"
                      : "Month"}{" "}
                  (UTC)
                </th>
                <th scope="col" className="py-1 pr-3 text-right font-normal">
                  AI events
                </th>
                <th scope="col" className="py-1 text-right font-normal">
                  Known AI tools first seen
                </th>
              </tr>
            </thead>
            <tbody>
              {points.map((p) => (
                <tr key={p.start} className="border-t border-line">
                  <th scope="row" className="py-1 pr-3 font-normal">
                    {bucketLabel(p.start, bucket)}
                  </th>
                  {p.covered ? (
                    <>
                      <td className="py-1 pr-3 text-right tabular-nums">
                        {formatCount(p.ai_positive_events ?? 0)}
                      </td>
                      <td className="py-1 text-right tabular-nums">
                        {formatCount(p.known_ai_tools_first_observed ?? 0)}
                      </td>
                    </>
                  ) : (
                    <td colSpan={2} className="py-1 text-right text-faint">
                      Not covered (no data)
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>

      <Definition text={defs.trend} />
    </section>
  );
}
