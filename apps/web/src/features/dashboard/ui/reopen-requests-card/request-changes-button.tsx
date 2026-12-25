"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@weeklyreport/ui/components/ui/button";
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

function useChangesRequested(leadName: string, onMutated: () => void) {
  const t = useTranslations("headDashboard");
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return () => {
    toast.success(t("actions.changesRequestedToast", { name: leadName.replace(/\.$/u, "") }));
    invalidateReview(queryClient, trpc);
    onMutated();
  };
}

function RequestChangesTrigger({
  leadName,
  onClick,
}: {
  readonly leadName: string;
  readonly onClick: () => void;
}) {
  const t = useTranslations("headDashboard");
  return (
    <Button
      type="button"
      variant="destructive-outline"
      size="touch"
      className="rounded-[var(--radius)]"
      onClick={onClick}
      aria-label={t("actions.requestChangesAria", { name: leadName })}
    >
      <MessageSquareWarning aria-hidden="true" className="size-4" />
      {t("actions.requestChanges")}
    </Button>
  );
}

export function RequestChangesButton({
  reportSectionId,
  version,
  leadName,
  onMutated,
}: RequestChangesButtonProps): JSX.Element {
  const onRequested = useChangesRequested(leadName, onMutated);
  const [open, setOpen] = useState(false);
  return (
    <>
      <RequestChangesTrigger
        leadName={leadName}
        onClick={() => {
          setOpen(true);
        }}
      />
      {open ? (
        <RequestChangesDialog
          reportSectionId={reportSectionId}
          version={version}
          subjectName={leadName}
          onClose={() => {
            setOpen(false);
          }}
          onRequested={onRequested}
        />
      ) : null}
    </>
  );
}
