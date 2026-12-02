import PageHeader from "@/components/layout/PageHeader";
import type { Metadata } from "next";
import BatchTable from "@/features/data/BatchTable";
import UploadPanel from "@/features/data/UploadPanel";

export const metadata: Metadata = { title: "Data · Cyera" };

export default async function DataPage({ searchParams }: PageProps<"/data">) {
  const { page } = await searchParams;
  // ?page=2 → 2. Anything missing or invalid → 1.
  const pageNumber = Math.max(1, Number.parseInt(String(page ?? "1"), 10) || 1);

  return (
    <section>
      <PageHeader
        title="Data & analysis"
        description="Turn enterprise activity into a traceable governance assessment."
        dataPage
      />
      <div className="mt-6">
        <UploadPanel />
      </div>
      <div className="mt-6">
        <BatchTable page={pageNumber} />
      </div>
    </section>
  );
}
