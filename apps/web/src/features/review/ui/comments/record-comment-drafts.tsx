"use client";

import {
  createContext,
  type JSX,
  type ReactNode,
  useContext,
  useState,
  useSyncExternalStore,
} from "react";

import type { RecordCommentAnchor } from "./reviewed-row/use-record-comment-state";

interface CommentSubmission {
  readonly draft: string;
}

interface CommentDraft {
  readonly text: string;
  readonly submission: CommentSubmission | null;
}

const EMPTY_DRAFT: CommentDraft = { text: "", submission: null };

type ReadDraft = (key: string) => CommentDraft;
type WriteDraft = (key: string, value: CommentDraft) => void;

function createSubmissionActions(read: ReadDraft, write: WriteDraft) {
  return {
    beginSubmission: (key: string) => {
      const current = read(key);
      if (current.submission) return null;
      const submission = { draft: current.text };
      write(key, { ...current, submission });
      return submission;
    },
    finishSubmission: (key: string, submission: CommentSubmission, success: boolean) => {
      const current = read(key);
      if (current.submission !== submission) return;
      const text = success && current.text === submission.draft ? "" : current.text;
      write(key, { text, submission: null });
    },
  };
}

function createCommentDraftStore() {
  const drafts = new Map<string, CommentDraft>();
  const listeners = new Set<() => void>();
  const read = (key: string) => drafts.get(key) ?? EMPTY_DRAFT;
  const write = (key: string, value: CommentDraft) => {
    if (value.text === "" && !value.submission) drafts.delete(key);
    else drafts.set(key, value);
    listeners.forEach((listener) => {
      listener();
    });
  };
  return {
    read,
    write: (key: string, text: string) => {
      write(key, { ...read(key), text });
    },
    ...createSubmissionActions(read, write),
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

interface CommentDraftScope {
  readonly reportId: string;
  readonly store: ReturnType<typeof createCommentDraftStore>;
}

const CommentDraftContext = createContext<CommentDraftScope | null>(null);

// The report owns drafts above mode, filter and scope-dependent record trees.
// Nothing is persisted globally or across page sessions.
export function RecordCommentDraftProvider({
  reportId,
  children,
}: {
  readonly reportId: string;
  readonly children: ReactNode;
}): JSX.Element {
  const [store] = useState(createCommentDraftStore);
  return (
    <CommentDraftContext key={reportId} value={{ reportId, store }}>
      {children}
    </CommentDraftContext>
  );
}

interface RecordCommentDraft {
  draft: string;
  isCommentPending: boolean;
  setDraft: (value: string) => void;
  beginSubmission: () => ((success: boolean) => void) | null;
}

function useCommentDraftStore(): {
  reportId: string | undefined;
  store: CommentDraftScope["store"];
} {
  const scope = useContext(CommentDraftContext);
  // A standalone thread owns its store; report threads share the page owner.
  const [localStore] = useState(createCommentDraftStore);
  return { reportId: scope?.reportId, store: scope?.store ?? localStore };
}

function beginDraftSubmission(
  store: CommentDraftScope["store"],
  key: string,
): ((success: boolean) => void) | null {
  const submission = store.beginSubmission(key);
  return submission
    ? (success: boolean) => {
        store.finishSubmission(key, submission, success);
      }
    : null;
}

export function useRecordCommentDraft(
  anchor: RecordCommentAnchor,
  currentUserId: string,
): RecordCommentDraft {
  const { reportId, store } = useCommentDraftStore();
  const key = JSON.stringify([
    reportId,
    currentUserId,
    anchor.itemId,
    anchor.riskId,
    anchor.decisionId,
  ]);
  const state = useSyncExternalStore(
    store.subscribe,
    () => store.read(key),
    () => EMPTY_DRAFT,
  );
  return {
    draft: state.text,
    isCommentPending: state.submission !== null,
    setDraft: (value: string) => {
      store.write(key, value);
    },
    beginSubmission: () => beginDraftSubmission(store, key),
  };
}
