import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type ReportSection, TrafficLightStatus } from "@prisma/client";
import pg from "pg";

import {
  LEAD_1,
  LEAD_MOBILE_PM,
  REPORT_ACTIVE,
} from "../../../prisma/seeds/simple/seed-simple.ids.js";
import { finalizePublishedSnapshots } from "../../../prisma/seeds/support/published-snapshot.js";
import { LEAD_FORM_FIXTURE, OPEN_WORK_FIXTURE } from "../fixture-data.js";
import { validateE2eRuntimeTarget } from "../running-app-target/runtime-target.js";
import {
  ACTIVITY_ID,
  buildOpenWorkItemData,
  createCancelledEvent,
  createCompletedEvent,
  fillSectionItemLimit,
  type OutcomeAttribution,
} from "./overlay-items.js";
import {
  addExplicitNextCommitment,
  addPrivacySentinels,
  addSingleStageProduct,
} from "./overlay-product.js";

const OVERLAY_SCRIPT_NAME = "e2e-fixture-overlay";

async function upsertActivityStatus(prisma: PrismaClient, sectionId: string): Promise<void> {
  await prisma.activityStatus.upsert({
    where: {
      reportSectionId_activityId: {
        reportSectionId: sectionId,
        activityId: ACTIVITY_ID,
      },
    },
    create: {
      reportSectionId: sectionId,
      activityId: ACTIVITY_ID,
      status: TrafficLightStatus.green,
    },
    update: { status: TrafficLightStatus.green },
  });
}

function findSection(prisma: PrismaClient, reportId: string, authorId: string) {
  return prisma.reportSection.findUniqueOrThrow({
    where: { reportId_authorId: { reportId, authorId } },
  });
}

async function loadOverlaySections(prisma: PrismaClient) {
  return Promise.all([
    findSection(prisma, REPORT_ACTIVE, LEAD_1),
    findSection(prisma, REPORT_ACTIVE, LEAD_MOBILE_PM),
    findSection(prisma, OPEN_WORK_FIXTURE.archiveReportId, LEAD_1),
  ]);
}

function archivedAttribution({ submittedAt }: ReportSection): OutcomeAttribution {
  if (submittedAt === null) {
    throw new Error("E2E overlay: archived section submittedAt is required");
  }
  return { occurredAt: submittedAt.toISOString(), actorName: LEAD_FORM_FIXTURE.leadName };
}

async function addArchivedOpenWork(
  prisma: PrismaClient,
  section: ReportSection,
  attribution: OutcomeAttribution,
): Promise<void> {
  await upsertActivityStatus(prisma, section.id);
  await prisma.item.createMany({
    data: buildOpenWorkItemData(section.id),
  });
  await createCancelledEvent(prisma, section, attribution);
  await createCompletedEvent(prisma, section, attribution);
}

export async function applyE2eFixtureOverlay(scenario?: "section-item-limit"): Promise<void> {
  const target = validateE2eRuntimeTarget(OVERLAY_SCRIPT_NAME);
  const pool = new pg.Pool({ connectionString: target.e2eDatabaseUrl });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

  try {
    const [ownSection, foreignSection, archiveSection] = await loadOverlaySections(prisma);
    const attribution = archivedAttribution(archiveSection);

    await addExplicitNextCommitment(prisma, ownSection);
    await addPrivacySentinels(prisma, ownSection, foreignSection);
    await addSingleStageProduct(prisma, ownSection);
    await addArchivedOpenWork(prisma, archiveSection, attribution);

    await finalizePublishedSnapshots(prisma);
    if (scenario === "section-item-limit") {
      await fillSectionItemLimit(prisma, ownSection);
    }
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}
