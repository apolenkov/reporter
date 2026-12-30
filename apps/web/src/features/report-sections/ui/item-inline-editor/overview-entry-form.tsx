import { Button } from "@weeklyreport/ui/components/ui/button";
import { GrowingTextarea } from "@weeklyreport/ui/components/ui/growing-textarea";
import { Popover, PopoverContent, PopoverTrigger } from "@weeklyreport/ui/components/ui/popover";
import { cn } from "@weeklyreport/ui/lib/utils";
import { type JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { usePhone } from "../../../../shared/hooks/viewport/use-phone";
import { stageDisplayList } from "../../../../shared/lib/format/stage/stage-label";
import type { ItemComposerProps } from "../../model/contextual-entry-contract";
import { StageIcon, StageToggles } from "../overview-record-context/overview-stages";
import { PHONE_ENTRY_FIELD, PhoneEntryFrame } from "../phone/phone-entry-frame";

export interface EntryFormProps {
  readonly input: React.RefObject<HTMLTextAreaElement | null>;
  readonly target: ItemComposerProps["target"];
  readonly view: ItemComposerProps["view"];
  readonly value: ItemComposerProps["value"];
  readonly onChange: ItemComposerProps["onChange"];
  readonly onDetails: (origin: HTMLElement) => void;
  readonly choosing: boolean;
  readonly setChoosing: (open: boolean) => void;
  readonly changed: () => void;
  readonly formLabel: string;
  readonly textareaLabel: string;
  readonly placeholder: string;
  readonly focusKey: string;
  readonly onSubmit: (event: React.SubmitEvent<HTMLFormElement>) => void;
  readonly onBlur: (event: React.FocusEvent<HTMLFormElement>) => void;
  readonly onKeyDown: (event: React.KeyboardEvent<HTMLTextAreaElement>) => void;
}

interface EntryStagesProps {
  readonly choosing: boolean;
  readonly setChoosing: (open: boolean) => void;
  readonly value: ItemComposerProps["value"];
  readonly view: ItemComposerProps["view"];
  readonly onChange: ItemComposerProps["onChange"];
}

interface EntryStagesTriggerProps {
  readonly stageName: string;
  readonly stageNames: readonly string[];
}

function EntryStagesTrigger(props: EntryStagesTriggerProps): JSX.Element {
  const t = useTranslations("leadOverview");
  const label = t("sh.sl", { name: props.stageName });
  return (
    <PopoverTrigger asChild>
      <Button variant="ghost" size="icon-sm" aria-label={label} title={label}>
        <StageIcon name={props.stageNames[0] ?? ""} />
      </Button>
    </PopoverTrigger>
  );
}

function EntryStages({
  choosing,
  setChoosing,
  value,
  view,
  onChange,
}: EntryStagesProps): JSX.Element {
  const locale = useAppLocale();
  const stageName = stageDisplayList(value.stageNames, locale);
  return (
    <Popover open={choosing} onOpenChange={setChoosing}>
      <EntryStagesTrigger stageName={stageName} stageNames={value.stageNames} />
      <PopoverContent
        onEscapeKeyDown={(event) => {
          event.stopPropagation();
          setChoosing(false);
        }}
      >
        <StageToggles
          selected={value.stageNames}
          owned={view.eligibleStages}
          onChange={(stageNames) => {
            onChange({ ...value, stageNames });
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

function EntryTextarea({
  input,
  phone,
  ...props
}: EntryFormProps & { readonly phone: boolean }): JSX.Element {
  return (
    <GrowingTextarea
      ref={input}
      data-overview-focus={`entry:${props.focusKey}`}
      placeholder={props.placeholder}
      aria-label={props.textareaLabel}
      value={props.value.text}
      disabled={props.view.pending}
      className={cn(
        "min-h-11 rounded-md border border-[var(--color-border-strong)] bg-card px-3 py-2 text-base focus-visible:ring-1 focus-visible:ring-ring md:text-sm",
        phone && PHONE_ENTRY_FIELD,
      )}
      onChange={(event) => {
        props.changed();
        props.onChange({ ...props.value, text: event.target.value });
      }}
      onKeyDown={props.onKeyDown}
    />
  );
}

// The stage picker joins the controls only where a product offers a choice.
function stagePicker(props: EntryFormProps): JSX.Element | null {
  if (props.target.parent.kind !== "product" || props.view.eligibleStages.length < 2) return null;
  return (
    <EntryStages
      choosing={props.choosing}
      setChoosing={props.setChoosing}
      value={props.value}
      view={props.view}
      onChange={props.onChange}
    />
  );
}

// Controls answer the week page at the thumb height: both action buttons
// rest at 44 px so a save never asks for a pointer.
function EntryControls(props: EntryFormProps): JSX.Element | null {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  if (props.value.text.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {stagePicker(props)}
      <Button
        type="button"
        variant="ghost"
        size="touch"
        onClick={(event) => {
          props.onDetails(event.currentTarget);
        }}
      >
        {t("sh.md")}
      </Button>
      <Button type="submit" size="touch" disabled={props.view.pending}>
        {tc("actions.save")}
      </Button>
    </div>
  );
}

function EntryErrors({ view }: Pick<ItemComposerProps, "view">): JSX.Element {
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

// The stage of the last record is reused, so a phone asks for it only when there is none.
function PhoneEntryProblems(props: EntryFormProps): JSX.Element | null {
  const { view, value, target, onChange } = props;
  const problems = [...Object.values(view.errors), ...(view.message ? [view.message] : [])];
  if (problems.length === 0) return null;
  return (
    <>
      {problems.map((problem) => (
        <p key={problem} role="alert" className="text-compact text-destructive">
          {problem}
        </p>
      ))}
      {target.parent.kind === "product" && view.eligibleStages.length > 1 ? (
        <StageToggles
          selected={value.stageNames}
          owned={view.eligibleStages}
          onChange={(stageNames) => {
            onChange({ ...value, stageNames });
          }}
        />
      ) : null}
    </>
  );
}

function PhoneEntry(props: EntryFormProps): JSX.Element {
  return (
    <>
      <PhoneEntryFrame
        week={props.target.week}
        type="submit"
        disabled={props.view.pending}
        onAdd={() => props.value.text.trim() !== ""}
      >
        <EntryTextarea {...props} phone />
      </PhoneEntryFrame>
      <PhoneEntryProblems {...props} />
    </>
  );
}

function WideEntry(props: EntryFormProps): JSX.Element {
  return (
    <>
      <EntryTextarea {...props} phone={false} />
      <EntryControls {...props} />
      <EntryErrors view={props.view} />
    </>
  );
}

export function EntryForm(props: EntryFormProps): JSX.Element {
  const phone = usePhone();
  return (
    <form
      aria-label={props.formLabel}
      onSubmit={props.onSubmit}
      className="grid gap-2"
      onBlur={props.onBlur}
    >
      {phone ? <PhoneEntry {...props} /> : <WideEntry {...props} />}
    </form>
  );
}
