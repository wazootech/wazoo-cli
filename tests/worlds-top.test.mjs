// Runs the built `wazoo worlds top` against a local server.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import process from "node:process";
import { after, before, beforeEach, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath, URL } from "node:url";
import { ago, NO_USAGE, usage, world } from "./worlds-top-replies.mjs";

const bin = fileURLToPath(new URL("../bin/wazoo.js", import.meta.url));
const terminal = new URL("./fake-terminal.mjs", import.meta.url).href;
const LEAVE = "\x1b[?7h\x1b[?25h\x1b[?1049l";

let api;
let url;
const server = createServer(async (request, response) => {
  const id = /^\/v1\/worlds\/([^/]+)\/usage$/.exec(request.url)?.[1];
  api.requests.push(`${request.method} ${request.url}`);
  let status = 200;
  let body;
  if (id === undefined) {
    ({ status = 200, body = { worlds: api.worlds } } = api.list?.() ?? {});
  } else {
    api.open += 1;
    api.mostOpen = Math.max(api.mostOpen, api.open);
    await sleep(api.delay);
    api.open -= 1;
    body = api.usage[id] ?? NO_USAGE;
    if (body.fails) ({ fails: status, ...body } = body);
  }
  response
    .writeHead(status, { "content-type": "application/json" })
    .end(JSON.stringify(body));
});

