// Runs the built command against a local server. A script that calls `wazoo`
// can only trust it when a failed request gives a non-zero exit code.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import process from "node:process";
import { after, before, test } from "node:test";
import { fileURLToPath, URL } from "node:url";

const bin = fileURLToPath(new URL("../bin/wazoo.js", import.meta.url));
const json = { "content-type": "application/json" };
let reply;
const server = createServer((_request, response) => {
  response.writeHead(reply.status, reply.headers).end(reply.body);
});
let url;

before(async () => {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  url = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

async function wazoo(args, apiUrl = url) {
  const child = spawn(process.execPath, [
    bin,
    "--api-url",
    apiUrl,
    "--token",
    "t",
    ...args,
  ]);
  const output = { stdout: "", stderr: "" };
  child.stdout.on("data", (chunk) => (output.stdout += chunk));
  child.stderr.on("data", (chunk) => (output.stderr += chunk));
  const [code] = await once(child, "close");
  return { code, ...output };
}

const COMMANDS = [
  ["health"],
  ["tokens", "list"],
  ["tokens", "create", "--name", "n"],
  ["usage", "w_1"],
  ["worlds", "list"],
  ["worlds", "get", "w_1"],
  ["worlds", "create", "--name", "n"],
];

for (const command of COMMANDS) {
  for (const flags of [[], ["--json"]]) {
    const args = [...flags, ...command];
    test(`${args.join(" ")} fails with the API's reason`, async () => {
      const body = { error: { code: "NOT_FOUND", message: "No such thing" } };
      reply = { status: 404, headers: json, body: JSON.stringify(body) };
      const { code, stdout, stderr } = await wazoo(args);
      assert.equal(code, 1);
      assert.match(stderr, /\[404\]: No such thing/);
      assert.equal(stdout, "");
    });
  }
}

test("a plain-text or empty error still fails", async () => {
  reply = {
    status: 500,
    headers: { "content-type": "text/plain" },
    body: "oops",
  };
  const text = await wazoo(["worlds", "list"]);
  assert.equal(text.code, 1);
  assert.match(text.stderr, /\[500\]: oops/);
  reply = { status: 502, headers: {}, body: "" };
  const empty = await wazoo(["worlds", "list"]);
  assert.equal(empty.code, 1);
  assert.match(empty.stderr, /\[502\]: no details/);
});

test("a failed connection fails and says why", async () => {
  const closed = createServer().listen(0, "127.0.0.1");
  await once(closed, "listening");
  const { port } = closed.address();
  closed.close();
  await once(closed, "close");
  const result = await wazoo(["worlds", "list"], `http://127.0.0.1:${port}`);
  assert.equal(result.code, 1);
  assert.match(result.stderr, /Could not reach the Wazoo API: .*ECONNREFUSED/);
});

test("a successful request prints its data and exits with 0", async () => {
  const data = { worlds: [{ id: "w_1" }] };
  reply = { status: 200, headers: json, body: JSON.stringify(data) };
  const { code, stdout } = await wazoo(["--json", "worlds", "list"]);
  assert.equal(code, 0);
  assert.deepEqual(JSON.parse(stdout), data);
});
