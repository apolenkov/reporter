"use client";

import {
  FEEDBACK_STATUSES,
  FEEDBACK_TYPES,
  type FeedbackStatus,
  type FeedbackType,
} from "@weeklyreport/shared";
import { LoaderCircle, MessageSquareText } from "lucide-react";
import { type JSX, useMemo } from "react";
import { toast } from "sonner";

import { type AppTranslator, useTranslations } from "../../../i18n/provider";
import { useSession } from "../../../shared/lib/auth/session-provider";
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

function FeedbackFilters({ inbox }: { readonly inbox: Inbox }) {
  const t = useTranslations("headFeedback");
  return (
    <section aria-label={t("page.filtersAria")} className="mb-5 grid gap-3 md:grid-cols-3">
      <label className="grid gap-1 text-sm font-medium">
        {t("page.search")}
        <input
          autoComplete="off"
          className="w-full min-w-0 rounded-lg border border-[var(--color-border)] bg-transparent px-3 py-2 font-normal placeholder:text-[var(--color-muted-foreground)]"
          name="feedbackSearch"
          onChange={(event) => inbox.setSearch(event.target.value)}
          placeholder={t("page.searchPlaceholder")}
          type="search"
          value={inbox.search}
        />
      </label>
      <label className="grid gap-1 text-sm font-medium">
        {t("page.status")}
        <select
          className="w-full min-w-0 rounded-lg border border-[var(--color-border)] bg-transparent px-3 py-2 font-normal"
          name="feedbackStatus"
          onChange={(event) => inbox.setStatus(event.target.value as FeedbackStatus | "all")}
          value={inbox.status}
        >
          <option value="all">{t("page.allStatuses")}</option>
          {FEEDBACK_STATUSES.map((status) => (
            <option key={status} value={status}>
              {feedbackStatusLabel(status, t)}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-sm font-medium">
        {t("page.type")}
        <select
          className="w-full min-w-0 rounded-lg border border-[var(--color-border)] bg-transparent px-3 py-2 font-normal"
          name="feedbackType"
          onChange={(event) => inbox.setType(event.target.value as FeedbackType | "all")}
          value={inbox.type}
        >
          <option value="all">{t("page.allTypes")}</option>
          {FEEDBACK_TYPES.map((type) => (
            <option key={type} value={type}>
              {feedbackTypeLabel(type, t)}
            </option>
          ))}
        </select>
      </label>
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

function FeedbackInboxBody({ inbox }: { readonly inbox: Inbox }) {
  const t = useTranslations("headFeedback");
  const tc = useTranslations("common");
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
    <>
      <FeedbackScopeNote inbox={inbox} />
      {inbox.view === "loading" && (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-[var(--color-muted-foreground)]">
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
          {t("page.loading")}
        </div>
      )}
      {inbox.view === "error" && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800"
        >
          {t("page.unavailable")}
          <button className="ml-2 underline" onClick={() => void inbox.refresh()} type="button">
            {tc("actions.retry")}
          </button>
        </div>
      )}
      {inbox.view === "empty" && (
        <div className="rounded-xl border border-dashed border-[var(--color-border)] p-12 text-center text-sm text-[var(--color-muted-foreground)]">
          {t("page.empty")}
        </div>
      )}
      {inbox.view === "ready" && (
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
      )}
    </>
  );
}

export function ProductFeedbackPage(): JSX.Element {
  const t = useTranslations("headFeedback");
  const { user } = useSession();
  const inbox = useProductFeedbackInbox(() => toast.error(t("page.loadFailed")));
  const scopeLabel = useMemo(() => {
    if (user?.role === "admin") return t("page.scopeAdmin");
    if (user?.role === "head") return t("page.scopeHead");
    return t("page.scopeDefault");
  }, [user?.role, t]);

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8"
    >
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
            {t("page.title")}
          </h1>
          <p className="mt-1 max-w-[65ch] text-sm text-[var(--color-muted-foreground)]">
            {t("page.subtitle", { scope: scopeLabel })}
          </p>
        </div>
      </div>

      <div className="rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-card)] p-6 shadow-sm">
        <FeedbackFilters inbox={inbox} />

        <FeedbackInboxBody inbox={inbox} />
      </div>
    </main>
  );
}
