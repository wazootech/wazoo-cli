import { getWorldUsage, listWorlds } from "@wazootech/client";
import { apiData } from "../../api-result.js";
import { errorMessage } from "../../client.js";
import { readUsage, text, time, type UsageSummary } from "./top-usage.js";

/**
 * One world, as `--json` prints it. Every key is always there, and null means
 * that the API doesn't say.
 */
export interface WorldRow extends UsageSummary {
  id: string;
  displayName: string | null;
  state: string | null;
  /** When a deleted world is purged. */
  expireTime: string | null;
  /** Moves on changes to the world's details, not when its data is written. */
  updateTime: string | null;
  /** Why this world's usage call failed. */
  usageError: string | null;
}

export const SORTS = ["quota", "updated", "name"] as const;
export type Sort = (typeof SORTS)[number];

const MAX_USAGE_CALLS = 5;
const TIMEOUT_MS = 30_000;

/** Ends a request when the user quits, or when the API doesn't answer. */
function requestSignal(stop?: AbortSignal) {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  return stop ? AbortSignal.any([stop, timeout]) : timeout;
}

/** Throws when the list fails. A usage call that fails only marks its row. */
export async function fetchRows(stop?: AbortSignal): Promise<WorldRow[]> {
  // The route returns all worlds of the account at once; it has no pages.
  const listed = apiData(await listWorlds({ signal: requestSignal(stop) }));
  const worlds = listed?.worlds;
  if (!Array.isArray(worlds)) {
    throw new Error("The Wazoo API's reply has no list of worlds");
  }

  const rows: WorldRow[] = [];
  let next = 0;
  const worker = async () => {
    while (next < worlds.length) {
      const index = next++;
      const world = worlds[index];
      rows[index] = {
        id: world.id,
        displayName: text(world.displayName),
        state: text(world.state),
        expireTime: time(world.expireTime),
        updateTime: time(world.updateTime),
        ...(await fetchUsage(world.id, stop)),
      };
    }
  };
  await Promise.all(Array.from({ length: MAX_USAGE_CALLS }, worker));
  return rows;
}

async function fetchUsage(worldId: string, stop?: AbortSignal) {
  try {
    const signal = requestSignal(stop);
    const reply = await getWorldUsage({ path: { worldId }, signal });
    return { ...readUsage(apiData(reply)), usageError: null };
  } catch (err) {
    return { ...readUsage(undefined), usageError: String(errorMessage(err)) };
  }
}

/** Highest quota use or newest change first; unknown values go last. */
export function sortRows(rows: WorldRow[], sort: Sort): WorldRow[] {
  const rank = (row: WorldRow) => {
    if (sort === "quota") return row.quotaUsagePercent ?? -1;
    if (sort === "updated") return Date.parse(row.updateTime ?? "") || 0;
    return 0;
  };
  const name = (row: WorldRow) => row.displayName ?? "";
  return [...rows].sort(
    (a, b) =>
      rank(b) - rank(a) ||
      name(a).localeCompare(name(b), "en") ||
      a.id.localeCompare(b.id, "en"),
  );
}
