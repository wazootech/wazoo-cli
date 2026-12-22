#!/usr/bin/env bash
# Installs the packed CLI in an empty project, the way a user gets it, and runs
# it in Node.js, Bun and Deno. The source tests can't see a missing file or a
# dependency that only one runtime can load.
#
# Usage: scripts/check-package.sh <file.tgz>
set -euo pipefail

tarball=$(realpath "$1")
manifest=$(tar -xOzf "$tarball" package/package.json)
if grep -n '"workspace:' <<< "$manifest"; then
  echo "::error::The packed package.json has a workspace: dependency."
  exit 1
fi
version=$(node -p 'JSON.parse(process.argv[1]).version' "$manifest")

cd "$(mktemp -d)"
echo '{"name":"check","private":true}' > package.json
npm install --no-audit --no-fund "$tarball"
npx --no-install wazoo --version

for runtime in "node" "bun" "deno run --allow-all"; do
  # Word splitting is wanted: Deno needs its subcommand and flags.
  # shellcheck disable=SC2086
  actual=$($runtime node_modules/@wazootech/cli/bin/wazoo.js --version)
  if [ "$actual" != "$version" ]; then
    echo "::error::$runtime printed '$actual', not '$version'."
    exit 1
  fi
  # shellcheck disable=SC2086
  $runtime node_modules/@wazootech/cli/bin/wazoo.js --help > /dev/null
  echo "${runtime%% *}: runs wazoo $version"
done
