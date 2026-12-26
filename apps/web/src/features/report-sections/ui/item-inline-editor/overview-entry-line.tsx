"use client";

import { type JSX, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import type { AppLocale } from "../../../../i18n/config";
import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { createTranslatorFor } from "../../../../i18n/translate";
import type { ItemComposerProps } from "../../model/contextual-entry-contract";
import { entryFieldArrows } from "../week-page/column-entry/week-column-nav";
import { useOverviewLayout } from "../week-page/overview-layout-context";
import { EntryForm, type EntryFormProps } from "./overview-entry-form";

interface ClearEntryInput {
  readonly input: React.RefObject<HTMLTextAreaElement | null>;
  readonly value: ItemComposerProps["value"];
  readonly onChange: ItemComposerProps["onChange"];
  readonly onCancel: ItemComposerProps["onCancel"];
}

interface RestoreEntryInput {
  readonly input: React.RefObject<HTMLTextAreaElement | null>;
  readonly value: ItemComposerProps["value"];
  readonly onChange: ItemComposerProps["onChange"];
  readonly revision: React.RefObject<number>;
  readonly t: AppTranslator<"leadOverview">;
}

function restoreClearedEntry(context: RestoreEntryInput, previous: string, version: number): void {
  const { input, value, onChange, revision, t } = context;
  if (!input.current?.isConnected || input.current.value || revision.current !== version) {
    toast.error(t("en.uf"));
    return;
  }
  revision.current++;
  onChange({ ...value, text: previous });
  input.current.focus();
}

function useClearEntry({ input, value, onChange, onCancel }: ClearEntryInput) {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  const revision = useRef(0);
  const context = { input, value, onChange, revision, t };
  const clear = () => {
    if (!value.text) {
      onCancel();
      return;
    }
    const version = ++revision.current;
    const previous = value.text;
    onChange({ ...value, text: "" });
    toast(t("en.c"), {
      action: {
        label: tc("actions.undo"),
        onClick: () => {
          restoreClearedEntry(context, previous, version);
        },
      },
    });
  };
  return {
    changed: () => {
      revision.current++;
    },
    clear,
  };
}

function entryPlaceholder(week: "current" | "next", locale: AppLocale = "en"): string {
  const t = createTranslatorFor(locale, "leadOverview");
  return week === "current" ? t("en.pc") : t("en.pn");
}

/** The week page asks a short question in each column. */
export function useEntryPlaceholder(week: "current" | "next"): string {
  const t = useTranslations("leadOverview");
  const locale = useAppLocale();
  if (useOverviewLayout() !== "week-page") return entryPlaceholder(week, locale);
  return week === "current" ? t("wp.done") : t("wp.plan");
}

export function overviewEntryLabel(
  name: string,
  week: "current" | "next",
  locale: AppLocale = "en",
): string {
  const t = createTranslatorFor(locale, "leadOverview");
  const tc = createTranslatorFor(locale, "common");
  const weekLabel = week === "current" ? tc("weeks.current") : tc("weeks.next");
  return week === "current"
    ? t("en.lc", { name, week: weekLabel })
    : t("en.lp", { name, week: weekLabel });
}

// Focus on these keeps the entry open: they lead to a view, a question or a menu about it.
const KEEPS_ENTRY =
  '[role="tab"], [role="dialog"], [role="alertdialog"], button[aria-controls], [data-sonner-toast], [data-slot="popover-content"]';

/** The last element pressed. Safari does not focus a pressed link or button, so a blur alone cannot name it. */
function usePressedElement(): React.RefObject<Element | null> {
  const pressed = useRef<Element | null>(null);
  useEffect(() => {
    const press = (event: Event) => {
      pressed.current = event.target instanceof Element ? event.target : null;
    };
    const release = () => {
      pressed.current = null;
    };
    // Not on pointerup: a phone moves the focus only after it.
    const releases = ["click", "pointercancel", "keydown"];
    document.addEventListener("pointerdown", press, true);
    for (const type of releases) document.addEventListener(type, release);
    return () => {
      document.removeEventListener("pointerdown", press, true);
      for (const type of releases) document.removeEventListener(type, release);
    };
  }, []);
  return pressed;
}

/** Focuses a field once, with the caret after its text, so typing continues it. */
export function useFocusAtEnd(input: React.RefObject<HTMLTextAreaElement | null>): void {
  useEffect(() => {
    const field = input.current;
    if (!field) return;
    field.focus();
    field.setSelectionRange(field.value.length, field.value.length);
  }, [input]);
}

interface OverviewEntryLineProps extends ItemComposerProps {
  readonly onDetails: (origin: HTMLElement) => void;
}

interface EntryEditingState {
  readonly input: React.RefObject<HTMLTextAreaElement | null>;
  readonly pressed: React.RefObject<Element | null>;
  readonly choosing: boolean;
  readonly setChoosing: (open: boolean) => void;
  readonly changed: () => void;
  readonly clear: () => void;
  readonly save: () => void;
}

interface EntryLabels {
  readonly formLabel: string;
  readonly textareaLabel: string;
  readonly placeholder: string;
  readonly focusKey: string;
}

interface EntryActionsState {
  readonly onSubmit: (event: React.SubmitEvent<HTMLFormElement>) => void;
  readonly onBlur: (event: React.FocusEvent<HTMLFormElement>) => void;
  readonly onKeyDown: (event: React.KeyboardEvent<HTMLTextAreaElement>) => void;
}

interface EntryBlurContext {
  readonly pending: boolean;
  readonly hasMessage: boolean;
  readonly choosing: boolean;
  readonly pressed: Element | null;
  readonly text: string;
  readonly save: () => void;
  readonly onCancel: () => void;
}

function useEntryEditing(props: OverviewEntryLineProps): EntryEditingState {
  const { value, view, onChange, onCancel, onSubmit } = props;
  const input = useRef<HTMLTextAreaElement>(null);
  useFocusAtEnd(input);
  const pressed = usePressedElement();
  const [choosing, setChoosing] = useState(false);
  const { changed, clear } = useClearEntry({ input, value, onChange, onCancel });
  const save = () => {
    if (value.text.trim() && !view.pending && view.canSubmit) onSubmit("save-and-add-another");
  };
  return { input, pressed, choosing, setChoosing, changed, clear, save };
}

function useEntryLabels(props: OverviewEntryLineProps): EntryLabels {
  const target = props.target;
  const t = useTranslations("leadOverview");
  const locale = useAppLocale();
  const placeholder = useEntryPlaceholder(target.week);
  return {
    formLabel: t("en.aa", {
      name: target.parent.name,
      week: target.week === "current" ? t("en.wc") : t("en.wn"),
    }),
    textareaLabel: overviewEntryLabel(target.parent.name, target.week, locale),
    placeholder,
    focusKey: `${target.parent.kind}:${target.parent.id}:${target.week}`,
  };
}

function handleEntryBlur(
  event: React.FocusEvent<HTMLFormElement>,
  context: EntryBlurContext,
): void {
  const destination = event.relatedTarget ?? document.activeElement;
  const next = event.relatedTarget ?? context.pressed;
  const staysOpen =
    context.pending ||
    context.hasMessage ||
    context.choosing ||
    event.currentTarget.closest("[inert]") !== null ||
    [destination, next].some((element) => event.currentTarget.contains(element)) ||
    Boolean(next?.closest(KEEPS_ENTRY));
  if (staysOpen) return;
  if (!context.text.trim()) context.onCancel();
  // A followed link keeps the typed text for the return: it must not reach the report yet.
  else if (!next?.closest("a[href]")) context.save();
}

function entryKey(
  event: React.KeyboardEvent<HTMLTextAreaElement>,
  save: () => void,
  clear: () => void,
): void {
  if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
    event.preventDefault();
    event.stopPropagation();
    save();
  }
  if (event.key === "Escape") {
    event.stopPropagation();
    clear();
  }
}

