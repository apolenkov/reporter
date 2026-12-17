"use client";

import Link from "next/link";
import type { JSX } from "react";

import { useTranslations } from "../../i18n/provider";

export function NotFoundContent(): JSX.Element {
  const t = useTranslations("site");

  return (
    <div className="w-full max-w-sm space-y-6 text-center">
      <p className="font-[family-name:var(--font-sans)] text-5xl font-semibold tracking-tight text-[var(--color-brand-accent)]">
        404
      </p>
      <h1 className="font-[family-name:var(--font-sans)] text-2xl font-semibold tracking-tight text-[var(--color-foreground)]">
        {t("notFound.title")}
      </h1>
      <p className="text-sm text-[var(--color-muted-foreground)]">{t("notFound.description")}</p>
      <Link
        href="/"
        className="btn-press inline-flex items-center justify-center rounded-[var(--radius-pill)] bg-[var(--color-brand-accent)] px-6 py-3 font-[family-name:var(--font-sans)] text-sm font-medium text-[var(--color-primary-foreground)] shadow-sm transition-shadow hover:shadow-md"
        style={{ minHeight: "var(--touch-target-min)" }}
      >
        {t("notFound.goHome")}
      </Link>
    </div>
  );
}
