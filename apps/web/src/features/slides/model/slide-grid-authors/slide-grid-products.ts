import type { ReportSectionReadModel, UnbackedMark } from "@weeklyreport/shared";
import { activityStatusIn, hasVisibleText } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import { activityDisplayTitle } from "../../../../shared/lib/activity/activity-display";
import {
  type CellBuckets,
  columnsRowCount,
  emptyBuckets,
  finalizeColumns,
} from "./slide-grid-cells";
import type { GridColumns, SlideTrafficStatus } from "./slide-grid-rows";

export interface GridSubsection {
  // Product-level records and one activity use the same four columns.
  readonly kind: "product-level" | "project";
  readonly id: string;
  readonly name: string;
  // Weekly Activity description; empty descriptions do not render a row.
  readonly note: string | null;
  // Activity status; product-level subsections carry none.
  readonly status: SlideTrafficStatus;
  readonly columns: GridColumns;
}

export interface GridProductCard {
  readonly id: string;
  readonly name: string;
  readonly status: SlideTrafficStatus;
  readonly unbackedMark: UnbackedMark | null;
  // True when the product has neither updates nor a derived status this period.
  readonly noData: boolean;
  readonly subsections: readonly GridSubsection[];
}

interface BuildProductSubsectionsInput {
  readonly section: ReportSectionReadModel;
  readonly productLevel: ReadonlyMap<string, CellBuckets>;
  readonly activityCells: ReadonlyMap<string, CellBuckets>;
  readonly activityHomeById: ReadonlyMap<string, string>;
  readonly authorOrder: ReadonlyMap<string, number>;
  readonly sharedCardId: string;
  readonly locale?: AppLocale;
}

interface HomedSubsection {
  readonly home: string;
  readonly subsection: GridSubsection;
}

type ActivityMeta = ReportSectionReadModel["activities"][number];

function buildActivityEntries(
  input: BuildProductSubsectionsInput,
  activityMeta: ReadonlyMap<string, ActivityMeta>,
  fallbackActivityName: string,
): readonly HomedSubsection[] {
  const { section, activityCells, activityHomeById, authorOrder, sharedCardId } = input;
  const recordOnlyActivityIds = [...activityCells.keys()].filter(
    (activityId) => !activityMeta.has(activityId),
  );
  return [...section.activities.map((activity) => activity.activityId), ...recordOnlyActivityIds]
    .map((activityId) => {
      const meta = activityMeta.get(activityId);
      return {
        home: activityHomeById.get(activityId) ?? sharedCardId,
        subsection: {
          kind: "project" as const,
          id: activityId,
          name: meta ? activityDisplayTitle(meta) : fallbackActivityName,
          note: meta?.note ?? null,
          status: meta ? activityStatusIn(meta) : null,
          columns: finalizeColumns(activityCells.get(activityId) ?? emptyBuckets(), authorOrder),
        },
      };
    })
    .sort((a, b) => a.subsection.name.localeCompare(b.subsection.name));
}

function weeklyNote(project: ReportSectionReadModel["projects"][number]): string {
  if (project.stageSet.length > 0 || project.ownedStages.length > 0) return "";
  return typeof project.note === "string" && hasVisibleText(project.note)
    ? project.note.trim()
    : "";
}

function appendNote(notes: Map<string, string>, projectId: string, text: string) {
  if (text === "") return;
  const prev = notes.get(projectId);
  notes.set(projectId, prev ? `${prev} · ${text}` : text);
}

function weeklyNotes(section: ReportSectionReadModel) {
  const notes = new Map<string, string>();
  for (const project of section.projects) {
    appendNote(notes, project.projectId, weeklyNote(project));
  }
  return notes;
}

function buildProductLevelEntries(
  { section, productLevel, authorOrder }: BuildProductSubsectionsInput,
  name: string,
): readonly HomedSubsection[] {
  const notes = weeklyNotes(section);
  const rows = new Map(productLevel);
  for (const id of notes.keys()) {
    if (!rows.has(id)) rows.set(id, emptyBuckets());
  }
  return [...rows].map(([productId, cells]) => ({
    home: productId,
    subsection: {
      kind: "product-level" as const,
      id: `${productId}-product-level`,
      name,
      note: notes.get(productId) ?? null,
      status: null,
      columns: finalizeColumns(cells, authorOrder),
    },
  }));
}

// Status-only activities still render as empty labeled rows (not a separate pill
// lane). Snapshot-drift activity ids missing from section.activities still get
// a generically titled subsection.
export function buildProductSubsections(
  input: BuildProductSubsectionsInput,
): ReadonlyMap<string, readonly GridSubsection[]> {
  const { section, locale = "en" } = input;
  const t = createTranslatorFor(locale, "siteSlides");
  const activityMeta = new Map(
    section.activities.map((activity) => [activity.activityId, activity]),
  );

  // Product-level first, then activities: card order follows insertion order.
  return [
    ...buildProductLevelEntries(input, t("subsection.productLevel")),
    ...buildActivityEntries(input, activityMeta, t("subsection.activityFallback")),
  ].reduce<ReadonlyMap<string, readonly GridSubsection[]>>(
    (acc, { home, subsection }) => new Map(acc).set(home, [...(acc.get(home) ?? []), subsection]),
    new Map<string, readonly GridSubsection[]>(),
  );
}

interface DeriveProductCardsInput {
  readonly realProducts: ReportSectionReadModel["projects"];
  readonly subsectionsByProduct: ReadonlyMap<string, readonly GridSubsection[]>;
  readonly productStatuses: ReadonlyMap<string, SlideTrafficStatus>;
  readonly productMarks?: ReadonlyMap<string, UnbackedMark | null> | undefined;
  readonly sharedCardId: string;
  readonly sharedCardName: string;
}

function hasSubsectionSignal(subsections: readonly GridSubsection[]): boolean {
  return subsections.some(
    (s) =>
      (s.kind === "product-level" && s.note !== null) ||
      (s.kind === "project" && s.status !== null),
  );
}

// A card with zero rows and no status-only project subsection collapses away;
// the pseudo Shared card follows the real products.
export function deriveProductCards(input: DeriveProductCardsInput): readonly GridProductCard[] {
  const { realProducts, subsectionsByProduct, productStatuses, sharedCardId, sharedCardName } =
    input;
  const toCard = (id: string, name: string): GridProductCard => {
    const subsections = subsectionsByProduct.get(id) ?? [];
    const status = productStatuses.get(id) ?? null;
    const rowCount = subsections.reduce((sum, sub) => sum + columnsRowCount(sub.columns), 0);
    return {
      id,
      name,
      status,
      unbackedMark: input.productMarks?.get(id) ?? null,
      // A product, activity status or weekly note is a current-period signal even without updates.
      noData: status === null && rowCount === 0 && !hasSubsectionSignal(subsections),
      subsections,
    };
  };
  const realCards = realProducts.map((p) =>
    toCard(
      p.projectId,
      activityDisplayTitle({ activityName: p.projectName, titleOverride: p.titleOverride }),
    ),
  );
  const sharedCard = toCard(sharedCardId, sharedCardName);
  return sharedCard.noData ? realCards : [...realCards, sharedCard];
}
