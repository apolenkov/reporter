"use client";

import {
  FEEDBACK_STATUSES,
  FEEDBACK_TYPES,
  type FeedbackStatus,
  type FeedbackType,
} from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { EmptyState, ErrorState } from "@weeklyreport/ui/components/ui/data/states";
import { Input, Select } from "@weeklyreport/ui/components/ui/forms/controls";
import { Field } from "@weeklyreport/ui/components/ui/forms/field";
import { LoaderCircle, MessageSquareText } from "lucide-react";
import { type JSX, useMemo } from "react";
import { toast } from "sonner";

import { type AppTranslator, useTranslations } from "../../../i18n/provider";
import { useSession } from "../../../shared/lib/auth/session-provider";
import { logClientError } from "../../../shared/lib/errors/client-error-reporting";
import { StaleDataNotice } from "../../../shared/ui/feedback/stale-data/stale-data-notice";
import { WholeWords } from "../../../shared/ui/layout/whole-words";
import { useProductFeedbackInbox } from "../model/use-product-feedback-inbox";
import { FeedbackRecordCard, feedbackStatusLabel, feedbackTypeLabel } from "./feedback-record-card";
import {
  adjacentRecordId,
  FEEDBACK_LIST_HEADING_ID,
  focusAfterRemoval,
} from "./feedback-removal-focus";

async function runAction(
  action: () => Promise<void>,
  success: string,
  failure: string,
): Promise<void> {
  try {
    await action();
    toast.success(success);
  } catch (error) {
    toast.error(failure);
    throw error;
  }
}

type Inbox = ReturnType<typeof useProductFeedbackInbox>;

function StatusFilter({ inbox }: { readonly inbox: Inbox }) {
  const t = useTranslations("headFeedback");
  return (
    <Field label={t("page.status")}>
      <Select
        name="feedbackStatus"
        onChange={(event) => {
          inbox.setStatus(event.target.value as FeedbackStatus | "all");
        }}
        value={inbox.status}
      >
        <option value="all">{t("page.allStatuses")}</option>
        {FEEDBACK_STATUSES.map((status) => (
          <option key={status} value={status}>
            {feedbackStatusLabel(status, t)}
          </option>
        ))}
      </Select>
    </Field>
  );
}

function TypeFilter({ inbox }: { readonly inbox: Inbox }) {
  const t = useTranslations("headFeedback");
  return (
    <Field label={t("page.type")}>
      <Select
        name="feedbackType"
        onChange={(event) => {
          inbox.setType(event.target.value as FeedbackType | "all");
        }}
        value={inbox.type}
      >
        <option value="all">{t("page.allTypes")}</option>
        {FEEDBACK_TYPES.map((type) => (
          <option key={type} value={type}>
            {feedbackTypeLabel(type, t)}
          </option>
        ))}
      </Select>
    </Field>
  );
}

function FeedbackFilters({ inbox }: { readonly inbox: Inbox }) {
  const t = useTranslations("headFeedback");
  return (
    <section aria-label={t("page.filtersAria")} className="mb-5 grid gap-3 md:grid-cols-3">
      <Field label={t("page.search")}>
        <Input
          autoComplete="off"
          name="feedbackSearch"
          onChange={(event) => {
            inbox.setSearch(event.target.value);
          }}
          placeholder={t("page.searchPlaceholder")}
          type="search"
          value={inbox.search}
        />
      </Field>
      <StatusFilter inbox={inbox} />
      <TypeFilter inbox={inbox} />
    </section>
  );
}

function FeedbackScopeNote({ inbox }: { readonly inbox: Inbox }) {
  const t = useTranslations("headFeedback");
  if (!inbox.hasMore || (inbox.view !== "ready" && inbox.view !== "empty")) {
    return null;
  }
  return (
    <p className="mb-3 text-compact text-[var(--color-muted-foreground)]">
      {t("page.scopeNote", { loaded: inbox.loadedCount, total: inbox.total })}
    </p>
  );
}

function recordWorkflowActions(inbox: Inbox, t: AppTranslator<"headFeedback">) {
  return {
    onEdit: (id: string, comment: string) =>
      runAction(
        () => inbox.editOriginal(id, comment),
        t("toasts.editSuccess"),
        t("toasts.editFailure"),
      ),
    onReply: (id: string, content: string) =>
      runAction(() => inbox.reply(id, content), t("toasts.replySuccess"), t("toasts.replyFailure")),
    onDismiss: async (id: string, reason: string) => {
      const adjacent = adjacentRecordId(inbox.items, id);
      await runAction(
        () => inbox.dismiss(id, reason),
        t("toasts.dismissSuccess"),
        t("toasts.dismissFailure"),
      );
      focusAfterRemoval([id, adjacent]);
    },
    onDelete: async (id: string) => {
      const adjacent = adjacentRecordId(inbox.items, id);
      await runAction(
        () => inbox.deleteFeedback(id),
        t("toasts.deleteSuccess"),
        t("toasts.deleteFailure"),
      );
      focusAfterRemoval([adjacent]);
    },
  };
}

