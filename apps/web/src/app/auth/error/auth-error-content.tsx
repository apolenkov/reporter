"use client";

import type { JSX } from "react";

import { PulseBackground, PulseMark } from "../../../features/landing";
import { useTranslations } from "../../../i18n/provider";
import { PageState } from "../../../shared/ui/feedback/page-state/page-state";

type AuthErrorReasonKey =
  | "account_not_ready"
  | "invalid_assertion"
  | "session_expired"
  | "sign_in_failed"
  | "too_many_attempts"
  | "unauthorized";

const AUTH_ERROR_KEYS: Readonly<Record<string, AuthErrorReasonKey>> = {
  account_not_ready: "account_not_ready",
  invalid_assertion: "invalid_assertion",
  session_expired: "session_expired",
  sign_in_failed: "sign_in_failed",
  too_many_attempts: "too_many_attempts",
  unauthorized: "unauthorized",
};

export function AuthErrorContent({ reason }: { readonly reason: string }): JSX.Element {
  const t = useTranslations("site");
  // Own keys only: the address bar may say "constructor".
  const key = Object.hasOwn(AUTH_ERROR_KEYS, reason) ? AUTH_ERROR_KEYS[reason] : undefined;
  const message = key === undefined ? t("authError.fallback") : t(`authError.reasons.${key}`);

  return (
    <>
      <div className="relative hidden flex-1 items-center overflow-hidden p-16 lg:flex">
        <PulseBackground />
        <PulseMark />
      </div>
      <div className="flex w-full flex-col items-center justify-center px-2 py-8 lg:w-120 lg:flex-none">
        <p className="text-lg font-bold lg:hidden text-[var(--color-brand-accent)]">
          {t("brand.name")}
        </p>
        <PageState
          title={t("authError.title")}
          description={
            <>
              {message}
              {key && <code className="mt-3 block text-xs">{key}</code>}
            </>
          }
          links={[{ href: "/", label: t("authError.returnLabel") }]}
        />
      </div>
    </>
  );
}
