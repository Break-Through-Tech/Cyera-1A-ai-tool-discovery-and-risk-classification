"use client";
import Link from "next/link";
import Icon from "@/components/ui/Icon";
import { useOpenAssistant } from "./AppShell";
export default function PageHeader({
  title,
  description,
  dataPage = false,
}: {
  title: string;
  description: string;
  dataPage?: boolean;
}) {
  const open = useOpenAssistant();
  return (
    <header className="page-header">
      <div>
        <p className="eyebrow">Visibility. Context. Confidence.</p>
        <h1>{title}</h1>
        <p className="page-description">{description}</p>
      </div>
      <div className="page-actions">
        {!dataPage && (
          <Link href="/data" className="ui-button">
            <Icon name="upload" />
            Upload dataset
          </Link>
        )}
        <button
          className="ui-button primary"
          onClick={open}
          aria-haspopup="dialog"
        >
          <Icon name="sparkles" />
          Ask Shubham
        </button>
      </div>
    </header>
  );
}
