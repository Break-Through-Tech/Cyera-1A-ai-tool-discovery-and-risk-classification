import type { Metadata } from "next";
import AssistantWorkspace from "@/features/assistant/AssistantWorkspace";
import ScopeBar from "@/features/scope/ScopeBar";
import { parseScope } from "@/lib/scope";

export const metadata: Metadata = { title: "Ask Shubham · Cyera" };

export default async function AssistantPage({
  searchParams,
}: PageProps<"/assistant">) {
  const scope = parseScope(await searchParams);
  return (
    <section>
      <header className="page-header">
        <div>
          <p className="eyebrow">Visibility. Context. Confidence.</p>
          <h1>Ask Shubham</h1>
          <p className="page-description">
            Your AI governance assistant. From a finding to understanding.
          </p>
        </div>
      </header>
      <div className="mt-6">
        <ScopeBar scope={scope} />
      </div>
      <AssistantWorkspace scope={scope} />
    </section>
  );
}
