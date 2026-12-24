"use client";

import type { TrafficLightStatus } from "@weeklyreport/shared";
import { trafficLightToCanonical } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { Input, Textarea } from "@weeklyreport/ui/components/ui/forms/controls";
import { Field } from "@weeklyreport/ui/components/ui/forms/field";
import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";
import { StatusGlyph } from "../../../shared/ui/feedback/slide-status-badge";
import type { LeadActivityCard } from "../../report-sections";
import { useStatusPick } from "../model/controls/use-status-pick";

const STATUS_LABEL_KEYS = {
  green: "activity.onTrack",
  yellow: "activity.atRisk",
  red: "activity.blocked",
} as const;

const STATUS_OPTIONS: readonly {
  readonly value: TrafficLightStatus;
}[] = [{ value: "green" }, { value: "yellow" }, { value: "red" }];

interface ActivityStatusHandlers {
  readonly readOnly: boolean;
  readonly onStatusChange: (activityId: string, status: TrafficLightStatus) => void;
  // Unbacked raise (At risk/Blocked with no covering risk) routes here so the
  // host can open risk creation instead of writing status alone.
  readonly onRaiseRequiresRisk: (activityId: string, severity: "at-risk" | "blocked") => void;
  // Weekly title override; null resets to the catalogue name.
  readonly onTitleChange: (activityId: string, titleOverride: string | null) => void;
  // Weekly description (the note column).
  readonly onDescriptionChange: (activityId: string, note: string | null) => void;
}

interface ActivityStatusSectionProps extends ActivityStatusHandlers {
  readonly activities: readonly LeadActivityCard[];
}

interface ActivityCardProps extends ActivityStatusHandlers {
  readonly card: LeadActivityCard;
}

const PILL_CLASS =
  "inline-flex min-h-[var(--touch-target-min)] md:min-h-8.5 items-center gap-1.5 rounded-[var(--radius-pill)] border px-3 py-1 text-compact font-semibold transition-colors";
const ACTIVE_PILL_CLASS =
  "border-[var(--color-primary)] bg-[var(--color-success)] text-[var(--color-primary)]";
const IDLE_PILL_CLASS =
  "border-[var(--card-surface-border)] bg-[color-mix(in_srgb,var(--color-card)_70%,transparent)] text-[var(--color-muted-foreground)] hover:border-[var(--color-border)] hover:bg-[var(--color-card)]";

function StatusPill({
  option,
  isActive,
  disabled,
  onSelect,
}: {
  readonly option: (typeof STATUS_OPTIONS)[number];
  readonly isActive: boolean;
  readonly disabled: boolean;
  readonly onSelect: () => void;
}) {
  const t = useTranslations("leadPeriod");
  const label = t(STATUS_LABEL_KEYS[option.value]);
  return (
    <Button
      type="button"
      variant="bare"
      aria-pressed={isActive}
      disabled={disabled}
      onClick={onSelect}
      className={[PILL_CLASS, isActive ? ACTIVE_PILL_CLASS : IDLE_PILL_CLASS].join(" ")}
    >
      <StatusGlyph status={trafficLightToCanonical(option.value)} className="size-3.5" />
      {label}
    </Button>
  );
}

interface StatusPillRowProps {
  readonly activityName: string;
  readonly displayStatus: TrafficLightStatus;
  readonly readOnly: boolean;
  readonly onPick: (next: TrafficLightStatus) => void;
}

function StatusPillRow({ activityName, displayStatus, readOnly, onPick }: StatusPillRowProps) {
  const t = useTranslations("leadPeriod");
  return (
    <div
      role="group"
      aria-label={t("activity.statusFor", { name: activityName })}
      className="inline-flex items-center gap-1.5"
    >
      {STATUS_OPTIONS.map((option) => (
        <StatusPill
          key={option.value}
          option={option}
          isActive={displayStatus === option.value}
          disabled={readOnly}
          onSelect={() => {
            onPick(option.value);
          }}
        />
      ))}
    </div>
  );
}

function RefusalNotice() {
  const t = useTranslations("leadPeriod");
  return (
    <p
      role="status"
      // w-0 + min-w-full: the message adopts the pill row's width instead
      // of contributing its own intrinsic width — a long message must
      // never widen this flex cell and shove the pills leftward.
      className="mt-1 w-0 min-w-full text-right text-compact text-[var(--color-destructive)]"
    >
      {t("activity.refusal")}
    </p>
  );
}

type ActivityStatusPillsProps = Pick<
  ActivityCardProps,
  "card" | "readOnly" | "onStatusChange" | "onRaiseRequiresRisk"
>;

export function ActivityStatusPills({
  card,
  readOnly,
  onStatusChange,
  onRaiseRequiresRisk,
}: ActivityStatusPillsProps): JSX.Element {
  const { displayStatus, refused, pick } = useStatusPick({
    card,
    onStatusChange,
    onRaiseRequiresRisk,
  });

  return (
    <div>
      <StatusPillRow
        activityName={card.activityName}
        displayStatus={displayStatus}
        readOnly={readOnly}
        onPick={pick}
      />
      {refused && <RefusalNotice />}
    </div>
  );
}

