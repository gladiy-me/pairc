// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {ERC721URIStorage} from "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";

/// @title PaircIdentityRegistry
/// @notice Minimal ERC-8004-compatible identity registry for local chains and tests.
/// @dev Arc testnet already hosts the official registry. Deploy scripts use that
///      address on chain 5042002 and only deploy this fallback elsewhere.
///      Agent ids start at 0, matching the live Arc registry.
contract PaircIdentityRegistry is ERC721URIStorage {
    uint256 private _nextId;

    event Registered(uint256 indexed agentId, string agentURI, address indexed owner);
    event URIUpdated(uint256 indexed agentId, string newURI, address indexed updatedBy);

    constructor() ERC721("Pairc Agent", "PAIRC") {}

    function register(string calldata agentURI) external returns (uint256 agentId) {
        agentId = _nextId++;
        _safeMint(msg.sender, agentId);
        _setTokenURI(agentId, agentURI);
        emit Registered(agentId, agentURI, msg.sender);
    }

    function setAgentURI(uint256 agentId, string calldata newURI) external {
        address owner = ownerOf(agentId);
        if (msg.sender != owner && getApproved(agentId) != msg.sender && !isApprovedForAll(owner, msg.sender)) {
            revert NotAuthorized(msg.sender, agentId);
        }
        _setTokenURI(agentId, newURI);
        emit URIUpdated(agentId, newURI, msg.sender);
    }

    /// @notice Next id that `register` will assign. Useful because the registry has no totalSupply.
    function nextAgentId() external view returns (uint256) {
        return _nextId;
    }

    error NotAuthorized(address caller, uint256 agentId);
}
