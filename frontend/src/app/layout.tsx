import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import AppShell from "@/components/layout/AppShell";
import Providers from "./providers";
const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
export const metadata: Metadata = {
  title: "Cyera · AI Tool Governance",
  description:
    "Discover AI tools in enterprise activity and review their risk.",
};
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} h-full antialiased`}>
      <head>
        {process.env.CYERA_HAFFER_TRIAL === "1" && (
          <style>{`
            @font-face {
              font-family: "Haffer Uprights VF";
              src: url("/fonts/local/HafferCollectionVF-TRIAL.ttf") format("truetype");
              font-weight: 100 1000;
              font-style: normal;
              font-display: swap;
            }
          `}</style>
        )}
      </head>
      <body className="min-h-full font-sans text-ink">
        <Providers>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}
