"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { ChevronDown } from "lucide-react";
import { type JSX, use, useId, useState } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { stageDisplayList } from "../../../../shared/lib/format/stage/stage-label";
import {
  InlineEditDetails,
  InlineStageStep,
  NextStepSlot,
} from "../item-edit-dialog/item-inline-editor-subfields";
import { RecordHeaderActions } from "../overview-record-context/overview-record-context";
import type { PhoneRecordFormProps, PhoneRecordHandle } from "./phone-record-form";

function hasHiddenError(form: PhoneRecordHandle): boolean {
  return form.isDeadEnd || Boolean(form.parentError ?? form.stageError ?? form.nextStepTextError);
}

function useMoreFacts(form: PhoneRecordHandle): string {
  const t = useTranslations("leadOverview");
  const locale = useAppLocale();
  const facts = [
    form.parentName,
    form.requiresStages ? stageDisplayList(form.stageNames, locale) : "",
    form.priorityRank === null ? "" : t("sh.pr"),
  ];
  return facts.filter(Boolean).join(" · ");
}

interface MoreToggleProps {
  readonly form: PhoneRecordHandle;
  readonly open: boolean;
  readonly panelId: string;
  readonly onToggle: () => void;
}

function MoreToggle({ form, open, panelId, onToggle }: MoreToggleProps) {
  const t = useTranslations("leadOverview");
  return (
    <Button
      variant="bare"
      type="button"
      aria-expanded={open}
      aria-controls={panelId}
      onClick={onToggle}
      className="flex min-h-15 w-full min-w-0 items-center gap-2 py-2 text-left"
    >
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span className="text-sm font-semibold">{t("ph.more")}</span>
        <span className="text-compact wrap-anywhere text-muted-foreground">
          {useMoreFacts(form)}
        </span>
      </span>
      <ChevronDown aria-hidden="true" className={`size-5 shrink-0 ${open ? "rotate-180" : ""}`} />
    </Button>
  );
}

/** Where the record belongs, its priority and next step, the discussion, the move and Delete. */
export function PhoneRecordMore(props: PhoneRecordFormProps): JSX.Element {
  const { form, week, showNextStep, nextStepTextareaRef } = props;
  const [opened, setOpened] = useState(props.focusNextStep);
  const tools = use(RecordHeaderActions);
  const panelId = useId();
  // A field that fails the check cannot stay behind a closed line.
  const open = opened || hasHiddenError(form);
  return (
    <div className="border-y border-border-subtle">
      <MoreToggle
        {...{ form, open, panelId }}
        onToggle={() => {
          setOpened(!open);
        }}
      />
      <div id={panelId} hidden={!open} className="space-y-4 pt-2 pb-4">
        <fieldset disabled={props.confirmationOnly} className="min-w-0 space-y-4">
          <InlineEditDetails form={form} products={props.products} activities={props.activities} />
          {form.requiresStages ? <InlineStageStep form={form} /> : null}
          <NextStepSlot
            {...{ form, week, showNextStep, nextStepTextareaRef }}
            showStatus={props.showStatus}
          />
        </fieldset>
        {tools}
      </div>
    </div>
  );
}
