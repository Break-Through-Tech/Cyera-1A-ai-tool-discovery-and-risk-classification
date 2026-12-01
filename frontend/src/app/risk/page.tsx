import type { Metadata } from "next";
import ScopeBar from "@/features/scope/ScopeBar";
import { parseScope } from "@/lib/scope";

export const metadata: Metadata = { title: "Risk · Cyera" };

export default async function RiskPage({ searchParams }: PageProps<"/risk">) {
  const scope = parseScope(await searchParams);
  return (
    <section>
      <h1 className="text-2xl font-bold">Risk</h1>
      <p className="mt-2 text-sm text-muted">Flagged usage contexts and their reasons will appear here.</p>
      <div className="mt-6">
        <ScopeBar scope={scope} />
      </div>
    </section>
  );
}
