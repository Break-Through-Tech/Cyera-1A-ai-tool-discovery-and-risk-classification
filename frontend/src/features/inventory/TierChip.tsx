const TIER_CLASS: Record<string, string> = {
  High: "bg-risk-high-bg text-risk-high",
  Medium: "bg-risk-medium-bg text-risk-medium",
  Lower: "bg-risk-low-bg text-risk-low",
};

/** A usage-context tier. Risk colours are only used for risk data. */
export default function TierChip({ tier }: { tier: string | null }) {
  const t = tier ?? "unresolved";
  return (
    <span className={`rounded-sm px-1.5 py-0.5 text-xs ${TIER_CLASS[t] ?? "border border-dashed border-line-strong text-muted"}`}>
      {t === "unresolved" ? "Unresolved" : t}
    </span>
  );
}
