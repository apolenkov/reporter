#!/bin/sh
# Stays shell: runs inside the postgres alpine backup image, which has no Node.
# Restores a coordinated DB + PDF backup bundle created by backup-pair.sh.
# Preserves all three restore.sh guards, validates manifests and archive safety
# before any mutation, stages PDF extraction before restoring the database, and
# rolls back PDF contents if restore.sh fails.
set -eu
umask 077

required() {
  name="$1"
  eval "value=\${$name:-}"
  if [ -z "$value" ]; then
    echo "refusing: $name is required" >&2
    exit 2
  fi
}

canonical_word() {
  value="$1"
  label="$2"
  case "$value" in
    *[!A-Za-z0-9_-]* | "")
      echo "refusing: invalid $label" >&2
      exit 2
      ;;
  esac
  printf '%s' "$value" | tr '[:upper:]' '[:lower:]'
}

canonical_host() {
  value="$1"
  case "$value" in
    *[!A-Za-z0-9.-]* | "" | -* | *- | .* | *..*)
      echo "refusing: invalid PGHOST" >&2
      exit 2
      ;;
  esac
  canonical=$(printf '%s' "$value" | tr '[:upper:]' '[:lower:]')
  printf '%s' "${canonical%.}"
}

hash_file() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | awk '{print $1}'
  else
    shasum -a 256 "$1" | awk '{print $1}'
  fi
}

is_sha256() {
  case "$1" in
    *[!0-9a-f]*) return 1 ;;
  esac
  [ "${#1}" -eq 64 ]
}

is_decimal() {
  case "$1" in
    '' | *[!0-9]*) return 1 ;;
  esac
  return 0
}

required RESTORE_ENVIRONMENT
required PGHOST
required PGPORT
required PGUSER
required PGPASSWORD
required PGDATABASE
required PDF_DIR

environment=$(canonical_word "$RESTORE_ENVIRONMENT" RESTORE_ENVIRONMENT)
host=$(canonical_host "$PGHOST")
database=$(canonical_word "$PGDATABASE" PGDATABASE)

case "$PGPORT" in
  *[!0-9]* | "")
    echo "refusing: invalid PGPORT" >&2
    exit 2
    ;;
esac
if [ "$PGPORT" -lt 1 ] || [ "$PGPORT" -gt 65535 ]; then
  echo "refusing: invalid PGPORT" >&2
  exit 2
fi
port="$PGPORT"

case "$environment" in
  test | production) ;;
  *)
    echo "refusing: unknown RESTORE_ENVIRONMENT" >&2
    exit 2
    ;;
esac

# Normalize trailing slashes while rejecting dangerous target directories.
pdf_dir="$PDF_DIR"
while [ "$pdf_dir" != "/" ] && [ "${pdf_dir%/}" != "$pdf_dir" ]; do
  pdf_dir="${pdf_dir%/}"
