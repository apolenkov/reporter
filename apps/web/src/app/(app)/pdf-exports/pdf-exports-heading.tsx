"use client";

import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";
import { WholeWords } from "../../../shared/ui/layout/whole-words";

export function PdfExportsHeading(): JSX.Element {
  const t = useTranslations("site");
  return (
    <h1 className="app-page-heading text-[var(--color-primary)]">
      <WholeWords text={t("pdf.pageTitle")} />
    </h1>
  );
}
