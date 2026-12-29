"use client";

import { shortName, shortNameFromName, type StageAssignment } from "@weeklyreport/shared";
import { Checkbox, Select } from "@weeklyreport/ui/components/ui/forms/controls";
import { ChevronRight } from "lucide-react";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { AdminUserView } from "../../model/admin-types/admin-types";

export interface StageChoice {
  readonly id: string;
  readonly label: string;
  readonly checked: boolean;
  readonly selected?: string;
  readonly assignment: StageAssignment | undefined;
}
export interface ChoiceProps {
  readonly choice: StageChoice;
  readonly projectName: string;
  readonly leads: readonly AdminUserView[];
  readonly disabled: boolean;
  readonly hintId: string;
  readonly onCheck: (checked: boolean) => void;
  readonly onSelect: (userId: string) => void;
}

export function assigneeName(assignment: StageAssignment, leads: readonly AdminUserView[]): string {
  const lead = leads.find((person) => person.id === assignment.userId);
  return lead ? shortName(lead) : shortNameFromName(assignment.userName ?? "") || assignment.userId;
}

// Keep a saved assignment outside the list, but never substitute it for a
// draft whose chosen lead became unavailable.
export function selectedLeadId(choice: StageChoice, leads: readonly AdminUserView[]): string {
  const value = choice.selected ?? choice.assignment?.userId ?? "";
  return value === choice.assignment?.userId || leads.some((lead) => lead.id === value)
    ? value
    : "";
}

function AssigneeOptions({ choice, leads, value }: ChoiceProps & { readonly value: string }) {
  const { assignment, checked } = choice;
  const t = useTranslations("adminCore");
  return (
    <>
      {(!assignment || value === "") && (
        <option value="" disabled>
          {checked ? t("products.stages.missing") : t("products.stages.notNeeded")}
        </option>
      )}
      {assignment && !leads.some((lead) => lead.id === assignment.userId) && (
        <option value={assignment.userId} disabled>
          {assigneeName(assignment, leads)}
        </option>
      )}
      {leads.map((lead) => (
        <option key={lead.id} value={lead.id}>
          {shortName(lead)}
        </option>
      ))}
    </>
  );
}

function LeadPicker({ mobile, ...props }: ChoiceProps & { readonly mobile: boolean }) {
  const t = useTranslations("adminCore");
  const { choice, projectName, disabled, onSelect, hintId, leads } = props;
  const value = selectedLeadId(choice, leads);
  const missing = choice.checked && !value;
  const style = mobile
    ? "absolute inset-0 h-full opacity-0 disabled:opacity-0"
    : "min-h-10 pl-2 pr-6 disabled:bg-muted disabled:opacity-100 disabled:text-muted-foreground";
  return (
    <Select
      aria-label={t("products.stages.assignAria", { stage: choice.label, project: projectName })}
      aria-describedby={missing ? hintId : undefined}
      autoComplete="off"
      data-interaction-effect="mutation-required"
      disabled={disabled || !choice.checked}
      value={value}
      className={`${style} ${missing ? "border-2 border-[var(--color-status-at-risk-border)] bg-[var(--color-status-at-risk-bg)] text-[var(--color-status-at-risk-fg)]" : ""}`}
      onChange={(e) => {
        if (choice.checked && e.target.value && e.target.value !== value) onSelect(e.target.value);
      }}
    >
      <AssigneeOptions {...props} value={value} />
    </Select>
  );
}

function RequiredCheckbox({ choice, disabled, onCheck }: ChoiceProps) {
  return (
    <label className="flex min-w-0 items-center gap-1.5 text-sm font-medium text-[var(--color-foreground)] max-md:min-h-(--touch-target-min)">
      <Checkbox
        className="max-md:size-4.5"
        checked={choice.checked}
        disabled={disabled}
        onChange={(e) => {
          onCheck(e.target.checked);
        }}
      />
      <span>{choice.label}</span>
    </label>
  );
}

export function DesktopStage(props: ChoiceProps): JSX.Element {
  return (
    <div className="grid min-w-0 grid-rows-[1fr_auto] gap-1.5">
      <RequiredCheckbox {...props} />
      <LeadPicker {...props} mobile={false} />
    </div>
  );
}

export function PhoneStage(props: ChoiceProps): JSX.Element {
  const { choice, leads } = props;
  const t = useTranslations("adminCore");
  const value = selectedLeadId(choice, leads);
  const inList = leads.find((lead) => lead.id === value);
  const savedName =
    value === choice.assignment?.userId ? assigneeName(choice.assignment, leads) : undefined;
  const name = inList ? shortName(inList) : savedName;
  const tone = name
    ? ""
    : "rounded-md bg-[var(--color-status-at-risk-bg)] px-1 text-[var(--color-status-at-risk-fg)]";
  return (
    <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-1 border-b border-border py-1 text-sm">
      <RequiredCheckbox {...props} />
      {choice.checked && (
        <div className="relative flex min-h-(--touch-target-min) max-w-full items-center rounded-md focus-within:ring-2 focus-within:ring-ring">
          <span aria-hidden="true" className={`flex items-center py-1 font-medium ${tone}`}>
            {name ?? t("products.stages.missing")}
            <ChevronRight className="size-4 shrink-0" />
          </span>
          <LeadPicker mobile {...props} />
        </div>
      )}
    </div>
  );
}
