## 1. Requirements

- [x] 1.1 Specification deltas for `repository-quality` and `ci-merge-gate`, and ADR 0027.

## 2. Release image script

- [x] 2.1 Fail tests first: a `--no-push` build in a repository without `gitlab/main` reaches Docker with the release arguments; a pushing build without it refuses before any Docker call; a dirty tree is refused in both modes. Then limit the lineage check to a pushing build.

## 3. Workflow

- [x] 3.1 Add the `production-build` job and the pull request title check.
- [ ] 3.2 Run the workflow by hand on the branch and read the job results.

## 4. Descriptions

- [x] 4.1 README table and image text, CONTRIBUTING, `docs/gitlab-ci.md`, the quality-gates diagram and its PNG describe the five jobs.

## 5. Acceptance

- [ ] 5.1 Root gates, `openspec validate ci-production-build --strict`, CI on the final SHA including the new job, independent review of the diff.
