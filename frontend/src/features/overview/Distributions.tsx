import BarList, { type BarItem } from "@/components/ui/BarList";
import Definition from "@/components/ui/Definition";
import { formatCount } from "@/lib/format/datetime";
import type { Overview, ToRisk } from "./api";

type Defs = Record<string, string>;

// Risk tiers and approval status are the only data allowed to use
// red/amber/green, and always next to a text label.
const RISK: Record<string, { label: string; bar: string }> = {
  High: { label: "High", bar: "bg-risk-high" },
  Medium: { label: "Medium", bar: "bg-risk-medium" },
  Low: { label: "Low", bar: "bg-risk-low" },
  unresolved: { label: "Unresolved", bar: "bg-faint" },
  not_assessed: { label: "Not assessed", bar: "bg-faint" },
};

const POLICY: Record<string, { label: string; bar: string }> = {
  approved: { label: "Approved", bar: "bg-risk-low" },
  unapproved: { label: "Unapproved", bar: "bg-risk-high" },
  unknown: { label: "Unknown", bar: "bg-faint" },
};

function toItems(
  counts: Record<string, number>,
  meta: Record<string, { label: string; bar: string }>,
  href: (key: string) => string,
): BarItem[] {
  // Known values in their defined order, then anything new the backend adds.
  const keys = [...Object.keys(meta), ...Object.keys(counts).filter((k) => !(k in meta))];
  return keys
    .filter((k) => k in counts)
    .map((k) => ({
      key: k,
      label: meta[k]?.label ?? k.replaceAll("_", " "),
      value: counts[k],
      barClass: meta[k]?.bar ?? "bg-faint",
      href: counts[k] > 0 ? href(k) : undefined,
    }));
}

const sum = (counts: Record<string, number>) => Object.values(counts).reduce((a, b) => a + b, 0);

/** Usage contexts by risk tier and by policy status. */
export function RiskAndPolicy({ data, defs, toRisk }: { data: Overview; defs: Defs; toRisk: ToRisk }) {
  const riskTotal = sum(data.risk_distribution);
  const policyTotal = sum(data.policy_status_distribution);

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <section aria-labelledby="risk-title" className="rounded-lg border border-line bg-surface px-5 py-4">
        <h2 id="risk-title" className="font-bold">Risk tiers</h2>
        <p className="mt-1 text-xs text-muted">
          {formatCount(riskTotal)} usage contexts. Tiers come from a synthetic demo rubric. Lower does not mean safe.
        </p>
        <div className="mt-3">
          <BarList caption="Usage contexts by risk tier" items={toItems(data.risk_distribution, RISK, (k) => toRisk({ riskTiers: [k] }))} unit="Usage contexts" />
        </div>
        <Definition text={defs.risk_distribution} />
      </section>

      <section aria-labelledby="policy-title" className="rounded-lg border border-line bg-surface px-5 py-4">
        <h2 id="policy-title" className="font-bold">Approval status</h2>
        <p className="mt-1 text-xs text-muted">
          {formatCount(policyTotal)} usage contexts. Statuses come from synthetic policy data. Unknown is not the same as unapproved.
        </p>
        <div className="mt-3">
          <BarList caption="Usage contexts by approval status" items={toItems(data.policy_status_distribution, POLICY, (k) => toRisk({ policyStatuses: [k] }))} unit="Usage contexts" />
        </div>
        <Definition text={defs.policy_status_distribution} />
      </section>
    </div>
  );
}

const STAGES: Record<string, string> = {
  identity: "Identifying the tool",
  ai_determination: "Deciding if it is AI",
  category: "Assigning a category",
};

/** Where the analysis couldn't reach a decision. Stages overlap, so there is no total. */
export function UnresolvedStages({ data, defs }: { data: Overview; defs: Defs }) {
  const rows = Object.entries(data.unresolved_stages);
  return (
    <section aria-labelledby="unresolved-title" className="rounded-lg border border-line bg-surface px-5 py-4">
      <h2 id="unresolved-title" className="font-bold">Unresolved by analysis stage</h2>
      <p className="mt-1 text-xs text-muted">
        Stages overlap, so these numbers must not be added together.
      </p>
      <table className="mt-3 w-full text-left text-sm">
        <caption className="sr-only">Unresolved events and tool candidates per analysis stage</caption>
        <thead className="text-xs text-muted">
          <tr>
            <th scope="col" className="py-1.5 pr-3 font-normal">Stage</th>
            <th scope="col" className="py-1.5 pr-3 text-right font-normal">Events</th>
            <th scope="col" className="py-1.5 text-right font-normal">Tool candidates</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([stage, counts]) => (
            <tr key={stage} className="border-t border-line">
              <th scope="row" className="py-1.5 pr-3 font-normal">{STAGES[stage] ?? stage.replaceAll("_", " ")}</th>
              <td className="py-1.5 pr-3 text-right tabular-nums">{formatCount(counts.events)}</td>
              <td className="py-1.5 text-right tabular-nums">{formatCount(counts.candidates)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Definition text={defs.unresolved_stages} />
    </section>
  );
}
