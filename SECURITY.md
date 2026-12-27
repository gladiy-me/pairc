# Pairc security notes

These notes are for the Circle Developer Grant review. Pairc is asking Circle for audit support before any mainnet stake moves. The contracts are not deployed on Arc testnet yet.

## Scope

In scope: `IntroEscrow`, `BountyEscrow`, `PaircConfig`, and `PaircReputation`.

Out of scope for this note: the offchain matcher, the Next.js app, Circle developer-controlled wallets, and the official Arc registries themselves. Pairc reads those registries. It does not administer them.

USDC on Arc has two decimal conventions. Native gas uses 18 decimals. The ERC-20 interface at `0x3600000000000000000000000000000000000000` uses 6 decimals. Every stake, bounty, fee, and refund in these contracts is an ERC-20 amount in 6-decimal units.

## Threat model

| Actor | What they can try | What stops it |
| --- | --- | --- |
| Intro recipient | Mark an honest intro as spam to take the stake | A spam mark slashes the full stake to the protocol treasury. The recipient is paid nothing, so a false mark is not profitable. A decline still refunds the requester in full. |
| Intro requester | Open intros and abandon them | The stake stays locked until accept, decline, spam, or expiry. After `expiresAt`, anyone can call `expire`, and the stake returns to the requester. |
| Bounty connector | Get paid before both people confirm | `confirmMatch` pays only after the poster and the counterparty have both confirmed. |
| Any caller after a deadline | Strand funds by refusing to settle | Intro `expire` and bounty `refundExpired` are permissionless. Funds return to the original payer. |
| Admin | Redirect a locked stake or bounty, or raise the fee on funds already locked | Escrows have no admin withdraw. The fee is snapshotted when funds are locked. A later fee change cannot reprice them. Fee changes are timelocked and hard-capped. |
| Token with a fee on transfer | Credit the escrow with less than the recorded amount | `openIntro` and `postBounty` measure the balance delta and revert unless the full amount arrived. |
| Reentrant token or recipient | Re-enter during a payout | Every fund-moving function is `nonReentrant`, and transfers use `SafeERC20`. |
| ERC-8004 registry | Revert on feedback and freeze settlement | `PaircReputation` treats `giveFeedback` as best-effort. A registry failure does not block the refund or the slash. |

## Invariants

1. Intro escrow USDC balance equals `lockedStakes + accruedFees`.
2. Bounty escrow USDC balance equals `lockedBounties + accruedFees`.
3. Accept, decline, and timeout return the full intro stake to the requester.
4. A spam mark moves the full intro stake into `accruedFees`. The recipient's balance does not increase.
5. `claimFees` is the only path that sends accrued fees out, and it sends them only to `PaircConfig.treasury`. It cannot touch locked stakes or bounties.
6. `PaircConfig.feeBps` is always `<= MAX_FEE_BPS` (500, which is 5%). The constructor and `scheduleFeeChange` both enforce the cap.
7. A bounty refund after expiry returns the full amount to the poster, including after a match was submitted but not completed.
8. Only the intro recipient can accept, decline, or mark spam, and only while the intro is pending and unexpired.
9. Agent ids are ERC-8004 ERC-721 token ids. The escrow checks `ownerOf` for both sides before locking a stake. Id `0` is valid.

## Why the spam slash goes to the treasury

If the slashed stake paid the recipient, the recipient would earn USDC by labeling a real introduction as spam. That is the opposite of an anti-spam rule. Routing the slash to the treasury keeps the penalty on the requester who sent a bad intro, and it gives the recipient no reason to mislabel an honest one. The recipient who wants to say no can decline and the stake returns. The protocol fee on a completed bounty is separate and stays capped at `MAX_FEE_BPS`.

The slashed amount is held as accrued fees and leaves only through `claimFees`. This version does not burn a share. A burn would need a USDC burn path the escrow does not control, and a dead-address transfer is not a burn.

## Known limitations

- Pairc contracts are unaudited. This note is not an audit.
- The official ERC-8183 AgenticCommerce contract uses one evaluator. Pairc bounties use a separate escrow so completion requires both humans. The official address is recorded for reference and is not called by `BountyEscrow`.
- The ERC-8004 Validation registry is recorded and linked. Pairc does not yet post validation attestations.
- ERC-8004 feedback is best-effort. A successful intro settlement can still leave the official registry unchanged if `giveFeedback` reverts.
- There is no proof of personhood. Stake and unique-counterparty counts raise the cost of sybil reputation. They do not prove one person, one agent.
- `claimFees` is permissionless and always pays the current treasury. A treasury change takes effect only after the timelock.
- The matching service sees offer and seek text. Contact handles stay hidden until both people accept. That is an application rule, not a contract rule.
- Sample agent ids in the preview are fixtures in ERC-8004 decimal form. They are not live mints on the Arc identity registry.
- Timeout refunds depend on someone calling `expire` or `refundExpired` after the deadline. The contracts do not auto-settle.

## Audit request

Pairc requests Circle audit support for the intro slash path, the permissionless refunds, the fee cap, and the USDC decimal boundary between native gas and the ERC-20 interface.
