import type { EnvConfig } from "../config/env.schema";

export const CONNECTION: Pick<
  EnvConfig,
  "REDIS_DB" | "REDIS_HOST" | "REDIS_PORT"
> = {
  REDIS_DB: 15,
  REDIS_HOST: "localhost",
  REDIS_PORT: 6379,
};
