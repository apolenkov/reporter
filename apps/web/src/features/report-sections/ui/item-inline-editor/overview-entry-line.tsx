import { Button } from "@weeklyreport/ui/components/ui/button";
import { GrowingTextarea } from "@weeklyreport/ui/components/ui/growing-textarea";
import { Popover, PopoverContent, PopoverTrigger } from "@weeklyreport/ui/components/ui/popover";
import { type JSX, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import type { AppLocale } from "../../../../i18n/config";
import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { createTranslatorFor } from "../../../../i18n/translate";
import { stageDisplayList } from "../../../../shared/lib/format/stage-label";
import type { ItemComposerProps } from "../../model/contextual-entry-contract";
import { StageIcon, StageToggles } from "../overview-record-context/overview-stages";
import { useOverviewLayout } from "../week-page/overview-layout-context";

function useClearEntry(
  input: React.RefObject<HTMLTextAreaElement | null>,
  value: ItemComposerProps["value"],
  onChange: ItemComposerProps["onChange"],
  onCancel: ItemComposerProps["onCancel"],
) {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  const revision = useRef(0);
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
          if (!input.current?.isConnected || input.current.value || revision.current !== version) {
            toast.error(t("en.uf"));
            return;
          }
          revision.current++;
          onChange({ ...value, text: previous });
          input.current.focus();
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

export function OverviewEntryLine({
  target,
  view,
  value,
  onChange,
  onSubmit,
  onCancel,
  onDetails,
}: { readonly onDetails: (origin: HTMLElement) => void } & ItemComposerProps): JSX.Element {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  const locale = useAppLocale();
  const input = useRef<HTMLTextAreaElement>(null);
  useFocusAtEnd(input);
  const pressed = usePressedElement();
  const [choosing, setChoosing] = useState(false);
  const { changed, clear } = useClearEntry(input, value, onChange, onCancel);
  const placeholder = useEntryPlaceholder(target.week);
  const save = () => {
    if (value.text.trim() && !view.pending && view.canSubmit) onSubmit("save-and-add-another");
  };

  return (
    <form
      aria-label={t("en.aa", {
        name: target.parent.name,
        week: target.week === "current" ? t("en.wc") : t("en.wn"),
      })}
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
      className="grid gap-1"
      onBlur={(event) => {
        // Native dialogs can take page focus while the entry still owns DOM focus.
        const destination = event.relatedTarget ?? document.activeElement;
        const next = event.relatedTarget ?? pressed.current;
        if (
          view.pending ||
          view.message ||
          choosing ||
          event.currentTarget.closest("[inert]") !== null ||
          [destination, next].some((element) => event.currentTarget.contains(element)) ||
          next?.closest(KEEPS_ENTRY)
        )
          return;
        if (!value.text.trim()) onCancel();
        // A followed link keeps the typed text for the return: it must not reach the report yet.
        else if (!next?.closest("a[href]")) save();
      }}
    >
      <GrowingTextarea
        ref={input}
        data-overview-focus={`entry:${target.parent.kind}:${target.parent.id}:${target.week}`}
        placeholder={placeholder}
        aria-label={overviewEntryLabel(target.parent.name, target.week, locale)}
        value={value.text}
        disabled={view.pending}
        className="min-h-11 rounded-md border border-[var(--color-border-strong)] bg-card px-3 py-2 text-base focus-visible:ring-1 focus-visible:ring-ring md:text-sm"
        onChange={(event) => {
          changed();
          onChange({ ...value, text: event.target.value });
        }}
        onKeyDown={(event) => entryKey(event, save, clear)}
      />
      {value.text.length > 0 && (
        <div className="flex flex-wrap items-center gap-1">
          {target.parent.kind === "product" && view.eligibleStages.length > 1 && (
            <EntryStages {...{ choosing, setChoosing, value, view, onChange }} />
          )}
          <Button type="button" variant="ghost" onClick={(event) => onDetails(event.currentTarget)}>
            {t("sh.md")}
          </Button>
          <Button type="submit" disabled={view.pending}>
            {tc("actions.save")}
          </Button>
        </div>
      )}
      <EntryErrors view={view} />
    </form>
  );
}

function EntryStages({
  choosing,
  setChoosing,
  value,
  view,
  onChange,
}: Pick<ItemComposerProps, "value" | "view" | "onChange"> & {
  choosing: boolean;
  setChoosing: (open: boolean) => void;
}) {
  const t = useTranslations("leadOverview");
  const locale = useAppLocale();
  const stageName = stageDisplayList(value.stageNames, locale);
  return (
    <Popover open={choosing} onOpenChange={setChoosing}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t("sh.sl", { name: stageName })}
          title={t("sh.sl", { name: stageName })}
        >
          <StageIcon name={value.stageNames[0] ?? ""} />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        onEscapeKeyDown={(event) => {
          event.stopPropagation();
          setChoosing(false);
        }}
      >
        <StageToggles
          selected={value.stageNames}
          owned={view.eligibleStages}
          onChange={(stageNames) => onChange({ ...value, stageNames })}
        />
      </PopoverContent>
    </Popover>
  );
}

function entryKey(
  event: React.KeyboardEvent<HTMLTextAreaElement>,
  save: () => void,
  clear: () => void,
) {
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

function EntryErrors({ view }: Pick<ItemComposerProps, "view">) {
  return (
    <>
      {Object.entries(view.errors).map(([key, message]) => (
        <p key={key} role="alert">
          {message}
        </p>
      ))}
      {view.message && <p role="alert">{view.message}</p>}
    </>
  );
}
