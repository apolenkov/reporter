"use client";

import { type AiProviderControlRead, formatOrganizationClock } from "@weeklyreport/shared";
import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { useOrganizationTimeZone } from "../../../../shared/lib/auth/session-provider";

/** Explains a request-time provider failure that capability tests missed. */
export function AiRuntimeFailureNotice({
  provider,
}: Readonly<{ provider: AiProviderControlRead | undefined }>): JSX.Element | null {
  const t = useTranslations("adminOrg");
  const locale = useAppLocale();
  const timeZone = useOrganizationTimeZone();
  const failure = provider?.runtimeFailure;
  if (!failure) return null;
  const time = formatOrganizationClock(new Date(failure.occurredAt), timeZone, locale);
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
