import { Button } from "@weeklyreport/ui/components/ui/button";
import { GrowingTextarea } from "@weeklyreport/ui/components/ui/growing-textarea";
import {
  type ChangeEvent,
  type ClipboardEvent,
  type CompositionEvent,
  type JSX,
  type RefObject,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import type {
  StatusOverviewCreateTarget,
  StatusOverviewUnit,
} from "../../model/status-overview-next-step/status-overview";
import { overviewEntryLabel, useEntryPlaceholder } from "../item-inline-editor/overview-entry-line";
import { entryFieldArrows } from "../week-page/column-entry/week-column-nav";
import { useOverviewLayout } from "../week-page/overview-layout-context";
import { pastedDuplicateCount } from "./overview-duplicate-entry-text";
import { OverviewRecordContext } from "./overview-record-context";

export type PasteLines = (
  target: StatusOverviewCreateTarget,
  lines: readonly string[],
  rawCount: number,
) => void;

export interface EntryWriters {
  readonly onAddItem: (target: StatusOverviewCreateTarget, text: string) => void;
  readonly onPasteLines?: PasteLines | undefined;
}

export interface UnitEntryInputProps extends EntryWriters {
  readonly unit: StatusOverviewUnit;
  readonly source: "current" | "next";
  readonly describedBy?: string | undefined;
  readonly readOnly?: boolean;
}

/** A pasted list held back from writing because some of it already exists. */
interface PastedBlock {
  readonly lines: readonly string[];
  readonly rawCount: number;
  readonly duplicates: number;
}

function splitMultilinePaste(text: string): {
  readonly lines: readonly string[];
  readonly rawCount: number;
} | null {
  if (!/[\r\n]/u.test(text)) return null;
  const raw = text.split(/\r\n|\r|\n/u);
  const lines = raw.map((line) => line.trim()).filter((line) => line.length > 0);
  if (raw.length <= 1) return null;
  return { lines, rawCount: raw.length };
}

interface PasteArgs {
  readonly target: StatusOverviewCreateTarget;
  readonly readOnly: boolean;
  readonly existingTexts: readonly string[];
  readonly onDuplicated: (block: PastedBlock) => void;
  readonly onPasteLines?: PasteLines | undefined;
}

function pasteHandler({ target, readOnly, existingTexts, onDuplicated, onPasteLines }: PasteArgs) {
  return (event: ClipboardEvent<HTMLTextAreaElement>) => {
    if (readOnly || !onPasteLines) return;
    const pasted = splitMultilinePaste(event.clipboardData.getData("text/plain"));
    if (!pasted) return;
    event.preventDefault();
    const duplicates = pastedDuplicateCount(pasted.lines, existingTexts);
    if (duplicates > 0) {
      // Same-text lines are never added quietly: the block waits with the
      // whole paste intact until the lead says whether to write it anyway.
      onDuplicated({ lines: pasted.lines, rawCount: pasted.rawCount, duplicates });
      return;
    }
    onPasteLines(target, pasted.lines, pasted.rawCount);
  };
}

function typingHandlers(
  target: StatusOverviewCreateTarget,
  readOnly: boolean,
  onAddItem: EntryWriters["onAddItem"],
) {
  const begin = (text: string) => {
    if (text && !readOnly) onAddItem(target, text);
  };
  return {
    change: (event: ChangeEvent<HTMLTextAreaElement>) => {
      if (!(event.nativeEvent instanceof InputEvent && event.nativeEvent.isComposing))
        begin(event.currentTarget.value);
    },
    compositionEnd: (event: CompositionEvent<HTMLTextAreaElement>) => {
      begin(event.currentTarget.value);
    },
  };
}

function PendingPaste({
  block,
  week,
  onAddAnyway,
  onKeepText,
}: {
  readonly block: PastedBlock;
  readonly week: string;
  readonly onAddAnyway: () => void;
  readonly onKeepText: () => void;
}): JSX.Element {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  return (
    <div
      role="status"
      className="mt-1 flex flex-wrap items-center gap-1 text-compact font-medium text-[var(--color-primary)]"
    >
      <span>{t("dp.paste", { count: block.duplicates, week })}</span>
      <Button type="button" size="touch" variant="outline" onClick={onAddAnyway}>
        {t("dp.anyway")}
      </Button>
      <Button type="button" size="touch" variant="ghost" onClick={onKeepText}>
        {tc("actions.cancel")}
      </Button>
    </div>
  );
}

interface PasteGuardArgs {
  readonly onAddItem: EntryWriters["onAddItem"];
  readonly target: StatusOverviewCreateTarget;
  readonly week: string;
  readonly onPasteLines?: PasteLines | undefined;
}

function useHeldPaste(block: PastedBlock | null, target: StatusOverviewCreateTarget) {
  const { onReasonDraft } = useContext(OverviewRecordContext);
  const t = useTranslations("leadErrors");
  const id = useId();
  const key = `unsaved:paste:${id}`;
  const focus = `add:${target.unitKind}:${target.unitId}${target.source === "current" ? "" : ":next"}`;
  useEffect(() => {
    if (!block) return;
    onReasonDraft?.(key, {
      label: t("overview.unsavedUpdate", { text: block.lines.join("\n") }),
      overviewFocus: focus,
    });
    return () => onReasonDraft?.(key, null);
  }, [block, focus, key, onReasonDraft, t]);
}

/** Holds a paste the week already has until the lead chooses add-anyway or keep. */
function usePasteGuard({ target, week, onPasteLines, onAddItem }: PasteGuardArgs) {
  const field = useRef<HTMLTextAreaElement>(null);
  const [pending, setPending] = useState<PastedBlock | null>(null);
  useHeldPaste(pending, target);
  const notice =
    pending === null ? null : (
      <PendingPaste
        block={pending}
        week={week}
        onAddAnyway={() => {
          onPasteLines?.(target, pending.lines, pending.rawCount);
          setPending(null);
        }}
        onKeepText={() => {
          // Nothing typed is lost: the held lines go back into the field.
          const node = field.current;
          if (node) {
            node.value = pending.lines.join("\n");
            node.focus();
            onAddItem(target, node.value);
          }
          setPending(null);
        }}
      />
    );
  return { field, hold: setPending, notice };
}

interface EntryFieldProps extends UnitEntryInputProps {
  readonly field: RefObject<HTMLTextAreaElement | null>;
  readonly handlers: ReturnType<typeof typingHandlers> & {
    readonly paste: (event: ClipboardEvent<HTMLTextAreaElement>) => void;
  };
}

function EntryField({
  unit,
  source,
  describedBy,
  readOnly = false,
  field,
  handlers,
}: EntryFieldProps) {
  const locale = useAppLocale();
  const placeholder = useEntryPlaceholder(source);
  const quiet = useOverviewLayout() === "week-page";
  return (
    <GrowingTextarea
      ref={field}
      aria-label={overviewEntryLabel(unit.name, source, locale)}
      aria-describedby={describedBy}
      placeholder={placeholder}
      data-overview-focus={source === "current" ? `add:${unit.key}` : `add:${unit.key}:next`}
      readOnly={readOnly}
      onPaste={handlers.paste}
      onChange={handlers.change}
      onCompositionEnd={handlers.compositionEnd}
      // An empty field on the week page answers the bare arrows by walking
      // the column; while it holds a draft the arrows stay with the caret.
      onKeyDown={quiet ? entryFieldArrows : undefined}
      className="min-h-11 min-w-11 rounded-md border border-[var(--color-border-strong)] bg-card px-3 py-2 text-base focus-visible:ring-1 focus-visible:ring-ring md:text-sm"
    />
  );
}

export function UnitEntryInput(props: UnitEntryInputProps): JSX.Element | null {
  const { unit, source } = props;
  const t = useTranslations("leadOverview");
  const target: StatusOverviewCreateTarget = { source, unitKind: unit.kind, unitId: unit.id };
  const column = source === "current" ? unit.columns.currentWeek : unit.columns.nextWeek;
  const guard = usePasteGuard({
    onAddItem: props.onAddItem,
    target,
    week: t(source === "current" ? "dp.wc" : "dp.wn"),
    onPasteLines: props.onPasteLines,
  });
  if (unit.historical) return null;
  const readOnly = props.readOnly === true || guard.notice !== null;
  const handlers = {
    paste: pasteHandler({
      target,
      readOnly,
      existingTexts: column.items.map((item) => item.text),
      onDuplicated: guard.hold,
      onPasteLines: props.onPasteLines,
    }),
    ...typingHandlers(target, readOnly, props.onAddItem),
  };
  return (
    <>
      <EntryField {...props} readOnly={readOnly} field={guard.field} handlers={handlers} />
      {guard.notice}
    </>
  );
}
