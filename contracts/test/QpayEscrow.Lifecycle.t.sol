// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {QpayEscrowTestBase} from "./QpayEscrow.Base.t.sol";
import {QpayEscrow} from "../QpayEscrow.sol";

contract QpayEscrowLifecycleTest is QpayEscrowTestBase {
    QpayEscrow.EscrowStatus internal constant FUNDED = QpayEscrow.EscrowStatus.Funded;
    QpayEscrow.EscrowStatus internal constant DELIVERED = QpayEscrow.EscrowStatus.Delivered;
    QpayEscrow.EscrowStatus internal constant RELEASED = QpayEscrow.EscrowStatus.Released;
    QpayEscrow.EscrowStatus internal constant REFUNDED = QpayEscrow.EscrowStatus.Refunded;

    function _notFound(uint256 id) internal {
        vm.expectRevert(abi.encodeWithSelector(QpayEscrow.EscrowNotFound.selector, id));
    }

    // ---------------- markDelivered ----------------

    function test_MarkDelivered_Happy() public {
        uint256 id = _create();
        skip(1 days);
        vm.expectEmit(true, true, false, true, address(escrow));
        emit QpayEscrow.EscrowDelivered(id, seller, block.timestamp);
        _deliver(id);
        QpayEscrow.EscrowEntry memory e = escrow.getEscrow(id);
        assertEq(uint8(e.status), uint8(DELIVERED));
        assertEq(e.deliveredAt, block.timestamp);
    }

    function test_MarkDelivered_RevertsNonSeller() public {
        uint256 id = _create();
        vm.expectRevert(abi.encodeWithSelector(QpayEscrow.NotSeller.selector, id, buyer));
        vm.prank(buyer);
        escrow.markDelivered(id);
    }

    function test_MarkDelivered_RevertsNotFound() public {
        _notFound(1);
        vm.prank(seller);
        escrow.markDelivered(1);
    }

    function test_MarkDelivered_RevertsWhenDelivered() public {
        uint256 id = _create();
        _deliver(id);
        vm.expectRevert(abi.encodeWithSelector(QpayEscrow.InvalidStatus.selector, id, DELIVERED));
        vm.prank(seller);
        escrow.markDelivered(id);
    }

    function test_MarkDelivered_RevertsWhenSettled() public {
        uint256 id = _create();
        vm.prank(buyer);
        escrow.release(id);
        vm.expectRevert(abi.encodeWithSelector(QpayEscrow.InvalidStatus.selector, id, RELEASED));
        vm.prank(seller);
        escrow.markDelivered(id);
    }

    function test_MarkDelivered_AllowedAtExactDeadline() public {
        uint256 id = _create();
        vm.warp(T0 + DEADLINE_OFFSET);
        _deliver(id);
        assertEq(uint8(_status(id)), uint8(DELIVERED));
    }

    function test_MarkDelivered_RevertsOneSecondAfterDeadline() public {
        uint256 id = _create();
        uint256 dl = T0 + DEADLINE_OFFSET;
        vm.warp(dl + 1);
        vm.expectRevert(abi.encodeWithSelector(QpayEscrow.DeliveryDeadlinePassed.selector, id, dl, dl + 1));
        vm.prank(seller);
        escrow.markDelivered(id);
    }

    // ---------------- release ----------------

    function test_Release_FromFunded() public {
        uint256 id = _create();
        vm.expectEmit(true, true, true, true, address(escrow));
        emit QpayEscrow.EscrowSettled(id, RELEASED, seller, AMOUNT);
        vm.prank(buyer);
        escrow.release(id);
        QpayEscrow.EscrowEntry memory e = escrow.getEscrow(id);
        assertEq(uint8(e.status), uint8(RELEASED));
        assertEq(e.settledBy, buyer);
        assertEq(e.settledAt, block.timestamp);
        assertEq(usdt.balanceOf(seller), AMOUNT);
        assertEq(usdt.balanceOf(address(escrow)), 0);
    }

    function test_Release_FromDeliveredUsdc() public {
        uint256 id = _createWith(T_USDC, 42e6);
        _deliver(id);
        vm.prank(buyer);
        escrow.release(id);
        assertEq(uint8(_status(id)), uint8(RELEASED));
        assertEq(usdc.balanceOf(seller), 42e6);
        assertEq(usdc.balanceOf(address(escrow)), 0);
    }

    function test_Release_RevertsNonBuyer() public {
        uint256 id = _create();
        vm.expectRevert(abi.encodeWithSelector(QpayEscrow.NotBuyer.selector, id, seller));
        vm.prank(seller);
        escrow.release(id);
    }

    function test_Release_RevertsNotFound() public {
        _notFound(0);
        vm.prank(buyer);
        escrow.release(0);
    }

    function test_Release_CannotSettleTwice() public {
        uint256 id = _create();
        vm.startPrank(buyer);
        escrow.release(id);
        vm.expectRevert(abi.encodeWithSelector(QpayEscrow.InvalidStatus.selector, id, RELEASED));
        escrow.release(id);
        vm.stopPrank();
        assertEq(usdt.balanceOf(seller), AMOUNT);
    }

    function test_Release_RevertsAfterRefund() public {
        uint256 id = _create();
        vm.prank(seller);
        escrow.refundBySeller(id);
        vm.expectRevert(abi.encodeWithSelector(QpayEscrow.InvalidStatus.selector, id, REFUNDED));
        vm.prank(buyer);
        escrow.release(id);
    }

    // ---------------- refundBySeller ----------------

    function test_RefundBySeller_FromFunded() public {
        uint256 id = _create();
        vm.expectEmit(true, true, true, true, address(escrow));
        emit QpayEscrow.EscrowSettled(id, REFUNDED, buyer, AMOUNT);
        vm.prank(seller);
        escrow.refundBySeller(id);
        QpayEscrow.EscrowEntry memory e = escrow.getEscrow(id);
        assertEq(uint8(e.status), uint8(REFUNDED));
        assertEq(e.settledBy, seller);
        assertEq(usdt.balanceOf(buyer), FUNDS);
        assertEq(usdt.balanceOf(address(escrow)), 0);
    }

    function test_RefundBySeller_FromDelivered() public {
        uint256 id = _createWith(T_USDC, AMOUNT);
        _deliver(id);
        vm.prank(seller);
        escrow.refundBySeller(id);
        assertEq(uint8(_status(id)), uint8(REFUNDED));
        assertEq(usdc.balanceOf(buyer), FUNDS);
    }

    function test_RefundBySeller_RevertsNonSeller() public {
        uint256 id = _create();
        vm.expectRevert(abi.encodeWithSelector(QpayEscrow.NotSeller.selector, id, buyer));
        vm.prank(buyer);
        escrow.refundBySeller(id);
    }

    function test_RefundBySeller_CannotSettleTwice() public {
        uint256 id = _create();
        vm.startPrank(seller);
        escrow.refundBySeller(id);
        vm.expectRevert(abi.encodeWithSelector(QpayEscrow.InvalidStatus.selector, id, REFUNDED));
        escrow.refundBySeller(id);
        vm.stopPrank();
    }

    function test_RefundBySeller_RevertsNotFound() public {
        _notFound(5);
        vm.prank(seller);
        escrow.refundBySeller(5);
    }

    // ---------------- refundAfterDeadline ----------------

    function test_RefundAfterDeadline_OneSecondAfter() public {
        uint256 id = _create();
        vm.warp(T0 + DEADLINE_OFFSET + 1);
        vm.expectEmit(true, true, true, true, address(escrow));
        emit QpayEscrow.EscrowSettled(id, REFUNDED, buyer, AMOUNT);
        vm.prank(buyer);
        escrow.refundAfterDeadline(id);
        QpayEscrow.EscrowEntry memory e = escrow.getEscrow(id);
        assertEq(uint8(e.status), uint8(REFUNDED));
        assertEq(e.settledBy, buyer);
        assertEq(usdt.balanceOf(buyer), FUNDS);
    }

    function test_RefundAfterDeadline_RevertsAtExactDeadline() public {
        uint256 id = _create();
        uint256 dl = T0 + DEADLINE_OFFSET;
        vm.warp(dl);
        vm.expectRevert(abi.encodeWithSelector(QpayEscrow.DeadlineNotPassed.selector, id, dl, dl));
        vm.prank(buyer);
        escrow.refundAfterDeadline(id);
    }

    function test_RefundAfterDeadline_RevertsNonBuyer() public {
        uint256 id = _create();
        vm.warp(T0 + DEADLINE_OFFSET + 1);
        vm.expectRevert(abi.encodeWithSelector(QpayEscrow.NotBuyer.selector, id, seller));
        vm.prank(seller);
        escrow.refundAfterDeadline(id);
    }

    function test_RefundAfterDeadline_BlockedOnceDelivered() public {
        uint256 id = _create();
        _deliver(id);
        vm.warp(T0 + DEADLINE_OFFSET + 1);
        vm.expectRevert(abi.encodeWithSelector(QpayEscrow.InvalidStatus.selector, id, DELIVERED));
        vm.prank(buyer);
        escrow.refundAfterDeadline(id);
    }

    function test_RefundAfterDeadline_RevertsWhenSettled() public {
        uint256 id = _create();
        vm.prank(buyer);
        escrow.release(id);
        vm.warp(T0 + DEADLINE_OFFSET + 1);
        vm.expectRevert(abi.encodeWithSelector(QpayEscrow.InvalidStatus.selector, id, RELEASED));
        vm.prank(buyer);
        escrow.refundAfterDeadline(id);
    }

    function test_RefundAfterDeadline_RevertsNotFound() public {
        _notFound(9);
        vm.prank(buyer);
        escrow.refundAfterDeadline(9);
    }

    // ---------------- claimAfterReview ----------------

    function test_ClaimAfterReview_ExactlyAtEnd() public {
        uint256 id = _create();
        skip(1 days);
        _deliver(id);
        uint256 deliveredAt = block.timestamp;
        vm.warp(deliveredAt + REVIEW);
        vm.expectEmit(true, true, true, true, address(escrow));
        emit QpayEscrow.EscrowSettled(id, RELEASED, seller, AMOUNT);
        vm.prank(seller);
        escrow.claimAfterReview(id);
        QpayEscrow.EscrowEntry memory e = escrow.getEscrow(id);
        assertEq(uint8(e.status), uint8(RELEASED));
        assertEq(e.settledBy, seller);
        assertEq(usdt.balanceOf(seller), AMOUNT);
    }

    function test_ClaimAfterReview_RevertsOneSecondEarly() public {
        uint256 id = _create();
        _deliver(id);
        uint256 end = block.timestamp + REVIEW;
        vm.warp(end - 1);
        vm.expectRevert(abi.encodeWithSelector(QpayEscrow.ReviewPeriodNotOver.selector, id, end, end - 1));
        vm.prank(seller);
        escrow.claimAfterReview(id);
    }

    function test_ClaimAfterReview_RevertsNonSeller() public {
        uint256 id = _create();
        _deliver(id);
        skip(REVIEW);
        vm.expectRevert(abi.encodeWithSelector(QpayEscrow.NotSeller.selector, id, buyer));
        vm.prank(buyer);
        escrow.claimAfterReview(id);
    }

    function test_ClaimAfterReview_RevertsWhenFunded() public {
        uint256 id = _create();
        skip(REVIEW);
        vm.expectRevert(abi.encodeWithSelector(QpayEscrow.InvalidStatus.selector, id, FUNDED));
        vm.prank(seller);
        escrow.claimAfterReview(id);
    }

    function test_ClaimAfterReview_RevertsWhenAlreadySettled() public {
        uint256 id = _create();
        _deliver(id);
        skip(REVIEW);
        vm.startPrank(seller);
        escrow.claimAfterReview(id);
        vm.expectRevert(abi.encodeWithSelector(QpayEscrow.InvalidStatus.selector, id, RELEASED));
        escrow.claimAfterReview(id);
        vm.stopPrank();
    }

    function test_ClaimAfterReview_RevertsNotFound() public {
        _notFound(3);
        vm.prank(seller);
        escrow.claimAfterReview(3);
    }

    function test_ClaimAfterReview_WorksAfterDeadlineWhenDeliveredOnTime() public {
        uint256 id = _create();
        vm.warp(T0 + DEADLINE_OFFSET);
        _deliver(id);
        vm.warp(T0 + DEADLINE_OFFSET + REVIEW);
        vm.prank(seller);
        escrow.claimAfterReview(id);
        assertEq(uint8(_status(id)), uint8(RELEASED));
    }
}
