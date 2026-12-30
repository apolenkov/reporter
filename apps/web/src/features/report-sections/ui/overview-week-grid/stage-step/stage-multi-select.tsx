"use client";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { Checkbox } from "@weeklyreport/ui/components/ui/forms/controls";
import type { JSX } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../../i18n/provider";
import { stageDisplayName } from "../../../../../shared/lib/format/stage/stage-label";
import { useFormKeys } from "../../../../../shared/lib/keyboard/form-keys";
import { AlertTriangleIcon, RemoveIcon } from "../../stage/stage-scope-icons";

interface StageMultiSelectProps {
  readonly id: string;
  readonly value: readonly string[];
  readonly stages: readonly string[];
  readonly error?: string | undefined;
  readonly onChange: (next: string[]) => void;
  readonly previewSeverity?: "at-risk" | "blocked" | undefined;
}

interface StageScopeLabels {
  readonly t: AppTranslator<"leadOverview">;
  readonly tc: AppTranslator<"common">;
  readonly locale: ReturnType<typeof useAppLocale>;
}

function computeBannerText({
  selected,
  previewSeverity,
  t,
  tc,
  locale,
}: StageScopeLabels & {
  readonly selected: readonly string[];
  readonly previewSeverity: "at-risk" | "blocked";
}): string {
  const severityLabel =
    previewSeverity === "blocked" ? tc("statuses.blocked") : tc("statuses.atRisk");
  const [onlySelected] = selected;
  if (onlySelected === undefined) {
    return "";
  }
  if (selected.length === 1) {
    return t("ss.s1", { stage: stageDisplayName(onlySelected, locale), severity: severityLabel });
  }
  return t("ss.s2", { severity: severityLabel });
}

function isStageSelected(selected: readonly string[], stage: string): boolean {
  return selected.includes(stage);
}

function deriveStageScopePresentation({
  selected,
  previewSeverity,
  t,
  tc,
  locale,
}: StageScopeLabels & {
  readonly selected: readonly string[];
  readonly previewSeverity: "at-risk" | "blocked" | undefined;
}) {
  return {
    bannerText: previewSeverity
      ? computeBannerText({ selected, previewSeverity, t, tc, locale })
      : "",
  };
}

// A saved record can outlive the stages it names (an admin may reassign a
// product stage after the record was written). An unavailable name has no
// checkbox, so it is shown as a removable chip rather than dropped: the
// server stays the authority on ownership, and an untouched saved name still
// travels in the payload until the lead removes it.
function useStageSelection({ value, stages, onChange, previewSeverity }: StageMultiSelectProps) {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  const locale = useAppLocale();
  const selected = value.filter((stage) => stages.includes(stage));
  const unavailable = value.filter((stage) => !stages.includes(stage));
  const isSelected = (stage: string) => isStageSelected(selected, stage);
  const remove = (stage: string) => {
    const next = value.filter((item) => item !== stage);
    // A sole assigned stage has no checkbox, so the displayed choice must also be saved.
    onChange(next.length === 0 && stages.length === 1 ? [...stages] : next);
  };
  const toggle = (stage: string) => {
    if (isSelected(stage)) remove(stage);
    else onChange([...value, stage]);
  };
  const { bannerText } = deriveStageScopePresentation({
    selected,
    previewSeverity,
    t,
    tc,
    locale,
  });
  return { t, unavailable, isSelected, toggle, remove, bannerText };
}

export function StageMultiSelect(props: StageMultiSelectProps): JSX.Element {
  const { id, stages, error } = props;
  const { t, unavailable, isSelected, toggle, remove, bannerText } = useStageSelection(props);
  const helperId = stages.length > 1 ? `${id}-hint` : undefined;
  const errorId = `${id}-error`;

  return (
    <fieldset
      className="min-w-0"
      aria-describedby={error ? [helperId, errorId].filter(Boolean).join(" ") : helperId}
      aria-invalid={error ? "true" : "false"}
    >
      <legend className="mb-2 block text-compact font-semibold text-[var(--color-muted-foreground)]">
        {t("sh.st")}
      </legend>
      {helperId && <StageHelperText id={helperId} t={t} />}
      {bannerText && <StageScopeBanner text={bannerText} />}
      <StageChoices stages={stages} isSelected={isSelected} onToggle={toggle} />
      {unavailable.length > 0 && <UnassignedStageChips stages={unavailable} onRemove={remove} />}
      {error && (
        <p id={errorId} role="alert" className="mt-2 text-compact text-[var(--color-destructive)]">
          {error}
        </p>
      )}
    </fieldset>
  );
}

function StageHelperText({
  id,
  t,
}: {
  readonly id: string;
  readonly t: AppTranslator<"leadOverview">;
}) {
  return (
    <p id={id} className="mb-2 text-compact text-[var(--color-muted-foreground)]">
      {t("ss.h")}
    </p>
  );
}

