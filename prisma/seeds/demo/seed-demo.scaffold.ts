// Scaffold phase: reporting group, organization, users, stages and products.

import { type PrismaClient, Role } from "@prisma/client";

import { DEFAULT_REPORTING_GROUP } from "../../../packages/shared/src/organization/default-reporting-group.js";
import { ORGANIZATION_SINGLETON_ID } from "../../../packages/shared/src/schemas/organization/organization.js";
import {
  ADMIN_USER_ID,
  DEFAULT_REPORTING_GROUP_ID,
  HEAD_USER_ID,
  SEED_STAGES,
  SEED_USERS,
  VIEWER_USER_ID,
} from "../support/seed-constants.js";
import { HEAD_NAME } from "./seed-demo.constants.js";
import { makeGroupProductId, makeViewerAccessId } from "./seed-demo.ids.js";
import type { DemoLead, SeedDataset } from "./seed-demo.types.js";
const ORGANIZATION_SHORT_NAME = "Demo";
const ORGANIZATION_FULL_NAME = "Example Software Department";

const STATIC_USER_ROWS = [
  {
    id: HEAD_USER_ID,
    email: "head@weeklyreport.local",
    name: HEAD_NAME,
    lastName: "Кедров",
    firstName: "Антон",
    middleName: "Сергеевич",
    position: "Руководитель отдела",
    role: Role.head,
    samlId: "head-1",
    reportingGroupId: DEFAULT_REPORTING_GROUP_ID,
  },
  {
    id: VIEWER_USER_ID,
    email: "viewer@weeklyreport.local",
    name: "Вязова Дарья Игоревна",
    lastName: "Вязова",
    firstName: "Дарья",
    middleName: "Игоревна",
    position: "Директор по развитию",
    role: Role.viewer,
    samlId: "viewer-1",
    reportingGroupId: null,
  },
  {
    id: ADMIN_USER_ID,
    email: "admin@weeklyreport.local",
    name: "Берёзов Михаил Владимирович",
    lastName: "Берёзов",
    firstName: "Михаил",
    middleName: "Владимирович",
    position: "Системный администратор",
    role: Role.admin,
    samlId: "admin-1",
    reportingGroupId: DEFAULT_REPORTING_GROUP_ID,
  },
];

function leadUserRow(lead: DemoLead) {
  const seedUser = SEED_USERS.find((u) => u.email === lead.email);
  if (!seedUser) {
    throw new Error(`Demo seed: lead ${lead.email} is not in user catalogue`);
  }
  return {
    id: lead.id,
    email: lead.email,
    name: seedUser.name,
    lastName: seedUser.lastName,
    firstName: seedUser.firstName,
    middleName: seedUser.middleName,
    position: seedUser.position,
    role: Role.lead,
    samlId: lead.samlId,
    reportingGroupId: DEFAULT_REPORTING_GROUP_ID,
  };
}

async function seedGroupAndOrganization(prisma: PrismaClient): Promise<void> {
  // headUserId is set AFTER users exist (FK headUserId → User).
  await prisma.reportingGroup.create({
    data: {
      id: DEFAULT_REPORTING_GROUP_ID,
      name: DEFAULT_REPORTING_GROUP.name,
      description: "Default reporting group for WeeklyReport demo users",
    },
  });
  await prisma.organization.upsert({
    where: { id: ORGANIZATION_SINGLETON_ID },
    update: {
      shortName: ORGANIZATION_SHORT_NAME,
      fullName: ORGANIZATION_FULL_NAME,
    },
    create: {
      id: ORGANIZATION_SINGLETON_ID,
      shortName: ORGANIZATION_SHORT_NAME,
      fullName: ORGANIZATION_FULL_NAME,
    },
  });
  await prisma.appSettings.upsert({
    where: { id: "singleton" },
    update: {},
    create: { id: "singleton" },
  });
}

async function seedUsers(prisma: PrismaClient, leads: readonly DemoLead[]): Promise<void> {
  await prisma.user.createMany({
    data: [...STATIC_USER_ROWS, ...leads.map(leadUserRow)],
  });
  // Now that users exist, backfill the group leader + grant viewer access.
  await prisma.reportingGroup.update({
    where: { id: DEFAULT_REPORTING_GROUP_ID },
    data: { headUserId: HEAD_USER_ID },
  });
  await prisma.viewerGroupAccess.create({
    data: {
      id: makeViewerAccessId(0),
      viewerUserId: VIEWER_USER_ID,
      groupId: DEFAULT_REPORTING_GROUP_ID,
    },
  });
}

async function seedStagesAndProducts(prisma: PrismaClient, dataset: SeedDataset): Promise<void> {
  await prisma.stage.createMany({
    data: SEED_STAGES.map((s) => ({
      id: s.id,
      name: s.name,
      sortOrder: s.sortOrder,
    })),
  });
  await prisma.project.createMany({
    data: dataset.products.map((p) => ({
      id: p.id,
      name: p.name,
      leadId: p.leadId,
      archived: false,
    })),
  });
  await prisma.groupProduct.createMany({
    // Explicit deterministic id (not the schema's @default(uuid())) so the
    // "fixed constants, no run-time randomness in IDs" rule holds here too.
    // The index is the product's position in the dataset, so identity is a
    // pure function of dataset order.
    data: dataset.products.map((p, productIdx) => ({
      id: makeGroupProductId(productIdx),
      groupId: DEFAULT_REPORTING_GROUP_ID,
      productId: p.id,
    })),
    skipDuplicates: true,
  });
}

export async function seedScaffold(prisma: PrismaClient, dataset: SeedDataset): Promise<void> {
  await seedGroupAndOrganization(prisma);
  await seedUsers(prisma, dataset.leads);
  await seedStagesAndProducts(prisma, dataset);
}
