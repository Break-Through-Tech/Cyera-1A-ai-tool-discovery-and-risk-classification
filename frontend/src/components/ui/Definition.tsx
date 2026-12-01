// "What counts" disclosure showing the backend's own definition of a number
// (scope.count_definitions). Never paraphrase it: the backend text is the contract.
export default function Definition({ text, label = "What counts" }: { text?: string; label?: string }) {
  if (!text) return null;
  return (
    <details className="mt-2 text-xs text-muted">
      <summary className="cursor-pointer text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
        {label}
      </summary>
      <p className="mt-1 leading-relaxed">{text}</p>
    </details>
  );
}
