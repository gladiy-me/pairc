// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @title IERC8004Validation
/// @notice Minimal ERC-8004 Validation Registry surface used by Pairc disputes.
/// @dev Matches the registry on Arc testnet at
///      0x8004Cb1BF31DAf7788923b405b754f57acEB4272.
///      A response of 50 or higher upholds the spam mark. Below 50 overturns it.
interface IERC8004Validation {
    function validationRequest(address validator, uint256 agentId, string calldata requestURI, bytes32 requestHash)
        external;

    function getValidationStatus(bytes32 requestHash)
        external
        view
        returns (
            address validatorAddress,
            uint256 agentId,
            uint8 response,
            bytes32 responseHash,
            string memory tag,
            uint256 lastUpdate
        );
}
