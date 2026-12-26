import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import type { JSX } from "react";

import { resolveLocale } from "../../../i18n/config";
import { messagesForLocale } from "../../../i18n/messages";
import { AuthErrorContent } from "./auth-error-content";

export async function generateMetadata(): Promise<Metadata> {
  const locale = resolveLocale(await getLocale());
  return { title: messagesForLocale(locale).site.authError.title };
}

interface Props {
  readonly searchParams: Promise<{ reason?: string | string[] }>;
}

export default async function AuthErrorPage({ searchParams }: Props): Promise<JSX.Element> {
  const { reason } = await searchParams;
  const resolvedReason = typeof reason === "string" ? reason : "";

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="flex min-h-svh items-center justify-center bg-[var(--color-card)] p-6"
    >
      <AuthErrorContent reason={resolvedReason} />
    </main>
  );
}
