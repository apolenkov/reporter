import type { EnvConfig } from "../config/env.schema";
import { buildRedisConnectionOptions } from "../config/redis-connection";

function getBullMQConnectionOptions(env: EnvConfig) {
  return {
    ...buildRedisConnectionOptions(env),
    maxRetriesPerRequest: null,
  };
}

export function getBullMQOptions(env: EnvConfig): {
  connection: { maxRetriesPerRequest: null; db: number; host: string; port: number };
} {
  return {
    connection: getBullMQConnectionOptions(env),
  };
}
