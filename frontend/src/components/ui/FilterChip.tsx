const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

/** An active filter the analyst can see and remove. Render inside a <ul>. */
export default function FilterChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <li className="flex items-center gap-2 rounded-md border border-line-strong px-2 py-1">
      <span>{label}</span>
      <button
        type="button"
        aria-label={`Remove ${label}`}
        onClick={onRemove}
        className={`text-muted hover:text-ink ${focusRing}`}
      >
        ✕
      </button>
    </li>
  );
}
