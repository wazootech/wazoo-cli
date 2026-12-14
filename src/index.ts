import { createRequire } from "node:module";
import { Command } from "commander";
import { renderBanner } from "./banner.js";
import { registerHealthCommand } from "./commands/health.js";
import { registerWorldsCommand } from "./commands/worlds.js";
import { registerTokensCommand } from "./commands/tokens.js";
import { registerUsageCommand } from "./commands/usage.js";

// dist/index.js sits one level below package.json, in the repo and when installed.
const { version } = createRequire(import.meta.url)("../package.json") as {
  version: string;
};

const program = new Command();

program
  .name("wazoo")
  .description(
    "Official CLI for Wazoo Platform - Neuro-symbolic infrastructure for AI agents",
  )
  .version(version)
  .option("--api-url <url>", "Wazoo API base URL (overrides WAZOO_API_URL)")
  .option(
    "--token <token>",
    "Wazoo API authentication token (overrides WAZOO_API_TOKEN / WORLDS_TOKEN)",
  )
  .option("--json", "Output response data in JSON format", false);

registerHealthCommand(program);
registerWorldsCommand(program);
registerTokensCommand(program);
registerUsageCommand(program);

const isJson = process.argv.includes("--json");
const isSubcommand =
  process.argv.length > 2 &&
  !process.argv.slice(2).every((arg) => arg.startsWith("-"));

if (!isJson && !isSubcommand) {
  renderBanner();
}

program.parseAsync(process.argv).catch((err) => {
  console.error("CLI error:", err);
  process.exit(1);
});
