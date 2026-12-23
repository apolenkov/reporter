# ci-merge-gate Specification

## Purpose

Define the local verification and GitLab build/deploy gates for `main` and the acceptance evidence that
must be collected outside CI.

## Requirements

### Requirement: GitLab CI builds and deploys with local pre-push checks

The repository MUST NOT build container images in GitLab CI. Container images (`api`, `migrate`, `web`, `backup`) MUST be built locally using `pnpm images:build` and pushed to the image registry tagged with the commit SHA.
Pipelines MUST be limited to same-project merge requests and default-branch pushes,
without duplicate branch pipelines. GitLab CI MUST run only `deploy-production` (and `pages` when configured).
`deploy-production` MUST verify upfront that all 4 required images (`api`, `migrate`, `web`, `backup`) tagged with `$CI_COMMIT_SHA` exist in the container registry before executing any Helm mutation, and MUST fail closed if any image is absent.
Local pushes MUST run the static checks over the whole repository, a secret scan of the commits new since `origin/main`, the root tooling tests and the tests of the affected packages, and only when every pushed commit matches the checked HEAD (tags dereference to `^{commit}`; a SHA mismatch rejects even among several refs; deletion-only pushes skip checks). Directly edited packages MUST run related tests with `vitest run --changed origin/main` and every test of the package that opens files itself; dependent packages MUST keep complete tests. Without `origin/main` or a working comparison the full set MUST run with a printed reason. The pre-merge run on the workstation MUST run the full set (`pnpm check:full`): format, lint, typecheck, unit tests, build, specification validation, dependency audit and secret scanning.
`images:build` MAY run in pre-push hook only when explicitly enabled via `WR_IMAGES_ON_PUSH=1`.
Coverage, mutation and database integration/reset checks MUST remain available
as documented local commands, with the existing destructive target guards.

#### Scenario: A pipeline is created

- **WHEN** a same-project merge request or default-branch push creates a pipeline
- **THEN** it does not contain a `build-images` job
- **AND** it contains only manual deployment when configured with KUBECONFIG
- **AND** deployment verifies registry image existence for the pipeline commit SHA before mutating the cluster

#### Scenario: Local verification

- **WHEN** a candidate is prepared for push
- **THEN** the local checks execute and failures block delivery
- **AND** an agent or CI hook skip is not evidence that checks passed

### Requirement: Product-build evidence stays required outside CI

The complete workspace build (`pnpm build`), PDF export, browser acceptance, and
the read-back of a deployment on the cluster MUST remain required acceptance
evidence, collected outside GitLab CI and bound to the exact source SHA. The CI
image-build job produces images; it is not that evidence, and its absence or
success does not waive them.

#### Scenario: Acceptance without outside-CI build evidence

- **WHEN** a candidate is proposed for `main` acceptance
- **THEN** the required build, PDF, browser, and deployment evidence exists for the exact source SHA, or acceptance fails

### Requirement: Local checks are reproducible without GitLab

The repository MUST expose local check commands through package scripts and
Lefthook. A clean developer checkout with the documented toolchain MUST be able
to execute them without a GitLab runner. Expensive database checks MUST require
an explicitly configured, coordinated, guard-approved disposable target.

#### Scenario: A developer verifies a candidate

- **WHEN** the documented local checks are run
- **THEN** their exit status and exact source SHA are recorded independently of CI

### Requirement: Web typecheck covers maintained TypeScript entrypoints

The existing web TypeScript project MUST typecheck maintained first-party
TypeScript under `src` and `scripts` plus root web runtime, framework, build,
test configuration, setup, and test files. Framework-required root placement
MUST remain intact. The repository MUST NOT create a duplicate TypeScript
project solely to cover these files.

#### Scenario: web typecheck enumerates maintained root files

- **WHEN** the web TypeScript compiler lists its program files
- **THEN** the root Next.js, Vitest, instrumentation-client, Sentry options, setup, and test TypeScript files are present
- **AND** the server instrumentation hook under `src` is present

