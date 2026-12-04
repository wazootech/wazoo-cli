/** What a `@wazootech/client` call resolves to. It doesn't throw on failure. */
interface ApiResult<T> {
  data?: T;
  error?: unknown;
  response?: Response;
}

/**
 * Returns the data of a platform API call, and throws when the call failed, so
 * that the command prints the reason and exits with code 1.
 */
export function apiData<T>(result: ApiResult<T>): T | undefined {
  const { data, error, response } = result;
  if (error === undefined && response?.ok) return data;
  const reason = describeError(error);
  throw new Error(
    response
      ? `Wazoo API request failed [${response.status}]: ${reason}`
      : `Could not reach the Wazoo API: ${reason}`,
  );
}

/** The message of an API error body or a thrown value, else its JSON. */
function describeError(error: unknown): string {
  if (typeof error === "string" && error !== "") return error;
  if (typeof error !== "object" || error === null) return "no details";
  // `fetch failed` says nothing; its cause names the address and the reason.
  if (error instanceof Error && error.cause) {
    const { message, code } = error.cause as {
      message?: string;
      code?: string;
    };
    return message || code || error.message;
  }
  if ("message" in error && typeof error.message === "string") {
    return error.message;
  }
  if ("error" in error) return describeError(error.error);
  const json = JSON.stringify(error);
  return json === "{}" ? "no details" : json;
}
