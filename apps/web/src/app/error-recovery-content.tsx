"use client";

import * as Sentry from "@sentry/nextjs";
import { type JSX, useEffect } from "react";

import type { CrashCopy } from "../i18n/dictionaries/crash-copy";
import { PageState } from "../shared/ui/feedback/page-state/page-state";

interface ErrorRecoveryContentProps {
  readonly copy: CrashCopy;
  readonly error: Error & { digest?: string };
  readonly reset: () => void;
}

export function ErrorRecoveryContent({
  copy,
  error,
  reset,
}: ErrorRecoveryContentProps): JSX.Element {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="flex min-h-svh items-center justify-center p-6"
    >
      <PageState
        title={copy.title}
        description={copy.description}
        retry={{ label: copy.tryAgain, onRetry: reset }}
      />
    </main>
  );
}