#### Scenario: framework configuration remains at the application root

- **WHEN** root web files are added to typecheck coverage
- **THEN** Next.js and Vitest configuration files remain in their framework-required locations
- **AND** the existing web typecheck command compiles them

### Requirement: Production output checks require runtime entrypoints

The production output gate MUST reject a missing or non-file runtime entrypoint. API mode MUST require the emitted API main module and the embedded shared and report-persistence package indexes. Shared mode MUST require the standalone shared package index. Combined mode MUST require both output sets. Merely existing or empty output directories MUST NOT establish a successful build check.

#### Scenario: API output is incomplete

- **WHEN** the API output directory exists but its main module or either embedded package index is missing
- **THEN** API and combined checks fail and identify missing entrypoints

#### Scenario: Shared output is empty

- **WHEN** the standalone shared output directory exists without its index module
- **THEN** shared and combined checks fail

#### Scenario: Selected output is complete

- **WHEN** the selected mode has every required regular entrypoint file and satisfies existing output policy checks
- **THEN** the production output gate succeeds

### Requirement: CI images are pinned by digest

Every image referenced by `.gitlab-ci.yml` MUST be a versioned `tag@sha256:` digest reference, held in sync with the runtime declarations by the runtime declaration gate.

#### Scenario: A CI image is inspected

- **WHEN** `.gitlab-ci.yml` job and service images are listed
- **THEN** every reference is immutable and reviewed by the external-image policy

### Requirement: Cluster deployment is manual and gated on a supplied kubeconfig

A deploy job MAY exist only as `when: manual` on the default branch, MUST be
defined only when a file-type `KUBECONFIG` variable is set, and MUST run in
one `resource_group`. It MUST
fail before any cluster mutation unless the values file, the namespace and the
Kubernetes context (`HELM_KUBE_CONTEXT`) are supplied by CI variables, and it MUST
pass the context and namespace to every Helm call. It MUST discover the release
`weeklyreport` in that context and namespace. Absence MUST be confirmed by Helm's
own release-not-found error from the release history (an empty release list is
not enough, because the list omits records in an unknown state and records Helm
cannot decode); only then is the release installed with
`helm install --wait=watcher`. A release whose history is readable and which is in
the `deployed` state is upgraded with `helm upgrade --wait=watcher` and without
`--install`. A history error (access, network, Helm), a successful history with no readable
revision, an inconsistent or unexpected answer, or any other release state MUST
stop the job without installing or upgrading. The job MUST NOT use `--atomic` or
`--rollback-on-failure`, MUST NOT uninstall or delete a release, and MUST NOT
create the namespace. The repository MUST NOT contain cluster credentials, and
MUST NOT assume Argo CD.

#### Scenario: No kubeconfig supplied

- **WHEN** `KUBECONFIG` is not set
- **THEN** the pipeline contains no deploy job

#### Scenario: Manual deploy

- **WHEN** an operator starts the deploy job on the default branch
- **THEN** it works in the explicitly configured Kubernetes context and namespace with the commit-SHA image tag, installs a first release or upgrades a deployed one as the scenarios below require, and never rolls back or uninstalls automatically

#### Scenario: Required target variable missing

- **WHEN** the deploy job starts without `HELM_KUBE_CONTEXT`, `HELM_NAMESPACE` or `HELM_VALUES_FILE`
- **THEN** it fails with a message naming the variable before any Helm call

#### Scenario: First install

- **WHEN** the release history fails with Helm's release-not-found error and neither release list shows `weeklyreport`
- **THEN** the job runs `helm install` with `--wait=watcher` and the commit-SHA image tag
- **AND** a failed install keeps the release, its resources and volume claims for diagnosis

#### Scenario: Upgrade of an existing release

- **WHEN** discovery shows `weeklyreport` in the `deployed` state
- **THEN** the job runs `helm upgrade --wait=watcher` without `--install` and without automatic rollback

