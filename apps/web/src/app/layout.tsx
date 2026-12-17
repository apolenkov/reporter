import "../styles/app.css";

import type { Metadata } from "next";
import { Literata, Onest } from "next/font/google";
import { getLocale } from "next-intl/server";
import type { ReactNode } from "react";
import type { JSX } from "react";

import { WebVitalsReporter } from "../features/telemetry/ui/web-vitals-reporter";
import { resolveLocale } from "../i18n/config";
import { messagesForLocale } from "../i18n/messages";
import { I18nProvider } from "../i18n/provider";
import { TRPCProvider } from "../shared/lib/trpc/trpc-provider";
import { getOrgPublic } from "../shared/server/organization/get-org-public";
import { QueryErrorBoundary } from "../shared/ui/auth-runtime/error-boundary";

type RootLayoutProps = Readonly<{
  children: ReactNode;
}>;

// Literata is a warm serif with Cyrillic and Latin subsets; Fraunces ships
// latin/latin-ext/vietnamese only, so Russian headings would fall back.
const literata = Literata({
  display: "swap",
  subsets: ["cyrillic", "latin"],
  variable: "--font-literata",
});
const onest = Onest({
  display: "swap",
  subsets: ["cyrillic", "latin"],
  variable: "--font-onest",
});

// Titles resolve server-side through the Metadata API so the document title is
// correct on first paint and shareable links carry a real title.
export async function generateMetadata(): Promise<Metadata> {
  const [{ fullName: name }, locale] = await Promise.all([
    getOrgPublic(),
    getLocale().then(resolveLocale),
  ]);
  return {
    title: { default: name, template: `%s · ${name}` },
    description: messagesForLocale(locale).common.metadata.description,
  };
}

export default async function RootLayout({ children }: RootLayoutProps): Promise<JSX.Element> {
  const locale = resolveLocale(await getLocale());
  return (
    <html
      lang={locale}
      suppressHydrationWarning
      className={`${literata.variable} ${onest.variable}`}
    >
      <body className="min-h-svh bg-background font-sans antialiased tracking-[-0.01em]">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-[var(--radius-pill)] focus:bg-[var(--color-primary)] focus:px-4 focus:py-2 focus:text-[var(--color-primary-foreground)] focus:outline-none"
        >
          {messagesForLocale(locale).common.skipToContent}
        </a>
        <I18nProvider initialLocale={locale}>
          <TRPCProvider>
            <QueryErrorBoundary>{children}</QueryErrorBoundary>
          </TRPCProvider>
        </I18nProvider>
        <WebVitalsReporter />
      </body>
    </html>
  );
}
