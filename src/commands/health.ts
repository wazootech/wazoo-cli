import { Command } from "commander";
import { getHealth } from "@wazootech/client";
import { apiData } from "../api-result.js";
import {
  configureClient,
  errorMessage,
  formatOutput,
  GlobalOptions,
} from "../client.js";

export function registerHealthCommand(program: Command) {
  program
    .command("health")
    .description("Check status and health of the Wazoo API service")
    .action(async () => {
      const opts = program.opts<GlobalOptions>();
      configureClient(opts);

      try {
        const response = await getHealth();
        formatOutput(apiData(response), opts.json);
      } catch (err) {
        console.error("Health check failed:", errorMessage(err));
        process.exitCode = 1;
      }
    });
}
