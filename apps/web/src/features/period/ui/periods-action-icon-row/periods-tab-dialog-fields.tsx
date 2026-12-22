"use client";

import {
  formatOrganizationMoment,
  fromOrganizationWallClock,
  MAX_WEEK_LABEL_LENGTH,
  organizationZoneLabel,
} from "@weeklyreport/shared";
import type { ReactNode } from "react";
import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";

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

const FIELD_BASE_CLASS =
  "w-full rounded-[var(--radius-sm)] border px-3 py-2 text-sm text-[var(--color-foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]";
const FIELD_CLASS = `${FIELD_BASE_CLASS} border-[var(--color-border)] bg-[var(--color-card)] focus-visible:border-[var(--color-brand-accent)]`;
const INVALID_FIELD_CLASS = `${FIELD_BASE_CLASS} border-[var(--color-destructive)] bg-[var(--color-status-blocked-bg)] focus-visible:border-[var(--color-destructive)]`;

function OptionalHint() {
  const t = useTranslations("adminPeriod");
  return (
    <span className="text-xs font-normal text-[var(--color-muted-foreground)]">
      {t("dialog.optional")}
    </span>
  );
}

function FieldLabel({
  htmlFor,
  children,
}: {
  readonly htmlFor: string;
  readonly children: ReactNode;
}) {
  return (
    <label
      htmlFor={htmlFor}
      className="mb-1 block text-sm font-medium text-[var(--color-foreground)]"
    >
      {children}
    </label>
  );
}

function fieldDescribedBy(
  envelopeFrozen: boolean,
  errorMessage: string | null,
  errorId: string,
): string | undefined {
  if (envelopeFrozen) return FROZEN_ENVELOPE_ID;
  if (errorMessage) return errorId;
  return undefined;
}

function deadlineDescribedBy(
  envelopeFrozen: boolean,
  deadlineError: string | null,
  deadlineClearHint: string | null,
): string {
  const frozen = envelopeFrozen ? " period-envelope-frozen" : "";
  if (deadlineError) return `period-deadline-timeframe-hint${frozen} period-deadline-error`;
  if (deadlineClearHint) return `period-deadline-timeframe-hint${frozen} period-deadline-hint`;
  return `period-deadline-timeframe-hint${frozen}`;
}

function FieldError({
  id,
  testId,
  message,
}: {
  readonly id: string;
  readonly testId: string;
  readonly message: string;
}) {
  return (
    <p
      id={id}
      role="alert"
      data-testid={testId}
      className="mt-1 text-compact text-[var(--color-destructive)]"
    >
      {message}
    </p>
  );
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
    <div>
      <FieldLabel htmlFor="period-start">
        {t("dialog.periodStart")}
        <span className="text-[var(--color-destructive-emphasis)]">*</span>
      </FieldLabel>
      <input
        id="period-start"
        disabled={envelopeFrozen}
        type="date"
        name="periodStart"
        autoComplete="off"
        value={periodStart}
        onChange={(e) => onPeriodStartChange(e.target.value)}
        required
        aria-invalid={periodStartError !== null}
        aria-describedby={fieldDescribedBy(envelopeFrozen, periodStartError, "period-start-error")}
        data-testid="periods-create-start"
        className={periodStartError ? INVALID_FIELD_CLASS : FIELD_CLASS}
      />
      {periodStartError && (
        <FieldError
          id="period-start-error"
          testId="periods-start-error"
          message={periodStartError}
        />
      )}
    </div>
  );
}

