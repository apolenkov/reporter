"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { JSX } from "react";
import { toast } from "sonner";

import { type AppLocale, DEFAULT_LOCALE, LOCALE_COOKIE, resolveLocale } from "../../../i18n/config";
import { useAppLocale, useTranslations } from "../../../i18n/provider";
import { createTranslatorFor } from "../../../i18n/translate";
import { invalidateAdmin } from "../../lib/query/cache-keys";
import type { TRPCMutationResult, TRPCProxy } from "../../lib/trpc/trpc";
import { useTRPC } from "../../lib/trpc/trpc-context";
import { CheckIcon as SharedCheckIcon } from "../icons/action-icons";

function resolveActiveLocale(locale?: AppLocale): AppLocale {
  if (locale !== undefined) return locale;
  if (typeof document !== "undefined") {
    const prefix = `${LOCALE_COOKIE}=`;
    const entry = document.cookie
      .split(";")
      .map((part) => part.trim())
      .find((part) => part.startsWith(prefix));
    if (entry !== undefined) return resolveLocale(entry.slice(prefix.length));
  }
  return process.env.NODE_ENV === "test" ? "en" : DEFAULT_LOCALE;
}

// Post-save cache invalidation only: failures warn, never reclassify a successful write.
export async function revalidateOrgLandingPage(locale?: AppLocale): Promise<void> {
  const warning = createTranslatorFor(
    resolveActiveLocale(locale),
    "site",
  )("settings.revalidationFailed");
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
      onError: (err) => {
        toast.error(err.message);
      },
    }),
  );
}

export function CheckIcon(): JSX.Element {
  return <SharedCheckIcon strokeWidth={2.5} />;
}
