# Backups

Part of [Operations runbook](operations.md).

## Backups

The `backup` CronJob runs the image-baked `backup-loop.sh` with
`BACKUP_RUN_ONCE=true`. `backup.schedule` controls the cadence and
`backup.retentionDays` controls the local history window. Neither value alone
proves achieved RPO or RTO; those measurements come from a recorded restore
drill. The CronJob has `concurrencyPolicy: Forbid`, no Job retry, and a bounded
run time. A completed dump is published as `weeklyreport-<stamp>-<unique>.dump` only after
`pg_dump` succeeds; failures leave no restorable-looking partial file.

Every `backup-loop.sh` process, whether a scheduled Job, a manual Job or the
standalone loop, holds an exclusive lock on `/backups/.backup-writer.lock` for
its whole run. A second writer on the same directory does not wait: it logs
`another backup writer holds …` and exits with status 75 before reserving a
file, dumping or pruning. The kernel releases the lock when the holder and any `pg_dump` it started
exit, including a killed or timed-out run, so a stale lock needs no cleanup. Once a
run holds the lock, it removes any `weeklyreport-*.partial*` file left by an earlier
killed or crashed pass before it dumps. Never
delete the lock file. Commands run by hand in the pod or on the node do not take
this lock and must not write to the volume while a backup writer is active.

The backup image also contains `restore.sh`. It uses the release's image tag,
Secret, resource limits, and security context. No mutable host script is mounted.
The Job is pinned to the PostgreSQL node because both mount the ReadWriteOnce
`pgbackups` volume. PostgreSQL mounts that volume read-only for inspection.

Monitor the CronJob's last successful run and failed Jobs through the cluster
monitoring platform (for example, kube-state-metrics). The chart does not run
the standalone backup loop's staleness healthcheck. **The PVC is not off-cluster
protection.** Replication to an independent failure domain, encryption, retention,
and restore access remain operator-owned requirements.

### Manual and pre-deploy backup

Record the CronJob's current suspension state, suspend it, and wait for any
already-active backup Job to finish. Coordinate with other operators so they do
not create a concurrent manual Job, then choose a unique Job name.
`concurrencyPolicy: Forbid` governs the CronJob controller; it does not serialize
manually created Jobs. Suspension does not stop an already-running Job. If a
writer is still active, the manual Job fails with status 75 and the writer-lock
message; wait for the active writer and create a new Job instead of retrying it.

```sh
kubectl -n <ns> get cronjob/backup -o jsonpath='{.spec.suspend}'
kubectl -n <ns> patch cronjob/backup --type=merge -p '{"spec":{"suspend":true}}'
kubectl -n <ns> get jobs
# Continue only after every earlier backup Job has finished.
kubectl -n <ns> create job --from=cronjob/backup backup-<run-id>
kubectl -n <ns> wait --for=condition=complete job/backup-<run-id> --timeout=30m
kubectl -n <ns> logs job/backup-<run-id>
```

Inspect the archive through a separate Job copied from the installed backup
CronJob. The backup producer takes its UID and fsGroup from `postgres.runAsUser`
(999 by default), so PostgreSQL can read the mode-0600 dumps through its
read-only PVC mount. Dumps written before this alignment belong to UID 70. If
the storage class applies fsGroup, kubelet regroups them to 999 and they stay
readable; otherwise UID 999 cannot read them until retention prunes them. For
such a dump only, run the inspection or restore Job with `runAsUser: 70` and
`fsGroup: 70` and test `id -u` against 70 instead of 999; never change file
ownership or modes.

```sh
kubectl -n <ns> create job --from=cronjob/backup backup-inspect-<run-id> \
  --dry-run=client -o yaml > <protected-state-dir>/backup-inspect.yaml
```

Keep the inherited image, UID, fsGroup, Secret references, resource limits,
node affinity, and Job deadline. Make the `/backups` mount read-only and replace
only the backup container's command and arguments with:

```yaml
command:
  - /bin/sh
  - -ec
  - |
    id
    test "$(id -u)" = 999
    case "$1" in /backups/weeklyreport-*.dump) ;; *) exit 2 ;; esac
    test -x /backups
    test -f "$1"
    test -r "$1"
    stat -c 'mode=%a uid=%u gid=%g bytes=%s' "$1"
    pg_restore --version
    pg_restore --list "$1"
    sha256sum "$1"
  - archive-inspection
args:
  - /backups/<exact-successful-dump-file>
```

