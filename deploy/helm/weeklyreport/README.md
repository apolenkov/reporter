# WeeklyReport Helm chart

Helm chart for the production stack on Kubernetes. Install, upgrade, rollback,
secrets, and recovery are documented in [`docs/kubernetes.md`](../../../docs/kubernetes.md).
Names are fixed (`api`, `web`, `gotenberg`, `postgres`, `pgbouncer`, `redis`, `edge`) because the web
image bakes `http://api:3001`, so install **one release per namespace**.

## Immutable release images

Existing values with only `images.registry` and `images.tag` still behave the same.
Set optional `images.digests.api`, `images.digests.web`, and `images.digests.migrate`
to the corresponding published `sha256:` digest (64 lowercase hexadecimal digits).
A specified digest renders `<registry>/<image>@<digest>`, never `:<tag>@<digest>`.
Omit a digest to use that image's tag; an empty or malformed digest is rejected.
The tag remains required for unpinned images (including backup) and release telemetry.

The API's migration init container uses a separate `migrate` image, not the API image.
Pin its own digest from the same release to make the migration reproducible as well.
Do not copy the API digest into the migration field.

Prepare a release-specific values file with the full API/Web pair and matching
migration image. For example, the following are **synthetic, not pullable image
digests**; use actual published digests for a real release.

```yaml
images:
  registry: registry.example.com/group/weeklyreport
  tag: release-2
  digests:
    api: sha256:1111111111111111111111111111111111111111111111111111111111111111
    web: sha256:2222222222222222222222222222222222222222222222222222222222222222
    migrate: sha256:3333333333333333333333333333333333333333333333333333333333333333
```

Save that tuple as `release-2.yaml`. Keep the previous complete tuple in
`release-1.yaml`, with its own tag and three published digests, for example:

```yaml
images:
  registry: registry.example.com/group/weeklyreport
  tag: release-1
  digests:
    api: sha256:4444444444444444444444444444444444444444444444444444444444444444
    web: sha256:5555555555555555555555555555555555555555555555555555555555555555
    migrate: sha256:6666666666666666666666666666666666666666666666666666666666666666
```

Preview either version with the operator's complete values file. From the
chart directory, for example:

```sh
# Preview the upgrade.
helm template weeklyreport . -f operator-values.yaml -f release-2.yaml
# Preview returning to the previous image pair and matching migration image.
helm template weeklyreport . -f operator-values.yaml -f release-1.yaml
```

Use the corresponding values files for the actual upgrade (see the Kubernetes
guide above), without mixing the tuples or reusing stale release overrides.
Roll back application images only after verifying that the current database
schema is compatible with the previous API and migration images; restoring
an old image does not undo a database migration. If incompatible, use the
documented database recovery procedure.

## Edge (Caddy)

`files/Caddyfile` (in this chart directory) is the single production edge policy,
loaded into the chart's ConfigMap and mounted by its `edge` Deployment. The chart edge serves plain HTTP
(`http://:8080`) behind the cluster Ingress, which owns TLS, and resolves the client address
through `CADDY_TRUSTED_PROXIES`. `/metrics` stays internal. CSP violation reports go to
`CADDY_CSP_REPORT_URI`, an external operator-owned collector; the repository does not implement one.

## Routes

```
/api/web-vitals*, /api/client-logs*                       ->  api:3001
/trpc/*, /auth/*, /health/*, /admin/queues/*, /pdfs/*     ->  api:3001
/metrics, /metrics/*                                      ->  404 at the public edge
/  (everything else)                                     ->  web:3000
```

An operator-owned metrics collector can scrape `api:3001/metrics` inside the cluster.
