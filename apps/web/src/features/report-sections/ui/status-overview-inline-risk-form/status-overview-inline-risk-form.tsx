import { Select } from "@weeklyreport/ui/components/ui/forms/controls";
import { type JSX, type ReactNode, type RefObject, useId } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { Parent, RiskComposerProps } from "../../model/contextual-entry-contract";
import { useFocusOnMount } from "../inline-focus/use-focus-on-mount";
import {
  InlineRecordActions,
  InlineRecordDisclosure,
  InlineRecordOwnedStages,
  InlineRecordTextField,
  useRecordDetails,
} from "../status-overview-inline-item-editor/status-overview-inline-item-text-field";

type SharedView = RiskComposerProps["view"];

function shouldHideSingleRecordStage(view: SharedView, selected: readonly string[]): boolean {
  if (!view.compactContext || Boolean(view.errors.stageNames)) return false;
  return (
    view.eligibleStages.length === 1 &&
    selected.length === 1 &&
    selected[0] === view.eligibleStages[0]
  );
}

function InlineRecordHeader({
  parent,
  view,
}: {
  readonly parent: Parent;
  readonly view: SharedView;
}): JSX.Element | null {
  const t = useTranslations("leadOverview");
  if (view.compactContext) return null;
  return (
    <p className="text-sm [overflow-wrap:anywhere]">
      {parent.kind === "product" ? t("sh.p") : t("sh.a")}: <strong>{parent.name}</strong> ·{" "}
      {t("sh.au")}: <strong>{view.authorName}</strong>
    </p>
  );
}

function RecordAlert({ children }: { readonly children: ReactNode }) {
  return (
    <p role="alert" className="text-sm text-[var(--color-destructive)]">
      {children}
    </p>
  );
}

function InlineRecordContextErrors({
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
          view.errors[field] && <RecordAlert key={field}>{view.errors[field]}</RecordAlert>,
      )}
      {view.message && <RecordAlert>{view.message}</RecordAlert>}
    </>
  );
}

interface InlineRecordFormProps {
  readonly label: string;
  readonly pendingText: string;
  readonly saveLabel: string;
  readonly parent: Parent;
  readonly view: SharedView;
  readonly onSubmit: () => void;
  readonly onCancel: () => void;
  readonly children: ReactNode;
}

export function InlineRecordForm(props: InlineRecordFormProps): JSX.Element {
  const { parent, view } = props;
  return (
    <form
      noValidate
      autoComplete="off"
      aria-label={props.label}
      aria-busy={view.pending}
      onSubmit={(event) => {
        event.preventDefault();
        if (view.canSubmit && !view.pending) props.onSubmit();
      }}
      className="flex min-h-0 min-w-0 flex-col gap-4"
    >
      <div className="-m-1 grid min-w-0 gap-4 overflow-y-auto overscroll-contain p-1">
        <InlineRecordHeader parent={parent} view={view} />
        {props.children}
        <InlineRecordContextErrors parent={parent} view={view} />
        {view.pending && (
          <p role="status" className="text-sm">
            {props.pendingText}
          </p>
        )}
      </div>
      <InlineRecordActions saveLabel={props.saveLabel} view={view} onCancel={props.onCancel} />
    </form>
  );
}

export function InlineRecordProductStages({
  parent,
  stageNames,
  view,
  id,
  onStagesChange,
  children,
}: {
  readonly children: JSX.Element | null;
  readonly parent: Parent;
  readonly stageNames: readonly string[];
  readonly view: SharedView;
  readonly id: string;
  readonly onStagesChange: (next: readonly string[]) => void;
}): JSX.Element | null {
  const showStages = parent.kind === "product" && !shouldHideSingleRecordStage(view, stageNames);
  if (!showStages) return children;
  const stages = <InlineRecordOwnedStages {...{ stageNames, view, id, onStagesChange }} />;
  if (!children) return stages;
  return (
    <div className="grid min-w-0 items-start gap-4 md:grid-cols-2">
      {stages}
      {children}
    </div>
  );
}

type RiskPartProps = Pick<RiskComposerProps, "value" | "view" | "onChange"> & {
  readonly id: string;
};

function RiskDetailField({
  name,
  label,
  compact,
  id,
  value,
  view,
  onChange,
}: RiskPartProps & {
  readonly name: "impact" | "mitigation";
  readonly label: string;
  readonly compact: boolean;
}) {
  return (
    <InlineRecordTextField
      id={id}
      name={name}
      label={label}
      required={false}
      compact={compact}
      value={value[name] ?? ""}
      error={view.errors[name]}
      pending={view.pending}
      onTextChange={(next) => {
        onChange({ ...value, [name]: next || null });
      }}
    />
  );
}

function RiskDetailsSection({
  alwaysOpen,
  expanded,
  onToggle,
  ...fields
}: RiskPartProps & {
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
          hint={t("rf.rh")}
          label={t("rf.ai")}
        />
      )}
      {expanded && (
        <div id={`${id}-details`} className="grid min-w-0 items-start gap-4 md:grid-cols-2">
          <RiskDetailField {...fields} name="impact" label={t("sh.i")} compact={alwaysOpen} />
          <RiskDetailField {...fields} name="mitigation" label={t("sh.m")} compact={alwaysOpen} />
        </div>
      )}
    </>
  );
}

function RiskPrimaryFields({
  compact,
  inputRef,
  ...fields
}: RiskPartProps & {
  readonly compact: boolean;
  readonly inputRef: RefObject<HTMLTextAreaElement | null>;
}) {
  const t = useTranslations("leadOverview");
  const { id, value, view, onChange } = fields;
  return (
    <InlineRecordTextField
      id={id}
      name="text"
      label={t("sh.r")}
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

export function StatusOverviewInlineRiskForm(props: RiskComposerProps): JSX.Element {
  const t = useTranslations("leadOverview");
  const { target, value, view, onChange, onSubmit, onCancel } = props;
  const id = useId();
  const primary = useFocusOnMount<HTMLTextAreaElement>();
  const details = useRecordDetails(view, [view.errors.impact, view.errors.mitigation]);
  const fields = { id, value, view, onChange };
  return (
    <InlineRecordForm
      {...{ view, onSubmit, onCancel }}
      parent={target.parent}
      label={t("rf.ar", { name: target.parent.name })}
      pendingText={t("rf.sr")}
      saveLabel={t("rf.sv")}
    >
      <RiskPrimaryFields {...fields} compact={details.alwaysOpen} inputRef={primary} />
      <InlineRecordProductStages
        {...{ id, view }}
        parent={target.parent}
        stageNames={value.stageNames}
        onStagesChange={(stageNames) => {
          onChange({ ...value, stageNames });
        }}
      >
        <Severity {...fields} />
      </InlineRecordProductStages>
      <RiskDetailsSection {...fields} {...details} />
    </InlineRecordForm>
  );
}

function Severity({ value, view, onChange, id }: RiskPartProps) {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  return (
    <label className="grid min-w-0 gap-2 text-sm">
      <span className="text-compact font-semibold text-muted-foreground">{t("sh.sv")}</span>
      <Select
        className="h-11"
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
      {view.errors.severity && (
        <span id={`${id}-severity`} className="text-compact text-destructive">
          {view.errors.severity}
        </span>
      )}
    </label>
  );
}
