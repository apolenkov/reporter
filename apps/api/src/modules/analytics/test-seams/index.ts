// Test-only seam for the Prisma adapter and cache port used when publication
// integration tests compose analytics dependencies.
export { AnalyticsPrismaRepository } from "../analytics.prisma-repository.js";
export type { AnalyticsCachePort } from "../analytics/analytics.service.js";
