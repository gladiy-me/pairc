// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IPaircReputation, IntroOutcome} from "./interfaces/IPaircReputation.sol";
import {IERC8004Identity} from "./interfaces/IERC8004Identity.sol";
import {IERC8004Reputation} from "./interfaces/IERC8004Reputation.sol";

/// @title PaircReputation
/// @notice Protocol reputation for Pairc agents: accepted vs declined, spam, and expired intros.
/// @dev Only the intro escrow may record outcomes. Scores are counts, not a single
///      number an admin can edit. Unique counterparties are tracked so a reader can
///      discount repeated feedback from the same wallet (sybil / wash intros).
///
///      After a local record, the contract attempts ERC-8004 `giveFeedback` on the
///      configured reputation registry. The call is best-effort: a registry revert
///      must not freeze stake settlement. The escrow is not the agent owner, which
///      satisfies the ERC-8004 self-feedback ban. Feedback values:
///      accepted = 100, declined = 40, expired = 50, spam = 0, all with tag1 "pairc".
contract PaircReputation is IPaircReputation {
    IERC8004Identity public immutable identityRegistry;
    IERC8004Reputation public immutable erc8004Reputation;

    address public immutable deployer;
    address public recorder;
    bool public recorderLocked;

    struct Score {
        uint64 accepted;
        uint64 declined;
        uint64 spam;
        uint64 expired;
        uint64 uniqueCounterparties;
    }

    mapping(uint256 agentId => Score) public scores;
    mapping(uint256 agentId => mapping(address counterparty => bool)) public seenCounterparty;
    mapping(uint256 agentId => uint64) public markerFaults;

    event RecorderSet(address indexed recorder);
    event OutcomeRecorded(
        uint256 indexed agentId,
        address indexed counterparty,
        IntroOutcome outcome,
        bytes32 indexed introCommitment,
        bool erc8004Posted
    );
    event MarkerFaultRecorded(uint256 indexed agentId, address indexed counterparty, bytes32 indexed introCommitment);

    constructor(address identityRegistry_, address erc8004Reputation_) {
        if (identityRegistry_ == address(0)) revert ZeroAddress();
        identityRegistry = IERC8004Identity(identityRegistry_);
        erc8004Reputation = IERC8004Reputation(erc8004Reputation_);
        deployer = msg.sender;
    }

    /// @notice Bind the only address allowed to record outcomes. Callable once.
    function setRecorder(address recorder_) external {
        if (msg.sender != deployer) revert NotDeployer();
        if (recorderLocked) revert RecorderLocked();
        if (recorder_ == address(0)) revert ZeroAddress();
        recorder = recorder_;
        recorderLocked = true;
        emit RecorderSet(recorder_);
    }

    function record(uint256 agentId, address counterparty, IntroOutcome outcome, bytes32 introCommitment) external {
        if (msg.sender != recorder) revert NotRecorder();
        if (counterparty == address(0)) revert ZeroAddress();
        // Reverts if the agent id was never minted.
        identityRegistry.ownerOf(agentId);

        Score storage s = scores[agentId];
        if (outcome == IntroOutcome.Accepted) s.accepted += 1;
        else if (outcome == IntroOutcome.Declined) s.declined += 1;
        else if (outcome == IntroOutcome.Spam) s.spam += 1;
        else s.expired += 1;

        if (!seenCounterparty[agentId][counterparty]) {
            seenCounterparty[agentId][counterparty] = true;
            s.uniqueCounterparties += 1;
        }

        bool posted = _tryErc8004(agentId, outcome, introCommitment);
        emit OutcomeRecorded(agentId, counterparty, outcome, introCommitment, posted);
    }

    function recordMarkerFault(uint256 agentId, address counterparty, bytes32 introCommitment) external {
        if (msg.sender != recorder) revert NotRecorder();
        if (counterparty == address(0)) revert ZeroAddress();
        identityRegistry.ownerOf(agentId);
        markerFaults[agentId] += 1;
        if (address(erc8004Reputation) != address(0)) {
            try erc8004Reputation.giveFeedback(agentId, 0, 0, "pairc", "marker-fault", "", "", introCommitment) {} catch {}
        }
        emit MarkerFaultRecorded(agentId, counterparty, introCommitment);
    }

    /// @notice Acceptance rate in basis points among resolved intros that were not expiries.
    /// @dev Returns 0 when the agent has no accepted/declined/spam history.
    function acceptanceBps(uint256 agentId) external view returns (uint256) {
        Score memory s = scores[agentId];
        uint256 resolved = uint256(s.accepted) + uint256(s.declined) + uint256(s.spam);
        if (resolved == 0) return 0;
        return (uint256(s.accepted) * 10_000) / resolved;
    }

    function _tryErc8004(uint256 agentId, IntroOutcome outcome, bytes32 introCommitment) private returns (bool) {
        if (address(erc8004Reputation) == address(0)) return false;

        int128 value;
        string memory tag2;
        if (outcome == IntroOutcome.Accepted) {
            value = 100;
            tag2 = "accepted";
        } else if (outcome == IntroOutcome.Declined) {
            value = 40;
            tag2 = "declined";
        } else if (outcome == IntroOutcome.Expired) {
            value = 50;
            tag2 = "expired";
        } else {
            value = 0;
            tag2 = "spam";
        }

        try erc8004Reputation.giveFeedback(agentId, value, 0, "pairc", tag2, "", "", introCommitment) {
            return true;
        } catch {
            return false;
        }
    }

    error ZeroAddress();
    error NotDeployer();
    error RecorderLocked();
    error NotRecorder();
}
