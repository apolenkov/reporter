import { type ReactNode, useEffect, useState } from "react";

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

function useReseededDraft(values: StatusOverviewActivityFieldsValue) {
  const [title, setTitle] = useState(values.titleOverride ?? "");
  const [description, setDescription] = useState(values.description ?? "");
  const [dirty, setDirty] = useState(false);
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
  const text = { title, setTitle, description, setDescription };
  return { ...text, dirty, setDirty, changed, authoritativeValues };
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
  const draft = useReseededDraft(values);
  const { title, description, dirty, setDirty, changed } = draft;
  const unloadGuardDialog = useInlineEditUnloadGuard(dirty);
  useEffect(() => () => onPendingChange?.(activityId, false), [activityId, onPendingChange]);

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
