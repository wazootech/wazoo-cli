// An export without --limit is the whole world or a failure that prints no
// document, and one with --limit says on stderr when it left facts out.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, openSync } from "node:fs";
import process from "node:process";
import { after, before, beforeEach, test } from "node:test";
import { fileURLToPath, URL } from "node:url";
import { EXPORT_FORMATS } from "../dist/commands/worlds/export-formats.js";
import { countFacts, exportServer, FACTS } from "./fake-export-server.mjs";

const bin = fileURLToPath(new URL("../bin/wazoo.js", import.meta.url));
const state = { behavior: "ok", requests: [] };
const server = exportServer(state);
let url;

before(async () => {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  url = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());
beforeEach(() => {
  state.behavior = "ok";
  state.requests = [];
});

function start(args, stdout = "pipe") {
  const env = { ...process.env, WORLDS_API_URL: url };
  return spawn(process.execPath, [bin, "--token", "t", ...args], {
    env,
    stdio: ["ignore", stdout, "pipe"],
  });
}

async function finish(child) {
  const output = { stdout: "", stderr: "" };
  child.stdout?.on("data", (chunk) => (output.stdout += chunk));
  child.stderr.on("data", (chunk) => (output.stderr += chunk));
  const [code] = await once(child, "close");
  return { code, ...output };
}

const run = (...args) => finish(start(["worlds", "export", "w_1", ...args]));

for (const [type, names] of Object.entries(EXPORT_FORMATS)) {
  test(`${type}: without --limit, the whole world is exported`, async () => {
    const { code, stdout, stderr } = await run("--format", type);
    assert.equal(code, 0);
    assert.equal(countFacts(type, stdout), FACTS);
    assert.doesNotMatch(stderr, /left facts out/);
  });

  test(`${type}: a server that sends only a part is a failure`, async () => {
    state.behavior = "capped";
    const { code, stdout, stderr } = await run("--format", type);
    assert.equal(code, 1);
    assert.equal(stdout, "");
    assert.match(stderr, /sent only a part of the world .* --format.*nquads/);
  });

  for (const behavior of ["incomplete", "cut"]) {
    test(`${type}: a download that ends ${behavior} prints no document`, async () => {
      state.behavior = behavior;
      const { code, stdout, stderr } = await run("--format", type);
      assert.equal(code, 1);
      assert.equal(stdout, "");
      assert.match(stderr, /nothing was exported/);
    });
  }

  test(`${type}: accepts ${names.join(", ")}`, async () => {
    for (const name of [...names, names[0].toUpperCase(), type]) {
      const { code } = await run("--format", name, "--limit", "1");
      assert.equal(code, 0, name);
      assert.equal(state.requests.at(-1).get("format"), type, name);
    }
  });

  test(`${type}: --limit says on stderr that facts were left out`, async () => {
    const { code, stdout, stderr } = await run("--format", type, "-l", "100");
    assert.equal(code, 0);
    assert.equal(countFacts(type, stdout), 100);
    assert.match(stderr, /^Note: --limit 100 left facts out/);
  });
}

test("--limit prints no note when nothing was left out", async () => {
  const { code, stderr } = await run("--limit", String(FACTS));
  assert.equal(code, 0);
  assert.equal(stderr, "");
});

test("the text format says that it holds only text facts", async () => {
  const { stderr } = await run("--format", "text");
  assert.match(stderr, /only facts with http:\/\/schema\.org\/text or https:\/\/schema\.org\/text\./);
});

test("--json prints other formats as one JSON string", async () => {
  const args = ["--json", "worlds", "export", "w_1", "--format", "nq"];
  const { code, stdout } = await finish(start(args));
  assert.equal(code, 0);
  assert.equal(countFacts("application/n-quads", JSON.parse(stdout)), FACTS);
});

test("an unknown --format is rejected before any request", async () => {
  const { code, stdout, stderr } = await run("--format", "rdfxml");
  assert.equal(code, 1);
  assert.equal(stdout, "");
  assert.match(
    stderr,
    /Use json, nquads, ntriples, turtle, trig, jsonld, text/,
  );
  assert.equal(state.requests.length, 0);
});

for (const limit of ["abc", "0", "-1", "2.5", ""]) {
  test(`--limit '${limit}' is rejected before any request`, async () => {
    const { code, stderr } = await run(`--limit=${limit}`);
    assert.equal(code, 1);
    assert.match(stderr, /Must be a whole number of at least 1\.\n$/);
    assert.equal(state.requests.length, 0);
  });
}

test("the help lists every format", async () => {
  const { stdout } = await run("--help");
  for (const [type, names] of Object.entries(EXPORT_FORMATS)) {
    assert.ok(stdout.includes(`${names.join(", ")} `), names.join(", "));
    assert.ok(stdout.includes(type), type);
  }
});

test("a reader that stops early is not a failure", async () => {
  const child = start(["worlds", "export", "w_1"]);
  child.stdout.destroy();
  const { code, stderr } = await finish(child);
  assert.equal(code, 0);
  assert.equal(stderr, "");
});

const full = "/dev/full";
test("a full disk is a failure", { skip: !existsSync(full) }, async () => {
  const child = start(["worlds", "export", "w_1"], openSync(full, "w"));
  const { code, stderr } = await finish(child);
  assert.equal(code, 1);
  assert.match(stderr, /^Failed to export world 'w_1': ENOSPC/);
});
