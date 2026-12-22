import { createRequire } from "node:module";
import { Command } from "commander";
import { renderBanner } from "./banner.js";
import { errorMessage } from "./client.js";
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

// The banner is for people reading top-level help in a terminal only, so
// --version, unknown flags, and piped output stay plain.
const args = process.argv.slice(2);
const isTopLevelHelp =
  args.length === 0 ||
  (args.length === 1 && (args[0] === "--help" || args[0] === "-h"));

if (process.stdout.isTTY && isTopLevelHelp) {
  renderBanner();
}

program.parseAsync(process.argv).catch((err) => {
  console.error("Error:", errorMessage(err));
  // Not process.exit: on Windows it can crash Node.js while a request's
  // connection is still closing.
  process.exitCode = 1;
});
