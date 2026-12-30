import { Button } from "@weeklyreport/ui/components/ui/button";
import { ArrowLeft, ArrowRight, Trash2 } from "lucide-react";
import { type JSX, useContext, useState } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { ConfirmDeleteDialog } from "../../../../shared/ui/dialogs/confirm-delete-dialog";
import { HintTooltip } from "../../../../shared/ui/report-shell/reason-tooltip";
import { OverviewRecordContext } from "../overview-record-context/overview-record-context";
import {
  type ActionProps,
  weekMoveFocusKey,
} from "../status-overview-inline-item-editor/status-overview-item-actions";

export function MoveRecord({
  item,
  onMoveItem,
}: Pick<ActionProps, "item" | "onMoveItem">): JSX.Element | null {
  const t = useTranslations("leadOverview");
  if (!onMoveItem) return null;
  const back = item.source === "next";
  const label = t(back ? "sh.mt" : "sh.mn");
  const key = weekMoveFocusKey(item);
  return (
    <HintTooltip content={label}>
      <Button
        variant="bare"
        type="button"
        aria-label={label}
        data-overview-focus={key}
        onClick={() => {
          onMoveItem(item, back ? "current" : "next", key);
        }}
      >
        {back ? <ArrowLeft className="size-4" /> : <ArrowRight className="size-4" />}
      </Button>
    </HintTooltip>
  );
}

function RemoveButton({ title, ask }: { readonly title: string; readonly ask: () => void }) {
  return (
    <HintTooltip content={title}>
      <Button variant="bare" type="button" aria-label={title} aria-haspopup="dialog" onClick={ask}>
        <Trash2 className="size-4" />
      </Button>
    </HintTooltip>
  );
}

type DeleteProps = Pick<ActionProps, "item" | "published">;

export function DeleteRecord({ item, published }: DeleteProps): JSX.Element | null {
  const t = useTranslations("leadOverview");
  const removeItem = useContext(OverviewRecordContext).removeItem;
  const step = item.editTarget?.focusNextStep;
  if (published && !step) return null;
  const remove = removeItem?.(item);
  if (!remove) return null;
  const title = t(step ? "rec.dn" : "rec.de");
  return <ConfirmRemoval key={item.key} title={title} preview={item.text} remove={remove} />;
}

interface RemovalProps {
  readonly title: string;
  readonly preview: string;
  readonly remove: () => void;
}

function ConfirmRemoval({ title, preview, remove }: RemovalProps) {
  const [asking, setAsking] = useState(false);
  const close = () => {
    setAsking(false);
  };
  const confirm = () => {
    close();
    remove();
  };
  const ask = () => {
    setAsking(true);
  };
  const dialog = { open: asking, title, preview, onCancel: close, onConfirm: confirm };
  return (
    <>
      <RemoveButton title={title} ask={ask} />
      <ConfirmDeleteDialog {...dialog} />
    </>
  );
}
