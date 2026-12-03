import PageHeader from "@/components/layout/PageHeader";
import type { Metadata } from "next";
import OverviewFindings from "@/features/overview/OverviewFindings";
import ScopeBar from "@/features/scope/ScopeBar";
import { parseScope } from "@/lib/scope";

export const metadata: Metadata = { title: "Overview · Cyera" };

export default async function OverviewPage({
  searchParams,
}: PageProps<"/overview">) {
  const scope = parseScope(await searchParams);
  return (
    <section>
      <PageHeader
        title="AI governance overview"
        description="Understand your AI footprint. Focus on what needs attention."
      />
      <div className="mt-6">
        <ScopeBar scope={scope} />
      </div>
      <div className="mt-4">
        <OverviewFindings scope={scope} />
      </div>
    </section>
  );
}
