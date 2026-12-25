"use client";

import { formatOrganizationMomentWithYear } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { Textarea } from "@weeklyreport/ui/components/ui/forms/controls";
import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { useOrganizationTimeZone } from "../../../../shared/lib/auth/session-provider";
import type { CommentsViewProps } from "../../model/contextual-entry-contract";

/** The reply composer of a live discussion, by delivery state. */
export type ItemReplyComposer = {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly onSend: () => void;
} & (
  | { readonly state: "idle" | "pending" | "error" }
  | { readonly state: "refresh-failed"; readonly onRefresh: () => void }
  | {
      readonly state: "uncertain";
      readonly onRefresh: () => void;
      /** Present once the Lead checked the discussion after the attempt. */
      readonly onResend?: () => void;
    }
);

interface LiveProps {
  readonly composer?: ItemReplyComposer;
  /** "unavailable": access is lost; "stale": the last read failed. */
  readonly notice?: "unavailable" | "stale";
  readonly onRefresh?: () => void;
}

const LINK_BUTTON_CLASS = "min-h-11 self-start px-2 text-sm underline";

export function StatusOverviewCommentsView({
  id,
  itemLabel,
  comments,
  onClose,
  composer,
  notice,
  onRefresh,
}: CommentsViewProps & LiveProps): JSX.Element {
  const t = useTranslations("leadOverview");
  return (
    <section id={id} aria-label={t("cm.fi", { itemLabel })} className="flex flex-col gap-1.5">
      <CommentsHeader onClose={onClose} />
      {notice === "unavailable" ? (
        <p role="status" className="text-compact">
          {t("cm.u")}
        </p>
      ) : (
        <Messages comments={comments} />
      )}
      {notice === "stale" && (
        <StaleNotice {...(composer && "onRefresh" in composer ? {} : { onRefresh })} />
      )}
      {composer && <ReplyComposer id={id} itemLabel={itemLabel} composer={composer} />}
    </section>
  );
}

function CommentsHeader({ onClose }: { readonly onClose: CommentsViewProps["onClose"] }) {
  const t = useTranslations("leadOverview");
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-xs font-bold uppercase tracking-[0.09em] text-[var(--color-muted-foreground)]">
        {t("cm.t")}
      </span>
      <Button type="button" variant="ghost" size="sm" onClick={onClose}>
        {t("cm.c")}
      </Button>
    </div>
  );
}

function Messages({ comments }: { readonly comments: CommentsViewProps["comments"] }) {
  const t = useTranslations("leadOverview");
  const locale = useAppLocale();
  const timeZone = useOrganizationTimeZone();
  return comments.length === 0 ? (
    <p className="text-compact text-[var(--color-muted-foreground)]">{t("cm.n")}</p>
  ) : (
    <ul aria-label={t("cm.m")} className="flex flex-col gap-1.5">
      {comments.map((comment) => (
        <li
          key={comment.id}
          className="min-w-0 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface-muted)] px-2.5 py-1.5"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
            <span className="min-w-0 font-semibold [overflow-wrap:anywhere] hyphens-auto">
              {comment.reviewerName ?? t("cm.ua")}
            </span>
            <time dateTime={comment.createdAt.toISOString()}>
              {formatOrganizationMomentWithYear(comment.createdAt, timeZone, { locale })}
            </time>
          </div>
          <p className="mt-0.5 whitespace-pre-wrap text-sm [overflow-wrap:anywhere] hyphens-auto">
            {comment.text}
          </p>
        </li>
      ))}
    </ul>
  );
}

function StaleNotice({ onRefresh }: { readonly onRefresh?: () => void }) {
  const t = useTranslations("leadOverview");
  return (
    <>
      <p role="alert" className="text-compact">
        {t("cm.s")}
      </p>
      {onRefresh && (
        <Button variant="bare" type="button" className={LINK_BUTTON_CLASS} onClick={onRefresh}>
          {t("cm.r")}
        </Button>
      )}
    </>
  );
}

// An uncertain attempt blocks Send: only the explicit duplicate-risk action
// may dispatch again, and only after the Lead checked the discussion.
function canSend(composer: ItemReplyComposer): boolean {
  return (
    composer.state !== "pending" && composer.state !== "uncertain" && composer.value.trim() !== ""
  );
}

interface ComposerPartProps {
  readonly composer: ItemReplyComposer;
}

function sendWhenAllowed(composer: ItemReplyComposer): void {
  if (canSend(composer)) composer.onSend();
}

function ReplyField({
  id,
  itemLabel,
  composer,
}: ComposerPartProps & { readonly id: string; readonly itemLabel: string }) {
  const t = useTranslations("leadOverview");
  return (
    <>
      <label className="text-compact font-semibold" htmlFor={`${id}-reply`}>
        {t("cm.rt", { itemLabel })}
      </label>
      <Textarea
        id={`${id}-reply`}
        onKeyDown={(event) => {
          if (event.ctrlKey && event.key === "Enter" && !event.nativeEvent.isComposing) {
            event.preventDefault();
            sendWhenAllowed(composer);
          }
        }}
        value={composer.value}
        onChange={(event) => {
          composer.onChange(event.target.value);
        }}
      />
    </>
  );
}

function ReplyFailure({ composer }: ComposerPartProps) {
  const t = useTranslations("leadOverview");
  return (
    <>
      {composer.state === "error" && <p role="alert">{t("cm.se")}</p>}
      {composer.state === "uncertain" && <p role="alert">{t("cm.su")}</p>}
      {composer.state === "refresh-failed" && <p role="alert">{t("cm.rf")}</p>}
    </>
  );
}

function ReplyRecovery({ composer }: ComposerPartProps) {
  const t = useTranslations("leadOverview");
  return (
    <>
      {"onRefresh" in composer && (
        <Button
          variant="bare"
          type="button"
          className={LINK_BUTTON_CLASS}
          onClick={composer.onRefresh}
        >
          {t("cm.r")}
        </Button>
      )}
      {composer.state === "uncertain" && composer.onResend && (
        <Button
          variant="bare"
          type="button"
          disabled={!composer.value.trim()}
          className={LINK_BUTTON_CLASS}
          onClick={composer.onResend}
        >
          {t("cm.sa")}
        </Button>
      )}
    </>
  );
}

function ReplyComposer({
  id,
  itemLabel,
  composer,
}: ComposerPartProps & { readonly id: string; readonly itemLabel: string }) {
  const t = useTranslations("leadOverview");
  return (
    <form
      className="flex min-w-0 flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        sendWhenAllowed(composer);
      }}
    >
      <ReplyField id={id} itemLabel={itemLabel} composer={composer} />
      <ReplyFailure composer={composer} />
      <ReplyRecovery composer={composer} />
      <Button
        type="submit"
        size="touch"
        className="self-start"
        disabled={!canSend(composer) && composer.state !== "pending"}
        busy={composer.state === "pending"}
      >
        {composer.state === "pending" ? t("cm.sn") : t("cm.sd")}
      </Button>
    </form>
  );
}
