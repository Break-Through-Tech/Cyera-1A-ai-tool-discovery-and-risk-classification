import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ContextDetail from "@/features/risk/ContextDetail";
import { safeBack } from "@/lib/backLink";

export const metadata: Metadata = { title: "Usage context · Cyera" };

export default async function ContextPage({
  params,
  searchParams,
}: PageProps<"/runs/[runId]/contexts/[contextId]">) {
  const { runId, contextId } = await params;
  // The backend's context ID is the context number returned by the lists.
  if (!/^[1-9]\d*$/.test(contextId)) notFound();
  const { back } = await searchParams;

  return (
    <ContextDetail
      runId={decodeURIComponent(runId)}
      contextNumber={Number(contextId)}
      backHref={safeBack(back, "/risk")}
    />
  );
}