Choose the exact dump from the successful backup log, verify the context,
namespace, image, and PVC, then run the reviewed inspection Job:

```sh
kubectl -n <ns> apply -f <protected-state-dir>/backup-inspect.yaml
kubectl -n <ns> wait --for=condition=complete job/backup-inspect-<run-id> --timeout=<approved-inspection-timeout>
kubectl -n <ns> logs job/backup-inspect-<run-id>
kubectl -n <ns> get pods -l job-name=backup-inspect-<run-id> -o jsonpath='{range .items[*].status.containerStatuses[*]}{.imageID}{"\n"}{end}'
```

Record the actual UID and groups, image ID, exit status, size, and checksum.
Do not change ownership or permissions to make the inspection pass. Inspection
runs no backup loop, retention pruning, or restore; list/hash success proves
archive readability only.

Use the exact filename from the successful Job log. A timeout is not a success;
inspect Job status, events, and logs before proceeding. Before a schema release,
preserve the verified dump and checksum in protected recovery storage outside
CronJob retention. Its ordinary `weeklyreport-*.dump` remains subject to pruning.
A readable archive is necessary evidence, but does not prove a successful restore.
Restore the recorded CronJob suspension state after the backup finishes and its
archive is secured; if it was previously unsuspended, use
`kubectl -n <ns> patch cronjob/backup --type=merge -p '{"spec":{"suspend":false}}'`.
A failed manual run must be investigated, not silently reported as a backup.

### Restore drill

