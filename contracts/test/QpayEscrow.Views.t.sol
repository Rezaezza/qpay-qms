// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {QpayEscrowTestBase} from "./QpayEscrow.Base.t.sol";
import {QpayEscrow} from "../QpayEscrow.sol";

contract QpayEscrowViewsTest is QpayEscrowTestBase {
    bytes32 internal constant H1 = keccak256("h1");
    bytes32 internal constant H2 = keccak256("h2");

    function _createMany(uint256 n) internal {
        vm.startPrank(buyer);
        for (uint256 i = 0; i < n; i++) {
            escrow.createEscrow(seller, T_USDT, 1, _deadline(), "m");
        }
        vm.stopPrank();
    }

    // ---------------- recordTxRef ----------------

    function test_RecordTxRef_CreateByBuyer() public {
        uint256 id = _create();
        vm.expectEmit(true, false, false, true, address(escrow));
        emit QpayEscrow.TxRefRecorded(id, false, H1);
        vm.prank(buyer);
        escrow.recordTxRef(id, false, H1);
        assertEq(escrow.getEscrow(id).createTxRef, H1);
        assertEq(escrow.getEscrow(id).settleTxRef, bytes32(0));
    }

    function test_RecordTxRef_CreateRevertsNonBuyer() public {
        uint256 id = _create();
        vm.expectRevert(abi.encodeWithSelector(QpayEscrow.NotBuyer.selector, id, seller));
        vm.prank(seller);
        escrow.recordTxRef(id, false, H1);
    }

    function test_RecordTxRef_CreateWriteOnce() public {
        uint256 id = _create();
        vm.startPrank(buyer);
        escrow.recordTxRef(id, false, H1);
        vm.expectRevert(abi.encodeWithSelector(QpayEscrow.TxRefAlreadyRecorded.selector, id, false));
        escrow.recordTxRef(id, false, H2);
        vm.stopPrank();
        assertEq(escrow.getEscrow(id).createTxRef, H1);
    }

    function test_RecordTxRef_CreateAllowedAfterSettlement() public {
        uint256 id = _create();
        vm.startPrank(buyer);
        escrow.release(id);
        escrow.recordTxRef(id, false, H1);
        vm.stopPrank();
        assertEq(escrow.getEscrow(id).createTxRef, H1);
    }

    function test_RecordTxRef_ZeroHashRejected() public {
        uint256 id = _create();
        vm.startPrank(buyer);
        vm.expectRevert(QpayEscrow.InvalidTxHash.selector);
        escrow.recordTxRef(id, false, bytes32(0));
        escrow.release(id);
        vm.expectRevert(QpayEscrow.InvalidTxHash.selector);
        escrow.recordTxRef(id, true, bytes32(0));
        vm.stopPrank();
    }

    function test_RecordTxRef_NotFound() public {
        vm.expectRevert(abi.encodeWithSelector(QpayEscrow.EscrowNotFound.selector, 1));
        vm.prank(buyer);
        escrow.recordTxRef(1, false, H1);
    }

    function test_RecordTxRef_SettlementBySettler_Release() public {
        uint256 id = _create();
        vm.prank(buyer);
        escrow.release(id);
        vm.expectEmit(true, false, false, true, address(escrow));
        emit QpayEscrow.TxRefRecorded(id, true, H2);
        vm.prank(buyer);
        escrow.recordTxRef(id, true, H2);
        assertEq(escrow.getEscrow(id).settleTxRef, H2);
    }

    function test_RecordTxRef_SettlementBySettler_SellerRefund() public {
        uint256 id = _create();
        vm.prank(seller);
        escrow.refundBySeller(id);
        vm.prank(seller);
        escrow.recordTxRef(id, true, H2);
        assertEq(escrow.getEscrow(id).settleTxRef, H2);
    }

    function test_RecordTxRef_SettlementBySellerClaim() public {
        uint256 id = _create();
        _deliver(id);
        skip(REVIEW);
        vm.startPrank(seller);
        escrow.claimAfterReview(id);
        escrow.recordTxRef(id, true, H2);
        vm.stopPrank();
        assertEq(escrow.getEscrow(id).settleTxRef, H2);
    }

    function test_RecordTxRef_SettlementRevertsForNonSettler() public {
        uint256 id = _create();
        vm.prank(seller);
        escrow.refundBySeller(id); // settledBy = seller
        vm.expectRevert(abi.encodeWithSelector(QpayEscrow.NotAuthorized.selector, id, buyer));
        vm.prank(buyer);
        escrow.recordTxRef(id, true, H2);
    }

    function test_RecordTxRef_SettlementRevertsWhenFunded() public {
        uint256 id = _create();
        vm.expectRevert(
            abi.encodeWithSelector(QpayEscrow.EscrowNotSettled.selector, id, QpayEscrow.EscrowStatus.Funded)
        );
        vm.prank(buyer);
        escrow.recordTxRef(id, true, H2);
    }

    function test_RecordTxRef_SettlementRevertsWhenDelivered() public {
        uint256 id = _create();
        _deliver(id);
        vm.expectRevert(
            abi.encodeWithSelector(QpayEscrow.EscrowNotSettled.selector, id, QpayEscrow.EscrowStatus.Delivered)
        );
        vm.prank(seller);
        escrow.recordTxRef(id, true, H2);
    }

    function test_RecordTxRef_SettlementWriteOnce() public {
        uint256 id = _create();
        vm.startPrank(buyer);
        escrow.release(id);
        escrow.recordTxRef(id, true, H1);
        vm.expectRevert(abi.encodeWithSelector(QpayEscrow.TxRefAlreadyRecorded.selector, id, true));
        escrow.recordTxRef(id, true, H2);
        vm.stopPrank();
        assertEq(escrow.getEscrow(id).settleTxRef, H1);
    }

    // ---------------- getEscrow / getEscrowBatch ----------------

    function test_GetEscrow_NotFoundZeroAndBeyondNextId() public {
        vm.expectRevert(abi.encodeWithSelector(QpayEscrow.EscrowNotFound.selector, 0));
        escrow.getEscrow(0);
        vm.expectRevert(abi.encodeWithSelector(QpayEscrow.EscrowNotFound.selector, 1));
        escrow.getEscrow(1);
        _create();
        assertEq(escrow.getEscrow(1).id, 1);
        vm.expectRevert(abi.encodeWithSelector(QpayEscrow.EscrowNotFound.selector, 2));
        escrow.getEscrow(2);
        vm.expectRevert(abi.encodeWithSelector(QpayEscrow.EscrowNotFound.selector, type(uint256).max));
        escrow.getEscrow(type(uint256).max);
    }

    function test_GetEscrowBatch_ReturnsInInputOrder() public {
        _createMany(3);
        uint256[] memory ids = new uint256[](3);
        ids[0] = 3;
        ids[1] = 1;
        ids[2] = 3;
        QpayEscrow.EscrowEntry[] memory es = escrow.getEscrowBatch(ids);
        assertEq(es.length, 3);
        assertEq(es[0].id, 3);
        assertEq(es[1].id, 1);
        assertEq(es[2].id, 3);
    }

    function test_GetEscrowBatch_EmptyOk() public view {
        uint256[] memory ids = new uint256[](0);
        assertEq(escrow.getEscrowBatch(ids).length, 0);
    }

    function test_GetEscrowBatch_NotFoundZero() public {
        _createMany(2);
        uint256[] memory ids = new uint256[](2);
        ids[0] = 1;
        ids[1] = 0;
        vm.expectRevert(abi.encodeWithSelector(QpayEscrow.EscrowNotFound.selector, 0));
        escrow.getEscrowBatch(ids);
    }

    function test_GetEscrowBatch_NotFoundBeyondNextId() public {
        _createMany(2);
        uint256[] memory ids = new uint256[](2);
        ids[0] = 1;
        ids[1] = 3;
        vm.expectRevert(abi.encodeWithSelector(QpayEscrow.EscrowNotFound.selector, 3));
        escrow.getEscrowBatch(ids);
    }

    function test_GetEscrowBatch_TooLarge() public {
        _createMany(1);
        uint256[] memory ids = new uint256[](101);
        for (uint256 i = 0; i < 101; i++) ids[i] = 1;
        vm.expectRevert(abi.encodeWithSelector(QpayEscrow.BatchTooLarge.selector, 101, 100));
        escrow.getEscrowBatch(ids);
    }

    function test_GetEscrowBatch_ExactlyMaxOk() public {
        _createMany(1);
        uint256[] memory ids = new uint256[](100);
        for (uint256 i = 0; i < 100; i++) ids[i] = 1;
        assertEq(escrow.getEscrowBatch(ids).length, 100);
    }

    // ---------------- counts ----------------

    function test_Counts() public {
        assertEq(escrow.getBuyerEscrowCount(buyer), 0);
        assertEq(escrow.getSellerEscrowCount(seller), 0);
        _createMany(3);
        assertEq(escrow.getBuyerEscrowCount(buyer), 3);
        assertEq(escrow.getSellerEscrowCount(seller), 3);
        assertEq(escrow.getBuyerEscrowCount(seller), 0);
        assertEq(escrow.getSellerEscrowCount(buyer), 0);
        // settled entries are still counted
        vm.prank(buyer);
        escrow.release(1);
        assertEq(escrow.getBuyerEscrowCount(buyer), 3);
        assertEq(escrow.getSellerEscrowCount(seller), 3);
    }

    // ---------------- paging ----------------

    function test_Page_Basic() public {
        _createMany(5);
        uint256[] memory p = escrow.getBuyerEscrowIdsPage(buyer, 1, 3);
        assertEq(p.length, 3);
        assertEq(p[0], 2);
        assertEq(p[1], 3);
        assertEq(p[2], 4);
        uint256[] memory s = escrow.getSellerEscrowIdsPage(seller, 0, 2);
        assertEq(s.length, 2);
        assertEq(s[0], 1);
        assertEq(s[1], 2);
    }

    function test_Page_LastPartial() public {
        _createMany(5);
        uint256[] memory p = escrow.getBuyerEscrowIdsPage(buyer, 3, 10);
        assertEq(p.length, 2);
        assertEq(p[0], 4);
        assertEq(p[1], 5);
        uint256[] memory s = escrow.getSellerEscrowIdsPage(seller, 4, 10);
        assertEq(s.length, 1);
        assertEq(s[0], 5);
    }

    function test_Page_OffsetAtOrPastEndIsEmpty() public {
        _createMany(5);
        assertEq(escrow.getBuyerEscrowIdsPage(buyer, 5, 10).length, 0);
        assertEq(escrow.getBuyerEscrowIdsPage(buyer, 6, 10).length, 0);
        assertEq(escrow.getSellerEscrowIdsPage(seller, 5, 10).length, 0);
        assertEq(escrow.getSellerEscrowIdsPage(seller, 1000, 10).length, 0);
    }

    function test_Page_UnknownAddressEmpty() public view {
        assertEq(escrow.getBuyerEscrowIdsPage(other, 0, 10).length, 0);
        assertEq(escrow.getSellerEscrowIdsPage(other, 0, 10).length, 0);
    }

    function test_Page_ZeroLimitEmpty() public {
        _createMany(2);
        assertEq(escrow.getBuyerEscrowIdsPage(buyer, 0, 0).length, 0);
    }

    function test_Page_LimitCappedAt100() public {
        _createMany(120);
        uint256[] memory p = escrow.getBuyerEscrowIdsPage(buyer, 0, 1000);
        assertEq(p.length, 100);
        assertEq(p[0], 1);
        assertEq(p[99], 100);
        uint256[] memory q = escrow.getSellerEscrowIdsPage(seller, 100, 1000);
        assertEq(q.length, 20);
        assertEq(q[0], 101);
        assertEq(q[19], 120);
    }

    function test_Page_HugeOffsetAndLimitDoNotOverflow() public {
        _createMany(3);
        uint256 max = type(uint256).max;
        assertEq(escrow.getBuyerEscrowIdsPage(buyer, max, max).length, 0);
        assertEq(escrow.getSellerEscrowIdsPage(seller, max, 1).length, 0);
        assertEq(escrow.getBuyerEscrowIdsPage(buyer, max - 1, max).length, 0);
        // huge limit with valid offset is capped, no overflow
        assertEq(escrow.getBuyerEscrowIdsPage(buyer, 1, max).length, 2);
        assertEq(escrow.getSellerEscrowIdsPage(seller, 0, max).length, 3);
    }
}
