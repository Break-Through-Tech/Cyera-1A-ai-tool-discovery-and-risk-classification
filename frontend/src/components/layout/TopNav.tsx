"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { SCOPE_KEYS } from "@/lib/scope";
import { BackendStatusLabel } from "./BackendStatus";

// Findings tabs share one scope; moving between them keeps it.
const tabs = [
  { href: "/overview", label: "Overview", findings: true },
  { href: "/data", label: "Data", findings: false },
  { href: "/tools", label: "AI Inventory", findings: true },
  { href: "/risk", label: "Risk", findings: true },
];
const FINDINGS_PATHS = tabs.filter((t) => t.findings).map((t) => t.href);

/** Reads the current scope from the URL. Must sit inside <Suspense> (see layout). */
export function TopNavWithScope() {
  const pathname = usePathname();
  const params = useSearchParams();
  let scopeSearch = "";
  if (FINDINGS_PATHS.includes(pathname)) {
    const kept = new URLSearchParams();
    for (const key of SCOPE_KEYS) params.getAll(key).forEach((v) => kept.append(key, v));
    const s = kept.toString();
    scopeSearch = s ? `?${s}` : "";
  }
  return <TopNav scopeSearch={scopeSearch} />;
}

export default function TopNav({ scopeSearch = "" }: { scopeSearch?: string }) {
  const pathname = usePathname();

  return (
    <header className="border-b border-line">
      <nav
        aria-label="Main"
        className="mx-auto flex w-full max-w-300 flex-wrap items-center gap-x-9 gap-y-2 px-6 py-3 sm:h-14 sm:flex-nowrap sm:py-0"
      >
        <Link href="/overview" className="flex shrink-0 items-center gap-[9px]">
          <span
            aria-hidden="true"
            className="size-[22px] rounded-md bg-linear-to-r from-accent to-accent-strong"
          />
          <span className="text-base font-bold tracking-[0.14em]">CYERA</span>
        </Link>

        {/* Right edge: beside the logo on narrow screens, after the tabs on desktop. */}
        <div className="ml-auto sm:order-last">
          <BackendStatusLabel />
        </div>

        {/* Under 640px: full-width second row below the logo. 640px and up: inline, as on desktop. */}
        <ul className="flex w-full flex-wrap items-center gap-x-6 gap-y-1 sm:w-auto sm:flex-nowrap">
          {tabs.map((tab) => {
            const active =
              pathname === tab.href ||
              pathname.startsWith(`${tab.href}/`) ||
              // Run-pinned application details belong to the AI Inventory tab.
              (tab.href === "/tools" && /^\/runs\/[^/]+\/applications\//.test(pathname)) ||
              // Run-pinned context details and event drill-downs belong to the Risk tab.
              (tab.href === "/risk" && (/^\/runs\/[^/]+\/contexts\//.test(pathname) || pathname === "/events"));
            return (
              <li key={tab.href} className="shrink-0">
                <Link
                  href={tab.findings ? `${tab.href}${scopeSearch}` : tab.href}
                  aria-current={active ? "page" : undefined}
                  className={`block border-b-2 py-1.5 text-[13px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                    active
                      ? "border-accent font-bold text-ink"
                      : "border-transparent text-muted hover:text-ink"
                  }`}
                >
                  {tab.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </header>
  );
}