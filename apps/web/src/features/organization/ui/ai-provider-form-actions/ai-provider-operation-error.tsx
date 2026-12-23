"use client";

import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";

export function AiProviderOperationError({
  message,
  visible,
}: Readonly<{ message: string | null; visible: boolean }>): JSX.Element | null {
  const t = useTranslations("adminAi");
  if (!visible) return null;
  return (
    <p className="mt-3 text-compact text-destructive" role="alert">
      {message ?? t("operationFailed")}
    </p>
  );
}
