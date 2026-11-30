import type { Metadata } from "next";

export const metadata: Metadata = { title: "Data · Cyera" };

export default function DataPage() {
  return (
    <section>
      <h1 className="text-2xl font-bold">Data</h1>
      <p className="mt-2 text-sm text-muted">Uploaded datasets and analysis runs will appear here.</p>
    </section>
  );
}
