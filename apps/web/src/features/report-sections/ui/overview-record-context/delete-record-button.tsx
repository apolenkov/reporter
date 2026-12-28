"use client";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { Trash2 } from "lucide-react";
import { type JSX, useState } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { ConfirmDeleteDialog } from "../../../../shared/ui/dialogs/confirm-delete-dialog";
interface DeleteRecordButtonProps {
  readonly kind: string;
  readonly text: string;
  readonly onConfirm: () => void;
}

function useDeleteConfirmation(onConfirm: () => void) {
  const [asking, setAsking] = useState(false);
  return {
    asking,
    ask: () => {
      setAsking(true);
    },
    cancel: () => {
      setAsking(false);
    },
    confirm: () => {
      setAsking(false);
      onConfirm();
    },
  };
}

export function DeleteRecordButton(props: DeleteRecordButtonProps): JSX.Element {
  const { kind, text } = props;
  const t = useTranslations("leadOverview");
  const { asking, ask, cancel, confirm } = useDeleteConfirmation(props.onConfirm);
  return (
    <>
      <Button
        type="button"
        variant="bare"
        className="size-11 text-muted-foreground hover:text-destructive"
        aria-haspopup="dialog"
        aria-label={t("sv.dr", { kind, text })}
        onClick={ask}
      >
        <Trash2 aria-hidden="true" className="size-4" />
      </Button>
      <ConfirmDeleteDialog
        open={asking}
        title={t("sv.dt", { kind })}
        preview={text}
        onConfirm={confirm}
        onCancel={cancel}
      />
    </>
  );
}
