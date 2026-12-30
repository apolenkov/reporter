import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { DEV_LOGIN_EMAIL_BY_ROLE, ROLE_HOME_PATH } from "@weeklyreport/shared";
import { test } from "vitest";

import { LEAD_FORM_FIXTURE } from "../setup/fixture-data.js";
import {
  APP_SCREENS,
  devLoginPath,
  EMPTY_SCREENS,
  expectedShotCount,
  isAxeViolation,
  landingPath,
  parseAxeMode,
  parseShotPart,
  parseShotScope,
  parseShotScreens,
  screensFor,
  sessionsFor,
  SHOT_THEMES,
  SHOT_WIDTHS,
  shotFile,
  shotsDirectory,
  shotUrl,
} from "./screen-catalog.js";

const KEBAB = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u;
const SESSIONS = new Set(["public", "lead", "head", "viewer", "admin"]);

test("the catalog keeps exactly 34 distinct screens", () => {
  assert.equal(APP_SCREENS.length, 34);
  const ids = APP_SCREENS.map((screen) => screen.id);
  assert.equal(new Set(ids).size, ids.length, "screen ids must be unique");
  const roles = APP_SCREENS.filter((screen) => screen.session !== "public");
  const addresses = roles.map((screen) => `${screen.session}:${screen.path}`);
  assert.equal(new Set(addresses).size, addresses.length, "a role must open a path once");
});

test("screen ids, sessions and paths are well formed", () => {
  for (const screen of [...APP_SCREENS, ...EMPTY_SCREENS]) {
    assert.match(screen.id, KEBAB, `id ${screen.id} must be kebab-case`);
    assert.ok(SESSIONS.has(screen.session), `unknown session ${screen.session}`);
    assert.ok(screen.path.startsWith("/"), `path ${screen.path} must be app-relative`);
    assert.ok(
      "fn" in screen.ready || "text" in screen.ready,
      `screen ${screen.id} needs a readiness rule`,
    );
  }
});

test("the four workflow routes select the right reports and roles", () => {
  const routes = parseShotScreens("lead-week,head-dashboard,viewer-report,admin-home", APP_SCREENS);
  const reshoot = parseShotPart(undefined, "1440,360");
  assert.deepEqual(reshoot.widths, [360, 1440]);
  assert.equal(expectedShotCount(routes, reshoot), 16);
  assert.deepEqual(
    routes.map(({ session, path }) => [session, path]),
    [
      ["lead", `/reporter/report/${LEAD_FORM_FIXTURE.reportId}`],
      ["head", "/head/dashboard"],
      ["viewer", `/reports/${LEAD_FORM_FIXTURE.previousReportId}`],
      ["admin", "/admin"],
    ],
  );
});

test("every role gets its empty-state screen with the guide it shows", () => {
  assert.deepEqual(EMPTY_SCREENS.map((screen) => screen.session).toSorted(), [
    "admin",
    "head",
    "lead",
    "viewer",
  ]);
  const expected = new Map([
    ["lead", "No report objects are assigned to you yet"],
    ["head", "No open week"],
    ["admin", "First launch"],
    ["viewer", "No summary report yet"],
  ]);
  for (const screen of EMPTY_SCREENS) {
    const guide = "text" in screen.ready ? screen.ready.text.en : "";
    assert.equal(guide, expected.get(screen.session), `${screen.id} must name its guide`);
  }
});

test("widths and themes cover the required matrix", () => {
  assert.deepEqual([...SHOT_WIDTHS], [320, 390, 768, 1440]);
  assert.deepEqual([...SHOT_THEMES], ["light", "dark"]);
  assert.equal(expectedShotCount(APP_SCREENS), 34 * 4 * 2);
  assert.equal(expectedShotCount(EMPTY_SCREENS), 4 * 4 * 2);
});

test("one session counts its shots in both themes, so the run's totals meet", () => {
  for (const screens of [APP_SCREENS, EMPTY_SCREENS]) {
    const perSession = sessionsFor(screens).map((session) =>
      screens.filter((screen) => screen.session === session),
    );
    const captured = perSession.reduce((total, each) => total + expectedShotCount(each), 0);
    assert.equal(captured, expectedShotCount(screens));
  }
  assert.equal(
    expectedShotCount(APP_SCREENS.filter((screen) => screen.session === "viewer")),
    5 * 4 * 2,
  );
});

test("a file name names the screen, the width and the theme", () => {
  const screen = APP_SCREENS.find((candidate) => candidate.id === "head-dashboard");
  assert.ok(screen);
  assert.equal(shotFile(screen, 390, "dark"), "head-dashboard-390-dark.png");
});

