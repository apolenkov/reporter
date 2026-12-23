"use client";

import { toast } from "sonner";

import { useTranslations } from "../../../../i18n/provider";
import { isRecordChangedError } from "../../../../shared/lib/trpc/trpc";

/**
 * Wraps the refusal handler of a one-click action. No form is open to reload,
 * so a changed record refreshes the list: the next click carries its version.
 * The handler returns that refresh, so a mutation stays pending until it ends.
 */
export function useRecordChangedRefusal(
  refreshList: () => unknown,
): (explain?: (error: unknown) => void) => (error: unknown) => unknown {
  const t = useTranslations("adminCore");
  return (explain) => (error) => {
    if (!isRecordChangedError(error)) {
      explain?.(error);
      return undefined;
    }
    toast.error(t("shell.recordChangedListRefreshed"));
    return refreshList();
  };
}
