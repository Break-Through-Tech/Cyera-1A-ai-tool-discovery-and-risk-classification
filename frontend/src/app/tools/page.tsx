import type { Metadata } from "next";
import ScopeBar from "@/features/scope/ScopeBar";
import { parseScope } from "@/lib/scope";

export const metadata: Metadata = { title: "AI Inventory · Cyera" };

export default async function ToolsPage({ searchParams }: PageProps<"/tools">) {
  const scope = parseScope(await searchParams);
  return (
    <section>
      <h1 className="text-2xl font-bold">AI Inventory</h1>
      <p className="mt-2 text-sm text-muted">Discovered applications and their AI determination will appear here.</p>
      <div className="mt-6">
        <ScopeBar scope={scope} />
      </div>
    </section>
  );
}
