// A busy Worlds API answers 503 SERVER_BUSY before running the request, so the
// CLI sends it once more after Retry-After. Nothing else is retried.
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { fetchRetryingServerBusy, retryAfterMs } from "../dist/retry.js";

const { Response } = globalThis;
const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

function busy(retryAfter = "0") {
  return new Response(
    JSON.stringify({ error: { code: "SERVER_BUSY", message: "busy" } }),
    { status: 503, headers: { "Retry-After": retryAfter } },
  );
}

function stubFetch(replies) {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    return replies.shift()();
  };
  return calls;
}

const init = { method: "POST", body: '{"query":"INSERT DATA {}"}' };

test("retries a SERVER_BUSY request once with the same body", async () => {
  const calls = stubFetch([busy, () => new Response("{}", { status: 200 })]);
  const response = await fetchRetryingServerBusy("http://w/sparql", init);
  assert.equal(response.status, 200);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].init.body, init.body);
});

test("returns a second SERVER_BUSY instead of retrying again", async () => {
  const calls = stubFetch([busy, busy]);
  const response = await fetchRetryingServerBusy("http://w/sparql", init);
  assert.equal(response.status, 503);
  assert.equal(calls.length, 2);
});

for (const [name, reply] of [
  ["a 503 without SERVER_BUSY", () => new Response("down", { status: 503 })],
  [
    "a 503 with another code",
    () => new Response('{"error":{"code":"OTHER"}}', { status: 503 }),
  ],
  [
    "a 429",
    () =>
      new Response('{"error":{"code":"RATE_LIMITED"}}', {
        status: 429,
        headers: { "Retry-After": "0" },
      }),
  ],
  ["a 500", () => new Response("{}", { status: 500 })],
]) {
  test(`does not retry ${name}`, async () => {
    const calls = stubFetch([reply, () => new Response("{}")]);
    const response = await fetchRetryingServerBusy("http://w/sparql", init);
    assert.notEqual(response.status, 200);
    assert.equal(calls.length, 1);
  });
}

test("caps Retry-After at five seconds and defaults to one", () => {
  assert.equal(retryAfterMs("1"), 1000);
  assert.equal(retryAfterMs("0"), 0);
  assert.equal(retryAfterMs("60"), 5000);
  assert.equal(retryAfterMs("-3"), 0);
  assert.equal(retryAfterMs(null), 1000);
  assert.equal(retryAfterMs("Wed, 21 Oct 2026 07:28:00 GMT"), 1000);
});
