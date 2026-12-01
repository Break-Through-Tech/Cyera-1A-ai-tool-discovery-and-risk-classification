import BarList from "@/components/ui/BarList";
import Definition from "@/components/ui/Definition";
import { formatCount } from "@/lib/format/datetime";
import Link from "next/link";
import type { Overview, ToInventory, ToRisk } from "./api";

type Defs = Record<string, string>;

/** The four headline numbers. Each names its unit: tools, events or usage contexts. */
export function Headline({
  data,
  defs,
  toInventory,
  toRisk,
}: {
  data: Overview;
  defs: Defs;
  toInventory: ToInventory;
  toRisk: ToRisk;
}) {
  const h = data.headline;
  const total = data.activity.events;
  const stats = [
    {
      key: "known_ai_tools",
      value: h.known_ai_tools,
      label: "Known AI tools",
      unit: "catalog tools with AI activity",
      href: toInventory({ aiDeterminations: ["ai"], identityOutcomes: ["known_tool"] }),
      linkText: "See these tools",
    },
    {
      key: "ai_positive_events",
      value: h.ai_positive_events,
      label: "AI activity",
      unit: `events of ${formatCount(total)}`,
      href: toInventory({ aiDeterminations: ["ai"] }),
      linkText: "See AI applications",
    },
    {
      key: "ai_unresolved_events",
      value: h.ai_unresolved_events,
      label: "AI status unresolved",
      unit: `events of ${formatCount(total)}`,
      href: toInventory({ aiDeterminations: ["unresolved"] }),
      linkText: "See unresolved applications",
    },
    {
      key: "flagged_contexts",
      value: h.flagged_contexts,
      label: "Flagged for review",
      unit: "usage contexts",
      href: toRisk({ flagged: true }),
      linkText: "See flagged contexts",
    },
  ];

  return (
    <section aria-labelledby="headline-title">
      <h2 id="headline-title" className="sr-only">Headline numbers</h2>
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.key} className="rounded-lg border border-line bg-surface px-5 py-4">
            <dt className="text-xs text-muted">{s.label}</dt>
            <dd className="mt-1">
              <span className="text-3xl font-bold tabular-nums">{formatCount(s.value)}</span>{" "}
              <span className="text-sm text-muted">{s.unit}</span>
              {s.href && s.value > 0 && (
                <Link
                  href={s.href}
                  className="mt-1 block text-sm text-accent underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  {s.linkText} →
                </Link>
              )}
              <Definition text={defs[`headline.${s.key}`]} />
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

const AI_LABELS: Record<string, string> = {
  ai: "AI",
  non_ai: "Not AI",
  unresolved: "Unresolved",
};

const IDENTITY_LABELS: Record<string, string> = {
  known_tool: "Known catalog tool",
  observed_tool: "Observed tool (not in catalog)",
  unresolved_candidate: "Unresolved identity",
};

/** Events by AI determination, and AI events by how the tool was identified. */
export function ActivityBreakdown({ data, defs, toInventory }: { data: Overview; defs: Defs; toInventory: ToInventory }) {
  const a = data.activity;
  const byAi = Object.entries(a.by_ai_determination).map(([k, v]) => ({
    key: k,
    label: AI_LABELS[k] ?? k.replaceAll("_", " "),
    value: v,
    barClass: k === "ai" ? "bg-accent" : "bg-faint",
    href: v > 0 ? toInventory({ aiDeterminations: [k] }) : undefined,
  }));
  const byIdentity = Object.entries(a.ai_positive_by_identity).map(([k, v]) => ({
    key: k,
    label: IDENTITY_LABELS[k] ?? k.replaceAll("_", " "),
    value: v,
    href: v > 0 ? toInventory({ aiDeterminations: ["ai"], identityOutcomes: [k] }) : undefined,
  }));
  const aiTotal = a.by_ai_determination.ai ?? 0;

  return (
    <section aria-labelledby="activity-title" className="rounded-lg border border-line bg-surface px-5 py-4">
      <h2 id="activity-title" className="font-bold">Activity</h2>
      <div className="mt-3 grid gap-6 md:grid-cols-2">
        <div>
          <h3 className="text-xs text-muted">
            {formatCount(a.events)} events by AI determination
          </h3>
          <div className="mt-2">
            <BarList caption="Events by AI determination" items={byAi} total={a.events} unit="Events" />
          </div>
        </div>
        <div>
          <h3 className="text-xs text-muted">
            {formatCount(aiTotal)} AI events by tool identity
          </h3>
          <div className="mt-2">
            <BarList caption="AI events by tool identity" items={byIdentity} total={aiTotal} unit="Events" />
          </div>
        </div>
      </div>
      <Definition text={defs.activity} />
    </section>
  );
}
