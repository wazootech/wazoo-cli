import { Command, InvalidArgumentError } from "commander";
import {
  errorMessage,
  fetchWorldsData,
  formatOutput,
  GlobalOptions,
} from "../../client.js";

interface ProvenanceRecord {
  subject: string;
  predicate: string;
  object: string;
  graph?: string;
  type?: "write" | "remove";
  time?: string;
  writerKeyId?: string;
  writerName?: string;
  source?: string;
  replacesFactId?: string;
}

function parseLimit(value: string): number {
  const limit = Number(value);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new InvalidArgumentError("Must be a whole number from 1 to 100.");
  }
  return limit;
}

function describeEvent(record: ProvenanceRecord): string {
  if (!record.type) return "no record";
  const verb = record.type === "write" ? "written" : "removed";
  const key = record.writerKeyId;
  const writer =
    record.writerName && key ? `${record.writerName} (${key})` : key;
  const source = record.source ? ` from ${record.source}` : "";
  const replaced = record.replacesFactId ? ", replacing an earlier value" : "";
  return `${verb} ${record.time ?? ""} by ${writer ?? "unknown"}${source}${replaced}`;
}

function printRecords(records: ProvenanceRecord[]) {
  if (records.length === 0) console.log("no facts found");
  for (const record of records) {
    const graph = record.graph ? `  [graph: ${record.graph}]` : "";
    console.log(`  • ${record.predicate}  ${record.object}${graph}`);
    console.log(`    ${describeEvent(record)}`);
  }
}

export function registerProvenanceCommand(worlds: Command, program: Command) {
  worlds
    .command("provenance <worldId>")
    .description(
      "Show who wrote a subject's facts and when (turn on with `worlds update --provenance on`)",
    )
    .requiredOption("-s, --subject <iri>", "Subject whose facts to look up")
    .option("-p, --predicate <iri>", "Only show facts with this predicate")
    .option(
      "-l, --limit <number>",
      "Limit maximum records returned (1–100)",
      parseLimit,
      20,
    )
    .action(
      async (
        worldId: string,
        query: { subject: string; predicate?: string; limit: number },
      ) => {
        const opts = program.opts<GlobalOptions>();

        try {
          const result = await fetchWorldsData(
            `/worlds/${encodeURIComponent(worldId)}/provenance`,
            "POST",
            query,
            opts,
          );
          if (opts.json) formatOutput(result, true);
          else printRecords(result.records);
        } catch (err) {
          console.error(
            `Failed to read provenance of '${worldId}':`,
            errorMessage(err),
          );
          process.exit(1);
        }
      },
    );
}
