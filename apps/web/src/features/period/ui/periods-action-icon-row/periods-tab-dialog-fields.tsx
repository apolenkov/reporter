"use client";

import {
  formatOrganizationMoment,
  fromOrganizationWallClock,
  MAX_WEEK_LABEL_LENGTH,
  organizationZoneLabel,
} from "@weeklyreport/shared";
import { Input } from "@weeklyreport/ui/components/ui/forms/controls";
import { Field } from "@weeklyreport/ui/components/ui/forms/field";
import { type ChangeEvent, type JSX, type RefObject, useLayoutEffect, useRef } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";

// An input change command: reads the field value and passes it on.
function inputChanger(handler: (value: string) => void) {
  return (event: ChangeEvent<HTMLInputElement>): void => {
    handler(event.target.value);
  };
}

interface CreatePeriodFieldsProps {
  readonly envelopeFrozen: boolean;
  readonly periodStart: string;
  readonly periodStartError: string | null;
  readonly onPeriodStartChange: (value: string) => void;
  readonly periodEnd: string;
  readonly onPeriodEndChange: (value: string) => void;
  readonly isEdit: boolean;
  readonly periodEndError: string | null;
  readonly deadline: string;
  readonly onDeadlineChange: (value: string) => void;
  readonly deadlineError: string | null;
  readonly deadlineClearHint: string | null;
  readonly timeZone: string;
  readonly weekLabel: string;
  readonly onWeekLabelChange: (value: string) => void;
}

const FROZEN_ENVELOPE_ID = "period-envelope-frozen";

function frozenNoteId(envelopeFrozen: boolean): string | undefined {
  return envelopeFrozen ? FROZEN_ENVELOPE_ID : undefined;
}

// The field adds the id of its own error after these.
function deadlineDescribedBy(envelopeFrozen: boolean, hasClearHint: boolean): string {
  return [
    "period-deadline-timeframe-hint",
    frozenNoteId(envelopeFrozen),
    hasClearHint ? "period-deadline-hint" : undefined,
  ]
    .filter(Boolean)
    .join(" ");
}

function PeriodStartField({
  envelopeFrozen,
  periodStart,
  periodStartError,
  onPeriodStartChange,
}: Pick<
  CreatePeriodFieldsProps,
  "envelopeFrozen" | "periodStart" | "periodStartError" | "onPeriodStartChange"
>) {
  const t = useTranslations("adminPeriod");
  return (
    <Field id="period-start" label={t("dialog.periodStart")} required error={periodStartError}>
      <Input
        disabled={envelopeFrozen}
        type="date"
        name="periodStart"
        autoComplete="off"
        value={periodStart}
        onChange={(e) => {
          onPeriodStartChange(e.target.value);
        }}
        aria-describedby={frozenNoteId(envelopeFrozen)}
        data-testid="periods-create-start"
      />
    </Field>
  );
}

type PeriodEndProps = Pick<
  CreatePeriodFieldsProps,
  "envelopeFrozen" | "periodEnd" | "onPeriodEndChange" | "isEdit" | "periodEndError"
>;

function PeriodEndField({
  envelopeFrozen,
  periodEnd,
  onPeriodEndChange,
  isEdit,
  periodEndError,
}: PeriodEndProps) {
  const t = useTranslations("adminPeriod");
  return (
    <Field
      id="period-end"
      label={t("dialog.periodEnd")}
      required={isEdit}
      markOptional
      error={periodEndError}
    >
      <Input
        disabled={envelopeFrozen}
        type="date"
        name="periodEnd"
        autoComplete="off"
        value={periodEnd}
        onChange={inputChanger(onPeriodEndChange)}
        aria-required={isEdit}
        aria-describedby={frozenNoteId(envelopeFrozen)}
        data-testid="periods-create-end"
      />
    </Field>
  );
}

