const tones: Record<string, string> = {
  High: "high",
  Medium: "medium",
  Low: "lower",
  Lower: "lower",
};
const labels: Record<string, string> = {
  unresolved: "Unresolved",
  not_assessed: "Not assessed",
};
export default function TierChip({ tier }: { tier: string | null }) {
  return (
    <span className={`tier-chip ${tones[tier ?? ""] ?? "unresolved"}`}>
      <span aria-hidden="true" />
      {!tier ? "Unresolved" : (labels[tier] ?? tier)}
    </span>
  );
}
