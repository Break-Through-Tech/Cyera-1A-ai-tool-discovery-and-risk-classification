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
      <h1 className="text-2xl font-bold">Data</h1>
      <p className="mt-2 text-sm text-muted">
        Uploaded activity datasets and the status of their latest analysis.
      </p>
      <div className="mt-6">
        <UploadPanel />
      </div>
      <div className="mt-6">
        <BatchTable page={pageNumber} />
      </div>
    </section>
  );
}
