import {
  errorMessage,
  GlobalOptions,
  requestWorldsData,
} from "../../client.js";
import type { ExportFormat } from "./export-formats.js";

/**
 * WHOLE_WORLD is the limit that makes the API send a world in one response, in
 * every format. Without a limit, JSON and text stop at 1000 facts. Joining pages
 * instead could lose or repeat facts when the world changes between requests.
 */
const WHOLE_WORLD = Number.MAX_SAFE_INTEGER;

/** The line the API ends a body with when it could not read the rest. */
const INCOMPLETE = "\n!export incomplete: the rest could not be read\n";

/** ExportRequest says what to export. */
export interface ExportRequest {
  worldId: string;
  format: ExportFormat;
  /** The most facts to export. Without it, the whole world or an error. */
  limit?: number;
}

/** ExportedDocument is a document that arrived in full. */
export interface ExportedDocument {
  body: Buffer;
  /** Whether --limit left facts out. */
  more: boolean;
}

/**
 * fetchExport downloads an export. It throws when the download breaks off, and
 * when no limit was asked for and the document is not the whole world, so the
 * caller never prints a part that looks complete.
 */
export async function fetchExport(
  { worldId, format, limit }: ExportRequest,
  options: GlobalOptions,
): Promise<ExportedDocument> {
  const query = new URLSearchParams({
    format,
    limit: String(limit ?? WHOLE_WORLD),
  });
  const response = await requestWorldsData(
    `/worlds/${encodeURIComponent(worldId)}/export?${query}`,
    "GET",
    undefined,
    options,
  );
  const more = response.headers.has("x-next-offset");
  if (more && limit === undefined) {
    await response.body?.cancel();
    throw new Error(
      `The server sent only a part of the world as ${format}, so nothing was exported. Try another --format, such as nquads.`,
    );
  }
  return { body: await readWhole(response), more };
}

async function readWhole(response: Response): Promise<Buffer> {
  let body: Buffer;
  try {
    body = Buffer.from(await response.arrayBuffer());
  } catch (err) {
    throw new Error(
      `The download stopped before its end, so nothing was exported: ${errorMessage(err)}`,
      { cause: err },
    );
  }
  if (body.subarray(-INCOMPLETE.length).toString() === INCOMPLETE) {
    throw new Error(
      "The server could not read the whole world, so nothing was exported. Try again.",
    );
  }
  return body;
}
