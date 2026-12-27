// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Script, console2} from "forge-std/Script.sol";
import {PaircConfig} from "../src/PaircConfig.sol";
import {PaircReputation} from "../src/PaircReputation.sol";
import {IntroEscrow} from "../src/IntroEscrow.sol";
import {BountyEscrow} from "../src/BountyEscrow.sol";
import {PaircIdentityRegistry} from "../src/PaircIdentityRegistry.sol";
import {PaircReputationRegistry} from "../src/PaircReputationRegistry.sol";

/// @notice Deploys Pairc contracts.
/// @dev On Arc testnet (chain id 5042002) the script binds to the official ERC-8004
///      registries. On any other chain it deploys the minimal compatible fallbacks.
///
///      Env:
///        PRIVATE_KEY   deployer key (required to broadcast)
///        ADMIN         optional, defaults to deployer
///        TREASURY      optional, defaults to deployer
///        FEE_BPS       optional, default 100 (1%), max 500
///        TIMELOCK      optional seconds, default 2 days
contract Deploy is Script {
    uint256 internal constant ARC_TESTNET = 5_042_002;
    address internal constant ARC_USDC = 0x3600000000000000000000000000000000000000;
    // ERC-20 USDC uses 6 decimals. Native gas USDC uses 18. Escrow amounts are 6-decimal units.
    uint8 internal constant ARC_USDC_DECIMALS = 6;
    address internal constant ARC_IDENTITY = 0x8004A818BFB912233c491871b3d84c89A494BD9e;
    address internal constant ARC_REPUTATION = 0x8004B663056A597Dffe9eCcC1965A193B7388713;
    address internal constant ARC_VALIDATION = 0x8004Cb1BF31DAf7788923b405b754f57acEB4272;
    address internal constant ARC_AGENTIC_COMMERCE = 0x0747EEf0706327138c69792bF28Cd525089e4583;

    function run() external {
        uint256 pk = vm.envUint("PRIVATE_KEY");
        address deployer = vm.addr(pk);
        address admin = vm.envOr("ADMIN", deployer);
        address treasury = vm.envOr("TREASURY", deployer);
        uint16 feeBps = uint16(vm.envOr("FEE_BPS", uint256(100)));
        uint256 timelock = vm.envOr("TIMELOCK", uint256(2 days));

        console2.log("deployer", deployer);
        console2.log("chainId", block.chainid);

        vm.startBroadcast(pk);

        address usdc;
        address identity;
        address erc8004Reputation;

        if (block.chainid == ARC_TESTNET) {
            usdc = ARC_USDC;
            identity = ARC_IDENTITY;
            erc8004Reputation = ARC_REPUTATION;
            console2.log("using official Arc testnet USDC and ERC-8004 registries");
        } else {
            // Local / unknown chain: deploy mocks only when USDC is not provided.
            usdc = vm.envOr("USDC", address(0));
            if (usdc == address(0)) revert("USDC required off Arc testnet");
            PaircIdentityRegistry localIdentity = new PaircIdentityRegistry();
            PaircReputationRegistry localRep = new PaircReputationRegistry(address(localIdentity));
            identity = address(localIdentity);
            erc8004Reputation = address(localRep);
        }

        PaircConfig config = new PaircConfig(admin, treasury, feeBps, timelock);
        PaircReputation reputation = new PaircReputation(identity, erc8004Reputation);
        IntroEscrow introEscrow = new IntroEscrow(usdc, identity, address(reputation), address(config));
        BountyEscrow bountyEscrow = new BountyEscrow(usdc, address(config));
        reputation.setRecorder(address(introEscrow));
        if (block.chainid == ARC_TESTNET && admin == deployer) {
            // Dispute reads stay compatible with the official Validation Registry.
            // The validator role itself remains the deployer until it is decentralized.
            config.setValidationRegistry(ARC_VALIDATION);
        }

        vm.stopBroadcast();

        console2.log("PaircConfig", address(config));
        console2.log("PaircReputation", address(reputation));
        console2.log("IntroEscrow", address(introEscrow));
        console2.log("BountyEscrow", address(bountyEscrow));
        console2.log("IdentityRegistry", identity);
        console2.log("ReputationRegistry", erc8004Reputation);
        console2.log("USDC", usdc);
        console2.log("USDC ERC-20 decimals", ARC_USDC_DECIMALS);
        if (block.chainid == ARC_TESTNET) {
            console2.log("ValidationRegistry", ARC_VALIDATION);
            console2.log("AgenticCommerce", ARC_AGENTIC_COMMERCE);
        }

        string memory json = "deploy";
        vm.serializeUint(json, "chainId", block.chainid);
        vm.serializeUint(json, "usdcDecimals", ARC_USDC_DECIMALS);
        vm.serializeAddress(json, "deployer", deployer);
        vm.serializeAddress(json, "admin", admin);
        vm.serializeAddress(json, "treasury", treasury);
        vm.serializeAddress(json, "usdc", usdc);
        vm.serializeAddress(json, "identityRegistry", identity);
        vm.serializeAddress(json, "erc8004Reputation", erc8004Reputation);
        vm.serializeAddress(json, "validationRegistry", block.chainid == ARC_TESTNET ? ARC_VALIDATION : address(0));
        vm.serializeAddress(json, "agenticCommerce", block.chainid == ARC_TESTNET ? ARC_AGENTIC_COMMERCE : address(0));
        vm.serializeAddress(json, "config", address(config));
        vm.serializeAddress(json, "paircReputation", address(reputation));
        vm.serializeAddress(json, "introEscrow", address(introEscrow));
        string memory out = vm.serializeAddress(json, "bountyEscrow", address(bountyEscrow));

        string memory path = string.concat("deployments/", vm.toString(block.chainid), ".json");
        vm.writeJson(out, path);
        console2.log("wrote", path);
    }
}
