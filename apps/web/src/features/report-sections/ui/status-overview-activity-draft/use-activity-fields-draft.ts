import { type ReactNode, useContext, useEffect, useState } from "react";

import { OverviewEntryContext } from "../overview-record-context/overview-entry-input";
import { useInlineEditUnloadGuard } from "../status-overview/use-inline-edit-unload-guard";
import { activityDraftDirty, normalize } from "./status-overview-activity-draft";
import type { StatusOverviewActivityFieldsValue } from "./status-overview-activity-fields";

export interface ActivityFieldsDraft {
  readonly title: string;
  readonly description: string;
  readonly dirty: boolean;
  readonly stale: boolean;
  readonly editTitle: (next: string) => void;
  readonly editDescription: (next: string) => void;
  readonly markClean: () => void;
  readonly reset: () => void;
  readonly cancel: () => void;
  readonly unloadGuardDialog: ReactNode;
}

function useNoteStorage(
  activityId: string,
  { title, description, dirty }: Pick<ActivityFieldsDraft, "title" | "description" | "dirty">,
) {
  const notes = useContext(OverviewEntryContext)?.notes;
  useEffect(() => {
    if (!notes) return;
    notes.clear(activityId);
    if (!dirty) return;
    const hide = () => {
      notes.save(activityId, title, description);
    };
    window.addEventListener("pagehide", hide);
    return () => {
      window.removeEventListener("pagehide", hide);
    };
  }, [notes, activityId, title, description, dirty]);
}

function useReseededDraft(values: StatusOverviewActivityFieldsValue, activityId: string) {
  const notes = useContext(OverviewEntryContext)?.notes;
  const [saved] = useState(() => notes?.read(activityId));
  const [title, setTitle] = useState(saved?.title ?? values.titleOverride ?? "");
  const [description, setDescription] = useState(saved?.description ?? values.description ?? "");
  const [dirty, setDirty] = useState(Boolean(saved));
  const [authoritativeValues, setAuthoritativeValues] = useState({
    titleOverride: normalize(values.titleOverride ?? ""),
    description: normalize(values.description ?? ""),
  });
  const authoritativeTitle = normalize(values.titleOverride ?? "");
  const authoritativeDescription = normalize(values.description ?? "");
  const changed =
    authoritativeValues.titleOverride !== authoritativeTitle ||
    authoritativeValues.description !== authoritativeDescription;
  // A pending edit belongs to its original pair, even after a server reseed.
  if (!dirty && changed) {
    setAuthoritativeValues({
      titleOverride: authoritativeTitle,
      description: authoritativeDescription,
    });
    setTitle(values.titleOverride ?? "");
    setDescription(values.description ?? "");
  }
  useNoteStorage(activityId, { title, description, dirty });
  const text = { title, setTitle, description, setDescription };
  return { ...text, dirty, setDirty, changed, authoritativeValues, restored: Boolean(saved) };
}

interface DraftEditing {
  readonly draft: {
    readonly title: string;
    readonly setTitle: (next: string) => void;
    readonly description: string;
    readonly setDescription: (next: string) => void;
    readonly authoritativeValues: Parameters<typeof activityDraftDirty>[0];
  };
  readonly values: StatusOverviewActivityFieldsValue;
  readonly setDraftDirty: (next: boolean) => void;
}

function draftEditing({ draft, values, setDraftDirty }: DraftEditing) {
  const { title, setTitle, description, setDescription, authoritativeValues } = draft;
  return {
    editTitle: (next: string) => {
      setTitle(next);
      setDraftDirty(activityDraftDirty(authoritativeValues, next, description));
    },
    editDescription: (next: string) => {
      setDescription(next);
      setDraftDirty(activityDraftDirty(authoritativeValues, title, next));
    },
    markClean: () => {
      setDraftDirty(false);
    },
    reset: (): void => {
      // An already-empty title is unchanged: Reset must not arm a pending edit.
      if (title === "") return;
      setTitle("");
      setDraftDirty(true);
    },
    cancel: (): void => {
      setTitle(values.titleOverride ?? "");
      setDescription(values.description ?? "");
      setDraftDirty(false);
    },
  };
}

export function useActivityFieldsDraft(
  activityId: string,
  values: StatusOverviewActivityFieldsValue,
  onPendingChange: ((activityId: string, pending: boolean) => void) | undefined,
): ActivityFieldsDraft {
  const draft = useReseededDraft(values, activityId);
  const { title, description, dirty, setDirty, changed } = draft;
  const { restored } = draft;
  useEffect(() => {
    if (restored) onPendingChange?.(activityId, true);
    return () => onPendingChange?.(activityId, false);
  }, [activityId, restored, onPendingChange]);
  const unloadGuardDialog = useInlineEditUnloadGuard(dirty);

  const setDraftDirty = (next: boolean): void => {
    setDirty(next);
    onPendingChange?.(activityId, next);
  };

  return {
    title,
    description,
    dirty,
    stale: dirty && changed,
    ...draftEditing({ draft, values, setDraftDirty }),
    unloadGuardDialog,
  };
}
