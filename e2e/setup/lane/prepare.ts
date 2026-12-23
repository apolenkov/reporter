import { spawnSync } from "node:child_process";
import path from "node:path";

import { isEntrypoint } from "../../../prisma/guards/entrypoint.js";
import { parseSeedProfile } from "../../../prisma/seeds/profiles/seed-profile-contract.js";
import { applyArchivedFillFixture } from "../archived-fill.js";
import { validateE2eRuntimeTarget } from "../running-app-target/runtime-target.js";
import { applyE2eFixtureOverlay } from "./overlay.js";
import { type E2eScenario, type E2eSeedProfile, parseE2eScenario } from "./reset.js";

const REPO_ROOT = path.resolve(import.meta.dirname, "../../..");
const RESET_SCRIPT = path.resolve(REPO_ROOT, "prisma/operations/reset-hard.ts");

function resetAndSeed(profile: E2eSeedProfile): void {
  const pnpmExecPath = process.env.npm_execpath;
  if (!pnpmExecPath) {
    throw new Error("E2E preparation must run through pnpm (npm_execpath is not set).");
  }
  // Ordinary children retain the parent's owned preparation process group.
  const reset = spawnSync(
    pnpmExecPath,
    ["exec", "node", "--import", "tsx", RESET_SCRIPT, profile],
    {
      cwd: REPO_ROOT,
      stdio: "inherit",
      shell: false,
      env: process.env,
    },
  );
  if (reset.error) throw reset.error;
  if (reset.status !== 0 || reset.signal !== null) {
    throw new Error(`E2E reset failed: ${reset.status ?? reset.signal ?? "unknown"}`);
  }
}

async function applyScenarioFixtures(
  profile: E2eSeedProfile,
  scenario: E2eScenario | undefined,
): Promise<void> {
  if (profile === "demo") {
    await applyE2eFixtureOverlay(scenario === "section-item-limit" ? scenario : undefined);
  }
  if (scenario === "archived-fill-only") await applyArchivedFillFixture();
}

async function prepare(): Promise<void> {
  const profile = parseSeedProfile(process.argv[2]);
  if (profile !== "demo" && profile !== "minimal") {
    throw new Error("E2E preparation supports only demo or minimal seeds");
  }
  const scenario = parseE2eScenario(profile, process.argv[3]);
  validateE2eRuntimeTarget(`e2e-prepare-${profile}`);
  resetAndSeed(profile);
  await applyScenarioFixtures(profile, scenario);
}

if (isEntrypoint(import.meta.url)) {
  void prepare().catch((error: unknown) => {
    console.error("E2E preparation failed:", error);
    process.exitCode = 1;
  });
}
