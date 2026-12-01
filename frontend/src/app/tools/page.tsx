import type { Metadata } from "next";
import ApplicationList from "@/features/inventory/ApplicationList";
import InventoryFilterBar from "@/features/inventory/InventoryFilterBar";
import { parseInventoryFilters } from "@/features/inventory/filters";
import ScopeBar from "@/features/scope/ScopeBar";
import { parseScope } from "@/lib/scope";

export const metadata: Metadata = { title: "AI Inventory · Cyera" };

export default async function ToolsPage({ searchParams }: PageProps<"/tools">) {
  const params = await searchParams;
  const scope = parseScope(params);
  const filters = parseInventoryFilters(params);
  return (
    <section>
      <h1 className="text-2xl font-bold">AI Inventory</h1>
      <p className="mt-2 text-sm text-muted">
        Every application seen in the selected data, whether the analysis found it uses AI, and how it was identified.
      </p>
      <div className="mt-6">
        <ScopeBar scope={scope} />
      </div>
      <div className="mt-4 rounded-lg border border-line bg-surface px-5 py-4">
        <InventoryFilterBar filters={filters} />
      </div>
      <div className="mt-4">
        <ApplicationList scope={scope} filters={filters} />
      </div>
    </section>
  );
}
