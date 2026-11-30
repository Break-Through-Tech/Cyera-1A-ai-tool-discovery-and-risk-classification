import type { Metadata } from "next";

export const metadata: Metadata = { title: "Overview · Cyera" };

export default function OverviewPage() {
  return (
    <section>
      <h1 className="text-2xl font-bold">Overview</h1>
      <p className="mt-2 text-sm text-muted">Headline metrics and risk distribution will appear here.</p>
    </section>
  );
}
