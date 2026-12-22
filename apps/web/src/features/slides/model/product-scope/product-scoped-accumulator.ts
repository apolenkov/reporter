import type { ReportSectionReadModel, UnbackedMark } from "@weeklyreport/shared";
import {
  aggregateTrafficLight,
  productStatusIn,
  shortNameFromName,
  worstUnbackedMark,
} from "@weeklyreport/shared";

import type { AppLocale } from "../../../../i18n/config";
import {
  buildActivityHomeById,
  crossProductLabel,
  makeIdentityResolver,
  SHARED_PRODUCT_ID,
} from "../product-scoped-activity-home";
import type { SlideStageStatus } from "../section-slide-contracts";

type SectionItem = ReportSectionReadModel["items"][number];
type SectionRisk = ReportSectionReadModel["risks"][number];
type SectionDecision = ReportSectionReadModel["decisions"][number];
type SectionActivity = ReportSectionReadModel["activities"][number];
type OwnedStage = NonNullable<ReportSectionReadModel["projects"][number]["ownedStages"]>[number];
type ProductMap = ReadonlyMap<string, ProductAccumulator>;

export interface ProductAccumulator {
  readonly projectId: string;
  readonly projectName: string;
  // Each source section's own status and mark, folded to the worst.
  readonly trafficLight: SlideStageStatus;
  readonly unbackedMark: UnbackedMark | null;
  readonly ownedStages: ReadonlyMap<string, OwnedStage>;
  readonly items: readonly SectionItem[];
  readonly risks: readonly SectionRisk[];
  readonly decisions: readonly SectionDecision[];
  readonly activities: readonly SectionActivity[];
  readonly contributors: readonly string[];
  readonly contributorIds: ReadonlySet<string>;
  readonly sectionIds: ReadonlySet<string>;
  readonly sourceSections: readonly ReportSectionReadModel[];
  readonly anySubmitted: boolean;
  readonly allSubmitted: boolean;
  readonly latestSubmittedAt: Date | null;
}

function createAccumulator(projectId: string, projectName: string): ProductAccumulator {
  return {
    projectId,
    projectName,
    trafficLight: null,
    unbackedMark: null,
    ownedStages: new Map(),
    items: [],
    risks: [],
    decisions: [],
    activities: [],
    contributors: [],
    contributorIds: new Set(),
    sectionIds: new Set(),
    sourceSections: [],
    anySubmitted: false,
    allSubmitted: true,
    latestSubmittedAt: null,
  };
}

function registerContribution(
  accumulator: ProductAccumulator,
  section: ReportSectionReadModel,
): ProductAccumulator {
  if (accumulator.sectionIds.has(section.reportSectionId)) return accumulator;
  const submitted = section.status === "submitted";
  const addContributor = !accumulator.contributorIds.has(section.authorId);
  const latestSubmittedAt =
    submitted &&
    section.submittedAt &&
    (!accumulator.latestSubmittedAt || section.submittedAt > accumulator.latestSubmittedAt)
      ? section.submittedAt
      : accumulator.latestSubmittedAt;
  return {
    ...accumulator,
    contributors: addContributor
      ? [...accumulator.contributors, shortNameFromName(section.authorName)]
      : accumulator.contributors,
    contributorIds: addContributor
      ? new Set([...accumulator.contributorIds, section.authorId])
      : accumulator.contributorIds,
    sectionIds: new Set([...accumulator.sectionIds, section.reportSectionId]),
    sourceSections: [...accumulator.sourceSections, section],
    anySubmitted: accumulator.anySubmitted || submitted,
    allSubmitted: accumulator.allSubmitted && submitted,
    latestSubmittedAt,
  };
}

function updateProduct(
  products: ProductMap,
  projectId: string,
  projectName: string,
  update: (accumulator: ProductAccumulator) => ProductAccumulator,
): ProductMap {
  const current = products.get(projectId) ?? createAccumulator(projectId, projectName);
  return new Map([...products, [projectId, update(current)]]);
}

// Two authors of one stage show the worst of their marks and, in a published
// week, the worst of the statuses its readers saw.
function mergeStage(previous: OwnedStage, stage: OwnedStage): OwnedStage {
  const status = aggregateTrafficLight([previous.status, stage.status]);
  const frozen = [previous.frozenStatus, stage.frozenStatus].filter((value) => value !== undefined);
  return {
    ...previous,
    status,
    ...(frozen.length > 0 && { frozenStatus: aggregateTrafficLight(frozen) }),
  };
}

