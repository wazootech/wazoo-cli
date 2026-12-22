import { Command, InvalidArgumentError, Option } from "commander";
import { configureClient, errorMessage, GlobalOptions } from "../../client.js";
import { fetchRows, sortRows, SORTS, type Sort } from "./top-rows.js";
import { watchWorlds } from "./top-screen.js";
import {
  printable,
  printableJson,
  renderTable,
  usageProblem,
} from "./top-table.js";

const MIN_INTERVAL = 5;
const MAX_INTERVAL = 3600;

function parseInterval(value: string): number {
  const seconds = Number(value);
  if (!(seconds >= MIN_INTERVAL && seconds <= MAX_INTERVAL)) {
    throw new InvalidArgumentError(
      `Give a number of seconds from ${MIN_INTERVAL} to ${MAX_INTERVAL}.`,
    );
  }
  return seconds;
}

export function registerTopCommand(worlds: Command, program: Command) {
  worlds
    .command("top")
    .description(
      "Watch all your worlds in a table that refreshes until you press q; prints JSON once with --json or when the output is not a terminal",
    )
    .option("--once", "Print the table once and exit")
    .option(
      "--interval <seconds>",
      `Seconds to wait between refreshes, at least ${MIN_INTERVAL}`,
      parseInterval,
      10,
    )
    .addOption(
      new Option("--sort <column>", "Order of the worlds")
        .choices(SORTS)
        .default("quota"),
    )
    .action(
      async (cmdOpts: { once?: boolean; interval: number; sort: Sort }) => {
        const opts = program.opts<GlobalOptions>();
        configureClient(opts);
        const load = async (stop?: AbortSignal) =>
          sortRows(await fetchRows(stop), cmdOpts.sort);

        try {
          if (opts.json || !process.stdout.isTTY) {
            console.log(printableJson({ worlds: await load() }));
          } else if (cmdOpts.once) {
            const rows = await load();
            const lines = [...renderTable(rows), ...usageProblem(rows)];
            console.log(lines.join("\n"));
          } else {
            await watchWorlds(load, cmdOpts.interval);
          }
        } catch (err) {
          console.error(
            "Failed to list worlds:",
            printable(String(errorMessage(err))),
          );
          process.exitCode = 1;
        }
      },
    );
}