done
case "$pdf_dir" in
  "" | "/" | "." | ".." | ../* | */.. | */../*)
    echo "refusing: invalid PDF_DIR" >&2
    exit 2
    ;;
esac
if [ ! -d "$pdf_dir" ] || [ -L "$pdf_dir" ] ||
  ! pdf_dir="$(cd -P "$pdf_dir" && pwd -P)" || [ "$pdf_dir" = / ]; then
  echo "refusing: PDF_DIR must be an existing volume directory" >&2
  exit 2
fi

bundle="${1:-}"
if [ -z "$bundle" ] || [ ! -d "$bundle" ]; then
  echo "usage: restore-pair.sh <existing-bundle-directory>" >&2
  exit 2
fi

export PGHOST="$host" PGPORT="$port" PGUSER PGPASSWORD PGDATABASE="$database"
target="${environment}|${host}|${port}|${database}"
restore_bin="${PG_RESTORE_BIN:-pg_restore}"
script_dir="$(dirname "$0")"
restore_db_script="${RESTORE_DB_SCRIPT:-${script_dir}/restore.sh}"

# Guard 1: exact canonical target confirmation.
if [ "${CONFIRM_RESTORE_TARGET:-}" != "$target" ]; then
  echo "refusing: set CONFIRM_RESTORE_TARGET=${target}" >&2
  exit 3
fi

# Guard 2: explicit per-run destructive consent phrase.
if [ "${RESTORE_CONSENT:-}" != "restore the target database" ]; then
  echo "refusing: restore requires explicit per-run destructive consent (RESTORE_CONSENT)" >&2
  exit 3
fi

# Guard 3: explicit production destructive flag.
if [ "$environment" = "production" ] &&
  [ "${ALLOW_PROD_DESTRUCTIVE:-}" != "yes" ]; then
  echo "refusing: production restore requires ALLOW_PROD_DESTRUCTIVE=yes" >&2
  exit 3
fi

if [ "${PAIR_WRITERS_STOPPED:-}" != yes ]; then
  echo "refusing: stop database and PDF writers and set PAIR_WRITERS_STOPPED=yes" >&2
  exit 2
fi
case "$(cd -P "$bundle" && pwd -P)/" in
  "$pdf_dir"/*) echo "refusing: bundle inside PDF_DIR" >&2; exit 2 ;;
esac

manifest_env="${bundle}/manifest.env"
manifest_sha="${bundle}/manifest.sha256"
db_dump="${bundle}/database.dump"
pdf_archive="${bundle}/pdfs.tar.gz"

for required_file in "$manifest_env" "$manifest_sha" "$db_dump" "$pdf_archive"; do
  if [ ! -f "$required_file" ]; then
    echo "refusing: missing bundle file $(basename "$required_file")" >&2
    exit 4
  fi
done

# Safely parse manifest.env without eval or sourcing.
m_format_version=""
m_created_at=""
m_database=""
m_db_file=""
m_db_sha256=""
m_db_bytes=""
m_pdf_file=""
m_pdf_sha256=""
m_pdf_bytes=""
m_pdf_file_count=""

while IFS= read -r line || [ -n "$line" ]; do
  [ -n "$line" ] || continue
  case "$line" in
    *=*)
      key="${line%%=*}"
      value="${line#*=}"
      ;;
    *)
      echo "refusing: malformed line in manifest.env" >&2
      exit 4
      ;;
  esac
  case "$key" in
    FORMAT_VERSION) [ -z "$m_format_version" ] || { echo "refusing: duplicate FORMAT_VERSION" >&2; exit 4; }; m_format_version="$value" ;;
    CREATED_AT) [ -z "$m_created_at" ] || { echo "refusing: duplicate CREATED_AT" >&2; exit 4; }; m_created_at="$value" ;;
    DATABASE) [ -z "$m_database" ] || { echo "refusing: duplicate DATABASE" >&2; exit 4; }; m_database="$value" ;;
    DB_FILE) [ -z "$m_db_file" ] || { echo "refusing: duplicate DB_FILE" >&2; exit 4; }; m_db_file="$value" ;;
    DB_SHA256) [ -z "$m_db_sha256" ] || { echo "refusing: duplicate DB_SHA256" >&2; exit 4; }; m_db_sha256="$value" ;;
    DB_BYTES) [ -z "$m_db_bytes" ] || { echo "refusing: duplicate DB_BYTES" >&2; exit 4; }; m_db_bytes="$value" ;;
    PDF_FILE) [ -z "$m_pdf_file" ] || { echo "refusing: duplicate PDF_FILE" >&2; exit 4; }; m_pdf_file="$value" ;;
    PDF_SHA256) [ -z "$m_pdf_sha256" ] || { echo "refusing: duplicate PDF_SHA256" >&2; exit 4; }; m_pdf_sha256="$value" ;;
    PDF_BYTES) [ -z "$m_pdf_bytes" ] || { echo "refusing: duplicate PDF_BYTES" >&2; exit 4; }; m_pdf_bytes="$value" ;;
    PDF_FILE_COUNT) [ -z "$m_pdf_file_count" ] || { echo "refusing: duplicate PDF_FILE_COUNT" >&2; exit 4; }; m_pdf_file_count="$value" ;;
    *)
      echo "refusing: unexpected key in manifest.env: ${key}" >&2
      exit 4
      ;;
  esac
done < "$manifest_env"

if [ "$m_format_version" != "1" ] ||
  [ -z "$m_created_at" ] ||
  [ -z "$m_database" ] ||
  [ "$m_db_file" != "database.dump" ] ||
  [ "$m_pdf_file" != "pdfs.tar.gz" ] ||
  ! is_sha256 "$m_db_sha256" ||
  ! is_sha256 "$m_pdf_sha256" ||
  ! is_decimal "$m_db_bytes" ||
  ! is_decimal "$m_pdf_bytes" ||
  ! is_decimal "$m_pdf_file_count"; then
  echo "refusing: invalid manifest.env fields" >&2
  exit 4
fi

# Verify manifest.sha256 contains exactly the two expected entries.
expected_sha_content="$(printf '%s  database.dump\n%s  pdfs.tar.gz' "$m_db_sha256" "$m_pdf_sha256")"
actual_sha_content="$(cat "$manifest_sha")"
if [ "$actual_sha_content" != "$expected_sha_content" ]; then
  echo "refusing: manifest.sha256 does not match manifest.env" >&2
  exit 4
fi

actual_db_sha="$(hash_file "$db_dump")"
actual_pdf_sha="$(hash_file "$pdf_archive")"
actual_db_bytes="$(wc -c < "$db_dump" | tr -d '[:space:]')"
actual_pdf_bytes="$(wc -c < "$pdf_archive" | tr -d '[:space:]')"

if [ "$actual_db_sha" != "$m_db_sha256" ] || [ "$actual_db_bytes" != "$m_db_bytes" ]; then
  echo "refusing: database.dump integrity mismatch" >&2
  exit 4
fi
if [ "$actual_pdf_sha" != "$m_pdf_sha256" ] || [ "$actual_pdf_bytes" != "$m_pdf_bytes" ]; then
  echo "refusing: pdfs.tar.gz integrity mismatch" >&2
  exit 4
fi

# Inspect tarball entries before extraction: disallow unsafe types and paths.
if ! tar_verbose="$(tar -tvzf "$pdf_archive" 2>/dev/null)"; then
  echo "refusing: unreadable pdfs.tar.gz archive" >&2
  exit 4
fi
if [ -n "$tar_verbose" ]; then
  if ! printf '%s\n' "$tar_verbose" | awk '
    {
      mode = substr($1, 1, 1)
      if (mode != "-" && mode != "d") exit 1
      if ($0 ~ / -> / || $0 ~ / link to /) exit 1
    }
  '; then
    echo "refusing: pdfs.tar.gz contains disallowed link or special entry" >&2
    exit 4
  fi
fi

if ! tar_paths="$(tar -tzf "$pdf_archive" 2>/dev/null)"; then
  echo "refusing: unreadable pdfs.tar.gz entry list" >&2
  exit 4
fi
if [ -n "$tar_paths" ]; then
  if ! printf '%s\n' "$tar_paths" | while IFS= read -r entry; do
    case "$entry" in
      /* | .. | ../* | */.. | */../*)
        exit 1
        ;;
    esac
  done; then
    echo "refusing: pdfs.tar.gz contains unsafe path traversal entry" >&2
    exit 4
  fi
fi

# Validate the PostgreSQL dump before staging or mutating anything.
if ! "$restore_bin" --list -- "$db_dump" >/dev/null 2>&1; then
  echo "refusing: unreadable pg_dump custom-format archive" >&2
  exit 4
fi

# A fixed private workspace also blocks overlap and preserves interrupted work.
work="$pdf_dir/.pdfs-restore"
staged_pdfs="$work/new"
previous="$work/old"
mkdir "$work" || exit 5
trap 'rm -rf "$work"' EXIT
mkdir "$staged_pdfs" "$previous"

if ! tar -xzf "$pdf_archive" -C "$staged_pdfs"; then
  echo "refusing: failed to stage pdfs.tar.gz extraction" >&2
  exit 4
fi

extracted_count="$(find "$staged_pdfs" -type f | wc -l | tr -d '[:space:]')"
if [ "$extracted_count" != "$m_pdf_file_count" ]; then
  echo "refusing: extracted PDF file count (${extracted_count}) does not match manifest (${m_pdf_file_count})" >&2
  exit 4
fi

if [ -e "$staged_pdfs/.pdfs-restore" ]; then
  echo "refusing: reserved restore workspace in archive" >&2
  exit 4
fi

# Move only children, including dotfiles. The mount and its parent stay intact.
move_contents() {
  for entry in "$1"/* "$1"/.[!.]* "$1"/..?*; do
    [ "$entry" != "$work" ] || continue
    [ -e "$entry" ] || [ -L "$entry" ] || continue
    mv "$entry" "$2/" || return 1
  done
}

rollback() {
  if [ "$installing" = yes ]; then
    move_contents "$pdf_dir" "$staged_pdfs" || return 1
  fi
  move_contents "$previous" "$pdf_dir" || return 1
  rm -rf "$work"
}

echo "[restore-pair] target=${target} bundle=${bundle} pdfs=${pdf_dir}"
installing=no
# Never auto-delete recovery data after the first live move.
trap - EXIT
status=5
if move_contents "$pdf_dir" "$previous"; then
  installing=yes
  if move_contents "$staged_pdfs" "$pdf_dir"; then
    # No filesystem swap remains after the single-transaction database restore.
    if "$restore_db_script" "$db_dump"; then
      rm -rf "$work"
      echo "[restore-pair] complete; verify /health/ready and PDF routes before serving traffic"
      exit 0
    else
      status=$?
    fi
  fi
fi
if ! rollback; then
  echo "failed: keep writers stopped and recover PDF contents from $work" >&2
  exit 5
fi
echo "failed: reverted PDF contents" >&2
exit "$status"
