import { chmodSync, writeFileSync } from "node:fs";
import { join } from "node:path";

interface StubScript {
  body: string;
  shebang?: string;
}

// Every external command start.ts shells out to is replaced by a PATH stub that
// records its argv; cluster, registry and database behaviour is scripted
// through the environment so no real Kubernetes, Docker or psql runs.
/** Mode for the command stubs so the shell can run them. */
const EXECUTABLE_MODE = 0o755;

export const writeStub = (
  bin: string,
  name: string,
  { body, shebang = "#!/bin/sh" }: StubScript,
): void => {
  const file = join(bin, name);
  writeFileSync(file, `${shebang}\nprintf '%s %s\\n' '${name}' "$*" >> "$PROBE_LOG"\n${body}\n`);
  chmodSync(file, EXECUTABLE_MODE);
};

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

// Shell stand-ins that route the pidfile functions to the TypeScript driver.
export const ENV_FUNCTIONS = ["pf_start", "pf_stop"]
  .map((name) => `${name}() { "$NODE_BIN" "$PF_DRIVER" ${name} "$@"; }`)
  .join("\n");