before(async () => {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  url = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());
beforeEach(() => {
  api = { worlds: [], usage: {}, requests: [], open: 0, mostOpen: 0, delay: 0 };
});

function start(args, { tty = false, rows = 24 } = {}) {
  const child = spawn(
    process.execPath,
    [
      ...(tty ? ["--import", terminal] : []),
      bin,
      "--api-url",
      url,
      "--token",
      "t",
      "worlds",
      "top",
      ...args,
    ],
    { env: { ...process.env, FAKE_ROWS: String(rows) } },
  );
  const run = { child, stdout: "", stderr: "" };
  child.stdout.on("data", (chunk) => (run.stdout += chunk));
  child.stderr.on("data", (chunk) => (run.stderr += chunk));
  run.closed = once(child, "close").then(([code]) => (run.code = code));
  run.shows = async (text) => {
    const end = Date.now() + 15_000;
    while (!run.stdout.includes(text)) {
      if (Date.now() > end || run.code !== undefined) {
        child.kill();
        assert.fail(`never showed ${text}: ${run.stdout}${run.stderr}`);
      }
      await sleep(20);
    }
  };
  return run;
}

async function finish(args, options) {
  const run = start(args, options);
  await run.closed;
  return run;
}

async function rowsOf(args) {
  const { code, stdout, stderr } = await finish(args);
  assert.equal(code, 0, stderr);
  return JSON.parse(stdout).worlds;
}

test("--once --json has every key for every world, with null for unknown", async () => {
  const lastEventTime = "2026-12-01T00:00:00.000Z";
  api.worlds = [
    world("w_1", { displayName: "Quiet" }),
    world("w_2", {
      state: "DELETED",
      expireTime: "2026-12-30T00:00:00.000Z",
      updateTime: undefined,
    }),
  ];
  api.usage.w_2 = usage(85, "WARN", [
    { metric: "OLD", createTime: "2026-11-01T00:00:00.000Z" },
    { metric: "QUERIES", createTime: lastEventTime },
  ]);
  assert.deepEqual(await rowsOf(["--once", "--json"]), [
    {
      id: "w_2",
      displayName: "w_2",
      state: "DELETED",
      expireTime: "2026-12-30T00:00:00.000Z",
      updateTime: null,
      quotaState: "WARN",
      quotaUsagePercent: 85,
      lastEventTime,
      lastEventMetric: "QUERIES",
      usageError: null,
    },
    {
      id: "w_1",
      displayName: "Quiet",
      state: "ACTIVE",
      expireTime: null,
      updateTime: "2026-01-02T03:04:05.000Z",
      quotaState: null,
      quotaUsagePercent: null,
      lastEventTime: null,
      lastEventMetric: null,
      usageError: null,
    },
  ]);
});

test("output that is not a terminal is JSON, once, and only reads", async () => {
  api.worlds = [world("w_1")];
  for (const args of [[], ["--once"], ["--json"]]) {
    assert.equal((await rowsOf(args)).length, 1);
  }
  const round = ["GET /v1/worlds", "GET /v1/worlds/w_1/usage"];
  assert.deepEqual(api.requests, [...round, ...round, ...round]);
});

test("shows every world of a long list, with few usage calls at a time", async () => {
  api.worlds = Array.from({ length: 60 }, (_, i) => world(`w_${i}`));
  api.delay = 20;
  const rows = await rowsOf(["--json"]);
  assert.equal(new Set(rows.map((row) => row.id)).size, 60);
  assert.equal(api.requests.length, 61);
  assert.ok(api.mostOpen > 1 && api.mostOpen <= 5, `${api.mostOpen} at once`);
});

test("a failing usage call marks its row and leaves the rest working", async () => {
  api.worlds = [world("w_bad"), world("w_good")];
  api.usage.w_bad = { fails: 500, error: { message: "oops\x1b[2J" } };
  api.usage.w_good = usage(42);
  const [good, bad] = await rowsOf(["--json"]);
  assert.equal(good.quotaUsagePercent, 42);
  assert.match(bad.usageError, /\[500\]: oops/);
  assert.equal(bad.quotaUsagePercent, null);

  const { code, stdout } = await finish(["--once"], { tty: true });
  assert.equal(code, 0);
  assert.match(stdout, /^w_good +ACTIVE +OK 42% +unknown /m);
  assert.match(stdout, /^w_bad +ACTIVE +failed +failed +\d+d ago +w_bad$/m);
  assert.match(stdout, /Usage failed for 1 of 2 worlds: .*\[500\]: oops\?\[2J/);
});

test("usage that can't be reached is a failed row, not zero", async () => {
  const error = { code: "USAGE_UNAVAILABLE", message: "Usage is unavailable" };
  api.worlds = [world("w_1"), world("w_2")];
  api.usage.w_1 = { fails: 502, error };
  const { code, stdout } = await finish(["--once"], { tty: true });
  assert.equal(code, 0);
  assert.match(stdout, /^w_1 +ACTIVE +failed +failed /m);
  assert.match(stdout, /^w_2 +ACTIVE +unknown +unknown /m);
  assert.match(stdout, /\[502\]: Usage is unavailable/);
  const [row] = await rowsOf([]);
  assert.equal(row.quotaUsagePercent, null);
  assert.equal(row.quotaState, null);
  assert.match(row.usageError, /\[502\]/);
});

test("no usage data shows as unknown, never as 0% or idle", async () => {
  api.worlds = [world("w_1", { displayName: "Notes", updateTime: ago(7300) })];
  const { stdout } = await finish(["--once"], { tty: true });
  assert.match(stdout, /^NAME +STATE +QUOTA +LAST ACTIVITY +DETAILS CHANGED/);
  assert.match(stdout, /^Notes +ACTIVE +unknown +unknown +2h ago +w_1$/m);
  // A limit without recorded usage is not a measurement either.
  api.usage.w_1 = { ...NO_USAGE, quota: usage(0).quota };
  assert.equal((await rowsOf([]))[0].quotaUsagePercent, null);
  // Recorded usage that is less than 1% of the limit is.
  api.usage.w_1 = usage(0);
  assert.equal((await rowsOf([]))[0].quotaUsagePercent, 0);
});

test("odd usage replies never break the table", async () => {
  const odd = [
    [],
    {},
    { usage: null, quota: null },
    { usage: { total: {}, events: "none" }, quota: { limits: [null] } },
    { usage: { events: [null, { createTime: "soon" }] }, quota: "OK" },
    { usage: [], quota: { state: 3, usagePercent: "90", limits: 1 } },
    { quota: { usagePercent: -5 } },
  ];
  api.worlds = odd.map((_, i) => world(`w_${i}`));
  odd.forEach((reply, i) => (api.usage[`w_${i}`] = reply));
  const { code, stdout } = await finish(["--once"], { tty: true });
  assert.equal(code, 0);
  const lines = stdout.match(/^w_\d +ACTIVE +unknown +unknown +\d+d ago/gm);
  assert.equal(lines?.length, odd.length, stdout);
});

test("--sort orders by quota, last change or name, unknown last", async () => {
  api.worlds = [
    world("w_1", { displayName: "b", updateTime: ago(5) }),
    world("w_2", { displayName: "c", updateTime: undefined }),
    world("w_3", { displayName: "a", updateTime: ago(60) }),
  ];
  api.usage = { w_1: usage(10), w_2: usage(90, "WARN") };
  const order = async (...args) =>
    (await rowsOf(args)).map((row) => row.displayName).join("");
  assert.equal(await order(), "cba");
  assert.equal(await order("--sort", "quota"), "cba");
  assert.equal(await order("--sort", "updated"), "bac");
  assert.equal(await order("--sort", "name"), "abc");
});

test("text from the API can't control the terminal", async () => {
  const displayName = "a\x1b]0;title\x07\x9b2J\r\nb‮c";
  api.worlds = [
    world("w_1", { displayName, state: "DELETED", expireTime: ago(0) }),
  ];
  const table = await finish(["--once"], { tty: true });
  assert.match(table.stdout, /^a\?\]0;title\?\?2J\?\?b\?c +DELETED, purge \d/m);
  const json = await finish(["--json"]);
  // eslint-disable-next-line no-control-regex -- control characters are the point
  assert.doesNotMatch(json.stdout, /[\x00-\x09\x0b-\x1f\x7f-\x9f]/);
  assert.equal(JSON.parse(json.stdout).worlds[0].displayName, displayName);
});

test("fails like other commands when the list fails, without opening a screen", async () => {
  api.list = () => ({ status: 401, body: { error: { message: "No\x1b[2J" } } });
  for (const tty of [true, false]) {
    const { code, stdout, stderr } = await finish([], { tty });
    assert.equal(code, 1);
    assert.equal(stdout, "");
    assert.match(stderr, /^Failed to list worlds: .*\[401\]: No\?\[2J\n$/);
  }
  api.list = () => ({ body: {} });
  assert.match((await finish([])).stderr, /has no list of worlds/);
});

test("--interval has a floor and a ceiling", async () => {
  for (const value of ["4.9", "0", "-1", "x", "1e9"]) {
    const { code, stderr } = await finish([`--interval=${value}`]);
    assert.equal(code, 1);
    assert.match(stderr, /from 5 to 3600/);
  }
  assert.deepEqual(api.requests, []);
});

for (const [name, key] of [
  ["q", "q"],
  ["Ctrl+C", "\x03"],
]) {
  test(`${name} quits and restores the terminal`, async () => {
    api.worlds = Array.from({ length: 9 }, (_, i) => world(`w_${i}`));
    const run = start([], { tty: true, rows: 8 });
    await run.shows("Press q to quit");
    await run.shows("w_3");
    // eslint-disable-next-line no-control-regex -- the screen clears each line
    assert.match(run.stdout, /\r\n\x1b\[K5 more\. Make the window taller/);
    assert.ok(!run.stdout.includes(LEAVE));
    run.child.stdin.write(key);
    await run.closed;
    assert.equal(run.code, 0);
    assert.ok(run.stdout.startsWith("\x1b[?1049h\x1b[?25l\x1b[?7l"));
    assert.ok(run.stdout.endsWith(LEAVE));
    assert.equal(run.stderr, "raw=true;raw=false;");
  });
}

test(
  "a kill signal restores the terminal",
  { skip: process.platform === "win32" && "Windows has no signals to catch" },
  async () => {
    const run = start([], { tty: true });
    await run.shows("Press q to quit");
    run.child.kill("SIGTERM");
    await run.closed;
    assert.ok(run.stdout.endsWith(LEAVE));
    assert.equal(run.stderr, "raw=true;raw=false;");
  },
);

test("a failed refresh keeps the last table, and quitting ends a slow one", async () => {
  api.worlds = [world("w_kept")];
  const run = start(["--interval", "5"], { tty: true });
  await run.shows("w_kept");
  api.list = () => ({ status: 503, body: { error: { message: "later" } } });
  await run.shows("Refresh failed: Wazoo API request failed [503]: later");
  const screen = run.stdout.slice(run.stdout.lastIndexOf("\x1b[H"));
  assert.match(screen, /w_kept/);

  // The next round hangs. No other one starts, and q doesn't wait for it.
  api.list = undefined;
  api.delay = 7000;
  api.requests = [];
  while (api.open === 0) await sleep(20);
  await sleep(5500);
  assert.equal(api.requests.length, 2);
  run.child.stdin.write("q");
  await run.closed;
  assert.equal(api.open, 1);
  assert.equal(run.code, 0);
  assert.ok(run.stdout.endsWith(LEAVE));
});
