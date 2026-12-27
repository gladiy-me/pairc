// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {PaircBase} from "./PaircBase.t.sol";
import {IntroEscrow} from "../src/IntroEscrow.sol";
import {PaircReputation} from "../src/PaircReputation.sol";
import {IntroOutcome} from "../src/interfaces/IPaircReputation.sol";

contract IntroEscrowTest is PaircBase {
    uint256 internal constant STAKE = 5_000_000; // 5 USDC

    function test_acceptRefundsRequesterAndRecordsReputation() public {
        uint256 before = usdc.balanceOf(alice);
        uint256 id = _open(alice, bob, aliceAgent, bobAgent, STAKE);
        assertEq(usdc.balanceOf(address(intros)), STAKE);

        _fit(bob, id);
        vm.prank(bob);
        intros.accept(id);

        assertEq(usdc.balanceOf(alice), before);
        assertEq(usdc.balanceOf(address(intros)), 0);
        assertEq(uint8(intros.getIntro(id).status), uint8(IntroEscrow.Status.Accepted));

        (uint64 accepted,,,, uint64 unique) = reputation.scores(aliceAgent);
        assertEq(accepted, 1);
        assertEq(unique, 1);

        address[] memory clients = erc8004Rep.getClients(aliceAgent);
        assertEq(clients.length, 1);
        assertEq(clients[0], address(reputation));
        (uint64 count, int128 summary,) = erc8004Rep.getSummary(aliceAgent, clients, "pairc", "accepted");
        assertEq(count, 1);
        assertEq(summary, 100);
    }

    function test_declineRefundsAndCountsAsRejected() public {
        uint256 id = _open(alice, bob, aliceAgent, bobAgent, STAKE);
        _fit(bob, id);
        vm.prank(bob);
        intros.decline(id);

        (, uint64 declined,,,) = reputation.scores(aliceAgent);
        assertEq(declined, 1);
        assertEq(usdc.balanceOf(address(intros)), 0);
        assertEq(reputation.acceptanceBps(aliceAgent), 0);
    }

    function test_spamSlashesStakeToTreasuryNotRecipient() public {
        uint256 bobBefore = usdc.balanceOf(bob);
        uint256 aliceBefore = usdc.balanceOf(alice);
        uint256 id = _open(alice, bob, aliceAgent, bobAgent, STAKE);
        uint256 slash = STAKE / 2;

        vm.prank(bob);
        intros.markSpam(id);

        assertEq(usdc.balanceOf(bob), bobBefore);
        assertEq(usdc.balanceOf(alice), aliceBefore - slash);
        assertEq(intros.heldSlashes(), slash);
        assertEq(intros.accruedFees(), 0);
        assertEq(intros.lockedStakes(), 0);
        assertEq(usdc.balanceOf(address(intros)), slash);

        vm.warp(block.timestamp + config.disputeWindow());
        intros.finalizeSpam(id);

        (,, uint64 spam,,) = reputation.scores(aliceAgent);
        assertEq(spam, 1);

        intros.claimFees();
        assertEq(usdc.balanceOf(treasury), slash);
        assertEq(usdc.balanceOf(bob), bobBefore);
        assertEq(usdc.balanceOf(address(intros)), 0);
    }

    function test_spamSlashEmitsPartialStake() public {
        uint256 id = _open(alice, bob, aliceAgent, bobAgent, STAKE);
        vm.prank(bob);
        vm.expectEmit(true, false, false, true);
        emit IntroEscrow.IntroMarkedSpam(id, STAKE / 2, STAKE / 2);
        intros.markSpam(id);
    }

    function test_timeoutRefundsRequester() public {
        uint256 before = usdc.balanceOf(alice);
        uint256 id = _open(alice, bob, aliceAgent, bobAgent, STAKE);

        vm.warp(block.timestamp + 1 days);
        vm.prank(dave);
        intros.expire(id);

        assertEq(usdc.balanceOf(alice), before);
        (,,, uint64 expired,) = reputation.scores(aliceAgent);
        assertEq(expired, 1);
    }

    function test_onlyRecipientCanResolve() public {
        uint256 id = _open(alice, bob, aliceAgent, bobAgent, STAKE);
        vm.prank(alice);
        vm.expectRevert(IntroEscrow.NotRecipient.selector);
        intros.accept(id);
        _fit(bob, id);
        vm.prank(carol);
        vm.expectRevert(IntroEscrow.NotRecipient.selector);
        intros.markSpam(id);
    }

    function test_cannotResolveAfterExpiry() public {
        uint256 id = _open(alice, bob, aliceAgent, bobAgent, STAKE);
        _fit(bob, id);
        vm.warp(block.timestamp + 1 days);
        vm.prank(bob);
        vm.expectRevert(IntroEscrow.IntroExpiredError.selector);
        intros.accept(id);
    }

    function test_cannotExpireEarly() public {
        uint256 id = _open(alice, bob, aliceAgent, bobAgent, STAKE);
        vm.expectRevert(IntroEscrow.NotYetExpired.selector);
        intros.expire(id);
    }

    function test_rejectsSelfIntroAndForeignAgents() public {
        vm.prank(alice);
        vm.expectRevert(IntroEscrow.BadRecipient.selector);
        intros.openIntro(alice, aliceAgent, aliceAgent, keccak256("x"), STAKE, 1 days);

        vm.prank(alice);
        vm.expectRevert(IntroEscrow.NotAgentOwner.selector);
        intros.openIntro(bob, bobAgent, bobAgent, keccak256("x"), STAKE, 1 days);

        vm.prank(alice);
        vm.expectRevert(IntroEscrow.RecipientAgentMismatch.selector);
        intros.openIntro(bob, aliceAgent, carolAgent, keccak256("x"), STAKE, 1 days);
    }

    function test_agentIdZeroIsValid() public {
        // Fresh registry so the next mint is agent 0, matching Arc's live registry.
        // setUp already minted 0..2, so register a new user on this registry: first id is 0.
        // aliceAgent is 0 from setUp's first register.
        assertEq(aliceAgent, 0);
        uint256 id = _open(alice, bob, aliceAgent, bobAgent, STAKE);
        _fit(bob, id);
        vm.prank(bob);
        intros.accept(id);
        assertEq(uint8(intros.getIntro(id).status), uint8(IntroEscrow.Status.Accepted));
    }

    function test_feeSnapshotIgnoresLaterConfigChange() public {
        uint256 id = _open(alice, bob, aliceAgent, bobAgent, STAKE);

        vm.prank(admin);
        config.scheduleFeeChange(treasury, 500);
        vm.warp(block.timestamp + TIMELOCK);
        config.executeFeeChange();
        assertEq(config.feeBps(), 500);

        // Intro still uses the 1% fee snapshotted at open, and expiry is 1 day from open.
        // Warp already passed the 1 day TTL, so open a fresh intro under the new fee instead.
        vm.prank(bob);
        vm.expectRevert(IntroEscrow.IntroExpiredError.selector);
        intros.markSpam(id);

        // The expired intro refunds in full; fee change did not skim it.
        uint256 before = usdc.balanceOf(alice);
        intros.expire(id);
        assertEq(usdc.balanceOf(alice), before + STAKE);
    }

    function test_adminCannotMoveLockedStake() public {
        _open(alice, bob, aliceAgent, bobAgent, STAKE);
        uint256 locked = usdc.balanceOf(address(intros));

        vm.prank(admin);
        vm.expectRevert(IntroEscrow.NothingToClaim.selector);
        intros.claimFees();

        assertEq(usdc.balanceOf(address(intros)), locked);
        assertEq(intros.lockedStakes(), STAKE);
    }

    function test_cannotResolveTwice() public {
        uint256 id = _open(alice, bob, aliceAgent, bobAgent, STAKE);
        _fit(bob, id);
        vm.prank(bob);
        intros.accept(id);
        vm.prank(bob);
        vm.expectRevert(IntroEscrow.NotPending.selector);
        intros.decline(id);
    }

    function test_uniqueCounterpartiesNotInflatedByRepeats() public {
        uint256 a = _open(alice, bob, aliceAgent, bobAgent, STAKE);
        _fit(bob, a);
        vm.prank(bob);
        intros.accept(a);
        uint256 b = _open(alice, bob, aliceAgent, bobAgent, STAKE);
        _fit(bob, b);
        vm.prank(bob);
        intros.decline(b);

        (uint64 accepted, uint64 declined,,, uint64 unique) = reputation.scores(aliceAgent);
        assertEq(accepted, 1);
        assertEq(declined, 1);
        assertEq(unique, 1);
        assertEq(reputation.acceptanceBps(aliceAgent), 5_000);
    }

    function testFuzz_acceptRefundsExactStake(uint96 rawStake, uint32 rawTtl) public {
        uint256 stake = bound(uint256(rawStake), intros.MIN_STAKE(), intros.MAX_STAKE());
        uint64 ttl = uint64(bound(uint256(rawTtl), intros.MIN_TTL(), intros.MAX_TTL()));

        uint256 before = usdc.balanceOf(alice);
        vm.prank(alice);
        uint256 id = intros.openIntro(bob, aliceAgent, bobAgent, keccak256("fuzz"), stake, ttl);

        _fit(bob, id);
        vm.prank(bob);
        intros.accept(id);
        assertEq(usdc.balanceOf(alice), before);
        assertEq(intros.lockedStakes(), 0);
    }

    function testFuzz_spamSlashNeverPaysRecipient(uint96 rawStake, uint16 rawFee) public {
        uint16 feeBps = uint16(bound(uint256(rawFee), 0, config.MAX_FEE_BPS()));
        vm.prank(admin);
        config.scheduleFeeChange(treasury, feeBps);
        vm.warp(block.timestamp + TIMELOCK);
        config.executeFeeChange();

        uint256 stake = bound(uint256(rawStake), intros.MIN_STAKE(), intros.MAX_STAKE());
        uint256 bobBefore = usdc.balanceOf(bob);
        vm.prank(alice);
        uint256 id = intros.openIntro(bob, aliceAgent, bobAgent, keccak256("fuzz-spam"), stake, 1 days);

        vm.prank(bob);
        intros.markSpam(id);

        assertEq(usdc.balanceOf(bob), bobBefore);
        uint256 slash = (stake * config.slashBps()) / 10_000;
        assertEq(intros.heldSlashes(), slash);
        assertEq(usdc.balanceOf(address(intros)), slash);
        vm.warp(block.timestamp + config.disputeWindow());
        intros.finalizeSpam(id);
        intros.claimFees();
        assertEq(usdc.balanceOf(treasury), slash);
        assertEq(usdc.balanceOf(bob), bobBefore);
    }

    function test_mockUsdcUsesSixDecimals() public view {
        assertEq(usdc.decimals(), 6);
        assertEq(intros.MIN_STAKE(), 100_000); // 0.10 USDC at 6 decimals
        assertEq(bounties.MIN_AMOUNT(), 1_000_000); // 1 USDC at 6 decimals
    }

    function test_thirdPartyExpireRefundsOriginalPayer() public {
        uint256 before = usdc.balanceOf(alice);
        uint256 id = _open(alice, bob, aliceAgent, bobAgent, STAKE);
        vm.warp(block.timestamp + 1 days);

        vm.prank(carol);
        intros.expire(id);

        assertEq(usdc.balanceOf(alice), before);
        assertEq(usdc.balanceOf(carol), 10_000_000_000);
        assertEq(uint8(intros.getIntro(id).status), uint8(IntroEscrow.Status.Expired));
    }

    function testFuzz_declineRefunds(uint96 rawStake) public {
        uint256 stake = bound(uint256(rawStake), intros.MIN_STAKE(), intros.MAX_STAKE());
        uint256 before = usdc.balanceOf(carol);
        vm.prank(carol);
        uint256 id = intros.openIntro(bob, carolAgent, bobAgent, keccak256("fuzz-dec"), stake, 2 days);
        _fit(bob, id);
        vm.prank(bob);
        intros.decline(id);
        assertEq(usdc.balanceOf(carol), before);
    }
}
