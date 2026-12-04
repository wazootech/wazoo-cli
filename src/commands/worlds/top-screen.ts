import { setTimeout as sleep } from "node:timers/promises";
import { errorMessage } from "../../client.js";
import type { WorldRow } from "./top-rows.js";
import { printable, renderTable, usageProblem } from "./top-table.js";

// The alternate screen, a hidden cursor, and long lines cut instead of wrapped.
const ENTER = "\x1b[?1049h\x1b[?25l\x1b[?7l";
const LEAVE = "\x1b[?7h\x1b[?25h\x1b[?1049l";
const HOME = "\x1b[H";
const CLEAR_LINE = "\x1b[K";
const CLEAR_BELOW = "\x1b[J";
const CTRL_C = "\x03";

const SIGNALS = ["SIGINT", "SIGTERM", "SIGHUP"] as const;

/** Takes over the terminal, and returns what gives it back. */
function openScreen(quit: () => void, redraw: () => void): () => void {
  const { stdin, stdout } = process;
  const onKey = (key: Buffer) => {
    if (/q/i.test(key.toString()) || key.includes(CTRL_C)) quit();
  };
  const close = () => {
    process.off("exit", close);
    stdout.off("resize", redraw);
    stdin.off("data", onKey);
    if (stdin.isTTY) stdin.setRawMode(false);
    stdin.pause();
    stdout.write(LEAVE);
    for (const signal of SIGNALS) process.off(signal, quit);
  };

  process.on("exit", close); // Also runs after an uncaught error.
  for (const signal of SIGNALS) process.on(signal, quit);
  stdout.on("resize", redraw);
  if (stdin.isTTY) {
    stdin.setRawMode(true);
    stdin.on("data", onKey);
  }
  stdout.write(ENTER);
  return close;
}

/** The lines that fit in the window; the worlds that don't are counted. */
function frame(rows: WorldRow[], status: string, problems: string[]): string {
  const height = process.stdout.rows || 24;
  const [headings, ...worlds] = renderTable(rows);
  const space = Math.max(height - 3 - problems.length, 0);
  if (worlds.length > space) {
    const hidden = worlds.splice(Math.max(space - 1, 0));
    worlds.push(
      `${hidden.length} more. Make the window taller, or use --once.`,
    );
  }
  const lines = [status, "", headings, ...worlds, ...problems];
  const body = lines.slice(0, height).map((line) => CLEAR_LINE + line);
  return HOME + body.join("\r\n") + CLEAR_BELOW;
}

/**
 * Shows the worlds until the user quits. The next refresh is planned only after
 * the last one ended, so slow refreshes don't pile up.
 */
export async function watchWorlds(
  load: (stop?: AbortSignal) => Promise<WorldRow[]>,
  intervalSeconds: number,
): Promise<void> {
  // Before the screen opens, so that a wrong token fails like other commands.
  let rows = await load();
  let updated = new Date();
  let failure: string[] = [];

  const stop = new AbortController();
  const draw = () => {
    const status = `Worlds: ${rows.length}. Updated ${updated.toLocaleTimeString()}, every ${intervalSeconds}s. Press q to quit.`;
    process.stdout.write(
      frame(rows, status, [...usageProblem(rows), ...failure]),
    );
  };
  const close = openScreen(() => stop.abort(), draw);
  try {
    draw();
    while (!stop.signal.aborted) {
      const pause = { signal: stop.signal };
      await sleep(intervalSeconds * 1000, undefined, pause).catch(() => {});
      if (stop.signal.aborted) break;
      try {
        rows = await load(stop.signal);
        updated = new Date();
        failure = [];
      } catch (err) {
        failure = [`Refresh failed: ${printable(String(errorMessage(err)))}`];
      }
      if (!stop.signal.aborted) draw();
    }
  } finally {
    close();
  }
}
