import { Command, Option } from "commander";
import {
  errorMessage,
  fetchWorldsData,
  formatOutput,
  GlobalOptions,
} from "../../client.js";

type Switch = "on" | "off";

/** A setting that isn't given stays undefined, and so is left out of the request. */
const isOn = (state: Switch | undefined) => state && state === "on";

export function registerUpdateCommand(worlds: Command, program: Command) {
  worlds
    .command("update <worldId>")
    .description("Change a world's settings")
    .addOption(
      new Option(
        "--provenance <state>",
        "Record who writes each fact and when; facts written while it is off never get records",
      ).choices(["on", "off"]),
    )
    .addOption(
      new Option(
        "--shacl <state>",
        "Refuse writes that break the world's SHACL shapes; on unless you turn it off",
      ).choices(["on", "off"]),
    )
    .action(
      async (
        worldId: string,
        cmdOpts: { provenance?: Switch; shacl?: Switch },
      ) => {
        const opts = program.opts<GlobalOptions>();

        if (!cmdOpts.provenance && !cmdOpts.shacl) {
          console.error("Error: Please provide --provenance or --shacl");
          process.exit(1);
        }

        try {
          const result = await fetchWorldsData(
            `/worlds/${encodeURIComponent(worldId)}`,
            "PATCH",
            {
              provenance: isOn(cmdOpts.provenance),
              shacl: isOn(cmdOpts.shacl),
            },
            opts,
          );
          formatOutput(result, opts.json);
        } catch (err) {
          console.error(
            `Failed to update world '${worldId}':`,
            errorMessage(err),
          );
          process.exitCode = 1;
        }
      },
    );
}
