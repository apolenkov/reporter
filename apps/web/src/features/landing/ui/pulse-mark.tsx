"use client";

import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";

// File/component keep the pulse- prefix; the mark itself reads «Weekly Report».
export function PulseMark(): JSX.Element {
  const t = useTranslations("site");
  return (
    <div className="pulse-mark font-display" role="img" aria-label={t("brand.name")}>
      <span className="pulse-word" aria-hidden="true">
        {t("brand.word")}
      </span>
      <span className="pulse-strong" aria-hidden="true">
        {t("brand.strong")}
      </span>
    </div>
  );
}
