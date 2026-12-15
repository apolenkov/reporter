import "../styles/app.css";

import type { Metadata } from "next";
import { Fraunces, Onest } from "next/font/google";
import type { ReactNode } from "react";
import type { JSX } from "react";

import { WebVitalsReporter } from "../features/telemetry/ui/web-vitals-reporter";
import { TRPCProvider } from "../shared/lib/trpc/trpc-provider";
import { getOrgPublic } from "../shared/server/organization/get-org-public";
import { QueryErrorBoundary } from "../shared/ui/auth-runtime/error-boundary";

type RootLayoutProps = Readonly<{
  children: ReactNode;
}>;

const fraunces = Fraunces({
  display: "swap",
  subsets: ["latin"],
  variable: "--font-fraunces",
});
const onest = Onest({
  display: "swap",
  subsets: ["cyrillic", "latin"],
  variable: "--font-onest",
});

// Titles resolve server-side through the Metadata API so the document title is
// correct on first paint and shareable links carry a real title.
export async function generateMetadata(): Promise<Metadata> {
  const { fullName: name } = await getOrgPublic();
  return {
    title: { default: name, template: `%s · ${name}` },
    description: "Weekly status reporting for a software department.",
  };
}

export default function RootLayout({ children }: RootLayoutProps): JSX.Element {
  return (
    <html lang="en" suppressHydrationWarning className={`${fraunces.variable} ${onest.variable}`}>
      <body className="min-h-svh bg-background font-sans antialiased tracking-[-0.01em]">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-[var(--radius-pill)] focus:bg-[var(--color-primary)] focus:px-4 focus:py-2 focus:text-[var(--color-primary-foreground)] focus:outline-none"
        >
          Skip to content
        </a>
        <TRPCProvider>
          <QueryErrorBoundary>{children}</QueryErrorBoundary>
        </TRPCProvider>
        <WebVitalsReporter />
      </body>
    </html>
  );
}
