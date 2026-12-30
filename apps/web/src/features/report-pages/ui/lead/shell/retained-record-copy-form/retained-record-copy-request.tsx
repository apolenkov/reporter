"use client";

import { useQuery } from "@tanstack/react-query";
import { AUTHORING_ROLES } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { ErrorState } from "@weeklyreport/ui/components/ui/data/states";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { type JSX, useState } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../../../i18n/provider";
import { useQueryErrorHandler } from "../../../../../../shared/hooks/query/use-query-error-handler";
import { useSession } from "../../../../../../shared/lib/auth/session-provider";
import { formatPeriodRangeWithYear } from "../../../../../../shared/lib/format/format-date";
import {
  readRetainedDraftCopy,
  type RetainedDraftCopySource,
  writeRetainedDraftCopy,
} from "../../../../../../shared/lib/navigation/retained-draft-copy";
import { useTRPC } from "../../../../../../shared/lib/trpc/trpc-context";
import { retainedDraftSourceReason } from "../../../../../period";
import {
  isUnstagedProject,
  ownedStagesForProject,
  type Parent,
  type StatusOverviewModel,
  type StatusOverviewRecordTarget,
} from "../../../../../report-sections";
import type { ReadyEditor } from "../use-open-work-register/use-overview-controller";
import { readRetainedRecordCopy, type RetainedRecordCopy } from "./retained-record-copy";
import { RetainedRecordCopyForm } from "./retained-record-copy-form";

const LEAD_RECORDS_NAMESPACE = "leadRecords" as const;
const RETAINED_DISMISS = "overview.retained.dismiss" as const;

interface RequestProps {
  readonly editor: ReadyEditor | null;
  readonly model: StatusOverviewModel;
  readonly pendingInput: boolean;
  readonly onOpen: (copy: RetainedRecordCopy, target: StatusOverviewRecordTarget) => boolean;
}

interface CopySourceRequestProps extends RequestProps {
  readonly source: RetainedDraftCopySource;
  readonly onDismiss: () => void;
}

function copyTargets(editor: ReadyEditor | null, model: StatusOverviewModel): readonly Parent[] {
  if (!editor || editor.view.viewModel.isReadOnly) return [];
  const section = editor.draft.section;
  return model.units
    .filter(
      (unit) =>
        !unit.historical &&
        (unit.kind === "product"
          ? unit.id !== "" &&
            (ownedStagesForProject(section, unit.id).length > 0 ||
              isUnstagedProject(section.projects, unit.id))
          : section.activities.some((activity) => activity.activityId === unit.id)),
    )
    .map(({ kind, id, name }) => ({ kind, id, name }));
}

function copyBlockedReason(
  {
    checking,
    readOnly,
    pendingInput,
  }: {
    readonly checking: boolean;
    readonly readOnly: boolean;
    readonly pendingInput: boolean;
  },
  t: AppTranslator<"leadRecords">,
) {
  if (checking) return t("overview.retained.checking");
  if (readOnly) return t("overview.retained.notEditable");
  if (pendingInput) return t("overview.retained.finishInput");
  return null;
}

function CopySourceLoading({
  paused,
  onDismiss,
}: {
  readonly paused: boolean;
  readonly onDismiss: () => void;
}) {
  const t = useTranslations(LEAD_RECORDS_NAMESPACE);
  return (
    <div className="space-y-2 text-sm">
      <p role="status">
        {paused ? t("overview.retained.reconnect") : t("overview.retained.loading")}
      </p>
      <Button type="button" variant="outline" onClick={onDismiss}>
        {t(RETAINED_DISMISS)}
      </Button>
    </div>
  );
}

function useRetainedSource(source: RetainedDraftCopySource) {
  const t = useTranslations(LEAD_RECORDS_NAMESPACE);
  const locale = useAppLocale();
  const trpc = useTRPC();
  const query = useQuery({
    ...trpc.leadForm.retainedIncompleteRecords.queryOptions({
      reportId: source.reportId,
      reportSectionId: source.reportSectionId,
    }),
    refetchOnMount: "always",
  });
  useQueryErrorHandler(query, {
    component: "RetainedRecordCopyRequest",
    event: "lead_history.retained_copy.load_failed",
    procedure: "leadForm.retainedIncompleteRecords",
  });
  return { t, locale, query };
}

