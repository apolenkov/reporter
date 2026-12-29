"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { Pencil, Trash2 } from "lucide-react";
import { type JSX, use, useState } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { ConfirmDeleteDialog } from "../../../../shared/ui/dialogs/confirm-delete-dialog";
import { reviewRecordAnchor } from "../../../../shared/ui/feedback/review-record-focus";
import type { StatusOverviewUnit } from "../../model/status-overview-next-step/status-overview";
import { OverviewRecordContext } from "../overview-record-context/overview-record-context";
import {
  kindLabel,
  recordBadgeLabel,
  recordField,
  recordInlineDetails,
  type UnitRecord,
} from "../overview-record-context/overview-unit-records";
import { PhoneMenu, PhoneMenuItem, PhoneMenuList } from "./phone-menu";

interface SavedProps {
  readonly record: UnitRecord;
  readonly edit?: (() => void) | undefined;
  readonly remove?: (() => void) | undefined;
}

function SavedMenu({ record, edit, remove }: SavedProps) {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  if (!edit && !remove) return null;
  return (
    <PhoneMenu
      data-overview-focus={`finish-${record.key}`}
      data-record-field={recordField(record, t)}
      aria-label={t("ph.actions", { name: record.text })}
    >
      <PhoneMenuList>
        {edit ? (
          <PhoneMenuItem act={edit}>
            <Pencil aria-hidden="true" />
            {tc("actions.edit")}
          </PhoneMenuItem>
        ) : null}
        {remove ? (
          <PhoneMenuItem destructive act={remove}>
            <Trash2 aria-hidden="true" />
            {tc("actions.delete")}
          </PhoneMenuItem>
        ) : null}
      </PhoneMenuList>
    </PhoneMenu>
  );
}

function SavedTitle({ record, edit }: Pick<SavedProps, "record" | "edit">) {
  const t = useTranslations("leadOverview");
  const locale = useAppLocale();
  const { incomplete } = recordInlineDetails(record, t);
  const missing = incomplete ? (record.unfinishedLabel ?? t("sv.in")) : null;
  return (
    <Button
      variant="bare"
      type="button"
      id={`show-in-report:${record.key}`}
      aria-haspopup="dialog"
      disabled={!edit}
      onClick={edit}
      className="grid min-h-13 min-w-0 flex-1 content-center gap-0.5 rounded-md text-left"
    >
      <span className="truncate text-sm font-medium">{record.text}</span>
      <span className="truncate text-xs text-muted-foreground">
        {recordBadgeLabel(record, t, locale)}
        {missing ? <span className="text-status-at-risk-fg">{` · ${missing}`}</span> : null}
      </span>
    </Button>
  );
}

function useSavedActions({ stableId, kind }: UnitRecord) {
  const { deleteRecord, editRecord } = use(OverviewRecordContext);
  const [asking, setAsking] = useState(false);
  if (!stableId) return { asking, setAsking };
  return {
    asking,
    setAsking,
    edit: editRecord?.bind(undefined, kind, stableId),
    remove: deleteRecord?.bind(undefined, kind, stableId),
  };
}

function DeleteQuestion({
  record,
  open,
  remove,
  close,
}: Pick<SavedProps, "record" | "remove"> & {
  readonly open: boolean;
  readonly close: () => void;
}) {
  const t = useTranslations("leadOverview");
  return (
    <ConfirmDeleteDialog
      open={open}
      title={t("sv.dt", { kind: kindLabel(record, t) })}
      preview={record.text}
      onConfirm={() => {
        close();
        remove?.();
      }}
      onCancel={close}
    />
  );
}

/** A risk or a decision as one more record of the card: its window holds the rest. */
function PhoneSavedRecord({ record }: { readonly record: UnitRecord }) {
  const { asking, setAsking, edit, remove } = useSavedActions(record);
  const ask = setAsking.bind(undefined, true);
  return (
    <li
      id={record.recordId ? reviewRecordAnchor(record.kind, record.recordId) : undefined}
      tabIndex={-1}
      className="flex min-w-0 items-center gap-2 border-t border-border-subtle py-1"
    >
      <SavedTitle record={record} edit={edit} />
      <SavedMenu record={record} edit={edit} remove={remove && ask} />
      <DeleteQuestion
        record={record}
        open={asking}
        remove={remove}
        close={setAsking.bind(undefined, false)}
      />
    </li>
  );
}

export function PhoneSavedRecords({
  unit,
}: {
  readonly unit: StatusOverviewUnit;
}): JSX.Element | null {
  const t = useTranslations("leadOverview");
  const records = unit.records ?? [];
  if (records.length === 0) return null;
  return (
    <ul aria-label={t("sv.ll", { name: unit.name })} className="min-w-0 px-3.5 pb-1">
      {records.map((record) => (
        <PhoneSavedRecord key={record.key} record={record} />
      ))}
    </ul>
  );
}
