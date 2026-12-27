#!/usr/bin/env bash
# Deploy Pairc to Arc testnet.
# Fund the printed deployer address at https://faucet.circle.com (Arc Testnet, USDC) first.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export PATH="$HOME/.local/bin:$HOME/.foundry/bin:$PATH"
FORGE_BIN="forge"
if command -v arc-forge >/dev/null 2>&1; then
  FORGE_BIN="arc-forge"
fi

if [[ -z "${PRIVATE_KEY:-}" ]]; then
  if [[ -f "$ROOT/.deployer-key" ]]; then
    PRIVATE_KEY="$(tr -d '\n' < "$ROOT/.deployer-key")"
    export PRIVATE_KEY
  else
    echo "Set PRIVATE_KEY or run scripts/new-deployer.sh" >&2
    exit 1
  fi
fi

ADDR="$(cast wallet address --private-key "$PRIVATE_KEY")"
echo "Deployer: $ADDR"
echo "Fund this address with Arc testnet USDC: https://faucet.circle.com"
BAL="$(cast balance "$ADDR" --rpc-url https://rpc.testnet.arc.io || true)"
echo "Native balance (18 decimals): ${BAL:-unknown}"
echo "Escrow amounts use the USDC ERC-20 interface at 6 decimals."

cd "$ROOT/contracts"
mkdir -p deployments
"$FORGE_BIN" script script/Deploy.s.sol:Deploy \
  --rpc-url https://rpc.testnet.arc.io \
  --broadcast \
  --slow
