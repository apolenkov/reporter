// Folder structure for eslint-plugin-project-structure: every folder that
// contains TypeScript sources is listed explicitly; files in each folder are wildcarded
// because naming is enforced by ls-lint. The separate folder limit (max 12 TS files per
// folder) is checked by scripts/gates/check-folder-file-limit.ts in the lint script.
interface FolderTree {
  readonly [name: string]: FolderTree;
}

const folderTree: FolderTree = {
  apps: {
    api: {
      scripts: {},
      src: {
        bootstrap: {
          "auto-carry-over": {},
          "lead-workspace-provisioner": {},
        },
        infrastructure: {
          bullmq: {
            "email-reminder": {},
            "pdf-export": {},
            "terminal-job-removal": {},
          },
          cache: {},
          config: {},
          email: {},
          filters: {},
          health: {},
          http: {},
          metrics: {},
          middleware: {},
          otel: {},
          prisma: {},
          throttler: {},
          trpc: {
            "reports-compiled-history-viewer": {},
            routers: {
              admin: {
                "reopen-requests": {},
              },
              "lead-form-retained-records": {},
              reports: {},
            },
            tests: {},
            trpc: {},
            "trpc-2": {},
          },
        },
        lib: {
          "dev-auth-fence": {},
          logger: {},
          prisma: {},
          "saml-env-keys": {},
        },
        modules: {
          activity: {},
          admin: {
            admin: {},
            "admin-2": {
              "stale-edits": {},
            },
            "admin-jobs": {},
            "admin-reopen-request-lifecycle": {},
            "admin-snapshot": {},
            "admin-snapshot-period-order": {},
            jobs: {},
            period: {},
            "reminder-policy-audit": {},
            "reopen-request": {},
            "test-seams": {},
            tests: {},
          },
          "ai-prompts": {
            application: {},
            infrastructure: {},
          },
          "ai-provider": {
            application: {
              "ai-provider": {},
            },
            domain: {},
            infrastructure: {
              "ai-provider": {},
            },
          },
          analytics: {
            analytics: {},
            "test-seams": {},
          },
          archive: {
            "published-snapshot-admin-restore": {},
          },
          auth: {
            fixtures: {
              saml: {},
            },
            saml: {},
            "session-renewal": {},
          },
          "carry-over": {
            "carry-over": {},
            "carry-over-2": {},
          },
          email: {},
          observability: {},
          organization: {},
          "pdf-export": {
            document: {},
            "pdf-export": {},
            "pdf-export-2": {},
          },
          period: {
            application: {
              "publish-side-effects": {},
              tests: {},
            },
            domain: {},
            infrastructure: {
              period: {},
              "report-lifecycle-check": {},
            },
            "test-seams": {},
            tests: {},
          },
          "product-feedback": {
            agentation: {},
            "agentation-reads": {},
            "product-feedback": {},
          },
          "project-activity": {
            "project-activity": {},
          },
          publication: {
            application: {},
            infrastructure: {},
          },
          reminders: {
            reminders: {},
            "reminders-2": {},
            "reminders-3": {},
            "reminders-editable-report": {},
            "reminders-queue-payload": {},
            tests: {},
          },
          "report-sections": {
            application: {
              "lead-form": {},
              "report-sections": {},
              "report-sections-2": {},
              tests: {},
            },
            domain: {
              "report-section-merge": {},
            },
            infrastructure: {
              "item-outcome": {},
              "item-outcome-source-freshness": {},
              "lead-form": {},
              "lead-form-open-work": {},
              "published-lineage-interleaving": {},
              "report-sections": {},
              "retained-incomplete-records": {},
              tests: {},
              "traffic-light-status": {},
            },
            "test-seams": {},
          },
          review: {
            application: {},
            domain: {},
            infrastructure: {
              "review-lead-discussion": {},
            },
          },
          search: {
            application: {
              "report-assistant": {},
              "report-assistant-2": {},
              "semantic-preparation": {},
            },
            domain: {
              "decision-classification": {},
              "period-source-selection": {},
            },
            infrastructure: {
              "openai-compatible": {},
              "report-search": {},
              "semantic-embedding": {},
            },
          },
          telemetry: {
            telemetry: {},
          },
          "weekly-report": {
            "weekly-report": {},
            "weekly-report-read-model": {},
          },
        },
        "test-utils": {
          "prisma-test-helper": {},
          "test-env": {},
        },
      },
    },
    web: {
      scripts: {},
      src: {
        app: {
          "(app)": {
            admin: {},
            feedback: {},
            head: {
              dashboard: {},
              report: {
                "[reportId]": {},
              },
            },
            "pdf-exports": {},
            reporter: {
              report: {
                "[reportId]": {
                  preview: {},
                },
              },
            },
            reports: {
              "[reportId]": {},
              latest: {},
              trends: {},
            },
          },
          api: {
            "client-logs": {},
            "revalidate-org": {},
          },
          auth: {
            error: {},
          },
          "login-page-roles": {},
          monitoring: {},
          "not-found-content": {},
          print: {
            "[reportId]": {
              "print-report-sections": {},
            },
          },
        },
        i18n: {
          dictionaries: {},
          messages: {
            en: {},
            ru: {},
          },
          tests: {},
        },
        features: {
          admin: {
            model: {
              "admin-types": {},
              "mutation-reasons": {},
              "timezone-options": {},
            },
            ui: {
              "activities-table": {},
              "admin-tabs-mobile-select": {
                "page-chrome": {},
              },
              "entity-dialog": {},
              groups: {},
              jobs: {},
              "jobs-tab": {},
              "jobs-table-row": {},
              "products-tab": {},
              reminders: {
                "reminders-tab": {},
              },
              setup: {},
              "stage-assignments": {},
              tests: {},
              "use-products-tab-state": {
                tests: {},
              },
              "user-row-actions": {},
              "users-tab": {},
            },
          },
          analytics: {
            model: {
              periods: {},
            },
            ui: {
              "analytics-omission-notes": {},
              trends: {},
            },
          },
          dashboard: {
            model: {},
            ui: {
              "dashboard-parts": {},
              "dashboard-source-slot": {},
              "reopen-requests-card": {},
              tests: {},
              "week-page": {},
            },
          },
          "keyboard-commands": {
            model: {},
            ui: {},
          },
          landing: {
            ui: {},
          },
          organization: {
            ui: {
              "ai-feature-prompts": {},
              "ai-provider-configuration-fields": {},
              "ai-provider-form-actions": {},
              "ai-provider-mutations": {},
              "ai-tab": { tests: {} },
            },
          },
          "pdf-export": {
            server: {
              gate: {},
              render: {},
            },
            ui: {
              "pdf-export-job": {},
            },
          },
          period: {
            model: {
              controls: {},
              "use-lead-form-fill-from": {},
            },
            ui: {
              "decision-edit-dialog-model": {
                snapshots: {},
              },
              dialogs: {},
              "fill-from-button": {},
              history: {},
              "lead-history-skeleton": {},
              navigation: {},
              "periods-action-icon-row": {},
              "periods-tab": {
                tests: {},
              },
              "report-history-toolbar": {},
              "settings-periods-fields-base": {},
              tests: {},
            },
          },
          "product-feedback": {
            model: {},
            ui: {
              "product-feedback-widget": {},
              tests: {},
            },
          },
          "report-pages": {
            ui: {
              head: {},
              lead: {
                bridges: {},
                chrome: {
                  lazy: {},
                  "lead-form-dialogs": {},
                  "lead-form-toolbar-layout": {},
                  "lead-report-header": {},
                  "overview-completion-focus": {},
                  visibility: {},
                },
                shell: {
                  "guided-weekly-flow": {},
                  "guided-weekly-state": {},
                  "lead-form-loaded-inputs": {},
                  "lead-form-unfinished-save": {
                    snapshots: {},
                  },
                  "lead-section-preview-auth": {},
                  "lead-status-overview": {},
                  "lead-status-overview-2": {},
                  "overview-active-record": {},
                  "overview-input-provider": {},
                  "overview-placement-confirmation": {},
                  "overview-record-state": {},
                  presentation: {},
                  "retained-record-copy-form": {},
                  tests: {},
                  "use-lead-form-data": {},
                  "use-open-work-register": {},
                  "use-overview-record-editor": {},
                  "use-overview-verdict-writes": {},
                },
                "week-page": {},
              },
              product: {
                "product-accordion": {},
              },
              "report-summary": {},
              "use-lead-report-assistant-controller": {},
              weekly: {
                tests: {},
                "weekly-report-actions": {},
                "weekly-report-content": {},
                "weekly-report-page": {},
                "weekly-report-page-view": {},
                "weekly-report-query-transition": {},
              },
            },
          },
          "report-sections": {
            model: {
              activity: {},
              alarms: {},
              autosave: {
                "conflict-retained-edits": {},
                "lead-form-draft-reconcile": {},
                "save-engine": {},
                "unsaved-edits": {},
                "use-lead-form-autosave": {},
              },
              "cross-author": {},
              "item-status": {},
              "lead-actions": {},
              "lead-form": {
                draft: {},
                "lead-form-write-port": {},
                "outcome-coordinator": {},
                "use-lead-form-draft-core": {},
                "use-lead-form-revoke": {},
              },
              "lead-form-2": {},
              "lead-submit-readiness": {},
              "next-week": {},
              priority: {},
              "stage-ownership": {},
              "status-overview-next-step": {},
              "status-risk": {},
              visibility: {},
              "week-changes": {},
              "weekly-report-groupers": {},
            },
            ui: {
              activity: {},
              "inline-focus": {},
              "item-card-status-icons": { tests: {} },
              "item-edit-dialog": {},
              "item-inline-editor": {},
              "item-status": {},
              "next-week": {},
              "overview-record-context": {},
              "overview-record-panel": {},
              "overview-week-grid": {},
              portfolio: {},
              records: {},
              stage: {},
              "status-overview": {},
              "status-overview-activity-draft": {},
              "status-overview-comments-view": {},
              "status-overview-inline-item-editor": {},
              "status-overview-inline-risk-form": {},
              "status-overview-item-metadata": {},
              "status-overview-outcome-audit": {},
              "status-overview-record-comments": {},
              "status-overview-status-input": {},
              "unsaved-edits": {},
              "week-changes": {},
              "use-item-reply-composer": {},
              "week-page": { tests: {} },
            },
          },
          review: {
            model: {},
            ui: {
              comments: {
                "reviewed-row": {},
              },
              "review-acknowledge-bar": {},
              "risk-edit-dialog": {},
              "section-verdict-control": {},
              tests: {},
            },
          },
          slides: {
            model: {
              "product-scope": {},
              "section-slide-model": {},
              "slide-grid-authors": {},
              "slide-record-attribution": {},
            },
            ui: {
              lazy: {},
              lead: {},
              "slide-article-grid": {},
              "slide-layout": {},
              "slide-row-marks": {},
              tests: {},
              "use-lead-slides-data": {},
            },
          },
          telemetry: {
            model: {
              vitals: {},
            },
            server: {},
            ui: {},
          },
          viewer: {
            ui: {
              tests: {},
            },
          },
        },
        shared: {
          hooks: {
            browser: {},
            dialogs: {},
            drafts: {},
            query: {},
          },
          lib: {
            activity: {},
            auth: {
              "session-continuity": {},
            },
            errors: {},
            format: {},
            keyboard: {},
            "leave-guard": {},
            navigation: {},
            query: {},
            runtime: {},
            status: {},
            telemetry: {},
            trpc: {},
          },
          model: {},
          server: {
            auth: {},
            organization: {},
            query: {},
            transport: {},
          },
          ui: {
            "auth-runtime": {},
            dialogs: {
              "use-pending-focus-park": {},
            },
            feedback: {
              "admin-states": {},
              "page-state": {},
              "stale-data": {},
            },
            forms: {
              form: {},
            },
            icons: {},
            layout: {},
            navigation: {
              "nav-links": {},
              tests: {},
            },
            "report-shell": {
              "report-breadcrumb": {},
              "segmented-toggle": {},
              tests: {},
            },
            "role-switcher": {},
            "row-actions": {},
            search: {},
            settings: {},
            style: {},
            tabs: {},
          },
        },
        styles: {},
        theme: {},
        "test-utils": {},
      },
    },
  },
  deploy: {
    helm: {
      weeklyreport: {
        files: {},
        observability: {
          grafana: {
            provisioning: {
              dashboards: {},
              datasources: {},
            },
          },
        },
        templates: {},
      },
    },
    images: {},
    "local-dev": {},
    "local-prod": {},
    postgres: {},
    shared: {},
    "tester-kit": {
      "keycloak-theme": {},
      load: {},
    },
  },
  e2e: {
    "lead-form": {
      "incomplete-record-drafts": {},
      overview: {},
      tests: {
        lifecycle: {},
        sections: {},
      },
    },
    "pdf-export": {},
    setup: {
      lane: {},
      "running-app-target": {},
    },
  },
  "eslint-config": {
    rules: {},
  },
  packages: {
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
  },
  prisma: {
    guards: {},
    migrations: {},
    models: {},
    operations: {},
    seeds: {
      advanced: {
        "seed-advanced": {},
        "seed-advanced-2": {},
      },
      demo: {},
      fixtures: {},
      minimal: {},
      profiles: {
        "seed-profile-validate": {},
      },
      simple: {
        "seed-simple": {},
        "seed-simple-2": {},
      },
      stress: {},
      support: {
        "seed-periods": {},
      },
    },
  },
  scripts: {
    tools: {
      browser: {},
      docker: {},
    },
    "full-run": {
      procedures: {},
    },
    gates: {
      environment: {},
      "push-checks": {},
      "test-run": {},
      operations: {
        "helm-chart": {},
        "tester-kit-dogfood": {},
        "tester-kit-start": {},
      },
    },
    "ui-crawl": {
      crawl: {},
      "full-probe": {},
      pairwise: {},
      report: {},
      states: {},
    },
  },
};

interface StructureRule {
  name: string;
  children: StructureRule[] | { name: string }[];
}

const escapeLiteral = (name: string): string => name.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Prisma names each migration folder by its time stamp.
const MIGRATION: StructureRule = { name: "[0-9]+_[a-z0-9_]+", children: [{ name: "*" }] };

const toNode = ([name, tree]: [string, FolderTree]): StructureRule => ({
  name: escapeLiteral(name),
  children: [
    { name: "*" },
    ...(name === "migrations" ? [MIGRATION] : []),
    ...Object.entries(tree).map(toNode),
  ],
});

/** They replace or precede the profile folders, so a folder that is not listed here is an error. */
export const layoutTrees = Object.entries(folderTree).map(toNode);
