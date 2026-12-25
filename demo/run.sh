#!/usr/bin/env bash
# Builds what is missing, then deploys to testnet and runs the four orders.
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$PWD/.tools:$PATH"

[ -d node_modules ] || npm ci
escrow=target/wasm32v1-none/release/fan_orders.wasm
control=target/wasm32v1-none/release/control_account.wasm
token=contracts/mock-usdc/target/wasm32v1-none/release/mock_usdc.wasm
if [ ! -f "$escrow" ] || [ ! -f "$control" ] || [ ! -f "$token" ]; then
  command -v stellar >/dev/null || { echo "Install the Stellar CLI first: https://developers.stellar.org/docs/tools/cli"; exit 1; }
  rustup target add wasm32v1-none
  stellar contract build
  (cd contracts/mock-usdc && stellar contract build)
fi
# Node gives up on a connection attempt after 250 ms, too short for slow links.
export NODE_OPTIONS="${NODE_OPTIONS:-} --network-family-autoselection-attempt-timeout=5000"
exec npx tsx demo/demo.ts
