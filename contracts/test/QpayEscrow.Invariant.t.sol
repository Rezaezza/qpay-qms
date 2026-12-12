// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {QpayEscrowTestBase} from "./QpayEscrow.Base.t.sol";
import {QpayEscrow} from "../QpayEscrow.sol";
import {MockERC20} from "../test-helpers/MockERC20.sol";

contract QpayEscrowHandler is Test {
    QpayEscrow public escrow;
    address[] public buyers;
    address[] public sellers;

    constructor(QpayEscrow e, address[] memory b, address[] memory s) {
        escrow = e;
        buyers = b;
        sellers = s;
    }

    function create(uint256 bSeed, uint256 sSeed, bool useUsdc, uint256 amount, uint256 dlOffset) external {
        address b = buyers[bSeed % buyers.length];
        address s = sellers[sSeed % sellers.length];
        amount = bound(amount, 1, 1_000e6);
        dlOffset = bound(dlOffset, 1, 30 days);
        vm.prank(b);
        try escrow.createEscrow(
            s, useUsdc ? QpayEscrow.PayToken.USDC : QpayEscrow.PayToken.USDT, amount, block.timestamp + dlOffset, "h"
        ) {} catch {}
    }

    function deliver(uint256 idSeed) external {
        (bool ok, QpayEscrow.EscrowEntry memory e) = _pick(idSeed);
        if (!ok) return;
        vm.prank(e.seller);
        try escrow.markDelivered(e.id) {} catch {}
    }

    function release(uint256 idSeed) external {
        (bool ok, QpayEscrow.EscrowEntry memory e) = _pick(idSeed);
        if (!ok) return;
        vm.prank(e.buyer);
        try escrow.release(e.id) {} catch {}
    }

    function refundBySeller(uint256 idSeed) external {
        (bool ok, QpayEscrow.EscrowEntry memory e) = _pick(idSeed);
        if (!ok) return;
        vm.prank(e.seller);
        try escrow.refundBySeller(e.id) {} catch {}
    }

    function refundAfterDeadline(uint256 idSeed) external {
        (bool ok, QpayEscrow.EscrowEntry memory e) = _pick(idSeed);
        if (!ok) return;
        vm.prank(e.buyer);
        try escrow.refundAfterDeadline(e.id) {} catch {}
    }

    function claim(uint256 idSeed) external {
        (bool ok, QpayEscrow.EscrowEntry memory e) = _pick(idSeed);
        if (!ok) return;
        vm.prank(e.seller);
        try escrow.claimAfterReview(e.id) {} catch {}
    }

    function warp(uint256 secs) external {
        skip(bound(secs, 1, 10 days));
    }

    function _pick(uint256 idSeed) internal view returns (bool, QpayEscrow.EscrowEntry memory e) {
        uint256 n = escrow.nextId();
        if (n == 0) return (false, e);
        e = escrow.getEscrow(bound(idSeed, 1, n));
        return (true, e);
    }
}

contract QpayEscrowInvariantTest is QpayEscrowTestBase {
    QpayEscrowHandler internal handler;

    function setUp() public override {
        super.setUp();
        address[] memory bs = new address[](2);
        address[] memory ss = new address[](2);
        bs[0] = buyer;
        bs[1] = makeAddr("buyer2");
        ss[0] = seller;
        ss[1] = makeAddr("seller2");

        usdt.mint(bs[1], FUNDS);
        usdc.mint(bs[1], FUNDS);
        vm.startPrank(bs[1]);
        usdt.approve(address(escrow), type(uint256).max);
        usdc.approve(address(escrow), type(uint256).max);
        vm.stopPrank();

        handler = new QpayEscrowHandler(escrow, bs, ss);
        targetContract(address(handler));
    }

    function _sums() internal view returns (uint256 sumUsdt, uint256 sumUsdc) {
        uint256 n = escrow.nextId();
        for (uint256 id = 1; id <= n; id++) {
            QpayEscrow.EscrowEntry memory e = escrow.getEscrow(id);
            if (e.status == QpayEscrow.EscrowStatus.Funded || e.status == QpayEscrow.EscrowStatus.Delivered) {
                if (e.token == QpayEscrow.PayToken.USDT) sumUsdt += e.amount;
                else sumUsdc += e.amount;
            }
        }
    }

    /// PROPERTY: contract token balances equal the sum of amounts still held (Funded/Delivered).
    function invariant_BalanceEqualsOpenEscrowAmounts() public view {
        (uint256 sumUsdt, uint256 sumUsdc) = _sums();
        assertEq(usdt.balanceOf(address(escrow)), sumUsdt);
        assertEq(usdc.balanceOf(address(escrow)), sumUsdc);
    }

    /// PROPERTY: settled escrows always have settlement metadata; open ones never do.
    function invariant_SettlementMetadataConsistent() public view {
        uint256 n = escrow.nextId();
        for (uint256 id = 1; id <= n; id++) {
            QpayEscrow.EscrowEntry memory e = escrow.getEscrow(id);
            bool settled =
                e.status == QpayEscrow.EscrowStatus.Released || e.status == QpayEscrow.EscrowStatus.Refunded;
            assertEq(e.settledBy != address(0), settled);
            assertEq(e.settledAt != 0, settled);
        }
    }
}
