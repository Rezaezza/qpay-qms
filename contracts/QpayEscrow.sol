// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title QpayEscrow
/// @notice Two-party USDT/USDC escrow intended for QMS Testnet 2 (chain ID 19480).
/// @dev No arbiter, administrator, fees, or upgrade mechanism. Tokens sent directly to
/// this contract (not via createEscrow) are unrecoverable. A token-level blacklist
/// (for example, USDC) on the seller or buyer can block a payout, and a token issuer
/// freezing this contract's own address would block every payout in that token. Token addresses
/// are supplied at construction; the contract does not enforce a chain ID.
contract QpayEscrow is ReentrancyGuard {
    using SafeERC20 for IERC20;

    enum PayToken {
        USDT,
        USDC
    }

    enum EscrowStatus {
        Funded,
        Delivered,
        Released,
        Refunded
    }

    struct EscrowEntry {
        uint256 id;
        address buyer;
        address seller;
        PayToken token;
        uint256 amount;
        uint256 createdAt;
        uint256 deadline;
        uint256 deliveredAt;
        uint256 settledAt;
        address settledBy;
        EscrowStatus status;
        string title;
        bytes32 createTxRef;
        bytes32 settleTxRef;
    }

    error ZeroTokenAddress();
    error TokenNotContract(address token);
    error SameToken();
    error InvalidReviewPeriod(uint256 reviewPeriod);
    error InvalidSeller(address seller);
    error InvalidAmount(uint256 amount);
    error InvalidDeadline(uint256 deadline, uint256 currentTime);
    error InvalidTitle(uint256 byteLength);
    error FeeOnTransferNotSupported(uint256 id, uint256 expectedAmount, uint256 balanceBefore, uint256 balanceAfter);
    error EscrowNotFound(uint256 id);
    error NotBuyer(uint256 id, address caller);
    error NotSeller(uint256 id, address caller);
    error InvalidStatus(uint256 id, EscrowStatus status);
    error DeadlineNotPassed(uint256 id, uint256 deadline, uint256 currentTime);
    error DeliveryDeadlinePassed(uint256 id, uint256 deadline, uint256 currentTime);
    error ReviewPeriodNotOver(uint256 id, uint256 reviewEndsAt, uint256 currentTime);
    error InvalidTxHash();
    error TxRefAlreadyRecorded(uint256 id, bool settlement);
    error EscrowNotSettled(uint256 id, EscrowStatus status);
    error NotAuthorized(uint256 id, address caller);
    error BatchTooLarge(uint256 size, uint256 maximum);

    event EscrowCreated(
        uint256 indexed id,
        address indexed buyer,
        address indexed seller,
        PayToken token,
        uint256 amount,
        uint256 deadline,
        string title
    );
    event EscrowDelivered(uint256 indexed id, address indexed seller, uint256 deliveredAt);
    event EscrowSettled(uint256 indexed id, EscrowStatus status, address indexed recipient, uint256 amount);
    event TxRefRecorded(uint256 indexed id, bool settlement, bytes32 txHash);

    IERC20 public immutable usdt;
    IERC20 public immutable usdc;
    uint256 public immutable reviewPeriod;

    uint256 public constant MAX_TITLE_BYTES = 64;
    uint256 public constant MAX_DEADLINE_HORIZON = 365 days;
    uint256 public constant MAX_PAGE = 100;
    uint256 public constant MIN_REVIEW_PERIOD = 1 hours;
    uint256 public constant MAX_REVIEW_PERIOD = 30 days;

    /// @notice Highest allocated ID; zero before creation, and the first allocated ID is 1.
    uint256 public nextId;
    mapping(uint256 => EscrowEntry) private _escrows;
    mapping(address => uint256[]) private _buyerEscrowIds;
    mapping(address => uint256[]) private _sellerEscrowIds;

    /// @notice Sets the distinct token contracts and immutable seller-claim review period.
    /// @param usdtAddress USDT contract on the intended network.
    /// @param usdcAddress USDC contract on the intended network.
    /// @param reviewPeriod_ Review duration in seconds, inclusively between one hour and 30 days.
    constructor(address usdtAddress, address usdcAddress, uint256 reviewPeriod_) {
        if (usdtAddress == address(0) || usdcAddress == address(0)) revert ZeroTokenAddress();
        if (usdtAddress.code.length == 0) revert TokenNotContract(usdtAddress);
        if (usdcAddress.code.length == 0) revert TokenNotContract(usdcAddress);
        if (usdtAddress == usdcAddress) revert SameToken();
        if (reviewPeriod_ < MIN_REVIEW_PERIOD || reviewPeriod_ > MAX_REVIEW_PERIOD) {
            revert InvalidReviewPeriod(reviewPeriod_);
        }
        usdt = IERC20(usdtAddress);
        usdc = IERC20(usdcAddress);
        reviewPeriod = reviewPeriod_;
    }

    /// @notice Funds a new escrow for a distinct seller using a prior token allowance.
    /// @dev Amount is in token base units. The title is bounded by bytes, not characters.
    /// Incoming transfers must increase this contract's balance by exactly amount.
    /// @return id The newly allocated escrow ID, starting at 1.
    function createEscrow(
        address seller,
        PayToken token,
        uint256 amount,
        uint256 deadline,
        string calldata title
    ) external nonReentrant returns (uint256 id) {
        if (seller == address(0) || seller == msg.sender || seller == address(this)) {
            revert InvalidSeller(seller);
        }
        if (amount == 0) revert InvalidAmount(amount);
        if (deadline <= block.timestamp || deadline > block.timestamp + MAX_DEADLINE_HORIZON) {
            revert InvalidDeadline(deadline, block.timestamp);
        }
        uint256 titleLength = bytes(title).length;
        if (titleLength == 0 || titleLength > MAX_TITLE_BYTES) revert InvalidTitle(titleLength);

        id = ++nextId;
        _escrows[id] = EscrowEntry({
            id: id,
            buyer: msg.sender,
            seller: seller,
            token: token,
            amount: amount,
            createdAt: block.timestamp,
            deadline: deadline,
            deliveredAt: 0,
            settledAt: 0,
            settledBy: address(0),
            status: EscrowStatus.Funded,
            title: title,
            createTxRef: bytes32(0),
            settleTxRef: bytes32(0)
        });
        _buyerEscrowIds[msg.sender].push(id);
        _sellerEscrowIds[seller].push(id);

        IERC20 paymentToken = _token(token);
        uint256 balanceBefore = paymentToken.balanceOf(address(this));
        paymentToken.safeTransferFrom(msg.sender, address(this), amount);
        uint256 balanceAfter = paymentToken.balanceOf(address(this));
        if (balanceAfter < balanceBefore || balanceAfter - balanceBefore != amount) {
            revert FeeOnTransferNotSupported(id, amount, balanceBefore, balanceAfter);
        }

        emit EscrowCreated(id, msg.sender, seller, token, amount, deadline, title);
    }

    /// @notice Allows the seller to mark a funded escrow delivered and start review.
    /// @dev Delivery can only be marked up to and including the deadline. After it, the
    /// buyer may refund, or still release if the work was accepted late.
    function markDelivered(uint256 id) external nonReentrant {
        EscrowEntry storage entry = _escrowById(id);
        if (msg.sender != entry.seller) revert NotSeller(id, msg.sender);
        if (entry.status != EscrowStatus.Funded) revert InvalidStatus(id, entry.status);
        if (block.timestamp > entry.deadline) {
            revert DeliveryDeadlinePassed(id, entry.deadline, block.timestamp);
        }
        entry.deliveredAt = block.timestamp;
        entry.status = EscrowStatus.Delivered;
        emit EscrowDelivered(id, msg.sender, entry.deliveredAt);
    }

    /// @notice Allows the buyer to release a funded or delivered escrow to its seller.
    function release(uint256 id) external nonReentrant {
        EscrowEntry storage entry = _escrowById(id);
        if (msg.sender != entry.buyer) revert NotBuyer(id, msg.sender);
        _requireUnsettled(entry);
        _settle(entry, entry.seller, EscrowStatus.Released);
    }

    /// @notice Allows the seller to refund a funded or delivered escrow to its buyer.
    function refundBySeller(uint256 id) external nonReentrant {
        EscrowEntry storage entry = _escrowById(id);
        if (msg.sender != entry.seller) revert NotSeller(id, msg.sender);
        _requireUnsettled(entry);
        _settle(entry, entry.buyer, EscrowStatus.Refunded);
    }

    /// @notice Allows the buyer to refund only an undelivered escrow strictly after its deadline.
    function refundAfterDeadline(uint256 id) external nonReentrant {
        EscrowEntry storage entry = _escrowById(id);
        if (msg.sender != entry.buyer) revert NotBuyer(id, msg.sender);
        if (entry.status != EscrowStatus.Funded) revert InvalidStatus(id, entry.status);
        if (block.timestamp <= entry.deadline) {
            revert DeadlineNotPassed(id, entry.deadline, block.timestamp);
        }
        _settle(entry, entry.buyer, EscrowStatus.Refunded);
    }

    /// @notice Allows the seller to claim a delivered escrow at or after the review period ends.
    function claimAfterReview(uint256 id) external nonReentrant {
        EscrowEntry storage entry = _escrowById(id);
        if (msg.sender != entry.seller) revert NotSeller(id, msg.sender);
        if (entry.status != EscrowStatus.Delivered) revert InvalidStatus(id, entry.status);
        uint256 reviewEndsAt = entry.deliveredAt + reviewPeriod;
        if (block.timestamp < reviewEndsAt) {
            revert ReviewPeriodNotOver(id, reviewEndsAt, block.timestamp);
        }
        _settle(entry, entry.seller, EscrowStatus.Released);
    }

    /// @notice Records a nonzero, write-once creation or settlement transaction reference.
    /// @dev Hashes are self-attested and are not verified by this contract. Only the buyer
    /// may record creation; only the caller who settled may record settlement, after settlement.
    function recordTxRef(uint256 id, bool settlement, bytes32 txHash) external nonReentrant {
        if (txHash == bytes32(0)) revert InvalidTxHash();
        EscrowEntry storage entry = _escrowById(id);
        if (!settlement) {
            if (msg.sender != entry.buyer) revert NotBuyer(id, msg.sender);
            if (entry.createTxRef != bytes32(0)) revert TxRefAlreadyRecorded(id, false);
            entry.createTxRef = txHash;
        } else {
            if (entry.status != EscrowStatus.Released && entry.status != EscrowStatus.Refunded) {
                revert EscrowNotSettled(id, entry.status);
            }
            if (msg.sender != entry.settledBy) revert NotAuthorized(id, msg.sender);
            if (entry.settleTxRef != bytes32(0)) revert TxRefAlreadyRecorded(id, true);
            entry.settleTxRef = txHash;
        }
        emit TxRefRecorded(id, settlement, txHash);
    }

    /// @notice Returns an existing escrow; reverts for zero or unallocated IDs.
    function getEscrow(uint256 id) external view returns (EscrowEntry memory) {
        return _escrowById(id);
    }

    /// @notice Returns up to 100 escrows in input order; any missing ID reverts the entire read.
    function getEscrowBatch(uint256[] calldata ids) external view returns (EscrowEntry[] memory entries) {
        uint256 length = ids.length;
        if (length > MAX_PAGE) revert BatchTooLarge(length, MAX_PAGE);
        entries = new EscrowEntry[](length);
        for (uint256 i = 0; i < length; ++i) {
            entries[i] = _escrowById(ids[i]);
        }
    }

    /// @notice Returns the total number of escrows created by buyer, including settled entries.
    function getBuyerEscrowCount(address buyer) external view returns (uint256) {
        return _buyerEscrowIds[buyer].length;
    }

    /// @notice Returns the total number of escrows naming seller, including settled entries.
    function getSellerEscrowCount(address seller) external view returns (uint256) {
        return _sellerEscrowIds[seller].length;
    }

    /// @notice Returns buyer IDs in creation order, capping limit at 100; out-of-range offsets return empty.
    function getBuyerEscrowIdsPage(
        address buyer,
        uint256 offset,
        uint256 limit
    ) external view returns (uint256[] memory) {
        return _idsPage(_buyerEscrowIds[buyer], offset, limit);
    }

    /// @notice Returns seller IDs in creation order, capping limit at 100; out-of-range offsets return empty.
    function getSellerEscrowIdsPage(
        address seller,
        uint256 offset,
        uint256 limit
    ) external view returns (uint256[] memory) {
        return _idsPage(_sellerEscrowIds[seller], offset, limit);
    }

    function _escrowById(uint256 id) internal view returns (EscrowEntry storage entry) {
        if (id == 0 || id > nextId) revert EscrowNotFound(id);
        entry = _escrows[id];
    }

    function _requireUnsettled(EscrowEntry storage entry) internal view {
        if (entry.status != EscrowStatus.Funded && entry.status != EscrowStatus.Delivered) {
            revert InvalidStatus(entry.id, entry.status);
        }
    }

    function _settle(EscrowEntry storage entry, address recipient, EscrowStatus newStatus) internal {
        entry.status = newStatus;
        entry.settledAt = block.timestamp;
        entry.settledBy = msg.sender;
        _token(entry.token).safeTransfer(recipient, entry.amount);
        emit EscrowSettled(entry.id, newStatus, recipient, entry.amount);
    }

    function _token(PayToken token) internal view returns (IERC20) {
        return token == PayToken.USDT ? usdt : usdc;
    }

    function _idsPage(
        uint256[] storage ids,
        uint256 offset,
        uint256 limit
    ) internal view returns (uint256[] memory page) {
        uint256 length = ids.length;
        if (limit > MAX_PAGE) limit = MAX_PAGE;
        if (offset >= length) return new uint256[](0);
        uint256 size = length - offset;
        if (size > limit) size = limit;
        page = new uint256[](size);
        for (uint256 i = 0; i < size; ++i) {
            page[i] = ids[offset + i];
        }
    }
}
