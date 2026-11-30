import type { Metadata } from "next";

export const metadata: Metadata = { title: "AI Inventory · Cyera" };

export default function ToolsPage() {
  return (
    <section>
      <h1 className="text-2xl font-bold">AI Inventory</h1>
      <p className="mt-2 text-sm text-muted">Discovered applications and their AI determination will appear here.</p>
    </section>
  );
}
