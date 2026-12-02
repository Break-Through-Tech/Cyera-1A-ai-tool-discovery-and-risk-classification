import PageHeader from "@/components/layout/PageHeader";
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
      <PageHeader
        title="Risk assessments"
        description="Understand risk in context. Investigate the evidence behind each finding."
      />
      <div className="mt-6">
        <ScopeBar scope={scope} />
      </div>
      <RiskFindings scope={scope} filters={filters} />
    </section>
  );
}
