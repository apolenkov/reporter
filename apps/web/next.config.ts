import { resolve } from "node:path";

import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

import { webBuildEnv } from "./scripts/web-build";
import { assertWebEnv, webEnv } from "./src/shared/lib/runtime/web-env";
import { requireApiUrl } from "./src/shared/server/transport/api-url";

// Runs during `next build`, where the real NEXT_PUBLIC_* values are still in
// process.env before inlining — a malformed value fails the build loud here.
assertWebEnv();

const API_URL = requireApiUrl();

// Docker development keeps its build output separate from native Next.js.
// An empty value means "not configured", the same as an unset one.
const configuredDistDir = process.env.NEXT_DIST_DIR;
const distDir =
  configuredDistDir === undefined || configuredDistDir === "" ? ".next" : configuredDistDir;

const privateTraceDirectories =
  "{.git,.worktrees,.claude,.codegraph,.kilo,.superpowers,.opencode,.playwright-cli,.playwright-mcp,.devin,.devin-artifacts,.pi,.agents,.codex,.planning,.remember,.sisyphus,.idea,.tmp,.results,.turbo,.pnpm-store,.logs}";

const nextConfig: NextConfig = {
  // The stock widget accepts a user-set webhook. Constrain fetch and SSE in the demo.
  ...(process.env.NODE_ENV === "development" && process.env.WR_FEEDBACK_DEMO === "true"
    ? {
        headers: () =>
          Promise.resolve([
            {
              source: "/:path*",
              headers: [
                {
                  key: "Content-Security-Policy",
                  value: "connect-src http://127.0.0.1:3000 ws://127.0.0.1:3000",
                },
              ],
            },
          ]),
      }
    : {}),
  env: webBuildEnv(resolve(__dirname, "../.."), webEnv.appVersion()),
  reactStrictMode: true,
  devIndicators: false,
  // The repository owns its agent guidance; `next dev` must not create local copies.
  agentRules: false,
  output: "standalone",
  // Next 16.3.7 (webpack) traces `server/proxy.js` into next-server, then
  // renames it to `middleware.js` before the standalone copy, so a clean Linux
  // build fails with ENOENT on copyfile. The renamed file is traced separately.
  // The glob must follow NEXT_DIST_DIR — a fixed `.next` path leaves the
  // Docker-dev build unexcluded and the copy fails on the custom dir instead.
  outputFileTracingExcludes: {
    // Global traces and route traces use repository-relative and web-relative paths.
    "**": [
      `**/${privateTraceDirectories}/**`,
      `../../${privateTraceDirectories}/**`,
      "apps/web/coverage/**",
      "../../apps/web/coverage/**",
      "**/.env{,.*}",
      "../../.env{,.*}",
      `**/${distDir}/{cache,dev,standalone}/**`,
      `${distDir}/{cache,dev,standalone}/**`,
    ],
    "next-server": [`**/${distDir}/server/proxy.js`, `**/${distDir}/server/proxy.js.nft.json`],
  },
  reactCompiler: true,
  transpilePackages: ["@weeklyreport/ui"],
  experimental: {
    useTypeScriptCli: false,
    // Upgrade reminders make `next dev` write apps/web/AGENTS.md; see `agentRules` above.
    agentUpgrade: false,
    optimizePackageImports: ["lucide-react"],
  },
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  distDir,
  // shared uses NodeNext `.js` specifiers that point at `.ts` sources.
  webpack: (config: { resolve: { extensionAlias?: Record<string, string[]> } }) => ({
    ...config,
    resolve: {
      ...config.resolve,
      extensionAlias: { ...config.resolve.extensionAlias, ".js": [".ts", ".tsx", ".js"] },
    },
  }),
  turbopack: {
    root: resolve(__dirname, "../.."),
  },
  rewrites: () =>
    Promise.resolve([
      { source: "/trpc/:path*", destination: `${API_URL}/trpc/:path*` },
      { source: "/auth/:path*", destination: `${API_URL}/auth/:path*` },
      { source: "/health/:path*", destination: `${API_URL}/health/:path*` },
      { source: "/api/:path*", destination: `${API_URL}/api/:path*` },
      // Authenticated PDF artifact download — served by the API's authorized
      // /pdfs handler (the ambient session cookie rides the same-origin GET).
      { source: "/pdfs/:path*", destination: `${API_URL}/pdfs/:path*` },
    ]),
};

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

// Wrap with Sentry so the SDK's build-time instrumentation (client config
// detection and server hooks) is applied. Source-map upload stays disabled;
// `silent` outside CI keeps the dev build quiet.
export default withSentryConfig(withNextIntl(nextConfig), {
  silent: !process.env.CI,
  sourcemaps: { upload: false, injectDebugIds: false },
});