function entryActions(
  props: OverviewEntryLineProps,
  editing: EntryEditingState,
  quiet: boolean,
): EntryActionsState {
  return {
    onSubmit: (event: React.SubmitEvent<HTMLFormElement>) => {
      event.preventDefault();
      editing.save();
    },
    onBlur: (event: React.FocusEvent<HTMLFormElement>) => {
      handleEntryBlur(event, {
        pending: props.view.pending,
        hasMessage: Boolean(props.view.message),
        choosing: editing.choosing,
        pressed: editing.pressed.current,
        text: props.value.text,
        save: editing.save,
        onCancel: props.onCancel,
      });
    },
    onKeyDown: (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
      // An empty editor on the week page answers the bare arrows by walking
      // the column; a filled one keeps its caret.
      if (quiet) entryFieldArrows(event);
      entryKey(event, editing.save, editing.clear);
    },
  };
}

function useOverviewEntryModel(props: OverviewEntryLineProps): EntryFormProps {
  const editing = useEntryEditing(props);
  const labels = useEntryLabels(props);
  const actions = entryActions(props, editing, useOverviewLayout() === "week-page");
  return {
    ...editing,
    ...labels,
    ...actions,
    target: props.target,
    view: props.view,
    value: props.value,
    onChange: props.onChange,
    onDetails: props.onDetails,
  };
}

export function OverviewEntryLine(props: OverviewEntryLineProps): JSX.Element {
  const model = useOverviewEntryModel(props);
  return <EntryForm {...model} />;
}
