import Link from "next/link";
import { formatCount } from "@/lib/format/datetime";

export type BarItem = {
  key: string;
  label: string;
  value: number;
  /** Tailwind background class for the bar. Defaults to the accent. */
  barClass?: string;
  note?: string;
  /** Optional link to the matching list. */
  href?: string;
};

/**
 * Accessible "chart": a table of labels, counts and shares with a simple bar.
 * Exact numbers are always visible, so no separate text summary is needed.
 * Kept deliberately plain; the visual chart style comes with the restyle.
 */
export default function BarList({
  caption,
  items,
  total,
  unit,
}: {
  caption: string;
  items: BarItem[];
  /** What the shares are out of. Defaults to the sum of the items. */
  total?: number;
  unit: string;
}) {
  const base = total ?? items.reduce((sum, i) => sum + i.value, 0);
  return (
    <table className="w-full text-left text-sm">
      <caption className="sr-only">{caption}</caption>
      <thead className="sr-only">
        <tr>
          <th scope="col">Group</th>
          <th scope="col">{unit}</th>
          <th scope="col">Share</th>
        </tr>
      </thead>
      <tbody>
        {items.map((item) => {
          const share = base > 0 ? item.value / base : 0;
          return (
            <tr key={item.key} className="align-top">
              <th scope="row" className="py-1.5 pr-3 font-normal">
                {item.href ? (
                  <Link
                    href={item.href}
                    className="underline decoration-line-strong underline-offset-4 hover:decoration-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    {item.label}
                  </Link>
                ) : (
                  item.label
                )}
                {item.note && <span className="block text-xs text-faint">{item.note}</span>}
              </th>
              <td className="w-16 py-1.5 pr-3 text-right tabular-nums">{formatCount(item.value)}</td>
              <td className="w-2/5 py-1.5">
                <div className="flex items-center gap-2">
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-raised" aria-hidden="true">
                    <div
                      className={`h-full rounded-full ${item.barClass ?? "bg-accent"}`}
                      style={{ width: `${Math.round(share * 100)}%` }}
                    />
                  </div>
                  <span className="w-10 text-right text-xs text-muted tabular-nums">
                    {base > 0 ? `${Math.round(share * 100)}%` : "–"}
                  </span>
                </div>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
