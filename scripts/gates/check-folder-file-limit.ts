import { readdirSync } from "node:fs";
import { join, relative } from "node:path";

// Structure rule from TASK-1389: a folder keeps at most 12 direct TypeScript
// source files. The folder tree itself is described by project-structure.config.ts;
// this small gate covers the per-folder limit that the plugin cannot express.
const MAX_FILES = 12;
const SOURCE_FILE = /\.(?:ts|tsx|mts)$/u;
const IGNORED_DIRECTORIES = new Set([
  "node_modules",
  "dist",
  "coverage",
  "output",
  "ci-reports",
  "storage",
  "templates",
]);
const violations: string[] = [];

function ignoredDirectory(name: string): boolean {
  return name.startsWith(".") || IGNORED_DIRECTORIES.has(name);
}

function visit(directory: string): void {
  const entries = readdirSync(directory, { withFileTypes: true });
  const sources = entries.filter((entry) => entry.isFile() && SOURCE_FILE.test(entry.name));
  if (sources.length > MAX_FILES) {
    const displayed = relative(".", directory) || ".";
    violations.push(`${displayed}: ${sources.length} TS files (max ${MAX_FILES})`);
  }
  for (const entry of entries) {
    if (!(!entry.isDirectory() || ignoredDirectory(entry.name))) {
      visit(join(directory, entry.name));
    }
  }
}

visit(".");

if (violations.length > 0) {
  console.error(`Folder file limit exceeded:\n${violations.join("\n")}`);
  process.exitCode = 1;
}
