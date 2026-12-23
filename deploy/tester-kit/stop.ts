#!/usr/bin/env node
// Delete the tester stand (namespace wr-tester with its data) and stop port-forwards.
//   stop.ts [--yes]
import { ask, exit, main, QUIET, run, say, warn } from "../shared/proc.ts";
import { NS, pfStop, STATE_DIR } from "./env.ts";
import { testerKubectlArgs, testerTargetGuard } from "./guard.ts";

// Returns the delete status, or undefined when the operator declined.
async function deleteNamespace(): Promise<number | undefined> {
  const probe = testerKubectlArgs(["get", "namespace", NS]);
  if ((await run("kubectl", probe, QUIET)) !== 0) return 0;
  if (process.argv[2] !== "--yes") {
    const answer = ask(`Delete namespace ${NS} with all data? (yes/no): `);
    if (answer !== "yes") return undefined;
  }
  const args = ["delete", "namespace", NS, "--wait=true", "--timeout=120s"];
  return run("kubectl", testerKubectlArgs(args));
}

// The first failure wins: the delete status, then the port-forwards in order.
async function stopForwards(deleted: number): Promise<number> {
  let result = deleted;
  for (const name of ["app", "keycloak", "mailpit"]) {
    const cleanup = await pfStop(name);
    if (cleanup !== 0) {
      warn(`Could not stop ${name} port-forward (exit ${cleanup}).`);
      result ||= cleanup;
    }
  }
  return result;
}

await main(async () => {
  const guard = await testerTargetGuard();
  if (guard !== 0) exit(guard);
  const deleted = await deleteNamespace();
  if (deleted === undefined) {
    say("Cancelled");
    return;
  }
  const result = await stopForwards(deleted);
  if (result !== 0) exit(result);
  say(`Stopped. Secrets stay in ${STATE_DIR}.`);
});
