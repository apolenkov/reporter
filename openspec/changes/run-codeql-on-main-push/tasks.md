## 1. Requirements

- [x] 1.1 Specification delta for `repository-quality`; ADR 0026 note.

## 2. Workflow

- [x] 2.1 `codeql.yml` starts on pushes to `main` and by hand; pull requests
      and schedules do not start it.

## 3. Descriptions

- [x] 3.1 README table rows (English and Russian), `SECURITY.md`, `docs/sdlc.md` and
      `docs/environment.md` describe the new start modes; ADR 0031 wording follows.

## 4. Acceptance

- [x] 4.1 `openspec validate run-codeql-on-main-push --strict` and the pull-request
      checks are green; the first push to `main` after the merge starts CodeQL.
