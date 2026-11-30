import type { Metadata } from "next";

export const metadata: Metadata = { title: "Risk · Cyera" };

export default function RiskPage() {
  return (
    <section>
      <h1 className="text-2xl font-bold">Risk</h1>
      <p className="mt-2 text-sm text-muted">Flagged usage contexts and their reasons will appear here.</p>
    </section>
  );
}
