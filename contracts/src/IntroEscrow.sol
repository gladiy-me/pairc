// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC8004Identity} from "./interfaces/IERC8004Identity.sol";
import {IERC8004Validation} from "./interfaces/IERC8004Validation.sol";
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
///      - recipient marks spam after their agent accepted the fit -> treated as a
///        decline. Full refund, no slash, no spam hit on the sender.
///      - recipient marks spam before agent acceptance -> partial slash, held
///        during a dispute window, unless the recipient's spam-mark rate is
///        already above the configured threshold
///      - timeout after expiry -> anyone may refund the full stake to the requester
///
///      The admin cannot redirect, freeze, or withdraw a pending stake.
///      Dispute resolution by `PaircConfig.validator` is an MVP centralization point.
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
        Expired,
        SpamDisputed,
        SpamOverturned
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
        bool agentAccepted;
        uint64 disputeDeadline;
        uint128 slashHeld;
        bytes32 disputeHash;
    }

    IERC20 public immutable usdc;
    IERC8004Identity public immutable identityRegistry;
    IPaircReputation public immutable reputation;
    PaircConfig public immutable config;

    uint256 public nextIntroId = 1;
    uint256 public accruedFees;
    uint256 public lockedStakes;
    uint256 public heldSlashes;

    struct PenaltyTerms {
        uint16 slashBps;
        uint16 spamRateBps;
        uint16 spamRateMinSample;
        uint64 disputeWindow;
        uint64 resolutionWindow;
    }

    /// @notice Immutable economic terms for each funded introduction.
    mapping(uint256 introId => PenaltyTerms) public penaltyTerms;
    mapping(uint256 introId => Intro) public intros;
    mapping(address recipient => uint256) public introsReceived;
    mapping(address recipient => uint256) public spamMarks;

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
    event AgentFitAccepted(uint256 indexed introId, uint256 indexed recipientAgentId);
    event IntroAccepted(uint256 indexed introId);
    event IntroDeclined(uint256 indexed introId);
    event RecipientOverrodeAgent(uint256 indexed introId, address indexed recipient);
    event IntroMarkedSpam(uint256 indexed introId, uint256 slashedAmount, uint256 refundedAmount);
    event SpamMarkRateLimited(uint256 indexed introId, address indexed recipient);
    event SpamDisputed(uint256 indexed introId, bytes32 indexed requestHash, address indexed validator);
    event SpamFinalized(uint256 indexed introId, uint256 slashedAmount);
    event SpamDisputeResolved(uint256 indexed introId, bool upheld);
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
            status: Status.Pending,
            agentAccepted: false,
            disputeDeadline: 0,
            slashHeld: 0,
            disputeHash: bytes32(0)
        });
        penaltyTerms[introId] = PenaltyTerms({
            slashBps: config.slashBps(),
            spamRateBps: config.spamRateBps(),
            spamRateMinSample: config.spamRateMinSample(),
            disputeWindow: config.disputeWindow(),
            resolutionWindow: config.disputeResolutionWindow()
        });
        lockedStakes += stake;
        introsReceived[recipient] += 1;

        emit IntroOpened(
            introId, msg.sender, recipient, requesterAgentId, recipientAgentId, commitment, stake, expiresAt
        );
    }

    /// @notice Recipient agent accepts the intro as a fit. The human decision comes after this.
    function acceptAgentFit(uint256 introId) external {
        Intro storage intro = _pending(introId);
        if (identityRegistry.ownerOf(intro.recipientAgentId) != msg.sender) revert NotAgentOwner();
        if (intro.agentAccepted) revert AlreadyAcceptedFit();
        intro.agentAccepted = true;
        emit AgentFitAccepted(introId, intro.recipientAgentId);
    }

    function accept(uint256 introId) external nonReentrant {
        Intro storage intro = _pending(introId);
        if (msg.sender != intro.recipient) revert NotRecipient();
        if (!intro.agentAccepted) revert AgentFitRequired();
        _refund(intro, Status.Accepted, IntroOutcome.Accepted);
        emit IntroAccepted(introId);
    }

    function decline(uint256 introId) external nonReentrant {
        Intro storage intro = _pending(introId);
        if (msg.sender != intro.recipient) revert NotRecipient();
        if (!intro.agentAccepted) revert AgentFitRequired();
        _refund(intro, Status.Declined, IntroOutcome.Declined);
        emit IntroDeclined(introId);
    }

    /// @notice Recipient marks the intro as spam.
    /// @dev If the recipient agent already accepted the fit, the mark is a decline:
    ///      full refund, no slash, no spam reputation on the sender. Otherwise a
    ///      configurable share is held for the treasury and the rest returns to the
    ///      sender. The recipient is never paid. A recipient whose spam-mark rate is
    ///      already above the threshold cannot slash; that mark falls back to a decline.
    function markSpam(uint256 introId) external nonReentrant {
        Intro storage intro = _pending(introId);
        if (msg.sender != intro.recipient) revert NotRecipient();

        spamMarks[intro.recipient] += 1;

        if (intro.agentAccepted) {
            _refund(intro, Status.Declined, IntroOutcome.Declined);
            emit RecipientOverrodeAgent(introId, intro.recipient);
            emit IntroDeclined(introId);
            return;
        }

        PenaltyTerms storage terms = penaltyTerms[introId];
        if (_rateLimited(intro.recipient, terms)) {
            _refund(intro, Status.Declined, IntroOutcome.Declined);
            emit SpamMarkRateLimited(introId, intro.recipient);
            emit IntroDeclined(introId);
            return;
        }

        uint256 stake = intro.stake;
        uint256 slash = (stake * terms.slashBps) / config.BPS_DENOMINATOR();
        uint256 refund = stake - slash;

        intro.status = Status.Spam;
        intro.slashHeld = uint128(slash);
        intro.disputeDeadline = uint64(block.timestamp) + terms.disputeWindow;
        lockedStakes -= stake;
        heldSlashes += slash;

        if (refund != 0) usdc.safeTransfer(intro.requester, refund);
        emit IntroMarkedSpam(introId, slash, refund);
    }

    /// @notice Sender disputes a spam mark while the slash is still held.
    /// @dev Posts a best-effort ERC-8004 validation request. The official registry
    ///      accepts that call only from the agent owner or an approved operator, so
    ///      a revert here does not block the dispute. The MVP resolver is the
    ///      configured validator. That role is a centralization point.
    function disputeSpam(uint256 introId) external nonReentrant {
        Intro storage intro = intros[introId];
        if (intro.status != Status.Spam) revert NotSlashable();
        if (msg.sender != intro.requester) revert NotRequester();
        if (block.timestamp >= intro.disputeDeadline) revert DisputeWindowClosed();

        bytes32 requestHash = keccak256(abi.encode(introId, intro.commitment, "pairc-spam-dispute"));
        intro.status = Status.SpamDisputed;
        intro.disputeHash = requestHash;
        intro.disputeDeadline = uint64(block.timestamp) + penaltyTerms[introId].resolutionWindow;

        address registry = config.validationRegistry();
        if (registry != address(0)) {
            try IERC8004Validation(registry).validationRequest(
                config.validator(), intro.recipientAgentId, "", requestHash
            ) {} catch {}
        }

        emit SpamDisputed(introId, requestHash, config.validator());
    }

    /// @notice After the dispute window, anyone can release an undisputed slash to the treasury bucket.
    function finalizeSpam(uint256 introId) external nonReentrant {
        Intro storage intro = intros[introId];
        if (intro.status != Status.Spam) revert NotSlashable();
        if (block.timestamp < intro.disputeDeadline) revert DisputeWindowOpen();
        _uphold(intro, introId);
    }

    /// @notice MVP resolver. The configured validator upholds or overturns a dispute.
    /// @dev This role is centralized. Later it should be replaced by the validation registry alone.
    function resolveDispute(uint256 introId, bool upheld) external nonReentrant {
        if (msg.sender != config.validator()) revert NotValidator();
        Intro storage intro = intros[introId];
        if (intro.status != Status.SpamDisputed) revert NotDisputed();
        if (upheld) _uphold(intro, introId);
        else _overturn(intro, true);
        emit SpamDisputeResolved(introId, upheld);
    }

    /// @notice Apply a validation-registry response for this dispute, if the named validator has answered.
    /// @dev Response >= 50 upholds the spam mark. Response < 50 overturns it.
    function syncValidation(uint256 introId) external nonReentrant {
        Intro storage intro = intros[introId];
        if (intro.status != Status.SpamDisputed) revert NotDisputed();
        address registry = config.validationRegistry();
        if (registry == address(0)) revert NoValidationRegistry();

        (address validator, uint256 agentId, uint8 response,,, uint256 lastUpdate) =
            IERC8004Validation(registry).getValidationStatus(intro.disputeHash);
        if (lastUpdate == 0) revert ValidationPending();
        if (validator != config.validator()) revert WrongValidator();
        if (agentId != intro.recipientAgentId) revert WrongValidator();

        bool upheld = response >= 50;
        if (upheld) _uphold(intro, introId);
        else _overturn(intro, true);
        emit SpamDisputeResolved(introId, upheld);
    }

    /// @notice If a dispute is still unresolved after the resolution window, refund the sender.
    /// @dev Fail closed for the stake: an unanswered dispute returns the held slash.
    ///      The marker is not faulted, because no validator ruled the mark false.
    function expireDispute(uint256 introId) external nonReentrant {
        Intro storage intro = intros[introId];
        if (intro.status != Status.SpamDisputed) revert NotDisputed();
        if (block.timestamp < intro.disputeDeadline) revert DisputeWindowOpen();
        _overturn(intro, false);
        emit SpamDisputeResolved(introId, false);
    }

    /// @notice Anyone may release a timed-out stake back to the requester.
    function expire(uint256 introId) external nonReentrant {
        Intro storage intro = intros[introId];
        if (intro.status != Status.Pending) revert NotPending();
        if (block.timestamp < intro.expiresAt) revert NotYetExpired();
        _refund(intro, Status.Expired, IntroOutcome.Expired);
        emit IntroExpired(introId);
    }

    /// @notice Send accrued protocol fees to the current treasury. Cannot touch locked stakes or held slashes.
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

    function _rateLimited(address recipient, PenaltyTerms storage terms) private view returns (bool) {
        uint256 received = introsReceived[recipient];
        if (received < terms.spamRateMinSample) return false;
        return spamMarks[recipient] * config.BPS_DENOMINATOR() > received * terms.spamRateBps;
    }

    function _refund(Intro storage intro, Status status, IntroOutcome outcome) private {
        uint256 stake = intro.stake;
        intro.status = status;
        lockedStakes -= stake;
        reputation.record(intro.requesterAgentId, intro.recipient, outcome, intro.commitment);
        usdc.safeTransfer(intro.requester, stake);
    }

    function _uphold(Intro storage intro, uint256 introId) private {
        uint256 slash = intro.slashHeld;
        intro.slashHeld = 0;
        intro.status = Status.Spam;
        heldSlashes -= slash;
        accruedFees += slash;
        reputation.record(intro.requesterAgentId, intro.recipient, IntroOutcome.Spam, intro.commitment);
        emit SpamFinalized(introId, slash);
    }

    function _overturn(Intro storage intro, bool faultMarker) private {
        uint256 slash = intro.slashHeld;
        intro.slashHeld = 0;
        intro.status = Status.SpamOverturned;
        heldSlashes -= slash;
        reputation.record(intro.requesterAgentId, intro.recipient, IntroOutcome.Declined, intro.commitment);
        if (faultMarker) {
            reputation.recordMarkerFault(intro.recipientAgentId, intro.requester, intro.commitment);
        }
        if (slash != 0) usdc.safeTransfer(intro.requester, slash);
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
    error NotRequester();
    error NotPending();
    error IntroExpiredError();
    error NotYetExpired();
    error NothingToClaim();
    error AgentFitRequired();
    error AlreadyAcceptedFit();
    error NotSlashable();
    error NotDisputed();
    error DisputeWindowClosed();
    error DisputeWindowOpen();
    error NotValidator();
    error NoValidationRegistry();
    error ValidationPending();
    error WrongValidator();
}
