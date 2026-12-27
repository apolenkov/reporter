import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { type JSX, Suspense } from "react";

import { resolveLocale } from "../i18n/config";
import { messagesForLocale } from "../i18n/messages";
import { GuestMessage, NotFoundContent } from "./not-found-content/not-found-content";

export async function generateMetadata(): Promise<Metadata> {
  const locale = resolveLocale(await getLocale());
  return { title: messagesForLocale(locale).site.notFound.title };
}

export default function NotFound(): JSX.Element {
  const guest = (
    <main
      id="main-content"
      tabIndex={-1}
      className="flex min-h-svh flex-col items-center justify-center bg-[var(--color-background)] p-3"
    >
      <GuestMessage />
    </main>
  );
  return (
    <Suspense fallback={guest}>
      <NotFoundContent guest={guest} />
    </Suspense>
  );
}
