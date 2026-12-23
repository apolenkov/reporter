"use client";

import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";
import { PageState } from "../../../shared/ui/feedback/page-state/page-state";

type AuthErrorReasonKey =
  | "account_not_ready"
  | "invalid_assertion"
  | "session_expired"
  | "too_many_attempts"
  | "unauthorized";

const AUTH_ERROR_KEYS: Readonly<Record<string, AuthErrorReasonKey>> = {
  account_not_ready: "account_not_ready",
  invalid_assertion: "invalid_assertion",
  session_expired: "session_expired",
  too_many_attempts: "too_many_attempts",
  unauthorized: "unauthorized",
};

export function AuthErrorContent({ reason }: { readonly reason: string }): JSX.Element {
  const t = useTranslations("site");
  // Own keys only: the address bar may say "constructor".
  const key = Object.hasOwn(AUTH_ERROR_KEYS, reason) ? AUTH_ERROR_KEYS[reason] : undefined;
  const message = key === undefined ? t("authError.fallback") : t(`authError.reasons.${key}`);

  return (
    <PageState
      title={t("authError.title")}
      description={message}
      links={[{ href: "/", label: t("authError.returnLabel") }]}
    />
  );
}
