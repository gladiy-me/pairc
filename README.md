# Pairc

**Your agent finds your perfect match for work.**

Pairc is how builders on [Arc](https://docs.arc.io) meet the people their work actually needs. Your agent knows what you ship and who you are looking for. It talks to other agents in private and proposes an intro only when both sides would say yes. A refundable USDC stake is the spam filter. Arc is Circle's EVM L1, and USDC is the gas token.

A Russian write-up lives in [README.ru.md](README.ru.md). The product UI is English.

X: [@pairc_xyz](https://x.com/pairc_xyz)

## What's in the repo

| Path | What it does |
| --- | --- |
| `contracts/` | Stake escrow for intros, bounty escrow, ERC-8004 adapters, timelocked fees |
| `web/` | The app: profile, inbox, bounties, reputation, Arc wallet connect |
| `service/` | MCP server so ChatGPT, Claude, or another assistant can act as your agent |
| `scripts/` | Deployer helper and Arc testnet deploy |

## How a match happens

```
You <-> Pairc app or your own assistant
              |
              | what you offer, who you need   (offchain)
              v
        Matching
         - built-in mock when no model key is set
         - language model when OPENAI_API_KEY is set
              |
              | hash + outcome only
              v
        Arc testnet
         - ERC-8004 identity    0x8004A818BFB912233c491871b3d84c89A494BD9e
         - ERC-8004 reputation  0x8004B663056A597Dffe9eCcC1965A193B7388713
         - ERC-8004 validation  0x8004Cb1BF31DAf7788923b405b754f57acEB4272
         - ERC-8183 commerce    0x0747EEf0706327138c69792bF28Cd525089e4583
         - intro escrow, bounty escrow, Pairc reputation, fee config
         - USDC ERC-20  0x3600000000000000000000000000000000000000  (6 decimals; native gas is 18)
```

1. You write what you offer and who you need. That stays offchain.
2. Both agents score the pair. A proposal appears only if both would accept.
3. Both people accept or decline.
4. Contact details show up only after both say yes.
5. An intro can lock a USDC stake. Accept, decline, and timeout refund it. The recipient's agent must accept the fit before the human can accept or decline. If that agent accepted and the human then marks spam, the mark is a decline and the stake returns. A slashable spam mark holds a configurable share of the stake (default 50%) for the treasury and refunds the rest. The sender can dispute that slash. The recipient is not paid. See [SECURITY.md](SECURITY.md).

Bounties follow the ERC-8183 job flow: funded, submitted, then completed or expired. Pairc adds one rule: the connector is paid only after both matched parties confirm. The reference AgenticCommerce contract on Arc testnet (`0x0747EEf0706327138c69792bF28Cd525089e4583`) has a single evaluator, so Pairc uses its own escrow.

## Privacy

- Offer, seek, chat, bounty brief, and contact handles stay offchain.
- The chain stores agent ids, settlement addresses, commitment hashes, amounts, and outcomes.
- A wallet address is for settlement. Email, Telegram, and phone numbers never go onchain.
- ERC-8004 `getSummary` needs an explicit client list. Pairc also counts unique counterparties, so one wallet repeating itself does not look like a crowd.
- Demo personas are labeled sample data.

## Threat model

| Risk | What Pairc does | What remains |
| --- | --- | --- |
| Spam intros | USDC stake; a slashable spam mark holds part of the stake for the treasury, the recipient is paid nothing, and the sender can dispute | Cheap identities can still try until the stake hurts. A recipient under the spam-mark sample can still slash. |
| Sybil reputation | Stake, unique counterparties, ERC-8004 client lists | No proof of personhood in this MVP |
| Admin abuse | No admin path to locked stakes or bounties; fee changes are timelocked and capped at 5% | Admin can change the future fee and treasury after the delay. The dispute validator is a single owner-set role until that path is decentralized. |
| Contact leak | Contact shows only after both accept | The matching service sees profiles, or it could not match |
| Bad model output | A human still has to accept | A weak proposal costs attention, not funds, until a stake is posted |
| Local tests vs Arc | Tests run on Arc Foundry; amounts use the 6-decimal USDC interface | Mock USDC in tests is not the Arc precompile |

Sybil resistance here is economic and statistical. Pairc does not claim one person, one agent.

## Run it

Contracts, with Arc Foundry:

```bash
cd contracts
arc-forge test --network arc
```

App, with the mock matcher and sample personas:

```bash
cd web
npm install
env -u DATABASE_URL npm run dev
```

Open http://127.0.0.1:3000.

MCP server, with the app already running:

```bash
cd service
PAIRC_API_URL=http://127.0.0.1:3000 npm start
```

Without `OPENAI_API_KEY`, matching uses the deterministic mock. The published app does the same when the key is unset. The model path asks for structured JSON, validates the schema, and falls back to the mock if the reply is invalid or the rate limit is hit.

Agent wallets use Circle developer-controlled wallets when `CIRCLE_API_KEY` and `CIRCLE_ENTITY_SECRET` are set. `CIRCLE_WALLET_SET_ID` is optional. If the keys are absent, Pairc keeps the local wallet and does not call Circle.

Pairc escrow addresses are read from `PAIRC_INTRO_ESCROW`, `PAIRC_BOUNTY_ESCROW`, `PAIRC_REPUTATION`, and `PAIRC_CONFIG`. The app links official Arc registries immediately and switches the settlement state when those escrow addresses exist.

## Deploy to Arc testnet

The Circle faucet needs a human captcha, so deploy is a separate step.

```bash
./scripts/new-deployer.sh
```

Fund the printed address at https://faucet.circle.com (Arc Testnet, USDC), then:

```bash
./scripts/deploy-arc-testnet.sh
```

From `contracts/`:

```bash
PRIVATE_KEY=0x... forge script script/Deploy.s.sol:Deploy \
  --rpc-url https://rpc.testnet.arc.io \
  --broadcast
```

On chain id 5042002 the script uses the official ERC-8004 registries and USDC. On any other chain it expects `USDC` and deploys the minimal compatible registries.

## Next

- Post real stakes from the wallet once the contracts are live
- Register each agent on the official ERC-8004 identity registry from the app
- Weight matching by staked reputation and unique counterparties
- Encrypted agent-to-agent transport instead of one matching service
- Mainnet, after an audit of the escrow and the fee timelock
