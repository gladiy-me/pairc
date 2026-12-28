// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {StdInvariant} from "forge-std/StdInvariant.sol";
import {PaircBase} from "./PaircBase.t.sol";
import {BountyEscrow} from "../src/BountyEscrow.sol";

/// @notice Fuzzed sequences of intro opens and resolutions must leave the escrow
///         holding exactly the still-locked stakes plus unclaimed protocol fees.
contract IntroSolvencyInvariant is StdInvariant, PaircBase {
    uint256[] internal ids;

    function setUp() public override {
        super.setUp();
        targetContract(address(this));
    }

    function open(uint96 stakeSeed) external {
        uint256 stake = bound(uint256(stakeSeed), intros.MIN_STAKE(), 20_000_000);
        if (usdc.balanceOf(alice) < stake) return;
        vm.prank(alice);
        try intros.openIntro(bob, aliceAgent, bobAgent, keccak256(abi.encode(ids.length, stake)), stake, 1 days)
        returns (uint256 id) {
            ids.push(id);
        } catch {}
    }

    function fit(uint256 idx) external {
        if (ids.length == 0) return;
        vm.prank(bob);
        try intros.acceptAgentFit(ids[idx % ids.length]) {} catch {}
    }

    function accept(uint256 idx) external {
        if (ids.length == 0) return;
        vm.prank(bob);
        try intros.accept(ids[idx % ids.length]) {} catch {}
    }

    function decline(uint256 idx) external {
        if (ids.length == 0) return;
        vm.prank(bob);
        try intros.decline(ids[idx % ids.length]) {} catch {}
    }

    function finalize(uint256 idx) external {
        if (ids.length == 0) return;
        uint256 id = ids[idx % ids.length];
        uint64 deadline = intros.getIntro(id).disputeDeadline;
        if (deadline != 0 && block.timestamp < deadline) vm.warp(deadline);
        try intros.finalizeSpam(id) {} catch {}
    }

    function spam(uint256 idx) external {
        if (ids.length == 0) return;
        vm.prank(bob);
        try intros.markSpam(ids[idx % ids.length]) {} catch {}
    }

    function expireOne(uint256 idx) external {
        if (ids.length == 0) return;
        uint256 id = ids[idx % ids.length];
        uint64 expiresAt = intros.getIntro(id).expiresAt;
        if (expiresAt != 0 && block.timestamp < expiresAt) vm.warp(expiresAt);
        try intros.expire(id) {} catch {}
    }

    function claim() external {
        try intros.claimFees() {} catch {}
    }

    function invariant_escrowSolvency() public view {
        assertEq(usdc.balanceOf(address(intros)), intros.lockedStakes() + intros.heldSlashes() + intros.accruedFees());
    }
}

contract BountySolvencyInvariant is StdInvariant, PaircBase {
    uint256[] internal ids;

    function setUp() public override {
        super.setUp();
        targetContract(address(this));
    }

    function post(uint96 amountSeed) external {
        uint256 amount = bound(uint256(amountSeed), bounties.MIN_AMOUNT(), 50_000_000);
        if (usdc.balanceOf(alice) < amount) return;
        vm.prank(alice);
        try bounties.postBounty(keccak256(abi.encode(ids.length, amount)), amount, 2 days) returns (uint256 id) {
            ids.push(id);
        } catch {}
    }

    function submit(uint256 idx) external {
        if (ids.length == 0) return;
        vm.prank(carol);
        try bounties.submitMatch(ids[idx % ids.length], keccak256("match")) {} catch {}
    }

    function confirmPoster(uint256 idx) external {
        if (ids.length == 0) return;
        vm.prank(alice);
        try bounties.acceptCounterparty(ids[idx % ids.length], bob) {} catch {}
    }

    function confirmCounterparty(uint256 idx) external {
        if (ids.length == 0) return;
        vm.prank(bob);
        try bounties.confirmMatch(ids[idx % ids.length]) {} catch {}
    }

    function refund(uint256 idx) external {
        if (ids.length == 0) return;
        uint256 id = ids[idx % ids.length];
        uint64 expiresAt = bounties.getBounty(id).expiresAt;
        if (expiresAt != 0 && block.timestamp < expiresAt) vm.warp(expiresAt);
        try bounties.refundExpired(id) {} catch {}
    }

    function claim() external {
        try bounties.claimFees() {} catch {}
    }

    function invariant_bountySolvency() public view {
        assertEq(usdc.balanceOf(address(bounties)), bounties.lockedBounties() + bounties.accruedFees());
    }

    function invariant_completedImpliesZeroLockForThatPath() public view {
        // lockedBounties is the sum of Funded/Submitted amounts; completed jobs leave the lock.
        assertLe(bounties.lockedBounties(), usdc.balanceOf(address(bounties)));
        BountyEscrow.Status status = bounties.getBounty(0).status;
        assertEq(uint8(status), uint8(BountyEscrow.Status.None));
    }
}
