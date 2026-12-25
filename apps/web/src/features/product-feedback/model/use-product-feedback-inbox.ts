"use client";

import {
  feedbackResponseSchema,
  type FeedbackStatus,
  type FeedbackType,
} from "@weeklyreport/shared";
import {
  type Dispatch,
  type SetStateAction,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  type FeedbackInboxItem,
  feedbackInboxSchema,
  fromResponse,
  type ProductFeedbackStale,
} from "./feedback-inbox-model";

interface UseProductFeedbackInboxResult {
  readonly items: FeedbackInboxItem[];
  readonly loadedCount: number;
  readonly total: number;
  readonly hasMore: boolean;
  readonly search: string;
  readonly setSearch: Dispatch<SetStateAction<string>>;
  readonly status: FilterValue<"in_progress" | "open" | "resolved" | "wont_fix">;
  readonly setStatus: Dispatch<
    SetStateAction<FilterValue<"in_progress" | "open" | "resolved" | "wont_fix">>
  >;
  readonly type: FilterValue<"question" | "change" | "bug" | "other">;
  readonly setType: Dispatch<SetStateAction<FilterValue<"question" | "change" | "bug" | "other">>>;
  readonly view: "error" | "empty" | "ready" | "loading";
  readonly stale: ProductFeedbackStale | null;
  readonly refresh: () => Promise<void>;
  readonly changeStatus: (id: string, nextStatus: FeedbackStatus) => Promise<void>;
  readonly editOriginal: (id: string, comment: string) => Promise<void>;
  readonly reply: (id: string, content: string) => Promise<void>;
  readonly dismiss: (id: string, reason: string) => Promise<void>;
  readonly deleteFeedback: (id: string) => Promise<void>;
}
type FilterValue<T extends string> = T | "all";
const FEEDBACK_UPDATE_ERROR = "Feedback update failed";
const SAME_ORIGIN = "same-origin";

interface InboxSnapshot {
  readonly items: FeedbackInboxItem[];
  readonly total: number;
}

const EMPTY_INBOX: InboxSnapshot = { items: [], total: 0 };

function mutationMethod(path: string): "PATCH" | "PUT" | "POST" {
  if (path === "/status") return "PATCH";
  if (path === "") return "PUT";
  return "POST";
}

type InboxViewKind = "error" | "empty" | "ready" | "loading";

interface InboxViewInput {
  loading: boolean;
  error: boolean;
  itemCount: number;
  loaded: boolean;
}

function inboxView(state: InboxViewInput): InboxViewKind {
  const settled = state.itemCount === 0 ? "empty" : "ready";
  if (state.loaded) return settled;
  if (state.loading) return "loading";
  return state.error ? "error" : settled;
}

/** Loads the bounded inbox slice; throws on a refusal or a malformed payload. */
async function fetchInbox(): Promise<InboxSnapshot> {
  const response = await fetch("/api/v1/feedback?limit=100&format=internal", {
    cache: "no-store",
    credentials: SAME_ORIGIN,
  });
  if (!response.ok) throw new Error("Feedback request failed");
  const payload = feedbackInboxSchema.parse(await response.json());
  return { items: payload.feedback.map(fromResponse), total: payload.total };
}

interface InboxLoadTargets {
  setLoading: Dispatch<SetStateAction<boolean>>;
  setInbox: Dispatch<SetStateAction<InboxSnapshot>>;
  setError: Dispatch<SetStateAction<boolean>>;
  markLoaded: (at: number) => void;
  reportFirstFailure: (error: unknown) => void;
}

/**
 * One load pass: publish the fresh snapshot, or record the failure and hand its
 * cause to the caller once while the first load is still unreached.
 */
async function loadInbox(targets: InboxLoadTargets): Promise<void> {
  targets.setLoading(true);
  try {
    targets.setInbox(await fetchInbox());
    targets.markLoaded(Date.now());
    targets.setError(false);
  } catch (error: unknown) {
    targets.setError(true);
    targets.reportFirstFailure(error);
  } finally {
    targets.setLoading(false);
  }
}

interface InboxFilters {
  search: string;
  status: FilterValue<FeedbackStatus>;
  type: FilterValue<FeedbackType>;
  setSearch: Dispatch<SetStateAction<string>>;
  setStatus: Dispatch<SetStateAction<FilterValue<FeedbackStatus>>>;
  setType: Dispatch<SetStateAction<FilterValue<FeedbackType>>>;
}

interface InboxLoader {
  inbox: InboxSnapshot;
  setInbox: Dispatch<SetStateAction<InboxSnapshot>>;
  loading: boolean;
  error: boolean;
  loadedAt: number | null;
  filters: InboxFilters;
  refresh: () => Promise<void>;
}

function useInboxFilters(): InboxFilters {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<FilterValue<FeedbackStatus>>("all");
  const [type, setType] = useState<FilterValue<FeedbackType>>("all");
  return { search, status, type, setSearch, setStatus, setType };
}

function useInboxLoader(onError: (error: unknown) => void): InboxLoader {
  const [inbox, setInbox] = useState<InboxSnapshot>(EMPTY_INBOX);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [loadedAt, setLoadedAt] = useState<number | null>(null);
  const filters = useInboxFilters();

  // Hold the caller's handler in a ref so `refresh` stays stable across renders;
  // an inline `onError` must not re-trigger the mount fetch loop.
  const onErrorRef = useRef(onError);
  const loadedAtRef = useRef<number | null>(null);
  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  const refresh = useCallback(() => {
    const markLoaded = (at: number) => {
      loadedAtRef.current = at;
      setLoadedAt(at);
    };
    const reportFirstFailure = (error: unknown) => {
      if (loadedAtRef.current === null) onErrorRef.current(error);
    };
    return loadInbox({ setLoading, setInbox, setError, markLoaded, reportFirstFailure });
  }, []);

  return { inbox, setInbox, loading, error, loadedAt, filters, refresh };
}

