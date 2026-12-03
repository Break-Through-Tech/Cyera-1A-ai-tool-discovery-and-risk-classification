"use client";
import {
  createContext,
  Suspense,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import Icon from "@/components/ui/Icon";
import TopNav, { TopNavWithScope } from "./TopNav";
import BackendStatus, { BackendStatusLabel } from "./BackendStatus";
import AssistantWorkspace from "@/features/assistant/AssistantWorkspace";
const AssistantContext = createContext<() => void>(() => {});
export const useOpenAssistant = () => useContext(AssistantContext);
export default function AppShell({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobile = useRef<HTMLDialogElement>(null);
  const assistant = useRef<HTMLDialogElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();
  const current =
    pathname === "/overview"
      ? "Overview"
      : pathname.startsWith("/data")
        ? "Data & analysis"
        : pathname === "/tools"
          ? "Tools"
          : pathname === "/assistant"
            ? "Ask Shubham"
            : pathname === "/events"
              ? "Activity events"
              : pathname.includes("/applications/")
                ? "Application details"
                : pathname.includes("/contexts/")
                  ? "Usage context"
                  : "Risk assessments";
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 801px)");
    const change = () => {
      if (mq.matches) mobile.current?.close();
    };
    mq.addEventListener("change", change);
    return () => mq.removeEventListener("change", change);
  }, []);
  const branding = (
    <>
      <Link href="/overview" className="brand" aria-label="Cyera overview">
        <Image
          src="/cyera-logo.png"
          alt="Cyera"
          width={857}
          height={210}
          className="brand-logo"
          unoptimized
        />
      </Link>
    </>
  );
  return (
    <AssistantContext.Provider value={() => assistant.current?.showModal()}>
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <div className={`app-shell ${collapsed ? "is-collapsed" : ""}`}>
        <aside className="sidebar" aria-label="Workspace sidebar">
          <div className="sidebar-header">
            {branding}
            <button
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-expanded={!collapsed}
              aria-controls="workspace-navigation"
              onClick={() => setCollapsed((v) => !v)}
              className="sidebar-toggle"
            >
              <Icon name="panel" />
            </button>
          </div>
          <div className="workspace-label">
            <Icon name="shield" />
            <div>
              <b>AI Governance</b>
              <small>Enterprise workspace</small>
            </div>
          </div>
          <p className="sidebar-caption">Workspace</p>
          <div id="workspace-navigation">
            <Suspense fallback={<TopNav />}>
              <TopNavWithScope />
            </Suspense>
          </div>
          <div className="sidebar-bottom">
            <p className="sidebar-note">
              Evidence-led governance
              <br />
              Risk assessed in context
            </p>
            <div className="workspace-profile">
              <span className="workspace-avatar">
                <Icon name="shield" />
              </span>
              <div>
                <b>Analyst workspace</b>
                <small>Local environment</small>
              </div>
            </div>
          </div>
        </aside>
        <div className="workspace-main">
          <header className="workspace-topbar">
            <button
              ref={toggle}
              aria-label="Open navigation"
              aria-expanded={mobileOpen}
              className="mobile-toggle icon-button"
              onClick={() => {
                mobile.current?.showModal();
                setMobileOpen(true);
              }}
            >
              <Icon name="menu" />
            </button>
            <div className="breadcrumb">
              <span>Workspace</span>
              <span>/</span>
              <span>AI Governance</span>
              <span>/</span>
              <b>{current}</b>
            </div>
            <BackendStatusLabel />
          </header>
          <main id="main-content" tabIndex={-1} className="workspace-content">
            <BackendStatus />
            {children}
            <footer className="workspace-footer">
              <span>Risk is assessed per usage context, not per tool.</span>
              <span>Evidence-led governance</span>
            </footer>
          </main>
        </div>
      </div>
      <dialog
        ref={mobile}
        className="mobile-navigation"
        aria-label="Workspace navigation"
        onClose={() => {
          setMobileOpen(false);
          toggle.current?.focus();
        }}
        onClick={(e) => {
          if (
            e.target === mobile.current ||
            (e.target instanceof HTMLElement && e.target.closest("a"))
          )
            mobile.current?.close();
        }}
      >
        <div className="sidebar-header">
          {branding}
          <button
            className="icon-button"
            aria-label="Close navigation"
            onClick={() => mobile.current?.close()}
          >
            <Icon name="close" />
          </button>
        </div>
        <Suspense fallback={<TopNav />}>
          <TopNavWithScope onNavigate={() => mobile.current?.close()} />
        </Suspense>
      </dialog>
      <dialog
        ref={assistant}
        className="assistant-drawer"
        aria-labelledby="assistant-dialog-title"
        onClick={(e) => {
          if (
            e.target === assistant.current ||
            (e.target instanceof HTMLElement && e.target.closest("a"))
          )
            assistant.current?.close();
        }}
      >
        <header className="drawer-header">
          <div>
            <p className="eyebrow">Governance assistant</p>
            <h2 id="assistant-dialog-title">Ask Shubham</h2>
          </div>
          <button
            className="icon-button"
            aria-label="Close assistant"
            onClick={() => assistant.current?.close()}
          >
            <Icon name="close" />
          </button>
        </header>
        <div className="drawer-body">
          <Suspense fallback={null}>
            <AssistantWorkspace compact />
          </Suspense>
          <Link
            className="ui-button"
            href="/assistant"
            onClick={() => assistant.current?.close()}
          >
            Open assistant workspace <Icon name="arrow" />
          </Link>
        </div>
      </dialog>
    </AssistantContext.Provider>
  );
}
