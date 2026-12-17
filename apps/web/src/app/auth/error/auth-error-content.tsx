"use client";

import Link from "next/link";
import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";

type AuthErrorReasonKey = "invalid_assertion" | "session_expired" | "unauthorized";

const AUTH_ERROR_KEYS: Readonly<Record<string, AuthErrorReasonKey>> = {
  invalid_assertion: "invalid_assertion",
  session_expired: "session_expired",
  unauthorized: "unauthorized",
};

export function AuthErrorContent({ reason }: { readonly reason: string }): JSX.Element {
  const t = useTranslations("site");
  const key = AUTH_ERROR_KEYS[reason];
  const message = key === undefined ? t("authError.fallback") : t(`authError.reasons.${key}`);

  return (
    <div className="w-full max-w-sm space-y-6 text-center">
      <p className="font-[family-name:var(--font-sans)] text-sm font-semibold tracking-wide text-[var(--color-brand-accent)]">
        {t("brand.name")}
      </p>
      <div
        className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-[var(--color-destructive)]"
        aria-hidden="true"
      >
        <span className="text-2xl text-[var(--color-destructive-foreground)]">!</span>
      </div>
      <h1 className="font-[family-name:var(--font-sans)] text-2xl font-semibold tracking-tight text-[var(--color-foreground)]">
        {t("authError.title")}
      </h1>
      <p className="text-sm text-[var(--color-muted-foreground)]">{message}</p>
      <Link
        href="/"
        className="btn-press inline-flex items-center justify-center rounded-[var(--radius-pill)] bg-[var(--color-brand-accent)] px-6 py-3 font-[family-name:var(--font-sans)] text-sm font-medium text-[var(--color-primary-foreground)] shadow-sm transition-shadow hover:shadow-md"
        style={{ minHeight: "var(--touch-target-min)" }}
        aria-label={t("authError.returnAria")}
      >
        {t("authError.returnLabel")}
      </Link>
    </div>
  );
}
