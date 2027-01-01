#!/bin/sh
# Stays shell: runs inside the postgres alpine backup image, which has no Node.
# Takes one coordinated backup bundle containing a pg_dump custom-format archive,
# a gzip tarball of the PDF output directory, and SHA-256 manifests.
#
# Every policy variable is required with no silent default.
set -u
umask 077

: "${PGHOST:?PGHOST is required}"
: "${PGUSER:?PGUSER is required}"
: "${PGPASSWORD:?PGPASSWORD is required}"
: "${PGDATABASE:?PGDATABASE is required}"
: "${PDF_DIR:?PDF_DIR is required}"
: "${BACKUP_DIR:?BACKUP_DIR is required}"
: "${BACKUP_RETENTION_DAYS:?BACKUP_RETENTION_DAYS is required}"

positive_integer() {
  case "$1" in
    '' | *[!0-9]*) return 1 ;;
    *[1-9]*)
      [ "${#1}" -le 9 ] || return 1
      return 0
      ;;
    *) return 1 ;;
  esac
}

canonical_decimal() {
  while [ "${1#0}" != "$1" ]; do
    set -- "${1#0}"
  done
  printf '%s\n' "$1"
}

if [ -n "${PGPORT:-}" ]; then
  case "$PGPORT" in
    *[!0-9]*)
      echo "PGPORT must be an integer between 1 and 65535" >&2
      exit 1
      ;;
  esac
  if [ "$PGPORT" -lt 1 ] || [ "$PGPORT" -gt 65535 ]; then
    echo "PGPORT must be an integer between 1 and 65535" >&2
    exit 1
  fi
  export PGPORT
fi

if ! positive_integer "$BACKUP_RETENTION_DAYS"; then
  echo "BACKUP_RETENTION_DAYS must be a positive integer with at most 9 digits" >&2
  exit 1
fi
backup_retention_days="$(canonical_decimal "$BACKUP_RETENTION_DAYS")"

if [ ! -d "$PDF_DIR" ] || [ ! -r "$PDF_DIR" ]; then
  echo "PDF_DIR must be an existing readable directory" >&2
  exit 1
fi

if [ "${PAIR_WRITERS_STOPPED:-}" != yes ]; then
  echo "refusing: stop database and PDF writers and set PAIR_WRITERS_STOPPED=yes" >&2
  exit 2
fi

export PGHOST PGUSER PGPASSWORD PGDATABASE
dump_bin="${PG_DUMP_BIN:-pg_dump}"

log() {
  echo "[backup-pair] $(date -u +%Y-%m-%dT%H:%M:%SZ) $*"
}

hash_file() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | awk '{print $1}'
  else
    shasum -a 256 "$1" | awk '{print $1}'
  fi
}

child_pid=""
current_partial=""
stop_on_signal() {
  if [ -n "$child_pid" ]; then
    kill -TERM "$child_pid" 2>/dev/null || true
    wait "$child_pid" 2>/dev/null || true
    child_pid=""
  fi
  if [ -n "$current_partial" ]; then
    rm -rf "$current_partial"
  fi
  log "stopped by signal; exit $1"
  exit "$1"
}
trap 'stop_on_signal 143' TERM
trap 'stop_on_signal 130' INT

mkdir -p "$BACKUP_DIR"

# Share the same exclusive writer lock as backup-loop.sh so scheduled DB dumps
# and pair bundles never write concurrently into the same backup directory.
writer_lock="${BACKUP_DIR}/.backup-writer.lock"
exec 9>>"$writer_lock"
if ! flock -n 9; then
  log "FAILED — another backup writer holds ${writer_lock} (or flock failed above); not waiting"
  exit 75
fi

swept=0
for abandoned in "${BACKUP_DIR}"/weeklyreport-pair-*.partial*; do
  [ -d "$abandoned" ] || continue
  rm -rf "$abandoned"
  swept=$((swept + 1))
done
log "swept ${swept} abandoned partial bundle(s) under the writer lock"

stamp="$(date -u +%Y%m%dT%H%M%SZ)"
if ! staging="$(mktemp -d "${BACKUP_DIR}/weeklyreport-pair-${stamp}.partial.XXXXXX")"; then
  log "FAILED — temporary bundle directory could not be reserved"
  exit 1
fi
chmod 0700 "$staging"
target="${BACKUP_DIR}/weeklyreport-pair-${stamp}-${staging##*.}"
current_partial="$staging"

cleanup_partial() {
  if [ -n "$current_partial" ]; then
    rm -rf "$current_partial"
    current_partial=""
  fi
}

