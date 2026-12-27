// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IERC8004Identity} from "./interfaces/IERC8004Identity.sol";

/// @title PaircReputationRegistry
/// @notice Minimal ERC-8004-compatible reputation registry for local chains and tests.
/// @dev Enforces the ERC-8004 rule that an agent owner cannot leave feedback on their own agent.
///      `getSummary` requires an explicit client list so callers can resist sybil feedback.
contract PaircReputationRegistry {
    IERC8004Identity public immutable identityRegistry;

    struct Feedback {
        int128 value;
        uint8 valueDecimals;
        bool revoked;
    }

    mapping(uint256 agentId => mapping(address client => Feedback[])) private _feedback;
    mapping(uint256 agentId => address[]) private _clients;
    mapping(uint256 agentId => mapping(address client => bool)) private _seen;

    event NewFeedback(
        uint256 indexed agentId,
        address indexed clientAddress,
        uint64 feedbackIndex,
        int128 value,
        uint8 valueDecimals,
        string tag1,
        string tag2,
        bytes32 feedbackHash
    );

    constructor(address identityRegistry_) {
        if (identityRegistry_ == address(0)) revert ZeroAddress();
        identityRegistry = IERC8004Identity(identityRegistry_);
    }

    function getIdentityRegistry() external view returns (address) {
        return address(identityRegistry);
    }

    function giveFeedback(
        uint256 agentId,
        int128 value,
        uint8 valueDecimals,
        string calldata tag1,
        string calldata tag2,
        string calldata,
        string calldata,
        bytes32 feedbackHash
    ) external {
        if (valueDecimals > 18) revert BadDecimals();
        address owner = identityRegistry.ownerOf(agentId);
        if (msg.sender == owner) revert SelfFeedback();

        if (!_seen[agentId][msg.sender]) {
            _seen[agentId][msg.sender] = true;
            _clients[agentId].push(msg.sender);
        }

        _feedback[agentId][msg.sender].push(Feedback({value: value, valueDecimals: valueDecimals, revoked: false}));
        uint64 index = uint64(_feedback[agentId][msg.sender].length);
        emit NewFeedback(agentId, msg.sender, index, value, valueDecimals, tag1, tag2, feedbackHash);
    }

    function getClients(uint256 agentId) external view returns (address[] memory) {
        return _clients[agentId];
    }

    /// @notice Average of non-revoked feedback from `clientAddresses`, scaled to 0 decimals.
    function getSummary(uint256 agentId, address[] calldata clientAddresses, string calldata, string calldata)
        external
        view
        returns (uint64 count, int128 summaryValue, uint8 summaryValueDecimals)
    {
        if (clientAddresses.length == 0) revert EmptyClients();
        int256 sum;
        for (uint256 i = 0; i < clientAddresses.length; i++) {
            Feedback[] storage list = _feedback[agentId][clientAddresses[i]];
            for (uint256 j = 0; j < list.length; j++) {
                if (list[j].revoked) continue;
                // Normalize to 0 decimals by truncating extra precision.
                int256 scaled = int256(list[j].value);
                if (list[j].valueDecimals > 0) {
                    scaled = scaled / int256(10 ** uint256(list[j].valueDecimals));
                }
                sum += scaled;
                count += 1;
            }
        }
        summaryValue = count == 0 ? int128(0) : int128(sum / int256(uint256(count)));
        summaryValueDecimals = 0;
    }

    error ZeroAddress();
    error BadDecimals();
    error SelfFeedback();
    error EmptyClients();
}
