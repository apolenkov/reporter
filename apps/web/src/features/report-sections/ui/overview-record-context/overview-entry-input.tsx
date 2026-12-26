"use client";

import { GrowingTextarea } from "@weeklyreport/ui/components/ui/growing-textarea";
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

export function UnitEntryInput(props: UnitEntryInputProps): JSX.Element | null {
  const { unit, source, describedBy } = props;
  const locale = useAppLocale();
  const placeholder = useEntryPlaceholder(source);
  const quiet = useOverviewLayout() === "week-page";
  const entry = useContext(OverviewEntryContext);
  if (unit.historical) return null;
  const target = { source, unitKind: unit.kind, unitId: unit.id };
  return (
    <GrowingTextarea
      {...handlers(props, target, entry)}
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
      className="min-h-11 max-h-11 min-w-11 rounded-md border border-[var(--color-border-strong)] bg-card px-3 py-2 text-base focus-visible:ring-1 focus-visible:ring-ring md:text-sm"
    />
  );
}
