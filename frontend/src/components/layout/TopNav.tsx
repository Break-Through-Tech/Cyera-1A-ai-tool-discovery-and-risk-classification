"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { SCOPE_KEYS } from "@/lib/scope";
import Icon, { type IconName } from "@/components/ui/Icon";
const tabs: {
  href: string;
  label: string;
  icon: IconName;
  findings: boolean;
}[] = [
  { href: "/overview", label: "Overview", icon: "overview", findings: true },
  { href: "/tools", label: "Tools", icon: "tools", findings: true },
  { href: "/risk", label: "Risk assessments", icon: "shield", findings: true },
  { href: "/data", label: "Data & analysis", icon: "data", findings: false },
  {
    href: "/assistant",
    label: "Ask Shubham",
    icon: "sparkles",
    findings: true,
  },
];
export function TopNavWithScope({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const kept = new URLSearchParams();
  if (pathname !== "/data" && !pathname.startsWith("/data/"))
    for (const key of SCOPE_KEYS)
      params.getAll(key).forEach((v) => kept.append(key, v));
  const s = kept.toString();
  return <TopNav scopeSearch={s ? `?${s}` : ""} onNavigate={onNavigate} />;
}
export default function TopNav({
  scopeSearch = "",
  onNavigate,
}: {
  scopeSearch?: string;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  return (
    <nav aria-label="Workspace" className="workspace-nav">
      <ul>
        {tabs.map((tab) => {
          const active =
            pathname === tab.href ||
            pathname.startsWith(`${tab.href}/`) ||
            (tab.href === "/tools" && /\/applications\//.test(pathname)) ||
            (tab.href === "/risk" &&
              (/\/contexts\//.test(pathname) || pathname === "/events"));
          return (
            <li key={tab.href}>
              <Link
                href={tab.href + (tab.findings ? scopeSearch : "")}
                aria-current={active ? "page" : undefined}
                title={tab.label}
                onClick={onNavigate}
              >
                <Icon name={tab.icon} />
                <span className="nav-label">{tab.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