test("the scope selects the screen set and rejects anything else", () => {
  assert.equal(parseShotScope(undefined), "screens");
  assert.equal(parseShotScope("screens"), "screens");
  assert.equal(parseShotScope("empty"), "empty");
  assert.throws(() => parseShotScope("full"), /SHOT_SCOPE/u);
  assert.equal(screensFor("empty"), EMPTY_SCREENS);
  assert.equal(screensFor("screens"), APP_SCREENS);
});

test("a part takes listed themes and widths, and counts its own frames", () => {
  for (const unset of [undefined, ""]) {
    assert.deepEqual(parseShotPart(unset, unset), {
      themes: ["light", "dark"],
      widths: [320, 390, 768, 1440],
    });
  }
  const part = parseShotPart("dark", "1440,320");
  assert.deepEqual(part, { themes: ["dark"], widths: [320, 1440] });
  assert.equal(expectedShotCount(APP_SCREENS, part), 34 * 2);
  assert.equal(expectedShotCount(APP_SCREENS, parseShotPart("light", "390")), 34);
});

test("a part rejects unknown, repeated and blank values", () => {
  for (const theme of ["blue", "light,light", "light,", " dark"]) {
    assert.throws(() => parseShotPart(theme, undefined), /SHOT_THEME/u);
  }
  for (const widths of ["321", "360,360", "320,320", "320,", "320 390"]) {
    assert.throws(() => parseShotPart(undefined, widths), /SHOT_WIDTHS/u);
  }
});

test("a re-shoot takes listed screens in catalog order and rejects the rest", () => {
  assert.equal(parseShotScreens(undefined, APP_SCREENS), APP_SCREENS);
  assert.equal(parseShotScreens("", APP_SCREENS), APP_SCREENS);
  assert.deepEqual(
    parseShotScreens("head-dashboard,sign-in", APP_SCREENS).map((screen) => screen.id),
    ["sign-in", "head-dashboard"],
  );
  for (const raw of [
    "no-such",
    "sign-in,sign-in",
    "sign-in,",
    "sign-in, auth-error",
    "head-empty",
  ]) {
    assert.throws(() => parseShotScreens(raw, APP_SCREENS), /SHOT_SCREENS/u);
  }
});

test("axe is strict unless recording is asked for by name", () => {
  assert.equal(parseAxeMode(undefined), "strict");
  assert.equal(parseAxeMode(""), "strict");
  assert.equal(parseAxeMode("strict"), "strict");
  assert.equal(parseAxeMode("record"), "record");
  assert.throws(() => parseAxeMode("off"), /SHOT_AXE/u);
});

test("only a violation report may be recorded, never another failure", () => {
  const label = "sign-in at 320 light";
  assert.ok(isAxeViolation(new Error(`${label}: axe-core violations: []`), label));
  assert.ok(!isAxeViolation(new Error("agent-browser command failed: a11y"), label));
  assert.ok(!isAxeViolation("axe-core violations", label));
});

test("the Reporter's empty state is shot after the others", () => {
  assert.equal(sessionsFor(EMPTY_SCREENS).at(-1), "lead");
});

test("the output directory only accepts an absolute path", () => {
  const directory = join(tmpdir(), "weeklyreport-shots-test");
  assert.equal(shotsDirectory(directory), directory);
  assert.equal(shotsDirectory(`${directory}/`), directory);
  assert.throws(() => shotsDirectory(undefined), /SHOTS_DIR/u);
  assert.throws(() => shotsDirectory(""), /SHOTS_DIR/u);
  assert.throws(() => shotsDirectory("shots"), /absolute/u);
});

test("dev-login addresses carry the role and its roster email", () => {
  const path = devLoginPath("viewer");
  const url = new URL(shotUrl("http://127.0.0.1:3470", path));
  assert.equal(url.pathname, "/auth/dev-login");
  assert.equal(url.searchParams.get("role"), "viewer");
  assert.equal(url.searchParams.get("email"), DEV_LOGIN_EMAIL_BY_ROLE.viewer);
});

test("the viewer login waits for the report its status home redirects to", () => {
  const landed = `/reports/${LEAD_FORM_FIXTURE.reportId}`;
  assert.ok(
    landed.startsWith(landingPath("viewer")),
    "the wait must accept the final report address",
  );
  assert.ok(
    !landed.startsWith(`${ROLE_HOME_PATH.viewer}/`),
    "the final address is not under /reports/latest",
  );
  assert.equal(landingPath("lead"), `${ROLE_HOME_PATH.lead}/`);
});

test("sessions run once each, public included only when it has screens", () => {
  assert.deepEqual(sessionsFor(EMPTY_SCREENS).toSorted(), ["admin", "head", "lead", "viewer"]);
  assert.ok(sessionsFor(APP_SCREENS).includes("public"));
});
