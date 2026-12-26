import { GrowingTextarea } from "@weeklyreport/ui/components/ui/growing-textarea";
import {
  type ChangeEvent,
  type ClipboardEvent,
  createContext,
  type JSX,
  type KeyboardEvent,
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
  readonly read: (target: Target) => string;
  readonly edit: (target: Target, text: string, composing?: boolean) => void;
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

type Entry = React.ContextType<typeof OverviewEntryContext>;

function writeList(
  target: Target,
  text: string,
  { entry, paste }: { entry: Entry; paste?: PasteLines | undefined },
) {
  const raw = text.split(/\r\n|\r|\n/u);
  const lines = raw.map((line) => line.trim()).filter(Boolean);
  if (lines.length === 0) return;
  if (entry) entry.paste(target, text, lines);
  else paste?.(target, lines, raw.length);
}

function replaceSelection(field: HTMLTextAreaElement, text: string): string {
  return field.value.slice(0, field.selectionStart) + text + field.value.slice(field.selectionEnd);
}

function entryHandlers(props: UnitEntryInputProps, target: Target, entry: Entry) {
  const begin = (text: string, composing = false) => {
    if (entry) entry.edit(target, text, composing);
    else if (text && !composing && !props.readOnly) props.onAddItem(target, text);
  };
  const change = (event: ChangeEvent<HTMLTextAreaElement>) => {
    const native = event.nativeEvent;
    begin(event.currentTarget.value, native instanceof InputEvent && native.isComposing);
  };
  const enabled = entry ?? (!props.readOnly && props.onPasteLines);
  const paste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const text = event.clipboardData.getData("text/plain");
    if (!/[\r\n]/u.test(text)) return;
    if (!enabled) return;
    event.preventDefault();
    if (!text.trim()) return;
    const value = entry ? replaceSelection(event.currentTarget, text) : text;
    writeList(target, value, { entry, paste: props.onPasteLines });
  };
  return { begin, paste, change, keyDown: retryList(target, entry) };
}

function retryList(target: Target, entry: Entry) {
  return (event: KeyboardEvent<HTMLTextAreaElement>) => {
    const text = event.currentTarget.value;
    if (
      entry &&
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing &&
      text.includes("\n")
    ) {
      event.preventDefault();
      writeList(target, text, { entry });
    }
  };
}

interface EntryFieldProps extends UnitEntryInputProps {
  readonly value: string | undefined;
  readonly handlers: ReturnType<typeof entryHandlers>;
}

function EntryField(props: EntryFieldProps) {
  const { unit, source, describedBy, readOnly = false, value, handlers } = props;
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
      onCompositionEnd={(event) => {
        handlers.begin(event.currentTarget.value);
      }}
      onKeyDown={(event) => {
        handlers.keyDown(event);
        if (quiet) entryFieldArrows(event);
      }}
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
  const handlers = entryHandlers(props, target, entry);
  return <EntryField {...props} readOnly={readOnly} value={value} handlers={handlers} />;
}
