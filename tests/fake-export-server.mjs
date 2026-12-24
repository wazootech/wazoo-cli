// A small copy of the export route of worlds-api: JSON and text stop at 1000
// facts when no limit is sent, and X-Next-Offset marks a page that is not the
// last. `behavior` makes it misbehave in the ways a download can go wrong.
import { createServer } from "node:http";
import { URL } from "node:url";

export const FACTS = 2500;
const DEFAULT_PAGE = 1000;
const INCOMPLETE = "\n!export incomplete: the rest could not be read\n";

const line = (i) => `<urn:s:${i}> <urn:p> "${i}" .\n`;
const row = (i) => ({
  subject: `urn:s:${i}`,
  predicate: "urn:p",
  object: `${i}`,
});
const node = (i) => ({ "@id": `urn:s:${i}`, "urn:p": [{ "@value": `${i}` }] });

function documentOf(format, ids, nextOffset) {
  if (format === "application/json")
    return JSON.stringify({ quads: ids.map(row), nextOffset });
  if (format === "application/ld+json")
    return JSON.stringify({ "@graph": [{ "@graph": ids.map(node) }] });
  if (format === "text/plain") return ids.map((i) => `s${i}\t${i}`).join("\n");
  return ids.map(line).join("");
}

/** countFacts counts the facts in an exported document, and fails if invalid. */
export function countFacts(format, text) {
  if (format === "application/json") return JSON.parse(text).quads.length;
  if (format === "application/ld+json")
    return JSON.parse(text)["@graph"][0]["@graph"].length;
  return text.trimEnd().split("\n").length;
}

/** behavior: "ok", "capped", "incomplete" or "cut". Requests go to `requests`. */
export function exportServer(state) {
  return createServer((request, response) => {
    const { searchParams } = new URL(request.url, "http://localhost");
    state.requests.push(searchParams);
    const format = searchParams.get("format");
    const paged = format === "application/json" || format === "text/plain";
    let limit = Number(
      searchParams.get("limit") ?? (paged ? DEFAULT_PAGE : FACTS),
    );
    if (state.behavior === "capped") limit = Math.min(limit, DEFAULT_PAGE);
    const size = Math.min(limit, FACTS);
    const next = size < FACTS ? size : undefined;
    const ids = Array.from({ length: size }, (_, i) => i);
    const body = documentOf(format, ids, next);
    response.writeHead(200, {
      "content-type": format,
      ...(next && { "x-next-offset": String(next) }),
    });
    if (state.behavior === "incomplete") return response.end(body + INCOMPLETE);
    if (state.behavior === "cut")
      return response.write(body, () => response.destroy());
    response.end(body);
  });
}
