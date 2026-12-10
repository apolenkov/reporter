import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, expect, test, vi } from "vitest";

const fallbackDatabaseUrl = "postgresql://ci:ci@localhost:5432/weeklyreport_ci";
const originalDatabaseUrl = process.env.DATABASE_URL;
const temporaryDirectories: string[] = [];

function projectWithEnvironmentFile(databaseUrl?: string): string {
  const directory = mkdtempSync(join(tmpdir(), "prisma-vitest-config-"));
  temporaryDirectories.push(directory);
  if (databaseUrl !== undefined) {
    writeFileSync(join(directory, ".env"), `DATABASE_URL=${databaseUrl}\n`);
  }
  return directory;
}

async function loadTestDatabaseUrl(
  projectDirectory: string,
): Promise<string | undefined> {
  vi.resetModules();
  vi.spyOn(process, "cwd").mockReturnValue(projectDirectory);
  const module = await import("../../../vitest.prisma.config.ts");
  const config = module.default as {
    readonly test?: { readonly env?: Readonly<Record<string, string>> };
  };
  return config.test?.env?.DATABASE_URL;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.resetModules();
  if (originalDatabaseUrl === undefined) delete process.env.DATABASE_URL;
  else process.env.DATABASE_URL = originalDatabaseUrl;
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("prefers the project env file to the CI fallback", async () => {
  const fromFile = "postgresql://env-file.example:5432/weeklyreport_env";
  delete process.env.DATABASE_URL;

  await expect(
    loadTestDatabaseUrl(projectWithEnvironmentFile(fromFile)),
  ).resolves.toBe(fromFile);
});

test("keeps an exported DATABASE_URL ahead of the project env file", async () => {
  const exported = "postgresql://exported.example:5432/weeklyreport_exported";
  process.env.DATABASE_URL = exported;

  await expect(
    loadTestDatabaseUrl(
      projectWithEnvironmentFile(
        "postgresql://env-file.example:5432/weeklyreport_other",
      ),
    ),
  ).resolves.toBe(exported);
});

test("uses the CI fallback when neither source sets DATABASE_URL", async () => {
  delete process.env.DATABASE_URL;

  await expect(loadTestDatabaseUrl(projectWithEnvironmentFile())).resolves.toBe(
    fallbackDatabaseUrl,
  );
});
