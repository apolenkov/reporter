"use client";

import { useQueryClient } from "@tanstack/react-query";
import { MessageSquareWarning } from "lucide-react";
import { type JSX, useState } from "react";
import { toast } from "sonner";

import { useTranslations } from "../../../../i18n/provider";
import { invalidateReview } from "../../../../shared/lib/query/cache-keys";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { RequestChangesDialog } from "../../../review";

interface RequestChangesButtonProps {
  readonly reportSectionId: string;
  readonly version: number;
  readonly leadName: string;
  readonly onMutated: () => void;
}

export function RequestChangesButton({
  reportSectionId,
  version,
  leadName,
  onMutated,
}: RequestChangesButtonProps): JSX.Element {
  const t = useTranslations("headDashboard");
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t("actions.requestChangesAria", { name: leadName })}
        className="inline-flex min-h-[var(--touch-target-min)] items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-1.5 text-compact font-semibold text-[var(--color-destructive)] transition-colors hover:border-[var(--color-destructive)]"
      >
        <MessageSquareWarning aria-hidden="true" className="h-3.5 w-3.5" />
        {t("actions.requestChanges")}
      </button>
      {open ? (
        <RequestChangesDialog
          reportSectionId={reportSectionId}
          version={version}
          subjectName={leadName}
          onClose={() => setOpen(false)}
          onRequested={() => {
            toast.success(
              t("actions.changesRequestedToast", { name: leadName.replace(/\.$/u, "") }),
            );
            invalidateReview(queryClient, trpc);
            onMutated();
          }}
        />
      ) : null}
    </>
  );
}
