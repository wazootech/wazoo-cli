import type { WorldRow } from "./top-rows.js";

const HEADINGS = [
  "NAME",
  "STATE",
  "QUOTA",
  "LAST ACTIVITY",
  "DETAILS CHANGED",
  "ID",
];
const MAX_CELL = 40;

/**
 * Text from the API with everything a terminal could act on replaced: control
 * characters, invisible and direction-changing ones, and line separators. The
 * two joiners stay, because emoji and some scripts need them.
 */
export function printable(value: string): string {
  return value.replace(/(?![\u200c\u200d])[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, "?");
}

/** JSON.stringify leaves DEL and the C1 controls, such as CSI, as they are. */
export function printableJson(value: unknown): string {
  return JSON.stringify(value, null, 2).replace(
    /[\u007f-\u009f]/g,
    (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );
}

const ZERO_WIDTH = /[\p{M}‌‍]/u;
const DOUBLE_WIDTH =
  /[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}\p{Emoji_Presentation}]/u;

/** The columns a character takes in most terminals. */
function charWidth(char: string): number {
  if (ZERO_WIDTH.test(char)) return 0;
  return DOUBLE_WIDTH.test(char) ? 2 : 1;
}

function width(value: string): number {
  return [...value].reduce((sum, char) => sum + charWidth(char), 0);
}

function shorten(value: string): string {
  if (width(value) <= MAX_CELL) return value;
  let short = "";
  for (const char of value) {
    if (width(short + char) > MAX_CELL - 3) break;
    short += char;
  }
  return `${short}...`;
}

function age(date: string | null): string {
  if (date === null) return "unknown";
  const seconds = Math.floor((Date.now() - Date.parse(date)) / 1000);
  if (seconds < 1) return "now";
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

function state(row: WorldRow): string {
  const name = row.state ?? "unknown";
  if (name !== "DELETED") return name;
  return `${name}, purge ${row.expireTime?.slice(0, 10) ?? "date unknown"}`;
}

function quota(row: WorldRow): string {
  if (row.usageError !== null) return "failed";
  if (row.quotaUsagePercent === null) return row.quotaState ?? "unknown";
  return `${row.quotaState ?? "unknown"} ${Math.floor(row.quotaUsagePercent)}%`;
}

function activity(row: WorldRow): string {
  if (row.usageError !== null) return "failed";
  const metric =
    row.lastEventMetric === null ? "" : ` (${row.lastEventMetric})`;
  return age(row.lastEventTime) + metric;
}

/** The headings and one line per world. */
export function renderTable(rows: WorldRow[]): string[] {
  if (rows.length === 0) return ["No worlds."];
  const table = [
    HEADINGS,
    ...rows.map((row) =>
      [
        row.displayName ?? "unknown",
        state(row),
        quota(row),
        activity(row),
        age(row.updateTime),
        row.id,
      ].map((cell) => shorten(printable(cell))),
    ),
  ];
  const widths = HEADINGS.map((_, column) =>
    Math.max(...table.map((cells) => width(cells[column]))),
  );
  return table.map((cells) =>
    cells
      .map((cell, column) => cell + " ".repeat(widths[column] - width(cell)))
      .join("  ")
      .trimEnd(),
  );
}

/** Says why usage calls failed, with the first reason; nothing if none did. */
export function usageProblem(rows: WorldRow[]): string[] {
  const reasons = rows.flatMap((row) => row.usageError ?? []);
  if (reasons.length === 0) return [];
  return [
    `Usage failed for ${reasons.length} of ${rows.length} worlds: ${printable(reasons[0])}`,
  ];
}
