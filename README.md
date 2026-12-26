# Wazoo CLI

Official Command-Line Interface (`wazoo`) for the **Wazoo Platform** — Neuro-symbolic infrastructure for AI agents.

## When to use it

Use `wazoo` to manage worlds and tokens, and to read or write their data from a terminal, a script, or a coding agent that can run shell commands. For other cases:

- **TypeScript code:** [`@wazootech/client`](https://www.npmjs.com/package/@wazootech/client) manages worlds and tokens, and [`@wazootech/worlds-client`](https://www.npmjs.com/package/@wazootech/worlds-client) works with a world's data.
- **Agents that support MCP and only need to read:** the [Wazoo MCP server](https://docs.wazoo.dev/integrations/agents-skills-mcp#use-the-mcp-server).

## Installation

Install it globally with npm (Node.js 22 or newer):

```bash
npm install -g @wazootech/cli
wazoo --help
```

Or run it without installing:

```bash
npx @wazootech/cli --help
```

To run it from a clone instead, with [pnpm](https://pnpm.io/installation):

```bash
git clone https://github.com/wazootech/wazoo-cli.git
cd wazoo-cli
pnpm install
pnpm run build
node bin/wazoo.js --help
```

## Quickstart

```bash
# Check service health
wazoo health

# Set authentication token
export WAZOO_API_TOKEN="wzp_..."

# List worlds
wazoo worlds list

# Create a world; its server-minted ID has the form w_<ULID>
wazoo worlds create --name "Project Context"
export WORLD_ID="<id from the response>"
wazoo worlds get "$WORLD_ID"

# Record who writes each fact, then look up one subject.
# These call the world directly, so they need a world token (wzw_...).
export WORLD_TOKEN="wzw_..."
wazoo worlds update "$WORLD_ID" --provenance on --token "$WORLD_TOKEN"
wazoo worlds import "$WORLD_ID" --file cars.ttl --source crm-sync --token "$WORLD_TOKEN"
wazoo worlds provenance "$WORLD_ID" --subject urn:car --token "$WORLD_TOKEN"

# Keep SHACL shapes in the world, and writes that break them are refused.
# The shapes go in the graph https://schema.wazoo.dev/ShapesGraph, here from a TriG file.
wazoo worlds import "$WORLD_ID" --file shapes.trig --token "$WORLD_TOKEN"
wazoo worlds update "$WORLD_ID" --shacl off --token "$WORLD_TOKEN"  # store writes unchecked

# View a world's current usage & limits
wazoo usage "$WORLD_ID" --json
```

## Export a world

`wazoo worlds export` prints every fact stated in a world, or fails with exit code 1.

```bash
wazoo worlds export "$WORLD_ID" --format nquads --token "$WORLD_TOKEN" > backup.nq
wazoo worlds export "$WORLD_ID" --format turtle --limit 10 --token "$WORLD_TOKEN"
```

- **Formats:** `json` (the default), `nquads`, `ntriples`, `turtle`, `trig`, `jsonld` and `text`, or a content type such as `text/turtle`.
- **For a backup, use `nquads`.** `json` leaves out datatypes and languages, `ntriples` can't hold named graphs, and `text` holds only facts with `http://schema.org/text` or `https://schema.org/text`.
- **`--limit`** exports at most that many facts. A note on standard error says when it left facts out.
- Facts that the world inferred are not exported.

## Watch your worlds

`wazoo worlds top` shows all your worlds in a table that refreshes until you press `q` or Ctrl+C. It only reads.

```bash
wazoo worlds top                              # refresh 10 seconds after the last one ended
wazoo worlds top --interval 30 --sort updated # sort by quota (default), updated or name
wazoo worlds top --once                       # print the table and exit
wazoo worlds top --once --json                # the same as JSON, for scripts
```

Output that is not a terminal, such as a pipe, is always JSON. Each world has the same keys every time, and `null` means unknown.

- **Quota and last activity** come from recorded usage. The platform doesn't record usage by itself yet, so expect `unknown` in both columns for now. Unknown doesn't mean zero or idle.
- **Details changed** (`updateTime`) is when the world was created, renamed, moved, suspended, resumed, deleted or restored, or its subscription was cancelled. Writing data doesn't change it, and neither does `wazoo worlds update`.
- **`failed`** means that the usage request for that world failed. The other rows still work, and the exit code is still 0. In JSON, `usageError` has the reason.

A token needs the `worlds.read` and `usage.read` scopes. Each refresh makes one request for the list and one per world, at most 5 at a time, and the shortest interval is 5 seconds.

## Global Flags

- `--api-url <url>`: Override the default API URL (`https://api.wazoo.dev` or `WAZOO_API_URL`). It covers `health`, `tokens`, `usage`, and `worlds list`, `get`, `create` and `top`. The other `worlds` commands call the world directly at `https://data.wazoo.dev`; set `WORLDS_API_URL` to change that.
- `--token <token>`: Set API auth token (or set `WAZOO_API_TOKEN` / `WORLDS_TOKEN` environment variable).
- `--json`: Format command output as structured JSON.

A command that fails prints the reason to standard error and exits with code 1.
