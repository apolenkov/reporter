import type { PrismaClient } from "@prisma/client";

import {
  DEFAULT_REPORTING_GROUP_ID,
  FINANCE_GROUP_ID,
  LEAD_1,
  LEAD_DMITRY,
  LEAD_IGOR,
  LEAD_MARIA,
  LEAD_OLGA,
  LEAD_SERGEY,
  PROD_CLOUD,
  PROD_CRM,
  PROD_CRM_360,
  PROD_CRM_DATA,
  PROD_CRM_SALES,
  PROD_DEVOPS,
  PROD_HR,
  PROD_MOBILE,
  PROD_PAYMENTS,
} from "../seed-simple.ids.js";

// Project.groupId is the report grouping source of truth, so every product
// gets an explicit group that matches its lead's reporting group.
const PRODUCT_ROWS = [
  {
    id: PROD_CRM,
    name: "Маркетинговый портал",
    groupId: DEFAULT_REPORTING_GROUP_ID,
    leadId: LEAD_1,
  },
  {
    id: PROD_MOBILE,
    name: "Платформа интеграций",
    groupId: DEFAULT_REPORTING_GROUP_ID,
    leadId: LEAD_MARIA,
  },
  { id: PROD_CLOUD, name: "Внутренний BI", groupId: DEFAULT_REPORTING_GROUP_ID, leadId: LEAD_IGOR },
  {
    id: PROD_DEVOPS,
    name: "DevOps-инструменты",
    groupId: DEFAULT_REPORTING_GROUP_ID,
    leadId: LEAD_DMITRY,
  },
  { id: PROD_PAYMENTS, name: "Платёжный шлюз", groupId: FINANCE_GROUP_ID, leadId: LEAD_OLGA },
  { id: PROD_HR, name: "HR-система", groupId: FINANCE_GROUP_ID, leadId: LEAD_SERGEY },
  // Vasily's extra products give the product switcher multiple choices.
  {
    id: PROD_CRM_SALES,
    name: "Центр уведомлений",
    groupId: DEFAULT_REPORTING_GROUP_ID,
    leadId: LEAD_1,
  },
  {
    id: PROD_CRM_DATA,
    name: "Личный кабинет",
    groupId: DEFAULT_REPORTING_GROUP_ID,
    leadId: LEAD_1,
  },
  {
    id: PROD_CRM_360,
    name: "Каталог товаров",
    groupId: DEFAULT_REPORTING_GROUP_ID,
    leadId: LEAD_1,
  },
].map((product) => ({ ...product, archived: false }));

export async function seedProducts(prisma: PrismaClient): Promise<void> {
  console.log("[seed-simple] Creating products (RU names)...");
  await prisma.project.createMany({
    data: PRODUCT_ROWS.map(({ id, name, groupId, archived }) => ({ id, name, groupId, archived })),
  });
  // Leads live in their own link table now, keyed by the composite
  // (projectId, leadId) taken straight from each product row, so no row id
  // is minted.
  await prisma.projectLead.createMany({
    data: PRODUCT_ROWS.map(({ id, leadId }) => ({ projectId: id, leadId })),
    skipDuplicates: true,
  });
}
