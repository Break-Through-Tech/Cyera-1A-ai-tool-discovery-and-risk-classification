import Link from "next/link";
import Icon, { type IconName } from "@/components/ui/Icon";
const prompts: { title: string; copy: string; href: string; icon: IconName }[] =
  [
    {
      title: "Understand your AI footprint",
      copy: "Explore discovered tools and how they were classified.",
      href: "/tools",
      icon: "tools",
    },
    {
      title: "Investigate a finding",
      copy: "Review flagged usage contexts and their supporting facts.",
      href: "/risk?flagged=true",
      icon: "shield",
    },
    {
      title: "Follow the evidence",
      copy: "Open a completed dataset to trace its analysis and results.",
      href: "/data",
      icon: "file",
    },
  ];
export default function AssistantPreview({
  compact = false,
}: {
  compact?: boolean;
}) {
  return (
    <div className={`assistant-workspace ${compact ? "compact" : ""}`}>
      <div className="assistant-intro">
        <span className="assistant-avatar">
          <Icon name="sparkles" width={30} height={30} />
        </span>
        <div>
          <p className="eyebrow">From findings to understanding</p>
          <h2>Let’s make sense of your AI activity.</h2>
          <p>
            Explore your tools, investigate risk, and follow the evidence behind
            each finding.
          </p>
        </div>
      </div>
      <div className="assistant-prompts">
        {prompts.map((p) => (
          <Link href={p.href} className="assistant-prompt" key={p.title}>
            <Icon name={p.icon} />
            <h3>{p.title}</h3>
            <p>{p.copy}</p>
            <span>
              Explore findings <Icon name="arrow" />
            </span>
          </Link>
        ))}
      </div>
      <div className="assistant-notice">
        <Icon name="shield" />
        <p>
          <b>Your findings remain the source of truth.</b>
          <br />
          Answers will need to cite the selected analysis and its stored
          evidence.
        </p>
      </div>
      <div className="assistant-composer">
        <span className="preview-badge">Not connected yet</span>
        <h3>Assistant conversations are coming next</h3>
        <p>
          The assistant service isn’t available in this version. You can
          investigate findings using the links above.
        </p>
        <label
          htmlFor={compact ? "assistant-draft-panel" : "assistant-draft-page"}
        >
          Ask about your findings
        </label>
        <div className="composer-row">
          <input
            id={compact ? "assistant-draft-panel" : "assistant-draft-page"}
            placeholder="What should I investigate first?"
            disabled
          />
          <button
            className="ui-button primary"
            disabled
            aria-label="Send question — assistant unavailable"
          >
            <Icon name="arrow" />
          </button>
        </div>
      </div>
    </div>
  );
}
