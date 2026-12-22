"use client";

import type { AiProviderControlRead } from "@weeklyreport/shared";
import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { createFormatterFor } from "../../../../i18n/translate";

/** Explains a request-time provider failure that capability tests missed. */
export function AiRuntimeFailureNotice({
  provider,
}: Readonly<{ provider: AiProviderControlRead | undefined }>): JSX.Element | null {
  const t = useTranslations("adminOrg");
  const locale = useAppLocale();
  const failure = provider?.runtimeFailure;
  if (!failure) return null;
  const time = createFormatterFor(locale).dateTime(new Date(failure.occurredAt), {
    hour: "2-digit",
    minute: "2-digit",
  });
  const message =
    failure.outcome === "provider_unavailable"
      ? t("runtimeFailure.providerUnavailable", { time })
      : t("runtimeFailure.responseIncomplete", { time });
  return (
    <p
      role="alert"
      className="text-sm text-[var(--color-destructive)]"
      data-testid="ai-runtime-failure"
    >
      {message}
    </p>
  );
}
