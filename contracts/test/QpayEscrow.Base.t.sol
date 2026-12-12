// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {QpayEscrow} from "../QpayEscrow.sol";
import {MockERC20} from "../test-helpers/MockERC20.sol";

abstract contract QpayEscrowTestBase is Test {
    QpayEscrow internal escrow;
    MockERC20 internal usdt;
    MockERC20 internal usdc;

    address internal buyer = makeAddr("buyer");
    address internal seller = makeAddr("seller");
    address internal other = makeAddr("other");

    QpayEscrow.PayToken internal constant T_USDT = QpayEscrow.PayToken.USDT;
    QpayEscrow.PayToken internal constant T_USDC = QpayEscrow.PayToken.USDC;

    uint256 internal constant FUNDS = 1_000_000_000e6;
    uint256 internal constant REVIEW = 3 days;
    uint256 internal constant AMOUNT = 100e6;
    uint256 internal constant T0 = 1_000_000;
    uint256 internal constant DEADLINE_OFFSET = 7 days;

    function setUp() public virtual {
        vm.warp(T0);
        usdt = new MockERC20("Mock USDT", "mUSDT", 6);
        usdc = new MockERC20("Mock USDC", "mUSDC", 6);
        escrow = new QpayEscrow(address(usdt), address(usdc), REVIEW);

        usdt.mint(buyer, FUNDS);
        usdc.mint(buyer, FUNDS);
        vm.startPrank(buyer);
        usdt.approve(address(escrow), type(uint256).max);
        usdc.approve(address(escrow), type(uint256).max);
        vm.stopPrank();
    }

    function _deadline() internal view returns (uint256) {
        return block.timestamp + DEADLINE_OFFSET;
    }

    function _create() internal returns (uint256 id) {
        id = _createWith(T_USDT, AMOUNT);
    }

    function _createWith(QpayEscrow.PayToken t, uint256 amount) internal returns (uint256 id) {
        vm.prank(buyer);
        id = escrow.createEscrow(seller, t, amount, _deadline(), "Job");
    }

    function _deliver(uint256 id) internal {
        vm.prank(seller);
        escrow.markDelivered(id);
    }

    function _status(uint256 id) internal view returns (QpayEscrow.EscrowStatus) {
        return escrow.getEscrow(id).status;
    }

    function _bytesOfLen(uint256 n) internal pure returns (string memory) {
        bytes memory b = new bytes(n);
        for (uint256 i = 0; i < n; i++) {
            b[i] = "a";
        }
        return string(b);
    }
}
