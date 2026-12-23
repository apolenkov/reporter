import { Inject, Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";

import { PrismaService } from "../../infrastructure/prisma/prisma.service";
import type { ActionLogQuery, ActionLogRepository, ActionLogRow } from "./action-log.service";

// Name search is a convenience; the cap keeps the IN list bounded.
const MAX_SEARCHED_USERS = 50;

@Injectable()
export class ActionLogPrismaRepository implements ActionLogRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  readonly listActionLog = async (pagination: ActionLogQuery): Promise<ActionLogRow[]> => {
    const where = await actionLogWhere(this.prisma, pagination);
    return this.prisma.userActionLog.findMany({
      take: pagination.limit,
      skip: pagination.cursor ? 1 : 0,
      ...(pagination.cursor ? { cursor: { id: pagination.cursor } } : {}),
      ...(where ? { where } : {}),
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: {
        id: true,
        createdAt: true,
        userId: true,
        role: true,
        procedure: true,
        targetId: true,
        status: true,
        reason: true,
        ip: true,
        correlationId: true,
        durationMs: true,
      },
    });
  };
}

async function matchingUserIds(
  prisma: Pick<PrismaService, "user">,
  query: string,
): Promise<readonly string[]> {
  const users = await prisma.user.findMany({
    where: { name: { contains: query, mode: "insensitive" } },
    select: { id: true },
    take: MAX_SEARCHED_USERS,
  });
  return users.map((user) => user.id);
}

async function textSearchFilter(
  prisma: Pick<PrismaService, "user">,
  query: string,
  procedureCodes: readonly string[],
): Promise<Prisma.UserActionLogWhereInput> {
  const userIds = await matchingUserIds(prisma, query);
  return {
    OR: [
      { procedure: { contains: query, mode: "insensitive" } },
      { userId: { contains: query, mode: "insensitive" } },
      { correlationId: { contains: query, mode: "insensitive" } },
      ...(procedureCodes.length > 0 ? [{ procedure: { in: [...procedureCodes] } }] : []),
      ...(userIds.length > 0 ? [{ userId: { in: [...userIds] } }] : []),
    ],
  };
}

async function actionLogWhere(
  prisma: Pick<PrismaService, "user">,
  pagination: ActionLogQuery,
): Promise<Prisma.UserActionLogWhereInput | undefined> {
  const query = pagination.query?.trim();
  const filters: Prisma.UserActionLogWhereInput[] = [];
  if (pagination.failedOnly) filters.push({ status: "fail" });
  if (query) {
    filters.push(await textSearchFilter(prisma, query, pagination.procedureCodes ?? []));
  }
  if (filters.length === 0) return undefined;
  return filters.length === 1 ? filters[0] : { AND: filters };
}