interface CopySourceErrorProps {
  readonly refetch: () => Promise<unknown>;
  readonly onDismiss: () => void;
}

function CopySourceError(props: CopySourceErrorProps) {
  const t = useTranslations(LEAD_RECORDS_NAMESPACE);
  return (
    <ErrorState
      size="compact"
      title={t("overview.retained.loadFailed")}
      retryLabel={t("overview.retained.retrySource")}
      onRetry={() => {
        void props.refetch().catch(() => undefined);
      }}
      action={
        <Button type="button" variant="outline" size="sm" onClick={props.onDismiss}>
          {t(RETAINED_DISMISS)}
        </Button>
      }
    />
  );
}

interface CopySourceUnavailableProps {
  readonly onDismiss: () => void;
}

function CopySourceUnavailable(props: CopySourceUnavailableProps) {
  const t = useTranslations(LEAD_RECORDS_NAMESPACE);
  return (
    <div className="space-y-2 text-sm">
      <p role="status">{t("overview.retained.unavailable")}</p>
      <Button type="button" variant="outline" onClick={props.onDismiss}>
        {t(RETAINED_DISMISS)}
      </Button>
    </div>
  );
}

function sourceBlockedReason(
  query: { readonly fetchStatus: string },
  props: Pick<CopySourceRequestProps, "editor" | "pendingInput">,
  t: AppTranslator<"leadRecords">,
) {
  return copyBlockedReason(
    {
      checking: query.fetchStatus !== "idle",
      readOnly: !props.editor || props.editor.view.viewModel.isReadOnly,
      pendingInput: props.pendingInput,
    },
    t,
  );
}

function CopySourceRequest(props: CopySourceRequestProps) {
  const { t, locale, query } = useRetainedSource(props.source);
  if (query.isPending || !query.isFetchedAfterMount) {
    return (
      <CopySourceLoading paused={query.fetchStatus === "paused"} onDismiss={props.onDismiss} />
    );
  }
  if (query.isError) {
    return <CopySourceError refetch={query.refetch} onDismiss={props.onDismiss} />;
  }
  const copy = readRetainedRecordCopy(query.data, props.source);
  if (!copy || query.data.status !== "available") {
    return <CopySourceUnavailable onDismiss={props.onDismiss} />;
  }
  const blockedReason = sourceBlockedReason(query, props, t);
  return (
    <RetainedRecordCopyForm
      copy={copy}
      sourceLabel={formatPeriodRangeWithYear(query.data.periodStart, query.data.periodEnd, locale)}
      sourceReason={retainedDraftSourceReason(query.data.readOnlyReason, locale)}
      targets={copyTargets(props.editor, props.model)}
      blockedReason={blockedReason}
      onOpen={props.onOpen}
      onDismiss={props.onDismiss}
    />
  );
}

function EntitledCopyRequest(props: CopySourceRequestProps) {
  const { user } = useSession();
  if (!user || !AUTHORING_ROLES.includes(user.role)) return null;
  return (
    <CopySourceRequest
      editor={props.editor}
      model={props.model}
      pendingInput={props.pendingInput}
      onOpen={props.onOpen}
      source={props.source}
      onDismiss={props.onDismiss}
    />
  );
}

export function RetainedRecordCopyRequest(props: RequestProps): JSX.Element | null {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const [consumed, setConsumed] = useState<string | null>(null);
  const source = readRetainedDraftCopy(params);
  const key = source ? JSON.stringify(source) : null;
  if (!source || key === consumed) return null;
  const dismiss = () => {
    setConsumed(key);
    const next = new URLSearchParams(params.toString());
    writeRetainedDraftCopy(next, null);
    const query = next.toString();
    const suffix = query ? `?${query}` : "";
    router.replace(`${pathname}${suffix}`, { scroll: false });
  };
  return (
    <EntitledCopyRequest
      key={key}
      editor={props.editor}
      model={props.model}
      pendingInput={props.pendingInput}
      onOpen={props.onOpen}
      source={source}
      onDismiss={dismiss}
    />
  );
}
