// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {PaircBase} from "./PaircBase.t.sol";
import {BountyEscrow} from "../src/BountyEscrow.sol";

contract BountyEscrowTest is PaircBase {
    uint256 internal constant AMOUNT = 25_000_000; // 25 USDC

    function _post() internal returns (uint256 id) {
        vm.prank(alice);
        id = bounties.postBounty(keccak256("need: mobile marketer"), AMOUNT, 7 days);
    }

    function test_bothConfirmationsPayConnectorMinusFee() public {
        uint256 id = _post();
        vm.prank(carol);
        bounties.submitMatch(id, keccak256("match"));

        vm.prank(alice);
        bounties.acceptCounterparty(id, bob);
        assertEq(uint8(bounties.getBounty(id).status), uint8(BountyEscrow.Status.Submitted));

        uint256 carolBefore = usdc.balanceOf(carol);
        vm.prank(bob);
        bounties.confirmMatch(id);

        uint256 fee = (AMOUNT * FEE_BPS) / 10_000;
        assertEq(usdc.balanceOf(carol), carolBefore + AMOUNT - fee);
        assertEq(bounties.accruedFees(), fee);
        assertEq(uint8(bounties.getBounty(id).status), uint8(BountyEscrow.Status.Completed));
        assertEq(bounties.lockedBounties(), 0);

        bounties.claimFees();
        assertEq(usdc.balanceOf(treasury), fee);
    }

    function test_oneConfirmationDoesNotPay() public {
        uint256 id = _post();
        vm.prank(carol);
        bounties.submitMatch(id, keccak256("match"));
        vm.prank(bob);
        vm.expectRevert(BountyEscrow.NotParty.selector);
        bounties.confirmMatch(id);
        assertEq(usdc.balanceOf(carol), 10_000_000_000);
        assertEq(bounties.lockedBounties(), AMOUNT);
    }

    function test_expiryRefundsPosterEvenAfterSubmit() public {
        uint256 before = usdc.balanceOf(alice);
        uint256 id = _post();
        vm.prank(carol);
        bounties.submitMatch(id, keccak256("match"));
        vm.prank(alice);
        bounties.acceptCounterparty(id, bob);

        vm.warp(block.timestamp + 7 days);
        vm.prank(dave);
        bounties.refundExpired(id);

        assertEq(usdc.balanceOf(alice), before);
        assertEq(uint8(bounties.getBounty(id).status), uint8(BountyEscrow.Status.Expired));
    }

    function test_cancelOnlyBeforeMatch() public {
        uint256 id = _post();
        vm.prank(alice);
        bounties.cancel(id);
        assertEq(uint8(bounties.getBounty(id).status), uint8(BountyEscrow.Status.Cancelled));

        uint256 id2 = _post();
        vm.prank(carol);
        bounties.submitMatch(id2, keccak256("match"));
        vm.prank(alice);
        vm.expectRevert(BountyEscrow.NotFunded.selector);
        bounties.cancel(id2);
    }

    function test_strangerCannotConfirmOrConnectAsPoster() public {
        uint256 id = _post();
        vm.prank(alice);
        vm.expectRevert(BountyEscrow.PosterCannotConnect.selector);
        bounties.submitMatch(id, keccak256("match"));

        vm.prank(carol);
        bounties.submitMatch(id, keccak256("match"));

        vm.prank(dave);
        vm.expectRevert(BountyEscrow.NotParty.selector);
        bounties.confirmMatch(id);
    }

    function test_connectorCannotPaySelfWithSecondWallet() public {
        uint256 id = _post();
        vm.prank(carol);
        bounties.submitMatch(id, keccak256("match"));

        vm.prank(carol);
        vm.expectRevert(BountyEscrow.NotPoster.selector);
        bounties.acceptCounterparty(id, dave);

        vm.prank(dave);
        vm.expectRevert(BountyEscrow.NotParty.selector);
        bounties.confirmMatch(id);

        vm.prank(alice);
        vm.expectRevert(BountyEscrow.NotParty.selector);
        bounties.confirmMatch(id);

        assertEq(bounties.getBounty(id).counterparty, address(0));
        assertEq(bounties.lockedBounties(), AMOUNT);
        assertEq(usdc.balanceOf(carol), 10_000_000_000);
        assertEq(uint8(bounties.getBounty(id).status), uint8(BountyEscrow.Status.Submitted));
    }

    function test_cannotConfirmTwiceOrAfterExpiry() public {
        uint256 id = _post();
        vm.prank(carol);
        bounties.submitMatch(id, keccak256("match"));
        vm.prank(alice);
        bounties.acceptCounterparty(id, bob);
        vm.prank(alice);
        vm.expectRevert(BountyEscrow.AlreadyConfirmed.selector);
        bounties.acceptCounterparty(id, bob);

        vm.warp(block.timestamp + 7 days);
        vm.prank(bob);
        vm.expectRevert(BountyEscrow.BountyExpiredError.selector);
        bounties.confirmMatch(id);
    }

    function test_adminCannotSweepBounty() public {
        _post();
        vm.prank(admin);
        vm.expectRevert(BountyEscrow.NothingToClaim.selector);
        bounties.claimFees();
        assertEq(usdc.balanceOf(address(bounties)), AMOUNT);
    }

    function testFuzz_payoutConservesAmount(uint96 rawAmount, uint16 rawFee) public {
        uint16 feeBps = uint16(bound(uint256(rawFee), 0, config.MAX_FEE_BPS()));
        vm.prank(admin);
        config.scheduleFeeChange(treasury, feeBps);
        vm.warp(block.timestamp + TIMELOCK);
        config.executeFeeChange();

        uint256 amount = bound(uint256(rawAmount), bounties.MIN_AMOUNT(), 1_000_000_000); // up to 1,000 USDC
        vm.prank(alice);
        uint256 id = bounties.postBounty(keccak256("need"), amount, 3 days);

        vm.prank(carol);
        bounties.submitMatch(id, keccak256("match"));
        vm.prank(alice);
        bounties.acceptCounterparty(id, bob);

        uint256 carolBefore = usdc.balanceOf(carol);
        vm.prank(bob);
        bounties.confirmMatch(id);

        uint256 fee = (amount * feeBps) / 10_000;
        assertEq(usdc.balanceOf(carol), carolBefore + amount - fee);
        assertEq(bounties.accruedFees(), fee);
        assertEq(usdc.balanceOf(address(bounties)), fee);
    }

    function testFuzz_refundReturnsFullAmount(uint96 rawAmount) public {
        uint256 amount = bound(uint256(rawAmount), bounties.MIN_AMOUNT(), 1_000_000_000);
        uint256 before = usdc.balanceOf(alice);
        vm.prank(alice);
        uint256 id = bounties.postBounty(keccak256("need"), amount, 2 days);
        vm.warp(block.timestamp + 2 days);
        bounties.refundExpired(id);
        assertEq(usdc.balanceOf(alice), before);
    }
}
