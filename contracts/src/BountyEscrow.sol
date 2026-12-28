// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {PaircConfig} from "./PaircConfig.sol";

/// @title BountyEscrow
/// @notice USDC bounty: "I pay X to whoever's agent finds me Y".
/// @dev Lifecycle follows ERC-8183 (Agentic Commerce) with Pairc's double opt-in
///      as the evaluator rule:
///
///      ERC-8183          Pairc bounty
///      Open           -> (collapsed) poster funds in the same call
///      Funded         -> bounty open, waiting for a connector
///      Submitted      -> connector posted a match commitment
///      Completed      -> poster named the counterparty AND that counterparty confirmed; connector paid
///      Rejected       -> poster cancelled before a match was submitted
///      Expired        -> anyone refunds the poster after `expiresAt`
///
///      The official Arc testnet AgenticCommerce contract
///      (0x0747EEf0706327138c69792bF28Cd525089e4583) uses a single evaluator.
///      Pairc keeps its own escrow so completion requires both humans, and so
///      the need text never appears onchain — only `needCommitment`.
///
///      Wallet addresses of the two parties are stored because they must
///      authorize confirmation and receive refunds. The poster, not the
///      connector, names the counterparty. Emails, handles, and profile text
///      stay offchain.
contract BountyEscrow is ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint256 public constant MIN_AMOUNT = 1_000_000; // 1 USDC
    uint256 public constant MAX_AMOUNT = 100_000_000_000; // 100,000 USDC
    uint64 public constant MIN_TTL = 1 hours;
    uint64 public constant MAX_TTL = 90 days;

    enum Status {
        None,
        Funded,
        Submitted,
        Completed,
        Cancelled,
        Expired
    }

    struct Bounty {
        address poster;
        address connector;
        address counterparty;
        bytes32 needCommitment;
        bytes32 matchCommitment;
        uint128 amount;
        uint64 expiresAt;
        uint16 feeBps;
        bool posterConfirmed;
        bool counterpartyConfirmed;
        Status status;
    }

    IERC20 public immutable usdc;
    PaircConfig public immutable config;

    uint256 public nextBountyId = 1;
    uint256 public accruedFees;
    uint256 public lockedBounties;

    mapping(uint256 bountyId => Bounty) public bounties;

    event BountyPosted(
        uint256 indexed bountyId, address indexed poster, bytes32 needCommitment, uint256 amount, uint64 expiresAt
    );
    event MatchSubmitted(uint256 indexed bountyId, address indexed connector, bytes32 matchCommitment);
    event CounterpartyAccepted(uint256 indexed bountyId, address indexed poster, address indexed counterparty);
    event MatchConfirmed(uint256 indexed bountyId, address indexed confirmer);
    event BountyCompleted(uint256 indexed bountyId, address indexed connector, uint256 payout, uint256 fee);
    event BountyCancelled(uint256 indexed bountyId);
    event BountyExpired(uint256 indexed bountyId);
    event FeesClaimed(address indexed treasury, uint256 amount);

    constructor(address usdc_, address config_) {
        if (usdc_ == address(0) || config_ == address(0)) revert ZeroAddress();
        usdc = IERC20(usdc_);
        config = PaircConfig(config_);
    }

    /// @param needCommitment keccak256 of the offchain bounty brief. Never the brief itself.
    function postBounty(bytes32 needCommitment, uint256 amount, uint64 ttl)
        external
        nonReentrant
        returns (uint256 bountyId)
    {
        if (needCommitment == bytes32(0)) revert EmptyCommitment();
        if (amount < MIN_AMOUNT || amount > MAX_AMOUNT) revert BadAmount(amount);
        if (ttl < MIN_TTL || ttl > MAX_TTL) revert BadTtl(ttl);

        uint256 beforeBal = usdc.balanceOf(address(this));
        usdc.safeTransferFrom(msg.sender, address(this), amount);
        if (usdc.balanceOf(address(this)) - beforeBal != amount) revert FeeOnTransferUnsupported();

        bountyId = nextBountyId++;
        uint64 expiresAt = uint64(block.timestamp) + ttl;
        bounties[bountyId] = Bounty({
            poster: msg.sender,
            connector: address(0),
            counterparty: address(0),
            needCommitment: needCommitment,
            matchCommitment: bytes32(0),
            amount: uint128(amount),
            expiresAt: expiresAt,
            feeBps: config.feeBps(),
            posterConfirmed: false,
            counterpartyConfirmed: false,
            status: Status.Funded
        });
        lockedBounties += amount;

        emit BountyPosted(bountyId, msg.sender, needCommitment, amount, expiresAt);
    }

    /// @notice Connector submits a match commitment. The connector cannot name the counterparty.
    function submitMatch(uint256 bountyId, bytes32 matchCommitment) external nonReentrant {
        Bounty storage bounty = bounties[bountyId];
        if (bounty.status != Status.Funded) revert NotFunded();
        if (block.timestamp >= bounty.expiresAt) revert BountyExpiredError();
        if (matchCommitment == bytes32(0)) revert EmptyCommitment();
        if (msg.sender == bounty.poster) revert PosterCannotConnect();

        bounty.connector = msg.sender;
        bounty.matchCommitment = matchCommitment;
        bounty.status = Status.Submitted;

        emit MatchSubmitted(bountyId, msg.sender, matchCommitment);
    }

    /// @notice Poster names the counterparty and confirms that choice.
    /// @dev The connector cannot bind a second wallet they control. Payout still waits for that counterparty.
    function acceptCounterparty(uint256 bountyId, address counterparty) external nonReentrant {
        Bounty storage bounty = bounties[bountyId];
        if (bounty.status != Status.Submitted) revert NotSubmitted();
        if (block.timestamp >= bounty.expiresAt) revert BountyExpiredError();
        if (msg.sender != bounty.poster) revert NotPoster();
        if (bounty.posterConfirmed) revert AlreadyConfirmed();
        if (counterparty == address(0) || counterparty == bounty.poster || counterparty == bounty.connector) {
            revert BadCounterparty();
        }

        bounty.counterparty = counterparty;
        bounty.posterConfirmed = true;
        emit CounterpartyAccepted(bountyId, msg.sender, counterparty);
    }

    /// @notice The poster-named counterparty confirms. Pays the connector only after the poster has accepted them.
    function confirmMatch(uint256 bountyId) external nonReentrant {
        Bounty storage bounty = bounties[bountyId];
        if (bounty.status != Status.Submitted) revert NotSubmitted();
        if (block.timestamp >= bounty.expiresAt) revert BountyExpiredError();
        if (bounty.counterparty == address(0) || msg.sender != bounty.counterparty) revert NotParty();
        if (bounty.counterpartyConfirmed) revert AlreadyConfirmed();

        bounty.counterpartyConfirmed = true;
        emit MatchConfirmed(bountyId, msg.sender);

        if (bounty.posterConfirmed && bounty.counterpartyConfirmed) {
            _complete(bounty, bountyId);
        }
    }

    /// @notice Poster may cancel and recover funds only while no match has been submitted.
    function cancel(uint256 bountyId) external nonReentrant {
        Bounty storage bounty = bounties[bountyId];
        if (bounty.status != Status.Funded) revert NotFunded();
        if (msg.sender != bounty.poster) revert NotPoster();

        uint256 amount = bounty.amount;
        bounty.status = Status.Cancelled;
        lockedBounties -= amount;
        usdc.safeTransfer(bounty.poster, amount);
        emit BountyCancelled(bountyId);
    }

    /// @notice After expiry, anyone can refund the poster if the bounty was not completed.
    function refundExpired(uint256 bountyId) external nonReentrant {
        Bounty storage bounty = bounties[bountyId];
        if (bounty.status != Status.Funded && bounty.status != Status.Submitted) revert NotRefundable();
        if (block.timestamp < bounty.expiresAt) revert NotYetExpired();

        uint256 amount = bounty.amount;
        bounty.status = Status.Expired;
        lockedBounties -= amount;
        usdc.safeTransfer(bounty.poster, amount);
        emit BountyExpired(bountyId);
    }

    function claimFees() external nonReentrant {
        uint256 amount = accruedFees;
        if (amount == 0) revert NothingToClaim();
        accruedFees = 0;
        address treasury = config.treasury();
        usdc.safeTransfer(treasury, amount);
        emit FeesClaimed(treasury, amount);
    }

    function getBounty(uint256 bountyId) external view returns (Bounty memory) {
        return bounties[bountyId];
    }

    function _complete(Bounty storage bounty, uint256 bountyId) private {
        uint256 amount = bounty.amount;
        uint256 fee = (amount * bounty.feeBps) / config.BPS_DENOMINATOR();
        uint256 payout = amount - fee;

        bounty.status = Status.Completed;
        lockedBounties -= amount;
        accruedFees += fee;

        usdc.safeTransfer(bounty.connector, payout);
        emit BountyCompleted(bountyId, bounty.connector, payout, fee);
    }

    error ZeroAddress();
    error EmptyCommitment();
    error BadAmount(uint256 amount);
    error BadTtl(uint64 ttl);
    error FeeOnTransferUnsupported();
    error NotFunded();
    error NotSubmitted();
    error BountyExpiredError();
    error BadCounterparty();
    error PosterCannotConnect();
    error AlreadyConfirmed();
    error NotParty();
    error NotPoster();
    error NotRefundable();
    error NotYetExpired();
    error NothingToClaim();
}
