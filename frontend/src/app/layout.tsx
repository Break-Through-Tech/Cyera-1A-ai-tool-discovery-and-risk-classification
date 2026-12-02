import type { Metadata } from "next";
import { Arimo } from "next/font/google";
import "./globals.css";
import { Suspense } from "react";
import TopNav, { TopNavWithScope } from "@/components/layout/TopNav";
import BackendStatus from "@/components/layout/BackendStatus";
import Providers from "./providers";

const arimo = Arimo({
  variable: "--font-arimo",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Cyera · AI Tool Governance",
  description: "Discover AI tools in enterprise activity and review their risk.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${arimo.variable} h-full antialiased`}>
      <body className="min-h-full bg-canvas font-sans text-ink">
        <Providers>
          {/* useSearchParams needs Suspense; the fallback is the same nav without scope. */}
          <Suspense fallback={<TopNav />}>
            <TopNavWithScope />
          </Suspense>
          <main className="mx-auto w-full max-w-300 px-6 py-7">
            <BackendStatus />
            {children}
          </main>
        </Providers>
      </body>
    </html>
  );
}