"use client";

import type { AiProviderConfigurationRead, AiProviderControlRead } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { ChevronDown } from "lucide-react";
import { type JSX, useId, useState } from "react";

import { useTranslations } from "../../../i18n/provider";
import type { AiProviderMutations } from "./ai-provider-form-actions/ai-provider-mutations";
import { AiProviderRetainedRevisions } from "./ai-provider-form-actions/ai-provider-retained-revisions";
import { AiProviderRevisionDetails } from "./ai-provider-form-actions/ai-provider-revision-details";

type DiagnosticsProps = Readonly<{
  revision: AiProviderConfigurationRead;
  data: AiProviderControlRead;
  mutations: AiProviderMutations;
  allBusy: boolean;
}>;

function SummaryTitle() {
  const t = useTranslations("adminAi");
  return (
    <span className="min-w-0">
      <span className="block text-xs tracking-[0.12em] text-[var(--color-muted-foreground)] uppercase">
        {t("diagnostics.heading")}
      </span>
      <span className="mt-1 block font-normal text-[var(--color-muted-foreground)]">
        {t("diagnostics.description")}
      </span>
    </span>
  );
}

function DiagnosticsSummary({
  id,
  panelId,
  open,
  onToggle,
}: Readonly<{ id: string; panelId: string; open: boolean; onToggle: () => void }>) {
  return (
    <summary
      id={id}
      aria-controls={panelId}
      aria-expanded={open}
      className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-[var(--radius-sm)] py-1 text-sm font-semibold text-[var(--color-foreground)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-brand-accent)] [&::-webkit-details-marker]:hidden"
      onClick={(event) => {
        event.preventDefault();
        onToggle();
      }}
    >
      <SummaryTitle />
      <ChevronDown
        aria-hidden="true"
        className="size-4 shrink-0 transition-transform group-open:rotate-180"
      />
    </summary>
  );
}

function RetainedRevisionsSection({
  data,
  mutations,
  allBusy,
}: Omit<DiagnosticsProps, "revision">) {
  return (
    <AiProviderRetainedRevisions
      revisions={data.revisions}
      activeRevisionId={data.activeRevisionId}
      busy={allBusy}
      restorePendingRevisionId={
        mutations.restore.isPending ? mutations.restore.variables.revisionId : null
      }
      onRestore={(id) => {
        mutations.restore.mutate({ revisionId: id });
      }}
      discardPendingRevisionId={
        mutations.discard.isPending ? mutations.discard.variables.revisionId : null
      }
      onDiscard={(id) => {
        mutations.discard.mutate({ revisionId: id });
      }}
    />
  );
}

function useDiagnosticsDisclosure() {
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const diagnosticsBaseId = useId();
  return {
    diagnosticsOpen,
    diagnosticsSummaryId: `${diagnosticsBaseId}-summary`,
    diagnosticsPanelId: `${diagnosticsBaseId}-panel`,
    toggle: () => {
      setDiagnosticsOpen((isOpen) => !isOpen);
    },
  };
}

export function AiProviderDiagnostics(props: DiagnosticsProps): JSX.Element {
  const disclosure = useDiagnosticsDisclosure();
  const { diagnosticsOpen, diagnosticsSummaryId, diagnosticsPanelId } = disclosure;
  return (
    <details
      className="group mt-4 border-t border-[var(--color-border)] pt-3"
      data-testid="ai-provider-diagnostics"
      open={diagnosticsOpen}
    >
      <DiagnosticsSummary
        id={diagnosticsSummaryId}
        panelId={diagnosticsPanelId}
        open={diagnosticsOpen}
        onToggle={disclosure.toggle}
      />
      <div
        id={diagnosticsPanelId}
        role="region"
        aria-labelledby={diagnosticsSummaryId}
        aria-hidden={!diagnosticsOpen}
        className="mt-3 flex flex-col gap-4"
      >
        {diagnosticsOpen && <AiProviderRevisionDetails revision={props.revision} />}
        {diagnosticsOpen && <RetainedRevisionsSection {...props} />}
      </div>
    </details>
  );
}

export function AiProviderLoadError({
  isFetching,
  onRetry,
}: Readonly<{ isFetching: boolean; onRetry: () => void }>): JSX.Element {
  const t = useTranslations("adminAi");
  const common = useTranslations("common");
  return (
    <div className="flex flex-wrap items-center gap-3" role="alert">
      <p className="text-[var(--color-destructive)]">{t("loadError")}</p>
      <Button type="button" variant="outline" onClick={onRetry} busy={isFetching}>
        {isFetching ? t("retrying") : common("actions.retry")}
      </Button>
    </div>
  );
}
