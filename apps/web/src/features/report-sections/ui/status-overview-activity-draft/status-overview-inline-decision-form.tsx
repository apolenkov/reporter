import { Button } from "@weeklyreport/ui/components/ui/button";
import { Input } from "@weeklyreport/ui/components/ui/forms/controls";
import { type JSX, useId, useState } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { DecisionComposerProps } from "../../model/contextual-entry-contract";
import { useFocusOnMount } from "../status-overview/use-focus-on-mount";
import {
  InlineRecordActions,
  InlineRecordOwnedStages,
  InlineRecordTextField,
} from "../status-overview-inline-item-editor/status-overview-inline-item-text-field";
import {
  InlineRecordContextErrors,
  InlineRecordHeader,
  shouldHideSingleRecordStage,
} from "../status-overview-inline-item-editor/status-overview-inline-risk-form";

function DecisionDetailsSection({
  id,
  alwaysOpen,
  expanded,
  onToggle,
  value,
  view,
  onChange,
}: Pick<DecisionComposerProps, "value" | "view" | "onChange"> & {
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
          <p className="text-sm text-[var(--color-muted-foreground)]">{t("rf.dh")}</p>
          <Button
            type="button"
            variant="outline"
            size="touch"
            aria-expanded={expanded}
            aria-controls={`${id}-details`}
            onClick={onToggle}
          >
            {t("rf.ad")}
          </Button>
        </>
      )}
      {expanded && (
        <div
          id={`${id}-details`}
          className="grid min-w-0 gap-2.5 sm:grid-cols-[minmax(0,1fr)_12rem]"
        >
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
          <Deadline value={value} view={view} onChange={onChange} id={id} />
        </div>
      )}
    </>
  );
}

export function StatusOverviewInlineDecisionForm(props: DecisionComposerProps): JSX.Element {
  const t = useTranslations("leadOverview");
  const { target, value, view, onChange, onSubmit, onCancel } = props;
  const id = useId();
  const primary = useFocusOnMount<HTMLTextAreaElement>();
  const alwaysOpen = view.defaultDetailsOpen === true;
  const [detailsOpen, setDetailsOpen] = useState(alwaysOpen);
  if (Boolean(view.errors.impact || view.errors.deadline) && !detailsOpen) setDetailsOpen(true);
  const expanded = alwaysOpen || detailsOpen;
  const hideStage = shouldHideSingleRecordStage(view, value.stageNames);
  return (
    <form
      autoComplete="off"
      aria-label={t("rf.ad2", { name: target.parent.name })}
      aria-busy={view.pending}
      onSubmit={(event) => {
        event.preventDefault();
        if (view.canSubmit && !view.pending) onSubmit();
      }}
      className="grid min-w-0 gap-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-3"
    >
      <InlineRecordHeader parent={target.parent} view={view} />
      <InlineRecordTextField
        id={id}
        name="text"
        label={t("sh.dc")}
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
      <DecisionDetailsSection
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
          {t("rf.sd")}
        </p>
      )}
      <InlineRecordActions saveLabel={t("rf.sc")} view={view} onCancel={onCancel} />
    </form>
  );
}

function Deadline({
  value,
  view,
  onChange,
  id,
}: Pick<DecisionComposerProps, "value" | "view" | "onChange"> & { readonly id: string }) {
  const t = useTranslations("leadOverview");
  return (
    <label className="grid min-w-0 gap-1 text-sm">
      <span className="font-medium">{t("rf.do")}</span>
      <Input
        type="date"
        name="deadline"
        value={value.deadline}
        disabled={view.pending}
        aria-invalid={Boolean(view.errors.deadline)}
        aria-describedby={view.errors.deadline ? `${id}-deadline` : undefined}
        onChange={(event) => {
          onChange({ ...value, deadline: event.target.value });
        }}
      />
      {view.errors.deadline && <span id={`${id}-deadline`}>{view.errors.deadline}</span>}
    </label>
  );
}
