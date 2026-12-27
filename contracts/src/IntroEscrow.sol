// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC8004Identity} from "./interfaces/IERC8004Identity.sol";
import {IPaircReputation, IntroOutcome} from "./interfaces/IPaircReputation.sol";
import {PaircConfig} from "./PaircConfig.sol";

/// @title IntroEscrow
/// @notice Refundable USDC stake for a double-opt-in introduction on Pairc.
/// @dev Only a commitment hash and the outcome are stored. Contact data, profile
///      text, and message bodies never touch this contract.
///
///      Outcomes:
///      - recipient accepts  -> full stake refunded to the requester
///      - recipient declines -> full stake refunded (a no is not spam)
///      - recipient marks spam -> the full stake is slashed to the protocol treasury.
///        The recipient receives nothing. Paying the marker would reward a false
///        spam mark on an honest intro, so the slash is a penalty, not a bounty.
///      - timeout after expiry -> anyone may refund the full stake to the requester
///
///      The admin cannot redirect, freeze, or withdraw a pending stake.
contract IntroEscrow is ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint256 public constant MIN_STAKE = 100_000; // 0.10 USDC (6 decimals)
    uint256 public constant MAX_STAKE = 1_000_000_000; // 1,000 USDC
    uint64 public constant MIN_TTL = 10 minutes;
    uint64 public constant MAX_TTL = 30 days;

    enum Status {
        None,
        Pending,
        Accepted,
        Declined,
        Spam,
        Expired
    }

    struct Intro {
        address requester;
        address recipient;
        uint256 requesterAgentId;
        uint256 recipientAgentId;
        bytes32 commitment;
        uint128 stake;
        uint64 expiresAt;
        uint16 feeBps;
        Status status;
    }

    IERC20 public immutable usdc;
    IERC8004Identity public immutable identityRegistry;
    IPaircReputation public immutable reputation;
    PaircConfig public immutable config;

    uint256 public nextIntroId = 1;
    uint256 public accruedFees;
    uint256 public lockedStakes;

    mapping(uint256 introId => Intro) public intros;

    event IntroOpened(
        uint256 indexed introId,
        address indexed requester,
        address indexed recipient,
        uint256 requesterAgentId,
        uint256 recipientAgentId,
        bytes32 commitment,
        uint256 stake,
        uint64 expiresAt
    );
    event IntroAccepted(uint256 indexed introId);
    event IntroDeclined(uint256 indexed introId);
    event IntroMarkedSpam(uint256 indexed introId, uint256 slashedAmount);
    event IntroExpired(uint256 indexed introId);
    event FeesClaimed(address indexed treasury, uint256 amount);

    constructor(address usdc_, address identityRegistry_, address reputation_, address config_) {
        if (usdc_ == address(0) || identityRegistry_ == address(0) || reputation_ == address(0) || config_ == address(0))
        {
            revert ZeroAddress();
        }
        usdc = IERC20(usdc_);
        identityRegistry = IERC8004Identity(identityRegistry_);
        reputation = IPaircReputation(reputation_);
        config = PaircConfig(config_);
    }

    /// @notice Open an intro and lock `stake` USDC. `commitment` is keccak256 of the offchain proposal.
    function openIntro(
        address recipient,
        uint256 requesterAgentId,
        uint256 recipientAgentId,
        bytes32 commitment,
        uint256 stake,
        uint64 ttl
    ) external nonReentrant returns (uint256 introId) {
        if (recipient == address(0) || recipient == msg.sender) revert BadRecipient();
        if (commitment == bytes32(0)) revert EmptyCommitment();
        if (stake < MIN_STAKE || stake > MAX_STAKE) revert BadStake(stake);
        if (ttl < MIN_TTL || ttl > MAX_TTL) revert BadTtl(ttl);
        if (identityRegistry.ownerOf(requesterAgentId) != msg.sender) revert NotAgentOwner();
        if (identityRegistry.ownerOf(recipientAgentId) != recipient) revert RecipientAgentMismatch();

        uint256 beforeBal = usdc.balanceOf(address(this));
        usdc.safeTransferFrom(msg.sender, address(this), stake);
        uint256 received = usdc.balanceOf(address(this)) - beforeBal;
        if (received != stake) revert FeeOnTransferUnsupported();

        introId = nextIntroId++;
        uint64 expiresAt = uint64(block.timestamp) + ttl;
        intros[introId] = Intro({
            requester: msg.sender,
            recipient: recipient,
            requesterAgentId: requesterAgentId,
            recipientAgentId: recipientAgentId,
            commitment: commitment,
            stake: uint128(stake),
            expiresAt: expiresAt,
            feeBps: config.feeBps(),
            status: Status.Pending
        });
        lockedStakes += stake;

        emit IntroOpened(
            introId, msg.sender, recipient, requesterAgentId, recipientAgentId, commitment, stake, expiresAt
        );
    }

    function accept(uint256 introId) external nonReentrant {
        Intro storage intro = _pending(introId);
        if (msg.sender != intro.recipient) revert NotRecipient();
        _refund(intro, Status.Accepted, IntroOutcome.Accepted);
        emit IntroAccepted(introId);
    }

    function decline(uint256 introId) external nonReentrant {
        Intro storage intro = _pending(introId);
        if (msg.sender != intro.recipient) revert NotRecipient();
        _refund(intro, Status.Declined, IntroOutcome.Declined);
        emit IntroDeclined(introId);
    }

    /// @notice Recipient marks the intro as spam. The full stake is held for the treasury.
    /// @dev The recipient is not paid. A payout would make it profitable to mark an
    ///      honest intro as spam. The snapshotted fee is unused here: the slash is
    ///      the whole stake, and `claimFees` is the only path that moves it, to the
    ///      treasury recorded in config. Decline and timeout still refund in full.
    function markSpam(uint256 introId) external nonReentrant {
        Intro storage intro = _pending(introId);
        if (msg.sender != intro.recipient) revert NotRecipient();

        uint256 stake = intro.stake;
        intro.status = Status.Spam;
        lockedStakes -= stake;
        accruedFees += stake;

        reputation.record(intro.requesterAgentId, intro.recipient, IntroOutcome.Spam, intro.commitment);

        emit IntroMarkedSpam(introId, stake);
    }

    /// @notice Anyone may release a timed-out stake back to the requester.
    function expire(uint256 introId) external nonReentrant {
        Intro storage intro = intros[introId];
        if (intro.status != Status.Pending) revert NotPending();
        if (block.timestamp < intro.expiresAt) revert NotYetExpired();
        _refund(intro, Status.Expired, IntroOutcome.Expired);
        emit IntroExpired(introId);
    }

    /// @notice Send accrued protocol fees to the current treasury. Cannot touch locked stakes.
    function claimFees() external nonReentrant {
        uint256 amount = accruedFees;
        if (amount == 0) revert NothingToClaim();
        accruedFees = 0;
        address treasury = config.treasury();
        usdc.safeTransfer(treasury, amount);
        emit FeesClaimed(treasury, amount);
    }

    function getIntro(uint256 introId) external view returns (Intro memory) {
        return intros[introId];
    }

    function _pending(uint256 introId) private view returns (Intro storage intro) {
        intro = intros[introId];
        if (intro.status != Status.Pending) revert NotPending();
        if (block.timestamp >= intro.expiresAt) revert IntroExpiredError();
    }

    function _refund(Intro storage intro, Status status, IntroOutcome outcome) private {
        uint256 stake = intro.stake;
        intro.status = status;
        lockedStakes -= stake;
        reputation.record(intro.requesterAgentId, intro.recipient, outcome, intro.commitment);
        usdc.safeTransfer(intro.requester, stake);
    }

    error ZeroAddress();
    error BadRecipient();
    error EmptyCommitment();
    error BadStake(uint256 stake);
    error BadTtl(uint64 ttl);
    error NotAgentOwner();
    error RecipientAgentMismatch();
    error FeeOnTransferUnsupported();
    error NotRecipient();
    error NotPending();
    error IntroExpiredError();
    error NotYetExpired();
    error NothingToClaim();
}
