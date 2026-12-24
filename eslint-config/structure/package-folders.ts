import type { FolderTree } from "./folder-tree.ts";

/** The folders of `packages/`, a part of the list in `project-structure.config.ts`. */
export const packageFolders: FolderTree = {
  "migrator-runtime": {},
  "report-persistence": {
    src: {
      mappers: {},
      "report-sections": {},
    },
  },
  shared: {
    src: {
      admin: {},
      auth: {},
      name: {},
      object: {},
      organization: {},
      period: {},
      schemas: {
        admin: {
          "report-admin": {},
        },
        analytics: {},
        auth: {},
        dev: {},
        facade: {},
        feedback: {},
        history: {},
        observability: {},
        organization: {},
        period: {},
        primitives: {},
        "project-activity": {},
        report: {
          report: {},
        },
        "report-assistant-search-plan": {},
        "report-sections": {
          "record-omission-disclosure": {},
          "status-overview": {},
        },
        review: {},
        search: {},
        stages: {},
        status: {},
        telemetry: {},
      },
      status: {},
      telemetry: {},
      trpc: {
        middleware: {},
      },
    },
  },
  ui: {
    src: {
      components: {
        ui: {
          data: {},
          forms: {},
          sheet: {},
        },
      },
      lib: {},
      styles: {},
    },
  },
};
