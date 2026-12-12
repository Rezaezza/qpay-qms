// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {QpayEscrowTestBase} from "./QpayEscrow.Base.t.sol";
import {QpayEscrow} from "../QpayEscrow.sol";

contract QpayEscrowFuzzTest is QpayEscrowTestBase {
    function testFuzz_CreateThenReleaseConservesFunds(uint256 amount, bool useUsdc, uint256 dlOffset) public {
        amount = bound(amount, 1, FUNDS);
        dlOffset = bound(dlOffset, 1, 365 days);
        QpayEscrow.PayToken t = useUsdc ? T_USDC : T_USDT;
        vm.prank(buyer);
        uint256 id = escrow.createEscrow(seller, t, amount, block.timestamp + dlOffset, "f");
        assertEq((useUsdc ? usdc : usdt).balanceOf(address(escrow)), amount);
        assertEq((useUsdc ? usdc : usdt).balanceOf(buyer), FUNDS - amount);

        vm.prank(buyer);
        escrow.release(id);
        assertEq((useUsdc ? usdc : usdt).balanceOf(seller), amount);
        assertEq((useUsdc ? usdc : usdt).balanceOf(address(escrow)), 0);
    }

    function testFuzz_DeliveryWindowMatchesDeadline(uint256 dlOffset, uint256 warpBy) public {
        dlOffset = bound(dlOffset, 1, 365 days);
        warpBy = bound(warpBy, 0, 400 days);
        vm.prank(buyer);
        uint256 id = escrow.createEscrow(seller, T_USDT, AMOUNT, block.timestamp + dlOffset, "f");
        uint256 dl = T0 + dlOffset;
        vm.warp(T0 + warpBy);

        uint256 snap = vm.snapshotState();

        // markDelivered succeeds iff now <= deadline
        vm.prank(seller);
        try escrow.markDelivered(id) {
            assertLe(block.timestamp, dl);
            assertEq(uint8(_status(id)), uint8(QpayEscrow.EscrowStatus.Delivered));
        } catch {
            assertGt(block.timestamp, dl);
        }
        vm.revertToState(snap);

        // refundAfterDeadline succeeds iff now > deadline
        vm.prank(buyer);
        try escrow.refundAfterDeadline(id) {
            assertGt(block.timestamp, dl);
            assertEq(usdt.balanceOf(buyer), FUNDS);
        } catch {
            assertLe(block.timestamp, dl);
        }
    }

    function testFuzz_ClaimWindowMatchesReviewPeriod(uint256 deliverAt, uint256 claimDelta) public {
        deliverAt = bound(deliverAt, 0, DEADLINE_OFFSET);
        claimDelta = bound(claimDelta, 0, 2 * REVIEW);
        uint256 id = _create();
        vm.warp(T0 + deliverAt);
        _deliver(id);
        uint256 d = block.timestamp;
        vm.warp(d + claimDelta);

        vm.prank(seller);
        try escrow.claimAfterReview(id) {
            assertGe(claimDelta, REVIEW);
            assertEq(usdt.balanceOf(seller), AMOUNT);
            assertEq(uint8(_status(id)), uint8(QpayEscrow.EscrowStatus.Released));
        } catch {
            assertLt(claimDelta, REVIEW);
            assertEq(usdt.balanceOf(seller), 0);
        }
    }

    function testFuzz_ReviewPeriodConstructorRange(uint256 period) public {
        bool ok = period >= 1 hours && period <= 30 days;
        if (!ok) vm.expectRevert(abi.encodeWithSelector(QpayEscrow.InvalidReviewPeriod.selector, period));
        QpayEscrow e = new QpayEscrow(address(usdt), address(usdc), period);
        if (ok) assertEq(e.reviewPeriod(), period);
    }

    function testFuzz_DeadlineValidation(uint256 deadline) public {
        bool ok = deadline > block.timestamp && deadline <= block.timestamp + 365 days;
        vm.prank(buyer);
        if (!ok) vm.expectRevert(abi.encodeWithSelector(QpayEscrow.InvalidDeadline.selector, deadline, block.timestamp));
        escrow.createEscrow(seller, T_USDT, AMOUNT, deadline, "f");
        if (ok) assertEq(escrow.nextId(), 1);
    }

    function testFuzz_TitleLengthValidation(uint256 len) public {
        len = bound(len, 0, 200);
        bool ok = len >= 1 && len <= 64;
        string memory title = _bytesOfLen(len);
        vm.prank(buyer);
        if (!ok) vm.expectRevert(abi.encodeWithSelector(QpayEscrow.InvalidTitle.selector, len));
        escrow.createEscrow(seller, T_USDT, AMOUNT, _deadline(), title);
        if (ok) assertEq(bytes(escrow.getEscrow(1).title).length, len);
    }

    function testFuzz_PagingMatchesModel(uint8 n, uint256 offset, uint256 limit) public {
        n = uint8(bound(n, 0, 30));
        vm.startPrank(buyer);
        for (uint256 i = 0; i < n; i++) {
            escrow.createEscrow(seller, T_USDT, 1, _deadline(), "p");
        }
        vm.stopPrank();
        uint256[] memory page = escrow.getBuyerEscrowIdsPage(buyer, offset, limit);
        uint256 expected;
        if (offset < n) {
            expected = n - offset;
            uint256 cap = limit > 100 ? 100 : limit;
            if (expected > cap) expected = cap;
        }
        assertEq(page.length, expected);
        for (uint256 i = 0; i < page.length; i++) {
            assertEq(page[i], offset + i + 1);
        }
    }
}
