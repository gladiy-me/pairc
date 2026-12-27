# Deployments

Pairc escrow addresses are published here after a deploy. Until `5042002.json` exists, the app keeps the official Arc registry links and waits for those addresses in config. The Circle faucet requires a human captcha.

Deployer address to fund:

`0xC5c1F7Ffa0A3D7db9c20B92332877ee801758C26`

1. Open https://faucet.circle.com
2. Choose Arc Testnet and USDC
3. Send funds to the address above
4. From the repo root run `./scripts/deploy-arc-testnet.sh`

The deployer private key is stored only in the gitignored file `.deployer-key`.
