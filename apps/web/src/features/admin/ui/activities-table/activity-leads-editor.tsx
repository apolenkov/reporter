"use client";

import { type ProjectActivity, shortName } from "@weeklyreport/shared";
import { Checkbox } from "@weeklyreport/ui/components/ui/forms/controls";
import type { JSX } from "react";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import type { AdminUserView } from "../../model/admin-types/admin-types";
import { useActivityLeads } from "../products-tab/use-activity-leads";

const HINT_CLASS = "block text-compact text-[var(--color-muted-foreground)]";

interface LeadToggleRowProps {
  readonly lead: AdminUserView;
  readonly activityName: string;
  readonly checked: boolean;
  readonly hint: string | undefined;
  readonly locked: boolean;
  readonly mutating: boolean;
  readonly onToggle: (leadId: string, nextChecked: boolean) => void;
}

function LeadName({
  lead,
  hint,
  hintId,
  disabled,
}: {
  readonly lead: AdminUserView;
  readonly hint: string | undefined;
  readonly hintId: string;
  readonly disabled: boolean;
}) {
  return (
    <span className="min-w-0">
      <span className={disabled ? "opacity-(--opacity-disabled)" : undefined}>
        {shortName(lead)}
      </span>
      {hint && (
        <span id={hintId} className={HINT_CLASS}>
          {hint}
        </span>
      )}
    </span>
  );
}

function labelClass(disabled: boolean): string {
  return [
    "flex items-start gap-2 rounded-sm px-1 py-0.5 text-sm text-[var(--color-foreground)] hover:bg-[var(--color-muted)]",
    disabled ? "cursor-not-allowed" : "cursor-pointer",
  ].join(" ");
}

function LeadToggleRow(props: LeadToggleRowProps) {
  const { lead, checked, hint, onToggle } = props;
  const t = useTranslations("adminCore");
  const hintId = `activity-lead-hint-${lead.id}`;
  const disabled = props.mutating || props.locked;

  return (
    <li>
      <label className={labelClass(disabled)}>
        <Checkbox
          checked={checked}
          disabled={disabled}
          onChange={(e) => {
            onToggle(lead.id, e.target.checked);
          }}
          aria-label={t("activities.leadToggleAria", {
            lead: shortName(lead),
            activity: props.activityName,
          })}
          aria-describedby={hint ? hintId : undefined}
        />
        <LeadName lead={lead} hint={hint} hintId={hintId} disabled={disabled} />
      </label>
    </li>
  );
}

function leadHint(
  locked: boolean,
  lead: AdminUserView,
  t: AppTranslator<"adminCore">,
): string | undefined {
  if (locked) return t("activities.leadBelongsTo", { department: lead.department });
  if (!lead.isActive) return t("activities.leadInactive");
  return undefined;
}

interface LeadsListProps {
  readonly activityName: string;
  readonly state: ReturnType<typeof useActivityLeads>;
}

function LeadsList({ activityName, state }: LeadsListProps) {
  const t = useTranslations("adminCore");
  return (
    <ul className="max-h-40 space-y-1 overflow-y-auto pr-1" data-testid="activity-leads-list">
      {state.visibleLeads.map((lead) => {
        const attached = state.attachedIds.has(lead.id);
        // A hint explains state but does not lock the row by itself: an
        // attached lead must stay detachable even when deactivated.
        const locked = !attached && state.isOutOfGroup(lead);
        return (
          <LeadToggleRow
            key={lead.id}
            lead={lead}
            activityName={activityName}
            checked={attached}
            hint={leadHint(locked, lead, t)}
            locked={locked}
            mutating={state.mutating}
            onToggle={state.toggle}
          />
        );
      })}
    </ul>
  );
}

interface ActivityLeadsEditorProps {
  readonly activity: ProjectActivity;
  readonly users: readonly AdminUserView[];
}

export function ActivityLeadsEditor({ activity, users }: ActivityLeadsEditorProps): JSX.Element {
  const t = useTranslations("adminCore");
  const state = useActivityLeads({ activity, users });

  return (
    <fieldset
      className="rounded-[var(--radius-sm)] border border-[var(--color-border)] p-3"
      data-testid="activity-leads-editor"
    >
      <legend className="px-1 text-sm font-medium text-[var(--color-foreground)]">
        {t("activities.leadsLegend")}
      </legend>
      <p className="mb-2 text-compact text-[var(--color-muted-foreground)]">
        {t("activities.leadsDescription")}
      </p>
      {state.visibleLeads.length === 0 ? (
        <div className="py-1 text-compact text-[var(--color-muted-foreground)]">
          {t("activities.leadsEmpty")}
        </div>
      ) : (
        <LeadsList activityName={activity.name} state={state} />
      )}
    </fieldset>
  );
}
