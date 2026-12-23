import { Button } from "@weeklyreport/ui/components/ui/button";
import { Select } from "@weeklyreport/ui/components/ui/forms/controls";
import { type JSX, useId, useState } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { Parent, RiskComposerProps } from "../../model/contextual-entry-contract";
import { useFocusOnMount } from "../status-overview/use-focus-on-mount";
import {
  InlineRecordActions,
  InlineRecordOwnedStages,
  InlineRecordTextField,
} from "./status-overview-inline-item-text-field";

type SharedView = RiskComposerProps["view"];

export function shouldHideSingleRecordStage(
  view: SharedView,
  selected: readonly string[],
): boolean {
  if (!view.compactContext || Boolean(view.errors.stageNames)) return false;
  return (
    view.eligibleStages.length === 1 &&
    selected.length === 1 &&
    selected[0] === view.eligibleStages[0]
  );
}

export function InlineRecordHeader({
  parent,
  view,
}: {
  readonly parent: Parent;
  readonly view: SharedView;
}): JSX.Element | null {
  const t = useTranslations("leadOverview");
  if (view.compactContext) return null;
  return (
    <p className="text-sm [overflow-wrap:anywhere] hyphens-auto">
      {parent.kind === "product" ? t("sh.p") : t("sh.a")}: <strong>{parent.name}</strong> ·{" "}
      {t("sh.au")}: <strong>{view.authorName}</strong>
    </p>
  );
}

export function InlineRecordContextErrors({
  parent,
  view,
}: {
  readonly parent: Parent;
  readonly view: SharedView;
}): JSX.Element {
  const fields = [
    "parent",
    "identity",
    "authorName",
    ...(parent.kind === "activity" ? ["stageNames"] : []),
  ];
  return (
    <>
      {fields.map(
        (field) =>
          view.errors[field] && (
            <p key={field} role="alert" className="text-sm text-[var(--color-destructive)]">
              {view.errors[field]}
            </p>
          ),
      )}
      {view.message && (
        <p role="alert" className="text-sm text-[var(--color-destructive)]">
          {view.message}
        </p>
      )}
    </>
  );
}

function RiskDetailsSection({
  id,
  alwaysOpen,
  expanded,
  onToggle,
  value,
  view,
  onChange,
}: Pick<RiskComposerProps, "value" | "view" | "onChange"> & {
  readonly id: string;
  readonly alwaysOpen: boolean;
  readonly expanded: boolean;
  readonly onToggle: () => void;
}) {
  const t = useTranslations("leadOverview");
  return (
    <>
      {!alwaysOpen && (
        <>
          <p className="text-sm text-[var(--color-muted-foreground)]">{t("rf.rh")}</p>
          <Button
            type="button"
            variant="outline"
            size="touch"
            aria-expanded={expanded}
            aria-controls={`${id}-details`}
            onClick={onToggle}
          >
            {t("rf.ai")}
          </Button>
        </>
      )}
      {expanded && (
        <div id={`${id}-details`} className="grid min-w-0 gap-2.5 sm:grid-cols-2">
          <InlineRecordTextField
            id={id}
            name="impact"
            label={t("sh.i")}
            required={false}
            compact={alwaysOpen}
            value={value.impact ?? ""}
            error={view.errors.impact}
            pending={view.pending}
            onTextChange={(impact) => {
              onChange({ ...value, impact: impact || null });
            }}
          />
          <InlineRecordTextField
            id={id}
            name="mitigation"
            label={t("sh.m")}
            required={false}
            compact={alwaysOpen}
            value={value.mitigation ?? ""}
            error={view.errors.mitigation}
            pending={view.pending}
            onTextChange={(mitigation) => {
              onChange({ ...value, mitigation: mitigation || null });
            }}
          />
        </div>
      )}
    </>
  );
}

export function StatusOverviewInlineRiskForm(props: RiskComposerProps): JSX.Element {
  const t = useTranslations("leadOverview");
  const { target, value, view, onChange, onSubmit, onCancel } = props;
  const id = useId();
  const primary = useFocusOnMount<HTMLTextAreaElement>();
  const alwaysOpen = view.defaultDetailsOpen === true;
  const [detailsOpen, setDetailsOpen] = useState(alwaysOpen);
  if (Boolean(view.errors.impact || view.errors.mitigation) && !detailsOpen) setDetailsOpen(true);
  const expanded = alwaysOpen || detailsOpen;
  const hideStage = shouldHideSingleRecordStage(view, value.stageNames);
  return (
    <form
      autoComplete="off"
      aria-label={t("rf.ar", { name: target.parent.name })}
      aria-busy={view.pending}
      onSubmit={(event) => {
        event.preventDefault();
        if (view.canSubmit && !view.pending) onSubmit();
      }}
      className="grid min-w-0 gap-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-3"
    >
      <InlineRecordHeader parent={target.parent} view={view} />
      <div className="grid min-w-0 gap-2.5 sm:grid-cols-[minmax(0,1fr)_11rem]">
        <InlineRecordTextField
          id={id}
          name="text"
          label={t("sh.r")}
          required
          compact={alwaysOpen}
          value={value.text}
          error={view.errors.text}
          pending={view.pending}
          inputRef={primary}
          onTextChange={(text) => {
            onChange({ ...value, text });
          }}
        />
        <Severity value={value} view={view} onChange={onChange} id={id} />
      </div>
      {target.parent.kind === "product" && !hideStage && (
        <InlineRecordOwnedStages
          stageNames={value.stageNames}
          view={view}
          id={id}
          onStagesChange={(stageNames) => {
            onChange({ ...value, stageNames });
          }}
        />
      )}
      <RiskDetailsSection
        id={id}
        alwaysOpen={alwaysOpen}
        expanded={expanded}
        onToggle={() => {
          setDetailsOpen(!expanded);
        }}
        value={value}
        view={view}
        onChange={onChange}
      />
      <InlineRecordContextErrors parent={target.parent} view={view} />
      {view.pending && (
        <p role="status" className="text-sm">
          {t("rf.sr")}
        </p>
      )}
      <InlineRecordActions saveLabel={t("rf.sv")} view={view} onCancel={onCancel} />
    </form>
  );
}

function Severity({
  value,
  view,
  onChange,
  id,
}: Pick<RiskComposerProps, "value" | "view" | "onChange"> & { readonly id: string }) {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  return (
    <label className="grid gap-1 text-sm">
      <span className="font-medium">{t("sh.sv")}</span>
      <Select
        name="severity"
        value={value.severity}
        required
        disabled={view.pending}
        aria-invalid={Boolean(view.errors.severity)}
        aria-describedby={view.errors.severity ? `${id}-severity` : undefined}
        onChange={(event) => {
          onChange({ ...value, severity: event.target.value as typeof value.severity });
        }}
      >
        <option value="at-risk">{tc("statuses.atRisk")}</option>
        <option value="blocked">{tc("statuses.blocked")}</option>
      </Select>
      {view.errors.severity && <span id={`${id}-severity`}>{view.errors.severity}</span>}
    </label>
  );
}
