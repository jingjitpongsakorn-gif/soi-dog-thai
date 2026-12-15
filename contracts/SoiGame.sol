// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {MessageHashUtils} from "@openzeppelin/contracts/utils/cryptography/MessageHashUtils.sol";

import {EntropyConsumerV21} from "./entropy/EntropyConsumerV21.sol";
import {EntropyLib} from "./entropy/EntropyLib.sol";

import {SoiToken} from "./SoiToken.sol";
import {SoiItems} from "./SoiItems.sol";

/// Soi Sunset: Last Dog Standing game contract.
/// Shop (SOI burn), bones (USDT), run rewards and ranked entries (server-signed scores),
/// dig (Durian Entropy) and an SOI-priced item marketplace with escrow.
/// The owner can set shop prices and the score signer, and withdraw USDT from bone sales.
/// No pause, no blacklist, no power to take player items.
contract SoiGame is Ownable, EntropyConsumerV21 {
    using SafeERC20 for IERC20;
    using EntropyLib for uint256;

    // ---- shared ids ----
    uint256 public constant BREED_FIREDOG = 3;
    uint256 public constant ITEM_FIRST = 10;
    uint256 public constant ITEM_COUNT = 5;
    uint256 public constant BONE = 20;

    uint256 public constant BONE_PRICE = 500_000; // 0.5 USDT (6 decimals)
    uint256 public constant MAX_RUN_REWARD = 200 ether;
    uint256 public constant DAILY_CAP = 1000 ether;
    uint8 public constant MAX_RANKED_POWER = 8;
    uint32 public constant DIG_CB_GAS = 150_000;
    uint256 public constant DIG_COIN_REWARD = 5 ether;

    uint8 public constant KIND_RUN = 0;
    uint8 public constant KIND_RANKED = 1;

    SoiToken public immutable token;
    SoiItems public immutable items;
    IERC20 public immutable usdt;
    address public signer;

    mapping(uint256 => uint256) public prices; // shop price in SOI wei; 0 = not for sale
    mapping(address => mapping(uint256 => bool)) public usedNonce; // shared by claimRun + submitRanked
    mapping(address => mapping(uint256 => uint256)) public dailyClaimed; // player => day => SOI claimed
    mapping(address => bool) public rankedTicket;

    // ---- dig ----
    struct DigResultData {
        uint8 kind; // 0 breed, 1 bone, 2 item, 3 coin
        bool done;
        uint32 itemId; // 0 for coin
        uint96 amount; // 1 for breed/bone/item, SOI wei for coin
    }

    mapping(uint256 => address) public digger;
    mapping(uint256 => DigResultData) public digResults;
    uint256 private _digNonce;

    // ---- market ----
    struct Listing {
        address seller;
        uint256 id;
        uint256 amount;
        uint256 price; // total SOI price for the whole lot
        bool active;
    }

    mapping(uint256 => Listing) public listings;
    uint256 public nextListingId = 1;

    // ---- events ----
    event Bought(address indexed player, uint256 indexed id, uint256 price);
    event BonesBought(address indexed player, uint256 n, uint256 usdtPaid);
    event RunClaimed(address indexed player, uint256 score, uint256 reward);
    event RankedEntered(address indexed player);
    event RankedScore(address indexed player, uint256 score, uint8 breed, uint8 power, uint256 day);
    event DigRequested(uint256 indexed id, address indexed player);
    event DigResult(uint256 indexed id, address indexed player, uint8 kind, uint256 itemId, uint256 amount);
    event Listed(uint256 indexed listingId, address indexed seller, uint256 id, uint256 amount, uint256 price);
    event Sold(uint256 indexed listingId, address indexed buyer, address indexed seller, uint256 id, uint256 amount, uint256 price);
    event Cancelled(uint256 indexed listingId, address indexed seller);
    event PriceSet(uint256 indexed id, uint256 price);
    event SignerSet(address signer);

    // ---- errors ----
    error NotForSale();
    error ZeroAmount();
    error NonceUsed();
    error BadSignature();
    error DailyCapReached();
    error NoBone();
    error AlreadyHasTicket();
    error NoTicket();
    error PowerTooHigh();
    error BreedNotOwned();
    error FeeTooLow();
    error RefundFailed();
    error ListingInactive();
    error NotSeller();

    constructor(SoiToken token_, SoiItems items_, IERC20 usdt_, address entropy_, address signer_)
        Ownable(msg.sender)
        EntropyConsumerV21(entropy_)
    {
        token = token_;
        items = items_;
        usdt = usdt_;
        signer = signer_;
        prices[1] = 300 ether;
        prices[2] = 300 ether;
        for (uint256 i = 0; i < ITEM_COUNT; i++) prices[ITEM_FIRST + i] = 120 ether;
    }

    // ---- admin ----
    function setPrice(uint256 id, uint256 price_) external onlyOwner {
        prices[id] = price_;
        emit PriceSet(id, price_);
    }

    function setSigner(address signer_) external onlyOwner {
        signer = signer_;
        emit SignerSet(signer_);
    }

    function withdrawUsdt(address to) external onlyOwner {
        usdt.safeTransfer(to, usdt.balanceOf(address(this)));
    }

    // ---- shop ----
    /// Burns the SOI price from the caller (no approve needed) and mints 1 of `id`.
    function buyWithToken(uint256 id) external {
        uint256 p = prices[id];
        if (p == 0) revert NotForSale();
        token.burnFrom(msg.sender, p);
        items.mint(msg.sender, id, 1);
        emit Bought(msg.sender, id, p);
    }

    /// Pulls n * 0.5 USDT (caller must approve; reset to 0 first, Tether style) and mints n bones.
    function buyBones(uint256 n) external {
        if (n == 0) revert ZeroAmount();
        uint256 cost = n * BONE_PRICE;
        usdt.safeTransferFrom(msg.sender, address(this), cost);
        items.mint(msg.sender, BONE, n);
        emit BonesBought(msg.sender, n, cost);
    }

    // ---- runs + ranked ----
    /// Reward = min(score/10, 200) SOI, clamped to what is left of the 1000 SOI daily cap.
    /// Reverts DailyCapReached once the cap is used up (so a nonce is not burned for nothing).
    function claimRun(uint256 score, uint256 nonce, bytes calldata sig) external {
        _useSignedNonce(score, 0, 0, nonce, KIND_RUN, sig);
        uint256 day = block.timestamp / 1 days;
        uint256 claimed = dailyClaimed[msg.sender][day];
        if (claimed >= DAILY_CAP) revert DailyCapReached();
        uint256 reward = (score / 10) * 1 ether;
        if (reward > MAX_RUN_REWARD) reward = MAX_RUN_REWARD;
        if (reward > DAILY_CAP - claimed) reward = DAILY_CAP - claimed;
        dailyClaimed[msg.sender][day] = claimed + reward;
        if (reward > 0) token.mint(msg.sender, reward);
        emit RunClaimed(msg.sender, score, reward);
    }

    /// Burns 1 bone for one ranked submission.
    function enterRanked() external {
        if (rankedTicket[msg.sender]) revert AlreadyHasTicket();
        if (items.balanceOf(msg.sender, BONE) == 0) revert NoBone();
        items.burn(msg.sender, BONE, 1);
        rankedTicket[msg.sender] = true;
        emit RankedEntered(msg.sender);
    }

    function submitRanked(uint256 score, uint8 breed, uint8 power, uint256 nonce, bytes calldata sig) external {
        if (!rankedTicket[msg.sender]) revert NoTicket();
        if (power > MAX_RANKED_POWER) revert PowerTooHigh();
        if (breed != 0 && items.balanceOf(msg.sender, breed) == 0) revert BreedNotOwned();
        _useSignedNonce(score, breed, power, nonce, KIND_RANKED, sig);
        rankedTicket[msg.sender] = false;
        emit RankedScore(msg.sender, score, breed, power, block.timestamp / 1 days);
    }

    /// The exact digest the score signer signs (EIP-191 personal_sign over this 32-byte hash).
    function scoreHash(address player, uint256 score, uint8 breed, uint8 power, uint256 nonce, uint8 kind)
        public
        view
        returns (bytes32)
    {
        return keccak256(abi.encode(block.chainid, address(this), player, score, breed, power, nonce, kind));
    }

    function _useSignedNonce(uint256 score, uint8 breed, uint8 power, uint256 nonce, uint8 kind, bytes calldata sig)
        private
    {
        if (usedNonce[msg.sender][nonce]) revert NonceUsed();
        usedNonce[msg.sender][nonce] = true;
        address s = signer;
        if (s == address(0)) return; // demo mode: no score signer configured
        bytes32 digest = MessageHashUtils.toEthSignedMessageHash(scoreHash(msg.sender, score, breed, power, nonce, kind));
        (address rec, ECDSA.RecoverError err,) = ECDSA.tryRecover(digest, sig);
        if (err != ECDSA.RecoverError.NoError || rec != s) revert BadSignature();
    }

    // ---- dig (Durian Entropy) ----
    /// Pay at least entropy.fee(150k) in KUB (fund with the SDK's feeAndGas()); surplus is refunded.
    function dig() external payable returns (uint256 id) {
        uint256 f = entropy.fee(DIG_CB_GAS);
        if (msg.value < f) revert FeeTooLow();
        id = _roll(keccak256(abi.encodePacked(msg.sender, block.number, ++_digNonce)), DIG_CB_GAS);
        digger[id] = msg.sender;
        emit DigRequested(id, msg.sender);
        if (msg.value > f) {
            (bool ok,) = msg.sender.call{value: msg.value - f}("");
            if (!ok) revert RefundFailed();
        }
    }

    /// Odds out of 1000: [0,10) breed 3, [10,70) bone, [70,170) random item 10-14, else 5 SOI.
    function _onRandomness(uint256 id, uint256 rng) internal override {
        address player = digger[id];
        uint256 roll = rng.pick(0, 1000);
        uint8 kind;
        uint256 itemId;
        uint256 amount = 1;
        if (roll < 10) {
            kind = 0;
            itemId = BREED_FIREDOG;
        } else if (roll < 70) {
            kind = 1;
            itemId = BONE;
        } else if (roll < 170) {
            kind = 2;
            itemId = ITEM_FIRST + rng.pick(1, ITEM_COUNT);
        } else {
            kind = 3;
            amount = DIG_COIN_REWARD;
        }
        if (kind == 3) token.mint(player, amount);
        else items.mint(player, itemId, amount);
        digResults[id] = DigResultData(kind, true, uint32(itemId), uint96(amount));
        emit DigResult(id, player, kind, itemId, amount);
    }

    // ---- market (SOI-priced escrow, no approvals needed) ----
    function list(uint256 id, uint256 amount, uint256 price_) external returns (uint256 listingId) {
        if (amount == 0 || price_ == 0) revert ZeroAmount();
        listingId = nextListingId++;
        listings[listingId] = Listing(msg.sender, id, amount, price_, true);
        items.gameTransfer(msg.sender, address(this), id, amount);
        emit Listed(listingId, msg.sender, id, amount, price_);
    }

    function buyListing(uint256 listingId) external {
        Listing storage l = listings[listingId];
        if (!l.active) revert ListingInactive();
        l.active = false;
        token.gameTransfer(msg.sender, l.seller, l.price);
        items.gameTransfer(address(this), msg.sender, l.id, l.amount);
        emit Sold(listingId, msg.sender, l.seller, l.id, l.amount, l.price);
    }

    function cancel(uint256 listingId) external {
        Listing storage l = listings[listingId];
        if (!l.active) revert ListingInactive();
        if (l.seller != msg.sender) revert NotSeller();
        l.active = false;
        items.gameTransfer(address(this), msg.sender, l.id, l.amount);
        emit Cancelled(listingId, msg.sender);
    }
}
