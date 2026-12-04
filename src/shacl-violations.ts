interface ShaclViolation {
  focusNode: string;
  path?: string;
  value?: string;
  message: string;
}

/**
 * describeViolations lists what a write refused by the world's SHACL shapes got
 * wrong, one line each. Undefined when the response is about something else.
 */
export function describeViolations(responseText: string): string | undefined {
  let error: {
    violationCount?: number;
    violations?: ShaclViolation[];
  };
  try {
    error = JSON.parse(responseText).error;
  } catch {
    return undefined;
  }
  const violations = error?.violations;
  if (!Array.isArray(violations)) return undefined;
  const total = error.violationCount ?? violations.length;
  const lines = violations.map(({ focusNode, path, value, message }) => {
    const found = value === undefined ? "" : ` (found ${value})`;
    return `  • ${[focusNode, path].filter(Boolean).join("  ")}: ${message}${found}`;
  });
  const more = total - violations.length;
  if (more > 0) lines.push(`  … and ${more} more`);
  return [
    `nothing was written, because it breaks the world's SHACL shapes in ${total} ${total === 1 ? "place" : "places"}:`,
    ...lines,
  ].join("\n");
}