#### Scenario: Discovery cannot be trusted

- **WHEN** the history lookup fails, answers inconsistently with the release list, shows a release that is not `deployed`, or succeeds without a readable revision
- **THEN** the job stops without installing or upgrading

#### Scenario: Only release-not-found proves absence

- **WHEN** the history lookup fails with anything other than Helm's release-not-found error, or succeeds without a revision
- **THEN** the job does not treat an empty release list as an absent release

### Requirement: Release image coordinates have one committed source

`deploy/images/release.env` MUST be the only source of the release image registry (`IMAGE_REGISTRY`) and build platform (`IMAGE_PLATFORM`). Environment variables, CI variables and CLI options MUST NOT override either value, and no literal fallback MAY supply one. `pnpm images:build` MUST read both values from that file and MUST refuse before any git, Docker or registry call when the file is missing or a value is empty. `pnpm images:build` MUST pass `--platform` set to `IMAGE_PLATFORM` for all four images and MUST confirm after each push that the registry index of the image lists that platform. `deploy-production` MUST read the registry from the same file, MUST verify the four manifests under that registry, and MUST pass the same value to Helm as `images.registry`. `deploy-production` MUST refuse before any registry request or Helm call when the file, the registry or the registry credentials are unset.

#### Scenario: Release file is missing or incomplete

- **WHEN** `deploy/images/release.env` is absent, or `IMAGE_REGISTRY` or `IMAGE_PLATFORM` is empty
- **THEN** `pnpm images:build` exits with a message naming the file before any git, Docker or registry call
- **AND** `deploy-production` exits before any curl or Helm call

#### Scenario: Check and release use one registry

- **WHEN** `deploy-production` runs with a `IMAGE_REGISTRY` variable that differs from the committed file
- **THEN** the manifest checks and `--set images.registry` both use the committed value
- **AND** no image is checked under one registry and installed from another

#### Scenario: Pushed image lacks the release platform

- **WHEN** a pushed image's registry index does not list `IMAGE_PLATFORM`
- **THEN** `pnpm images:build` fails naming the image and the missing platform

### Requirement: Release images build without a GitLab reference when nothing is pushed

`pnpm images:build --no-push` SHALL build the requested images from a clean
working tree without requiring the `gitlab/main` reference. A build that pushes
SHALL still require that HEAD is on the lineage of `gitlab/main` and that
Docker holds credentials for the registry.

#### Scenario: A GitHub checkout builds the images

- **WHEN** `pnpm images:build --no-push` runs in a clean checkout that has no `gitlab` remote
- **THEN** it builds every selected image with the release platform and build arguments
- **AND** it loads the images into the local Docker daemon without contacting the release registry

#### Scenario: A pushing build has no GitLab reference

- **WHEN** `pnpm images:build` runs without `--no-push` and `gitlab/main` does not exist
- **THEN** it refuses before any Docker call

### Requirement: Each check runs in one place

A push SHALL run the static checks, a secret scan of the new commits and the tests of what the change reaches. The
full run before a merge SHALL happen on the workstation: static checks, every test without a browser or a database, the
build, the changed integration tests and the browser scenarios of the changed screens. The run before a release SHALL
add the coverage thresholds, every integration and browser scenario, the PDF export, the release images and the speed
check. GitHub CI is a manual backup. A merge SHALL require the full run on the head commit, and a release SHALL require
the run before a release on its own commit.

#### Scenario: A branch changes a specification and one web file

- **WHEN** the branch is pushed
- **THEN** the static checks and the related web tests run
- **AND** the whole test suite and the build do not

#### Scenario: A wave is ready to merge

- **WHEN** the assembled commit is proposed for `main`
- **THEN** a recorded full run on the workstation exists for it

#### Scenario: A commit of main is ready for a release

- **WHEN** its images are about to be published or deployed
- **THEN** a recorded run before a release exists for that commit
