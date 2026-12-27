// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @title PaircConfig
/// @notice Timelocked protocol parameters for Pairc.
/// @dev This contract never holds user USDC and has no function that can move
///      escrowed stakes or bounties. Admin powers are limited to scheduling a
///      fee (capped) and a treasury address, then executing after the delay.
///      Escrows snapshot the fee at open time, so a later fee change cannot
///      reprice funds already locked.
///      Anti-grief parameters are owner-set and take effect immediately, but each
///      value must stay inside a hard bound. The validator role is an MVP
///      centralization point and is meant to be decentralized later.
contract PaircConfig {
    uint16 public constant MAX_FEE_BPS = 500; // 5.00% hard cap
    uint16 public constant BPS_DENOMINATOR = 10_000;
    uint16 public constant MAX_SLASH_BPS = 10_000; // 100% hard cap
    uint16 public constant MIN_SPAM_RATE_BPS = 500;
    uint16 public constant MAX_SPAM_RATE_BPS = 10_000;
    uint16 public constant MIN_SPAM_RATE_SAMPLE = 3;
    uint16 public constant MAX_SPAM_RATE_SAMPLE = 50;
    uint64 public constant MIN_DISPUTE_WINDOW = 1 hours;
    uint64 public constant MAX_DISPUTE_WINDOW = 14 days;

    uint256 public immutable timelockDelay;

    address public admin;
    address public pendingAdmin;
    address public treasury;
    uint16 public feeBps;

    /// @notice Share of a slashable stake that is held for the treasury. Default 50%.
    uint16 public slashBps = 5_000;
    /// @notice Spam marks stop slashing once they exceed this share of intros received.
    uint16 public spamRateBps = 3_000;
    uint16 public spamRateMinSample = 5;
    uint64 public disputeWindow = 72 hours;
    uint64 public disputeResolutionWindow = 72 hours;
    /// @notice MVP dispute resolver. A single owner-set validator. Centralized on purpose until this role is decentralized.
    address public validator;
    address public validationRegistry;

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
    event GriefParamsUpdated(
        uint16 slashBps, uint16 spamRateBps, uint16 spamRateMinSample, uint64 disputeWindow, uint64 disputeResolutionWindow
    );
    event ValidatorUpdated(address indexed validator);
    event ValidationRegistryUpdated(address indexed validationRegistry);

    constructor(address admin_, address treasury_, uint16 feeBps_, uint256 timelockDelay_) {
        if (admin_ == address(0) || treasury_ == address(0)) revert ZeroAddress();
        if (feeBps_ > MAX_FEE_BPS) revert FeeTooHigh(feeBps_);
        if (timelockDelay_ == 0) revert ZeroDelay();
        admin = admin_;
        treasury = treasury_;
        feeBps = feeBps_;
        timelockDelay = timelockDelay_;
        validator = admin_;
    }

    /// @notice Owner-set anti-grief parameters. Each value must stay inside its hard bound.
    function setGriefParams(
        uint16 slashBps_,
        uint16 spamRateBps_,
        uint16 spamRateMinSample_,
        uint64 disputeWindow_,
        uint64 disputeResolutionWindow_
    ) external onlyAdmin {
        if (slashBps_ > MAX_SLASH_BPS) revert SlashTooHigh(slashBps_);
        if (spamRateBps_ < MIN_SPAM_RATE_BPS || spamRateBps_ > MAX_SPAM_RATE_BPS) revert BadSpamRate(spamRateBps_);
        if (spamRateMinSample_ < MIN_SPAM_RATE_SAMPLE || spamRateMinSample_ > MAX_SPAM_RATE_SAMPLE) {
            revert BadSpamSample(spamRateMinSample_);
        }
        if (
            disputeWindow_ < MIN_DISPUTE_WINDOW || disputeWindow_ > MAX_DISPUTE_WINDOW
                || disputeResolutionWindow_ < MIN_DISPUTE_WINDOW || disputeResolutionWindow_ > MAX_DISPUTE_WINDOW
        ) revert BadDisputeWindow();
        slashBps = slashBps_;
        spamRateBps = spamRateBps_;
        spamRateMinSample = spamRateMinSample_;
        disputeWindow = disputeWindow_;
        disputeResolutionWindow = disputeResolutionWindow_;
        emit GriefParamsUpdated(slashBps_, spamRateBps_, spamRateMinSample_, disputeWindow_, disputeResolutionWindow_);
    }

    function setValidator(address validator_) external onlyAdmin {
        if (validator_ == address(0)) revert ZeroAddress();
        validator = validator_;
        emit ValidatorUpdated(validator_);
    }

    function setValidationRegistry(address validationRegistry_) external onlyAdmin {
        validationRegistry = validationRegistry_;
        emit ValidationRegistryUpdated(validationRegistry_);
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
    error SlashTooHigh(uint16 slashBps);
    error BadSpamRate(uint16 spamRateBps);
    error BadSpamSample(uint16 sample);
    error BadDisputeWindow();
}
