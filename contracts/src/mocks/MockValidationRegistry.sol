// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @title MockValidationRegistry
/// @notice Minimal ERC-8004 Validation Registry for local dispute tests.
/// @dev Does not enforce the owner-or-operator rule. The live Arc registry does.
contract MockValidationRegistry {
    struct Status {
        address validatorAddress;
        uint256 agentId;
        uint8 response;
        bytes32 responseHash;
        string tag;
        uint256 lastUpdate;
        bool exists;
    }

    mapping(bytes32 requestHash => Status) private _status;

    function validationRequest(address validatorAddress, uint256 agentId, string calldata, bytes32 requestHash)
        external
    {
        Status storage s = _status[requestHash];
        s.validatorAddress = validatorAddress;
        s.agentId = agentId;
        s.exists = true;
    }

    function respond(bytes32 requestHash, uint8 response) external {
        Status storage s = _status[requestHash];
        if (!s.exists) revert MissingRequest();
        if (msg.sender != s.validatorAddress) revert NotValidator();
        s.response = response;
        s.lastUpdate = block.timestamp;
    }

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
        )
    {
        Status storage s = _status[requestHash];
        return (s.validatorAddress, s.agentId, s.response, s.responseHash, s.tag, s.lastUpdate);
    }

    error MissingRequest();
    error NotValidator();
}
