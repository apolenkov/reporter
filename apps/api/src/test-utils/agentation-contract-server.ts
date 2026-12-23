import { randomUUID } from "node:crypto";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { resolve } from "node:path";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import type { PrismaClient } from "@prisma/client";
import {
  AUTH_COOKIE_NAME,
  DEFAULT_ORGANIZATION_IDENTITY,
  type UserSession,
} from "@weeklyreport/shared";
import cookieParser from "cookie-parser";
import express from "express";

import { PRODUCT_FEEDBACK_JSON_LIMIT } from "../infrastructure/http/ingress-limits";
import type { PrismaService } from "../infrastructure/prisma/prisma.service";
import { clearOrgCache } from "../infrastructure/trpc/trpc-2/trpc.session-hydration";
import { createNullLogger } from "../lib/logger/logger";
import { createAuthenticatedFeedbackHandler } from "../modules/product-feedback/agentation/product-feedback.handler";
import {
  createTestPrisma,
  disconnectTestPrisma,
  seedAppSettings,
} from "./prisma-test-helper/prisma-test-helper";
import { ProductFeedbackMemoryRepository } from "./prisma-test-helper/product-feedback.memory-repository";

const ORIGIN = "http://localhost:3000";

// Keeps the server's last stderr output so a failed connect explains itself.
// Always wraps: the server prints a startup banner, so a conditional wrap would
// depend on stdout/stderr ordering.
const STDERR_TAIL_BYTES = 4096;
const MCP_CONNECT_TIMEOUT_MS = 4000;

interface ContractActor {
  userId: string;
  role: UserSession["role"];
  name: string;
  email: string;
}

