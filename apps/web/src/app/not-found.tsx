import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import type { JSX } from "react";

import { resolveLocale } from "../i18n/config";
import { messagesForLocale } from "../i18n/messages";
import { NotFoundContent } from "./not-found-content/not-found-content";

export async function generateMetadata(): Promise<Metadata> {
  const locale = resolveLocale(await getLocale());
  return { title: messagesForLocale(locale).site.notFound.title };
}

export default function NotFound(): JSX.Element {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="flex min-h-svh items-center justify-center bg-[var(--color-background)] p-6"
    >
      <NotFoundContent />
    </main>
  );
}
