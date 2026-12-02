const tones: Record<string, string> = {
  High: "high",
  Medium: "medium",
  Lower: "lower",
};
export default function TierChip({ tier }: { tier: string | null }) {
  return (
    <span className={`tier-chip ${tones[tier ?? ""] ?? "unresolved"}`}>
      <span aria-hidden="true" />
      {!tier || tier === "unresolved" ? "Unresolved" : tier}
    </span>
  );
}
