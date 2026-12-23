"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { JSX } from "react";
import { toast } from "sonner";

import { readBrowserLocale } from "../../../i18n/browser-locale";
import type { AppLocale } from "../../../i18n/config";
import { useAppLocale, useTranslations } from "../../../i18n/provider";
import { createTranslatorFor } from "../../../i18n/translate";
import { toastMutationError } from "../../lib/errors/mutation-error-message";
import { invalidateAdmin } from "../../lib/query/cache-keys";
import type { TRPCMutationResult, TRPCProxy } from "../../lib/trpc/trpc";
import { useTRPC } from "../../lib/trpc/trpc-context";
import { CheckIcon as SharedCheckIcon } from "../icons/action-icons";

// Post-save cache invalidation only: failures warn, never reclassify a successful write.
export async function revalidateOrgLandingPage(
  locale: AppLocale = readBrowserLocale(),
): Promise<void> {
  const warning = createTranslatorFor(locale, "site")("settings.revalidationFailed");
  try {
    const response = await fetch("/api/revalidate-org", { method: "POST" });
    if (!response.ok) {
      toast.warning(warning);
    }
  } catch {
    toast.warning(warning);
  }
}

// Shared updateSettings wrapper so toast copy stays consistent; onSaved clears tab dirty state.
export function useUpdateSettingsMut(
  label: string,
  onSaved?: () => void,
): TRPCMutationResult<TRPCProxy["admin"]["updateSettings"]> {
  const t = useTranslations("site");
  const locale = useAppLocale();
  const trpc = useTRPC();
  const qc = useQueryClient();
  return useMutation(
    trpc.admin.updateSettings.mutationOptions({
      onSuccess: async () => {
        invalidateAdmin(qc, trpc);
        toast.success(t("settings.saved", { label }));
        onSaved?.();
        await revalidateOrgLandingPage(locale);
      },
      onError: toastMutationError(t("settings.saveFailed", { label })),
    }),
  );
}

export function CheckIcon(): JSX.Element {
  return <SharedCheckIcon strokeWidth={2.5} />;
}
