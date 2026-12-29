import type { JSX, RefObject } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { ConfirmDeleteDialog } from "../../../../shared/ui/dialogs/confirm-delete-dialog";
import { ConfirmationDialog } from "../../../../shared/ui/dialogs/confirmation-dialog";
import type { PanelProps } from "../overview-record-context/overview-record-context";

export type PanelConfirmKind = "discard" | "delete" | null;

type PanelConfirmProps = Pick<PanelProps, "item" | "editor"> & {
  readonly confirm: PanelConfirmKind;
  readonly setConfirm: (value: null) => void;
  readonly step: boolean;
  readonly field: RefObject<HTMLTextAreaElement | null>;
};

function DeleteConfirm({
  confirm,
  item,
  editor,
  step,
  close,
}: Pick<PanelConfirmProps, "confirm" | "item" | "editor" | "step"> & {
  readonly close: () => void;
}) {
  const t = useTranslations("leadOverview");
  return (
    <ConfirmDeleteDialog
      open={confirm === "delete"}
      title={step ? t("rec.dn") : t("rec.de")}
      preview={item.text}
      onConfirm={() => {
        editor.remove?.(step);
        close();
      }}
      onCancel={close}
    />
  );
}

function DiscardConfirm({
  confirm,
  editor,
  field,
  close,
}: Pick<PanelConfirmProps, "confirm" | "editor" | "field"> & { readonly close: () => void }) {
  const t = useTranslations("leadOverview");
  const tRecords = useTranslations("leadRecords");
  return (
    <ConfirmationDialog
      open={confirm === "discard"}
      title={t("rec.dt")}
      description={tRecords("shared.dialogs.discardDescription")}
      confirmLabel={t("sh.ds")}
      cancelLabel={t("sh.ke")}
      variant="destructive"
      restoreFocusRef={field}
      onConfirm={() => {
        (editor.discard ?? editor.close)();
        close();
      }}
      onClose={close}
    />
  );
}

export function PanelConfirm(props: PanelConfirmProps): JSX.Element {
  const { setConfirm } = props;
  const close = () => {
    setConfirm(null);
  };
  return (
    <>
      <DeleteConfirm {...props} close={close} />
      <DiscardConfirm {...props} close={close} />
    </>
  );
}
