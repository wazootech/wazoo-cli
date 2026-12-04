export interface UsageSummary {
  quotaState: string | null;
  quotaUsagePercent: number | null;
  lastEventTime: string | null;
  lastEventMetric: string | null;
}

/** The value when it is text with something in it, else null. */
export function text(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

/** The value when it is a date, else null. */
export function time(value: unknown): string | null {
  const date = text(value);
  return date !== null && !Number.isNaN(Date.parse(date)) ? date : null;
}

function fields(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? { ...value } : {};
}

function items(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.map(fields) : [];
}

/**
 * Reads a usage reply without trusting its shape: what is missing or odd is
 * null.
 *
 * The API answers "OK, 0%" for a world that has no limits or no recorded usage.
 * That is the absence of a measurement, not a quiet world, so it is null too.
 */
export function readUsage(reply: unknown): UsageSummary {
  const usage = fields(fields(reply).usage);
  const quota = fields(fields(reply).quota);

  const percent = quota.usagePercent;
  const quotaUsagePercent =
    typeof percent === "number" && Number.isFinite(percent) && percent >= 0
      ? percent
      : null;
  const quotaState = text(quota.state);
  const recorded = new Set(items(usage.total).map((total) => total.metric));
  const measured =
    (quotaState ?? "OK") !== "OK" ||
    (quotaUsagePercent ?? 0) > 0 ||
    items(quota.limits).some((limit) => recorded.has(limit.metric));

  const [latest] = items(usage.events)
    .filter((event) => time(event.createTime) !== null)
    .sort(
      (a, b) =>
        Date.parse(String(b.createTime)) - Date.parse(String(a.createTime)),
    );

  return {
    quotaState: measured ? quotaState : null,
    quotaUsagePercent: measured ? quotaUsagePercent : null,
    lastEventTime: time(latest?.createTime),
    lastEventMetric: text(latest?.metric),
  };
}