interface ContractRequestOptions {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

interface AgentationContractServer {
  actors: ContractActor[];
  prisma: PrismaClient;
  client: Client;
  request: (
    path: string,
    actor?: UserSession,
    options?: ContractRequestOptions,
  ) => Promise<Response>;
  close: () => Promise<void>;
}

interface ContractResources {
  client: Client;
  transport: StdioClientTransport;
  server: Server;
  prisma: PrismaClient;
  actors: readonly ContractActor[];
  organizationCreated: boolean;
}

export async function connectWithStderrTail(
  client: Client,
  transport: StdioClientTransport,
  timeout: number,
): Promise<void> {
  // Bytes, decoded once: decoding per chunk could split a multibyte character.
  let tail = Buffer.alloc(0);
  transport.stderr?.on("data", (chunk: Buffer) => {
    tail = Buffer.concat([tail, chunk]).subarray(-STDERR_TAIL_BYTES);
  });
  try {
    await client.connect(transport, { timeout });
  } catch (error) {
    throw new Error(
      `MCP client connect failed; server stderr tail:\n${tail.toString() || "(empty)"}`,
      { cause: error },
    );
  }
}

function createContractActors(): ContractActor[] {
  return ["lead", "lead", "admin"].map((role) => ({
    userId: randomUUID(),
    role: role as UserSession["role"],
    name: "Upstream contract",
    email: `${randomUUID()}@example.test`,
  }));
}

// Resolves true when the organization row did not exist and was created here.
function seedContractRecords(
  prisma: PrismaClient,
  actors: readonly ContractActor[],
): Promise<boolean> {
  return prisma.$transaction(async (db) => {
    const organizationExists =
      (await db.organization.findUnique({
        where: { id: "singleton" },
        select: { id: true },
      })) !== null;
    if (!organizationExists) {
      await db.organization.create({
        data: { id: "singleton", ...DEFAULT_ORGANIZATION_IDENTITY },
      });
    }
    await db.user.createMany({
      data: actors.map((actor) => ({
        id: actor.userId,
        samlId: actor.userId,
        role: actor.role,
        name: actor.name,
        email: actor.email,
        firstName: "Upstream",
        lastName: "Contract",
      })),
    });
    return !organizationExists;
  });
}

function createContractFeedbackHandler(
  prisma: PrismaClient,
  actors: readonly ContractActor[],
  key: string,
) {
  return createAuthenticatedFeedbackHandler({
    prisma: prisma as unknown as PrismaService,
    repository: new ProductFeedbackMemoryRepository(),
    verifySessionToken: (token) => {
      const actor = actors.find((candidate) => candidate.userId === token);
      if (!actor) throw new Error("Invalid contract-test session");
      return actor;
    },
    sessionRevocation: { isRevoked: () => Promise.resolve(false) },
    frontendOrigin: ORIGIN,
    logger: createNullLogger(),
    agentationEnabled: true,
    agentationApiKey: key,
  });
}

async function listenContractApp(
  handler: ReturnType<typeof createAuthenticatedFeedbackHandler>,
): Promise<Server> {
  const app = express();
  app.disable("x-powered-by");
  app.use(cookieParser());
  app.use(
    "/api/v1",
    handler.authenticate,
    express.json({ limit: PRODUCT_FEEDBACK_JSON_LIMIT }),
    handler.handle,
  );
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((done) => server.once("listening", done));
  return server;
}

function createContractMcpClient(baseUrl: string, key: string) {
  const client = new Client({
    name: "weeklyreport-upstream-contract",
    version: "1.0.0",
  });
  const transport = new StdioClientTransport({
    command: resolve(import.meta.dirname, "../../../../node_modules/.bin/agentation-mcp"),
    args: ["server", "--mcp-only", "--http-url", `${baseUrl}/agentation`],
    cwd: resolve(import.meta.dirname, "../../../.."),
    env: { AGENTATION_API_KEY: key },
    stderr: "pipe",
  });
  return { client, transport };
}

function serverCleanups(server: Server): (() => unknown)[] {
  return [
    () => {
      server.closeAllConnections();
    },
    () =>
      new Promise<void>((done, reject) => {
        server.close((error) => {
          if (error) reject(error);
          else done();
        });
      }),
  ];
}

function databaseCleanups(resources: ContractResources): (() => unknown)[] {
  const { prisma, actors, organizationCreated } = resources;
  return [
    () =>
      prisma.agentationSession.deleteMany({
        where: {
          authorUserId: { in: actors.map((actor) => actor.userId) },
        },
      }),
    () =>
      prisma.user.deleteMany({
        where: { id: { in: actors.map((actor) => actor.userId) } },
      }),
    () =>
      organizationCreated
        ? prisma.organization.deleteMany({ where: { id: "singleton" } })
        : undefined,
    () => {
      clearOrgCache();
    },
    () => disconnectTestPrisma(),
  ];
}

async function closeContractServer(
  resources: ContractResources,
  initialFailures: readonly unknown[] = [],
): Promise<void> {
  const failures = [...initialFailures];
  const attempt = async (action: () => unknown): Promise<boolean> => {
    try {
      await action();
      return true;
    } catch (error: unknown) {
      failures.push(error);
      return false;
    }
  };

  if (!(await attempt(() => resources.client.close()))) {
    await attempt(() => resources.transport.close());
  }
  for (const cleanup of [...serverCleanups(resources.server), ...databaseCleanups(resources)]) {
    await attempt(cleanup);
  }
  throwCollectedFailures(failures);
}

function throwCollectedFailures(failures: readonly unknown[]): void {
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) {
    throw new AggregateError(failures, "Agentation contract fixture startup or cleanup failed");
  }
}

async function connectOrClose(resources: ContractResources): Promise<void> {
  try {
    await connectWithStderrTail(resources.client, resources.transport, MCP_CONNECT_TIMEOUT_MS);
  } catch (error) {
    await closeContractServer(resources, [error]);
    throw error;
  }
}

function toContractRequestInit(
  actor: UserSession | undefined,
  options: ContractRequestOptions,
): RequestInit {
  const { method = "GET", body, headers, signal } = options;
  return {
    method,
    headers: {
      origin: ORIGIN,
      "content-type": "application/json",
      ...(actor ? { cookie: `${AUTH_COOKIE_NAME}=${actor.userId}` } : {}),
      ...headers,
    },
    ...(signal ? { signal } : {}),
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  };
}

export async function startAgentationContractServer(): Promise<AgentationContractServer> {
  const prisma = createTestPrisma();
  clearOrgCache();
  const actors = createContractActors();
  // A session needs the organization clock; an earlier test may have cleaned the settings row.
  await seedAppSettings(prisma);
  const organizationCreated = await seedContractRecords(prisma, actors);
  const key = randomUUID();
  const server = await listenContractApp(createContractFeedbackHandler(prisma, actors, key));
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
  const { client, transport } = createContractMcpClient(baseUrl, key);
  const resources = { client, transport, server, prisma, actors, organizationCreated };
  await connectOrClose(resources);

  return {
    actors,
    prisma,
    client,
    request: (path, actor, options = {}) =>
      fetch(`${baseUrl}${path}`, toContractRequestInit(actor, options)),
    close: () => closeContractServer(resources),
  };
}
