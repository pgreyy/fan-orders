#!/usr/bin/env bash
# Builds what is missing, then runs one of the site scripts.
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$PWD/.tools:$PATH"

[ -d node_modules ] || npm ci
release=target/wasm32v1-none/release
missing=0
for wasm in $release/fan_orders.wasm $release/control_account.wasm $release/exchange.wasm \
  contracts/mock-usdc/$release/mock_usdc.wasm contracts/mock-token/$release/mock_token.wasm; do
  [ -f "$wasm" ] || missing=1
done
if [ $missing = 1 ]; then
  command -v stellar >/dev/null || { echo "Install the Stellar CLI first: https://developers.stellar.org/docs/tools/cli"; exit 1; }
  rustup target add wasm32v1-none
  stellar contract build
  (cd contracts/mock-usdc && stellar contract build)
  (cd contracts/mock-token && stellar contract build)
fi
export NODE_OPTIONS="${NODE_OPTIONS:-} --network-family-autoselection-attempt-timeout=5000"
exec npx tsx "scripts/$1.ts" "${@:2}"
