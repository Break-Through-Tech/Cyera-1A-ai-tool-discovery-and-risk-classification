"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useId, useState } from "react";
import { aiLabel, identityLabel } from "@/lib/format/labels";
import {
  AI_DETERMINATIONS,
  EMPTY_INVENTORY_FILTERS,
  IDENTITY_OUTCOMES,
  hasInventoryFilters,
  withInventoryFilters,
  type InventoryFilters,
} from "./filters";

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

/** Search and inventory filters. Every change updates the URL and returns to page 1. */
export default function InventoryFilterBar({ filters }: { filters: InventoryFilters }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const go = (next: Partial<InventoryFilters>) =>
    router.push(
      `${pathname}${withInventoryFilters(searchParams, { ...filters, ...next, page: 1 })}`,
      { scroll: false },
    );

  const toggle = (values: string[], value: string) =>
    values.includes(value) ? values.filter((v) => v !== value) : [...values, value];

  return (
    <section aria-label="Inventory filters" className="flex flex-wrap items-start gap-x-8 gap-y-4 text-sm">
      <Search
        key={filters.application ?? ""}
        value={filters.application}
        onApply={(application) => go({ application })}
      />

      <fieldset>
        <legend className="text-xs text-muted">AI determination</legend>
        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
          {AI_DETERMINATIONS.map((v) => (
            <label key={v} className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={filters.aiDeterminations.includes(v)}
                onChange={() => go({ aiDeterminations: toggle(filters.aiDeterminations, v) })}
                className="accent-accent-strong"
              />
              {aiLabel(v)}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="text-xs text-muted">Identity</legend>
        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
          {IDENTITY_OUTCOMES.map((v) => (
            <label key={v} className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={filters.identityOutcomes.includes(v)}
                onChange={() => go({ identityOutcomes: toggle(filters.identityOutcomes, v) })}
                className="accent-accent-strong"
              />
              {identityLabel(v)}
            </label>
          ))}
        </div>
      </fieldset>

      {(filters.departments.length > 0 || filters.categories.length > 0) && (
        <div className="w-full">
          <p className="text-xs text-muted">Also filtered by</p>
          <ul className="mt-1 flex flex-wrap gap-2">
            {filters.departments.map((d) => (
              <Chip key={`d:${d}`} label={`Department: ${d}`} onRemove={() => go({ departments: filters.departments.filter((v) => v !== d) })} />
            ))}
            {filters.categories.map((c) => (
              <Chip key={`c:${c}`} label={`Category: ${CATEGORY_OUTCOMES[c] ?? c}`} onRemove={() => go({ categories: filters.categories.filter((v) => v !== c) })} />
            ))}
          </ul>
        </div>
      )}

      {hasInventoryFilters(filters) && (
        <button
          type="button"
          onClick={() => go(EMPTY_INVENTORY_FILTERS)}
          className={`self-end rounded-md border border-line-strong px-3 py-1.5 hover:bg-surface-raised ${focusRing}`}
        >
          Clear filters
        </button>
      )}
    </section>
  );
}

function Search({ value, onApply }: { value: string | null; onApply: (v: string | null) => void }) {
  const id = useId();
  const [text, setText] = useState(value ?? "");
  const trimmed = text.trim();

  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        onApply(trimmed || null);
      }}
    >
      <label htmlFor={id} className="text-xs text-muted">Application name or domain</label>
      <div className="mt-1 flex gap-2">
        <input
          id={id}
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="e.g. chatgpt"
          className={`w-56 rounded-md border border-line-strong bg-canvas px-2 py-1 placeholder:text-faint ${focusRing}`}
        />
        <button
          type="submit"
          disabled={trimmed === (value ?? "")}
          className={`rounded-md border border-line-strong px-3 py-1 hover:bg-surface-raised disabled:opacity-40 ${focusRing}`}
        >
          Search
        </button>
      </div>
    </form>
  );
}

const CATEGORY_OUTCOMES: Record<string, string> = {
  unresolved: "Unresolved",
  inapplicable: "Not applicable",
};

function Chip({ label, onRemove }: { label: string; onRemove: () => void }) {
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
