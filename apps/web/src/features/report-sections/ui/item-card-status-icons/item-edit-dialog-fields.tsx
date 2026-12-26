"use client";

import { SAFE_TEXT_MAX_LENGTH } from "@weeklyreport/shared";
import { Select } from "@weeklyreport/ui/components/ui/forms/controls";
import type { RefObject } from "react";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { useFormKeys } from "../../../../shared/lib/keyboard/form-keys";
import type { ChipChoice } from "../../../../shared/ui/forms/choice-chip-row";
import { RecordTextareaField } from "../../../../shared/ui/forms/record-textarea-field";
import type {
  ParentActivityOption,
  RecordParent,
} from "../../model/lead-submit-readiness/record-parent";
import type { ItemStatus, Product } from "../../model/status-overview-next-step/types";
import { NextStepField } from "../item-inline-editor/item-next-step-field";
import { PausedReasonField } from "../item-inline-editor/item-paused-reason-field";
import { StatusSlotView } from "../item-status/item-status-slot";
import { ParentPicker } from "../overview-week-grid/parent-picker";
import { StageStep } from "../overview-week-grid/stage-step/stage-step";
import type { StatusSlot } from "./item-edit-dialog-helpers";

export interface ItemEditDialogFieldsProps {
  readonly text: string;
  readonly onTextChange: (value: string) => void;
  readonly textError: string | undefined;
  readonly nextStepText: string;
  readonly nextStepTextError: string | undefined;
  readonly onNextStepTextChange: (value: string) => void;
  readonly nextStepTextareaRef?: RefObject<HTMLTextAreaElement | null> | undefined;
  readonly priorityRank: number | null;
  readonly onPriorityRankChange: (next: number | null) => void;
  readonly rankOptions: readonly number[];
  readonly takenRanks: ReadonlySet<number>;
  readonly week: "current" | "next";
  readonly parent: RecordParent;
  readonly parentError: string | undefined;
  readonly products: readonly Product[];
  readonly activities: readonly ParentActivityOption[];
  readonly onParentChange: (next: RecordParent) => void;
  readonly isActivityParent: boolean;
  readonly stageNames: string[];
  readonly availableStages: readonly string[];
  readonly isDeadEnd: boolean;
  readonly stageError: string | undefined;
  readonly parentName: string;
  readonly onStageChange: (next: string[]) => void;
  readonly statusSlot: StatusSlot;
  readonly choices: readonly ChipChoice<ItemStatus>[];
  readonly status: ItemStatus;
  readonly onStatusSelect: (value: ItemStatus) => void;
  readonly pausedReason: string;
  readonly pausedReasonError: string | undefined;
  readonly onPausedReasonChange: (next: string) => void;
}

type ItemDescriptionProps = Pick<
  ItemEditDialogFieldsProps,
  "text" | "onTextChange" | "textError" | "week"
>;

type ItemNextStepProps = Pick<
  ItemEditDialogFieldsProps,
  "nextStepText" | "nextStepTextError" | "onNextStepTextChange" | "nextStepTextareaRef" | "status"
>;

type ItemPriorityRankProps = Pick<
  ItemEditDialogFieldsProps,
  "priorityRank" | "onPriorityRankChange" | "rankOptions" | "takenRanks"
>;

type ItemClassificationProps = ItemParentStageProps & ItemStatusProps;

export function ItemDescriptionField({
  text,
  onTextChange,
  textError,
  week,
}: ItemDescriptionProps): JSX.Element {
  const t = useTranslations("leadOverview");
  return (
    <RecordTextareaField
      id="item-text"
      label={t("sh.d")}
      required
      value={text}
      onChange={onTextChange}
      error={textError}
      placeholder={week === "current" ? t("fd.pc") : t("fd.pn")}
      minHeightPx={70}
      characterLimit={SAFE_TEXT_MAX_LENGTH}
      focusOnMount
    />
  );
}

export function ItemNextStepField({
  nextStepText,
  nextStepTextError,
  onNextStepTextChange,
  nextStepTextareaRef,
  status,
}: ItemNextStepProps): JSX.Element {
  return (
    <NextStepField
      value={nextStepText}
      error={nextStepTextError}
      status={status}
      onChange={onNextStepTextChange}
      textareaRef={nextStepTextareaRef}
    />
  );
}

// Only a whole-string integer is a rank; partial parses such as "2foo" are not.
function parsePriorityRank(raw: string): number | null {
  return /^-?\d+$/.test(raw) ? Number(raw) : null;
}

