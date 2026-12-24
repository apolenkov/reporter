import type { ItemReplyOutcome } from "../item-inline-editor/item-reply-context";

type ReplyDelivery = "idle" | "pending" | "error" | "uncertain";

/** One lineage's reply draft and its single delivery attempt. */
export interface ReplyDraft {
  readonly value: string;
  /** Grows with every edit; an acknowledgement clears only its own text. */
  readonly sequence: number;
  readonly delivery: ReplyDelivery;
  /** The Lead re-read the discussion after the uncertain attempt. */
  readonly checked: boolean;
  /** When the last reply was confirmed; the list must be read after it. */
  readonly sentAt: number | null;
  /** Identity of the dispatched attempt a late answer must still match. */
  readonly attempt: symbol | null;
}

const EMPTY: ReplyDraft = {
  value: "",
  sequence: 0,
  delivery: "idle",
  checked: false,
  sentAt: null,
  attempt: null,
};

const SETTLED: Readonly<Record<ItemReplyOutcome, ReplyDelivery>> = {
  sent: "idle",
  rejected: "error",
  uncertain: "uncertain",
};

/**
 * Page-scoped owner of reply drafts and delivery attempts, keyed by section
 * and stable lineage. Current and its derived Next share one entry, and the
 * entry outlives a closed comments view.
 */
export interface ItemDiscussionStore {
  readonly subscribe: (listener: () => void) => () => void;
  readonly read: (key: string) => ReplyDraft;
  readonly edit: (key: string, value: string) => void;
  /**
   * Dispatches the draft once. Resolves to null when nothing was dispatched
   * or the entry was dropped before the answer arrived.
   */
  readonly send: (
    key: string,
    dispatch: (text: string) => Promise<ItemReplyOutcome>,
  ) => Promise<ItemReplyOutcome | null>;
  /** Records the user-directed check that unlocks a duplicate-risk resend. */
  readonly markChecked: (key: string) => void;
  /** Forgets the entry: access to the discussion is lost. */
  readonly drop: (key: string) => void;
}

function isBlocked(draft: ReplyDraft): boolean {
  return draft.delivery === "pending" || (draft.delivery === "uncertain" && !draft.checked);
}

interface DraftAccess {
  readonly read: (key: string) => ReplyDraft;
  readonly write: (key: string, next: Partial<ReplyDraft>) => void;
  readonly find: (key: string) => ReplyDraft | undefined;
}

function editDraft({ read, write }: DraftAccess, key: string, value: string): void {
  const draft = read(key);
  write(key, {
    value,
    sequence: draft.sequence + 1,
    delivery: draft.delivery === "error" ? "idle" : draft.delivery,
  });
}

async function sendDraft(
  { read, write, find }: DraftAccess,
  key: string,
  dispatch: (text: string) => Promise<ItemReplyOutcome>,
): Promise<ItemReplyOutcome | null> {
  const draft = read(key);
  const text = draft.value.trim();
  if (!text || isBlocked(draft)) return null;
  const attempt = Symbol("reply attempt");
  write(key, { delivery: "pending", checked: false, attempt });
  const outcome = await dispatch(text);
  const current = find(key);
  // A dropped or superseded entry is not settled by a late answer.
  if (current?.attempt !== attempt) return null;
  const sent = outcome === "sent";
  write(key, {
    delivery: SETTLED[outcome],
    ...(sent ? { sentAt: Date.now() } : {}),
    ...(sent && current.sequence === draft.sequence ? { value: "" } : {}),
  });
  return outcome;
}

function createListeners() {
  const listeners = new Set<() => void>();
  const notify = () => {
    for (const listener of listeners) listener();
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };
  return { notify, subscribe };
}

export function createItemDiscussionStore(): ItemDiscussionStore {
  const drafts = new Map<string, ReplyDraft>();
  const { notify, subscribe } = createListeners();
  const read = (key: string) => drafts.get(key) ?? EMPTY;
  const write = (key: string, next: Partial<ReplyDraft>) => {
    drafts.set(key, { ...read(key), ...next });
    notify();
  };
  const access: DraftAccess = { read, write, find: (key) => drafts.get(key) };
  return {
    subscribe,
    read,
    edit: (key, value) => {
      editDraft(access, key, value);
    },
    send: (key, dispatch) => sendDraft(access, key, dispatch),
    markChecked: (key) => {
      if (read(key).delivery === "uncertain") write(key, { checked: true });
    },
    drop: (key) => {
      if (!drafts.delete(key)) return;
      notify();
    },
  };
}