// An empty or half-typed value has no moment; the zone is then named as of today.
function useDeadlineReadback(deadline: string, timeZone: string) {
  const t = useTranslations("adminPeriod");
  const locale = useAppLocale();
  const entered = fromOrganizationWallClock(deadline, timeZone);
  const hasMoment = !Number.isNaN(entered.getTime());
  const zone = organizationZoneLabel(timeZone, hasMoment ? entered : new Date(), locale);
  const readback = hasMoment
    ? t("dialog.deadlineReadback", {
        deadline: formatOrganizationMoment(entered, timeZone, locale),
      })
    : t("dialog.deadlineZoneHint", { zone });
  return { zone, readback };
}

function DeadlineNotes({
  readback,
  clearHint,
}: {
  readonly readback: string;
  readonly clearHint: string | null;
}) {
  return (
    <>
      <p
        id="period-deadline-timeframe-hint"
        className="text-compact text-[var(--color-muted-foreground)]"
      >
        {readback}
      </p>
      {clearHint && (
        <p
          id="period-deadline-hint"
          data-testid="periods-deadline-hint"
          className="text-compact text-[var(--color-muted-foreground)]"
        >
          {clearHint}
        </p>
      )}
    </>
  );
}

type DeadlineProps = Pick<
  CreatePeriodFieldsProps,
  | "envelopeFrozen"
  | "deadline"
  | "onDeadlineChange"
  | "deadlineError"
  | "deadlineClearHint"
  | "timeZone"
>;

function DeadlineField(props: DeadlineProps) {
  const t = useTranslations("adminPeriod");
  const { zone, readback } = useDeadlineReadback(props.deadline, props.timeZone);
  const clearHint = props.deadlineError ? null : props.deadlineClearHint;
  return (
    <Field
      id="period-deadline"
      label={t("dialog.deadline", { zone })}
      markOptional
      error={props.deadlineError}
    >
      <Input
        disabled={props.envelopeFrozen}
        type="datetime-local"
        name="deadline"
        autoComplete="off"
        value={props.deadline}
        onChange={(e) => {
          props.onDeadlineChange(e.target.value);
        }}
        aria-describedby={deadlineDescribedBy(props.envelopeFrozen, Boolean(clearHint))}
        data-testid="periods-create-deadline"
      />
      <DeadlineNotes readback={readback} clearHint={clearHint} />
    </Field>
  );
}

function WeekLabelField({
  weekLabel,
  onWeekLabelChange,
}: Pick<CreatePeriodFieldsProps, "weekLabel" | "onWeekLabelChange">) {
  const t = useTranslations("adminPeriod");
  return (
    <Field id="period-label" label={t("dialog.periodLabel")} markOptional>
      <Input
        type="text"
        name="weekLabel"
        autoComplete="off"
        value={weekLabel}
        onChange={(e) => {
          onWeekLabelChange(e.target.value);
        }}
        maxLength={MAX_WEEK_LABEL_LENGTH}
        placeholder={t("dialog.periodLabelPlaceholder")}
        data-testid="periods-create-label"
      />
    </Field>
  );
}

function useRevealFieldError(
  root: RefObject<HTMLDivElement | null>,
  error: string | null,
  id: string,
) {
  useLayoutEffect(() => {
    if (!error) return;
    const message = root.current?.querySelector(`#${id}-error`);
    message?.closest('[data-slot="field"]')?.scrollIntoView({ block: "end", inline: "nearest" });
  }, [error, id, root]);
}

export function CreatePeriodFields(props: CreatePeriodFieldsProps): JSX.Element {
  const root = useRef<HTMLDivElement>(null);
  useRevealFieldError(root, props.periodStartError, "period-start");
  useRevealFieldError(root, props.periodEndError, "period-end");
  useRevealFieldError(root, props.deadlineError, "period-deadline");
  const t = useTranslations("adminPeriod");
  return (
    <div ref={root} className="mt-4 space-y-4">
      {props.envelopeFrozen && (
        <p id={FROZEN_ENVELOPE_ID} className="text-sm text-[var(--color-muted-foreground)]">
          {t("dialog.frozenNote")}
        </p>
      )}
      <PeriodStartField {...props} />
      <PeriodEndField {...props} />
      <DeadlineField {...props} />
      <WeekLabelField {...props} />
    </div>
  );
}
