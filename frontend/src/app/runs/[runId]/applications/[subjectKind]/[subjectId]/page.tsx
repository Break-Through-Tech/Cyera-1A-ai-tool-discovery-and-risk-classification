import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ApplicationDetail from "@/features/inventory/ApplicationDetail";

export const metadata: Metadata = { title: "Application · Cyera" };

const KINDS = ["tool", "candidate"] as const;

/** Only follow a back link to the inventory list, never to another site. */
function safeBack(back: string | string[] | undefined): string {
  const b = Array.isArray(back) ? back[0] : back;
  return b && (b === "/tools" || b.startsWith("/tools?")) ? b : "/tools";
}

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
      backHref={safeBack(back)}
    />
  );
}
