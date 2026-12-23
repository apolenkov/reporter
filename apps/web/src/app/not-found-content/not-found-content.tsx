"use client";

import type { JSX } from "react";

import { useTranslations } from "../../i18n/provider";
import { PageState } from "../../shared/ui/feedback/page-state/page-state";

export function NotFoundContent(): JSX.Element {
  const t = useTranslations("site");
  return (
    <PageState
      title={t("notFound.title")}
      description={t("notFound.description")}
      links={[{ href: "/", label: t("notFound.goHome") }]}
    />
  );
}
