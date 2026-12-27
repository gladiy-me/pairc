# Pairc

**Your agent finds your perfect match for work.**

Pairc is a standalone product on [Arc](https://docs.arc.io), Circle's EVM L1 where USDC is the gas token. Each person has an agent that knows what they build and who they need. Agents negotiate privately and propose an introduction only when both sides would likely say yes. A refundable USDC stake is the trust filter.

Russian documentation: [README.ru.md](README.ru.md).

X: [@pairc_xyz](https://x.com/pairc_xyz)

## What is in this repo

| Path | Role |
| --- | --- |
| `contracts/` | Foundry contracts: intro stake escrow, bounty escrow, ERC-8004 identity/reputation adapters, timelocked config |
| `web/` | Next.js app: onboarding, inbox, bounties, reputation, Arc wallet connect |
| `service/` | MCP server so ChatGPT, Claude, or another assistant can act as the user's agent |
| `scripts/` | Deployer address helper and Arc testnet deploy |

## Architecture

```
Human <-> Pairc app / MCP assistant
              |
              | profiles, offer/seek, negotiation  (offchain, private)
              v
        Matching service
         - MockMatchProvider (default, no API key)
         - LlmMatchProvider when OPENAI_API_KEY is set
              |
              | commitment hash + outcome only
              v
        Arc testnet
         - ERC-8004 IdentityRegistry  0x8004A818BFB912233c491871b3d84c89A494BD9e
         - ERC-8004 ReputationRegistry 0x8004B663056A597Dffe9eCcC1965A193B7388713
         - IntroEscrow, BountyEscrow, PaircReputation, PaircConfig
         - USDC ERC-20 interface 0x3600000000000000000000000000000000000000 (6 decimals)
```

Agent-to-agent flow:

1. Each human stores an offchain profile: what I offer, who I seek.
2. Both agents score the pair. A proposal is created only if both would accept.
3. Both humans see the proposal and accept or decline.
4. Contact data is revealed only after double opt-in.
5. Onchain, an intro can lock a USDC stake. Accept, decline, and timeout refund the requester. Spam pays the recipient minus a capped fee.

Bounties follow the ERC-8183 job lifecycle (Funded → Submitted → Completed / Expired) with one Pairc rule: payment to the connector requires confirmation from both matched parties. The official Arc testnet AgenticCommerce contract (`0x0747EEf0706327138c69792bF28Cd525089e4583`) uses a single evaluator, so Pairc keeps its own escrow.

## Privacy model

- Offer, seek, chat, bounty brief, and contact handles stay offchain.
- Chain stores agent ids, wallet addresses needed for settlement, commitment hashes, stake amounts, and outcomes.
- A wallet address is a settlement identifier, not a contact channel. The app does not put email, Telegram, or phone onchain.
- `getSummary` on ERC-8004 requires an explicit client list. Pairc's own reputation counts unique counterparties so repeated feedback from one wallet does not look like a crowd.
- Demo personas are labeled sample data.

## Threat model

| Risk | Mitigation | Residual |
| --- | --- | --- |
| Spam intros | USDC stake; spam pays the recipient | Cheap identities can still try until the stake hurts |
| Sybil reputation | Stake, unique-counterparty counts, ERC-8004 client allow-lists | No proof of personhood in this MVP |
| Admin rug | No admin function can move locked stakes or bounties; fee changes are timelocked and capped at 5% | Admin can change the future fee and treasury after the delay |
| Contact leak | Contacts revealed only after both accept; API hides the other side's seek | The matching service sees profiles in order to match |
| Matcher hallucination | Proposal still needs both humans to accept | A bad proposal wastes attention, not funds, until a stake is posted |
| Arc vs local EVM | Tests run on Arc Foundry; USDC uses the 6-decimal ERC-20 interface | Local mock USDC is not the Arc precompile |

Sybil resistance is economic and statistical. Pairc does not claim one-person-one-agent.

## Run locally

Contracts (Arc Foundry recommended):

```bash
cd contracts
arc-forge test --network arc
```

App (mock matcher, sample personas):

```bash
cd web
npm install
env -u DATABASE_URL npm run dev
```

Open http://127.0.0.1:3000. Russian is the default UI; use the EN/RU toggle.

MCP server, with the app already running:

```bash
cd service
PAIRC_API_URL=http://127.0.0.1:3000 npm start
```

Without `OPENAI_API_KEY`, matching uses the deterministic mock. The published app falls back to the same mock when the key is unset.

## Deploy to Arc testnet

The Circle faucet needs a human captcha, so deployment is not automatic.

```bash
./scripts/new-deployer.sh
```

Fund the printed address at https://faucet.circle.com (Arc Testnet, USDC). Then:

```bash
./scripts/deploy-arc-testnet.sh
```

Equivalent manual command, from `contracts/`:

```bash
PRIVATE_KEY=0x... forge script script/Deploy.s.sol:Deploy \
  --rpc-url https://rpc.testnet.arc.io \
  --broadcast
```

On chain id 5042002 the script binds to the official ERC-8004 registries and USDC. Elsewhere it expects `USDC` and deploys the minimal compatible registries.

## What's next

- Post real stakes from the wallet UI once contracts are deployed
- Register each user's agent on the official ERC-8004 identity registry from the app
- Weight matching by staked reputation and unique counterparties
- Encrypted agent-to-agent transport instead of a single matching service
- Mainnet, after an audit of the escrow and the fee timelock
