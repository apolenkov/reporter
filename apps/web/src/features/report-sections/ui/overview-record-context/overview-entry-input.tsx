import { GrowingTextarea } from "@weeklyreport/ui/components/ui/growing-textarea";
import {
  type ChangeEvent,
  type ClipboardEvent,
  type CompositionEvent,
  createContext,
  type JSX,
  useContext,
} from "react";

import { useAppLocale } from "../../../../i18n/provider";
import type {
  StatusOverviewCreateTarget,
  StatusOverviewUnit,
} from "../../model/status-overview-next-step/status-overview";
import { overviewEntryLabel, useEntryPlaceholder } from "../item-inline-editor/overview-entry-line";
import { entryFieldArrows } from "../week-page/column-entry/week-column-nav";
import { useOverviewLayout } from "../week-page/overview-layout-context";
export type PasteStatus =
  string | { readonly message: string; readonly undo: () => void; readonly remove: () => void };
type Target = StatusOverviewCreateTarget;
export const OverviewEntryContext = createContext<{
  readonly blocked: boolean;
  readonly read: (target: Target) => string;
  readonly edit: (target: Target, text: string) => void;
  readonly paste: (target: Target, text: string, lines: readonly string[]) => void;
} | null>(null);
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

function pasteHandler(
  props: UnitEntryInputProps,
  target: Target,
  entry: React.ContextType<typeof OverviewEntryContext>,
) {
  return (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const text = event.clipboardData.getData("text/plain");
    const pasted = splitMultilinePaste(text);
    if (!pasted) return;
    if (entry) {
      event.preventDefault();
      entry.paste(target, text, pasted.lines);
    } else if (!props.readOnly && props.onPasteLines) {
      event.preventDefault();
      props.onPasteLines(target, pasted.lines, pasted.rawCount);
    }
  };
}

function typingHandlers(
  target: StatusOverviewCreateTarget,
  readOnly: boolean,
  onAddItem: EntryWriters["onAddItem"],
) {
  const begin = (text: string) => {
    if (!readOnly) onAddItem(target, text);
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

interface EntryFieldProps extends UnitEntryInputProps {
  readonly value: string | undefined;
  readonly handlers: ReturnType<typeof typingHandlers> & {
    readonly paste: (event: ClipboardEvent<HTMLTextAreaElement>) => void;
  };
}

function EntryField({
  unit,
  source,
  describedBy,
  readOnly = false,
  value,
  handlers,
}: EntryFieldProps) {
  const locale = useAppLocale();
  const placeholder = useEntryPlaceholder(source);
  const quiet = useOverviewLayout() === "week-page";
  return (
    <GrowingTextarea
      value={value}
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
      className="min-h-11 max-h-11 min-w-11 rounded-md border border-[var(--color-border-strong)] bg-card px-3 py-2 text-base focus-visible:ring-1 focus-visible:ring-ring md:text-sm"
    />
  );
}

export function UnitEntryInput(props: UnitEntryInputProps): JSX.Element | null {
  const { unit, source } = props;
  const entry = useContext(OverviewEntryContext);
  if (unit.historical) return null;
  const target: Target = { source, unitKind: unit.kind, unitId: unit.id };
  const value = entry?.read(target);
  // Keep a paste target while a different composer owns the write action.
  const readOnly = !entry && props.readOnly === true;
  const begin = (where: Target, text: string) => {
    if (entry && (value || entry.blocked)) entry.edit(where, text);
    else if (text) props.onAddItem(where, text);
  };
  const handlers = {
    paste: pasteHandler(props, target, entry),
    ...typingHandlers(target, readOnly, begin),
  };
  return <EntryField {...props} readOnly={readOnly} value={value} handlers={handlers} />;
}
