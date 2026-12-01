import type { Metadata } from "next";
import { parseRiskFilters } from "@/features/risk/filters";
import RiskFindings from "@/features/risk/RiskFindings";
import ScopeBar from "@/features/scope/ScopeBar";
import { parseScope } from "@/lib/scope";

export const metadata: Metadata = { title: "Risk · Cyera" };

export default async function RiskPage({ searchParams }: PageProps<"/risk">) {
  const params = await searchParams;
  const scope = parseScope(params);
  const filters = parseRiskFilters(params);
  return (
    <section>
      <h1 className="text-2xl font-bold">Risk</h1>
      <p className="mt-2 text-sm text-muted">
        Usage contexts of AI tools: who used a tool, for what and with which data, and the tier the synthetic demo rules gave that use. Tiers describe a context, not the tool as a whole.
      </p>
      <div className="mt-6">
        <ScopeBar scope={scope} />
      </div>
      <RiskFindings scope={scope} filters={filters} />
    </section>
  );
}