function StageScopeBanner({ text }: { readonly text: string }) {
  return (
    <div
      data-testid="stage-scope-banner"
      role="status"
      aria-live="polite"
      className="mb-2 flex w-full items-center gap-2 rounded-md border border-[var(--color-status-at-risk-border)] bg-[var(--color-status-at-risk-bg)] px-3 py-2 text-compact text-[var(--color-status-at-risk-fg)]"
    >
      <AlertTriangleIcon />
      <span>{text}</span>
    </div>
  );
}

// Saved names the lead can no longer assign: the record keeps them, so they are
// visible and removable here instead of silently disappearing from the dialog.
const UNASSIGNED_STAGE_CHIP_CLASS =
  "inline-flex min-h-[var(--touch-target-min)] max-w-full items-center gap-2 rounded-[var(--radius-pill)] border border-dashed border-[var(--color-status-at-risk-border)] bg-[var(--color-status-at-risk-bg)] px-3 py-1 text-compact font-semibold text-[var(--color-status-at-risk-fg)] hover:bg-[var(--color-surface-hover)]";

function UnassignedStageChip({
  stage,
  onRemove,
}: {
  readonly stage: string;
  readonly onRemove: (stage: string) => void;
}) {
  const t = useTranslations("leadOverview");
  const locale = useAppLocale();
  const displayName = stageDisplayName(stage, locale);
  const onKeyDown = useFormKeys();
  return (
    <Button
      variant="bare"
      type="button"
      aria-label={t("ss.ra", { stage: displayName })}
      className={UNASSIGNED_STAGE_CHIP_CLASS}
      onKeyDown={onKeyDown}
      onClick={() => {
        onRemove(stage);
      }}
    >
      <span className="truncate">{t("ss.na", { stage: displayName })}</span>
      <RemoveIcon />
    </Button>
  );
}

function UnassignedStageChips({
  stages,
  onRemove,
}: {
  readonly stages: readonly string[];
  readonly onRemove: (stage: string) => void;
}) {
  return (
    <div data-testid="unassigned-stage-chips" className="mt-2 flex flex-wrap gap-2">
      {stages.map((stage) => (
        <UnassignedStageChip key={stage} stage={stage} onRemove={onRemove} />
      ))}
    </div>
  );
}

function NoStages() {
  const t = useTranslations("leadOverview");
  return (
    <div className="rounded-xl border border-dashed border-[var(--color-border-strong)] bg-[var(--color-muted)] px-3 py-2.5 text-sm text-[var(--color-muted-foreground)]">
      {t("ss.ns")}
    </div>
  );
}

function SoleStage({ stage }: { readonly stage: string }) {
  const t = useTranslations("leadOverview");
  const locale = useAppLocale();
  return (
    <div className="inline-flex min-h-8.5 max-w-full flex-wrap items-center gap-x-2 rounded-[1.0625rem] [overflow-wrap:anywhere] border border-[var(--color-border)] bg-[var(--color-surface-empty)] px-3 py-1 text-compact font-semibold text-[var(--color-muted-foreground)]">
      {stageDisplayName(stage, locale)}
      <span className="text-compact font-medium">{t("ss.aa")}</span>
    </div>
  );
}

// A lone assigned stage is applied automatically — shown as a static chip so
// the user cannot deselect the only valid scope.
function StageChoices({
  stages,
  isSelected,
  onToggle,
}: {
  readonly stages: readonly string[];
  readonly isSelected: (stage: string) => boolean;
  readonly onToggle: (stage: string) => void;
}) {
  const singleStage = stages.length === 1 ? stages[0] : undefined;
  if (stages.length === 0) return <NoStages />;
  if (singleStage) return <SoleStage stage={singleStage} />;
  return (
    <div data-testid="stage-checkbox-group" className="flex flex-wrap gap-2">
      {stages.map((stage) => (
        <StageChoice key={stage} stage={stage} checked={isSelected(stage)} onToggle={onToggle} />
      ))}
    </div>
  );
}

const STAGE_CHOICE_CLASS =
  "inline-flex min-h-[var(--touch-target-min)] items-center gap-2 rounded-[var(--radius-pill)] border px-3 py-1 text-compact font-semibold transition-colors";
const STAGE_CHOICE_CHECKED_CLASS =
  "border-[var(--color-brand-accent)] bg-[var(--color-success)] text-[var(--color-primary)]";
const STAGE_CHOICE_UNCHECKED_CLASS =
  "border-[var(--color-border-strong)] bg-[var(--color-card)] text-[var(--color-foreground)] hover:border-[var(--color-brand-accent)]";

function StageChoice({
  stage,
  checked,
  onToggle,
}: {
  readonly stage: string;
  readonly checked: boolean;
  readonly onToggle: (stage: string) => void;
}) {
  const locale = useAppLocale();
  const onKeyDown = useFormKeys();
  return (
    <label
      className={`${STAGE_CHOICE_CLASS} ${
        checked ? STAGE_CHOICE_CHECKED_CLASS : STAGE_CHOICE_UNCHECKED_CLASS
      }`}
    >
      <Checkbox
        checked={checked}
        onKeyDown={onKeyDown}
        onChange={() => {
          onToggle(stage);
        }}
      />
      {stageDisplayName(stage, locale)}
    </label>
  );
}