function PeriodEndField({
  envelopeFrozen,
  periodEnd,
  onPeriodEndChange,
  isEdit,
  periodEndError,
}: Pick<
  CreatePeriodFieldsProps,
  "envelopeFrozen" | "periodEnd" | "onPeriodEndChange" | "isEdit" | "periodEndError"
>) {
  const t = useTranslations("adminPeriod");
  return (
    <div>
      <FieldLabel htmlFor="period-end">
        {t("dialog.periodEnd")}
        {isEdit ? (
          <span className="text-[var(--color-destructive-emphasis)]">*</span>
        ) : (
          <OptionalHint />
        )}
      </FieldLabel>
      <input
        id="period-end"
        disabled={envelopeFrozen}
        type="date"
        name="periodEnd"
        autoComplete="off"
        value={periodEnd}
        onChange={(e) => onPeriodEndChange(e.target.value)}
        required={isEdit}
        aria-required={isEdit}
        aria-invalid={periodEndError !== null}
        aria-describedby={fieldDescribedBy(envelopeFrozen, periodEndError, "period-end-error")}
        data-testid="periods-create-end"
        className={periodEndError ? INVALID_FIELD_CLASS : FIELD_CLASS}
      />
      {periodEndError && (
        <FieldError id="period-end-error" testId="periods-end-error" message={periodEndError} />
      )}
    </div>
  );
}

function DeadlineField({
  envelopeFrozen,
  deadline,
  onDeadlineChange,
  deadlineError,
  deadlineClearHint,
  timeZone,
}: Pick<
  CreatePeriodFieldsProps,
  | "envelopeFrozen"
  | "deadline"
  | "onDeadlineChange"
  | "deadlineError"
  | "deadlineClearHint"
  | "timeZone"
>) {
  const t = useTranslations("adminPeriod");
  const locale = useAppLocale();
  const entered = fromOrganizationWallClock(deadline, timeZone);
  const hasMoment = !Number.isNaN(entered.getTime());
  const zone = organizationZoneLabel(timeZone, hasMoment ? entered : new Date(), locale);
  return (
    <div>
      <FieldLabel htmlFor="period-deadline">
        {t("dialog.deadline", { zone })} <OptionalHint />
      </FieldLabel>
      <input
        id="period-deadline"
        disabled={envelopeFrozen}
        type="datetime-local"
        name="deadline"
        autoComplete="off"
        value={deadline}
        onChange={(e) => onDeadlineChange(e.target.value)}
        aria-invalid={deadlineError !== null}
        aria-describedby={deadlineDescribedBy(envelopeFrozen, deadlineError, deadlineClearHint)}
        data-testid="periods-create-deadline"
        className={deadlineError ? INVALID_FIELD_CLASS : FIELD_CLASS}
      />
      <p
        id="period-deadline-timeframe-hint"
        className="mt-1 text-compact text-[var(--color-muted-foreground)]"
      >
        {hasMoment
          ? t("dialog.deadlineReadback", {
              deadline: formatOrganizationMoment(entered, timeZone, locale),
            })
          : t("dialog.deadlineZoneHint", { zone })}
      </p>
      {deadlineError && (
        <FieldError
          id="period-deadline-error"
          testId="periods-deadline-error"
          message={deadlineError}
        />
      )}
      {!deadlineError && deadlineClearHint && (
        <p
          id="period-deadline-hint"
          data-testid="periods-deadline-hint"
          className="mt-1 text-compact text-[var(--color-muted-foreground)]"
        >
          {deadlineClearHint}
        </p>
      )}
    </div>
  );
}

function WeekLabelField({
  weekLabel,
  onWeekLabelChange,
}: Pick<CreatePeriodFieldsProps, "weekLabel" | "onWeekLabelChange">) {
  const t = useTranslations("adminPeriod");
  return (
    <div>
      <FieldLabel htmlFor="period-label">
        {t("dialog.periodLabel")} <OptionalHint />
      </FieldLabel>
      <input
        id="period-label"
        type="text"
        name="weekLabel"
        autoComplete="off"
        value={weekLabel}
        onChange={(e) => onWeekLabelChange(e.target.value)}
        maxLength={MAX_WEEK_LABEL_LENGTH}
        placeholder={t("dialog.periodLabelPlaceholder")}
        data-testid="periods-create-label"
        className={FIELD_CLASS}
      />
    </div>
  );
}

export function CreatePeriodFields(props: CreatePeriodFieldsProps): JSX.Element {
  const t = useTranslations("adminPeriod");
  return (
    <div className="mt-4 space-y-4">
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
