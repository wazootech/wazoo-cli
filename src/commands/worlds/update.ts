import { Command, Option } from "commander";
import {
  errorMessage,
  fetchWorldsData,
  formatOutput,
  GlobalOptions,
} from "../../client.js";

export function registerUpdateCommand(worlds: Command, program: Command) {
  worlds
    .command("update <worldId>")
    .description("Change a world's settings")
    .addOption(
      new Option(
        "--provenance <state>",
        "Record who writes each fact and when; facts written while it is off never get records",
      )
        .choices(["on", "off"])
        .makeOptionMandatory(),
    )
    .action(async (worldId: string, cmdOpts: { provenance: "on" | "off" }) => {
      const opts = program.opts<GlobalOptions>();

      try {
        const result = await fetchWorldsData(
          `/worlds/${encodeURIComponent(worldId)}`,
          "PATCH",
          { provenance: cmdOpts.provenance === "on" },
          opts,
        );
        formatOutput(result, opts.json);
      } catch (err) {
        console.error(
          `Failed to update world '${worldId}':`,
          errorMessage(err),
        );
        process.exit(1);
      }
    });
}
