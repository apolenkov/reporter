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
  landingPath,
  parseShotScope,
  screensFor,
  sessionsFor,
  sessionShotCount,
  SHOT_THEMES,
  SHOT_WIDTHS,
  shotFile,
  shotsDirectory,
  shotUrl,
} from "./screen-catalog.js";

const KEBAB = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u;
const SESSIONS = new Set(["public", "lead", "head", "viewer", "admin"]);

test("the catalog keeps exactly 35 distinct screens", () => {
  assert.equal(APP_SCREENS.length, 35);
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

test("every role gets its empty-state screen with the guide it shows", () => {
  assert.deepEqual(EMPTY_SCREENS.map((screen) => screen.session).toSorted(), [
    "admin",
    "head",
    "lead",
    "viewer",
  ]);
  const expected = new Map([
    ["lead", "No open period"],
    ["head", "No open period"],
    ["admin", "First launch"],
    ["viewer", "No summary report yet"],
  ]);
  for (const screen of EMPTY_SCREENS) {
    const guide = "text" in screen.ready ? screen.ready.text : "";
    assert.equal(guide, expected.get(screen.session), `${screen.id} must name its guide`);
  }
});

test("widths and themes cover the required matrix", () => {
  assert.deepEqual([...SHOT_WIDTHS], [320, 390, 768, 1440]);
  assert.deepEqual([...SHOT_THEMES], ["light", "dark"]);
  assert.equal(expectedShotCount(APP_SCREENS), 35 * 4 * 2);
  assert.equal(expectedShotCount(EMPTY_SCREENS), 4 * 4 * 2);
});

test("one session counts its shots in both themes, so the run's totals meet", () => {
  for (const screens of [APP_SCREENS, EMPTY_SCREENS]) {
    const perSession = sessionsFor(screens).map((session) =>
      screens.filter((screen) => screen.session === session),
    );
    const captured = perSession.reduce((total, each) => total + sessionShotCount(each), 0);
    assert.equal(captured, expectedShotCount(screens));
  }
  assert.equal(
    sessionShotCount(APP_SCREENS.filter((screen) => screen.session === "viewer")),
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
