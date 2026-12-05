/** MAX_RETRY_AFTER_SECONDS caps how long a busy server can make us wait. */
export const MAX_RETRY_AFTER_SECONDS = 5;

/**
 * retryAfterMs reads a Retry-After header given in seconds, capped at
 * MAX_RETRY_AFTER_SECONDS. A missing or unreadable value waits one second.
 */
export function retryAfterMs(header: string | null): number {
  const seconds = Number(header ?? "");
  if (header === null || header.trim() === "" || !Number.isFinite(seconds)) {
    return 1000;
  }
  return Math.min(Math.max(seconds, 0), MAX_RETRY_AFTER_SECONDS) * 1000;
}

/**
 * isServerBusy tells whether a response is the Worlds API's 503 SERVER_BUSY.
 * The API sends it before the request runs, so nothing was read or written.
 */
export async function isServerBusy(response: Response): Promise<boolean> {
  if (response.status !== 503) return false;
  try {
    const body: unknown = await response.clone().json();
    if (typeof body !== "object" || body === null || !("error" in body)) {
      return false;
    }
    const error: unknown = body.error;
    return (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "SERVER_BUSY"
    );
  } catch {
    return false;
  }
}

/**
 * fetchRetryingServerBusy sends a request and, when the Worlds API answers 503
 * SERVER_BUSY, sends it once more after Retry-After. Retrying is safe for any
 * method because SERVER_BUSY means the request did not run. Every other
 * response, including a second SERVER_BUSY, is returned as it is.
 */
export async function fetchRetryingServerBusy(
  url: string,
  init: RequestInit,
): Promise<Response> {
  const response = await fetch(url, init);
  if (!(await isServerBusy(response))) return response;
  const delay = retryAfterMs(response.headers.get("retry-after"));
  await new Promise((resolve) => setTimeout(resolve, delay));
  return fetch(url, init);
}
