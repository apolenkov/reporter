"use client";

import { GrowingTextarea } from "@weeklyreport/ui/components/ui/growing-textarea";
import { cn } from "@weeklyreport/ui/lib/utils";
import {
  type ChangeEvent,
  type ClipboardEvent,
  type CompositionEvent,
  createContext,
  type JSX,
  type KeyboardEvent,
  useContext,
} from "react";

import { useAppLocale } from "../../../../i18n/provider";
import { usePhone } from "../../../../shared/hooks/viewport/use-phone";
import type {
  StatusOverviewCreateTarget,
  StatusOverviewUnit,
} from "../../model/status-overview-next-step/status-overview";
import { overviewEntryLabel, useEntryPlaceholder } from "../item-inline-editor/overview-entry-line";
import { PHONE_ENTRY_FIELD, PhoneEntryFrame } from "../phone/phone-entry-frame";
import { entryFieldArrows } from "../week-page/column-entry/week-column-nav";
import { useOverviewLayout } from "../week-page/overview-layout-context";
export type PasteStatus =
  string | { readonly message: string; readonly undo: () => void; readonly remove: () => void };
type Target = StatusOverviewCreateTarget;
export interface WeeklyNotes {
  read(id: string): { title: string; description: string } | null;
  save(id: string, title: string, description: string): void;
  clear(id: string): void;
}
export const OverviewEntryContext = createContext<{
  readonly notes?: WeeklyNotes | undefined;
  readonly read: (target: Target) => { value: string; busy: boolean };
  readonly resume?: (target: Target) => void;
  readonly enter?: (target: Target) => boolean;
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

function send(target: Target, text: string, writer: Entry | PasteLines | undefined) {
  const raw = text.split("\n");
  const lines = raw.map((line) => line.trim()).filter(Boolean);
  if (lines.length === 0) return;
  if (typeof writer === "function") writer(target, lines, raw.length);
  else writer?.paste(target, text, lines);
}

function replaceSelection(field: HTMLTextAreaElement, text: string): string {
  if (field.value === text) return text;
  return field.value.slice(0, field.selectionStart) + text + field.value.slice(field.selectionEnd);
}

function handlers(props: UnitEntryInputProps, target: Target, entry: Entry) {
  const { value, busy } = entry?.read(target) ?? { value: undefined, busy: props.readOnly };
  const begin = (text: string, composing = false) => {
    if (busy) return;
    if (entry) entry.edit(target, text, composing);
    else if (text && !composing) props.onAddItem(target, text);
  };
  const paste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    if (busy) {
      event.preventDefault();
      return;
    }
    const text = event.clipboardData.getData("text/plain").replaceAll(/\r\n?/gu, "\n");
    const writer = entry ?? props.onPasteLines;
    if (!writer || !text.includes("\n")) return;
    event.preventDefault();
    if (!text.trim()) return;
    const input = entry ? replaceSelection(event.currentTarget, text) : text;
    send(target, input, writer);
  };
  return { value, readOnly: busy, "aria-busy": busy, onPaste: paste, ...typing(begin) };
}

function typing(begin: (text: string, composing?: boolean) => void) {
  return {
    onChange: ({ currentTarget, nativeEvent }: ChangeEvent<HTMLTextAreaElement>) => {
      begin(currentTarget.value, nativeEvent instanceof InputEvent && nativeEvent.isComposing);
    },
    onCompositionEnd: (event: CompositionEvent<HTMLTextAreaElement>) => {
      begin(event.currentTarget.value);
    },
  };
}

function enter(event: KeyboardEvent<HTMLTextAreaElement>, target: Target, entry: Entry) {
  if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
  const field = event.currentTarget;
  if (entry?.enter?.(target)) event.preventDefault();
  if (!entry || !field.value.includes("\n")) return;
  event.preventDefault();
  if (!field.readOnly) send(target, field.value, entry);
}

// A text that waits for an earlier save goes out right after it; a pasted list goes out now.
function addTyped(target: Target, value: string | undefined, entry: Entry): boolean {
  if (!value?.trim()) return false;
  if (!entry?.enter?.(target)) send(target, value, entry);
  return true;
}

interface EntryFieldProps {
  readonly input: UnitEntryInputProps;
  readonly target: Target;
  readonly phone: boolean;
  readonly control: ReturnType<typeof handlers>;
}

function EntryField({ input, target, phone, control }: EntryFieldProps) {
  const { unit, source, describedBy } = input;
  const locale = useAppLocale();
  const placeholder = useEntryPlaceholder(source);
  const quiet = useOverviewLayout() === "week-page";
  const entry = useContext(OverviewEntryContext);
  return (
    <GrowingTextarea
      {...control}
      aria-label={overviewEntryLabel(unit.name, source, locale)}
      aria-describedby={describedBy}
      placeholder={placeholder}
      data-overview-focus={source === "current" ? `add:${unit.key}` : `add:${unit.key}:next`}
      onFocus={() => {
        entry?.resume?.(target);
      }}
      onKeyDown={(event) => {
        enter(event, target, entry);
        if (quiet) entryFieldArrows(event);
      }}
      className={cn(
        "min-h-11 max-h-11 min-w-11 rounded-md border border-[var(--color-border-strong)] bg-card px-3 py-2 text-base focus-visible:ring-1 focus-visible:ring-ring md:text-sm",
        phone && PHONE_ENTRY_FIELD,
      )}
    />
  );
}

export function UnitEntryInput(props: UnitEntryInputProps): JSX.Element | null {
  const { unit, source } = props;
  const entry = useContext(OverviewEntryContext);
  const quiet = useOverviewLayout() === "week-page";
  const phone = usePhone() && quiet;
  if (unit.historical) return null;
  const target = { source, unitKind: unit.kind, unitId: unit.id };
  const control = handlers(props, target, entry);
  const field = <EntryField input={props} {...{ target, phone, control }} />;
  if (!phone) return field;
  return (
    <PhoneEntryFrame
      week={source}
      type="button"
      disabled={control.readOnly}
      onAdd={() => addTyped(target, control.value, entry)}
    >
      {field}
    </PhoneEntryFrame>
  );
}
