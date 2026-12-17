"use client";

import * as Sentry from "@sentry/nextjs";
import { Alert, AlertDescription, AlertTitle } from "@weeklyreport/ui/components/ui/alert";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, useEffect } from "react";

import { useTranslations } from "../i18n/provider";

interface ErrorRecoveryContentProps {
  readonly error: Error & { digest?: string };
  readonly reset: () => void;
}

export function ErrorRecoveryContent({ error, reset }: ErrorRecoveryContentProps): JSX.Element {
  const t = useTranslations("site");

  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <div className="flex min-h-svh items-center justify-center p-6">
      <Alert variant="destructive" className="max-w-md">
        <AlertTitle>{t("errors.title")}</AlertTitle>
        <AlertDescription>
          {t("errors.description")}
          <Button type="button" variant="outline" onClick={reset} className="mt-3">
            {t("errors.tryAgain")}
          </Button>
        </AlertDescription>
      </Alert>
    </div>
  );
}
