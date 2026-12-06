## ADDED Requirements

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
