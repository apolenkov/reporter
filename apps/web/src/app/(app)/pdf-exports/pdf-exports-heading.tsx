"use client";

import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";

export function PdfExportsHeading(): JSX.Element {
  const t = useTranslations("site");
  return <h1 className="app-page-heading text-[var(--color-primary)]">{t("pdf.pageTitle")}</h1>;
}
