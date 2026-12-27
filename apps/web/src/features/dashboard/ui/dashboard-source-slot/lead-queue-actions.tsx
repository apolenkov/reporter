import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { LeadInfo } from "../../model/dashboard";
import { primaryAction } from "../../model/dashboard-leads";
import { RequestChangesButton } from "../reopen-requests-card/request-changes-button";
import { RevokeLeadButton } from "../reopen-requests-card/revoke-lead-button";
import { reportHref } from "./lead-row-format";
import { RemindLeadButton } from "./remind-lead-button";

interface SecondaryActionState {
  readonly showOpen: boolean;
  readonly showRemind: boolean;
  readonly requestChanges: {
    readonly reportSectionId: string;
    readonly version: number;
  } | null;
  readonly revokeSectionId: string | null;
}

interface LeadQueueActionsProps {
  readonly lead: LeadInfo;
  readonly reportId: string;
  readonly onMutated: () => void;
}

export function reviewHref(reportId: string, leadId: string): string {
  return `${reportHref(reportId, leadId)}&scope=lead&review=1`;
}

const TEXT_LINK_CLASS =
  "inline-flex min-h-[var(--touch-target-min)] items-center text-sm font-semibold text-[var(--color-brand-accent)] underline-offset-4 hover:underline";

const PILL_LINK_CLASS =
  "inline-flex min-h-[var(--touch-target-min)] items-center rounded-[var(--radius)] border border-[var(--color-brand-accent)] bg-[var(--color-card)] px-4 py-2 text-sm font-semibold text-[var(--color-brand-accent)] transition-colors hover:bg-[var(--color-success)]";

function QueueLink({
  href,
  action,
  leadName,
  appearance = "pill",
}: {
  readonly href: string;
  readonly action: "open" | "review";
  readonly leadName: string;
  readonly appearance?: "pill" | "text" | undefined;
}) {
  const t = useTranslations("headDashboard");
  const tc = useTranslations("common");
  const isReview = action === "review";
  const label = isReview ? t("queue.review") : tc("actions.open");
  const ariaLabel = isReview
    ? t("queue.reviewSectionAria", { name: leadName })
    : t("queue.openSectionAria", { name: leadName });
  return (
    <a
      href={href}
      aria-label={ariaLabel}
      className={appearance === "text" ? TEXT_LINK_CLASS : PILL_LINK_CLASS}
    >
      {label}
    </a>
  );
}

function ReadOnlyNote() {
  const t = useTranslations("headDashboard");
  return (
    <span className="text-compact text-[var(--color-muted-foreground)]">{t("queue.readOnly")}</span>
  );
}

// Keep the existing fixed summary action track; an overdue lead's reminder is
// immediate, while its Open action remains available in the expanded row.
function queuePrimaryAction(lead: LeadInfo) {
  const primary = primaryAction(lead);
  if (
    primary === "open" &&
    lead.deadlinePassed &&
    lead.status !== "submitted" &&
    lead.actions.canRemind &&
    lead.reminderRuleId !== null
  )
    return "remind";
  return primary;
}

export function LeadPrimaryAction({
  lead,
  reportId,
  onMutated,
}: LeadQueueActionsProps): JSX.Element {
  const action = queuePrimaryAction(lead);
  if (action === "review" || action === "open") {
    return (
      <QueueLink
        href={action === "review" ? reviewHref(reportId, lead.id) : reportHref(reportId, lead.id)}
        action={action}
        leadName={lead.name}
        appearance="text"
      />
    );
  }
  if (action === "remind" && lead.reminderRuleId !== null) {
    return (
      <RemindLeadButton
        reportId={reportId}
        ruleId={lead.reminderRuleId}
        leadId={lead.id}
        leadName={lead.name}
        onMutated={onMutated}
      />
    );
  }
  return <ReadOnlyNote />;
}

function requestChangesTarget(lead: LeadInfo): SecondaryActionState["requestChanges"] {
  if (!lead.actions.canRequestChanges) return null;
  if (lead.reportSectionId === undefined || lead.version === undefined) return null;
  return { reportSectionId: lead.reportSectionId, version: lead.version };
}

function secondaryActionState(lead: LeadInfo): SecondaryActionState {
  const primary = queuePrimaryAction(lead);
  return {
    showOpen: lead.actions.canOpen && primary !== "open",
    showRemind: lead.actions.canRemind && primary !== "remind",
    requestChanges: requestChangesTarget(lead),
    revokeSectionId:
      lead.actions.canRevoke && lead.reportSectionId !== undefined ? lead.reportSectionId : null,
  };
}

function hasSecondaryAction(actions: SecondaryActionState): boolean {
  return (
    actions.showOpen ||
    actions.showRemind ||
    actions.requestChanges !== null ||
    actions.revokeSectionId !== null
  );
}

type SecondaryActionSetProps = LeadQueueActionsProps & {
  readonly actions: SecondaryActionState;
};

function SectionActions({ actions, lead, onMutated }: Omit<SecondaryActionSetProps, "reportId">) {
  return (
    <>
      {actions.requestChanges ? (
        <RequestChangesButton
          reportSectionId={actions.requestChanges.reportSectionId}
          version={actions.requestChanges.version}
          leadName={lead.name}
          onMutated={onMutated}
        />
      ) : null}
      {actions.revokeSectionId ? (
        <RevokeLeadButton
          reportSectionId={actions.revokeSectionId}
          leadName={lead.name}
          onMutated={onMutated}
        />
      ) : null}
    </>
  );
}

function SecondaryActionSet({ actions, lead, reportId, onMutated }: SecondaryActionSetProps) {
  const t = useTranslations("headDashboard");
  return (
    <div
      className="flex flex-wrap items-center gap-2 [&>a]:h-[var(--dashboard-action-h)] [&>a]:w-[var(--dashboard-detail-action-w)] [&>a]:justify-center max-sm:[&>a]:w-full [&>button]:h-[var(--dashboard-action-h)] [&>button]:w-[var(--dashboard-detail-action-w)] [&>button]:justify-center max-sm:[&>button]:w-full"
      aria-label={t("queue.reporterActionsAria")}
    >
      {actions.showOpen ? (
        <QueueLink href={reportHref(reportId, lead.id)} action="open" leadName={lead.name} />
      ) : null}
      {actions.showRemind && lead.reminderRuleId !== null ? (
        <RemindLeadButton
          reportId={reportId}
          ruleId={lead.reminderRuleId}
          leadId={lead.id}
          leadName={lead.name}
          onMutated={onMutated}
          inDetail
        />
      ) : null}
      <SectionActions actions={actions} lead={lead} onMutated={onMutated} />
    </div>
  );
}

export function LeadSecondaryActions({
  lead,
  reportId,
  onMutated,
}: LeadQueueActionsProps): JSX.Element {
  const t = useTranslations("headDashboard");
  const actions = secondaryActionState(lead);

  if (!hasSecondaryAction(actions)) {
    return (
      <span className="text-compact text-[var(--color-muted-foreground)]">
        {t("queue.noAdditionalActions")}
      </span>
    );
  }

  return (
    <SecondaryActionSet actions={actions} lead={lead} reportId={reportId} onMutated={onMutated} />
  );
}