function mergeOwnedStages(
  existing: ReadonlyMap<string, OwnedStage>,
  stages: readonly OwnedStage[],
): ReadonlyMap<string, OwnedStage> {
  return stages.reduce<ReadonlyMap<string, OwnedStage>>((merged, stage) => {
    const previous = merged.get(stage.stageId);
    return new Map([...merged, [stage.stageId, previous ? mergeStage(previous, stage) : stage]]);
  }, existing);
}

function addProject(
  products: ProductMap,
  project: ReportSectionReadModel["projects"][number],
  section: ReportSectionReadModel,
): ProductMap {
  const own = productStatusIn(section, project);
  return updateProduct(products, project.projectId, project.projectName, (accumulator) =>
    registerContribution(
      {
        ...accumulator,
        trafficLight: aggregateTrafficLight([accumulator.trafficLight, own.status]),
        unbackedMark: worstUnbackedMark([accumulator.unbackedMark, own.unbackedMark]),
        ownedStages: mergeOwnedStages(accumulator.ownedStages, project.ownedStages),
      },
      section,
    ),
  );
}

type SectionRecord = SectionItem | SectionRisk | SectionDecision;

function appendRecord(
  products: ProductMap,
  identity: { readonly id: string; readonly name: string },
  section: ReportSectionReadModel,
  {
    field,
    row,
  }: {
    readonly field: "items" | "risks" | "decisions";
    readonly row: SectionRecord;
  },
): ProductMap {
  return updateProduct(products, identity.id, identity.name, (accumulator) =>
    registerContribution({ ...accumulator, [field]: [...accumulator[field], row] }, section),
  );
}

function accumulateActivities(
  products: ProductMap,
  input: {
    readonly section: ReportSectionReadModel;
    readonly activityHomeById: ReadonlyMap<string, string>;
    readonly ownedProducts: ReadonlyMap<string, string>;
    readonly sharedLabel: string;
  },
): ProductMap {
  const { section, activityHomeById, ownedProducts, sharedLabel } = input;
  return [...section.activities].reduce((result, activity) => {
    const home = activityHomeById.get(activity.activityId) ?? SHARED_PRODUCT_ID;
    return updateProduct(result, home, ownedProducts.get(home) ?? sharedLabel, (accumulator) =>
      registerContribution(
        {
          ...accumulator,
          activities: [...accumulator.activities, activity],
        },
        section,
      ),
    );
  }, products);
}

function addSection(
  products: ProductMap,
  section: ReportSectionReadModel,
  knownProducts: ReadonlyMap<string, string>,
  locale: AppLocale,
) {
  const sharedLabel = crossProductLabel(locale);
  const activityHomeById = buildActivityHomeById(section, new Set(knownProducts.keys()));
  const identityFor = makeIdentityResolver(knownProducts, activityHomeById, locale);
  const withProjects = section.projects.reduce(
    (result, project) => addProject(result, project, section),
    products,
  );
  const withItems = section.items.reduce(
    (result, item) =>
      appendRecord(result, identityFor(item.projectId, item.activityId), section, {
        field: "items",
        row: item,
      }),
    withProjects,
  );
  const withRisks = section.risks.reduce(
    (result, risk) =>
      appendRecord(result, identityFor(risk.projectId, risk.activityId), section, {
        field: "risks",
        row: risk,
      }),
    withItems,
  );
  const withActivities = accumulateActivities(withRisks, {
    section,
    activityHomeById,
    ownedProducts: knownProducts,
    sharedLabel,
  });
  return section.decisions.reduce(
    (result, decision) =>
      appendRecord(result, identityFor(decision.productId, decision.activityId), section, {
        field: "decisions",
        row: decision,
      }),
    withActivities,
  );
}

function buildProductCatalog(
  sections: readonly ReportSectionReadModel[],
): ReadonlyMap<string, string> {
  const owned = new Map(
    sections.flatMap((section) =>
      section.projects.map((project) => [project.projectId, project.projectName] as const),
    ),
  );
  return sections
    .flatMap((section) => section.referencedProjects)
    .reduce<ReadonlyMap<string, string>>(
      (catalog, project) =>
        catalog.has(project.projectId)
          ? catalog
          : new Map(catalog).set(project.projectId, project.projectName),
      owned,
    );
}

export function accumulateProductSections(
  sections: readonly ReportSectionReadModel[],
  locale: AppLocale = "en",
): ReadonlyMap<string, ProductAccumulator> {
  const knownProducts = buildProductCatalog(sections);
  return sections.reduce<ProductMap>(
    (products, section) => addSection(products, section, knownProducts, locale),
    new Map(),
  );
}
