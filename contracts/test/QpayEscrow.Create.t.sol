// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {QpayEscrowTestBase} from "./QpayEscrow.Base.t.sol";
import {QpayEscrow} from "../QpayEscrow.sol";
import {MockERC20} from "../test-helpers/MockERC20.sol";
import {FeeOnTransferERC20} from "../test-helpers/FeeOnTransferERC20.sol";

contract QpayEscrowCreateTest is QpayEscrowTestBase {
    // ---------------- constructor ----------------

    function test_Constructor_StoresConfig() public view {
        assertEq(address(escrow.usdt()), address(usdt));
        assertEq(address(escrow.usdc()), address(usdc));
        assertEq(escrow.reviewPeriod(), REVIEW);
        assertEq(escrow.nextId(), 0);
    }

    function test_Constructor_RevertsZeroUsdt() public {
        vm.expectRevert(QpayEscrow.ZeroTokenAddress.selector);
        new QpayEscrow(address(0), address(usdc), REVIEW);
    }

    function test_Constructor_RevertsZeroUsdc() public {
        vm.expectRevert(QpayEscrow.ZeroTokenAddress.selector);
        new QpayEscrow(address(usdt), address(0), REVIEW);
    }

    function test_Constructor_RevertsEoaUsdt() public {
        vm.expectRevert(abi.encodeWithSelector(QpayEscrow.TokenNotContract.selector, other));
        new QpayEscrow(other, address(usdc), REVIEW);
    }

    function test_Constructor_RevertsEoaUsdc() public {
        vm.expectRevert(abi.encodeWithSelector(QpayEscrow.TokenNotContract.selector, other));
        new QpayEscrow(address(usdt), other, REVIEW);
    }

    function test_Constructor_RevertsSameToken() public {
        vm.expectRevert(QpayEscrow.SameToken.selector);
        new QpayEscrow(address(usdt), address(usdt), REVIEW);
    }

    function test_Constructor_RevertsReviewPeriodTooShort() public {
        vm.expectRevert(abi.encodeWithSelector(QpayEscrow.InvalidReviewPeriod.selector, 1 hours - 1));
        new QpayEscrow(address(usdt), address(usdc), 1 hours - 1);
    }

    function test_Constructor_RevertsReviewPeriodTooLong() public {
        vm.expectRevert(abi.encodeWithSelector(QpayEscrow.InvalidReviewPeriod.selector, 30 days + 1));
        new QpayEscrow(address(usdt), address(usdc), 30 days + 1);
    }

    function test_Constructor_AcceptsReviewBounds() public {
        QpayEscrow a = new QpayEscrow(address(usdt), address(usdc), 1 hours);
        QpayEscrow b = new QpayEscrow(address(usdt), address(usdc), 30 days);
        assertEq(a.reviewPeriod(), 1 hours);
        assertEq(b.reviewPeriod(), 30 days);
    }

    // ---------------- createEscrow happy ----------------

    function test_Create_Usdt() public {
        uint256 id = _createWith(T_USDT, AMOUNT);
        assertEq(id, 1);
        assertEq(escrow.nextId(), 1);
        assertEq(usdt.balanceOf(address(escrow)), AMOUNT);
        assertEq(usdt.balanceOf(buyer), FUNDS - AMOUNT);
        assertEq(usdc.balanceOf(address(escrow)), 0);

        QpayEscrow.EscrowEntry memory e = escrow.getEscrow(id);
        assertEq(e.id, 1);
        assertEq(e.buyer, buyer);
        assertEq(e.seller, seller);
        assertEq(uint8(e.token), uint8(T_USDT));
        assertEq(e.amount, AMOUNT);
        assertEq(e.createdAt, T0);
        assertEq(e.deadline, T0 + DEADLINE_OFFSET);
        assertEq(e.deliveredAt, 0);
        assertEq(e.settledAt, 0);
        assertEq(e.settledBy, address(0));
        assertEq(uint8(e.status), uint8(QpayEscrow.EscrowStatus.Funded));
        assertEq(e.title, "Job");
        assertEq(e.createTxRef, bytes32(0));
        assertEq(e.settleTxRef, bytes32(0));
    }

    function test_Create_Usdc() public {
        uint256 id = _createWith(T_USDC, AMOUNT);
        assertEq(usdc.balanceOf(address(escrow)), AMOUNT);
        assertEq(usdt.balanceOf(address(escrow)), 0);
        assertEq(uint8(escrow.getEscrow(id).token), uint8(T_USDC));
    }

    function test_Create_EmitsEvent() public {
        uint256 dl = _deadline();
        vm.expectEmit(true, true, true, true, address(escrow));
        emit QpayEscrow.EscrowCreated(1, buyer, seller, T_USDC, 55e6, dl, "Hello");
        vm.prank(buyer);
        escrow.createEscrow(seller, T_USDC, 55e6, dl, "Hello");
    }

    function test_Create_TitleBoundaries() public {
        vm.startPrank(buyer);
        escrow.createEscrow(seller, T_USDT, 1, _deadline(), "x");
        escrow.createEscrow(seller, T_USDT, 1, _deadline(), _bytesOfLen(64));
        vm.stopPrank();
        assertEq(escrow.nextId(), 2);
    }

    function test_Create_DeadlineBoundaries() public {
        vm.startPrank(buyer);
        escrow.createEscrow(seller, T_USDT, 1, block.timestamp + 1, "a");
        escrow.createEscrow(seller, T_USDT, 1, block.timestamp + 365 days, "a");
        vm.stopPrank();
        assertEq(escrow.nextId(), 2);
    }

    // ---------------- createEscrow reverts ----------------

    function test_Create_RevertsSellerZero() public {
        vm.expectRevert(abi.encodeWithSelector(QpayEscrow.InvalidSeller.selector, address(0)));
        vm.prank(buyer);
        escrow.createEscrow(address(0), T_USDT, AMOUNT, _deadline(), "Job");
    }

    function test_Create_RevertsSellerIsBuyer() public {
        vm.expectRevert(abi.encodeWithSelector(QpayEscrow.InvalidSeller.selector, buyer));
        vm.prank(buyer);
        escrow.createEscrow(buyer, T_USDT, AMOUNT, _deadline(), "Job");
    }

    function test_Create_RevertsSellerIsContract() public {
        vm.expectRevert(abi.encodeWithSelector(QpayEscrow.InvalidSeller.selector, address(escrow)));
        vm.prank(buyer);
        escrow.createEscrow(address(escrow), T_USDT, AMOUNT, _deadline(), "Job");
    }

    function test_Create_RevertsZeroAmount() public {
        vm.expectRevert(abi.encodeWithSelector(QpayEscrow.InvalidAmount.selector, 0));
        vm.prank(buyer);
        escrow.createEscrow(seller, T_USDT, 0, _deadline(), "Job");
    }

    function test_Create_RevertsDeadlineNow() public {
        vm.expectRevert(abi.encodeWithSelector(QpayEscrow.InvalidDeadline.selector, block.timestamp, block.timestamp));
        vm.prank(buyer);
        escrow.createEscrow(seller, T_USDT, AMOUNT, block.timestamp, "Job");
    }

    function test_Create_RevertsDeadlinePast() public {
        vm.expectRevert(abi.encodeWithSelector(QpayEscrow.InvalidDeadline.selector, T0 - 1, T0));
        vm.prank(buyer);
        escrow.createEscrow(seller, T_USDT, AMOUNT, T0 - 1, "Job");
    }

    function test_Create_RevertsDeadlineTooFar() public {
        uint256 dl = block.timestamp + 365 days + 1;
        vm.expectRevert(abi.encodeWithSelector(QpayEscrow.InvalidDeadline.selector, dl, T0));
        vm.prank(buyer);
        escrow.createEscrow(seller, T_USDT, AMOUNT, dl, "Job");
    }

    function test_Create_RevertsEmptyTitle() public {
        vm.expectRevert(abi.encodeWithSelector(QpayEscrow.InvalidTitle.selector, 0));
        vm.prank(buyer);
        escrow.createEscrow(seller, T_USDT, AMOUNT, _deadline(), "");
    }

    function test_Create_RevertsTitleTooLong() public {
        vm.expectRevert(abi.encodeWithSelector(QpayEscrow.InvalidTitle.selector, 65));
        vm.prank(buyer);
        escrow.createEscrow(seller, T_USDT, AMOUNT, _deadline(), _bytesOfLen(65));
    }

    function test_Create_TitleLimitIsBytesNotChars() public {
        // 33 two-byte chars = 66 bytes (only 33 characters) -> must revert
        bytes memory b = new bytes(66);
        for (uint256 i = 0; i < 33; i++) {
            b[2 * i] = 0xC3;
            b[2 * i + 1] = 0xA9;
        }
        vm.expectRevert(abi.encodeWithSelector(QpayEscrow.InvalidTitle.selector, 66));
        vm.prank(buyer);
        escrow.createEscrow(seller, T_USDT, AMOUNT, _deadline(), string(b));
    }

    function test_Create_RevertsInsufficientAllowance() public {
        vm.prank(other);
        vm.expectRevert();
        escrow.createEscrow(seller, T_USDT, AMOUNT, _deadline(), "Job");
    }

    function test_Create_RevertsWhenTransferFromReturnsFalse() public {
        usdt.setReturnFalse(true);
        vm.prank(buyer);
        vm.expectRevert();
        escrow.createEscrow(seller, T_USDT, AMOUNT, _deadline(), "Job");
    }

    function test_Create_RevertsFeeOnTransferToken() public {
        FeeOnTransferERC20 fee = new FeeOnTransferERC20();
        QpayEscrow esc = new QpayEscrow(address(fee), address(usdc), REVIEW);
        fee.mint(buyer, 1_000e6);
        vm.startPrank(buyer);
        fee.approve(address(esc), type(uint256).max);
        // 1% fee -> receives 99e6, balanceBefore = 0
        vm.expectRevert(
            abi.encodeWithSelector(QpayEscrow.FeeOnTransferNotSupported.selector, 1, 100e6, 0, 99e6)
        );
        esc.createEscrow(seller, T_USDT, 100e6, block.timestamp + 1 days, "Job");
        vm.stopPrank();
        assertEq(esc.nextId(), 0);
        assertEq(esc.getBuyerEscrowCount(buyer), 0);
    }

    function test_Create_IdsIncrementAcrossBuyers() public {
        usdt.mint(other, AMOUNT);
        vm.prank(other);
        usdt.approve(address(escrow), AMOUNT);
        uint256 a = _create();
        vm.prank(other);
        uint256 b = escrow.createEscrow(seller, T_USDT, AMOUNT, _deadline(), "B");
        assertEq(a, 1);
        assertEq(b, 2);
    }
}
