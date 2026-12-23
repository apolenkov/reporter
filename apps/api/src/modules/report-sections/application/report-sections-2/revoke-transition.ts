import type { Prisma } from "@prisma/client";

interface RevokeTransition {
  readonly revokedBy: string;
  readonly scope: Prisma.ReportSectionWhereInput;
  readonly expectedVersion?: number;
}

// The submitted guard makes concurrent revoke/verdict transitions apply once.
// Keep version unchanged so the verdict stays current until the next edit/save.
export async function applyRevokeTransition(
  tx: Pick<Prisma.TransactionClient, "reportSection">,
  sectionId: string,
  { revokedBy, scope, expectedVersion }: RevokeTransition,
): Promise<number> {
  const result = await tx.reportSection.updateMany({
    where: {
      AND: [
        {
          id: sectionId,
          status: "submitted",
          report: {
            archived: false,
            periodStatus: { in: ["open", "reopened"] },
          },
          ...(expectedVersion === undefined ? {} : { version: expectedVersion }),
        },
        scope,
      ],
    },
    data: {
      status: "draft",
      revokedAt: new Date(),
      revokedBy,
      submittedAt: null,
    },
  });
  return result.count;
}
