import type { Metadata } from "next";
import BatchDetail from "@/features/data/BatchDetail";

export const metadata: Metadata = { title: "Dataset · Cyera" };

export default async function BatchPage({ params }: PageProps<"/data/[batchId]">) {
  const { batchId } = await params;
  return <BatchDetail batchId={batchId} />;
}
