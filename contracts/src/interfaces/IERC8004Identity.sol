// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @title IERC8004Identity
/// @notice Minimal ERC-8004 Identity Registry surface used by Pairc.
/// @dev Matches the registry deployed on Arc testnet at
///      0x8004A818BFB912233c491871b3d84c89A494BD9e. Agent ids are ERC-721 token ids
///      and may be zero.
interface IERC8004Identity {
    function ownerOf(uint256 agentId) external view returns (address);
    function register(string calldata agentURI) external returns (uint256 agentId);
    function tokenURI(uint256 agentId) external view returns (string memory);
}