db_file="${staging}/database.dump"
pdf_file="${staging}/pdfs.tar.gz"
manifest_env="${staging}/manifest.env"
manifest_sha="${staging}/manifest.sha256"

# A crashed publication can leave both the attempt and final hardlink.
if [ -e "$PDF_DIR/.pdfs-restore" ] ||
  ! unsafe="$(find "$PDF_DIR" ! -type d ! '(' -type f -links 1 ')' -print)" ||
  [ -n "$unsafe" ]; then
  cleanup_partial
  log "FAILED — unfinished restore, links, special files or unreadable PDF tree"
  exit 1
fi

# Run pg_dump in the background so TERM/INT traps fire immediately.
"$dump_bin" --format=custom --compress=6 --file="$db_file" 2>&1 &
child_pid=$!
wait "$child_pid"
dump_status=$?
child_pid=""
if [ "$dump_status" -ne 0 ] || [ ! -f "$db_file" ]; then
  cleanup_partial
  log "FAILED — pg_dump did not complete"
  exit 1
fi

# Archive PDF directory contents without parent path prefixes or macOS metadata.
COPYFILE_DISABLE=1 tar -czf "$pdf_file" -C "$PDF_DIR" . 9>&- &
child_pid=$!
wait "$child_pid"
tar_status=$?
child_pid=""
if [ "$tar_status" -ne 0 ] || [ ! -f "$pdf_file" ]; then
  cleanup_partial
  log "FAILED — PDF archive did not complete"
  exit 1
fi

db_sha256="$(hash_file "$db_file")"
pdf_sha256="$(hash_file "$pdf_file")"
db_bytes="$(wc -c < "$db_file" | tr -d '[:space:]')"
pdf_bytes="$(wc -c < "$pdf_file" | tr -d '[:space:]')"
# Count the frozen payload and refuse archives the restore reader would reject.
listing="$staging/pdf-list"
if ! tar -tvzf "$pdf_file" > "$listing" ||
  ! pdf_count="$(awk '
    /^-/ { count++ }
    !/^[-d]/ || / -> / || / link to / { exit 1 }
    END { print count + 0 }
  ' "$listing")" || ! rm -f "$listing"; then
  cleanup_partial
  log "FAILED — cannot verify PDF archive entries"
  exit 1
fi
created_at="$(date -u +%Y-%m-%dT%H:%M:%SZ)"

# Write manifest metadata without credentials.
if ! cat > "$manifest_env" <<EOF
FORMAT_VERSION=1
CREATED_AT=${created_at}
DATABASE=${PGDATABASE}
DB_FILE=database.dump
DB_SHA256=${db_sha256}
DB_BYTES=${db_bytes}
PDF_FILE=pdfs.tar.gz
PDF_SHA256=${pdf_sha256}
PDF_BYTES=${pdf_bytes}
PDF_FILE_COUNT=${pdf_count}
EOF
then
  cleanup_partial
  log "FAILED — manifest.env could not be written"
  exit 1
fi

if ! printf '%s  database.dump\n%s  pdfs.tar.gz\n' "$db_sha256" "$pdf_sha256" > "$manifest_sha"; then
  cleanup_partial
  log "FAILED — manifest.sha256 could not be written"
  exit 1
fi

chmod 0600 "$db_file" "$pdf_file" "$manifest_env" "$manifest_sha"

if [ -e "$target" ]; then
  cleanup_partial
  log "FAILED — target bundle path already exists"
  exit 1
fi

if ! mv "$staging" "$target" || [ -e "$staging" ] || [ ! -d "$target" ]; then
  cleanup_partial
  log "FAILED — completed bundle could not be published"
  exit 1
fi
current_partial=""

log "wrote $(basename "$target") (db=${db_bytes} bytes, pdfs=${pdf_bytes} bytes, files=${pdf_count})"

deleted=0
old_list="${BACKUP_DIR}/.pair-prune-list.$$"
if find "$BACKUP_DIR" -mindepth 1 -maxdepth 1 -type d \
  -name 'weeklyreport-pair-*' ! -name '*.partial*' \
  -mtime "+${backup_retention_days}" > "$old_list" 2>/dev/null; then
  while IFS= read -r old_dir; do
    [ -n "$old_dir" ] || continue
    rm -rf "$old_dir"
    deleted=$((deleted + 1))
  done < "$old_list"
fi
rm -f "$old_list"

if [ "$deleted" -gt 0 ]; then
  log "pruned ${deleted} pair bundle(s) older than ${backup_retention_days} days"
fi

exit 0
