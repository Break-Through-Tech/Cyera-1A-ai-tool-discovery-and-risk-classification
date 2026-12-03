import { humanize } from "@/lib/format/labels";
import { explain } from "@/lib/format/reasons";

/** A labelled value in a <dl>. */
export function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5">{children}</dd>
    </div>
  );
}

/** The raw backend code, small and quiet, next to its explanation. */
export function Code({ code }: { code: string | null | undefined }) {
  if (!code) return null;
  return <code className="ml-1 rounded-sm bg-canvas px-1 text-xs text-faint">{code}</code>;
}

/** A reason code with its plain explanation and the raw code. */
export function Reason({ code }: { code: string | null | undefined }) {
  if (!code) return null;
  return (
    <span className="text-sm text-muted">
      {explain(code) ?? humanize(code)}
      <Code code={code} />
    </span>
  );
}
