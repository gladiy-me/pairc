// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {PaircBase} from "./PaircBase.t.sol";
import {IntroEscrow} from "../src/IntroEscrow.sol";
import {PaircConfig} from "../src/PaircConfig.sol";
import {MockValidationRegistry} from "../src/mocks/MockValidationRegistry.sol";

contract IntroEscrowGriefTest is PaircBase {
    uint256 internal constant STAKE = 5_000_000; // 5.000000 USDC

    function test_acceptRequiresRecipientAgentFit() public {
        uint256 id = _open(alice, bob, aliceAgent, bobAgent, STAKE);
        vm.prank(bob);
        vm.expectRevert(IntroEscrow.AgentFitRequired.selector);
        intros.accept(id);

        vm.prank(alice);
        vm.expectRevert(IntroEscrow.NotAgentOwner.selector);
        intros.acceptAgentFit(id);

        _fit(bob, id);
        vm.prank(bob);
        intros.accept(id);
        assertEq(uint8(intros.getIntro(id).status), uint8(IntroEscrow.Status.Accepted));
    }

    function test_agentAcceptedSpamMarkIsADecline() public {
        uint256 aliceBefore = usdc.balanceOf(alice);
        uint256 bobBefore = usdc.balanceOf(bob);
        uint256 id = _open(alice, bob, aliceAgent, bobAgent, STAKE);
        _fit(bob, id);

        vm.prank(bob);
        vm.expectEmit(true, true, false, true);
        emit IntroEscrow.RecipientOverrodeAgent(id, bob);
        intros.markSpam(id);

        assertEq(usdc.balanceOf(alice), aliceBefore);
        assertEq(usdc.balanceOf(bob), bobBefore);
        assertEq(usdc.balanceOf(address(intros)), 0);
        assertEq(intros.heldSlashes(), 0);
        assertEq(intros.accruedFees(), 0);
        assertEq(uint8(intros.getIntro(id).status), uint8(IntroEscrow.Status.Declined));

        (, uint64 declined, uint64 spam,,) = reputation.scores(aliceAgent);
        assertEq(declined, 1);
        assertEq(spam, 0);
        assertEq(reputation.markerFaults(bobAgent), 0);
        assertEq(intros.spamMarks(bob), 1);
    }

    function test_spamRateAboveThresholdFallsBackToRefund() public {
        uint256[] memory ids = new uint256[](5);
        for (uint256 i = 0; i < 5; i++) {
            vm.prank(alice);
            ids[i] = intros.openIntro(bob, aliceAgent, bobAgent, keccak256(abi.encode("rate", i)), STAKE, 1 days);
        }
        assertEq(intros.introsReceived(bob), 5);

        // 1/5 = 20%, which is not above the 30% threshold.
        vm.prank(bob);
        intros.markSpam(ids[0]);
        assertEq(uint8(intros.getIntro(ids[0]).status), uint8(IntroEscrow.Status.Spam));
        assertEq(intros.heldSlashes(), STAKE / 2);

        uint256 aliceBefore = usdc.balanceOf(alice);
        // 2/5 = 40%, which is above 30%. This mark refunds and does not slash.
        vm.prank(bob);
        vm.expectEmit(true, true, false, true);
        emit IntroEscrow.SpamMarkRateLimited(ids[1], bob);
        intros.markSpam(ids[1]);

        assertEq(usdc.balanceOf(alice), aliceBefore + STAKE);
        assertEq(uint8(intros.getIntro(ids[1]).status), uint8(IntroEscrow.Status.Declined));
        assertEq(intros.heldSlashes(), STAKE / 2);
        (, uint64 declined, uint64 spam,,) = reputation.scores(aliceAgent);
        assertEq(declined, 1);
        assertEq(spam, 0);
    }

    function test_spamRateAtThresholdStillSlashes() public {
        vm.prank(admin);
        config.setGriefParams(5_000, 3_000, 10, 72 hours, 72 hours);

        uint256[] memory ids = new uint256[](10);
        for (uint256 i = 0; i < 10; i++) {
            vm.prank(alice);
            ids[i] = intros.openIntro(bob, aliceAgent, bobAgent, keccak256(abi.encode("exact", i)), STAKE, 1 days);
        }

        for (uint256 i = 0; i < 3; i++) {
            vm.prank(bob);
            intros.markSpam(ids[i]);
            assertEq(uint8(intros.getIntro(ids[i]).status), uint8(IntroEscrow.Status.Spam));
        }
        // 3/10 = 30%, which is not above the threshold.
        assertEq(intros.spamMarks(bob), 3);
        assertEq(intros.heldSlashes(), 3 * (STAKE / 2));

        vm.prank(bob);
        intros.markSpam(ids[3]);
        assertEq(uint8(intros.getIntro(ids[3]).status), uint8(IntroEscrow.Status.Declined));
    }

    function test_partialSlashMathUsesSixDecimalUsdc() public {
        // 5.000000 USDC at the default 50% slash.
        uint256 id = _open(alice, bob, aliceAgent, bobAgent, 5_000_000);
        uint256 aliceBefore = usdc.balanceOf(alice);
        vm.prank(bob);
        intros.markSpam(id);
        assertEq(intros.getIntro(id).slashHeld, 2_500_000);
        assertEq(usdc.balanceOf(alice), aliceBefore + 2_500_000);
        assertEq(usdc.balanceOf(address(intros)), 2_500_000);

        // Odd 6-decimal amount: 0.100001 USDC. Integer division truncates the slash.
        uint256 odd = 100_001;
        vm.prank(alice);
        uint256 oddId = intros.openIntro(bob, aliceAgent, bobAgent, keccak256("odd"), odd, 1 days);
        uint256 beforeOdd = usdc.balanceOf(alice);
        vm.prank(bob);
        intros.markSpam(oddId);
        uint256 oddSlash = (odd * 5_000) / 10_000;
        assertEq(oddSlash, 50_000);
        assertEq(intros.getIntro(oddId).slashHeld, 50_000);
        assertEq(usdc.balanceOf(alice), beforeOdd + 50_001);
        assertEq(oddSlash + 50_001, odd);
    }

    function test_fullSlashCapHoldsTheWholeStake() public {
        vm.prank(admin);
        config.setGriefParams(10_000, 3_000, 5, 72 hours, 72 hours);
        uint256 id = _open(alice, bob, aliceAgent, bobAgent, STAKE);
        uint256 aliceBefore = usdc.balanceOf(alice);
        vm.prank(bob);
        intros.markSpam(id);
        assertEq(intros.getIntro(id).slashHeld, STAKE);
        assertEq(usdc.balanceOf(alice), aliceBefore);
        assertEq(intros.heldSlashes(), STAKE);
    }

    function test_disputeUpheldSendsSlashToTreasury() public {
        uint256 id = _slashableSpam();
        uint256 slash = STAKE / 2;

        vm.prank(alice);
        intros.disputeSpam(id);
        assertEq(uint8(intros.getIntro(id).status), uint8(IntroEscrow.Status.SpamDisputed));
        assertEq(intros.heldSlashes(), slash);
        assertEq(intros.accruedFees(), 0);

        vm.prank(admin);
        intros.resolveDispute(id, true);

        assertEq(intros.heldSlashes(), 0);
        assertEq(intros.accruedFees(), slash);
        (,, uint64 spam,,) = reputation.scores(aliceAgent);
        assertEq(spam, 1);
        assertEq(reputation.markerFaults(bobAgent), 0);

        intros.claimFees();
        assertEq(usdc.balanceOf(treasury), slash);
        assertEq(usdc.balanceOf(bob), 10_000_000_000);
    }

    function test_disputeOverturnedRefundsSenderAndFaultsMarker() public {
        uint256 id = _slashableSpam();
        uint256 slash = STAKE / 2;
        uint256 aliceBefore = usdc.balanceOf(alice);

        vm.prank(alice);
        intros.disputeSpam(id);
        vm.prank(admin);
        intros.resolveDispute(id, false);

        assertEq(usdc.balanceOf(alice), aliceBefore + slash);
        assertEq(intros.heldSlashes(), 0);
        assertEq(intros.accruedFees(), 0);
        assertEq(uint8(intros.getIntro(id).status), uint8(IntroEscrow.Status.SpamOverturned));
        (, uint64 declined, uint64 spam,,) = reputation.scores(aliceAgent);
        assertEq(declined, 1);
        assertEq(spam, 0);
        assertEq(reputation.markerFaults(bobAgent), 1);
        assertEq(usdc.balanceOf(address(intros)), 0);
    }

    function test_undisputedSpamFinalizesAfterWindow() public {
        uint256 id = _slashableSpam();
        vm.expectRevert(IntroEscrow.DisputeWindowOpen.selector);
        intros.finalizeSpam(id);

        vm.warp(block.timestamp + config.disputeWindow());
        vm.prank(alice);
        vm.expectRevert(IntroEscrow.DisputeWindowClosed.selector);
        intros.disputeSpam(id);

        intros.finalizeSpam(id);
        assertEq(intros.accruedFees(), STAKE / 2);
        (,, uint64 spam,,) = reputation.scores(aliceAgent);
        assertEq(spam, 1);
    }

    function test_unresolvedDisputeExpiresAndRefundsWithoutMarkerFault() public {
        uint256 id = _slashableSpam();
        uint256 aliceBefore = usdc.balanceOf(alice);
        vm.prank(alice);
        intros.disputeSpam(id);

        vm.expectRevert(IntroEscrow.DisputeWindowOpen.selector);
        intros.expireDispute(id);

        vm.warp(block.timestamp + config.disputeResolutionWindow());
        vm.prank(dave);
        intros.expireDispute(id);

        assertEq(usdc.balanceOf(alice), aliceBefore + STAKE / 2);
        assertEq(intros.heldSlashes(), 0);
        assertEq(reputation.markerFaults(bobAgent), 0);
        (, uint64 declined, uint64 spam,,) = reputation.scores(aliceAgent);
        assertEq(declined, 1);
        assertEq(spam, 0);
    }

    function test_onlyValidatorResolvesAndOnlyRequesterDisputes() public {
        uint256 id = _slashableSpam();
        vm.prank(bob);
        vm.expectRevert(IntroEscrow.NotRequester.selector);
        intros.disputeSpam(id);

        vm.prank(alice);
        intros.disputeSpam(id);

        vm.prank(alice);
        vm.expectRevert(IntroEscrow.NotValidator.selector);
        intros.resolveDispute(id, true);
    }

    function test_claimFeesCannotTakeHeldSlash() public {
        _slashableSpam();
        vm.expectRevert(IntroEscrow.NothingToClaim.selector);
        intros.claimFees();
        assertEq(usdc.balanceOf(address(intros)), STAKE / 2);
        assertEq(intros.heldSlashes(), STAKE / 2);
    }

    function test_validationRegistryCanUpholdOrOverturn() public {
        MockValidationRegistry registry = new MockValidationRegistry();
        vm.prank(admin);
        config.setValidationRegistry(address(registry));

        uint256 upheldId = _slashableSpam();
        vm.prank(alice);
        intros.disputeSpam(upheldId);
        bytes32 upheldHash = intros.getIntro(upheldId).disputeHash;
        vm.prank(admin);
        registry.respond(upheldHash, 50);
        intros.syncValidation(upheldId);
        assertEq(intros.accruedFees(), STAKE / 2);

        uint256 overturnedId = _slashableSpam();
        uint256 aliceBefore = usdc.balanceOf(alice);
        vm.prank(alice);
        intros.disputeSpam(overturnedId);
        bytes32 overturnedHash = intros.getIntro(overturnedId).disputeHash;
        vm.prank(admin);
        registry.respond(overturnedHash, 49);
        intros.syncValidation(overturnedId);
        assertEq(usdc.balanceOf(alice), aliceBefore + STAKE / 2);
        assertEq(reputation.markerFaults(bobAgent), 1);
    }

    function test_griefParamsRejectOutOfBoundValues() public {
        vm.startPrank(admin);
        vm.expectRevert(abi.encodeWithSelector(PaircConfig.SlashTooHigh.selector, uint16(10_001)));
        config.setGriefParams(10_001, 3_000, 5, 72 hours, 72 hours);

        vm.expectRevert(abi.encodeWithSelector(PaircConfig.BadSpamRate.selector, uint16(499)));
        config.setGriefParams(5_000, 499, 5, 72 hours, 72 hours);

        vm.expectRevert(abi.encodeWithSelector(PaircConfig.BadSpamSample.selector, uint16(2)));
        config.setGriefParams(5_000, 3_000, 2, 72 hours, 72 hours);

        vm.expectRevert(PaircConfig.BadDisputeWindow.selector);
        config.setGriefParams(5_000, 3_000, 5, 30 minutes, 72 hours);
        vm.stopPrank();

        vm.prank(alice);
        vm.expectRevert(PaircConfig.NotAdmin.selector);
        config.setGriefParams(5_000, 3_000, 5, 72 hours, 72 hours);
    }

    function test_fundedIntroRetainsOriginalTerms() public {
        uint256 id = _open(alice, bob, aliceAgent, bobAgent, STAKE);
        vm.prank(admin);
        config.setGriefParams(10_000, 5_000, 10, 48 hours, 48 hours);
        (uint16 share, uint16 rate, uint16 sample,,) = intros.penaltyTerms(id);
        assertEq(share, 5_000);
        assertEq(rate, 3_000);
        assertEq(sample, 5);
        vm.prank(bob);
        intros.markSpam(id);
        assertEq(intros.getIntro(id).slashHeld, STAKE / 2);
        assertEq(intros.getIntro(id).disputeDeadline, block.timestamp + 72 hours);
        uint256 filedAt = vm.getBlockTimestamp() + 1 hours;
        vm.warp(filedAt);
        vm.prank(alice);
        intros.disputeSpam(id);
        assertEq(intros.getIntro(id).disputeDeadline, filedAt + 72 hours);
        uint256 next = _open(alice, bob, aliceAgent, bobAgent, STAKE);
        (uint16 newShare,,,,) = intros.penaltyTerms(next);
        assertEq(newShare, 10_000);
    }

    function test_defaultGriefParams() public view {
        assertEq(config.slashBps(), 5_000);
        assertEq(config.spamRateBps(), 3_000);
        assertEq(config.spamRateMinSample(), 5);
        assertEq(config.disputeWindow(), 72 hours);
        assertEq(config.validator(), admin);
        assertEq(usdc.decimals(), 6);
    }

    function _slashableSpam() internal returns (uint256 id) {
        id = _open(alice, bob, aliceAgent, bobAgent, STAKE);
        vm.prank(bob);
        intros.markSpam(id);
    }
}
