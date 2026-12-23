// Calls one port-forward function of env.ts from the shell scripts of the tests.
import { main } from "../../../../deploy/shared/proc.ts";
import { pfStart, pfStop } from "../../../../deploy/tester-kit/env.ts";

const [command, name = "", service = "", localPort = "", remotePort = ""] = process.argv.slice(2);

await main(async () => {
  if (command === "pf_start") {
    await pfStart({ name, service, localPort, remotePort });
  } else process.exitCode = await pfStop(name);
});
