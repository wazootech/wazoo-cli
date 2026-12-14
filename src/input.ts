import { readFile } from "node:fs/promises";
import { InvalidArgumentError } from "commander";
import { errorMessage } from "./client.js";

/**
 * parseLimit parses a --limit option value, rejecting anything but a whole
 * number from 1 to 100 before any request is sent.
 */
export function parseLimit(value: string): number {
  const limit = Number(value);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new InvalidArgumentError("Must be a whole number from 1 to 100.");
  }
  return limit;
}

/**
 * readInputFile reads a --file argument as UTF-8. When the file can't be read,
 * it prints a one-line error and exits 1 instead of a stack trace.
 */
export async function readInputFile(path: string): Promise<string> {
  try {
    return await readFile(path, "utf8");
  } catch (err) {
    console.error(`Error: could not read ${path}: ${errorMessage(err)}`);
    process.exit(1);
  }
}
