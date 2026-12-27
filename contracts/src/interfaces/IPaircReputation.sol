// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @notice Outcome recorded for the agent that opened an intro.
enum IntroOutcome {
    Accepted,
    Declined,
    Spam,
    Expired
}

interface IPaircReputation {
    function record(uint256 agentId, address counterparty, IntroOutcome outcome, bytes32 introCommitment) external;

    /// @notice Negative signal on a recipient whose spam mark was overturned.
    function recordMarkerFault(uint256 agentId, address counterparty, bytes32 introCommitment) external;
}
