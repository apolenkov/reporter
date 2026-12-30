import {
  type ItemWorkflowStatus,
  itemWorkflowStatusSchema,
  MS_PER_MINUTE,
} from "@weeklyreport/shared";
import { z } from "zod";

import type { DecisionInput, RiskInput } from "../../../../../report-sections";

// The open editor, weekly notes and quick-entry fields have independent slots.
const DRAFT_KEY_PREFIX = "weeklyreport:lead-entry";
const DRAFT_TTL_MINUTES = 30;
const DRAFT_TTL_MS = DRAFT_TTL_MINUTES * MS_PER_MINUTE;

const unitFields = {
  unitId: z.uuid(),
  unitKind: z.enum(["product", "activity"]),
};

const scopeSchema = z.object({
  userId: z.uuid(),
  reportId: z.uuid(),
  sectionId: z.uuid(),
  noteId: z.uuid().optional(),
  buffer: z
    .object({
      ...unitFields,
      source: z.enum(["current", "next"]),
    })
    .optional(),
});
/** Only the same user, report, section and field may read a draft. */
export type EntryScope = Readonly<z.infer<typeof scopeSchema>>;

// Where the input belongs: a fresh entry (stableId null) or the row being edited.
const targetSchema = z
  .object({
    stableId: z.uuid().nullable(),
    ...unitFields,
  })
  .strict();

type Target = z.infer<typeof targetSchema>;
const buffer = z
  .object({
    kind: z.literal("buffer"),
    text: z.string().min(1),
    batch: z.array(z.uuid()).optional(),
    previousBatch: z.array(z.uuid()).optional(),
  })
  .strict();
const note = z
  .object({ kind: z.literal("note"), title: z.string(), description: z.string() })
  .strict();

// The note fields of report-sections' ItemInput, whose index exports the risk
// and decision inputs but not this one.
interface ItemFields {
  readonly priorityRank?: number | null | undefined;
  readonly statusChosen?: boolean | undefined;
  readonly details?: boolean | undefined;
  readonly text: string;
  readonly nextStepText: string;
  readonly stageNames: readonly string[];
  readonly status: ItemWorkflowStatus;
  readonly pausedReason: string;
}

// Exactly the compact form's input fields (ItemInput, RiskInput, DecisionInput).
export type EntryDraft =
  | z.infer<typeof buffer>
  | z.infer<typeof note>
  | (Target & ItemFields & { readonly kind: "item"; readonly week: "current" | "next" })
  | (Target & RiskInput & { readonly kind: "risk" })
  | (Target & DecisionInput & { readonly kind: "decision" });

const stageNamesSchema = z.array(z.string());

const entrySchema = z.discriminatedUnion("kind", [
  buffer,
  note,
  z
    .object({
      ...targetSchema.shape,
      kind: z.literal("item"),
      priorityRank: z.number().int().nullable().optional(),
      statusChosen: z.boolean().optional(),
      details: z.boolean().optional(),
      week: z.enum(["current", "next"]),
      text: z.string(),
      nextStepText: z.string(),
      status: itemWorkflowStatusSchema,
      pausedReason: z.string(),
      stageNames: stageNamesSchema,
    })
    .strict(),
  z
    .object({
      ...targetSchema.shape,
      kind: z.literal("risk"),
      text: z.string(),
      impact: z.string().nullable(),
      mitigation: z.string().nullable(),
      severity: z.enum(["at-risk", "blocked"]),
      stageNames: stageNamesSchema,
    })
    .strict(),
  z
    .object({
      ...targetSchema.shape,
      kind: z.literal("decision"),
      text: z.string(),
      impact: z.string().nullable(),
      deadline: z.string(),
      stageNames: stageNamesSchema,
    })
    .strict(),
]);

// The envelope carries only the bookkeeping the TTL check needs.
const envelopeSchema = z
  .object({
    version: z.literal(1),
    savedAt: z.number().int().nonnegative(),
    entry: entrySchema,
  })
  .strict();

function draftKey(scope: EntryScope): string | null {
  const parsed = scopeSchema.safeParse(scope);
  if (!parsed.success) return null;
  const { userId, reportId, sectionId, noteId, buffer } = parsed.data;
  const key = [DRAFT_KEY_PREFIX, userId, reportId, sectionId];
  if (buffer) key.push("buffer", buffer.unitKind, buffer.unitId, buffer.source);
  if (noteId) key.push(noteId);
  return key.join(":");
}

function dropKey(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // A denied removal still leaves the value failing every later read.
  }
}

/** False when storage denied the write or the draft is not pure input. */
export function saveEntryDraft(scope: EntryScope, entry: EntryDraft, now = Date.now()): boolean {
  const key = draftKey(scope);
  if (key === null || typeof window === "undefined") return false;
  const parsed = entrySchema.safeParse(entry);
  if (!parsed.success) return false;
  try {
    window.sessionStorage.setItem(
      key,
      JSON.stringify({ version: 1, savedAt: now, entry: parsed.data }),
    );
    return true;
  } catch {
    // A full or disabled storage must never interrupt typing.
    return false;
  }
}

// undefined: storage denied the read; null: nothing is stored under this key.
function storedDraft(key: string): string | null | undefined {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return undefined;
  }
}

export function readEntryDraft(scope: EntryScope, now = Date.now()): EntryDraft | null {
  const key = draftKey(scope);
  if (key === null || typeof window === "undefined") return null;
  const stored = storedDraft(key);
  // A denied read leaves the stored draft untouched for the next attempt,
  // so input typed while a save was still waiting is never lost here.
  if (stored === undefined || stored === null) return null;
  const parsed = envelopeSchema.safeParse(parseStored(stored));
  // Garbage, a foreign shape, an expired or a future-dated draft is worthless:
  // drop it so no later read can resurrect old input.
  if (!parsed.success || !isWithinTtl(parsed.data.savedAt, now)) {
    dropKey(key);
    return null;
  }
  return parsed.data.entry;
}

export function clearEntryDraft(scope: EntryScope): void {
  const key = draftKey(scope);
  if (key !== null) dropKey(key);
}

function isWithinTtl(savedAt: number, now: number): boolean {
  // A future savedAt is clock skew or tampering: it is never fresher than it looks.
  return savedAt <= now && now - savedAt <= DRAFT_TTL_MS;
}

function parseStored(stored: string): unknown {
  try {
    return JSON.parse(stored);
  } catch {
    return null;
  }
}
