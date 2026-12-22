"use client";

import * as Sentry from "@sentry/nextjs";
import { Alert, AlertDescription, AlertTitle } from "@weeklyreport/ui/components/ui/alert";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, useEffect } from "react";

import type { CrashCopy } from "../i18n/dictionaries/crash-copy";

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
    <div className="flex min-h-svh items-center justify-center p-6">
      <Alert variant="destructive" className="max-w-md">
        <AlertTitle>{copy.title}</AlertTitle>
        <AlertDescription>
          {copy.description}
          <Button type="button" variant="outline" onClick={reset} className="mt-3">
            {copy.tryAgain}
          </Button>
        </AlertDescription>
      </Alert>
    </div>
  );
}
