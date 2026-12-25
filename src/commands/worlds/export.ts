import { Command, InvalidArgumentError } from "commander";
import { errorMessage, GlobalOptions } from "../../client.js";
import { writeStdout } from "../../stdout.js";
import { type ExportedDocument, fetchExport } from "./export-document.js";
import {
  type ExportFormat,
  FORMAT_HELP,
  parseFormat,
} from "./export-formats.js";

function parseExportLimit(value: string): number {
  const limit = Number(value);
  if (!Number.isSafeInteger(limit) || limit < 1) {
    throw new InvalidArgumentError("Must be a whole number of at least 1.");
  }
  return limit;
}

/** The document as printed: JSON is indented, and --json quotes other formats. */
function printed(body: Buffer, format: ExportFormat, json?: boolean): Buffer {
  if (format === "application/json" || json) {
    const text = body.toString();
    const data: unknown =
      format === "application/json" ? JSON.parse(text) : text;
    return Buffer.from(`${JSON.stringify(data, null, 2)}\n`);
  }
  const ended = body.length === 0 || body.at(-1) === 0x0a;
  return ended ? body : Buffer.concat([body, Buffer.from("\n")]);
}

/** Says on stderr what the document leaves out, so that stdout stays clean. */
function printNotes(
  { more }: ExportedDocument,
  format: ExportFormat,
  limit?: number,
) {
  if (more) {
    console.error(
      `Note: --limit ${limit} left facts out; the world has more. Export without --limit to get all of them.`,
    );
  }
  if (format === "text/plain") {
    console.error(
      "Note: the text format holds only facts with http://schema.org/text or https://schema.org/text. Use another format, such as nquads, to get all facts.",
    );
  }
}

export function registerExportCommand(worlds: Command, program: Command) {
  worlds
    .command("export <worldId>")
    .description(
      "Export all facts stated in a world, without the facts it inferred",
    )
    .option(
      "--format <fmt>",
      "Export format: a name or content type from the list below",
      parseFormat,
      "application/json",
    )
    .option(
      "-l, --limit <number>",
      "Export at most this many facts (default: all)",
      parseExportLimit,
    )
    .addHelpText(
      "after",
      `\nFormats:\n${FORMAT_HELP}\n\nFor a backup, use nquads: json leaves out datatypes and languages, ntriples can't\nhold named graphs, and text holds only facts with http://schema.org/text\nor https://schema.org/text.`,
    )
    .action(
      async (
        worldId: string,
        { format, limit }: { format: ExportFormat; limit?: number },
      ) => {
        const opts = program.opts<GlobalOptions>();

        try {
          const result = await fetchExport({ worldId, format, limit }, opts);
          await writeStdout(printed(result.body, format, opts.json));
          printNotes(result, format, limit);
        } catch (err) {
          console.error(
            `Failed to export world '${worldId}':`,
            errorMessage(err),
          );
          process.exitCode = 1;
        }
      },
    );
}
