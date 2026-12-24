"use client";

import type { JSX } from "react";

import { forgetFailedLoad } from "../i18n/dictionaries/registry";
import { useTranslations } from "../i18n/provider";
import { ErrorRecoveryContent } from "./error-recovery-content";

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}): JSX.Element {
  const t = useTranslations("site");
  const copy = {
    title: t("errors.title"),
    description: t("errors.description"),
    tryAgain: t("errors.tryAgain"),
  };
  // A dictionary chunk that failed to load is asked for again.
  const retry = (): void => {
    forgetFailedLoad();
    reset();
  };
  return <ErrorRecoveryContent copy={copy} error={error} reset={retry} />;
}
