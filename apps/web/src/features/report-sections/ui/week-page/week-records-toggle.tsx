import { Button } from "@weeklyreport/ui/components/ui/button";
import { List } from "lucide-react";
import { type JSX, useState } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { StatusOverviewUnit } from "../../model/status-overview-next-step/status-overview";
import {
  hasIncompleteRecord,
  OverviewUnitSavedRecordsList,
  recordCountsText,
} from "../overview-record-context/overview-unit-records";
import { useOverviewLayout } from "./overview-layout-context";

interface WeekRecordsToggleProps {
  readonly counts: string;
  readonly panelId: string;
  readonly open: boolean;
  readonly onToggle: () => void;
  /** A reader's phone card keeps the count on the status line. */
  readonly readOnly: boolean;
}

/** "2 risks · 2 decisions": opens the saved records of a card in place. */
function RecordsButton({
  counts,
  panelId,
  open,
  onToggle,
  readOnly,
}: WeekRecordsToggleProps): JSX.Element {
  return (
    <Button
      variant="bare"
      type="button"
      aria-expanded={open}
      aria-controls={panelId}
      onClick={(event) => {
        // Focus must not stay inside a panel that is about to become inert.
        if (open && document.getElementById(panelId)?.contains(document.activeElement))
          event.currentTarget.focus();
        onToggle();
      }}
      className={`min-h-11 rounded-[var(--radius-sm)] px-2 text-compact text-muted-foreground underline-offset-4 hover:underline ${
        readOnly ? "max-md:order-1 max-md:ml-auto" : ""
      }`}
    >
      {readOnly ? counts : <RecordListIcon counts={counts} />}
    </Button>
  );
}

interface RecordsPanelInput {
  readonly keys: readonly string[];
  readonly incomplete: boolean;
  readonly editing: boolean;
  /** A reader comes for the risks and decisions: they start open. */
  readonly readOnly?: boolean | undefined;
}

/**
 * Closed until something needs the records: an incomplete one, a new one or an
 * open editor. Once opened that way the panel stays until the lead closes it.
 */
function useWeekRecordsPanel({ keys, incomplete, editing, readOnly = false }: RecordsPanelInput): {
  readonly open: boolean;
  readonly setOpen: (open: boolean) => void;
} {
  const [open, setOpen] = useState(incomplete || editing || readOnly);
  const [seen, setSeen] = useState({ keys, incomplete, editing });
  const added = keys.some((key) => !seen.keys.includes(key));
  if (
    added ||
    keys.length !== seen.keys.length ||
    incomplete !== seen.incomplete ||
    editing !== seen.editing
  ) {
    setSeen({ keys, incomplete, editing });
    if (added || (incomplete && !seen.incomplete) || (editing && !seen.editing)) setOpen(true);
  }
  return { open, setOpen };
}

export function SavedRecords({
  unit,
  editable,
  panel,
}: {
  readonly unit: StatusOverviewUnit;
  readonly editable: boolean | undefined;
  readonly panel: { readonly id: string; readonly open: boolean } | undefined;
}): JSX.Element {
  const list = <OverviewUnitSavedRecordsList unit={unit} editable={editable} />;
  if (!panel) return list;
  // A class, not `hidden`: paper prints every record.
  return (
    <div
      id={panel.id}
      inert={!panel.open}
      className={panel.open ? undefined : "hidden print:block"}
    >
      {list}
    </div>
  );
}

interface UnitRecordsArgs {
  readonly unit: StatusOverviewUnit;
  readonly panelId: string;
  readonly editing: boolean;
  readonly readOnly: boolean;
  readonly collapsed: boolean;
  readonly expand: () => void;
}

interface UnitRecordsResult {
  readonly quiet: boolean;
  readonly toggle: JSX.Element | null;
  readonly panel: { readonly id: string; readonly open: boolean } | undefined;
}

interface RecordsToggleState {
  readonly open: boolean;
  readonly setOpen: (open: boolean) => void;
  readonly collapsed: boolean;
  readonly expand: () => void;
}

function recordsToggleHandler(state: RecordsToggleState): () => void {
  return () => {
    if (!state.collapsed) {
      state.setOpen(!state.open);
      return;
    }
    state.setOpen(true);
    // Deferred: a link to a record also presses the collapse control, after this one.
    queueMicrotask(state.expand);
  };
}

/** The saved records of a week-page card: their toggle and their panel. */
export function useUnitRecords(props: UnitRecordsArgs): UnitRecordsResult {
  const { unit, panelId, editing, readOnly, collapsed, expand } = props;
  const t = useTranslations("leadOverview");
  const quiet = useOverviewLayout() === "week-page";
  const records = unit.records ?? [];
  const { open, setOpen } = useWeekRecordsPanel({
    keys: records.map((record) => record.key),
    incomplete: hasIncompleteRecord(records, t),
    editing,
    readOnly,
  });
  const id = `${panelId}-records`;
  const toggle =
    quiet && records.length > 0 ? (
      <WeekRecordsToggle
        counts={recordCountsText(records, t)}
        panelId={id}
        open={open && !collapsed}
        onToggle={recordsToggleHandler({ open, setOpen, collapsed, expand })}
        readOnly={readOnly}
      />
    ) : null;
  return { quiet, toggle, panel: quiet ? { id, open } : undefined };
}

function RecordListIcon({ counts }: { readonly counts: string }) {
  return (
    <>
      <span className="sr-only">{counts}</span>
      <List aria-hidden="true" className="size-4" />
    </>
  );
}
function WeekRecordsToggle(props: WeekRecordsToggleProps) {
  return (
    <>
      {!props.readOnly && (
        <span aria-hidden="true" className="text-compact text-muted-foreground">
          {props.counts}
        </span>
      )}
      <RecordsButton {...props} />
    </>
  );
}
