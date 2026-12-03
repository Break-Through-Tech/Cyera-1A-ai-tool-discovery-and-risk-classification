export default function StatusBadge({
  children,
  tone = "neutral",
}: {
  children: React.ReactNode;
  tone?: "neutral" | "accent";
}) {
  return <span className={`status-badge ${tone}`}>{children}</span>;
}
