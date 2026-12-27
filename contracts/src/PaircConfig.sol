// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @title PaircConfig
/// @notice Timelocked protocol parameters for Pairc.
/// @dev This contract never holds user USDC and has no function that can move
///      escrowed stakes or bounties. Admin powers are limited to scheduling a
///      fee (capped) and a treasury address, then executing after the delay.
///      Escrows snapshot the fee at open time, so a later fee change cannot
///      reprice funds already locked.
contract PaircConfig {
    uint16 public constant MAX_FEE_BPS = 500; // 5.00% hard cap
    uint16 public constant BPS_DENOMINATOR = 10_000;

    uint256 public immutable timelockDelay;

    address public admin;
    address public pendingAdmin;
    address public treasury;
    uint16 public feeBps;

    struct PendingFee {
        address treasury;
        uint16 feeBps;
        uint64 eta;
        bool exists;
    }

    PendingFee public pendingFee;

    event AdminTransferStarted(address indexed currentAdmin, address indexed pendingAdmin);
    event AdminTransferred(address indexed previousAdmin, address indexed newAdmin);
    event FeeChangeScheduled(address indexed treasury, uint16 feeBps, uint64 eta);
    event FeeChangeCancelled();
    event FeeChangeExecuted(address indexed treasury, uint16 feeBps);

    constructor(address admin_, address treasury_, uint16 feeBps_, uint256 timelockDelay_) {
        if (admin_ == address(0) || treasury_ == address(0)) revert ZeroAddress();
        if (feeBps_ > MAX_FEE_BPS) revert FeeTooHigh(feeBps_);
        if (timelockDelay_ == 0) revert ZeroDelay();
        admin = admin_;
        treasury = treasury_;
        feeBps = feeBps_;
        timelockDelay = timelockDelay_;
    }

    modifier onlyAdmin() {
        if (msg.sender != admin) revert NotAdmin();
        _;
    }

    function transferAdmin(address newAdmin) external onlyAdmin {
        if (newAdmin == address(0)) revert ZeroAddress();
        pendingAdmin = newAdmin;
        emit AdminTransferStarted(admin, newAdmin);
    }

    function acceptAdmin() external {
        if (msg.sender != pendingAdmin) revert NotPendingAdmin();
        emit AdminTransferred(admin, pendingAdmin);
        admin = pendingAdmin;
        pendingAdmin = address(0);
    }

    /// @notice Queue a fee and treasury update. Takes effect only after `timelockDelay`.
    function scheduleFeeChange(address newTreasury, uint16 newFeeBps) external onlyAdmin {
        if (newTreasury == address(0)) revert ZeroAddress();
        if (newFeeBps > MAX_FEE_BPS) revert FeeTooHigh(newFeeBps);
        uint64 eta = uint64(block.timestamp + timelockDelay);
        pendingFee = PendingFee({treasury: newTreasury, feeBps: newFeeBps, eta: eta, exists: true});
        emit FeeChangeScheduled(newTreasury, newFeeBps, eta);
    }

    function cancelFeeChange() external onlyAdmin {
        if (!pendingFee.exists) revert NoPendingChange();
        delete pendingFee;
        emit FeeChangeCancelled();
    }

    /// @notice Apply a matured fee change. Callable by anyone once the delay has passed,
    ///         so a lost admin key cannot strand a scheduled, already-public update.
    function executeFeeChange() external {
        PendingFee memory queued = pendingFee;
        if (!queued.exists) revert NoPendingChange();
        if (block.timestamp < queued.eta) revert TimelockPending(queued.eta);
        treasury = queued.treasury;
        feeBps = queued.feeBps;
        delete pendingFee;
        emit FeeChangeExecuted(queued.treasury, queued.feeBps);
    }

    error ZeroAddress();
    error ZeroDelay();
    error FeeTooHigh(uint16 feeBps);
    error NotAdmin();
    error NotPendingAdmin();
    error NoPendingChange();
    error TimelockPending(uint64 eta);
}
