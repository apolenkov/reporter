import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { type JSX, Suspense } from "react";

import { resolveLocale } from "../i18n/config";
import { messagesForLocale } from "../i18n/messages";
import { SessionProvider } from "../shared/lib/auth/session-provider";
import { NotFoundContent } from "./not-found-content/not-found-content";

export async function generateMetadata(): Promise<Metadata> {
  const locale = resolveLocale(await getLocale());
  return { title: messagesForLocale(locale).site.notFound.title };
}

export default function NotFound(): JSX.Element {
  const loading = <main id="main-content" tabIndex={-1} aria-busy="true" className="min-h-svh" />;
  return (
    <Suspense fallback={loading}>
      <SessionProvider>
        <NotFoundContent loading={loading} />
      </SessionProvider>
    </Suspense>
  );
}
