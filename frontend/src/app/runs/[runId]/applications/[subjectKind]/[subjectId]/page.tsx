import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ApplicationDetail from "@/features/inventory/ApplicationDetail";
import { safeBack } from "@/lib/backLink";

export const metadata: Metadata = { title: "Application · Cyera" };

const KINDS = ["tool", "candidate"] as const;

export default async function ApplicationPage({
  params,
  searchParams,
}: PageProps<"/runs/[runId]/applications/[subjectKind]/[subjectId]">) {
  const { runId, subjectKind, subjectId } = await params;
  const kind = KINDS.find((k) => k === subjectKind);
  if (!kind) notFound();
  const { back } = await searchParams;

  return (
    <ApplicationDetail
      runId={decodeURIComponent(runId)}
      subjectKind={kind}
      subjectId={decodeURIComponent(subjectId)}
      backHref={safeBack(back, "/tools")}
    />
  );
}
