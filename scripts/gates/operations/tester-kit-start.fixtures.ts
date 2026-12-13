// The kubectl stub parses every --from-file payload exactly the way the real
// client must accept it: strict JSON.parse of the file bytes. A document that
// is not valid JSON (e.g. raw control characters inside a string) fails the
// boundary and the stub exits non-zero like a refusing kubectl.
export const KUBECTL_STUB = `case "$*" in
  *"config current-context"*) printf 'orbstack\\n' ;;
  *" exec "*"psql"*) eval "$PROBE_BEHAVIOR" ;;
  *"create "*)
    for argument in "$@"; do
      case "$argument" in
        --from-file=*)
          file="\${argument#--from-file=}"
          node -e "const fs=require('fs');const j=JSON.parse(fs.readFileSync(process.argv[1],'utf8'));fs.writeFileSync(process.env.CAPTURED_CFG,JSON.stringify(j));" "\${file#*=}" || exit 1
          base64 < "\${file#*=}" ;;
      esac
    done
    ;;
esac
if [ "\${1:-}" = apply ] || [ "\${3:-}" = apply ]; then cat >> "$APPLY_STDIN"; fi
exit 0`;
