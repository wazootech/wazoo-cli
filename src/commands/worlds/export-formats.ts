import { InvalidArgumentError } from "commander";

/** EXPORT_FORMATS maps each content type the API exports to its short names. */
export const EXPORT_FORMATS = {
  "application/json": ["json"],
  "application/n-quads": ["nquads", "nq", "n-quads"],
  "application/n-triples": ["ntriples", "nt", "n-triples"],
  "text/turtle": ["turtle", "ttl"],
  "application/trig": ["trig"],
  "application/ld+json": ["jsonld", "json-ld"],
  "text/plain": ["text", "txt"],
} as const;

/** ExportFormat is a content type the API exports. */
export type ExportFormat = keyof typeof EXPORT_FORMATS;

const FORMATS = Object.entries(EXPORT_FORMATS) as [
  ExportFormat,
  readonly string[],
][];

/** FORMAT_HELP is the list of formats for the help text, one on each line. */
export const FORMAT_HELP = FORMATS.map(
  ([type, names]) => `  ${names.join(", ").padEnd(24)}${type}`,
).join("\n");

/**
 * parseFormat turns a --format value, a short name or a content type, into the
 * content type. It rejects anything else before any request is sent.
 */
export function parseFormat(value: string): ExportFormat {
  const wanted = value.toLowerCase();
  const found = FORMATS.find(
    ([type, names]) => type === wanted || names.includes(wanted),
  );
  if (found) return found[0];
  const known = FORMATS.map(([, names]) => names[0]).join(", ");
  throw new InvalidArgumentError(`Use ${known}, or a content type.`);
}