function ActivityIdentity({ card }: { readonly card: LeadActivityCard }) {
  const t = useTranslations("leadPeriod");
  const linkedNames = card.linkedProducts.map((p) => p.productName).join(", ");
  return (
    <div className="min-w-0">
      <span className="block truncate text-sm font-medium text-[var(--color-foreground)]">
        {card.displayTitle}
      </span>
      {/* Catalogue identity stays visible beside the weekly override. */}
      <span className="block truncate text-xs text-[var(--color-muted-foreground)]">
        {t("activity.catalogue", { name: card.activityName })}
      </span>
      {linkedNames ? (
        <span className="block truncate text-xs text-[var(--color-muted-foreground)]">
          {t("activity.products", { names: linkedNames })}
        </span>
      ) : null}
    </div>
  );
}

type TitleControlProps = Pick<ActivityCardProps, "card" | "readOnly" | "onTitleChange">;
type DescriptionFieldProps = Pick<ActivityCardProps, "card" | "readOnly" | "onDescriptionChange">;

function WeeklyTitleField({ card, readOnly, onTitleChange }: TitleControlProps) {
  const t = useTranslations("leadPeriod");
  return (
    <Field id={`activity-title-field-${card.activityId}`} label={t("activity.weeklyTitle")}>
      <Input
        type="text"
        value={card.titleOverride ?? ""}
        placeholder={card.activityName}
        disabled={readOnly}
        onChange={(event) => {
          onTitleChange(card.activityId, event.target.value);
        }}
        data-testid={`activity-title-${card.activityId}`}
      />
    </Field>
  );
}

function DescriptionField({ card, readOnly, onDescriptionChange }: DescriptionFieldProps) {
  const t = useTranslations("leadPeriod");
  return (
    <Field id={`activity-description-field-${card.activityId}`} label={t("activity.description")}>
      <Textarea
        value={card.note ?? ""}
        rows={2}
        disabled={readOnly}
        onChange={(event) => {
          onDescriptionChange(card.activityId, event.target.value);
        }}
        data-testid={`activity-description-${card.activityId}`}
      />
    </Field>
  );
}

function TitleResetButton({ card, readOnly, onTitleChange }: TitleControlProps) {
  const t = useTranslations("leadPeriod");
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="justify-self-start"
      disabled={readOnly}
      onClick={() => {
        onTitleChange(card.activityId, null);
      }}
      data-testid={`activity-title-reset-${card.activityId}`}
    >
      {t("activity.resetTitle")}
    </Button>
  );
}

type ActivityOverridesProps = Pick<
  ActivityCardProps,
  "card" | "readOnly" | "onTitleChange" | "onDescriptionChange"
>;

function ActivityOverrides({
  card,
  readOnly,
  onTitleChange,
  onDescriptionChange,
}: ActivityOverridesProps) {
  return (
    <div className="mt-3 grid gap-2 md:grid-cols-2">
      <WeeklyTitleField card={card} readOnly={readOnly} onTitleChange={onTitleChange} />
      <DescriptionField card={card} readOnly={readOnly} onDescriptionChange={onDescriptionChange} />
      {card.titleOverride != null ? (
        <TitleResetButton card={card} readOnly={readOnly} onTitleChange={onTitleChange} />
      ) : null}
    </div>
  );
}

// Status-only card plus the weekly title/description overrides; full records
// live under the activity lane, not here.
function ActivityCard({
  card,
  readOnly,
  onStatusChange,
  onRaiseRequiresRisk,
  onTitleChange,
  onDescriptionChange,
}: ActivityCardProps) {
  return (
    <li className="rounded-[var(--radius)] border border-[var(--card-surface-border)] bg-[color-mix(in_srgb,var(--color-card)_80%,transparent)] px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ActivityIdentity card={card} />
        <ActivityStatusPills
          card={card}
          readOnly={readOnly}
          onStatusChange={onStatusChange}
          onRaiseRequiresRisk={onRaiseRequiresRisk}
        />
      </div>
      <ActivityOverrides
        card={card}
        readOnly={readOnly}
        onTitleChange={onTitleChange}
        onDescriptionChange={onDescriptionChange}
      />
    </li>
  );
}

// No add/remove: activity attachment is admin-provisioned.
export function ActivityStatusSection({
  activities,
  readOnly,
  onStatusChange,
  onRaiseRequiresRisk,
  onTitleChange,
  onDescriptionChange,
}: ActivityStatusSectionProps): JSX.Element | null {
  if (activities.length === 0) return null;

  return (
    <ul className="space-y-3" data-testid="activity-status-list">
      {activities.map((card) => (
        <ActivityCard
          key={card.activityId}
          card={card}
          readOnly={readOnly}
          onStatusChange={onStatusChange}
          onRaiseRequiresRisk={onRaiseRequiresRisk}
          onTitleChange={onTitleChange}
          onDescriptionChange={onDescriptionChange}
        />
      ))}
    </ul>
  );
}
