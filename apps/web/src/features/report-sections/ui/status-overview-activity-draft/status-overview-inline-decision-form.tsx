import { Input } from "@weeklyreport/ui/components/ui/forms/controls";
import { type JSX, type RefObject, useId } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { DecisionComposerProps } from "../../model/contextual-entry-contract";
import { useFocusOnMount } from "../inline-focus/use-focus-on-mount";
import {
  InlineRecordDisclosure,
  InlineRecordTextField,
  useRecordDetails,
} from "../status-overview-inline-item-editor/status-overview-inline-item-text-field";
import {
  InlineRecordForm,
  InlineRecordProductStages,
} from "../status-overview-inline-risk-form/status-overview-inline-risk-form";

type DecisionPartProps = Pick<DecisionComposerProps, "value" | "view" | "onChange"> & {
  readonly id: string;
};

function DecisionDetails({
  compact,
  ...fields
}: DecisionPartProps & { readonly compact: boolean }) {
  const t = useTranslations("leadOverview");
  const { id, value, view, onChange } = fields;
  return (
    <div
      id={`${id}-details`}
      className={compact ? "min-w-0" : "grid min-w-0 items-start gap-4 md:grid-cols-2"}
    >
      <InlineRecordTextField
        id={id}
        name="impact"
        label={t("sh.i")}
        required={false}
        compact={compact}
        value={value.impact ?? ""}
        error={view.errors.impact}
        pending={view.pending}
        onTextChange={(impact) => {
          onChange({ ...value, impact: impact || null });
        }}
      />
      {!compact && <Deadline {...fields} />}
    </div>
  );
}

function DecisionDetailsSection({
  alwaysOpen,
  expanded,
  onToggle,
  ...fields
}: DecisionPartProps & {
  readonly alwaysOpen: boolean;
  readonly expanded: boolean;
  readonly onToggle: () => void;
}) {
  const t = useTranslations("leadOverview");
  const { id } = fields;
  return (
    <>
      {!alwaysOpen && (
        <InlineRecordDisclosure
          {...{ id, expanded, onToggle }}
          hint={t("rf.dh")}
          label={t("rf.ad")}
        />
      )}
      {expanded && <DecisionDetails {...fields} compact={alwaysOpen} />}
    </>
  );
}

function DecisionTextField({
  compact,
  inputRef,
  id,
  value,
  view,
  onChange,
}: DecisionPartProps & {
  readonly compact: boolean;
  readonly inputRef: RefObject<HTMLTextAreaElement | null>;
}) {
  const t = useTranslations("leadOverview");
  return (
    <InlineRecordTextField
      id={id}
      name="text"
      label={t("sh.dc")}
      required
      compact={compact}
      value={value.text}
      error={view.errors.text}
      pending={view.pending}
      inputRef={inputRef}
      onTextChange={(text) => {
        onChange({ ...value, text });
      }}
    />
  );
}

export function StatusOverviewInlineDecisionForm(props: DecisionComposerProps): JSX.Element {
  const t = useTranslations("leadOverview");
  const { target, value, view, onChange, onSubmit, onCancel } = props;
  const id = useId();
  const primary = useFocusOnMount<HTMLTextAreaElement>();
  const details = useRecordDetails(view, [view.errors.impact, view.errors.deadline]);
  const fields = { id, value, view, onChange };
  return (
    <InlineRecordForm
      {...{ view, onSubmit, onCancel }}
      parent={target.parent}
      label={t("rf.ad2", { name: target.parent.name })}
      pendingText={t("rf.sd")}
      saveLabel={t("rf.sc")}
    >
      <DecisionTextField {...fields} compact={details.alwaysOpen} inputRef={primary} />
      <InlineRecordProductStages
        {...{ id, view }}
        parent={target.parent}
        stageNames={value.stageNames}
        onStagesChange={(stageNames) => {
          onChange({ ...value, stageNames });
        }}
      >
        {details.alwaysOpen ? <Deadline {...fields} /> : null}
      </InlineRecordProductStages>
      <DecisionDetailsSection {...fields} {...details} />
    </InlineRecordForm>
  );
}

function Deadline({ value, view, onChange, id }: DecisionPartProps) {
  const t = useTranslations("leadOverview");
  return (
    <label className="grid min-w-0 gap-2 text-sm">
      <span className="text-compact font-semibold text-muted-foreground">{t("rf.do")}</span>
      <Input
        type="date"
        className="min-h-11 min-w-0"
        name="deadline"
        value={value.deadline}
        disabled={view.pending}
        aria-invalid={Boolean(view.errors.deadline)}
        aria-describedby={view.errors.deadline ? `${id}-deadline` : undefined}
        onChange={(event) => {
          onChange({ ...value, deadline: event.target.value });
        }}
      />
      {view.errors.deadline && (
        <span id={`${id}-deadline`} className="text-compact text-destructive">
          {view.errors.deadline}
        </span>
      )}
    </label>
  );
}
