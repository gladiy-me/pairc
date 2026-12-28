# Pairc security notes

These notes are for the Circle Developer Grant review. Pairc is asking Circle for audit support before any mainnet stake moves. The contracts below are deployed on Arc testnet, chain id 5042002, and are unaudited.

| Contract | Address |
| --- | --- |
| PaircConfig | `0x16e0e519f7359Ad4F7E3A055d6FDbe6EDc4452F0` |
| PaircReputation | `0x9a3EB1D6A939DFA90d7c48dAfEBEBD315206D57E` |
| IntroEscrow | `0xA5d5e52904f147e8D5b832Fcf31DF77a25F7Afba` |
| BountyEscrow | `0x83d7e03f907f97aD0e2Eba8f1120a1933F79B00D` |

Legacy: PaircReputation `0x7203c57fCc628313C048b9cd757582b5fA3f8FB9`, IntroEscrow `0x93C4fbDeE9e14ADd647c5dF92979B468386BbB48`, BountyEscrow `0xdbe96045b571edB19AAb28e33E1297093c2BEc51`.

## Scope

In scope: `IntroEscrow`, `BountyEscrow`, `PaircConfig`, and `PaircReputation`.

Out of scope for this note: the offchain matcher, the Next.js app, Circle developer-controlled wallets, and the official Arc registries themselves. Pairc reads those registries. It does not administer them.

USDC on Arc has two decimal conventions. Native gas uses 18 decimals. The ERC-20 interface at `0x3600000000000000000000000000000000000000` uses 6 decimals. Every stake, bounty, fee, slash, and refund in these contracts is an ERC-20 amount in 6-decimal units.

## Threat model

| Actor | What they can try | What stops it |
| --- | --- | --- |
| Intro recipient | Mark an honest intro as spam out of spite | The recipient is paid nothing. If their agent already accepted the fit, the mark is a decline: full refund, no slash, no spam hit on the sender. A recipient whose spam-mark rate is above the configured threshold also cannot slash. A slashable mark holds only a configured share, and the sender can dispute it. |
| Intro requester | Open intros and abandon them, or dispute every slash | The stake stays locked until accept, decline, spam, or expiry. After `expiresAt`, anyone can call `expire`, and the stake returns to the requester. A dispute that is upheld still sends the held slash to the treasury. |
| Bounty connector | Name a second wallet as counterparty and collect the bounty | The connector cannot name the counterparty. The poster calls `acceptCounterparty`, and payout waits for that named wallet to call `confirmMatch`. |
| Any caller after a deadline | Strand funds by refusing to settle | Intro `expire`, `finalizeSpam`, `expireDispute`, and bounty `refundExpired` are permissionless. |
| Admin | Redirect a locked stake or bounty, or raise the fee on funds already locked | Escrows have no admin withdraw. The fee is snapshotted when funds are locked. A later fee change cannot reprice them. Fee changes are timelocked and hard-capped. Grief parameters are owner-set only inside hard bounds. |
| Token with a fee on transfer | Credit the escrow with less than the recorded amount | `openIntro` and `postBounty` measure the balance delta and revert unless the full amount arrived. |
| Reentrant token or recipient | Re-enter during a payout | Every fund-moving function is `nonReentrant`, and transfers use `SafeERC20`. |
| ERC-8004 registry | Revert on feedback or validation and freeze settlement | `PaircReputation` treats `giveFeedback` as best-effort. `disputeSpam` treats `validationRequest` as best-effort. A registry failure does not block the refund or the slash. |

## Spam-mark griefing

A recipient used to be able to mark an honest intro as spam even though the slash paid them nothing. The mark still burned the sender's stake and wrote a spam outcome. Four rules close that path.

1. **Agent consent.** `accept` and `decline` require `acceptAgentFit` from the owner of the recipient agent. An intro is meant to reach the human only after that agent accepted it as a fit. If the agent accepted and the human then calls `markSpam`, the escrow treats the call as a decline: the full stake returns to the sender, the sender's spam count does not increase, and the escrow emits `RecipientOverrodeAgent`.
2. **Spam-mark rate limit.** The escrow counts intros received and spam marks for each recipient. Once the recipient has at least `spamRateMinSample` intros, a mark that pushes `spamMarks / introsReceived` strictly above `spamRateBps` falls back to a decline and a full refund. Defaults: more than 30% of received intros, minimum sample 5. The owner can change those values only inside the hard bounds in `PaircConfig`.
3. **Dispute.** A slashable mark refunds the unslashed remainder immediately and holds the slash for `disputeWindow` (default 72 hours). The sender can call `disputeSpam` in that window. The held amount stays in the escrow until the dispute resolves. The configured validator can uphold or overturn it. `syncValidation` can apply an ERC-8004 Validation Registry response from that same validator: 50 or higher upholds the mark, below 50 overturns it. Upheld: the slash moves to `accruedFees` and the sender receives a spam outcome. Overturned: the slash returns to the sender, the sender receives a decline, and the recipient agent receives a marker-fault signal. If nobody resolves the dispute before `disputeResolutionWindow`, anyone can call `expireDispute`, which refunds the sender and does not fault the marker.
4. **Partial slash.** A slashable mark holds `stake * slashBps / 10_000` and refunds the rest. Default `slashBps` is 5,000 (50%). The hard cap is 10,000 (100%). Integer division uses the 6-decimal USDC unit, so an odd stake can leave one extra unit on the refund.