/** Runs the first load after mount, cancelling the deferral on an early unmount. */
function useDeferredRefreshOnMount(refresh: () => Promise<void>): void {
  useEffect(() => {
    const refreshTimer = window.setTimeout(() => void refresh(), 0);
    return () => {
      window.clearTimeout(refreshTimer);
    };
  }, [refresh]);
}

function useFilteredInboxItems(inbox: InboxSnapshot, filters: InboxFilters): FeedbackInboxItem[] {
  return useMemo(() => {
    const needle = filters.search.trim().toLowerCase();
    return inbox.items.filter(
      (item) =>
        (filters.status === "all" || item.status === filters.status) &&
        (filters.type === "all" || item.type === filters.type) &&
        (!needle ||
          item.message.toLowerCase().includes(needle) ||
          item.authorName.toLowerCase().includes(needle)),
    );
  }, [inbox.items, filters.search, filters.status, filters.type]);
}

function useFeedbackMutations(
  setInbox: Dispatch<SetStateAction<InboxSnapshot>>,
): FeedbackMutations {
  const mutate = async (id: string, path: string, body: unknown) => {
    const response = await fetch(`/api/v1/feedback/${encodeURIComponent(id)}${path}`, {
      method: mutationMethod(path),
      credentials: SAME_ORIGIN,
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error(FEEDBACK_UPDATE_ERROR);
    const parsed = feedbackResponseSchema.parse(await response.json());
    setInbox((current) => ({
      ...current,
      items: current.items.map((item) => (item.id === id ? fromResponse(parsed) : item)),
    }));
  };

  // Routes through `mutate` so the server-returned record (incl. updatedAt)
  // replaces the row instead of a local status-only patch.
  const changeStatus = (id: string, nextStatus: FeedbackStatus) =>
    mutate(id, "/status", { status: nextStatus });

  const editOriginal = (id: string, comment: string) => mutate(id, "", { comment });
  const reply = (id: string, content: string) => mutate(id, "/replies", { content });
  const dismiss = (id: string, reason: string) => mutate(id, "/dismiss", { reason });

  return { changeStatus, editOriginal, reply, dismiss, deleteFeedback: removeFeedback(setInbox) };
}

/** Creates the one delete request, closing over the list to update. */
function removeFeedback(setInbox: Dispatch<SetStateAction<InboxSnapshot>>) {
  return async (id: string) => {
    const response = await fetch(`/api/v1/feedback/${encodeURIComponent(id)}`, {
      method: "DELETE",
      credentials: SAME_ORIGIN,
    });
    if (!response.ok) throw new Error("Feedback delete failed");
    // The merged list is bounded server-side, so an acknowledged delete also
    // shrinks the reported scope total by one.
    setInbox((current) => ({
      items: current.items.filter((item) => item.id !== id),
      total: Math.max(0, current.total - 1),
    }));
  };
}

type FeedbackMutations = Pick<
  UseProductFeedbackInboxResult,
  "changeStatus" | "editOriginal" | "reply" | "dismiss" | "deleteFeedback"
>;

interface InboxResultParts {
  loader: InboxLoader;
  items: FeedbackInboxItem[];
  view: InboxViewKind;
  stale: ProductFeedbackStale | null;
  mutations: FeedbackMutations;
}

function buildInboxResult(parts: InboxResultParts): UseProductFeedbackInboxResult {
  const { loader, items, view, stale, mutations } = parts;
  const { filters } = loader;
  return {
    items,
    loadedCount: loader.inbox.items.length,
    total: loader.inbox.total,
    // The API merges at most `limit` newest records; `total` is the whole
    // scoped set, so the UI can say filters only reach the loaded slice.
    hasMore: loader.inbox.total > loader.inbox.items.length,
    search: filters.search,
    setSearch: filters.setSearch,
    status: filters.status,
    setStatus: filters.setStatus,
    type: filters.type,
    setType: filters.setType,
    view,
    stale,
    refresh: loader.refresh,
    changeStatus: mutations.changeStatus,
    editOriginal: mutations.editOriginal,
    reply: mutations.reply,
    dismiss: mutations.dismiss,
    deleteFeedback: mutations.deleteFeedback,
  };
}

export function useProductFeedbackInbox(
  onError: (error: unknown) => void,
): UseProductFeedbackInboxResult {
  const loader = useInboxLoader(onError);
  useDeferredRefreshOnMount(loader.refresh);
  const filteredItems = useFilteredInboxItems(loader.inbox, loader.filters);
  const mutations = useFeedbackMutations(loader.setInbox);

  const view = inboxView({
    loading: loader.loading,
    error: loader.error,
    itemCount: filteredItems.length,
    loaded: loader.loadedAt !== null,
  });
  const stale: ProductFeedbackStale | null =
    loader.error && loader.loadedAt !== null
      ? { updatedAt: loader.loadedAt, retrying: loader.loading }
      : null;

  return buildInboxResult({ loader, items: filteredItems, view, stale, mutations });
}
