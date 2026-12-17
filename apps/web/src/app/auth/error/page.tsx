import type { JSX } from "react";

import { AuthErrorContent } from "./auth-error-content";

interface Props {
  searchParams: Promise<{ reason?: string | string[] }>;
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
