import { client } from "@wazootech/client";
import { fetchRetryingServerBusy } from "./retry.js";
import { describeViolations } from "./shacl-violations.js";

export interface GlobalOptions {
  apiUrl?: string;
  token?: string;
  json?: boolean;
}

export function configureClient(options: GlobalOptions) {
  const baseUrl =
    options.apiUrl || process.env.WAZOO_API_URL || "https://api.wazoo.dev";
  const token =
    options.token || process.env.WAZOO_API_TOKEN || process.env.WORLDS_TOKEN;

  client.setConfig({
    baseUrl,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  return { baseUrl, token };
}

export async function fetchWorldsData(
  endpointPath: string,
  method: "GET" | "POST" | "PATCH",
  body?: unknown,
  options?: GlobalOptions,
) {
  const { token } = configureClient(options || {});
  const worldsApiBase = process.env.WORLDS_API_URL || "https://data.wazoo.dev";
  const url = `${worldsApiBase}${endpointPath}`;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const response = await fetchRetryingServerBusy(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!response.ok) {
    const errorText = await response.text();
    const violations = options?.json
      ? undefined
      : describeViolations(errorText);
    if (violations) throw new Error(violations);
    throw new Error(
      `Worlds API request failed [${response.status}]: ${errorText}`,
    );
  }

  const contentType = response.headers.get("content-type");
  if (contentType?.includes("application/json")) {
    return response.json();
  }
  return response.text();
}

export function formatOutput(data: unknown, jsonMode?: boolean) {
  if (jsonMode) {
    console.log(JSON.stringify(data, null, 2));
  } else if (typeof data === "string") {
    console.log(data);
  } else {
    console.dir(data, { depth: null, colors: true });
  }
}

/** The `message` of a thrown value when it carries one, else the value itself. */
export function errorMessage(err: unknown): unknown {
  if (typeof err === "object" && err !== null && "message" in err) {
    return err.message || err;
  }
  return err;
}