function FeedbackEmpty({ inbox }: { readonly inbox: Inbox }) {
  const t = useTranslations("headFeedback");
  if (inbox.loadedCount === 0) {
    return <EmptyState title={t("page.emptyTitle")} description={t("page.emptyHintWithTool")} />;
  }
  return (
    <EmptyState
      title={t("page.noMatchesTitle")}
      description={t("page.noMatchesHint")}
      action={
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            inbox.setSearch("");
            inbox.setStatus("all");
            inbox.setType("all");
          }}
        >
          {t("page.resetFilters")}
        </Button>
      }
    />
  );
}

function StaleInbox({ inbox }: { readonly inbox: Inbox }) {
  if (!inbox.stale) return null;
  return (
    <div className="mb-4">
      <StaleDataNotice
        updatedAt={inbox.stale.updatedAt}
        retrying={inbox.stale.retrying}
        onRetry={() => void inbox.refresh()}
      />
    </div>
  );
}

function FeedbackUnready({ inbox }: { readonly inbox: Inbox }) {
  const t = useTranslations("headFeedback");
  const tc = useTranslations("common");
  return (
    <>
      {inbox.view === "loading" && (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-[var(--color-muted-foreground)]">
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
          {t("page.loading")}
        </div>
      )}
      {inbox.view === "error" && (
        <ErrorState
          title={t("page.unavailable")}
          retryLabel={tc("actions.retry")}
          onRetry={() => void inbox.refresh()}
        />
      )}
      {inbox.view === "empty" && <FeedbackEmpty inbox={inbox} />}
    </>
  );
}

function FeedbackRecords({ inbox }: { readonly inbox: Inbox }) {
  const t = useTranslations("headFeedback");
  const recordActions = recordWorkflowActions(inbox, t);
  const changeStatus = async (id: string, status: FeedbackStatus) => {
    try {
      await inbox.changeStatus(id, status);
      toast.success(t("toasts.statusSuccess"));
    } catch {
      toast.error(t("toasts.statusFailure"));
    }
  };
  return (
    <div className="grid gap-3" aria-live="polite">
      {inbox.items.map((feedback) => (
        <FeedbackRecordCard
          item={feedback}
          key={feedback.id}
          onChangeStatus={(id, status) => void changeStatus(id, status)}
          {...recordActions}
        />
      ))}
    </div>
  );
}

function FeedbackInboxBody({ inbox }: { readonly inbox: Inbox }) {
  return (
    <>
      <StaleInbox inbox={inbox} />
      <FeedbackScopeNote inbox={inbox} />
      <FeedbackUnready inbox={inbox} />
      {inbox.view === "ready" && <FeedbackRecords inbox={inbox} />}
    </>
  );
}

function PageHeading() {
  const t = useTranslations("headFeedback");
  const { user } = useSession();
  const scopeLabel = useMemo(() => {
    if (user?.role === "admin") return t("page.scopeAdmin");
    if (user?.role === "head") return t("page.scopeHead");
    return t("page.scopeDefault");
  }, [user?.role, t]);
  return (
    <div className="mb-6 flex items-start gap-3">
      <div className="rounded-xl bg-[var(--color-brand-accent)]/10 p-3 text-[var(--color-brand-accent)]">
        <MessageSquareText aria-hidden="true" className="size-5" />
      </div>
      <div>
        <h1
          id={FEEDBACK_LIST_HEADING_ID}
          tabIndex={-1}
          className="text-2xl font-semibold tracking-tight text-[var(--color-primary)]"
        >
          <WholeWords text={t("page.title")} />
        </h1>
        <p className="mt-1 max-w-[65ch] text-sm text-[var(--color-muted-foreground)]">
          {t("page.subtitleWithTool", { scope: scopeLabel })}
        </p>
      </div>
    </div>
  );
}

// A failed first load shows one error block, so the failure goes to the log,
// not to a notification; a repeated failure is logged once per attempt.
export function ProductFeedbackPage(): JSX.Element {
  const inbox = useProductFeedbackInbox((error) => {
    logClientError("feedback.inbox.load_failed", error);
  });

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto w-full max-w-7xl px-[var(--app-gutter)] py-6"
    >
      <PageHeading />

      <div className="rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-card)] p-6 shadow-sm">
        <FeedbackFilters inbox={inbox} />

        <FeedbackInboxBody inbox={inbox} />
      </div>
    </main>
  );
}
