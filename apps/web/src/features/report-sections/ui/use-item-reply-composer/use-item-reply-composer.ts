"use client";

import { useQuery } from "@tanstack/react-query";
import type { RecordCommentView } from "@weeklyreport/shared";
import { useEffect, useSyncExternalStore } from "react";

import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { canDiscussItem } from "../../model/stage-ownership/status-overview-discussion";
import type { StatusOverviewItem } from "../../model/status-overview-next-step/status-overview";
import type { ReplyDraft } from "../item-card-status-icons/item-discussion-store";
import { useItemReplyScope } from "../item-inline-editor/item-reply-context";
import type { ItemReplyComposer } from "../status-overview-activity-draft/status-overview-comments-view";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DENIED_CODES: ReadonlySet<string> = new Set(["FORBIDDEN", "UNAUTHORIZED"]);
const REFRESH_FAILED = "refresh-failed";
const NO_COMMENTS: readonly RecordCommentView[] = [];

type ReplyScope = NonNullable<ReturnType<typeof useItemReplyScope>>;

interface DiscussionTarget {
  readonly scope: ReplyScope;
  readonly reportSectionId: string;
  readonly stableId: string;
  /** One entry per section and lineage: Current and derived Next share it. */
  readonly key: string;
}

// Only a persisted own record of the live section has a discussion the Lead
// can read and answer; a local row has no proven server identity.
function discussionTarget(
  scope: ReplyScope | null,
  item: StatusOverviewItem,
): DiscussionTarget | null {
  const reportSectionId = scope?.port.reportSectionId;
  if (
    !scope ||
    !reportSectionId ||
    !canDiscussItem(item) ||
    item.recordId === null ||
    item.stableId === null ||
    !UUID_RE.test(item.recordId) ||
    !UUID_RE.test(item.stableId)
  )
    return null;
  return {
    scope,
    reportSectionId,
    stableId: item.stableId,
    key: `${reportSectionId}:${item.stableId}`,
  };
}

// The server or middleware said the Lead may no longer see this discussion.
function isAccessDenied(error: unknown): boolean {
  const code = (error as { data?: { code?: unknown } } | null)?.data?.code;
  return typeof code === "string" && DENIED_CODES.has(code);
}

interface ReadState {
  readonly isError: boolean;
  readonly dataUpdatedAt: number;
}

// A confirmed reply whose follow-up read failed is "sent, refresh failed":
// delivery is known, only the visible list is behind.
function composerState(draft: ReplyDraft, read: ReadState): ItemReplyComposer["state"] {
  if (draft.delivery !== "idle") return draft.delivery;
  return draft.sentAt !== null && read.isError && read.dataUpdatedAt < draft.sentAt
    ? REFRESH_FAILED
    : "idle";
}

interface ComposerActions {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly onSend: () => void;
  readonly onRefresh: () => void;
}

function toComposer(
  state: ItemReplyComposer["state"],
  checked: boolean,
  { onRefresh, ...base }: ComposerActions,
): ItemReplyComposer {
  if (state === "uncertain")
    return {
      ...base,
      state,
      onRefresh,
      ...(checked ? { onResend: base.onSend } : {}),
    };
  return state === REFRESH_FAILED ? { ...base, state, onRefresh } : { ...base, state };
}

const noSubscription = () => () => undefined;

type DiscussionComments = readonly Readonly<{
  id: string;
  reviewerId: string;
  text: string;
  createdAt: Date;
  reviewerName?: string | undefined;
}>[];

type ItemDiscussion =
  | { comments: DiscussionComments; reply: { notice?: never } }
  | { comments: DiscussionComments; reply: { notice: "unavailable" } }
  | {
      comments: DiscussionComments;
      reply: { composer: ItemReplyComposer; notice?: "stale"; onRefresh?: () => undefined };
    };

function useReplyDraft(target: DiscussionTarget | null): ReplyDraft | null {
  const store = target?.scope.store;
  const key = target?.key ?? "";
  return useSyncExternalStore(
    store?.subscribe ?? noSubscription,
    () => store?.read(key) ?? null,
    () => null,
  );
}

// The uncached read; a lost access also forgets the draft.
function useDiscussionRead(trpc: ReturnType<typeof useTRPC>, target: DiscussionTarget | null) {
  const store = target?.scope.store;
  const key = target?.key ?? "";
  const query = useQuery({
    ...trpc.review.leadItemDiscussion.queryOptions({
      reportSectionId: target?.reportSectionId ?? "",
      stableId: target?.stableId ?? "",
    }),
    enabled: target !== null,
    staleTime: 0,
    gcTime: 0,
  });
  const denied = query.data?.status === "unavailable" || isAccessDenied(query.error);
  useEffect(() => {
    if (denied) store?.drop(key);
  }, [denied, store, key]);
  return { query, denied };
}

interface LiveComposer {
  readonly target: DiscussionTarget;
  readonly draft: ReplyDraft;
  readonly query: ReturnType<typeof useDiscussionRead>["query"];
}

function liveReply({ target, draft, query }: LiveComposer, item: StatusOverviewItem) {
  const { key, scope } = target;
  const send = () =>
    void scope.store
      .send(key, (text) => scope.port.send(item, text))
      .then((outcome) => (outcome === "sent" ? query.refetch() : null));
  const onRefresh = () =>
    void query.refetch().then((result) => {
      if (result.isSuccess) scope.store.markChecked(key);
    });
  const state = composerState(draft, query);
  const composer = toComposer(state, draft.checked, {
    value: draft.value,
    onChange: (value: string) => {
      scope.store.edit(key, value);
    },
    onSend: send,
    onRefresh,
  });
  const stale = query.isError && state !== REFRESH_FAILED;
  return { ...(stale ? { notice: "stale" as const, onRefresh } : {}), composer };
}

/**
 * The live discussion of one open Overview item: an uncached read and the
 * Lead's reply composer. Draft text and the one delivery attempt live in the
 * page's discussion store, so they survive a closed card and are shared by
 * Current and its derived Next. Nothing is resent automatically, a read never
 * resolves an uncertain delivery, and discussion activity never reloads the
 * editor.
 */
export function useItemDiscussion(item: StatusOverviewItem): ItemDiscussion {
  const trpc = useTRPC();
  const target = discussionTarget(useItemReplyScope(), item);
  const draft = useReplyDraft(target);
  const { query, denied } = useDiscussionRead(trpc, target);
  if (!target || !draft) return { comments: item.comments, reply: {} };
  // Known access loss hides the messages and the draft at once.
  if (denied) return { comments: NO_COMMENTS, reply: { notice: "unavailable" as const } };
  const comments = query.data?.status === "available" ? query.data.comments : item.comments;
  return { comments, reply: liveReply({ target, draft, query }, item) };
}
