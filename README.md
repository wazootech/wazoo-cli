# Wazoo CLI

Official Command-Line Interface (`wazoo`) for the **Wazoo Platform** — Neuro-symbolic infrastructure for AI agents.

## Installation

The CLI isn't published as a package yet, so don't install one with a similar name. Run it from this repository, with Node.js and [pnpm](https://pnpm.io/installation):

```bash
git clone https://github.com/wazootech/wazoo-cli.git
cd wazoo-cli
pnpm install
pnpm run build
node bin/wazoo.js --help
```

The examples below write `wazoo` for `node bin/wazoo.js`. In Bash, `alias wazoo="node $PWD/bin/wazoo.js"` makes them work as written.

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
# The shapes go in the graph https://wazoo.dev/ns/worlds#shapes, here from a TriG file.
wazoo worlds import "$WORLD_ID" --file shapes.trig --token "$WORLD_TOKEN"
wazoo worlds update "$WORLD_ID" --shacl off --token "$WORLD_TOKEN"  # store writes unchecked

# View a world's current usage & limits
wazoo usage "$WORLD_ID" --json
```

## Global Flags

- `--api-url <url>`: Override the default API URL (`https://api.wazoo.dev` or `WAZOO_API_URL`).
- `--token <token>`: Set API auth token (or set `WAZOO_API_TOKEN` / `WORLDS_TOKEN` environment variable).
- `--json`: Format command output as structured JSON.

A command that fails prints the reason to standard error and exits with code 1.
