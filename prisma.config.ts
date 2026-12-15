import "dotenv/config";

import { defineConfig, env } from "prisma/config";

interface Env {
  DATABASE_URL: string;
}

export default defineConfig({
  schema: "prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "pnpm --dir apps/api exec tsx ../../prisma/seeds/profiles/seed-profile-validate/seed-profile.ts full",
  },
  datasource: {
    url: env<Env>("DATABASE_URL"),
  },
});
