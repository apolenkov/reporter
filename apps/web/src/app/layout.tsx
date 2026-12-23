import "../styles/app.css";

import type { Metadata } from "next";
import { Onest } from "next/font/google";
import { getLocale } from "next-intl/server";
import type { ReactNode } from "react";
import type { JSX } from "react";

import { WebVitalsReporter } from "../features/telemetry/ui/web-vitals-reporter";
import { resolveLocale } from "../i18n/config";
import { messagesForLocale } from "../i18n/messages";
import { I18nProvider } from "../i18n/provider";
import { SkipToContentLink } from "../i18n/skip-to-content-link";
import { TRPCProvider } from "../shared/lib/trpc/trpc-provider";
import { getOrgPublic } from "../shared/server/organization/get-org-public";
import { QueryErrorBoundary } from "../shared/ui/auth-runtime/error-boundary";
import { ThemeProvider } from "../theme/provider";
import { readRequestTheme } from "../theme/server-theme";

type RootLayoutProps = Readonly<{
  children: ReactNode;
}>;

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
  const [locale, theme] = await Promise.all([getLocale().then(resolveLocale), readRequestTheme()]);
  return (
    <html
      lang={locale}
      data-theme={theme.attribute ?? undefined}
      suppressHydrationWarning
      className={onest.variable}
    >
      <body className="min-h-svh bg-background font-sans antialiased tracking-[-0.01em]">
        <ThemeProvider initialTheme={theme.choice}>
          <I18nProvider initialLocale={locale}>
            <SkipToContentLink />
            <TRPCProvider>
              <QueryErrorBoundary>{children}</QueryErrorBoundary>
            </TRPCProvider>
          </I18nProvider>
          <WebVitalsReporter />
        </ThemeProvider>
      </body>
    </html>
  );
}
