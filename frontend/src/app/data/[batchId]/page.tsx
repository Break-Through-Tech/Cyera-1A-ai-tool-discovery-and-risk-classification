import type { Metadata } from "next";
import BatchDetail from "@/features/data/BatchDetail";

export const metadata: Metadata = { title: "Dataset · Cyera" };

export default async function BatchPage({
  params,
  searchParams,
}: PageProps<"/data/[batchId]">) {
  const { batchId } = await params;
  const { history } = await searchParams;
  // ?history=2 → 2. Anything missing or invalid → 1.
  const historyPage = Math.max(1, Number.parseInt(String(history ?? "1"), 10) || 1);
  return <BatchDetail batchId={batchId} historyPage={historyPage} />;
}
