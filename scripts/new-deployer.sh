#!/usr/bin/env bash
# Create a local deployer key if one does not exist, and print the address to fund.
# The Circle faucet needs a human captcha, so this script never waits on funding.
# The private key stays in .deployer-key, which is gitignored. Only the address is printed.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
KEYFILE="$ROOT/.deployer-key"
export PATH="$HOME/.foundry/bin:$HOME/.local/bin:$PATH"

if [[ ! -f "$KEYFILE" ]]; then
  cast wallet new --json > "$KEYFILE.tmp"
  python3 - "$KEYFILE.tmp" "$KEYFILE" <<'PY'
import json, sys
raw = json.load(open(sys.argv[1]))
if isinstance(raw, dict) and "data" in raw:
    item = raw["data"][0]
elif isinstance(raw, list):
    item = raw[0]
else:
    item = raw
open(sys.argv[2], "w").write(item["private_key"] + "\n")
print(item["address"])
PY
  rm -f "$KEYFILE.tmp"
  chmod 600 "$KEYFILE"
else
  cast wallet address --private-key "$(tr -d '\n' < "$KEYFILE")"
fi
