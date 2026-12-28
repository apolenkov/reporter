import assert from "node:assert/strict";
import test from "node:test";

import { DEV_LOGIN_EMAIL_BY_ROLE, ROLE_LABEL } from "@weeklyreport/shared";

import { loginAsHead, loginAsLead, openLeadReport } from "../access.js";
import { command, headSession, open, openAsNewVisitor, waitText } from "../browser.js";
import { registerE2eHooks } from "../fixtures.js";
import { continueToWriteStep, LEAD_FORM_FIXTURE, waitScope } from "../helpers.js";
import { auditScreen } from "./screen-quality.js";

registerE2eHooks();

const PAGE_READY =
  "Boolean(document.querySelector('[data-testid=nav-identity]')) && Boolean(document.querySelector('main')?.textContent.trim()) && !document.querySelector('main :is(.skeleton, .animate-pulse)')";

void test("the main screens pass axe, fit 320/768/1440 and keep distinct tab titles", async () => {
  const titles = new Map<string, string>();

  await open("/?stay=1");
  await waitScope({ role: "link", name: ROLE_LABEL.lead });
  await auditScreen({ label: "sign-in page", titles });

  await loginAsLead();
  await continueToWriteStep();
  await waitScope({ role: "article", name: `Activity ${LEAD_FORM_FIXTURE.activityName}` });
  await auditScreen({ label: "lead report overview", titles });

  await openLeadReport("slides");
  await auditScreen({ label: "lead report slides", titles });

  const head = headSession();
  await loginAsHead(head);
  await open(`/head/report/${LEAD_FORM_FIXTURE.reportId}`, head);
  await waitText("Publish", head);
  await auditScreen({ label: "head report", titles, session: head });

  await open("/reports", head);
  await command(["wait", 'input[name="search"]'], head);
  await auditScreen({ label: "report history", titles, session: head });

  await open("/head/dashboard", head);
  await command(["wait", "--fn", PAGE_READY], head);
  await auditScreen({ label: "head dashboard", titles, session: head });

  const adminEmail = encodeURIComponent(DEV_LOGIN_EMAIL_BY_ROLE.admin);
  await openAsNewVisitor(`/auth/dev-login?role=admin&email=${adminEmail}`);
  await openAsNewVisitor("/admin?tab=users");
  await command(["wait", "--fn", PAGE_READY]);
  await auditScreen({ label: "administration", titles });

  assert.ok(titles.size >= 6, `Expected six distinct route titles, saw ${titles.size}`);
});
