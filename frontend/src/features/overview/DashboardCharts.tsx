import Link from "next/link";
import type { Overview, ToRisk, ToInventory } from "./api";
import { Trend } from "./Trend";
const tiers = [
  { key: "High", label: "High", color: "#dc6674" },
  { key: "Medium", label: "Medium", color: "#e6ad58" },
  { key: "Low", label: "Low", color: "#55aaa2" },
  { key: "unresolved", label: "Unresolved", color: "#9c9eaf" },
  { key: "not_assessed", label: "Not assessed", color: "#cbd5e1" },
];
export default function DashboardCharts({
  data,
  toRisk,
  toInventory,
}: {
  data: Overview;
  toRisk: ToRisk;
  toInventory: ToInventory;
}) {
  const total = Object.values(data.risk_distribution).reduce(
    (a, b) => a + b,
    0,
  );
  const circumference = 2 * Math.PI * 56;
  const segments = tiers.map((t, i) => ({
    ...t,
    value: data.risk_distribution[t.key] ?? 0,
    offset: tiers
      .slice(0, i)
      .reduce((s, p) => s + (data.risk_distribution[p.key] ?? 0), 0),
  }));
  const departments = [...data.departments]
    .sort((a, b) => b.ai_positive_events - a.ai_positive_events)
    .slice(0, 5);
  const max = Math.max(1, ...departments.map((d) => d.ai_positive_events));
  return (
    <div className="dashboard-charts">
      <section className="chart-card" aria-labelledby="risk-chart-title">
        <div className="chart-heading">
          <h2 id="risk-chart-title">Risk distribution</h2>
          <span>CONTEXTS</span>
        </div>
        <p className="chart-subtitle">A contextual view of your AI exposure</p>
        <div className="donut-row">
          <div className="risk-donut">
            <svg
              viewBox="0 0 150 150"
              role="img"
              aria-label={`${total} usage contexts: ${segments.map((t) => `${t.value} ${t.label}`).join(", ")}`}
            >
              <circle
                cx="75"
                cy="75"
                r="56"
                fill="none"
                stroke="#f4f4f5"
                strokeWidth="24"
              />
              {total > 0 &&
                segments
                  .filter((t) => t.value > 0)
                  .map((t) => (
                    <circle
                      key={t.key}
                      cx="75"
                      cy="75"
                      r="56"
                      fill="none"
                      stroke={t.color}
                      strokeWidth="24"
                      strokeDasharray={`${Math.max(0, (t.value / total) * circumference - 2)} ${circumference}`}
                      strokeDashoffset={(-t.offset / total) * circumference}
                    />
                  ))}
            </svg>
            <div className="donut-label">
              <strong>{total.toLocaleString()}</strong>
              <span>usage contexts</span>
            </div>
          </div>
          <div className="chart-legend">
            {segments.map((t) => (
              <Link key={t.key} href={toRisk({ riskTiers: [t.key] })}>
                <i style={{ background: t.color }} />
                {t.label}
                <b>{t.value.toLocaleString()}</b>
              </Link>
            ))}
          </div>
        </div>
        <p className="chart-foot">
          Unresolved ≠ lower risk · Synthetic demo rules
        </p>
      </section>
      <section className="chart-card" aria-labelledby="department-chart-title">
        <div className="chart-heading">
          <h2 id="department-chart-title">Usage by department</h2>
          <span>AI EVENTS</span>
        </div>
        <p className="chart-subtitle">Where AI activity is happening</p>
        <div className="department-bars">
          {departments.map((d) => (
            <Link
              key={d.department}
              href={toInventory({
                departments: [d.department],
                aiDeterminations: ["ai"],
              })}
              className="department-bar"
            >
              <span title={d.department}>{d.department}</span>
              <span className="bar-track" aria-hidden="true">
                <i
                  style={{ width: `${(d.ai_positive_events / max) * 100}%` }}
                />
              </span>
              <b>{d.ai_positive_events.toLocaleString()}</b>
            </Link>
          ))}
        </div>
        <p className="chart-foot">
          {data.headline.ai_positive_events.toLocaleString()} AI events · Top{" "}
          {departments.length} of {data.departments.length} departments
        </p>
      </section>
      <Trend data={data} defs={data.scope.count_definitions} />
    </div>
  );
}
