// Runs the built command with output piped, as a script would: --version and
// errors must print plain, one-line output and exit with the right code.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import process from "node:process";
import { after, before, test } from "node:test";
import { fileURLToPath, URL } from "node:url";

const bin = fileURLToPath(new URL("../bin/wazoo.js", import.meta.url));
const pkg = new URL("../package.json", import.meta.url);
const { version } = JSON.parse(readFileSync(pkg, "utf8"));
let requests = [];
const server = createServer(async (request, response) => {
  let body = "";
  for await (const chunk of request) body += chunk;
  requests.push(JSON.parse(body));
  response.writeHead(200, { "content-type": "application/json" }).end("{}");
});
let url;

before(async () => {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  url = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

async function wazoo(args) {
  // Worlds commands read WORLDS_API_URL; keep every request on the local server.
  const env = { ...process.env, WORLDS_API_URL: url };
  const child = spawn(process.execPath, [bin, ...args], { env });
  const output = { stdout: "", stderr: "" };
  child.stdout.on("data", (chunk) => (output.stdout += chunk));
  child.stderr.on("data", (chunk) => (output.stderr += chunk));
  const [code] = await once(child, "close");
  return { code, ...output };
}

const api = () => ["--api-url", url, "--token", "t"];

test("--version prints only the version", async () => {
  const { code, stdout } = await wazoo(["--version"]);
  assert.equal(code, 0);
  assert.equal(stdout, `${version}\n`);
});

test("piped help and unknown flags print no banner", async () => {
  const help = await wazoo(["--help"]);
  assert.equal(help.code, 0);
  assert.match(help.stdout, /^Usage: wazoo/);
  assert.ok(!help.stdout.includes("\u001b["), "no ANSI color codes");
  const unknown = await wazoo(["--nope"]);
  assert.equal(unknown.code, 1);
  assert.equal(unknown.stdout, "");
});

for (const command of ["import", "sparql"]) {
  test(`worlds ${command} -f with a missing file fails in one line`, async () => {
    const args = ["worlds", command, "w_1", "-f", "missing.ttl"];
    const { code, stdout, stderr } = await wazoo([...api(), ...args]);
    assert.equal(code, 1);
    assert.equal(stdout, "");
    assert.match(stderr, /^Error: could not read missing\.ttl: ENOENT: .*\n$/);
  });
}

for (const limit of ["abc", "0", "500", "2.5"]) {
  test(`worlds search --limit ${limit} is rejected before any request`, async () => {
    requests = [];
    const args = ["worlds", "search", "w_1", "-q", "x", "--limit", limit];
    const { code, stderr } = await wazoo([...api(), ...args]);
    assert.equal(code, 1);
    assert.match(stderr, /Must be a whole number from 1 to 100\.\n$/);
    assert.equal(stderr.trim().split("\n").length, 1);
    assert.equal(requests.length, 0);
  });
}

test("worlds search sends a valid --limit as a number", async () => {
  requests = [];
  const args = ["worlds", "search", "w_1", "-q", "x", "--limit", "7"];
  const { code } = await wazoo([...api(), "--json", ...args]);
  assert.equal(code, 0);
  assert.deepEqual(
    requests.map((body) => body.limit),
    [7],
  );
});