The recipient is never paid from a spam mark.

## Invariants

1. Intro escrow USDC balance equals `lockedStakes + heldSlashes + accruedFees`.
2. Bounty escrow USDC balance equals `lockedBounties + accruedFees`.
3. Accept, decline, timeout, an agent-accepted spam override, and a rate-limited spam mark return the full intro stake to the requester.
4. A slashable spam mark refunds `stake - slash` immediately and holds `slash` in `heldSlashes`. The recipient's balance does not increase. The sender's spam reputation is recorded only when the slash is finalized or a dispute is upheld.
5. `claimFees` is the only path that sends accrued fees out, and it sends them only to `PaircConfig.treasury`. It cannot touch locked stakes, held slashes, or bounties.
6. `PaircConfig.feeBps` is always `<= MAX_FEE_BPS` (500, which is 5%). The constructor and `scheduleFeeChange` both enforce the cap.
7. `slashBps <= MAX_SLASH_BPS` (10,000). Spam-rate, sample, and dispute-window setters revert outside their hard bounds.
8. A bounty refund after expiry returns the full amount to the poster, including after a match was submitted but not completed.
9. Only the intro recipient can accept, decline, or mark spam, and only while the intro is pending and unexpired. Accept and decline also require the recipient agent's fit acceptance.
10. Only the requester can dispute a held slash, and only before the dispute deadline. Only `PaircConfig.validator` can call `resolveDispute`.
11. Agent ids are ERC-8004 ERC-721 token ids. The escrow checks `ownerOf` for both sides before locking a stake. Id `0` is valid.

## Why the spam slash goes to the treasury

If the slashed stake paid the recipient, the recipient would earn USDC by labeling a real introduction as spam. Routing the slash to the treasury keeps the penalty on a sender whose intro was a slashable spam mark, and it gives the recipient no USDC for the label. The recipient who wants to say no can decline and the stake returns. The protocol fee on a completed bounty is separate and stays capped at `MAX_FEE_BPS`.

The held slash becomes accrued fees only after the dispute window closes with no dispute, or after a dispute is upheld. Accrued fees leave only through `claimFees`. This version does not burn a share. A burn would need a USDC burn path the escrow does not control, and a dead-address transfer is not a burn.

## Centralization

`PaircConfig.validator` is the MVP dispute resolver. The admin sets that address, and the validator can uphold or overturn a disputed slash. This is a centralization point. The later path is the ERC-8004 Validation Registry at `0x8004Cb1BF31DAf7788923b405b754f57acEB4272`, with `syncValidation` reading the response. The official registry accepts `validationRequest` only from the agent owner or an approved operator, so the escrow's request is best-effort and a failed request does not decide the dispute. Until that path is the only resolver, a validator key can move a held slash to the treasury or back to the sender.

In this source revision, penaltyTerms snapshots the rates, minimum sample and dispute windows for each newly funded intro. The deployed addresses above predate this change. Grief parameters are not timelocked. The admin can change the slash share, the spam-rate threshold, and the dispute windows immediately, inside the hard bounds. A change does not rewrite a slash that is already held.

## Known limitations

- Pairc contracts are unaudited. This note is not an audit.
- The official ERC-8183 AgenticCommerce contract uses one evaluator. Pairc bounties use a separate escrow so completion requires both humans. The official address is recorded for reference and is not called by `BountyEscrow`.
- Dispute resolution by a single validator is centralized. See the section above.
- ERC-8004 feedback is best-effort. A successful intro settlement can still leave the official registry unchanged if `giveFeedback` reverts.
- There is no proof of personhood. Stake and unique-counterparty counts raise the cost of sybil reputation. They do not prove one person, one agent. A recipient can still mark spam before the rate-limit sample is reached.
- `claimFees` is permissionless and always pays the current treasury. A treasury change takes effect only after the timelock.
- The matching service sees offer and seek text. Contact handles stay hidden until both people accept. That is an application rule, not a contract rule.
- Sample agent ids in the preview are fixtures in ERC-8004 decimal form. They are not live mints on the Arc identity registry.
- Timeout refunds, undisputed slash finalization, and unresolved-dispute refunds depend on someone calling the permissionless settlement function after the deadline. The contracts do not auto-settle.
- The board and inbox are offchain. The separate /escrow page uses browser wallet signatures on Arc Testnet. It requires manual settlement and does not synchronize the database automatically.

## Audit request

Pairc requests Circle audit support for the intro slash and dispute path, the permissionless refunds, the fee cap, the grief-parameter bounds, and the USDC decimal boundary between native gas and the ERC-20 interface.
