// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @title IERC8004Reputation
/// @notice Minimal ERC-8004 Reputation Registry surface used by Pairc.
/// @dev Matches the registry deployed on Arc testnet at
///      0x8004B663056A597Dffe9eCcC1965A193B7388713.
///      The feedback submitter must not be the agent owner or an approved operator.
interface IERC8004Reputation {
    function giveFeedback(
        uint256 agentId,
        int128 value,
        uint8 valueDecimals,
        string calldata tag1,
        string calldata tag2,
        string calldata endpoint,
        string calldata feedbackURI,
        bytes32 feedbackHash
    ) external;

    function getIdentityRegistry() external view returns (address);
}
