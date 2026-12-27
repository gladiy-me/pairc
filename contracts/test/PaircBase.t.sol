// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";
import {MockUSDC} from "../src/mocks/MockUSDC.sol";
import {PaircIdentityRegistry} from "../src/PaircIdentityRegistry.sol";
import {PaircReputationRegistry} from "../src/PaircReputationRegistry.sol";
import {PaircReputation} from "../src/PaircReputation.sol";
import {PaircConfig} from "../src/PaircConfig.sol";
import {IntroEscrow} from "../src/IntroEscrow.sol";
import {BountyEscrow} from "../src/BountyEscrow.sol";

abstract contract PaircBase is Test {
    MockUSDC internal usdc;
    PaircIdentityRegistry internal identity;
    PaircReputationRegistry internal erc8004Rep;
    PaircReputation internal reputation;
    PaircConfig internal config;
    IntroEscrow internal intros;
    BountyEscrow internal bounties;

    address internal admin = makeAddr("admin");
    address internal treasury = makeAddr("treasury");
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");
    address internal carol = makeAddr("carol");
    address internal dave = makeAddr("dave");

    uint256 internal aliceAgent;
    uint256 internal bobAgent;
    uint256 internal carolAgent;

    uint16 internal constant FEE_BPS = 100; // 1%
    uint256 internal constant TIMELOCK = 2 days;

    function setUp() public virtual {
        usdc = new MockUSDC();
        identity = new PaircIdentityRegistry();
        erc8004Rep = new PaircReputationRegistry(address(identity));
        reputation = new PaircReputation(address(identity), address(erc8004Rep));
        config = new PaircConfig(admin, treasury, FEE_BPS, TIMELOCK);
        intros = new IntroEscrow(address(usdc), address(identity), address(reputation), address(config));
        bounties = new BountyEscrow(address(usdc), address(config));
        reputation.setRecorder(address(intros));

        aliceAgent = _register(alice);
        bobAgent = _register(bob);
        carolAgent = _register(carol);

        usdc.mint(alice, 10_000_000_000); // 10,000 USDC
        usdc.mint(bob, 10_000_000_000);
        usdc.mint(carol, 10_000_000_000);
        usdc.mint(dave, 10_000_000_000);

        vm.prank(alice);
        usdc.approve(address(intros), type(uint256).max);
        vm.prank(bob);
        usdc.approve(address(intros), type(uint256).max);
        vm.prank(carol);
        usdc.approve(address(intros), type(uint256).max);
        vm.prank(alice);
        usdc.approve(address(bounties), type(uint256).max);
        vm.prank(bob);
        usdc.approve(address(bounties), type(uint256).max);
        vm.prank(carol);
        usdc.approve(address(bounties), type(uint256).max);
    }

    function _register(address who) internal returns (uint256 agentId) {
        vm.prank(who);
        agentId = identity.register("ipfs://pairc-test");
    }

    function _open(address requester, address recipient, uint256 reqAgent, uint256 recAgent, uint256 stake)
        internal
        returns (uint256 introId)
    {
        vm.prank(requester);
        introId = intros.openIntro(recipient, reqAgent, recAgent, keccak256("proposal"), stake, 1 days);
    }

    function _fit(address recipient, uint256 introId) internal {
        vm.prank(recipient);
        intros.acceptAgentFit(introId);
    }
}
