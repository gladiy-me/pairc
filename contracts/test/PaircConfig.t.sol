// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {PaircBase} from "./PaircBase.t.sol";
import {PaircConfig} from "../src/PaircConfig.sol";
import {PaircReputation} from "../src/PaircReputation.sol";
import {PaircReputationRegistry} from "../src/PaircReputationRegistry.sol";

contract PaircConfigTest is PaircBase {
    function test_feeChangeRequiresTimelock() public {
        vm.prank(admin);
        config.scheduleFeeChange(dave, 250);

        vm.expectRevert(abi.encodeWithSelector(PaircConfig.TimelockPending.selector, uint64(block.timestamp + TIMELOCK)));
        config.executeFeeChange();

        vm.warp(block.timestamp + TIMELOCK);
        config.executeFeeChange();
        assertEq(config.feeBps(), 250);
        assertEq(config.treasury(), dave);
    }

    function test_feeCannotExceedCap() public {
        vm.prank(admin);
        vm.expectRevert(abi.encodeWithSelector(PaircConfig.FeeTooHigh.selector, uint16(501)));
        config.scheduleFeeChange(treasury, 501);
    }

    function test_onlyAdminSchedulesAndCancelWorks() public {
        vm.prank(alice);
        vm.expectRevert(PaircConfig.NotAdmin.selector);
        config.scheduleFeeChange(treasury, 10);

        vm.prank(admin);
        config.scheduleFeeChange(treasury, 10);
        vm.prank(admin);
        config.cancelFeeChange();
        vm.expectRevert(PaircConfig.NoPendingChange.selector);
        config.executeFeeChange();
    }

    function test_adminTransferIsTwoStep() public {
        vm.prank(admin);
        config.transferAdmin(dave);
        vm.prank(alice);
        vm.expectRevert(PaircConfig.NotPendingAdmin.selector);
        config.acceptAdmin();
        vm.prank(dave);
        config.acceptAdmin();
        assertEq(config.admin(), dave);
    }

    function test_constructorRejectsFeeAboveCap() public {
        vm.expectRevert(abi.encodeWithSelector(PaircConfig.FeeTooHigh.selector, uint16(501)));
        new PaircConfig(admin, treasury, 501, TIMELOCK);
    }

    function test_recorderCanBeSetOnlyOnce() public {
        vm.expectRevert(PaircReputation.RecorderLocked.selector);
        reputation.setRecorder(address(intros));
    }

    function test_ownerCannotGiveSelfFeedback() public {
        vm.prank(alice);
        vm.expectRevert(PaircReputationRegistry.SelfFeedback.selector);
        erc8004Rep.giveFeedback(aliceAgent, 100, 0, "pairc", "accepted", "", "", bytes32(0));
    }

    function test_summaryRequiresClientList() public {
        address[] memory empty = new address[](0);
        vm.expectRevert(PaircReputationRegistry.EmptyClients.selector);
        erc8004Rep.getSummary(aliceAgent, empty, "", "");
    }

    function testFuzz_timelockBoundary(uint32 warpBy) public {
        vm.prank(admin);
        config.scheduleFeeChange(treasury, 50);
        uint256 eta = block.timestamp + TIMELOCK;
        uint256 delta = bound(uint256(warpBy), 0, TIMELOCK - 1);
        vm.warp(block.timestamp + delta);
        vm.expectRevert(abi.encodeWithSelector(PaircConfig.TimelockPending.selector, uint64(eta)));
        config.executeFeeChange();
    }
}
