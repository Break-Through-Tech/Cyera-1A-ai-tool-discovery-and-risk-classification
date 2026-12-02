import type { Metadata } from "next";
import AssistantPreview from "@/features/assistant/AssistantPreview";
export const metadata: Metadata = { title: "Ask Shubham · Cyera" };
export default function AssistantPage() {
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
        <span className="preview-badge">Preview · not connected</span>
      </header>
      <AssistantPreview />
    </section>
  );
}