function RankOption({ rank, taken }: { readonly rank: number; readonly taken: boolean }) {
  const t = useTranslations("leadOverview");
  return (
    <option value={rank} disabled={taken}>
      {rank}
      {taken ? t("fd.tk") : ""}
    </option>
  );
}

function PriorityRankSelect({
  priorityRank,
  onPriorityRankChange,
  rankOptions,
  takenRanks,
}: ItemPriorityRankProps) {
  const t = useTranslations("leadOverview");
  const onKeyDown = useFormKeys();
  return (
    <Select
      id="item-priority-rank"
      value={priorityRank ?? ""}
      onKeyDown={onKeyDown}
      onChange={(e) => {
        onPriorityRankChange(parsePriorityRank(e.target.value));
      }}
    >
      <option value="">{t("fd.no")}</option>
      {rankOptions.map((r) => (
        <RankOption key={r} rank={r} taken={takenRanks.has(r)} />
      ))}
    </Select>
  );
}

export function ItemPriorityRankField(props: ItemPriorityRankProps): JSX.Element {
  const t = useTranslations("leadOverview");
  return (
    <div>
      <label
        className="mb-1 block text-compact font-semibold text-[var(--color-muted-foreground)]"
        htmlFor="item-priority-rank"
      >
        {t("fd.pr")} <span className="font-normal">{t("fd.ph")}</span>
      </label>
      <PriorityRankSelect {...props} />
    </div>
  );
}

type ItemParentStageProps = Pick<
  ItemEditDialogFieldsProps,
  | "parent"
  | "parentError"
  | "products"
  | "activities"
  | "onParentChange"
  | "isActivityParent"
  | "stageNames"
  | "availableStages"
  | "isDeadEnd"
  | "stageError"
  | "parentName"
  | "onStageChange"
>;

type ItemStatusProps = Pick<
  ItemEditDialogFieldsProps,
  | "statusSlot"
  | "choices"
  | "status"
  | "onStatusSelect"
  | "pausedReason"
  | "pausedReasonError"
  | "onPausedReasonChange"
>;

type ProductStageProps = Pick<
  ItemEditDialogFieldsProps,
  "stageNames" | "availableStages" | "isDeadEnd" | "stageError" | "parentName" | "onStageChange"
>;

function ProductStageStep({
  stageNames,
  availableStages,
  isDeadEnd,
  stageError,
  parentName,
  onStageChange,
}: ProductStageProps) {
  const t = useTranslations("leadOverview");
  return (
    <StageStep
      id="item-stage"
      stageNames={stageNames}
      availableStages={availableStages}
      isDeadEnd={isDeadEnd}
      error={stageError}
      deadEndNotice={t("fd.da", { name: parentName })}
      onChange={(next) => {
        onStageChange([...next]);
      }}
    />
  );
}

function ItemParentStageFields(props: ItemParentStageProps) {
  const { parent, parentError, products, activities, onParentChange, isActivityParent } = props;
  return (
    <>
      <ParentPicker
        id="item-product"
        value={parent}
        error={parentError}
        products={products}
        activities={activities}
        onChange={onParentChange}
      />

      {/* Stage step is product-only — activities own no SDLC stage. */}
      {!isActivityParent && <ProductStageStep {...props} />}
    </>
  );
}

export function ItemStatusFields({
  statusSlot,
  choices,
  status,
  onStatusSelect,
  pausedReason,
  pausedReasonError,
  onPausedReasonChange,
}: ItemStatusProps): JSX.Element {
  return (
    <>
      <StatusSlotView
        slot={statusSlot}
        choices={choices}
        status={status}
        onSelect={onStatusSelect}
      />

      {status === "paused" && (
        <PausedReasonField
          value={pausedReason}
          error={pausedReasonError}
          onChange={onPausedReasonChange}
        />
      )}
    </>
  );
}

function ItemClassificationColumn(props: ItemClassificationProps) {
  const t = useTranslations("leadOverview");
  return (
    <div className="space-y-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] p-4">
      <span className="block text-xs font-semibold tracking-wide text-[var(--color-muted-foreground)] uppercase">
        {t("fd.cl")}
      </span>

      <ItemParentStageFields {...props} />
      <ItemStatusFields {...props} />
    </div>
  );
}

export function ItemEditDialogFields(props: ItemEditDialogFieldsProps): JSX.Element {
  return (
    <div className="grid grid-cols-1 gap-5 md:grid-cols-2 md:items-stretch">
      <div className="flex flex-1 flex-col gap-4">
        <ItemDescriptionField {...props} />
        {props.week === "current" ? <ItemNextStepField {...props} /> : null}
        <ItemPriorityRankField {...props} />
      </div>
      <ItemClassificationColumn {...props} />
    </div>
  );
}
