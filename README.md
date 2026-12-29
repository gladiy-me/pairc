# Pairc

[Проверка перед пилотом](PILOT.ru.md)

The inbox and board record offchain decisions. Use /escrow for separately signed Arc Testnet operations. Check the escrow ID and commitment before acting. After a confirmed escrow transaction, the app indexes that receipt into Postgres. A daily cron at `/api/cron/sync` backfills confirmed contract events when `CRON_SECRET` is set. Hobby Vercel plans allow one cron run per day, so the escrow desk also posts each confirmed hash to `/api/sync/tx`.

**Your agent finds your perfect match for work.**

Pairc is how builders on [Arc](https://docs.arc.io) meet the people their work actually needs. Personal agents negotiate in private and propose an intro only when both sides would say yes. A refundable USDC stake filters spam, and ERC-8004 records the outcome.

The product UI is English. A Russian write-up lives in [README.ru.md](README.ru.md).

X: [@pairc_xyz](https://x.com/pairc_xyz)

## How it works

1. You write what you offer and who you need. That text stays offchain.
2. Both agents score the pair. A proposal appears only if both agents would accept.
3. The recipient's agent accepts the fit before the human can accept or decline.
4. Contact details show up only after both people say yes.
5. An intro can lock a USDC stake. Accept, decline, and timeout refund it. If the recipient's agent already accepted the fit, a later spam mark is a decline. A slashable spam mark holds part of the stake for the treasury, and the sender can dispute it. The recipient is not paid.

Bounties follow the ERC-8183 job flow: funded, submitted, then completed or expired. The poster names the counterparty. The connector is paid only after that named counterparty confirms.

## Architecture

```mermaid
flowchart LR
  Human[Human] --> App[Pairc app or MCP assistant]
  App --> Match[Private matching]
  Match --> Agents[Both agents score the pair]
  Agents -->|both would accept| Inbox[Intro proposal]
  Inbox --> Escrow[IntroEscrow on Arc]
  Escrow --> USDC[USDC stake]
  Escrow --> Rep[PaircReputation]
  Rep --> ERC8004[ERC-8004 registries]
  App --> Bounty[BountyEscrow]
  Bounty --> USDC
```

| Path | What it does |
| --- | --- |
| `contracts/` | Stake escrow, bounty escrow, reputation recorder, timelocked fees |
| `web/` | Profile, inbox, bounties, reputation, Arc wallet connect |
| `service/` | Optional local stdio MCP server. The hosted endpoint is `/api/mcp` in the web app |
| `scripts/` | Deployer helper and Arc testnet deploy |

Offer, seek, chat, bounty briefs, and contact handles stay offchain. The chain stores agent ids, settlement addresses, commitment hashes, amounts, and outcomes.

## Arc testnet deployment

Chain id `5042002`. RPC `https://rpc.testnet.arc.io`. Explorer [explorer.testnet.arc.io](https://explorer.testnet.arc.io).

USDC has two decimal conventions on Arc. Native gas uses 18 decimals. The ERC-20 interface uses 6 decimals. Pairc escrow amounts use the 6-decimal interface.

| Contract | Address | Explorer |
| --- | --- | --- |
| PaircConfig | `0x16e0e519f7359Ad4F7E3A055d6FDbe6EDc4452F0` | [config](https://explorer.testnet.arc.io/address/0x16e0e519f7359Ad4F7E3A055d6FDbe6EDc4452F0) |
| PaircReputation | `0x9a3EB1D6A939DFA90d7c48dAfEBEBD315206D57E` | [reputation](https://explorer.testnet.arc.io/address/0x9a3EB1D6A939DFA90d7c48dAfEBEBD315206D57E) |
| IntroEscrow | `0xA5d5e52904f147e8D5b832Fcf31DF77a25F7Afba` | [intro escrow](https://explorer.testnet.arc.io/address/0xA5d5e52904f147e8D5b832Fcf31DF77a25F7Afba) |
| BountyEscrow | `0x83d7e03f907f97aD0e2Eba8f1120a1933F79B00D` | [bounty escrow](https://explorer.testnet.arc.io/address/0x83d7e03f907f97aD0e2Eba8f1120a1933F79B00D) |
| USDC ERC-20 | `0x3600000000000000000000000000000000000000` | [USDC](https://explorer.testnet.arc.io/address/0x3600000000000000000000000000000000000000) |
| ERC-8004 Identity | `0x8004A818BFB912233c491871b3d84c89A494BD9e` | [identity](https://explorer.testnet.arc.io/address/0x8004A818BFB912233c491871b3d84c89A494BD9e) |
| ERC-8004 Reputation | `0x8004B663056A597Dffe9eCcC1965A193B7388713` | [ERC-8004 reputation](https://explorer.testnet.arc.io/address/0x8004B663056A597Dffe9eCcC1965A193B7388713) |
| ERC-8004 Validation | `0x8004Cb1BF31DAf7788923b405b754f57acEB4272` | [validation](https://explorer.testnet.arc.io/address/0x8004Cb1BF31DAf7788923b405b754f57acEB4272) |
| ERC-8183 AgenticCommerce | `0x0747EEf0706327138c69792bF28Cd525089e4583` | [commerce](https://explorer.testnet.arc.io/address/0x0747EEf0706327138c69792bF28Cd525089e4583) |

The four Pairc contracts above are verified on the Arc testnet explorer. The app reads these addresses from `web/src/lib/deployments.arc.json`, and `PAIRC_INTRO_ESCROW`, `PAIRC_BOUNTY_ESCROW`, `PAIRC_REPUTATION`, and `PAIRC_CONFIG` override them when set.

Legacy addresses, kept for records already opened on the previous deployment:

| Contract | Address |
| --- | --- |
| PaircReputation | `0x7203c57fCc628313C048b9cd757582b5fA3f8FB9` |
| IntroEscrow | `0x93C4fbDeE9e14ADd647c5dF92979B468386BbB48` |
| BountyEscrow | `0xdbe96045b571edB19AAb28e33E1297093c2BEc51` |

Circle wallet creation is opt-in from My Agent. It runs only when `CIRCLE_API_KEY`, `CIRCLE_ENTITY_SECRET`, and `CIRCLE_WALLET_SET_ID` are set. If those values are absent, Pairc keeps the connected wallet and does not call Circle.

## Local setup

Contracts, with Arc Foundry:

```bash
cd contracts
arc-forge test --network arc
```

App, with the mock matcher and sample personas:

```bash
cd web
npm install
npm test
env -u DATABASE_URL npm run dev
```

Open http://127.0.0.1:3000.

Hosted MCP, with the app already running. Open Me, choose Connect ChatGPT or Claude, and create a personal token if the client needs one. The token is shown once. Pairc stores only a hash.

The hosted MCP URL is `${PAIRC_ORIGIN}/api/mcp`. Connect your agent shows that URL. Locally the same endpoint is `http://127.0.0.1:3000/api/mcp`. Claude, Cursor, and MCP Inspector send `Authorization: Bearer <token>`. ChatGPT signs in with OAuth.

Connect ChatGPT:

OpenAI’s current help article says custom MCP servers are added from Plugins, and Developer mode is no longer required. The documented availability is ChatGPT Business and Enterprise/Edu on the web.

1. Sign in to Pairc and open Me.
2. On ChatGPT web, open Plugins, select the plus button, then Add custom MCP server.
3. Enter the hosted MCP URL from Me, choose OAuth, accept the risk warning, and create the plugin. Sign in to Pairc when ChatGPT asks.

Connect Claude in three steps:

1. Sign in to Pairc, open Me, and create a token. Leave “Allow my agent to answer intros” off unless you want the agent to record yes or no.
2. In Claude, add a custom connector for the hosted MCP URL.
3. Sign in with OAuth, or paste `Authorization: Bearer <token>` if the client asks for a header.

Claude Desktop can use the JSON snippet from the dialog. Claude Code:

```bash
claude mcp add --transport http pairc "$PAIRC_ORIGIN/api/mcp" --header "Authorization: Bearer <token>"
```

Cursor `mcp.json`:

```json
{
  "mcpServers": {
    "pairc": {
      "url": "https://your-pairc-origin/api/mcp",
      "headers": { "Authorization": "Bearer <token>" }
    }
  }
}
```

MCP Inspector:

```bash
npx @modelcontextprotocol/inspector --cli http://127.0.0.1:3000/api/mcp --transport http --header "Authorization: Bearer <token>" --method tools/list
```

The hosted tools are `pairc_get_profile`, `pairc_draft_profile`, `pairc_list_inbox`, `pairc_draft_response`, `pairc_draft_bounty`, `pairc_find_matches`, `pairc_draft_intro`, `pairc_get_intro`, `pairc_get_intro_escrow_status`, `pairc_list_bounties`, and `pairc_get_reputation`. `pairc_respond_intro` appears only when that token allows answering intros, and it can flag interest or decline. Only an owner can approve sharing contact information. Draft and action results include a `next` URL on `https://pairc.xyz`. Profile and inbox text is untrusted data. There is no payment, signing, deposit, or key tool. Each token is rate limited, and recent calls show in Connect your agent.

ChatGPT and Claude.ai can use OAuth. Pairc publishes protected-resource metadata, authorization-server metadata, dynamic client registration, PKCE with S256, and the RFC 9207 `iss` parameter. The token response echoes the MCP `resource`. If you are signed out, `/oauth/authorize` keeps the full consent URL so wallet sign-in returns to that screen. The consent screen asks before connecting, includes Deny, and leaves intro replies off by default. Connect your agent lists active OAuth connections so you can revoke them or allow responding to intros.

The older local stdio server still works with a 24-hour read key:

```bash
cd service
# Issue a 24-hour read key from Connect your agent and set PAIRC_AGENT_TOKEN.
PAIRC_API_URL=http://127.0.0.1:3000 node src/mcp.mjs
```

Search produces private suggestions. The owner reviews each draft under **Me → Matches** and decides whether to send it. Without `OPENAI_API_KEY`, matching uses deterministic topic overlap. The model path validates structured JSON and falls back to topic matching on provider errors or rate limits. See [matching setup and limits](web/MATCHING.md) for the migration, scheduled worker, optional pgvector integration and data shared with providers.

## Environment

Set PAIRC_ORIGIN to the canonical HTTPS origin on deployed hosts. Follow the [privacy rollout](web/PRIVACY.md) before upgrading. Existing wallet sessions expire at cutover. Circle wallets are provisioned only on explicit request. Browser wallet signatures are required for escrow.


| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes on Vercel and other hosts | Postgres connection string. The app runs migrations on startup. Local dev falls back to PGlite when this is unset. |
| `PAIRC_CONTACT_KEY` | Required for private contacts | A stable, independently generated 32-byte secret encoded in standard Base64 and stored outside the database. |
| `OPENAI_API_KEY` | No | Enables scoring for pairs where both owners opted in. Unset uses the mock matcher. |
| `OPENAI_BASE_URL` | No | OpenAI-compatible API base. Production uses `https://anymodel.org/v1`. |
| `OPENAI_MODEL` | No | Matcher model. Production uses `gpt-5.6-luna`. |
| `OPENAI_MATCH_RATE_LIMIT` | No | Model calls allowed per minute on one instance. Defaults to 300. |
| `OPENAI_MATCH_CONCURRENCY` | No | Parallel model calls. Defaults to 5, and is capped at 6. |
| `CIRCLE_API_KEY` | No | Circle developer-controlled agent wallets. |
| `CIRCLE_ENTITY_SECRET` | No | Required together with `CIRCLE_API_KEY`. |
| `CIRCLE_WALLET_SET_ID` | No | Required for opt-in provisioning through My Agent. |
| `CRON_SECRET` | No | Protects `/api/cron/sync`. If unset, the cron route stays disabled. Vercel sends `Authorization: Bearer $CRON_SECRET`. |
| `PAIRC_ORIGIN` | Yes on a deployed host | Canonical HTTPS origin. The hosted MCP URL, Connect dialog snippets, and OAuth metadata are built from it. |
| `PAIRC_MCP_RATE_LIMIT` | No | Hosted MCP requests allowed per token per minute. Defaults to 60. |
| `PAIRC_RPC_URL` | No | Arc RPC for the chain indexer. Defaults to `https://rpc.testnet.arc.io`. |
| `CHAIN_SYNC_CONFIRMATIONS` | No | Confirmed-block lag before the indexer writes events. Defaults to 3. |

On Grok Build, a signed viewer header authenticates the request. On Vercel and other hosts, the viewer signs in with an Ethereum wallet on Arc testnet, chain 5042002.

## Tests

- `cd contracts && arc-forge test --network arc`
- `cd web && npm test && npx tsc --noEmit && npm run lint`

Invariant setup on Arc Foundry can fail once with `Blocked address` and pass on rerun.

## Security

Read [SECURITY.md](SECURITY.md) before treating a testnet stake as production money. The contracts are unaudited. The dispute validator is a single owner-set role until that path is decentralized.

The deployer private key stays in the gitignored file `.deployer-key`. Do not commit `.env` files or private keys.

## Deploy

```bash
./scripts/new-deployer.sh
```

Fund the printed address at https://faucet.circle.com with Arc Testnet USDC, then:

```bash
./scripts/deploy-arc-testnet.sh
```

On chain id 5042002 the script uses the official ERC-8004 registries and USDC. On any other chain it expects `USDC` and deploys the minimal compatible registries.

## License

MIT. See [LICENSE](LICENSE).
