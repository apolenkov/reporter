import type {
  AiPromptBundleRead,
  AiPromptContents,
  AiPromptFeatureRead,
} from "@weeklyreport/shared";
import { type Dispatch, type SetStateAction, useEffect, useRef, useState } from "react";

interface PromptSelection {
  readonly selectedId: string | null;
  readonly setSelectedId: (id: string | null) => void;
  readonly instructions: AiPromptContents | null;
  readonly setInstructions: Dispatch<SetStateAction<AiPromptContents | null>>;
  readonly dirty: boolean;
  readonly setDirty: (dirty: boolean) => void;
}

// A newer server revision reseeds the editor unless there are unsaved edits.
function usePromptSelection(feature: AiPromptFeatureRead): PromptSelection {
  const source = feature.control.latestRevision ?? feature.control.activeBundle;
  const [selectedId, setSelectedId] = useState<string | null>(source?.id ?? null);
  const [instructions, setInstructions] = useState<AiPromptContents | null>(
    source?.promptContents ?? null,
  );
  const [dirty, setDirty] = useState(false);
  const lastSeeded = useRef<AiPromptBundleRead | null>(source);
  useEffect(() => {
    if (source && !dirty && source !== lastSeeded.current) {
      lastSeeded.current = source;
      const retained = feature.control.history.find((bundle) => bundle.id === selectedId) ?? source;
      setSelectedId(retained.id);
      setInstructions(retained.promptContents);
    }
  }, [dirty, feature.control.history, selectedId, source]);
  return { selectedId, setSelectedId, instructions, setInstructions, dirty, setDirty };
}

const selectedBundle = (
  { control }: AiPromptFeatureRead,
  selectedId: string | null,
): AiPromptBundleRead | null =>
  control.history.find((bundle) => bundle.id === selectedId) ??
  control.latestRevision ??
  control.activeBundle;

const baseBundle = ({ control }: AiPromptFeatureRead): AiPromptBundleRead | null =>
  control.history.find(
    (bundle) =>
      bundle.servingStatus === "current" &&
      ["active", "validated", "superseded"].includes(bundle.lifecycle),
  ) ?? null;

export interface FeaturePromptState {
  readonly updateInstruction: (slot: keyof AiPromptContents, value: string) => void;
  readonly handleLifecycleSelection: (bundle: AiPromptBundleRead | null) => void;
  readonly hasChanges: boolean;
  readonly setDirty: (dirty: boolean) => void;
  readonly pendingSelection: AiPromptBundleRead | null;
  readonly setPendingSelection: (bundle: AiPromptBundleRead | null) => void;
  readonly selected: AiPromptBundleRead | null;
  readonly active: AiPromptBundleRead | null;
  readonly base: AiPromptBundleRead | null;
  readonly selectedInstructions: AiPromptContents | null;
  readonly selectVersionImmediately: (bundle: AiPromptBundleRead) => void;
  readonly selectVersion: (bundle: AiPromptBundleRead) => void;
}

// What the editor shows: the chosen revision, its text and whether it was edited.
function editedContent(feature: AiPromptFeatureRead, selection: PromptSelection) {
  const selected = selectedBundle(feature, selection.selectedId);
  const selectedInstructions = selection.instructions ?? selected?.promptContents ?? null;
  const hasChanges =
    selection.dirty &&
    selected !== null &&
    selectedInstructions !== null &&
    JSON.stringify(selectedInstructions) !== JSON.stringify(selected.promptContents);
  return { selected, selectedInstructions, hasChanges };
}

interface EditContext {
  readonly hasChanges: boolean;
  readonly selectedInstructions: AiPromptContents | null;
  readonly setPendingSelection: (bundle: AiPromptBundleRead | null) => void;
}

function selectionEdits(selection: PromptSelection, context: EditContext) {
  const { setSelectedId, setInstructions, setDirty } = selection;
  const { selectedInstructions } = context;
  const selectVersionImmediately = (bundle: AiPromptBundleRead) => {
    setDirty(false);
    setSelectedId(bundle.id);
    setInstructions(bundle.promptContents);
  };
  const selectVersion = (bundle: AiPromptBundleRead) => {
    if (context.hasChanges) context.setPendingSelection(bundle);
    else selectVersionImmediately(bundle);
  };
  const updateInstruction = (slot: keyof AiPromptContents, value: string) => {
    if (!selectedInstructions) return;
    setDirty(true);
    setInstructions((current) => ({ ...(current ?? selectedInstructions), [slot]: value }));
  };
  const handleLifecycleSelection = (bundle: AiPromptBundleRead | null) => {
    setSelectedId(bundle?.id ?? null);
    setInstructions(bundle?.promptContents ?? null);
  };
  return { updateInstruction, handleLifecycleSelection, selectVersionImmediately, selectVersion };
}

export function useFeaturePromptState(feature: AiPromptFeatureRead): FeaturePromptState {
  const selection = usePromptSelection(feature);
  const { setDirty } = selection;
  const [pendingSelection, setPendingSelection] = useState<AiPromptBundleRead | null>(null);
  const { selected, selectedInstructions, hasChanges } = editedContent(feature, selection);

  const context = { hasChanges, selectedInstructions, setPendingSelection };
  const edits = selectionEdits(selection, context);
  const pending = { pendingSelection, setPendingSelection };
  const bundles = { selected, active: feature.control.activeBundle, base: baseBundle(feature) };
  return { ...edits, ...pending, ...bundles, hasChanges, setDirty, selectedInstructions };
}
