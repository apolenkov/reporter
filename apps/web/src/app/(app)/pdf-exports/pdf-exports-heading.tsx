"use client";

import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";

export function PdfExportsHeading(): JSX.Element {
  const t = useTranslations("site");
  return (
    <h1 className="font-[family-name:var(--font-sans)] text-2xl font-semibold tracking-tight text-[var(--color-primary)]">
      {t("pdf.pageTitle")}
    </h1>
  );
}