Practise on an explicitly authorized disposable target. Repository tests
exercise the archive, target, consent, and transaction guards, but they do
not constitute a current restore drill or prove schema and row-count parity.
The local-stand drill recorded in [Kubernetes delivery](kubernetes.md#backups-and-restore-drill)
does not authorize another target or establish production recovery.

A production restore is destructive and requires separate authorization for the
exact target and data-loss window. The standing local test-database permission
does not authorize it. The procedure remains **untested in production**.

1. Confirm the Kubernetes context, namespace, `postgres.db`, Secret reference,
   dump path and checksum, and release image. Record the current API, Web, and
   PgBouncer replica counts and CronJob suspension state. Arrange maintenance
   access at the Ingress so users cannot resume traffic during validation. Stop
   deployment automation and all other writers for the maintenance window.
2. Suspend scheduled backups and wait for every already-active backup Job to
   finish. Suspension does not stop running Jobs. Stop the application and
   pooler, then wait until their pods have terminated:

   ```sh
   kubectl -n <ns> patch cronjob/backup --type=merge -p '{"spec":{"suspend":true}}'
   kubectl -n <ns> get jobs
   kubectl -n <ns> scale deployment/api deployment/web deployment/pgbouncer --replicas=0
   kubectl -n <ns> wait --for=delete pod -l 'app.kubernetes.io/name=weeklyreport,app.kubernetes.io/component in (api,web,pgbouncer)' --timeout=2m
   ```

   Verify there are no remaining external database writers or open transactions.
   Do not start a restore after a failed wait or while a backup is still active.

3. Prepare a Job outside Git from the installed CronJob. This retains the exact
   image, Secret references, UID, resource limits, and PostgreSQL node affinity:

   ```sh
   kubectl -n <ns> create job --from=cronjob/backup restore-<run-id> \
     --dry-run=client -o yaml > <protected-state-dir>/restore.yaml
   ```

   Edit its single container's `command` and append the three guard variables to
   its existing `env` list; preserve the inherited `PG*` and
   `RESTORE_ENVIRONMENT=production` values:

   ```yaml
   command: ["/usr/local/bin/restore.sh", "/backups/<dump-file>"]
   # Append to the existing env list; substitute the exact postgres.db below.
   env:
     - { name: CONFIRM_RESTORE_TARGET, value: "production|postgres|5432|<db>" }
     - { name: RESTORE_CONSENT, value: "restore the target database" }
     - { name: ALLOW_PROD_DESTRUCTIVE, value: "yes" }
   ```

   Set the `/backups` volume mount to `readOnly: true`, review the Job deadline
   for the planned restore, and verify the manifest's namespace and target before
   applying. These tokens satisfy the script guard; they do not grant production
   authorization. Never weaken or remove the guard to make a run pass.

4. Run the reviewed Job and inspect its result:

   ```sh
   kubectl -n <ns> apply -f <protected-state-dir>/restore.yaml
   kubectl -n <ns> wait --for=condition=complete job/restore-<run-id> --timeout=<approved-timeout>
   kubectl -n <ns> logs job/restore-<run-id>
   ```

   `restore.sh` validates the archive and exact target before invoking
   `pg_restore --clean --if-exists --single-transaction`. A failed restore rolls
   back the transaction. Require both a completed Job and `[restore] complete`;
   on failure keep writers stopped and investigate.

5. Compare the restored schema and agreed control queries against the backup
   record before restarting writers. Confirm that the selected API image and
   migrations are compatible with that schema: the migrate initContainer runs
   again when the API starts. Restore PgBouncer, API, and Web to their recorded
   replica counts, wait for rollout readiness, then check `/health/ready` and the
   agreed role/report/PDF flows before reopening traffic. Restore the prior
   CronJob suspension state only after recovery succeeds.

Redis queues and `pdfdata` files are not in the PostgreSQL dump. Preserve them
and reconcile their state with the restored database; do not assume every queue
or PDF can be rebuilt automatically. Record missing or stale artifacts before
choosing an authorized repair.

A drill record must bind the repository SHA, dump checksum, source and target,
start and finish timestamps, schema comparison, agreed row-count or checksum
queries, and the final readiness result. Keep that read-back outside the
repository with the production release evidence; without it, measured RPO/RTO
and production recovery remain BLOCKED. Preserve Job logs and evidence before
removing completed manual Jobs and the temporary restore manifest.

## Coordinated DB and PDF pair backup and restore

The backup image also includes `backup-pair.sh` and `restore-pair.sh` to
capture and restore a matched PostgreSQL dump and `PDF_DIR` (`/app/data/pdfs`)
snapshot without changing the existing `backup-loop.sh` or `restore.sh`
entrypoints.

Before **either** operation, block traffic, drain active exports through
publication and cleanup, stop API replicas and workers, and suspend all other
database and PDF writers (including migrations). Verify that no writer is
running or can restart. Only then set `PAIR_WRITERS_STOPPED=yes` for this
invocation. This confirms an operator action. The backup lock alone cannot
stop application writes. Keep writers stopped until the command completes
and, for recovery, until the pair is verified.

Mount the existing dedicated PDF volume at `PDF_DIR` (read-write for restore)
with the API file owner's UID/GID. Keep bundles on a separate volume. Allow
space on the PVC for both the current and restored trees.

- `backup-pair.sh` acquires the same `.backup-writer.lock` (exit `75` if
  another writer holds it), removes abandoned `weeklyreport-pair-*.partial*`
  staging directories, refuses unfinished restores and links (including
  publication hardlinks) before the dump, writes `database.dump` (`pg_dump --format=custom`),
  `pdfs.tar.gz`, `manifest.env` (format version, SHA-256 digests, byte sizes,
  and regular-file count from the completed archive — never `PGPASSWORD`), and `manifest.sha256` with mode
  `0600`, atomically publishes the `0700` bundle directory, and prunes only
  published pair bundles older than `BACKUP_RETENTION_DAYS`.
- `restore-pair.sh` preserves all three `restore.sh` guards (canonical
  `CONFIRM_RESTORE_TARGET`, `RESTORE_CONSENT`, and `ALLOW_PROD_DESTRUCTIVE=yes`
  for `production`, exit `3`), validates `manifest.env`, `manifest.sha256`,
  archive hashes and sizes, safe tarball entries (no symlinks, hardlinks,
  special files, absolute paths, or `..` traversal), and `pg_restore --list`
  (exit `4`), stages PDF extraction on the target filesystem and verifies the
  file count. It moves the old contents into `PDF_DIR/.pdfs-restore/old`,
  then installs the new contents without moving the mountpoint. Only then
  does it invoke `restore.sh`. A failed install or database restore returns
  the old contents. These filesystem and database changes are not atomic
  together. After interruption or failed rollback, keep traffic and writers
  stopped, preserve `.pdfs-restore` and check the database transaction outcome
  against the bundle before reconciling the live tree with `old` and `new`.
  A leftover workspace blocks another run.
- **Off-cluster storage and encryption (for example `age`) remain
  operator-owned requirements**; same-cluster bundles are not off-cluster
  protection.
